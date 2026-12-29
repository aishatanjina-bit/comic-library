import { useEffect, useState } from 'react'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { address, publicKey } from '../backend/client'
/* TEMPORARY, for one test: four separate guests in one page, each with a session and a live connection of their own.
   Shows sender -> recipient -> conversation -> message -> who really received it. Ids are shortened and no text is shown. */
interface P { n: string; c: SupabaseClient; id: string; got: Map<string, string>; convs: Set<string>; live: boolean }
const wait = (ms: number) => new Promise(r => setTimeout(r, ms)), s8 = (x?: string | null) => (x ?? 'none').slice(0, 8)
async function guest(n: string): Promise<P> {
  const c = createClient(address, publicKey, { auth: { persistSession: false, storageKey: 'check-' + n + Math.random() } }), { data, error } = await c.auth.signInAnonymously(); if (error) throw error
  const p: P = { n, c, id: data.user!.id, got: new Map(), convs: new Set(), live: false }; await c.from('profiles').update({ name: 'Routing check ' + n }).eq('id', p.id)
  await new Promise<void>((ok, no) => { const t = setTimeout(() => no(new Error(n + ' could not connect')), 20000); c.channel('mine:' + p.id).on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, m => { const r = m.new as { id?: string; conversation_id: string }; if (r.id) p.got.set(r.id, r.conversation_id) }).on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, m => { const r = m.new as { id?: string }; if (r.id) p.convs.add(r.id) }).on('system', {}, m => { if (/Subscribed to PostgreSQL/.test(m.message)) { p.live = true; clearTimeout(t); ok() } }).subscribe() }); return p
}
export function Check() {
  const [l, set] = useState<string[]>([]), [end, setEnd] = useState('')
  useEffect(() => {
    let off = false; const say = (t: string) => { if (!off) set(o => [...o, t]) }
    void (async () => {
      const P: P[] = []; for (const n of ['A', 'B', 'C', 'D']) { P.push(await guest(n)); await wait(300) } const [A, B, C, D] = P, by = (id: string) => P.find(p => p.id === id)?.n ?? s8(id); if (off) return
      say('Visitors: ' + P.map(p => `${p.n}=${s8(p.id)}`).join('  ') + (new Set(P.map(p => p.id)).size === 4 ? '  (four different ids)' : '  (IDS SHARED!)'))
      const sent: { id: string; from: P; to: P }[] = [], rpc = async (p: P, f: string, a: Record<string, unknown>) => { const { data, error } = await p.c.rpc(f, a); if (error) throw new Error(p.n + ' ' + f + ': ' + error.message); return data }
      const hello = async (x: P, y: P) => { const id = crypto.randomUUID(); sent.push({ id, from: x, to: y }); return rpc(x, 'say_hello', { p_to: y.id, p_id: id, p_text: 'check' }) }, msg = async (x: P, y: P) => { const id = crypto.randomUUID(); sent.push({ id, from: x, to: y }); await rpc(x, 'send_message', { p_to: y.id, p_id: id, p_text: 'check' }) }
      await Promise.all([hello(A, B), hello(C, D)]); await Promise.all([rpc(B, 'answer_hello', { p_from: A.id, p_yes: true }), rpc(D, 'answer_hello', { p_from: C.id, p_yes: true })])
      for (let i = 0; i < 3; i++) await Promise.all([msg(A, B), msg(B, A), msg(C, D), msg(D, C)]); await wait(6000)
      let bad = 0; const report = async () => { for (const m of sent.splice(0)) { const got = P.filter(p => p.got.has(m.id)).map(p => p.n), see = (await Promise.all(P.map(async p => (await p.c.from('messages').select('id').eq('id', m.id)).data?.length ? p.n : ''))).filter(Boolean), want = [m.from.n, m.to.n].sort().join(), cv = P.map(p => p.got.get(m.id)).find(Boolean), row = (await m.from.c.from('messages').select('*').eq('id', m.id).maybeSingle()).data as Record<string, string> | null, fine = got.sort().join() === want && see.sort().join() === want && row?.sender_id === m.from.id && (row?.recipient_id === undefined || row.recipient_id === m.to.id); if (!fine) bad++; say(`${fine ? 'ok ' : 'BAD'}  ${m.from.n} -> ${m.to.n}   conversation ${s8(cv)}   message ${s8(m.id)}   sender in the row: ${by(row?.sender_id ?? '')}   recipient in the row: ${row?.recipient_id === undefined ? 'not stored' : by(row.recipient_id)}   delivered live to: ${got.join(', ') || 'nobody'}   readable by: ${see.join(', ')}`) } }
      await report(); say(`Conversations: A sees ${[...A.convs].map(s8)}; B sees ${[...B.convs].map(s8)}; C sees ${[...C.convs].map(s8)}; D sees ${[...D.convs].map(s8)}`)
      const cid = async (x: P, y: P) => (await x.c.from('conversations').select('id,state,updated_at').order('updated_at', { ascending: false }).limit(1)).data?.[0]?.id as string, first = await cid(A, B); void B
      await rpc(A, 'end_talk', { p_other: B.id }); await hello(A, B); await wait(3000); const second = await cid(A, B), old = (await B.c.from('messages').select('id').eq('conversation_id', second)).data?.length ?? 0; await report()
      say(`A ends the talk and says hello again: conversation ${s8(first)} then ${s8(second)}; messages shown in the new one: ${old}` + (first === second ? '   THE OLD CONVERSATION CAME BACK' : '   a new conversation')); await Promise.all(P.map(p => p.c.removeAllChannels())); if (!off) setEnd(`${bad ? bad + ' messages went wrong' : 'Every message reached exactly its sender and recipient'}. ${first === second ? 'Old messages return in a new talk.' : 'A new talk starts empty.'}`)
    })().catch(e => { say('Stopped: ' + (e as Error).message); setEnd('The check could not finish.') }); return () => { off = true }
  }, [])
  return <main className="wide-in"><h1 tabIndex={-1} className="t-title">Message routing check</h1><pre style={{ whiteSpace: 'pre-wrap', font: '14px/1.7 ui-monospace, monospace' }}>{l.join('\n')}</pre><p role="status" className="t-lead">{end || 'Running.'}</p></main>
}
