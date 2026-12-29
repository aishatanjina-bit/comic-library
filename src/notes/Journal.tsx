import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { dropNote, flushNote, loadNotes, newNote, useBookNotes, writeNote, type BookNote } from '../backend/notes'
import { PaperBack } from './parts'
/* A reading journal that lies next to the open book. Only its owner ever sees it. */
const EASE = [0.23, 1, 0.32, 1] as const
export const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
export const headOf = (n: BookNote) => n.title.trim() || n.content.trim().split('\n')[0].slice(0, 80) || 'Untitled note'
export const dates = (n: BookNote) => day(n.updated) !== day(n.created) ? `${day(n.created)}, changed ${day(n.updated)}` : day(n.created)
/** One note, open for writing. It saves itself. */
export function Leaf({ note, page, onGo, onDone, done = 'All notes' }: { note: BookNote; page: number | null; onGo?(page: number): void; onDone(): void; done?: string }) {
  const { list, saving } = useBookNotes(), n = list.find(q => q.id === note.id) ?? note, s = saving[n.id], [sure, setSure] = useState(false), [err, setErr] = useState(''), box = useRef<HTMLTextAreaElement>(null), text = useRef(n); text.current = n
  const set = (p: Partial<BookNote>) => { const v = { ...text.current, ...p }; if (v.title.trim() || v.content.trim() || list.some(q => q.id === v.id)) writeNote(v); else text.current = v }
  useEffect(() => { box.current?.focus({ preventScroll: true }); return () => { const v = text.current; flushNote(v.id); if (!v.title.trim() && !v.content.trim()) void dropNote(v.id) } }, [])
  useEffect(() => { const e = box.current; if (!e) return; e.style.height = 'auto'; e.style.height = Math.max(e.scrollHeight, 220) + 'px' }, [n.content])
  return <div className="journal-leaf">
    <p className="journal-bar"><button className="quill-link" onClick={onDone}>{done}</button><span role="status">{s === 'saving' ? 'Saving' : s === 'failed' ? 'Not saved yet. Kept in this browser, trying again.' : s === 'saved' ? 'Saved' : list.some(q => q.id === n.id) ? '' : 'Saves by itself'}</span></p>
    <input id="note-title" className="journal-title" aria-label="Title, if you like" placeholder="Title, if you like" value={n.title} maxLength={120} autoComplete="off" onChange={e => set({ title: e.target.value })} />
    <textarea id="note-text" ref={box} className="journal-text" aria-label="Your note" placeholder="What stays with you?" value={n.content} maxLength={8000} onChange={e => set({ content: e.target.value })} />
    <p className="journal-foot">{n.page ? <>{onGo ? <button className="quill-link" onClick={() => onGo(n.page!)}>Page {n.page}</button> : <span>Page {n.page}</span>}<button className="quill-link" onClick={() => set({ page: null })}>Without a page</button></> : null}{page && page !== n.page ? <button className="quill-link" onClick={() => set({ page })}>{n.page ? `Move to page ${page}` : `Add page ${page}`}</button> : null}</p>
    <p className="journal-foot"><span>{dates(n)}</span>{sure ? <><span>Delete this note?</span><button autoFocus className="quill-link" onClick={() => void dropNote(n.id).then(ok => ok ? onDone() : setErr('It could not be deleted. Try again.'))}>Delete</button><button className="quill-link" onClick={() => setSure(false)}>Keep it</button></> : <button className="quill-link" onClick={() => setSure(true)}>Delete</button>}{err && <span role="alert">{err}</span>}</p>
  </div>
}
export interface JournalBook { id: string; title: string; lang?: string }
/** Notes for This Book: beside the page on a wide screen, over it on a phone. */
export function Journal({ book, page, start, fixed, onGo, onClose }: { book: JournalBook; page: number | null; start: 'list' | 'new' | string; fixed?: boolean; onGo(page: number): void; onClose(): void }) {
  const { status, list } = useBookNotes(), mine = list.filter(n => n.bookId === book.id && (n.title.trim() || n.content.trim())), [at, setAt] = useState<BookNote | null>(() => start === 'new' ? newNote(book.id, page) : null), begin = useRef(start === 'list' || start === 'new' ? '' : start)
  useEffect(() => { void loadNotes() }, []); useEffect(() => { if (!begin.current) return; const n = list.find(q => q.id === begin.current); if (n) { begin.current = ''; setAt(n) } }, [list])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); if (at) setAt(null); else onClose() } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true) }, [at, onClose])
  const go = useCallback((p: number) => { onGo(p); if (innerWidth < 900) onClose() }, [onGo, onClose])
  return <motion.aside className={`journal ${fixed ? 'journal-fixed' : ''}`} aria-label="Notes for This Book" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0, transition: { duration: 0.45, ease: EASE } }} exit={{ opacity: 0, x: 40, transition: { duration: 0.22 } }}>
    <div className="sheet journal-sheet"><PaperBack /><div className="journal-in">
      <header><div><h2 className="sheet-prompt">Notes for This Book</h2><p lang={book.lang} className="journal-book">{book.title}</p></div><button className="quill-link" onClick={onClose}>Close</button></header>
      {at ? <Leaf key={at.id} note={at} page={page} onGo={go} onDone={() => setAt(null)} /> : <>
        <button className="plaque t-ui journal-add" disabled={status === 'loading'} onClick={() => setAt(newNote(book.id, page))}>Add Note</button>
        {status === 'failed' ? <p role="alert">Your notes could not be fetched. Check your connection. <button className="quill-link" onClick={() => void loadNotes()}>Try again</button></p> : status === 'loading' ? <p role="status">Opening your notes.</p> : !mine.length ? <p>Nothing written about this book yet. Only you can read what you write here.</p> : <ul className="journal-list">{mine.map(n => <li key={n.id}><button className="journal-open" onClick={() => setAt(n)}><b>{headOf(n)}</b>{n.title.trim() && n.content.trim() && <span>{n.content.trim().slice(0, 110)}</span>}</button><p><span>{dates(n)}</span>{n.page && <button className="quill-link" onClick={() => go(n.page!)}>Page {n.page}</button>}</p></li>)}</ul>}</>}
    </div></div></motion.aside>
}
