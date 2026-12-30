import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { handleOf } from '../backend/identity'
import { library } from '../backend/presence'
import { Portrait } from '../live/bits'
import { Card } from '../live/People'
import { introduce, useLive } from '../live/store'
import { AVATARS } from '../live/types'
import { answer, cohost, finish, giveTable, handOver, invite, LONG, remove, SEATS, setOpen, useGroups, type Ask, type Group } from './store'
/* What the host of a long table has at hand: who asks for a chair, who sits where, and how open the table is. */

/** A question for the host. It waits at the edge and never covers the page. */
export function Asking({ asks, full, lift }: { asks: Ask[]; full: boolean; lift: boolean }) {
  const a = asks.find(q => q.state === 'asked'), more = asks.filter(q => q.state === 'asked').length - 1
  return <div className={`callers group-asks${lift ? ' lift' : ''}`} role="status" aria-live="polite"><AnimatePresence mode="wait">{a && <motion.div key={a.user} className="caller" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><Portrait avatar={a.who.avatar} w={46} h={58} /><div className="min-w-0"><p className="m-0"><b>{a.who.name}</b> <span className="handle">{handleOf(a.user, a.who.name)}</span><br />asks for a chair{more > 0 && <span className="handle">, {more} more waiting</span>}</p>{a.note && <p className="caller-text">{a.note}</p>}
    <div className="caller-foot"><button className="mini" disabled={full} onClick={() => void answer(a.user, true)}>{full ? 'Table is full' : 'Accept'}</button><button className="link t-ui" onClick={() => void answer(a.user, false)}>Decline</button></div></div></motion.div>}</AnimatePresence></div>
}
/** The answer to my own question, or an invitation, wherever I am in the library. */
export function Answered({ r, host, onSit, onNo }: { r: Ask; host: string; onSit(): void; onNo(): void }) {
  return <motion.div className="callers group-asks" role="status" aria-live="polite" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><div className="caller"><div className="min-w-0"><p className="m-0"><b>{host}</b> {r.state === 'invited' ? `invites you to the ${LONG[r.table]}.` : `said yes. Your chair at the ${LONG[r.table]} is waiting.`}</p><div className="caller-foot"><button className="mini" onClick={onSit}>Take the seat</button><button className="link t-ui" onClick={onNo}>Not now</button></div></div></div></motion.div>
}
/** Asking for a chair: my name if I have none yet, and a few words if I like. */
export function AskCard({ table, host, onClose, onSend }: { table: number; host: string; onClose(): void; onSend(note: string): void }) {
  const { me } = useLive(), [name, setName] = useState(me.name), [face, setFace] = useState(me.avatar), [note, setNote] = useState(''), had = !!me.name
  return <Card label={`Ask for a chair at the ${LONG[table]}`} onClose={onClose}><form onSubmit={e => { e.preventDefault(); if (name.trim() !== me.name || face !== me.avatar) introduce({ ...(name.trim() && { name: name.trim() }), avatar: face }); onSend(note) }}><h3 className="card-title">Ask for a chair</h3><p className="card-note">{host} sees your name, your character and your message.</p>
    <label className="field"><span>Your name</span><input value={name} maxLength={24} autoComplete="nickname" onChange={e => setName(e.target.value)} /></label>
    {!had && <fieldset className="choices"><legend>Your character</legend><div className="pick-faces">{AVATARS.map((a, i) => <label key={a}><input type="radio" name="ask-face" checked={face === i} onChange={() => setFace(i)} aria-label={a} /><Portrait avatar={i} w={64} h={78} /></label>)}</div></fieldset>}
    <label className="field"><span>Message (optional)</span><textarea rows={2} value={note} maxLength={140} onChange={e => setNote(e.target.value)} /></label>
    <div className="card-foot"><button className="plaque t-ui">Send request</button><button type="button" className="link t-ui" onClick={onClose}>Not now</button></div></form></Card>
}
/** The host's own card: privacy, people, invitations, and the end of the session. */
export function TableCard({ g, asks, onClose, onEnd, onComic }: { g: Group; asks: Ask[]; onClose(): void; onEnd(): void; onComic(): void }) {
  const S = useGroups(), full = g.members.length >= SEATS, around = [...library.people.values()].filter(p => p.inside && !g.members.some(m => m.id === p.id) && !asks.some(a => a.user === p.id && a.state === 'asked')), waiting = asks.filter(a => a.state === 'asked'), stateOf = (id: string) => asks.find(a => a.user === id)?.state, [sure, setSure] = useState<string | null>(null)
  return <Card label="Your table" onClose={onClose} wide><h3 className="card-title" tabIndex={-1} data-first>{LONG[g.table]}</h3><p className="card-note">You are the host. {g.members.length} of {SEATS} seats taken.</p>
    <fieldset className="choices"><legend>Who may sit down</legend>
      <label className="choice"><input type="radio" name="table-open" checked={!g.open} onChange={() => void setOpen(false)} /><span><b>Private table</b>Visitors ask first, or you invite them.</span></label>
      <label className="choice"><input type="radio" name="table-open" checked={g.open} onChange={() => void setOpen(true)} /><span><b>Open table</b>Everybody sees that company is welcome. They still ask you first.</span></label></fieldset>
    {waiting.length > 0 && <fieldset className="choices"><legend>Waiting for you</legend>{waiting.map(a => <div key={a.user} className="host-line"><Portrait avatar={a.who.avatar} w={34} h={43} /><span className="min-w-0"><b>{a.who.name}</b><small>{handleOf(a.user, a.who.name)}{a.note && `: ${a.note}`}</small></span><span className="host-acts"><button className="mini" disabled={full} onClick={() => void answer(a.user, true)}>Accept</button><button className="link t-ui" onClick={() => void answer(a.user, false)}>Decline</button></span></div>)}</fieldset>}
    <fieldset className="choices"><legend>At the table</legend>{g.members.map(m => <div key={m.id} className="host-line"><Portrait avatar={m.who.avatar} w={34} h={43} /><span className="min-w-0"><b>{m.me ? 'You' : m.who.name}</b><small>{handleOf(m.id, m.who.name)}{m.me ? ', host' : m.id === g.cohost ? ', co-host' : ''}{g.reading && m.id === g.lead ? ', turns the pages' : ''}</small></span>
      {!m.me && <span className="host-acts">{sure === m.id ? <><button className="mini" onClick={() => { setSure(null); void remove(m.id) }}>Yes, remove</button><button className="link t-ui" onClick={() => setSure(null)}>Keep</button></> : <>{g.reading && m.id !== g.lead && <button className="link t-ui" onClick={() => void handOver(m.id)}>Let them turn</button>}<button className="link t-ui" onClick={() => void cohost(m.id === g.cohost ? null : m.id)}>{m.id === g.cohost ? 'End co-host' : 'Make co-host'}</button><button className="link t-ui" onClick={() => { void giveTable(m.id); onClose() }}>Make host</button><button className="link t-ui warn" onClick={() => setSure(m.id)}>Remove</button></>}</span>}</div>)}
      <p className="card-note">The co-host takes over if you leave. Without one, it is whoever has sat here longest.</p></fieldset>
    <fieldset className="choices"><legend>Invite somebody</legend>{full ? <p className="card-note">All six seats are taken.</p> : !around.length ? <p className="card-note">Nobody else is in the library right now.</p> : around.map(p => { const s = stateOf(p.id); return <div key={p.id} className="host-line"><Portrait avatar={p.avatar} w={34} h={43} /><span className="min-w-0"><b>{p.name}</b><small>{handleOf(p.id, p.name)}{p.area && `, ${p.area}`}</small></span><span className="host-acts">{s === 'invited' || s === 'yes' ? <small>Invited</small> : <button className="link t-ui font-semibold" onClick={() => void invite(p.id)}>Invite</button>}</span></div> })}</fieldset>
    {S.note && <p role="status" className="card-note">{S.note}</p>}
    <div className="card-foot">{g.reading && <button className="link t-ui font-semibold" onClick={() => { onClose(); onComic() }}>Change comic</button>}{g.reading && <button className="link t-ui font-semibold" onClick={() => { void finish(); onClose() }}>End the reading</button>}<button className="link t-ui font-semibold warn" onClick={onEnd}>End the session for everyone</button></div></Card>
}
/** The host gets up while others sit there: who takes over, or is it over for all? */
export function LeaveCard({ g, onClose, onLeave, onEnd }: { g: Group; onClose(): void; onLeave(): void; onEnd(): void }) {
  const next = g.members.find(m => m.id === g.cohost) ?? g.members.filter(m => !m.me)[0]
  return <Card label="Leave your table" onClose={onClose}><h3 className="card-title">Leave your table?</h3><p className="card-note">{g.cohost ? `${next?.who.name} is your co-host and takes over as host.` : 'Somebody else at the table takes over as host. To choose who, make them co-host first.'} The others go on reading.</p><div className="card-foot"><button className="plaque t-ui" onClick={onLeave}>Leave</button><button className="link t-ui font-semibold warn" onClick={onEnd}>End the session for everyone</button><button className="link t-ui" onClick={onClose}>Stay</button></div></Card>
}
