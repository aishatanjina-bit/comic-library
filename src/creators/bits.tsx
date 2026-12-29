import { useEffect, useState, type ReactNode } from 'react'
import { Icon, I } from '../library/Guide'
import { useAuth, signOut } from './account'
import { HOME, STUDIO, href, toLibrary, useRoute } from './route'
import { urlOf } from './comics'
import { online } from '../backend/client'
export const PERSON = 'M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8M4.5 20.5c.8-3.8 3.7-6 7.5-6s6.7 2.2 7.5 6', PEN = 'M4 20l1.2-4.8L16 4.4a2 2 0 0 1 2.8 0l.8.8a2 2 0 0 1 0 2.8L8.8 18.8zM13.8 6.6l3.6 3.6'
export const Go = ({ to, q, className = 'link t-ui font-semibold', children, ...p }: { to: string; q?: Record<string, string>; className?: string; children: ReactNode; 'aria-current'?: 'page' }) => <a href={href(to, q)} className={className} {...p}>{children}</a>
/** Where "Start Publishing" leads: creators go straight to the studio, everyone else comes back to the upload page after signing in. */
export function useStart(): [string, Record<string, string> | undefined] { const { account: a, known } = useAuth(); return a?.role === 'creator' ? [STUDIO, undefined] : a ? ['/become-a-creator', { next: STUDIO + '/upload' }] : ['/sign-in', { next: known?.role === 'creator' ? STUDIO : STUDIO + '/upload' }] }
/** The account button and its menu, the same in the library and on the creator pages. */
export function AccountMenu() {
  const { account: a, status, owner } = useAuth(), [open, setOpen] = useState(false), r = useRoute(), here = r && r.path !== '/sign-in' ? r.path : HOME
  useEffect(() => { if (!open) return; const off = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as HTMLElement).closest?.('.account')) { setOpen(false); if (e instanceof KeyboardEvent) e.stopImmediatePropagation() } }; addEventListener('pointerdown', off, true); addEventListener('keydown', off, true); return () => { removeEventListener('pointerdown', off, true); removeEventListener('keydown', off, true) } }, [open])
  const shut = () => setOpen(false)
  return <div className="account"><button className="link" aria-label={a ? `Account, signed in as ${a.name}` : 'Account'} title="Account" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}><Icon d={PERSON} /></button>
    {open && <div className="account-menu" onClick={e => { if ((e.target as HTMLElement).closest('a')) shut() }}>
      {a ? <><p>{a.name}<small>{a.role === 'creator' ? `Publishes as ${a.pen}` : 'Reader'}</small></p>{a.role === 'creator' ? <Go to={STUDIO}>Creator Studio</Go> : <Go to="/become-a-creator">Become a Creator</Go>}<Go to={HOME}>For Creators</Go>{online && <Go to="/notes">My Notes</Go>}{online && <Go to="/me">Your name and character</Go>}{online && owner && <Go to="/staff/orders">Coffee orders</Go>}<button className="link t-ui font-semibold" onClick={() => { signOut(); shut() }}>Sign out</button></>
        : <>{online && <Go to="/notes">My Notes</Go>}{online && <Go to="/me">Your name and character</Go>}<Go to="/sign-in" q={{ next: here }}>{status === 'loading' ? 'Sign in' : 'Sign in or join'}</Go><Go to={HOME}>For Creators</Go></>}
    </div>}</div>
}
export const Footer = () => <footer className="foot"><p className="foot-name">The Comic Library</p><nav aria-label="Footer"><button className="link t-ui font-semibold" onClick={toLibrary}>The library</button><Go to={HOME}>For Creators</Go><Go to={HOME} q={{ to: 'guidelines' }}>Publishing guidelines</Go><Go to={HOME} q={{ to: 'ownership' }}>Copyright and ownership</Go></nav></footer>
export function Picture({ r, alt, className }: { r: string; alt: string; className?: string }) { const [u, set] = useState(''), [bad, setBad] = useState(false); useEffect(() => { let on = true; setBad(false); void urlOf(r).then(v => { if (on) { set(v); setBad(!v) } }); return () => { on = false } }, [r]); return u && !bad ? <img src={u} alt={alt} className={className} loading="lazy" onError={() => setBad(true)} /> : <span className={`${className ?? ''} no-picture`} role="img" aria-label={alt}>{bad && r ? 'Picture not found' : ''}</span> }
export const Back = () => <button className="link t-ui font-semibold back" onClick={toLibrary}><Icon d={I.left} />Back to the library</button>
export const date = (n: number) => n ? new Date(n).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : ''
