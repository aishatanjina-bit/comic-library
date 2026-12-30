import { createClient, type SupabaseClient } from '@supabase/supabase-js'
/* The one connection to Supabase. Only the project address and the publishable (anon) key are used here: both are
   meant to be public, and Row Level Security decides what each visitor may see. Without them the site is not connected. */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined, key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined
if (key && /^sb_secret_|service_role/.test(key + (() => { try { return atob(key.split('.')[1] ?? '') } catch { return '' } })())) throw new Error('This is a secret key. Use the publishable (anon) key in the browser.')
export const sb: SupabaseClient | null = url && key ? createClient(url, key, { auth: { flowType: 'pkce', storageKey: 'comic-library-auth' }, realtime: { params: { eventsPerSecond: 12 }, worker: typeof Worker !== 'undefined' /* the line stays open while the tab is in the background */ } }) : null
export const online = !!sb, address = url ?? '', publicKey = key ?? ''
/** Turn a refusal into something a visitor can act on. */
export const why = (e: unknown, other: string) => { const m = String((e as Error | null)?.message ?? e); return /slow_down/.test(m) ? 'That was a lot at once. Wait a little and try again.' : /Failed to fetch|NetworkError|Load failed/i.test(m) ? 'There is no connection right now. Try again in a moment.' : other }
/** Call a database function, or throw. */
export async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> { const { data, error } = await sb!.rpc(fn, args); if (error) throw error; return data as T }
