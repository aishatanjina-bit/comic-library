import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { sb } from '../backend/client'
import { whoIs } from '../backend/identity'
/* "Rupa is writing". Passed on at once to the people in the same conversation, and never stored. Who may hear it is decided
   by the database, on the topic's name. A database that does not know these topics yet simply keeps quiet. */
export function useWriting(topic: string | null) {
  const [who, setWho] = useState<string[]>([]), ch = useRef<RealtimeChannel | null>(null), last = useRef(0)
  useEffect(() => {
    if (!sb || !topic) return; let on = true, tries = 0, again = 0, c: RealtimeChannel | null = null; const until = new Map<string, number>(), show = () => setWho(o => { const n = [...until.keys()]; return n.length === o.length && n.every((x, i) => x === o[i]) ? o : n })
    // the topic may open a moment after the conversation does, so a refusal is asked about again, a few times
    const open = () => { const q = c = sb!.channel(topic, { config: { private: true, broadcast: { self: false } } }).on('broadcast', { event: 'writing' }, ({ payload: d }) => { const u = String(d?.u ?? '').slice(0, 40); if (!u || u === whoIs().uid) return; if (d.on) until.set(u, Date.now() + 4200); else until.delete(u); show() })
      q.subscribe(s => { if (!on || c !== q) return; if (s === 'SUBSCRIBED') { ch.current = q; tries = 0 } else { ch.current = null; if (s === 'CHANNEL_ERROR') { c = null; void sb!.removeChannel(q); if (tries++ < 4) again = window.setTimeout(open, 900 * tries * tries) } } }) }; open()
    const t = setInterval(() => { for (const [u, x] of until) if (x < Date.now()) until.delete(u); show() }, 700)
    return () => { on = false; clearInterval(t); clearTimeout(again); ch.current = null; setWho([]); if (c) void sb!.removeChannel(c) }
  }, [topic])
  /** Call with every keystroke, and with false when the line is sent or empty. */
  const tell = useCallback((on: boolean) => { const c = ch.current, t = performance.now(); if (!c || on && t - last.current < 1600 || !on && !last.current) return; last.current = on ? t : 0; void c.send({ type: 'broadcast', event: 'writing', payload: { u: whoIs().uid, on } }) }, [])
  return [who, tell] as const
}
