import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { AnimatePresence } from 'framer-motion'
import { whoIs } from '../backend/identity'
import { iAm } from '../backend/place'
import { GRAND_TABLES } from '../library/lounge'
import { library, type Visitor } from '../backend/presence'
import type { CupNote } from '../backend/presence'
import type { HallStage } from '../three/HallStage'
import { FOODS } from '../cafe/pastry'
import { DRINKS } from '../cafe/prints'
import { Profile } from './People'
import { dress, fetchReader, readerOf, useLive } from './store'
import type { Reader } from './types'
import { useGroups } from '../group/store'
import { useSolo } from '../solo/store'
/* The real people around you: puts them in the hall, and their names over their heads. */
const thing = (n: number) => { const t = [...DRINKS, ...FOODS][n - 1]?.name; return !t ? '' : t.toLowerCase().replace(/^(?=[aeiou])/, 'an ').replace(/^(?!an )/, 'a ') }
const coffee = (c: CupNote) => c.state === 'brew' && thing(c.drink) ? `Ordered ${thing(c.drink)}` : c.state === 'ready' && thing(c.drink) ? `Collecting ${thing(c.drink)}` : c.cup || c.food ? `Has ${[c.cup && thing(c.cup), c.food && thing(DRINKS.length + c.food)].filter(Boolean).join(' and ')}` : ''
export function Company({ hall, ready, screen, area, cup }: { hall: RefObject<HallStage | null>; ready: boolean; screen: string; area: string; cup: CupNote | null }) {
  const L = useLive(), circles = useGroups().groups, quiet = useSolo().seats, [people, setPeople] = useState<Visitor[]>([]), [who, setWho] = useState<Reader | null>(null), [twin, setTwin] = useState(false), el = useRef(new Map<string, HTMLButtonElement>()), seated = useRef(new Set<string>()), shut = useCallback(() => setWho(null), [])
  seated.current = new Set(L.sessions.flatMap(s => [s.reader.id, s.guest?.id ?? '']).concat(circles.flatMap(g => g?.members.map(m => m.id) ?? [])).concat(quiet.map(s => s?.id ?? '')))
  useEffect(() => { if (!twin) return; const t = setTimeout(() => setTwin(false), 14e3); return () => clearTimeout(t) }, [twin]); const told = useRef(false)
  useEffect(() => { const f = () => { if (library.twins && !told.current) { told.current = true; setTwin(true) } setPeople([...library.people.values()].filter(p => p.inside)) }; f(); return library.on(f) }, [])
  useEffect(() => { if (ready) hall.current?.company(people.filter(p => !seated.current.has(p.id)), people) }, [people, L.sessions, circles, quiet, ready, hall])
  const came = useRef(0), before = useRef(new Set<string>())
  useEffect(() => { if (!ready) return; const t = setInterval(() => { const h = hall.current; if (!h) return; const { inside, ...s } = h.stance; if (!inside) came.current = 0; else if (!came.current) { came.current = Date.now(); before.current = new Set(library.people.keys()) } // a guest who never chose a face takes one that nobody here has yet
    const m = whoIs(); if (inside && Date.now() - came.current < 8000 && m.guest && !m.name && Date.now() - m.since < 30 * 60e3) { const f = library.face(m.avatar, before.current); if (f !== m.avatar) dress(f) }
     h.stepAside(came.current && Date.now() - came.current < 8000 ? library.crowding(s) : false); const v = h.view, g = v.at === 'group' && v.seat === null && GRAND_TABLES[v.table]; iAm(!inside ? null : g ? { floor: 0, x: g[0] - Math.sign(g[0]) * 2.1, z: g[1] } /* beside the table, wherever the camera stands to show it */ : { floor: s.floor, x: s.x, z: s.z }); if (inside) library.walk(s); library.set({ inside: inside && (!location.hash.startsWith('#/') || !!library.sitting) }) }, 100); return () => clearInterval(t) }, [ready, hall])
  useEffect(() => { library.set({ area }) }, [area]); useEffect(() => { if (cup) library.set({ cup }) }, [cup])
  useEffect(() => { const h = hall.current; if (!h || !ready) return; h.onPeople = l => { const at = new Map(l.map(t => [t.id, t])); for (const [id, e] of el.current) { const t = at.get(id); e.style.visibility = t ? 'visible' : 'hidden'; if (t) { e.style.transform = `translate(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px) translate(-50%,-100%)`; e.style.opacity = Math.min(1, (16 - t.far) / 4).toFixed(2) } } }; return () => { h.onPeople = null } }, [ready, hall])
  return <>
    <div hidden={screen !== 'walk' || !!who}>{people.map(p => <button key={p.id} ref={e => { if (e) el.current.set(p.id, e); else el.current.delete(p.id) }} className="name-tag" style={{ visibility: 'hidden' }} aria-label={`${p.name}, visiting.${coffee(p.cup) && ` ${coffee(p.cup)}.`} Open their card`} onClick={() => { setWho(readerOf(p.id) ?? null); void fetchReader(p.id).then(r => r && setWho(o => o && o.id === r.id ? r : o)) }}>{p.name}{coffee(p.cup) && <span className="block font-normal">{coffee(p.cup)}</span>}</button>)}</div>
    {twin && screen === 'walk' && <p role="status" className="order-done t-ui">The library is open in another tab of this browser too. Both tabs are you: one person, one set of messages.</p>}
    <AnimatePresence>{who && <Profile key="who" who={who} s={L.sessions.find(s => s.reader.id === who.id) ?? null} place={library.people.get(who.id)?.area} onClose={shut} onBook={shut} />}</AnimatePresence>
    {screen === 'walk' && people.length > 0 && <span className="sr-only" aria-live="polite">{people.length} other {people.length === 1 ? 'visitor is' : 'visitors are'} here</span>}
  </>
}
