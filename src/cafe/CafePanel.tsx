import { useState } from 'react'
import { motion } from 'framer-motion'
import { SEATS } from './plan'
import { DRINKS, type Drink } from './prints'
import type { Status } from './cafe'
import { foodOf, type Food } from './pastry'
import { Counter } from './Counter'
interface Props { s: Status; /** Seats where somebody sits already. */ taken: string[]; quiet: boolean; onQuiet(v: boolean): void; onOrder(d: Drink): void; /** Resolves to a sentence if it could not be had. */ onFood(f: Food): Promise<string>; onBite(): void; onHurry(): void; onTake(): void; onSit(id: string): void; onSip(): void; onLeave(): void; onBrowse(): void }
/** At the counter: choose a drink, watch it being made, take the cup and find a seat. */
export function CafePanel({ s, taken, quiet, onQuiet, onOrder, onFood, onBite, onHurry, onTake, onSit, onSip, onLeave, onBrowse }: Props) {
  const name = DRINKS.find(q => q.id === (s.drink ?? s.cupOf))?.name.toLowerCase(), dish = foodOf(s.dish ?? s.plate)?.name.toLowerCase(), cup = s.cup === 'holding', plate = !!s.plate && s.bites > 0, H = ({ children }: { children: React.ReactNode }) => <h2 className="t-dept m-0 font-serif font-semibold text-[#f3ead8]" aria-live="polite">{children}</h2>, L = 'link t-ui font-semibold', foot = (back: string, go = onLeave) => <div className="cafe-foot"><button className="link t-ui" onClick={go}>{back}</button><button className="link t-ui" aria-pressed={!quiet} onClick={() => onQuiet(!quiet)}>{quiet ? 'Turn the sound on' : 'Turn the sound off'}</button></div>
  /** `more`: something in hand already, and looking at the menu again. */
  const [more, setMore] = useState(false), [wait, setWait] = useState(false), [said, setSaid] = useState(''), order = (d: Drink) => { setMore(false); setSaid(''); onOrder(d) }, eat = (f: Food) => { setWait(true); setSaid(''); void onFood(f).then(t => { setWait(false); setSaid(t); if (!t) setMore(false) }) }
  const left = cup && s.left > 0 ? `Your ${name}${plate ? ` and ${dish}` : ''}` : plate ? `Your ${dish}` : cup ? 'An empty cup' : s.plate ? 'An empty plate' : 'A quiet corner', main = 'plaque t-ui'
  return <motion.section aria-label="Coffee corner" className="cafe-panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
    {s.stage === 'making' ? <><H>{s.dish ? `Getting your ${dish}` : `Making your ${name}`}</H><p className="t-body m-0" role="status">{s.step}</p><div className="cafe-foot"><button className={L} onClick={onHurry}>Skip the wait</button></div></>
      : s.stage === 'ready' ? <><H>Your {s.dish ? dish : name} is ready</H><button autoFocus className={main + ' mt-2'} onClick={onTake}>{s.dish ? 'Take your plate' : 'Take your cup'}</button></>
      : s.seat ? <><H>{cup && s.left === 5 && !plate ? `One ${name}, still hot` : left}</H><div className="cafe-foot">{cup && s.left > 0 && <button className={main} onClick={onSip}>Take a sip</button>}{plate && <button className={main} onClick={onBite}>Take a bite</button>}{(cup || s.plate) && !(cup && s.left > 0) && !plate && <button className={main} onClick={() => onSit('counter')}>Back to the counter</button>}<button className={L} onClick={onBrowse}>Find something to read</button></div>{foot('Get up')}</>
        : (cup || s.plate) && !more ? <><H>Where would you like to sit?</H><div className="cafe-foot">{SEATS.map(q => <button key={q.id} className={L} disabled={taken.includes(q.id)} onClick={() => onSit(q.id)}>{q.name}{taken.includes(q.id) ? ', taken' : ''}</button>)}{plate && <button className={L} onClick={onBite}>Take a bite</button>}<button className={L} onClick={() => setMore(true)}>Order something else</button></div>{foot('Stay standing')}</>
          : <><Counter onBrew={order} onFood={eat} wait={wait} said={said} />{more ? foot('Not now', () => setMore(false)) : foot('Step away')}</>}
  </motion.section>
}
