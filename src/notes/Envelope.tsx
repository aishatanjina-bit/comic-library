import { useEffect, useRef } from 'react'
import { animate } from 'framer-motion'
import { calm, Wax } from './parts'

const E1 = [0.65, 0, 0.3, 1] as const, OUT = [0.2, 0.8, 0.3, 1] as const
/** Folds a copy of the written sheet in three, slips it into an envelope and seals it. */
export function Envelope({ sheet, onSealed }: { sheet: HTMLElement; onSealed(): void }) {
  const env = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let dead = false; const root = env.current!, $ = (q: string) => root.querySelector(q) as HTMLElement, letter = $('.letter'), pieces = ['.env-back', '.env-pocket', '.env-flap'].map($), flap = $('.env-flap'), out = $('.flap-out'), inn = $('.flap-in')
    const EW = root.offsetWidth, EH = root.offsetHeight, r = sheet.getBoundingClientRect(), er = root.getBoundingClientRect(), W = sheet.offsetWidth, H = sheet.offsetHeight, LW = EW * 0.92, k = LW / W, third = H * k / 3
    // three panels, each a window onto a copy of the sheet
    letter.style.width = LW + 'px'; letter.style.height = third + 'px'; letter.replaceChildren()
    const panels = [0, 1, 2].map(i => {
      const p = document.createElement('div'); p.className = 'fold'; p.style.cssText = `top:${(i - 1) * third}px;height:${third + 0.6}px;transform-origin:50% ${i ? 0 : 100}%`
      const f = document.createElement('div'); f.className = 'fold-face'; const c = sheet.cloneNode(true) as HTMLElement; c.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); c.querySelectorAll('.pen,.sheet-shadow,.sheet-foot').forEach(e => (e as HTMLElement).style.visibility = 'hidden'); const a = sheet.querySelectorAll('canvas'), b = c.querySelectorAll('canvas'); a.forEach((s, j) => { b[j].width = s.width; b[j].height = s.height; if (s.width) b[j].getContext('2d')!.drawImage(s, 0, 0) }); c.inert = true
      c.style.cssText = `position:absolute;left:0;top:${-i * third}px;width:${W}px;height:${H}px;margin:0;transform:scale(${k});transform-origin:0 0`; f.append(c); p.append(f)
      const bk = document.createElement('div'); bk.className = 'fold-blank'; p.append(bk); letter.append(p); return p
    }); panels[1].style.zIndex = '0'
    const cx = r.left + r.width / 2 - (er.left + EW / 2), cy = r.top + r.height / 2 - (er.top + EH / 2), base = (EH - third) / 2
    const run = (el: Element | Element[], to: object, o: object) => animate(el as Element, to as never, o as never)
    const face = (deg: number) => { const open = Math.abs(deg) > 90; out.style.opacity = open ? '0' : '1'; inn.style.opacity = open ? '1' : '0'; flap.style.zIndex = open ? '1' : '4' }
    const rest = () => { letter.style.visibility = 'hidden'; pieces.forEach(p => { p.style.opacity = '1' }); flap.style.transform = 'none'; face(0); $('.env-wax').style.opacity = '1' }
    ;(async () => {
      if (calm()) { rest(); onSealed(); return }
      const wax = $('.env-wax'), press = $('.wax-press'), stamp = $('.stamp'); face(180); press.style.opacity = '0'
      await run(letter, { x: [cx, cx], y: [cy + base, cy + base], scale: [r.width / LW, r.width / LW], opacity: [1, 1] }, { duration: 0.01 }); sheet.style.visibility = 'hidden'
      await run(letter, { x: 0, y: base, scale: 1 }, { duration: 0.75, ease: E1 }); if (dead) return
      run(panels[2], { rotateX: 177 }, { duration: 0.85, ease: E1 }); panels[2].style.zIndex = '2'; await new Promise(q => setTimeout(q, 420)); panels[0].style.zIndex = '3'
      await run(panels[0], { rotateX: -175 }, { duration: 0.85, ease: E1 }); if (dead) return
      run(letter, { y: -third * 0.72 }, { duration: 0.7, ease: E1 }); flap.style.transform = 'rotateX(180deg)'
      pieces.forEach(p => run(p, { opacity: [0, 1], y: [EH * 0.9, 0], ...(p === flap ? { rotateX: [180, 180] } : {}) }, { duration: 0.8, delay: 0.1, ease: OUT })); await new Promise(q => setTimeout(q, 950)); if (dead) return
      await run(letter, { y: EH - third - EH * 0.05 }, { duration: 0.8, ease: E1 }); if (dead) return
      await animate(180, 0, { duration: 0.75, ease: E1, onUpdate: v => { flap.style.transform = `rotateX(${v}deg)`; face(v) } }); letter.style.visibility = 'hidden'; if (dead) return
      wax.style.opacity = '1'; await run(wax, { scale: [0.1, 0.72, 1.04, 1], rotate: [-20, 0] }, { duration: 0.9, ease: OUT }); if (dead) return
      await run(stamp, { opacity: [0, 1, 1], scale: [2.1, 1.25, 1], y: [-70, -16, 0] }, { duration: 0.5, ease: 'easeIn' }); press.style.opacity = '1'; run(root, { y: [0, 5, 0] }, { duration: 0.28 }); run($('.env-glow'), { opacity: [0, 0.9, 0], scale: [0.5, 1.35] }, { duration: 1.5, ease: 'easeOut' })
      root.querySelectorAll('.spark').forEach((s, i) => { const a = i / 16 * 6.283, d = EW * (0.22 + (i * 37 % 10) / 34); run(s, { x: [0, Math.cos(a) * d], y: [0, Math.sin(a) * d * 0.8 + 24], opacity: [0, 1, 0], scale: [1, 0.3] }, { duration: 1.1 + (i % 4) * 0.2, ease: OUT }) })
      await new Promise(q => setTimeout(q, 260)); await run(stamp, { opacity: 0, scale: 1.9, y: -60 }, { duration: 0.45, ease: 'easeOut' }); if (!dead) onSealed()
    })()
    return () => { dead = true }
  }, [])
  return <div ref={env} className="env" aria-hidden="true">
    <div className="env-glow" />
    <div className="env-back" /><div className="env-flap"><svg viewBox="0 0 100 60" preserveAspectRatio="none" className="flap-out"><path d="M0 0H100L54 55Q50 60 46 55Z" fill="#eedcb2" /><path d="M0 0L46 55Q50 60 54 55L100 0" fill="none" stroke="#a98247" strokeOpacity=".55" strokeWidth=".7" vectorEffect="non-scaling-stroke" /></svg><svg viewBox="0 0 100 60" preserveAspectRatio="none" className="flap-in"><path d="M0 0H100L54 55Q50 60 46 55Z" fill="#dcc697" /><path d="M7 0H93L53 50Q50 53 47 50Z" fill="#6a1522" /></svg></div>
    <div className="letter" />
    <svg viewBox="0 0 100 64" preserveAspectRatio="none" className="env-pocket"><path d="M0 0L47 36Q50 38 53 36L100 0V64H0Z" fill="#e6d0a0" /><path d="M0 64L46 31Q50 28 54 31L100 64Z" fill="#efdcb0" /><path d="M0 64L46 31Q50 28 54 31L100 64M0 0L47 36M100 0L53 36" fill="none" stroke="#a07a40" strokeOpacity=".5" strokeWidth="1" vectorEffect="non-scaling-stroke" /></svg>
    <div className="env-wax"><Wax /><div className="stamp" />{Array.from({ length: 16 }, (_, i) => <i key={i} className="spark" />)}</div>
  </div>
}
