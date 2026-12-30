import { useSyncExternalStore } from 'react'
import { call, online, sb } from '../backend/client'
import { reload } from './orders'
/* What lies in the glass case, and how much of it is left. The case is the same one for everybody: the database counts, and a page only shows it. */
export const FOODS = [
  { id: 'croissant', name: 'Croissant', note: 'All butter, baked this morning', full: 7 }, { id: 'pain', name: 'Pain au chocolat', note: 'Two sticks of dark chocolate', full: 6 }, { id: 'muffin', name: 'Muffin', note: 'Blueberry or chocolate', full: 6 },
  { id: 'cookie', name: 'Cookie', note: 'Chocolate chip, still soft', full: 6 }, { id: 'bun', name: 'Cinnamon bun', note: 'Rolled by hand, lightly iced', full: 6 }, { id: 'baguette', name: 'Baguette', note: 'Cheese, tomato and leaves', full: 3 },
] as const
export type Food = typeof FOODS[number]['id']
export const foodOf = (id: string | null) => FOODS.find(f => f.id === id)
export type Left = Record<Food, number>
/** `shared`: the count comes from the database. Until update 8 has been run there, each page counts for itself. */
export interface Case { left: Left; shared: boolean }
const whole = () => Object.fromEntries(FOODS.map(f => [f.id, f.full])) as Left
let state: Case = { left: whole(), shared: false }; const subs = new Set<() => void>(), put = (left: Partial<Left>, shared = state.shared) => { state = { left: { ...state.left, ...left }, shared }; subs.forEach(f => f()) }
type Row = { id: string; remaining: number }
const rows = (l: Row[]) => Object.fromEntries(l.filter(r => foodOf(r.id)).map(r => [r.id, r.remaining])) as Partial<Left>
let begun = false, timer = 0
/** Look into the case. The database also puts out a fresh tray here, when one is due. */
export async function look() { if (!sb) return; const { data, error } = await sb.rpc('case_now'); if (error) return; put(rows(data as Row[]), true) }
/** From the first look on, the page is told of everything that is taken. */
export function watchCase() {
  if (begun || !online) return; begun = true
  void look().then(() => { if (!state.shared) return; sb!.channel('case').on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'pastries' }, p => put(rows([p.new as Row]))).subscribe(s => { if (s === 'SUBSCRIBED') void look() }); timer ||= window.setInterval(() => { if (!document.hidden) void look() }, 60000) })
}
export const caseNow = () => state
export const onCase = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useCase = () => useSyncExternalStore(onCase, () => state)
/** One of these, please. Resolves to the order's id (null while pages count for themselves), and says no if the last one has just gone. */
export async function buy(id: Food): Promise<string | null> {
  if (online && state.shared) { const r = await call<{ id: string; remaining: number }>('order_food', { p_id: id }).catch((e: Error) => { void look(); throw e }); put({ [id]: r.remaining }); void reload(); return r.id }
  if (state.left[id] < 1) throw new Error('sold_out'); put({ [id]: state.left[id] - 1 }); return null
}
/** It was never handed over: back in the case. The database does the same by itself when an order is cancelled. */
export function putBack(id: Food) { if (!state.shared) put({ [id]: Math.min(foodOf(id)!.full, state.left[id] + 1) }) }
