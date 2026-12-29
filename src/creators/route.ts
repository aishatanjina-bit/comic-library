import { useSyncExternalStore } from 'react'
/* Pages that are not the 3D library live behind "#/": #/for-creators, #/sign-in, #/creator/studio ...
   Everything else after the # belongs to the library and is left alone. */
export const HOME = '/for-creators', STUDIO = '/creator/studio', UPLOAD = STUDIO + '/upload'
export const SECTIONS = ['comics', 'upload', 'drafts', 'submitted', 'status', 'published', 'stats', 'review'] as const
export type Section = typeof SECTIONS[number]
export interface Route { path: string; query: URLSearchParams }
const parse = (): Route | null => { const h = location.hash; if (!h.startsWith('#/')) return null; const i = h.indexOf('?'); return { path: (i < 0 ? h.slice(1) : h.slice(1, i)).replace(/\/+$/, '') || '/', query: new URLSearchParams(i < 0 ? '' : h.slice(i + 1)) } }
let now = parse(); const subs = new Set<() => void>(), read = () => { now = parse(); subs.forEach(f => f()) }
addEventListener('hashchange', read); addEventListener('popstate', read)
export const useRoute = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => now)
export const href = (path: string, query?: Record<string, string>) => '#' + path + (query ? '?' + new URLSearchParams(query) : '')
export function go(path: string, query?: Record<string, string>, replace = false) { const u = href(path, query); if (replace) { history.replaceState(null, '', u); read() } else location.hash = u }
/** Only our own pages may be a place to come back to. */
export const safeNext = (n: string | null) => n && /^\/(for-creators|become-a-creator|creator\/studio(\/[a-z]+)?|staff\/orders|me|notes|comic\/[a-z0-9-]+)$/.test(n) ? n : HOME
/** Back into the library, to the spot the visitor left. */
let left = ''; addEventListener('hashchange', e => { const o = new URL(e.oldURL).hash; if (!o.startsWith('#/') && location.hash.startsWith('#/')) left = o })
export const toLibrary = () => { location.hash = left || '' }
