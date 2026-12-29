import { useEffect, useState } from 'react'
import { useMe } from '../backend/identity'
import { askFor, loadNotes, useBookNotes, type BookNote } from '../backend/notes'
import { BOOKS } from '../data/books'
import { Cover } from '../library/Cover'
import { Leaf, dates, headOf } from '../notes/Journal'
import { PaperBack } from '../notes/parts'
import { Go, Picture } from './bits'
import { comicOf } from './comics'
import { go, toLibrary } from './route'
/* Everything I ever wrote in a margin, from every book. */
type Known = { title: string; lang?: string; cover?: string }
export function MyNotes() {
  const { status, list } = useBookNotes(), me = useMe(), [at, setAt] = useState<BookNote | null>(null), [far, setFar] = useState<Record<string, Known>>({}), mine = list.filter(n => n.title.trim() || n.content.trim()).sort((a, b) => b.updated - a.updated)
  useEffect(() => { void loadNotes() }, [])
  const ids = [...new Set(mine.map(n => n.bookId))].filter(id => !BOOKS.some(b => b.id === id)).join(); useEffect(() => { for (const id of ids.split(',').filter(Boolean)) if (!far[id]) void comicOf(id).then(c => setFar(f => ({ ...f, [id]: c ? { title: c.title, cover: c.cover } : { title: 'A comic that is no longer here' } }))).catch(() => { }) }, [ids]) // eslint-disable-line
  const known = (id: string): Known => { const b = BOOKS.find(q => q.id === id); return b ? { title: b.title, lang: b.lang } : far[id] ?? { title: '' } }, read = (n: BookNote, page: number | null) => { if (BOOKS.some(b => b.id === n.bookId)) { askFor(n.bookId, page, n.id); toLibrary() } else go('/comic/' + n.bookId, page ? { page: String(page) } : undefined) }
  const book = (id: string) => { const b = BOOKS.find(q => q.id === id); return b ? <Cover b={b} className="note-cover" /> : <Picture r={far[id]?.cover ?? ''} alt={`Cover of ${far[id]?.title ?? 'a comic'}`} className="note-cover" /> }
  if (at) { const k = known(at.bookId); return <main className="wide-in note-page"><div className="sheet"><PaperBack /><div className="journal-in"><header><div><h1 tabIndex={-1} className="sheet-prompt" lang={k.lang}>{k.title}</h1></div><button className="quill-link" onClick={() => read(at, at.page)}>Open the book</button></header><Leaf key={at.id} note={at} page={null} onGo={p => read(at, p)} onDone={() => setAt(null)} done="My Notes" /></div></div></main> }
  return <main className="wide-in"><h1 tabIndex={-1} className="t-title">My Notes</h1><p className="t-lead">What you wrote while reading. Only you can see it.</p>
    {status === 'loading' ? <p role="status">Opening your notes.</p> : status === 'failed' ? <p role="alert">Your notes could not be fetched. Check your connection and open this page again.</p> : !mine.length ? <p>Nothing here yet. Open a comic and choose Add Note.</p> : <ul className="my-notes">{mine.map(n => { const k = known(n.bookId); return <li key={n.id}>{book(n.bookId)}<div><p lang={k.lang} className="note-book">{k.title}</p><h2 className="t-dept">{headOf(n)}</h2>{n.title.trim() && n.content.trim() && <p>{n.content.trim().slice(0, 180)}</p>}<p className="quiet">{dates(n)}{n.page ? `, page ${n.page}` : ''}</p><p className="row tight"><button className="link t-ui font-semibold" onClick={() => setAt(n)}>Open and edit</button><button className="link t-ui font-semibold" onClick={() => read(n, n.page)}>{n.page ? `Read from page ${n.page}` : 'Open the book'}</button></p></div></li> })}</ul>}
    {me.guest && mine.length > 0 && <p className="quiet">You are a guest, so these notes belong to this browser. <Go to="/sign-in" q={{ next: '/me' }} className="inline">Join the library</Go> to have them everywhere.</p>}</main>
}
