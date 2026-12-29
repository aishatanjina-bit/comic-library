import type { Entry } from './catalogue'
import { FLOORS } from './catalogue'
/** Whose comic this is, and on what terms it can be read here. For real comics; our own samples say so themselves. */
export function AboutComic({ e }: { e: Entry }) {
  const r = e.book.rights, s = e.book.scan; if (!r || !s) return null; const out = { target: '_blank', rel: 'noopener noreferrer' }
  return <section aria-labelledby="about-comic" className="about-comic"><h3 id="about-comic" className="t-dept">About This Comic</h3>
    <dl className="t-ui"><dt>Title</dt><dd>{e.book.title}</dd><dt>Series</dt><dd>{r.series}</dd><dt>Creator</dt><dd>{r.creator}</dd><dt>Country</dt><dd>{e.country}</dd><dt>Language</dt><dd>{e.language}</dd>
      <dt>Department</dt><dd>{e.dept.name}, {e.sub}</dd>{e.collection && <><dt>Collection</dt><dd>{e.collection}</dd></>}<dt>Shelf</dt><dd>{e.shelf}, {FLOORS[e.dept.floor].name}. {s.pages} pages and the covers</dd>
      <dt>License</dt><dd><a href={r.licenseUrl} {...out}>{r.license}</a></dd><dt>Source</dt><dd><a href={r.source} {...out}>{r.source}</a></dd><dt>Copyright</dt><dd>{r.copyright}</dd></dl>
    <p className="t-ui">No changes made to the original comic. <a href={`${import.meta.env.BASE_URL}${s.dir}/original.pdf`} {...out}>Original PDF</a></p></section>
}
