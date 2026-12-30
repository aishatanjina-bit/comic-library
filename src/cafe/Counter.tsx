import { useCounter } from './orders'
import { FOODS, useCase, type Food } from './pastry'
import { DRINKS, type Drink } from './prints'
/* Ordering at the counter: say what you would like, and it is being made, or taken out of the glass case. The order is written down meanwhile. */
export function Counter({ onBrew, onFood, wait, said }: { onBrew(d: Drink): void; onFood(f: Food): void; /** The case is being asked. */ wait: boolean; /** Why the last wish could not be met. */ said: string }) {
  const { menu } = useCounter(), { left } = useCase(), known = (id: string) => menu.find(m => m.id === id), off = (id: string) => known(id)?.available === false
  return <><h2 className="t-dept m-0 font-serif font-semibold text-[#f3ead8]" aria-live="polite">What can I get you?</h2>
    <ul className="drinks" aria-label="Drinks">{DRINKS.map(d => <li key={d.id}><button disabled={off(d.id)} onClick={() => onBrew(d.id)}><b>{known(d.id)?.name ?? d.name}</b><span>{off(d.id) ? 'Not available today' : known(d.id)?.note ?? d.note}</span></button></li>)}</ul>
    <ul className="drinks foods" aria-label="From the glass case">{FOODS.map(f => <li key={f.id}><button disabled={wait || !left[f.id] || off(f.id)} onClick={() => onFood(f.id)}><b>{f.name}</b><span>{off(f.id) ? 'Not available today' : left[f.id] ? `${left[f.id]} left` : 'Sold out for now'}</span></button></li>)}</ul>
    {said && <p role="alert" className="t-ui m-0 text-[#f3ead8]">{said}</p>}</>
}
