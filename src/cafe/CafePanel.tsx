import { motion } from 'framer-motion'
import { SEATS } from './plan'
import { DRINKS, type Drink } from './prints'
import type { Status } from './cafe'
import { online } from '../backend/client'
import { Counter } from './Counter'
import { useCounter } from './orders'
export interface CupActions { onTake(d?: Drink): void; onSip(): void; onPut(): void; onPick(): void; onDrop(): void }
interface Props extends CupActions { s: Status; quiet: boolean; onQuiet(v: boolean): void; onOrder(d: Drink[], order: string | null): void; onHurry(): void; onSit(id: string): void; onAgain(): void; onLeave(): void; onBrowse(): void }
export const drinkName = (d: Drink | null) => DRINKS.find(q => q.id === d)?.name.toLowerCase() ?? ''
const STEPS = [['received', 'Received'], ['preparing', 'Preparing'], ['ready', 'Ready'], ['completed', 'Collected']] as const
/** How far the order has come. */
function Progress({ s }: { s: Status }) {
  const o = useCounter().orders.find(q => q.id === s.order); if (!o) return null; const now = STEPS.findIndex(([k]) => k === o.status)
  return <p className="order-steps t-ui"><span>{o.number}</span>{STEPS.map(([k, t], i) => <span key={k} aria-current={i === now ? 'step' : undefined}>{t}</span>)}</p>
}
/** What you can do at the counter, with a cup in your hand, or in a chair. */
export function CafePanel({ s, quiet, onQuiet, onOrder, onHurry, onTake, onSit, onSip, onPut, onPick, onAgain, onLeave, onBrowse }: Props) {
  const H = ({ children }: { children: React.ReactNode }) => <h2 className="t-dept m-0 font-serif font-semibold text-[#f3ead8]" aria-live="polite">{children}</h2>, L = 'link t-ui font-semibold', foot = (back: string) => <div className="cafe-foot"><button className="link t-ui" onClick={onLeave}>{back}</button><button className="link t-ui" aria-pressed={!quiet} onClick={() => onQuiet(!quiet)}>{quiet ? 'Turn the sound on' : 'Turn the sound off'}</button></div>
  const cup = drinkName(s.cupOf), waiting = s.tray.length > 0 && <div className="cafe-foot">{s.tray.map(d => <button key={d} className={L} onClick={() => onTake(d)}>Take the {drinkName(d)}</button>)}</div>
  return <motion.section aria-label="Coffee corner" className="cafe-panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
    {s.stage === 'making' ? <><H>Making your {drinkName(s.drink)}</H><p className="t-body m-0" role="status">{s.step}</p><Progress s={s} /><div className="cafe-foot"><button className={L} onClick={onHurry}>Skip the wait</button></div></>
      : s.stage === 'ready' ? <><H>Your order is ready</H><Progress s={s} /><button autoFocus className="plaque t-ui mt-2" onClick={() => onTake()}>Take your {drinkName(s.drink)}</button>{waiting}</>
        : s.seat ? <><H>{s.cup === 'none' ? 'A quiet corner' : s.left > 0 ? s.left === 5 ? `One ${cup}, still hot` : `Your ${cup}` : 'An empty cup'}</H><div className="cafe-foot">{s.cup !== 'none' && (s.left > 0 ? <button className="plaque t-ui" onClick={onSip}>Take a sip</button> : <button className="plaque t-ui" onClick={() => onSit('counter')}>Back to the counter</button>)}{s.cup === 'placed' && s.reach && <button className={L} onClick={onPick}>Pick up your cup</button>}{s.cup === 'holding' && s.near && <button className={L} onClick={onPut}>Put it on {s.near}</button>}<button className={L} onClick={onBrowse}>Find something to read</button></div>{foot('Get up')}</>
          : s.cup === 'holding' || s.cup === 'placing' ? <><H>Where would you like to sit?</H><div className="cafe-foot">{SEATS.map(q => <button key={q.id} className={L} onClick={() => onSit(q.id)}>{q.name}</button>)}<button className={L} onClick={onAgain}>Order something else</button></div>{waiting}<div className="cafe-foot">{s.left > 0 && <button className="link t-ui" onClick={onSip}>Take a sip</button>}{s.near && <button className="link t-ui" onClick={onPut}>Put it on {s.near}</button>}</div>{foot('Walk about with it')}</>
            : online ? <><Counter onBrew={onOrder} />{waiting}{foot('Step away')}</>
              : <><H>What can I get you?</H><ul className="drinks">{DRINKS.map(d => <li key={d.id}><button onClick={() => onOrder([d.id], null)}><b>{d.name}</b><span>{d.note}</span></button></li>)}</ul><p className="t-ui m-0 text-[#cdc4b4]">Everything is on the house in this prototype.</p>{waiting}{foot('Step away')}</>}
  </motion.section>
}
/** Away from the café: the cup you carry, or one you left within reach. */
export function CupLine({ s, onSip, onPut, onPick, onDrop }: { s: Status } & CupActions) {
  const n = drinkName(s.cupOf); if (s.cup === 'none' || s.cup === 'placing' || s.cup === 'placed' && !s.reach) return null
  return <p className="cup-line t-ui"><span>{s.cup === 'holding' ? s.left > 0 ? `You are carrying your ${n}` : 'Your cup is empty' : s.left > 0 ? `Your ${n} is here` : 'Your empty cup is here'}</span>{s.left > 0 && <button className="link" onClick={onSip}>Take a sip</button>}{s.cup === 'holding' && s.near && <button className="link" onClick={onPut}>Put it on {s.near}</button>}{s.cup === 'placed' && <button className="link" onClick={onPick}>Pick it up</button>}{s.left === 0 && <button className="link" onClick={onDrop}>Hand it back</button>}</p>
}
