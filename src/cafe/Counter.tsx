import { DRINKS, type Drink } from './prints'
import { useCounter } from './orders'
/* Ordering at the counter: say what you would like, and it is being made. The order is written down meanwhile. */
export function Counter({ onBrew }: { onBrew(d: Drink): void }) {
  const { menu } = useCounter(), l = menu.length ? menu : DRINKS.map(d => ({ ...d, available: true }))
  return <><h2 className="t-dept m-0 font-serif font-semibold text-[#f3ead8]" aria-live="polite">What can I get you?</h2>
    <ul className="drinks">{l.map(d => <li key={d.id}><button disabled={!d.available} onClick={() => onBrew(d.id as Drink)}><b>{d.name}</b><span>{d.available ? d.note : 'Not available today'}</span></button></li>)}</ul></>
}
