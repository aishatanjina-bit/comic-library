import { useState, type FormEvent } from 'react'
import { why } from '../backend/client'
import { forgot, logIn, newPassword, saveCard, signUp, useMe } from '../backend/identity'
import { STUDIO, go, toLibrary } from './route'
import { introduce } from '../live/store'
import { Portrait } from '../live/bits'
import { AVATARS } from '../live/types'
/* Joining and signing in, with an email address and a password. */
const say = (e: unknown) => { const c = (e as { code?: string }).code ?? '', m = String((e as Error).message); return /user_already_exists|email_exists/.test(c) ? 'There is already an account with this address. Sign in instead.' : c === 'invalid_credentials' ? 'The address or the password is not right.' : c === 'email_not_confirmed' ? 'Open the letter we sent you first, and follow the link in it.' : c === 'weak_password' ? 'Choose a longer password: at least 8 characters, not a common one.' : /rate/.test(c + m) ? 'Too many tries. Wait a few minutes.' : /email/.test(c) ? 'That email address does not look right.' : why(e, 'That did not work. Try again in a moment.') }
export function Door({ next }: { next: string }) {
  const me = useMe(), [mode, setMode] = useState<'join' | 'in' | 'forgot'>('join'), [name, setName] = useState(me.name), [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState('')
  const send = async (e: FormEvent) => { e.preventDefault(); if (mode === 'join' && !name.trim()) return setErr('Write the name readers should see.'); if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Write your email address.'); if (mode !== 'forgot' && pw.length < 8) return setErr('A password has at least 8 characters.'); setBusy(true); setErr(''); try { if (mode === 'join') { if (await signUp(name.trim(), email.trim(), pw) === 'confirm') setSent(`We sent a letter to ${email}. Follow the link in it to finish joining.`) } else if (mode === 'in') await logIn(email.trim(), pw); else { await forgot(email.trim()); setSent(`If ${email} has an account, a link to choose a new password is on its way.`) } } catch (x) { setErr(say(x)) } setBusy(false) }
  if (sent) return <main className="narrow"><h1 tabIndex={-1} className="t-title">Check your letters</h1><p className="t-lead" role="status">{sent}</p></main>
  const turn = (m: typeof mode) => { setMode(m); setErr('') }
  return <main className="narrow"><h1 tabIndex={-1} className="t-title">{mode === 'join' ? 'Join the library' : mode === 'in' ? 'Welcome back' : 'A new password'}</h1><p className="t-lead">{mode === 'forgot' ? 'We will send you a link.' : next.startsWith(STUDIO) ? 'Sign in first, and you will go straight on to publishing.' : mode === 'join' ? 'Everything you did as a guest stays yours.' : 'Your messages, notes and comics are where you left them.'}</p>
    <form onSubmit={send} noValidate>{mode === 'join' && <label className="field"><span>Your name in the library</span><input value={name} maxLength={24} autoComplete="nickname" onChange={e => setName(e.target.value)} /></label>}
      <label className="field"><span>Email</span><input type="email" value={email} autoComplete="email" onChange={e => setEmail(e.target.value)} /></label>{mode !== 'forgot' && <label className="field"><span>Password</span><input type="password" value={pw} minLength={8} maxLength={72} autoComplete={mode === 'join' ? 'new-password' : 'current-password'} onChange={e => setPw(e.target.value)} /></label>}
      <p role="alert" className="err">{err}</p><button className="plaque t-ui" disabled={busy}>{busy ? 'One moment' : mode === 'join' ? 'Create account' : mode === 'in' ? 'Sign in' : 'Send the link'}</button></form>
    <p className="row">{mode !== 'in' && <button className="link t-ui font-semibold" onClick={() => turn('in')}>I have an account</button>}{mode !== 'join' && <button className="link t-ui font-semibold" onClick={() => turn('join')}>Create an account</button>}{mode === 'in' && <button className="link t-ui font-semibold" onClick={() => turn('forgot')}>Forgot the password</button>}</p>{mode === 'in' && me.guest && me.name && <p className="quiet">Signing in to another account leaves what you did as a guest behind.</p>}</main>
}
export function NewPassword() {
  const [pw, setPw] = useState(''), [err, setErr] = useState(''), send = async (e: FormEvent) => { e.preventDefault(); if (pw.length < 8) return setErr('A password has at least 8 characters.'); try { await newPassword(pw); go('/for-creators', undefined, true) } catch (x) { setErr(say(x)) } }
  return <main className="narrow"><h1 tabIndex={-1} className="t-title">Choose a new password</h1><form onSubmit={send} noValidate><label className="field"><span>New password</span><input type="password" value={pw} maxLength={72} autoComplete="new-password" onChange={e => setPw(e.target.value)} /></label><p role="alert" className="err">{err}</p><button className="plaque t-ui">Save it</button></form></main>
}
/** The card other visitors see: name, character and a line about you. */
export function Card() {
  const me = useMe(); return me.status === 'loading' ? <main className="narrow"><p role="status" className="t-lead">One moment.</p></main> : <CardForm key={me.uid} />
}
function CardForm() {
  const me = useMe(), [name, setName] = useState(me.name), [avatar, setAvatar] = useState(me.avatar), [bio, setBio] = useState(me.bio), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const send = async (e: FormEvent) => { e.preventDefault(); if (!name.trim()) return setErr('Write a name first.'); setBusy(true); setErr(''); try { await saveCard({ name, avatar, bio }); introduce({ name: name.trim(), avatar, bio: bio.trim() }); toLibrary() } catch (x) { setErr(say(x)) } setBusy(false) }
  return <main className="narrow"><h1 tabIndex={-1} className="t-title">Your name and character</h1><p className="t-lead">This is how other visitors see you in the hall.</p><form onSubmit={send} noValidate><label className="field"><span>Name</span><input value={name} maxLength={24} autoComplete="nickname" onChange={e => setName(e.target.value)} /></label>
    <fieldset className="faces"><legend>Character</legend>{AVATARS.map((a, i) => <label key={a}><input type="radio" name="face" checked={avatar === i} onChange={() => setAvatar(i)} aria-label={a} /><Portrait avatar={i} w={76} h={95} /></label>)}</fieldset>
    <label className="field"><span>About you <small>optional</small></span><input value={bio} maxLength={120} onChange={e => setBio(e.target.value)} /></label><p role="alert" className="err">{err}</p><button className="plaque t-ui" disabled={busy}>{busy ? 'Saving' : 'Save and go back'}</button></form></main>
}
