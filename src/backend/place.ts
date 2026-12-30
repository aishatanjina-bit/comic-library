import { address, call, publicKey, sb } from './client'
import { every } from './clock'
import { library } from './presence'
/* Where I stand, told to the database now and then, so that it can say whether two people are close enough to speak.
   Nobody can read it there. It is forgotten when I leave. */
type Spot = { floor: number; x: number; z: number } | null
let me: Spot = null, sent: Spot = null, at = 0, token = '', on = false
function start() {
  if (on || !sb) return; on = true; sb.auth.onAuthStateChange((_, s) => { token = s?.access_token ?? '' }); void sb.auth.getSession().then(r => { token = r.data.session?.access_token ?? '' })
  every(1000, () => { if (!me) return; const t = Date.now() - at, far = !sent || sent.floor !== me.floor || Math.hypot(sent.x - me.x, sent.z - me.z) > 0.6; if (t > 15e3 || far && t > 2500) void tellPlace() })
  addEventListener('pagehide', () => { if (me && token && !library.twins) void fetch(`${address}/rest/v1/rpc/leave_library`, { method: 'POST', keepalive: true, headers: { apikey: publicKey, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' }).catch(() => { }) })
}
/** Out of the building: my seat, my questions and my place are given up in one go, even if this page is closed the next moment. If the line is down it is tried again,
    and whatever never arrives is cleared by the database when it has not heard from me for 45 seconds. Another tab of mine that is still inside keeps its seat. */
export function leaveHall(tries = 3) {
  me = sent = null; if (!sb || !token || library.twins) return
  void fetch(`${address}/rest/v1/rpc/leave_library`, { method: 'POST', keepalive: true, headers: { apikey: publicKey, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' }).then(r => { if (!r.ok) throw 0 }).catch(() => { if (tries > 1) setTimeout(() => { if (!me) leaveHall(tries - 1) }, 1500) })
}
/** Called all the time with my place in the hall, or null when I am not in it. */
export function iAm(p: Spot) { start(); if (!p && me && !library.sitting) return leaveHall(); me = p }
export const myPlace = () => me
/** Say it now, and wait until it is known. Anybody who asks somebody something does this first. */
export async function tellPlace() { if (!me) return; const p = me; at = Date.now(); sent = { ...p }; try { await call('here', { p_floor: p.floor, p_x: p.x, p_z: p.z }) } catch { sent = null } }
/** The seat the database has me in, whichever kind it is. */
export interface Place { kind: 'round' | 'solo' | 'long'; n: number; chair: number; session: string }
export const seatOfMine = async (): Promise<Place | null> => (await call<Place[]>('my_place'))[0] ?? null
