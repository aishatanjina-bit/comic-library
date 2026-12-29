import { Suspense, lazy, useEffect, useRef, useState, type FormEvent } from 'react'
import { FORMATS } from '../library/catalogue'
import { live } from '../live/store'
import { becomeCreator, signIn, useAuth } from './account'
import { AccountMenu, Back, Footer, Go, Picture, date, useStart } from './bits'
import { MAX_MB, MAX_PAGES, comicOf, markRead, published, type Live } from './comics'
import { online } from '../backend/client'
import { Card, Door, NewPassword } from './Door'
import { MyNotes } from './MyNotes'
import { Journal } from '../notes/Journal'
import { useBookNotes } from '../backend/notes'
import { AnimatePresence } from 'framer-motion'
import { Staff } from './Staff'
import { HOME, STUDIO, go, safeNext, useRoute, type Route } from './route'
import { Studio } from './Studio'
import './creators.css'
const Check = lazy(() => import('./Check').then(m => ({ default: m.Check })))
const still = (n: string) => `${import.meta.env.BASE_URL}creators/${n}.webp`
/** Everything outside the 3D library. */
export function Site({ route }: { route: Route }) {
  const box = useRef<HTMLDivElement>(null), p = route.path, to = route.query.get('to'), { status, account } = useAuth()
  const studio = p === STUDIO || p.startsWith(STUDIO + '/'), next = safeNext(route.query.get('next')), comic = p.match(/^\/comic\/([a-z0-9-]+)$/)?.[1]
  // guards: the page somebody wanted is always carried along
  useEffect(() => {
    if (status === 'loading') return
    if (studio || p === '/become-a-creator') { if (!account) return go('/sign-in', { next: studio ? p : p }, true); if (studio && account.role !== 'creator') return go('/become-a-creator', { next: p }, true) }
    if (p === '/become-a-creator' && account?.role === 'creator') return go(next === HOME ? STUDIO : next, undefined, true)
    if (p === '/sign-in' && account) go(next.startsWith(STUDIO) && account.role !== 'creator' ? '/become-a-creator' : next, next.startsWith(STUDIO) && account.role !== 'creator' ? { next } : undefined, true)
  }, [p, status, account, studio, next])
  useEffect(() => { const b = box.current!; if (to) { b.querySelector('#' + CSS.escape(to))?.scrollIntoView(); return } b.scrollTop = 0; b.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true }) }, [p, to])
  useEffect(() => { document.title = (studio ? 'Creator Studio' : p === '/sign-in' ? 'Sign in' : p === '/notes' ? 'My Notes' : p === '/me' ? 'Your card' : p === '/staff/orders' ? 'Coffee orders' : p === '/become-a-creator' ? 'Become a creator' : comic ? 'Reading' : 'For Creators') + ' | The Comic Library'; return () => { document.title = 'The Comic Library' } }, [p, studio, comic])
  const wait = <main className="narrow"><p role="status" className="t-lead">One moment.</p></main>
  return <div ref={box} className="site"><header className="site-top"><Back /><nav aria-label="Creators"><Go to={HOME} aria-current={p === HOME ? 'page' : undefined}>For Creators</Go><AccountMenu /></nav></header>
    {studio ? status === 'ready' && account?.role === 'creator' ? <Studio path={p} edit={route.query.get('comic')} /> : wait : p === '/sign-in' ? status === 'loading' || account ? wait : online ? <Door next={next} /> : <SignIn next={next} /> : p === '/routing-check' && online ? <Suspense fallback={wait}><Check /></Suspense> : p === '/staff/orders' && online ? <Staff /> : p === '/notes' && online ? <MyNotes /> : p === '/me' && online ? <Card /> : p === '/new-password' && online ? <NewPassword /> : p === '/become-a-creator' ? status === 'ready' && account?.role === 'reader' ? <Become next={next} /> : wait : comic ? <Comic id={comic} /> : p === HOME ? <Landing /> : <main className="narrow"><h1 tabIndex={-1} className="t-title">There is no page here</h1><p className="t-lead">The address may have been mistyped.</p><p><Go to={HOME} className="plaque t-ui">Go to For Creators</Go></p></main>}
    <Footer /></div>
}
const STEPS = [['Make your account', 'Choose a pen name and tell readers a little about yourself.'], ['Upload your comic', 'Add a cover and your pages, then put them in order. Drafts stay private until you send them.'], ['We read it', 'A person at the library reads every comic and answers with a yes, or with notes on what to change.'], ['Readers find it', 'Your comic gets its own page, and the studio shows how far people read.']]
const GAINS = [['You keep your work', 'Publishing here never transfers your rights. You can show the same comic anywhere else.'], ['A person decides', 'Every comic is read by someone at the library, and every answer comes with a reason.'], ['Know your readers', 'See how many people opened your comic, how many finished it and how far they usually read.'], ['Work at your own pace', 'Keep as many drafts as you like, and come back to them on any day.']]
const RULES = [['Your own work', 'Publish only comics you made, or that you have written permission to publish.'], ['An honest age rating', 'Choose the youngest age your story suits. Readers and parents rely on it.'], ['Nothing that harms people', 'No hate, no sexual content involving minors, no instructions for violence and nothing that exposes a private person.'], ['Readable pages', 'Lettering should be easy to read at the size of a phone. Check your order before you send.'], ['A true cover', 'The cover should show the story inside it, in the same style.']]
function Landing() {
  const [to, q] = useStart(), [list, setList] = useState<Live[]>([]), { status, account } = useAuth(); useEffect(() => { if (status === 'ready') published().then(setList).catch(() => { /* the page is complete without them */ }) }, [status])
  const Start = () => <Go to={to} q={q} className="plaque t-ui">Start Publishing</Go>
  return <main>
    <section className="hero" style={{ backgroundImage: `linear-gradient(90deg, rgba(15,14,12,.86), rgba(15,14,12,.5) 52%, rgba(15,14,12,.12)), linear-gradient(transparent 55%, #161512), url(${still('hall')})` }}><div><h1 tabIndex={-1} className="t-hero">Your Stories Deserve a Place in Our Library.</h1><p className="t-lead">Publish your comics and share your stories with readers around the world.</p><p className="row"><Start /><Go to={HOME} q={{ to: 'guidelines' }}>Read the guidelines</Go></p>{account?.role === 'reader' && <p className="quiet">Signed in as {account.name}. One more step makes you a creator.</p>}</div></section>
    <section className="split"><img src={still('desk')} alt="An artist at a window, looking over a desk full of drawings" loading="lazy" /><div><h2 className="t-title">How publishing works</h2><ol className="steps">{STEPS.map(([a, b]) => <li key={a}><h3>{a}</h3><p>{b}</p></li>)}</ol></div></section>
    <section className="wide-in"><h2 className="t-title">What you get</h2><div className="gains">{GAINS.map(([a, b]) => <div key={a}><h3>{a}</h3><p>{b}</p></div>)}</div></section>
    {list.length > 0 && <section className="wide-in"><h2 className="t-title">New from our creators</h2><ul className="shelf-row">{list.slice(0, 8).map(w => <li key={w.id}><Go to={'/comic/' + w.id} className="work-link"><Picture r={w.cover} alt="" className="work-cover" /><b>{w.title}</b><span>{w.pen}</span></Go></li>)}</ul></section>}
    <section id="guidelines" className="split flip"><img src={still('writer')} alt="A woman walking down a quiet street, seen from behind" loading="lazy" /><div><h2 className="t-title">Publishing guidelines</h2><dl className="rules">{RULES.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></div></section>
    <section id="formats" className="wide-in two"><div><h2 className="t-title">Supported formats</h2><p className="t-lead">{FORMATS.slice(0, -1).join(', ')} and {FORMATS.at(-1)}.</p></div><dl className="rules"><div><dt>Files</dt><dd>JPG, PNG or WebP, up to {MAX_MB} MB each.</dd></div><div><dt>Pages</dt><dd>One picture for each page, from 2 to {MAX_PAGES} pages, and a separate cover.</dd></div><div><dt>Size</dt><dd>1600 pixels wide is ideal. Larger pictures are made smaller for you. Tall webtoon strips work too, up to 8000 pixels high.</dd></div><div><dt>Languages</dt><dd>Any language. Tell us which one, so the right readers find you.</dd></div></dl></section>
    <section id="ownership" className="split"><img src={still('press')} alt="Someone standing in an old workshop full of machines" loading="lazy" /><div><h2 className="t-title">Copyright and ownership</h2><dl className="rules"><div><dt>You own your comic</dt><dd>The copyright stays with you, before and after publishing.</dd></div><div><dt>What you allow us</dt><dd>You let the library store your comic and show it to readers for as long as it is published here. That is all.</dd></div><div><dt>Taking it down</dt><dd>A draft or a comic under review can be taken back at any time. Ask the library to remove a published one.</dd></div><div><dt>If a comic is not yours</dt><dd>When someone shows that a comic is theirs, it comes off the shelf while we look into it.</dd></div></dl></div></section>
    <section className="last"><h2 className="t-title">There is room on the shelf.</h2><Start /></section>
  </main>
}
const useBusy = () => { const [busy, set] = useState(false), [err, setErr] = useState(''); return { busy, err, setErr, run: async (f: () => Promise<unknown>, m: string) => { set(true); setErr(''); try { await f() } catch { setErr(m) } set(false) } } }
function SignIn({ next }: { next: string }) {
  const { known, cloud } = useAuth(), [name, setName] = useState(known?.name ?? live().me.name), b = useBusy(), forStudio = next.startsWith(STUDIO)
  const send = (e: FormEvent) => { e.preventDefault(); if (!name.trim()) return b.setErr('Write the name readers should see.'); void b.run(() => signIn(name), 'That did not save. Check your connection and try again.') }
  return <main className="narrow"><h1 tabIndex={-1} className="t-title">{known ? `Welcome back, ${known.name}` : 'Join the library'}</h1><p className="t-lead">{forStudio ? 'Sign in first, and you will go straight on to publishing.' : 'Your account keeps your name and your comics together.'}</p>
    <form onSubmit={send} noValidate><label className="field"><span>Your name in the library</span><input value={name} maxLength={24} autoComplete="nickname" aria-invalid={!!b.err} aria-describedby="signin-note signin-err" onChange={e => { setName(e.target.value); b.setErr('') }} /></label>
      <p id="signin-err" role="alert" className="err">{b.err}</p><button className="plaque t-ui" disabled={b.busy}>{b.busy ? 'Signing in' : known ? 'Sign in' : 'Create account'}</button></form>
    <p id="signin-note" className="quiet">{cloud ? 'There is no password to remember. The library recognises you by the Claude account you opened this page with.' : 'You are not signed in to a Claude account here, so this account lives in this browser only. You can prepare drafts, but sending a comic for review needs a signed-in page.'}</p></main>
}
function Become({ next }: { next: string }) {
  const { account } = useAuth(), [pen, setPen] = useState(account!.pen || account!.name), [bio, setBio] = useState(account!.bio), [ok, setOk] = useState(false), b = useBusy()
  const send = (e: FormEvent) => { e.preventDefault(); if (!pen.trim()) return b.setErr('Choose a pen name first.'); if (!ok) return b.setErr('Please agree to the guidelines first.'); void b.run(async () => { await becomeCreator(pen, bio); go(next === HOME ? STUDIO : next, undefined, true) }, 'That did not save. Check your connection and try again.') }
  return <main className="narrow"><h1 tabIndex={-1} className="t-title">Become a creator</h1><p className="t-lead">You are signed in as {account!.name}, a reader. Add a pen name and your studio opens.</p>
    <form onSubmit={send} noValidate><label className="field"><span>Pen name</span><input value={pen} maxLength={40} onChange={e => { setPen(e.target.value); b.setErr('') }} /></label><label className="field"><span>About you <small>optional</small></span><textarea value={bio} maxLength={240} rows={3} onChange={e => setBio(e.target.value)} /></label>
      <label className="tick"><input type="checkbox" checked={ok} onChange={e => { setOk(e.target.checked); b.setErr('') }} /><span>I will publish only work I own, and I agree to the <Go to={HOME} q={{ to: 'guidelines' }} className="inline">publishing guidelines</Go>.</span></label>
      <p role="alert" className="err">{b.err}</p><p className="row"><button className="plaque t-ui" disabled={b.busy}>{b.busy ? 'Opening your studio' : 'Open my studio'}</button><Go to={HOME}>Stay a reader</Go></p></form></main>
}
/** A published comic, one page under another. */
function Comic({ id }: { id: string }) {
  const { status } = useAuth(), [w, setW] = useState<Live | null | undefined>(undefined), pages = useRef<HTMLDivElement>(null), route = useRoute(), [page, setPage] = useState<number | null>(null), [open, setOpen] = useState<'list' | 'new' | null>(null), mine = useBookNotes().list.filter(n => n.bookId === id && (n.title.trim() || n.content.trim())).length, to = +(route?.query.get('page') ?? 0), jump = (p: number) => pages.current?.querySelector(`[data-n="${p}"]`)?.scrollIntoView({ block: 'start' })
  useEffect(() => { if (!w || !to) return; const t = setTimeout(() => jump(to), 500); return () => clearTimeout(t) }, [w, to]); useEffect(() => { if (!w) return; const seen = new Map<number, number>(), o = new IntersectionObserver(l => { for (const e of l) seen.set(+(e.target as HTMLElement).dataset.n!, e.intersectionRect.height); let b = 0, k: number | null = null; for (const [n, h] of seen) if (h > b) { b = h; k = n } setPage(k) }, { threshold: [0, .1, .25, .5, .75, 1] }); pages.current!.querySelectorAll('[data-n]').forEach(x => o.observe(x)); return () => o.disconnect() }, [w])
  useEffect(() => { if (status === 'ready') comicOf(id).then(setW).catch(() => setW(null)) }, [status, id])
  useEffect(() => { if (!w) return; let best = 0, t = 0; const o = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) best = Math.max(best, +(e.target as HTMLElement).dataset.n!); clearTimeout(t); t = window.setTimeout(() => { if (best) void markRead(w.id, best, w.pages.length).catch(() => { }) }, 900) }, { threshold: 0.35 }); pages.current!.querySelectorAll('[data-n]').forEach(x => o.observe(x)); return () => { o.disconnect(); clearTimeout(t) } }, [w])
  if (w === undefined) return <main className="narrow"><p role="status" className="t-lead">Fetching the comic.</p></main>
  if (!w) return <main className="narrow"><h1 tabIndex={-1} className="t-title">This comic is not on the shelf</h1><p className="t-lead">It may have been taken down, or the link is not complete.</p><p><Go to={HOME} className="plaque t-ui">Go to For Creators</Go></p></main>
  return <main className="reading">{online && !open && <div className="note-dock"><button className="plaque t-ui" onClick={() => setOpen('new')}>Add Note</button><button className="link t-ui font-semibold" onClick={() => setOpen('list')}>My notes{mine ? ` (${mine})` : ''}</button></div>}<AnimatePresence>{open && <Journal key={open} fixed book={{ id: w.id, title: w.title }} page={page} start={open} onGo={jump} onClose={() => setOpen(null)} />}</AnimatePresence><div className="reading-head"><Picture r={w.cover} alt={`Cover of ${w.title}`} className="work-cover" /><div><h1 tabIndex={-1} className="t-title">{w.title}</h1><p className="t-lead">{w.pen}</p><p>{w.desc}</p><p className="quiet">{w.format}, {w.language}, {w.age}. {w.pages.length} pages. Published {date(w.at)}.</p></div></div><div ref={pages} className="reading-pages">{w.pages.map((r, i) => <div key={r + i} data-n={i + 1}>{w.chapters?.filter(c => c.from === i + 1).map(c => <h2 key={c.title} className="t-dept chapter">{c.title}</h2>)}<Picture r={r} alt={`Page ${i + 1}`} /></div>)}</div><p className="quiet center">The creator sees how many people read this comic and how far, never your name.</p></main>
}
