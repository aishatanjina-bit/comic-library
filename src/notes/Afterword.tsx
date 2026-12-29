import { online } from '../backend/client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, animate, motion } from 'framer-motion'
import type { Book } from '../data/books'
import type { DeskRect } from '../three/desk'
import { LIMIT, TITLE_LIMIT, deleteNote, getDraft, myNote, otherNotes, saveNote, setDraft, useNotes, type Note } from './store'
import { Ink, PaperBack, Pen, PenCtl, StarInput, Stars, Wax, calm, type InkHandle } from './parts'
import { Envelope } from './Envelope'

type Step = 'desk' | 'write' | 'sealing' | 'sealed' | 'view'
interface Props { book: Book; rect(): DeskRect | null; setView(v: 'desk' | 'write', hold: boolean): void; onComic(): void; onShelf(): void; onNotes(): void }
const EASE = [0.23, 1, 0.32, 1] as const
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

export function Afterword({ book, rect, setView, onComic, onShelf, onNotes }: Props) {
  const s = useNotes(), mine = myNote(s, book.id), others = otherNotes(s, book.id).length
  const [step, setStep] = useState<Step>('desk'), [shared, setShared] = useState(true), from = useRef<DeskRect | null>(null), sealed = useRef<HTMLDivElement>(null), [folding, setFolding] = useState(false)
  const go = useCallback((n: Step) => { if ((n === 'write' || n === 'view') && step === 'desk') from.current = rect(); if (n === 'desk') from.current = null; setView(n === 'desk' ? 'desk' : 'write', n !== 'desk'); setFolding(false); setStep(n) }, [rect, setView, step])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key !== 'Escape' || document.querySelector('[data-notes]')) return; if (step === 'write' || step === 'view') go('desk'); else if (step !== 'sealing') onShelf() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [step, go, onShelf])
  const seal = async (n: Note, sheet: HTMLDivElement) => { sealed.current = sheet; setStep('sealing'); const ok = await saveNote(book.id, n); setShared(ok); setDraft(book.id, null) }
  return <div className="absolute inset-0">
    <AnimatePresence>
      {step === 'desk' && <motion.section key="desk" aria-labelledby="after-h" className="absolute inset-0 flex flex-col items-center justify-end px-5 pb-[max(4.5vh,22px)] text-center" style={{ background: 'linear-gradient(transparent 50%, rgba(15,14,12,.72) 74%, rgba(15,14,12,.94))' }} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 1.2, delay: 1.5 } }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
        <h2 id="after-h" className="t-title m-0 font-serif font-bold text-[#f3ead8]">Every story deserves a little note.</h2>
        <p className="t-lead mt-2 mb-5 font-serif font-semibold">Share what this story made you feel.</p>
        <button autoFocus className="plaque t-ui" onClick={() => go(mine ? 'view' : 'write')}>{mine ? 'Read my note' : 'Write a Note'}</button>
        <div className="mt-2 flex flex-wrap justify-center"><button className="link t-ui lit font-semibold" onClick={onNotes}>{others ? `Readers' notes (${others})` : "Readers' notes"}</button><button className="link t-ui lit font-semibold" onClick={onComic}>Back to the comic</button><button className="link t-ui lit font-semibold" onClick={onShelf}>Return to the shelf</button></div>
      </motion.section>}
    </AnimatePresence>
    {(step === 'write' || step === 'sealing') && <Writer key="w" book={book} start={from.current} initial={mine} onCancel={() => go(mine ? 'view' : 'desk')} onSeal={seal} onFinished={() => setFolding(true)} />}
    {step === 'view' && mine && <Letter note={mine} start={from.current} onEdit={() => { from.current = null; go('write') }} onDelete={async () => { if (await deleteNote(book.id)) { go('desk'); return true } return false }} onBack={() => go('desk')} />}
    {(step === 'sealed' || (step === 'sealing' && folding)) && sealed.current && <Envelope sheet={sealed.current} onSealed={() => setStep('sealed')} />}
    <AnimatePresence>
      {step === 'sealed' && <motion.section key="done" role="status" className="absolute inset-x-0 bottom-0 px-5 pt-16 pb-[max(5vh,24px)] text-center" style={{ background: 'linear-gradient(transparent, rgba(15,14,12,.9) 55%)' }} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.9, ease: EASE } }} exit={{ opacity: 0 }}>
        <h2 className="t-title m-0 font-serif font-bold text-[#f3ead8]">Your note has been added to the story.</h2>
        {!shared && <p className="t-body mt-2 mb-0">It is saved on this device only, so other readers cannot see it yet.</p>}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-1 gap-y-2"><button autoFocus className="plaque t-ui" onClick={() => { from.current = null; go('view') }}>View my note</button><button className="link t-ui lit font-semibold" onClick={onNotes}>Readers' notes</button><button className="link t-ui lit font-semibold" onClick={onShelf}>Return to the shelf</button></div>
      </motion.section>}
    </AnimatePresence>
  </div>
}

