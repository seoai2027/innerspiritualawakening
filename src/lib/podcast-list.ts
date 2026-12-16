// Podcast archive (/podcast/, /podcast/page/2/ ...), built from data (14 Dec 2026).
// Episodes: migrated ones in src/data/pages.json (fields episode, cardTitle) + new ones in src/podcasts/*.md (field episode).
// Newest episode number first, PER_PAGE per page. The build stops if an episode number is missing or used twice.
import { getCollection } from 'astro:content';
import pages from '../data/pages.json';
import { entryRoute } from './templates';

export const PER_PAGE = 12;
export type Ep = { n: number; route: string; title: string };
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export async function podcastEpisodes(): Promise<Ep[]> {
  const list: Ep[] = (pages as any[]).filter((p) => p.episode != null).map((p) => ({ n: p.episode, route: p.route, title: p.cardTitle }));
  for (const e of await getCollection('podcasts', ({ data }: any) => !data.draft)) {
    list.push({ n: (e.data as any).episode, route: entryRoute('podcasts', e.id), title: (e.data as any).title });
  }
  const seen = new Map<number, string>();
  for (const e of list) {
    if (!Number.isInteger(e.n) || e.n < 1) throw new Error(`Podcast archive: episode number missing or wrong on ${e.route}`);
    if (seen.has(e.n)) throw new Error(`Podcast archive: episode ${e.n} is used twice: ${seen.get(e.n)} and ${e.route}`);
    seen.set(e.n, e.route);
  }
  return list.sort((a, b) => b.n - a.n);
}

export const pageUrl = (n: number): string => (n === 1 ? '/podcast/' : `/podcast/page/${n}/`);
export const totalPages = (count: number): number => Math.max(1, Math.ceil(count / PER_PAGE));

/** Head data of list page n, from the /podcast/ entry in pages.json. */
export function listHead(base: any, n: number, total: number): any {
  if (n === 1) return base;
  const SITE = base.canonical.replace(/\/podcast\/$/, '');
  const url = SITE + pageUrl(n);
  const title = `Podcasts Archive - Page ${n} of ${total} - Rajiv Agarwal`;
  const jl = JSON.parse(base.jsonld);
  jl['@graph'][0] = { ...jl['@graph'][0], '@id': url, url, name: title };
  return {
    ...base, route: pageUrl(n), title, canonical: url,
    description: `Awaken to the Infinite podcast with Rajiv Agarwal, page ${n} of ${total}: earlier episodes on non-duality, Advaita Vedanta, Zen and spiritual awakening.`,
    og: { ...base.og, title, url, description: `Awaken to the Infinite podcast with Rajiv Agarwal, page ${n} of ${total}: earlier episodes on non-duality, Advaita Vedanta, Zen and spiritual awakening.` }, jsonld: JSON.stringify(jl), lastmod: null,
  };
}

const IMG = '/images/thumbs/awaken-to-the-infinite-podcast-cover';
function card(e: Ep, first: boolean): string {
  const load = first ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
  return `<div class="el el-4311 e-loop-item">
<section class="section top-section element section-boxed"><div class="container column-gap-default"><div class="column col-100 top-column element element-b1ee3cb"><div class="widget-wrap element-populated">
<div class="element element-a0d5155 widget widget-image"><a href="${esc(e.route)}"><picture><source type="image/avif" srcset="${IMG}.avif 200w"><img src="${IMG}.webp" title="2" alt="Awaken to the Infinite podcast cover with Rajiv Agarwal meditating in a green valley" ${load} width="200" height="200" decoding="async"></picture></a></div>
<div class="element element-1e1fc4f widget page-title widget-heading"><h2 class="heading-title"><a href="${esc(e.route)}">${esc(e.title)}</a></h2></div>
</div></div></div></section>
</div>`;
}
function nav(n: number, total: number): string {
  if (total < 2) return '';
  const out: string[] = [];
  if (n > 1) out.push(`<a href="${pageUrl(n - 1)}">Previous</a>`);
  for (let i = 1; i <= total; i++) {
    out.push(i === n ? `<span aria-current="page" class="current"><span class="screen-only">Page</span>${i}</span>`
      : `<a href="${pageUrl(i)}"><span class="screen-only">Page</span>${i}</a>`);
  }
  if (n < total) out.push(`<a href="${pageUrl(n + 1)}">Next</a>`);
  return `<nav aria-label="Pagination">\n${out.join('\n')}\n</nav>`;
}
const box = (inner: string): string => `<section class="section top-section element section-boxed"><div class="container column-gap-default"><div class="column col-100 top-column element"><div class="widget-wrap element-populated">${inner}</div></div></div></section>`;
const spacer = box('<div class="element widget widget-spacer"><div class="spacer"><div class="spacer-inner"></div></div></div>');

/** Page body of list page n. */
export function listBody(eps: Ep[], n: number): string {
  const total = totalPages(eps.length);
  const items = eps.slice((n - 1) * PER_PAGE, n * PER_PAGE).map((e, i) => card(e, i === 0)).join('\n');
  return `<div class="el podcast-list">
<div class="element element-837d192 e-flex e-con-boxed e-con e-parent e-lazyloaded"><div class="e-con-inner">
<div class="element element-88cac8e widget widget-heading"><h1 class="heading-title hx-h2">Podcasts</h1></div>
<div class="element element-9634e4b widget widget-heading"><h2 class="heading-title">The Direct Path To Spiritual Awakening</h2></div>
</div></div>
${box(`<div class="element grid-3 grid-tablet-2 grid-mobile-1 widget widget-loop-grid"><div class="widget-container"><div class="loop-container grid" role="list">
${items}
</div>
${nav(n, total)}
</div></div>`)}
${spacer}
</div>`;
}
