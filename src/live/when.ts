/* When a message was written. The database keeps UTC; everybody reads it on their own clock. */
const T = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }), D = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }), Y = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const time = (d: Date) => T.format(d).replace(/\s/g, ' ')
/** 10:30 PM today; Yesterday, 10:30 PM; 28 Dec, 10:30 PM; and the year when it is another one. */
export function sentAt(utc: string, now = new Date()) {
  const d = new Date(utc); if (isNaN(+d)) return ''; const day = (q: Date) => new Date(q.getFullYear(), q.getMonth(), q.getDate()), ago = Math.round((+day(now) - +day(d)) / 864e5)
  return ago <= 0 ? time(d) : `${ago === 1 ? 'Yesterday' : (d.getFullYear() === now.getFullYear() ? D : Y).format(d)}, ${time(d)}`
}
export const fullTime = (utc: string) => { const d = new Date(utc); return isNaN(+d) ? '' : `${Y.format(d)}, ${time(d)}` }