/** Sheet that rises from where the 3D paper lay on the desk. */
function useRise(start: DeskRect | null, ref: React.RefObject<HTMLDivElement | null>) {
  const [ready, setReady] = useState(false)
  useEffect(() => { let off = false; (async () => {
    const el = ref.current!; el.parentElement!.parentElement!.scrollTop = 0; const r = el.getBoundingClientRect()
    if (calm()) { el.style.opacity = '1'; setReady(true); return }
    if (start) await animate(el, { x: [start.x - (r.left + r.width / 2), 0], y: [start.y - (r.top + r.height / 2), 0], scale: [start.w / r.width, 1], rotateX: [start.tilt, 0], rotateZ: [-2, 0], opacity: [1, 1] }, { duration: 1.15, ease: [0.5, 0, 0.2, 1] }); else await animate(el, { y: [30, 0], opacity: [0, 1] }, { duration: 0.6, ease: EASE })
    if (!off) { el.style.transform = 'none'; setReady(true) }
  })(); return () => { off = true } }, [])
  return ready
}

function Writer({ book, start, initial, onCancel, onSeal, onFinished }: { book: Book; start: DeskRect | null; initial?: Note; onCancel(): void; onSeal(n: Note, sheet: HTMLDivElement): void; onFinished(): void }) {
  const d = useRef(getDraft(book.id)).current
  const [stars, setStars] = useState(d?.stars ?? initial?.stars ?? 0), [title, setTitle] = useState(d?.title ?? initial?.title ?? ''), [text, setText] = useState(d?.text ?? initial?.text ?? '')
  const [busy, setBusy] = useState(false), [ask, setAsk] = useState(false), sheet = useRef<HTMLDivElement>(null), body = useRef<InkHandle>(null), swash = useRef<SVGPathElement>(null), pen = useRef(new PenCtl()).current, focused = useRef(false)
  const ready = useRise(start, sheet), local = useNotes().status === 'local'
  const rest = useCallback(() => { const el = sheet.current; if (el) pen.to(el.offsetWidth * (el.offsetWidth < 480 ? 0.7 : 0.9), el.offsetHeight * 0.66, 0.2) }, [pen])
  useEffect(() => { const el = sheet.current!; if (start) { const r = el.getBoundingClientRect(), k = r.width / start.w; pen.to(r.width / 2 + (start.nibX - start.x) * k, r.height / 2 + (start.nibY - start.y) * k * 1.4, 0) } else rest() }, [])
  useEffect(() => { if (ready) body.current?.field.focus({ preventScroll: true }) }, [ready])
  useEffect(() => { const t = setTimeout(() => setDraft(book.id, text || title || stars ? { stars, title, text } : null), 250); return () => clearTimeout(t) }, [stars, title, text, book.id])
  const left = LIMIT - [...text].length
  const finish = async () => {
    if (busy) return; if (!text.trim()) { setAsk(true); body.current?.field.focus(); return }
    setBusy(true); const b = body.current!, el = sheet.current!, note = { stars, title: title.trim(), text: text.trim(), at: Date.now() }
    onSeal(note, el); (document.activeElement as HTMLElement | null)?.blur()
    if (!calm()) {
      for (let i = 0; i < 30 && b.ink.busy; i++) await wait(80)
      // the last stroke: a flourish under the final line, drawn by the same nib
      const o = b.offset(el), size = parseFloat(getComputedStyle(b.field).fontSize), w = el.offsetWidth, e = b.ink.end(), x = Math.max(o.x, Math.min(o.x + e.x - 20, w - o.x - 190)), y = o.y + b.ink.bottom() + size * 0.62, p = swash.current!
      p.setAttribute('d', `M${x} ${y}c34-15 74 9 112-3s30-20 8-16-70 32-34 32 62-14 84-20`); const L = p.getTotalLength(); p.style.strokeDasharray = `${L}`; p.style.strokeDashoffset = `${L}`; p.style.opacity = '1'
      const a = { x: pen.x, y: pen.y }; await run(420, t => pen.to(a.x + (x - a.x) * t, a.y + (y - a.y) * t, Math.sin(t * 3.14) * 1.6)); await run(1050, t => { const q = p.getPointAtLength(L * t); p.style.strokeDashoffset = `${L * (1 - t)}`; pen.to(q.x, q.y, 0) })
      const z = { x: pen.x, y: pen.y }; await run(620, t => pen.to(z.x + (innerWidth) * t * t, z.y - 180 * t * t, t * 5)); await wait(120)
    }
    onFinished()
  }
  return <div className="sheet-scroll"><div className="sheet-wrap"><div ref={sheet} className="sheet" role="form" aria-label={`Your note about ${book.title}`} style={{ opacity: start && !calm() ? 1 : 0 }}>
    <PaperBack />
    <label htmlFor="note-text" className="sheet-prompt">What did you think about this story?</label>
    <StarInput value={stars} onChange={setStars} />
    <Ink id="note-title" label="Title, optional" value={title} onChange={setTitle} max={TITLE_LIMIT} single hint="A title, if you like" ready={ready} sheet={sheet} pen={pen} onFocusChange={f => { focused.current = f; if (!f && !busy) setTimeout(() => { if (!focused.current && !busy) rest() }, 120) }} />
    <Ink ref={body} id="note-text" label="Your note" value={text} onChange={v => { setText(v); setAsk(false) }} max={LIMIT} ready={ready} sheet={sheet} pen={pen} describedBy="note-left" onFocusChange={f => { focused.current = f; if (!f) setTimeout(() => { if (!focused.current && !sheet.current?.dataset.busy) rest() }, 120) }} />
    <div className="sheet-foot" data-busy={busy || undefined}>
      <div><p id="note-left" className="m-0 tabular-nums" aria-live={left <= 20 ? 'polite' : 'off'}>{ask ? 'Write a few words first.' : `${left} characters left`}</p><p className="m-0">{local ? 'Saved on this device only.' : 'Other readers will see this note.'}</p><button className="quill-link" disabled={busy} onClick={onCancel}>Not now</button></div>
      <button className="seal" disabled={busy} onClick={() => { sheet.current!.dataset.busy = '1'; if (!text.trim()) delete sheet.current!.dataset.busy; void finish() }} aria-label="Seal My Note"><Wax><g fill="#ffe1cf" fontFamily="Cinzel, serif" fontWeight="700" fontSize="15" textAnchor="middle"><text x="60" y="47">Seal</text><text x="60" y="65">My</text><text x="60" y="83">Note</text></g></Wax></button>
    </div>
    <svg className="swash" aria-hidden="true"><path ref={swash} fill="none" stroke="#1c2346" strokeWidth="1.9" strokeLinecap="round" style={{ opacity: 0 }} /></svg>
    <Pen ctl={pen} />
  </div></div></div>
}
const run = (ms: number, f: (t: number) => void) => new Promise<void>(done => { const s = performance.now(); const k = (n: number) => { const t = Math.min(1, (n - s) / ms); f(t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2); if (t < 1) requestAnimationFrame(k); else done() }; requestAnimationFrame(k) })

