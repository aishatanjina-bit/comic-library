import { useSyncExternalStore } from 'react'
import { online, sb } from './client'
/* Who is visiting. Everybody gets a real session the moment they arrive: a guest first, a member once they sign up.
   Signing up keeps the same id, so a guest's messages, notes and orders stay theirs. */
export interface Me { status: 'loading' | 'ready' | 'failed'; uid: string; guest: boolean; email: string; name: string; avatar: number; bio: string; since: number; admin: boolean; pen: { name: string; bio: string } | null; confirm: string }
const none: Me = { status: online ? 'loading' : 'failed', uid: '', guest: true, email: '', name: '', avatar: 5, bio: '', since: 0, admin: false, pen: null, confirm: '' }
let me = none; const subs = new Set<() => void>(), watchers = new Set<(m: Me) => void>()
const put = (p: Partial<Me>) => { me = { ...me, ...p }; subs.forEach(f => f()) }
export const whoIs = () => me
/** A number that belongs to one id and never changes. */
export const hashOf = (id: string) => { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return h >>> 0 }
/** What to call somebody. People who gave no name are told apart by a number of their own. */
export const called = (id: string, name?: string | null) => name && name !== 'A reader' ? name : id ? `Guest ${100 + hashOf(id) % 900}` : 'A reader'
/** A short name that nobody else is likely to have, so that two people called Asha can be told apart. */
export const handleOf = (id: string, name?: string | null) => '@' + (called(id, name).startsWith('Guest ') ? 'guest' : (name ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 14) || 'reader') + (100 + hashOf(id) % 900)
export const useMe = () => useSyncExternalStore(f => { subs.add(f); void arrive(); return () => { subs.delete(f) } }, () => me)
/** Told once now, and again whenever a different person signs in. */
export function onIdentity(f: (m: Me) => void) { watchers.add(f); void arrive().then(() => { if (me.uid) f(me) }); return () => { watchers.delete(f) } }
let first: Promise<void> | null = null
export const arrive = () => first ??= (async () => {
  if (!sb) return
  try {
    let { data: { session } } = await sb.auth.getSession(); if (!session) { const r = await sb.auth.signInAnonymously(); if (r.error) throw r.error; session = r.data.session } await load()
    sb.auth.onAuthStateChange((ev, s) => { const id = s?.user.id; if (ev === 'SIGNED_OUT') setTimeout(() => { if (me.uid) void guest() }); else if (id && (id !== me.uid || !!s!.user.is_anonymous !== me.guest)) setTimeout(() => void load()) }) // never call back into auth from here directly
  } catch (e) { console.error('Could not start a visit', e); put({ status: 'failed' }); first = null }
})()
async function guest() { put({ uid: '' }); const r = await sb!.auth.signInAnonymously(); if (r.error) return put({ ...none, status: 'failed' }); await load() }
async function load() {
  const { data: { user }, error } = await sb!.auth.getUser(); if (error || !user) { if (error && /not.?found|JWT|session/i.test(error.message)) { await sb!.auth.signOut({ scope: 'local' }).catch(() => { }); const r = await sb!.auth.signInAnonymously(); if (!r.error) return load() } throw error ?? new Error('no user') }
  const [p, a, c] = await Promise.all([sb!.from('profiles').select('name,avatar,bio,created_at').eq('id', user.id).maybeSingle(), sb!.from('admins').select('user_id').eq('user_id', user.id).maybeSingle(), sb!.from('creator_profiles').select('pen,bio').eq('user_id', user.id).maybeSingle()]); if (p.error) throw p.error
  const was = me.uid; put({ status: 'ready', uid: user.id, guest: !!user.is_anonymous, email: user.email ?? '', name: p.data?.name ?? '', avatar: p.data?.avatar ?? 5, bio: p.data?.bio ?? '', since: Date.parse(p.data?.created_at ?? '') || Date.now(), admin: !!a.data, pen: c.data ? { name: c.data.pen, bio: c.data.bio } : null, confirm: '' }); if (was !== user.id) watchers.forEach(f => f(me))
}
export async function saveCard(p: { name?: string; avatar?: number; bio?: string }) { if (!me.uid) return; const c = { ...(p.name !== undefined && { name: p.name.trim().slice(0, 24) }), ...(p.avatar !== undefined && { avatar: p.avatar }), ...(p.bio !== undefined && { bio: p.bio.trim().slice(0, 120) }) }; put(c); const { error } = await sb!.from('profiles').update(c).eq('id', me.uid); if (error) throw error }
const back = () => location.origin + '/'
/** Make this guest a member. Says whether a confirmation letter was sent. */
export async function signUp(name: string, email: string, password: string): Promise<'in' | 'confirm'> {
  const { data, error } = me.guest && me.uid ? await sb!.auth.updateUser({ email, password, data: { name } }, { emailRedirectTo: back() }) : await sb!.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: back() } }); if (error) throw error
  await saveCard({ name }).catch(() => { }); if (data.user?.email && !data.user.is_anonymous) { await sb!.auth.refreshSession(); await load(); return 'in' } put({ confirm: email }); return 'confirm'
}
export async function logIn(email: string, password: string) { const { error } = await sb!.auth.signInWithPassword({ email, password }); if (error) throw error; await load() }
export async function logOut() { await sb!.auth.signOut() }
export async function forgot(email: string) { const { error } = await sb!.auth.resetPasswordForEmail(email, { redirectTo: back() + '#/new-password' }); if (error) throw error }
export async function newPassword(password: string) { const { error } = await sb!.auth.updateUser({ password }); if (error) throw error }
export async function openStudio(pen: string, bio: string) { const c = { pen: pen.trim().slice(0, 40), bio: bio.trim().slice(0, 240) }, { error } = me.pen ? await sb!.from('creator_profiles').update(c).eq('user_id', me.uid) : await sb!.from('creator_profiles').insert({ user_id: me.uid, ...c }); if (error) throw error; await load() }
