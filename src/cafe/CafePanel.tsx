import { motion } from 'framer-motion'
import { DRINKS, type Drink } from './prints'
import type { Status } from './cafe'
import { online } from '../backend/client'
import { Counter } from './Counter'
interface Props { s: Status; quiet: boolean; onQuiet(v: boolean): void; onOrder(d: Drink): void; onHurry(): void; onLeave(): void; onBrowse(): void }
/** At the counter: choose a drink, or watch it being made. The finished cup comes to your hand by itself. */
export function CafePanel({ s, quiet, onQuiet, onOrder, onHurry, onLeave, onBrowse }: Props) {
  const H = ({ children }: { children: React.ReactNode }) => <h2 className="t-dept m-0 font-serif font-semibold text-[#f3ead8]" aria-live="polite">{children}</h2>, L = 'link t-ui font-semibold', foot = (back: string) => <div className="cafe-foot"><button className="link t-ui" onClick={onLeave}>{back}</button><button className="link t-ui" aria-pressed={!quiet} onClick={() => onQuiet(!quiet)}>{quiet ? 'Turn the sound on' : 'Turn the sound off'}</button></div>
  return <motion.section aria-label="Coffee corner" className="cafe-panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
    {s.stage !== 'open' ? <><H>Making your {DRINKS.find(q => q.id === s.drink)?.name.toLowerCase()}</H><p className="t-body m-0" role="status">{s.step}</p>{s.stage === 'making' && <div className="cafe-foot"><button className={L} onClick={onHurry}>Skip the wait</button></div>}</>
      : s.seat ? <><H>A quiet corner</H><div className="cafe-foot"><button className={L} onClick={onBrowse}>Find something to read</button></div>{foot('Get up')}</>
        : online ? <><Counter onBrew={onOrder} />{foot('Step away')}</>
          : <><H>What can I get you?</H><ul className="drinks">{DRINKS.map(d => <li key={d.id}><button onClick={() => onOrder(d.id)}><b>{d.name}</b><span>{d.note}</span></button></li>)}</ul><p className="t-ui m-0 text-[#cdc4b4]">Everything is on the house in this prototype.</p>{foot('Step away')}</>}
  </motion.section>
}