function Letter({ note, start, onEdit, onDelete, onBack }: { note: Note; start: DeskRect | null; onEdit(): void; onDelete(): Promise<boolean>; onBack(): void }) {
  const sheet = useRef<HTMLDivElement>(null), [sure, setSure] = useState(false), [failed, setFailed] = useState(false); useRise(start, sheet)
  return <div className="sheet-scroll"><div className="sheet-wrap"><article ref={sheet} className="sheet" aria-label="Your note" style={{ opacity: start && !calm() ? 1 : 0 }}>
    <PaperBack /><p className="sheet-prompt">Your note</p><Stars n={note.stars} size={26} />
    {note.title && <h3 className="hand hand-title">{note.title}</h3>}<p className="hand hand-body">{note.text}</p>
    <div className="sheet-foot sheet-links">{sure ? <><span role="alert">{failed ? 'It could not be deleted. Try again.' : 'Delete this note for good?'}</span><button className="quill-link" onClick={async () => { if (!await onDelete()) setFailed(true) }}>Delete note</button><button autoFocus className="quill-link" onClick={() => { setSure(false); setFailed(false) }}>Keep it</button></> : <><button className="quill-link" onClick={onEdit}>Edit</button><button className="quill-link" onClick={() => setSure(true)}>Delete</button><button className="quill-link" onClick={onBack}>Back to the desk</button></>}</div>
  </article></div></div>
}

