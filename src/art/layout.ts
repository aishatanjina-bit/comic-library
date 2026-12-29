/** 8 story pages, 12 beats */
export const PW = 1000, PH = 1400, MARGIN = 58, GAP = 22
const LAYOUT = [1, 2, 1, 2, 2, 1, 2, 1]
export function beatsOnPage(page: number) { // page 2..9
  let s = 0; for (let i = 0; i < page - 2; i++) s += LAYOUT[i]
  return Array.from({ length: LAYOUT[page - 2] ?? 0 }, (_, i) => s + i)
}
/** Where the panels sit on one page: beat, top, height. */
export function panelsOn(page: number): [beat: number, y: number, h: number][] {
  const ids = beatsOnPage(page), H = PH - 2 * MARGIN - 34; if (ids.length === 1) return [[ids[0], MARGIN, H]]
  const h1 = Math.round(H * (page % 2 ? 0.52 : 0.48) - GAP / 2); return [[ids[0], MARGIN, h1], [ids[1], MARGIN + h1 + GAP, H - h1 - GAP]]
}
const TALL = [2, 3, 4, 5, 6, 7, 8, 9].flatMap(p => panelsOn(p).map(q => q[2]))
export const heightOf = (beat: number) => TALL[beat]
