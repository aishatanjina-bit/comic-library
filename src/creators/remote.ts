import { call, sb } from '../backend/client'
import { whoIs } from '../backend/identity'
import type { Item, Live, Waiting, Work } from './comics'
/* A creator's comics on Supabase. The database checks who may do what; these are only the questions. */
interface Row { id: string; creator_id: string; title: string; description: string; department: string; format: string; language: string; age: string; cover_path: string; pages: string[]; chapters: Chapter[]; status: Item['status']; note: string; updated_at: string; sent_at: string | null; decided_at: string | null }
export interface Chapter { title: string; from: number }
export interface Stat { comic_id: string; readers: number; finished: number; share: number; last: string | null }
const at = (s: string | null) => s ? Date.parse(s) : 0, ok = <T,>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data }
const work = (r: Row): Work => ({ id: r.id, title: r.title, desc: r.description, dept: r.department, format: r.format, language: r.language, age: r.age, cover: r.cover_path, pages: r.pages, chapters: r.chapters, at: at(r.updated_at), sent: at(r.sent_at) || undefined })
export async function shelf(): Promise<{ items: Item[]; waiting: Waiting[]; stats: Stat[] }> {
  const { uid, admin } = whoIs(), [own, wait, stats] = await Promise.all([sb!.from('comic_submissions').select('*').eq('creator_id', uid).order('updated_at', { ascending: false }).then(ok), admin ? sb!.from('comic_submissions').select('*').eq('status', 'submitted').order('sent_at').then(ok) : [], call<Stat[]>('creator_stats')]), W = (wait ?? []) as Row[]
  const pens = new Map((W.length ? ok(await sb!.from('creator_profiles').select('user_id,pen').in('user_id', [...new Set(W.map(r => r.creator_id))])) ?? [] : []).map(p => [p.user_id as string, p.pen as string]))
  return { items: ((own ?? []) as Row[]).map(r => ({ ...work(r), status: r.status, note: r.note, decided: at(r.decided_at) })), waiting: W.map(r => ({ uid: r.creator_id, pen: pens.get(r.creator_id) ?? 'A creator', work: work(r) })), stats }
}
/** Save a draft. Only the words and the order of the pages: a comic's status is never ours to write. */
export async function save(w: Work) {
  const row = { title: w.title.slice(0, 80), description: w.desc.slice(0, 400), department: w.dept, format: w.format, language: w.language, age: w.age, cover_path: w.cover, pages: w.pages, chapters: (w.chapters ?? []).filter(c => c.from <= w.pages.length), updated_at: new Date().toISOString() }
  const { data, error } = await sb!.from('comic_submissions').update(row).eq('id', w.id).select('id'); if (error) throw error; if (!data.length) { const r = await sb!.from('comic_submissions').insert({ id: w.id, creator_id: whoIs().uid, ...row }); if (r.error) throw r.error }
}
export const submit = async (w: Work) => { await save(w); await call('submit_comic', { p_id: w.id }) }
export const withdraw = (id: string) => call('withdraw_comic', { p_id: id })
export async function discard(w: Work) { const { error } = await sb!.from('comic_submissions').delete().eq('id', w.id); if (error) throw error; await drop([w.cover, ...w.pages].filter(Boolean)) }
export const decide = (id: string, status: string, note: string) => call('decide_submission', { p_id: id, p_status: status, p_note: note })
export async function drop(paths: string[]) { if (paths.length) await sb!.storage.from('comics').remove(paths) }
export async function published(): Promise<Live[]> {
  const l = ok(await sb!.from('comics').select('id,creator_id,title,author,description,department,format,language,age,cover_path,page_count,published_at').eq('source', 'creator').order('published_at', { ascending: false }).limit(60)) ?? []
  return l.map(c => ({ id: c.id, title: c.title, desc: c.description, dept: c.department, format: c.format, language: c.language, age: c.age, cover: c.cover_path ?? '', pages: [], count: c.page_count, at: at(c.published_at), pen: c.author, by: c.creator_id ?? '' }))
}
export async function comic(id: string): Promise<Live | null> {
  const c = ok(await sb!.from('comics').select('id,creator_id,title,author,description,department,format,language,age,cover_path,published_at').eq('id', id).eq('source', 'creator').maybeSingle()); if (!c) return null
  const [p, h] = await Promise.all([sb!.from('comic_pages').select('n,path,chapter_id').eq('comic_id', id).order('n').then(ok), sb!.from('comic_chapters').select('id,n,title').eq('comic_id', id).order('n').then(ok)]), pages = p ?? []
  return { id: c.id, title: c.title, desc: c.description, dept: c.department, format: c.format, language: c.language, age: c.age, cover: c.cover_path ?? '', pages: pages.map(q => q.path), chapters: (h ?? []).map(q => ({ title: q.title, from: pages.find(x => x.chapter_id === q.id)?.n ?? 1 })).filter(q => q.title), at: at(c.published_at), pen: c.author, by: c.creator_id ?? '' }
}
export async function upload(b: Blob): Promise<string> { const path = `${whoIs().uid}/${crypto.randomUUID()}.jpg`, { error } = await sb!.storage.from('comics').upload(path, b, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw new Error('store'); return path }
const urls = new Map<string, { at: number; u: Promise<string> }>(); let line: { r: string; ok(u: string): void }[] = []
/** A link that works for an hour, for pictures this visitor may see. Asked for in one go. */
export function urlOf(r: string): Promise<string> {
  const o = urls.get(r); if (o && Date.now() - o.at < 50 * 60e3) return o.u
  const u = new Promise<string>(ok => { line.push({ r, ok }); if (line.length === 1) setTimeout(async () => { const l = line; line = []; const { data } = await sb!.storage.from('comics').createSignedUrls(l.map(q => q.r), 3600).catch(() => ({ data: null })), by = new Map((data ?? []).map(d => [d.path, d.signedUrl])); l.forEach(q => { const v = by.get(q.r) ?? ''; if (!v) urls.delete(q.r); q.ok(v) }) }, 15) }); urls.set(r, { at: Date.now(), u }); return u
}