/** Every reader's note about one comic, on a single long page. */
export function ReadersNotes({ book, onClose }: { book: Book; onClose(): void }) {
  const s = useNotes(), mine = myNote(s, book.id), others = otherNotes(s, book.id), date = (at: number) => at ? new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : ''
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose() } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true) }, [onClose])
  const entry = (n: Note, who: string, k: string) => <article key={k} className="entry"><Stars n={n.stars} />{n.title && <h4 className="hand hand-title">{n.title}</h4>}<p className="hand hand-body">{n.text}</p><p className="entry-by">{who}{n.at ? `, ${date(n.at)}` : ''}</p></article>
  return <motion.div data-notes role="dialog" aria-modal="true" aria-labelledby="notes-h" className="sheet-scroll z-20 bg-[rgba(9,4,2,.8)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={e => { if (!(e.target as HTMLElement).closest('.sheet')) onClose() }}>
    <div className="sheet-wrap"><motion.div className="sheet" initial={{ y: 26 }} animate={{ y: 0, transition: { duration: 0.6, ease: EASE } }}>
      <PaperBack /><h3 id="notes-h" className="sheet-prompt">Readers' notes</h3><p lang={book.lang} className="entry-by mt-0">{book.title}</p>
      {mine && entry(mine, 'You', 'me')}
      {others.map(o => entry(o.note, 'A fellow reader', o.id))}
      {!others.length && <p className="entry-empty">{s.status === 'loading' ? (s.slow ? "Other readers' notes can't be reached right now." : 'Unfolding the notes…') : s.status === 'local' ? (online ? "Other readers' notes can't be reached right now." : "Other readers' notes appear here when you open the library signed in to Claude.") : mine ? 'No other notes yet. Yours is the first.' : 'No notes yet. Finish the story and leave the first one.'}</p>}
      {others.length > 0 && s.slow && <p className="entry-empty">This list may be out of date.</p>}
      <div className="sheet-foot sheet-links"><button autoFocus className="quill-link" onClick={onClose}>Close</button></div>
    </motion.div></div>
  </motion.div>
}
