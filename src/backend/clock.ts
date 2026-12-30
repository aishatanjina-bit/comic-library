/* A clock that keeps going while this tab is in the background, where a browser slows ordinary timers down to one tick a minute.
   Signs of life go by it: looking at another tab is not getting up. */
const ticks = new Set<{ ms: number; next: number; f: () => void }>(); let going = false
const tick = () => { const t = Date.now(); for (const q of [...ticks]) if (t >= q.next) { q.next = t + q.ms; q.f() } }
function start() {
  if (going) return; going = true
  try { const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 500)'], { type: 'text/javascript' })), w = new Worker(url); w.onmessage = tick; w.onerror = () => { w.terminate(); setInterval(tick, 500) } } catch { setInterval(tick, 500) }
}
/** Every so many milliseconds, also in the background. Returns how to stop it. */
export function every(ms: number, f: () => void) { start(); const q = { ms, next: Date.now() + ms, f }; ticks.add(q); return () => { ticks.delete(q) } }
