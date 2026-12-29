import { useSyncExternalStore } from 'react'
import { online } from '../backend/client'
import { arrive, logOut, onIdentity, openStudio, useMe, whoIs, type Me } from '../backend/identity'
/* A library account: a reader's name, and whether they publish. The visitor is recognised by the
   signed-in identity of the page, so the library never asks for a password. With no such identity
   (a local copy, or a visitor who is signed out) the account is kept in this browser only. */
export interface Account { name: string; role: 'reader' | 'creator'; pen: string; bio: string; since: number }
export interface AuthState { status: 'loading' | 'ready'; cloud: boolean; uid: string; owner: boolean; known: Account | null; account: Account | null }
export interface Snap { id: string; exists: boolean; data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean } }
export interface Ref { get(): Promise<Snap>; set(d: object): Promise<void>; update(d: object): Promise<void>; delete(): Promise<void> }
export interface DB { doc(p: string): Ref; collection(p: string): { get(): Promise<{ docs: Snap[] }> } }
export interface Assets { upload(b: Blob): Promise<{ id: string }>; delete(id: string): Promise<unknown> }
type Claude = { use(n: string): Promise<unknown> }
const A = 'comic-library-account', S = 'comic-library-session'
export const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') as T | null } catch { return null } }
export const keep = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } }
const text = (v: unknown, n: number) => typeof v === 'string' ? v.slice(0, n) : ''
const clean = (v: unknown): Account | null => { const a = v as Partial<Account> | null | undefined; return a && typeof a === 'object' && text(a.name, 24).trim() ? { name: text(a.name, 24), role: a.role === 'creator' ? 'creator' : 'reader', pen: text(a.pen, 40), bio: text(a.bio, 240), since: Number(a.since) || Date.now() } : null }
let state: AuthState = { status: 'loading', cloud: false, uid: 'local', owner: false, known: null, account: null }; const subs = new Set<() => void>(), put = (p: Partial<AuthState>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const auth = () => state; export let db: DB | null = null; export let assets: Assets | null = null
let booted: Promise<void> | null = null
/** On the real site the account is the Supabase one: a guest has none yet. */
const from = (m: Me): Partial<AuthState> => { const a: Account | null = m.uid && !m.guest ? { name: m.name || m.email.split('@')[0], role: m.pen ? 'creator' : 'reader', pen: m.pen?.name ?? '', bio: m.pen?.bio ?? '', since: m.since } : null; return { status: m.status === 'loading' ? 'loading' : 'ready', cloud: m.status === 'ready', uid: m.uid || 'none', owner: m.admin, known: a, account: a } }
export const boot = () => booted ??= (async () => {
  if (online) { onIdentity(m => put(from(m))); await arrive(); return put(from(whoIs())) }
  const c = (window as unknown as { claude?: Claude }).claude, session = read<string>(S), local = () => { const known = clean(read(A)); put({ status: 'ready', cloud: false, known, account: session ? known : null }) }
  if (!c) return local(); const late = setTimeout(local, 9000) // never keep a visitor waiting for a sign-in that will not come
  try {
    const [d, u] = await Promise.all([c.use('db'), c.use('user')]) as [DB | null, { id(): Promise<string | null>; isOwner(): Promise<boolean> } | null], uid = await u?.id() ?? null
    if (!d || !uid) { clearTimeout(late); return local() } const [s, owner] = await Promise.all([d.doc(`data/users/${uid}/account`).get(), u!.isOwner().catch(() => false)]); clearTimeout(late); db = d
    const known = s.exists ? clean(s.data()) : null; put({ status: 'ready', cloud: true, uid, owner, known, account: session === uid ? known : null }); assets = await c.use('assets').catch(() => null) as Assets | null
  } catch { clearTimeout(late); local() }
})()
const useCloud = () => { const m = useMe(), s = from(m); state = { ...state, ...s }; return state }
const useLocal = () => useSyncExternalStore(f => { subs.add(f); void boot(); return () => { subs.delete(f) } }, () => state)
async function save(a: Account) { if (db && state.cloud) await db.doc(`data/users/${state.uid}/account`).set({ ...a }); else keep(A, a); keep(S, state.uid); put({ known: a, account: a }) }
/** Sign in, making the account the first time. */
export async function signIn(name: string) { if (db && state.cloud && !state.known) { const s = await db.doc(`data/users/${state.uid}/account`).get(), k = s.exists ? clean(s.data()) : null; if (k) put({ known: k }) } return save(state.known ? { ...state.known, name: name.trim().slice(0, 24) } : { name: name.trim().slice(0, 24), role: 'reader', pen: '', bio: '', since: Date.now() }) }
export const useAuth = online ? useCloud : useLocal
export const becomeCreator = (pen: string, bio: string) => online ? openStudio(pen, bio) : save({ ...state.account!, role: 'creator', pen: pen.trim().slice(0, 40), bio: bio.trim().slice(0, 240) })
export const signOut = () => { if (online) return void logOut(); keep(S, null); put({ account: null }) }
