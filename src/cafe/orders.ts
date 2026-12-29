import { useSyncExternalStore } from 'react'
import { call, online, sb } from '../backend/client'
import { onIdentity, whoIs } from '../backend/identity'
/* Orders at the counter. Each one is a row in the database, and its status is whatever the library's staff page set it to. */
export type State = 'received' | 'preparing' | 'ready' | 'completed' | 'cancelled'
const RANK: State[] = ['received', 'preparing', 'ready', 'completed', 'cancelled']
export interface MenuItem { id: string; name: string; note: string; available: boolean }
export interface Order { id: string; number: string; instructions: string; status: State; created_at: string; user_id: string; items: { item_id: string; name: string; quantity: number }[] }
export const WORD: Record<State, string> = { received: 'Received', preparing: 'Being prepared', ready: 'Ready', completed: 'Collected', cancelled: 'Cancelled' }
export interface Counter { menu: MenuItem[]; orders: Order[]; status: 'loading' | 'ready' | 'failed' }
let state: Counter = { menu: [], orders: [], status: 'loading' }; const subs = new Set<() => void>(), put = (p: Partial<Counter>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
/** How far my own order has come on this page. What the database says may be older, and never sets it back. */
const mine = new Map<string, State>(), newest = (o: Order): Order => { const m = mine.get(o.id); return m && RANK.indexOf(m) > RANK.indexOf(o.status) ? { ...o, status: m } : o }
let steps: Promise<unknown> = Promise.resolve()
/** The barista has got further with my order. Told to the database one step after the other, so the staff page follows. */
export function advance(id: string | null, status: State) {
  if (!id || !sb) return; const now = mine.get(id); if (now && RANK.indexOf(now) >= RANK.indexOf(status)) return; mine.set(id, status); put({ orders: state.orders.map(newest) })
  steps = steps.then(async () => { const { error } = await sb!.rpc('order_step', { p_id: id, p_status: status }); if (error) console.warn('Order status not saved:', error.message) }).catch(() => { })
}
const FIELDS = 'id,number,instructions,status,created_at,user_id,items:coffee_order_items(item_id,name,quantity)'
export async function reload() {
  const { uid } = whoIs(); if (!uid) return; const [m, o] = await Promise.all([sb!.from('menu_items').select('id,name,note,available').order('sort'), sb!.from('coffee_orders').select(FIELDS).eq('user_id', uid).order('created_at', { ascending: false }).limit(8)])
  if (m.error || o.error) return put({ status: 'failed' }); put({ menu: m.data, orders: (o.data as unknown as Order[]).map(newest), status: 'ready' })
}
let booted = false
function boot() { if (booted || !online) return; booted = true; let ch: ReturnType<NonNullable<typeof sb>['channel']> | null = null; onIdentity(m => { if (ch) void sb!.removeChannel(ch); ch = sb!.channel('counter:' + m.uid).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'coffee_orders', filter: 'user_id=eq.' + m.uid }, p => put({ orders: state.orders.map(o => o.id === p.new.id ? newest({ ...o, status: p.new.status as State }) : o) })).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'menu_items' }, () => void reload()).subscribe(s => { if (s === 'SUBSCRIBED') void reload() }); void reload() }) }
export const useCounter = () => useSyncExternalStore(f => { subs.add(f); boot(); return () => { subs.delete(f) } }, () => state)
export async function placeOrder(items: Map<string, number>, note: string): Promise<Order> { const r = await call<Order>('place_order', { p_items: [...items].map(([id, quantity]) => ({ id, quantity })), p_note: note }); await reload(); return state.orders.find(o => o.id === r.id) ?? { ...r, items: [] } }
export async function cancelOrder(id: string) { const ok = await call<boolean>('cancel_order', { p_id: id }); await reload(); return ok }
/* ---------- for the staff page ---------- */
export async function openOrders(): Promise<Order[]> { const { data, error } = await sb!.from('coffee_orders').select(FIELDS).order('created_at', { ascending: false }).limit(100); if (error) throw error; return data as unknown as Order[] }
export const setStatus = (id: string, status: State) => call('set_order_status', { p_id: id, p_status: status })
export async function setAvailable(id: string, available: boolean) { const { error } = await sb!.from('menu_items').update({ available }).eq('id', id); if (error) throw error; await reload() }
export const onOrders = (f: () => void) => { const ch = sb!.channel('staff').on('postgres_changes', { event: '*', schema: 'public', table: 'coffee_orders' }, f).subscribe(); return () => { void sb!.removeChannel(ch) } }
