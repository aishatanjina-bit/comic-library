import { motion } from 'framer-motion'
import { SEATS } from './plan'
import { DRINKS, type Drink } from './prints'
import type { Status } from './cafe'
import { online } from '../backend/client'
import { Counter } from './Counter'
interface Props { s: Status; /** Seats where somebody sits already. */ taken: string[]; quiet: boolean; onQuiet(v: boolean): void; onOrder(d: Drink): void; onHurry(): void; onTake(): void; onSit(id: string): void; onSip(): void; onAgain(): void; onLeave(): void; onBrowse(): void }
/** At the counter: choose a drink, watch it being made, take the cup and find a seat. */
export function CafePanel({ s, taken, quiet, onQuiet, onOrder, onHurry, onTake, onSit, onSip, onAgain, onLeave, onBrowse }: Props) {
  const name = DRINKS.find(q => q.id === (s.drink ?? s.cupOf))?.name.toLowerCase(), H = ({ children }: { children: React.ReactNode }) => <h2 className="t-dept m-0 font-serif font-semibold text-[#f3ead8]" aria-live="polite">{children}</h2>, L = 'link t-ui font-semibold', foot = (back: string) => <div className="cafe-foot"><button className="link t-ui" onClick={onLeave}>{back}</button><button className="link t-ui" aria-pressed={!quiet} onClick={() => onQuiet(!quiet)}>{quiet ? 'Turn the sound on' : 'Turn the sound off'}</button></div>
  return <motion.section aria-label="Coffee corner" className="cafe-panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
    {s.stage === 'making' ? <><H>Making your {name}</H><p className="t-body m-0" role="status">{s.step}</p><div className="cafe-foot"><button className={L} onClick={onHurry}>Skip the wait</button></div></>
      : s.stage === 'ready' ? <><H>Your {name} is ready</H><button autoFocus className="plaque t-ui mt-2" onClick={onTake}>Take your cup</button></>
      : s.seat ? <><H>{s.cup === 'none' ? 'A quiet corner' : s.left === 5 ? `One ${name}, still hot` : s.left > 0 ? `Your ${name}` : 'An empty cup'}</H><div className="cafe-foot">{s.cup !== 'none' && (s.left > 0 ? <button className="plaque t-ui" onClick={onSip}>Take a sip</button> : <button className="plaque t-ui" onClick={() => onSit('counter')}>Back to the counter</button>)}<button className={L} onClick={onBrowse}>Find something to read</button></div>{foot('Get up')}</>
        : s.cup === 'holding' ? <><H>Where would you like to sit?</H><div className="cafe-foot">{SEATS.map(q => <button key={q.id} className={L} disabled={taken.includes(q.id)} onClick={() => onSit(q.id)}>{q.name}{taken.includes(q.id) ? ', taken' : ''}</button>)}<button className={L} onClick={onAgain}>Order something else</button></div>{foot('Stay standing')}</>
        : online ? <><Counter onBrew={onOrder} />{foot('Step away')}</>
          : <><H>What can I get you?</H><ul className="drinks">{DRINKS.map(d => <li key={d.id}><button onClick={() => onOrder(d.id)}><b>{d.name}</b><span>{d.note}</span></button></li>)}</ul><p className="t-ui m-0 text-[#cdc4b4]">Everything is on the house in this prototype.</p>{foot('Step away')}</>}
  </motion.section>
}
