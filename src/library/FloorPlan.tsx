import { DEPARTMENTS, FLOORS, bayInfo, onBay, shelfCode, type Department } from './catalogue'
import { AX, BOARD, COL, DESK, FRONT, GRAND_TABLES, LIFT_X, LOUNGE, WALL, Z0, ZB, ZE, ZL, ZS, BW, bayAt, walk } from './plan'
import { BAR_Z, SOFA, TABLES } from '../cafe/plan'
import type { Spot } from '../three/HallStage'
const HUE = ['#c98a4a', '#8aa3a0', '#b06a5a', '#a9a06a', '#8a86b0']
const tone = (d: Department) => HUE[DEPARTMENTS.filter(q => q.floor === d.floor).indexOf(d) % HUE.length]
/** One floor seen from above, with the front doors at the bottom. */
export function FloorPlan({ floor, spot, mark, to, dept, onBay: pick }: { floor: number; spot?: Spot | null; mark?: number | null; to?: { floor: number; bay: number } | null; dept?: string; onBay?(bay: number): void }) {
  const Y = (z: number) => -z, bays = Array.from({ length: 20 }, (_, i) => i).filter(b => bayInfo(floor, b)); let path = ''
  if (to) { // the way there: on the starting floor it leads to the lifts, on the last one from them
    const A = bayAt(to.floor, to.bay), end: [number, number] = [A.x + A.nx * 2, A.z + A.nz * 2], lift: [number, number] = [A.x < 0 ? -LIFT_X : LIFT_X, ZS + 1.4], here: [number, number] | null = spot && spot.floor === floor ? [spot.x, spot.z] : null, l = floor === to.floor ? walk(floor, here ?? lift, end) : here ? walk(floor, here, lift) : null; if (l) path = l.map(([x, z], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${Y(z).toFixed(2)}`).join('')
  }
  return <svg className="plan" viewBox={`-13.4 -1.4 26.8 ${-ZE + 3.4}`} role="group" aria-label={`Plan of ${FLOORS[floor].name}`}><g transform={`translate(0 ${-ZE}) scale(1 -1)`}>
    <path d={`M${-WALL} ${Y(FRONT)}H${WALL}V${Y(ZS)}H${AX}V${Y(ZE)}H${-AX}V${Y(ZS)}H${-WALL}Z`} fill="rgba(246,232,200,.09)" />
    {floor > 0 && <rect x={-AX} y={Y(Z0)} width={AX * 2} height={Z0 - ZB} fill="#12110f" opacity=".75" />}
    <g fill="rgba(246,232,200,.5)">{Array.from({ length: 9 }, (_, i) => [-1, 1].map(s => <rect key={i + ' ' + s} x={s * COL - 0.3} y={Y(Z0 - BW * i) - 0.3} width=".6" height=".6" />))}</g>
    <g fill="none" stroke="rgba(246,232,200,.42)" strokeWidth=".12">{Array.from({ length: 9 }, (_, i) => { const y = Y(ZS) + (Y(ZL) - Y(ZS)) * i / 8; return <path key={i} d={`M-2 ${y}H2M-4.8 ${y}H-2.5M2.5 ${y}H4.8`} /> })}</g>
    {[-1, 1].map(s => <rect key={s} x={s * LIFT_X - 1.1} y={Y(ZS)} width="2.2" height="2.1" fill="none" stroke="#c8a565" strokeWidth=".18" />)}
    {floor === 0 && <g fill="rgba(246,232,200,.26)">{LOUNGE.map(([x, z]) => <rect key={x + ' ' + z} x={x - 1} y={Y(z) - 0.55} width="2" height="1.1" />)}{GRAND_TABLES.map(([x, z]) => <rect key={x + ' ' + z} x={x - 0.95} y={Y(z) - 2.2} width="1.9" height="4.4" />)}{TABLES.map(t => <circle key={t.x + ' ' + t.z} cx={t.x} cy={Y(t.z)} r=".36" />)}<rect x="9.9" y={Y(BAR_Z) - 1.9} width=".7" height="3.8" /><rect x={SOFA.x - 0.95} y={Y(SOFA.z) - 0.4} width="1.9" height=".8" /><rect x={DESK.x - 1.6} y={Y(DESK.z) - 0.7} width="3.2" height="1.4" /><rect x={BOARD.x - 1} y={Y(BOARD.z) - 0.15} width="2" height=".3" fill="#c8a565" /></g>}
    {bays.map(b => { const A = bayAt(floor, b), I = bayInfo(floor, b)!, w = A.nx ? 0.9 : A.w - 0.16, h = A.nx ? A.w - 0.16 : 0.9, on = mark === b, dim = dept && I.dept.id !== dept, n = onBay(floor, b).length, x = A.x + A.nx * 0.5 - w / 2, y = Y(A.z) - h / 2 - (A.nz ? A.nz * 0.5 : 0); return <g key={b} role={pick ? 'button' : undefined} tabIndex={pick ? 0 : undefined} aria-label={`Shelf ${shelfCode(floor, b)}, ${I.sub}, ${n} ${n === 1 ? 'comic' : 'comics'}`} className={pick ? 'plan-bay' : undefined} onClick={pick && (() => pick(b))} onKeyDown={pick && (e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(b) } })}>
      <rect x={A.nx > 0 ? x : A.nx < 0 ? x - 1.6 : x} y={A.nz ? y : y} width={A.nx ? w + 1.6 : w} height={A.nz ? h + 1.2 : h} fill="transparent" /><rect x={x} y={y} width={w} height={h} fill={on ? '#e3c891' : tone(I.dept)} opacity={on ? 1 : dim ? 0.28 : 0.85} />{on && <rect className="plan-pulse" x={x - 0.35} y={y - 0.35} width={w + 0.7} height={h + 0.7} fill="none" stroke="#e3c891" strokeWidth=".22" />}<text className="plan-code" transform={`translate(${A.nx ? A.x + A.nx * 2.35 : A.x} ${Y(A.z) + (A.nz ? 2.3 : 0)}) scale(1 -1)`} textAnchor="middle" dominantBaseline="central" fill={on ? '#ffe3a0' : dim ? 'rgba(246,232,200,.4)' : '#ddd5c6'}>{shelfCode(floor, b)}</text></g> })}
    {path && <path className="plan-route" d={path} fill="none" stroke="#e3c891" strokeWidth=".34" strokeLinecap="round" strokeLinejoin="round" strokeDasharray=".1 .8" />}
    {spot && spot.floor === floor && <g transform={`translate(${spot.x} ${Y(spot.z)}) rotate(${spot.yaw * 180 / Math.PI})`}><path d="M0 0L-1.5 2.9A3.3 3.3 0 0 0 1.5 2.9Z" fill="rgba(255,240,200,.32)" /><circle r=".68" fill="#fff4d8" stroke="#8e1b2a" strokeWidth=".34" /></g>}
  </g></svg>
}
