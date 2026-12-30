import { library } from '../backend/presence'
import { myPlace } from '../backend/place'
import { groupSeat, roundSeat } from '../library/lounge'
import { SOLO } from '../solo/plan'
import { solo } from '../solo/store'
import { groups } from '../group/store'
import { live } from './store'
/** This close, and a card at a seat opens by itself. It is also how close you walk up to somebody before you speak to them. */
export const NEAR = 4.6
/** Where somebody is: in their seat, or on their feet. */
function placeOf(id: string): { floor: number; x: number; z: number } | null {
  const s = live().sessions.find(q => q.reader.id === id && !q.mine); if (s) return { floor: 0, ...roundSeat(s.table, s.chair ?? 0) }
  for (const g of groups().groups) { const m = g?.members.find(q => q.id === id); if (m) return { floor: 0, ...groupSeat(g!.table, m.seat) } }
  const i = solo().seats.findIndex(q => q?.id === id && !q.me); if (i >= 0) return { floor: 0, x: SOLO[i].body.x, z: SOLO[i].body.z }
  const p = library.people.get(id); return p ? { floor: p.floor, x: p.x, z: p.z } : null
}
function mine() {
  const m = live().mine; if (m) return { floor: 0, ...roundSeat(m.table, m.chair ?? 0) }
  const g = groups(), t = g.mine && g.groups[g.mine.table]?.members.find(q => q.me); if (t) return { floor: 0, ...groupSeat(g.mine!.table, t.seat) }
  const i = solo().mine; if (i !== null) return { floor: 0, x: SOLO[i].body.x, z: SOLO[i].body.z }; return myPlace()
}
export function isNear(id: string) { const a = mine(), b = placeOf(id); return !!a && !!b && a.floor === b.floor && Math.hypot(a.x - b.x, a.z - b.z) <= NEAR }
