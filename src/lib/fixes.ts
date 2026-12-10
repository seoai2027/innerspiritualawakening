// Content fixes layer (10 Dec 2026): audit fixes that the migration pipeline cannot make now.
// Data: src/data/fixes.json. Called from src/lib/schema.ts (page body, head, shared parts).
// The home page is left as it is (PageSpeed 100): none of these fixes match it.
import F from '../data/fixes.json';

const renames: [string, string][] = F.rename as any;
export const applyRenames = (s: string): string => renames.reduce((h, [a, b]) => h.replaceAll(a, b), s);
export const renamePath = (p: string): string => applyRenames(p);

// responsive copies for large images (made by gen-variants.mjs): srcset + sizes on the AVIF source and the img
function addSrcset(body: string): string {
  const map: any = F.srcset;
  return body.replace(/<picture><source type="image\/avif" srcset="([^"]+)">(<img\b[^>]*>)/g, (m, avif, img) => {
    const src = (img.match(/\ssrc="([^"]+)"/) || [])[1];
    const v = map[src];
    if (!v || /\ssrcset=/.test(img) || avif.includes(',')) return m;
    const stem = src.replace(/\.webp$/, '');
    const sizes = `(max-width: 767px) 100vw, ${v.width}px`;
    const set = (ext: string) => [...v.vars.map((w: number) => `${stem}-${w}w.${ext} ${w}w`), `${stem}.${ext} ${v.width}w`].join(', ');
    return `<picture><source type="image/avif" srcset="${set('avif')}" sizes="${sizes}">` + img.replace(/^<img\b/, `<img srcset="${set('webp')}" sizes="${sizes}"`);
  });
}

// the first content image of a post is its LCP image: no lazy load
function eagerFirst(route: string, body: string): string {
  const src = (F.eager as any)[route];
  if (!src) return body;
  return body.replace(new RegExp(`<img\\b[^>]*\\ssrc="${src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`), (img) =>
    img.replace(/\sloading="lazy"/, ' loading="eager"').replace(/^<img\b(?![^>]*fetchpriority)/, '<img fetchpriority="high"'));
}

// raw WordPress [caption] shortcode -> figure with figcaption
const captions = (body: string): string =>
  body.replace(/\[caption[^\]]*\]\s*(<picture>.*?<\/picture>|<img\b[^>]*>)\s*(.*?)\s*\[\/caption\]/gs,
    (_m, media, text) => `<figure class="wp-caption">${media}<figcaption>${text}</figcaption></figure>`);

// links with no text, no image and no label (empty WordPress leftovers)
const emptyLinks = (body: string): string =>
  body.replace(/<a\b(?![^>]*aria-label)[^>]*>(?:\s|&nbsp;|<br\s*\/?>|<span\b[^>]*>\s*<\/span>)*<\/a>/g, '');

// links to hosts that do not exist (a commenter wrote "none" as his website)
const deadLinks = (body: string): string =>
  F.deadLinks.reduce((h: string, u: string) => h.replace(new RegExp(`<a href="${u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>([^<]*)</a>`, 'g'), '$1'), body);

// descriptive alt text (keyed by the image path after renames)
function alts(body: string): string {
  const map: any = F.alt;
  return body.replace(/<img\b[^>]*>/g, (img) => {
    const src = (img.match(/\ssrc="([^"]+)"/) || [])[1];
    if (!src || !(src in map)) return img;
    const alt = map[src].replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    return /\salt="[^"]*"/.test(img) ? img.replace(/\salt="[^"]*"/, ` alt="${alt}"`) : img.replace(/^<img\b/, `<img alt="${alt}"`);
  });
}

// headings (SEO check, 10 Dec 2026): bold-only paragraphs -> h2/h3, new h2 before set paragraphs,
// remove body headings that repeat the H1, rename a repeated heading
const ent: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' };
const decode = (s: string): string => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ent[e.toLowerCase()] ?? m));
const plain = (h: string): string => decode(h.replace(/<[^>]+>/g, '')).replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const escText = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function headings(route: string, body: string): string {
  for (const [a, b] of ((F as any).replaceHtml?.[route] || []) as [string, string][]) body = body.replace(a, b);
  const conv = (F as any).headings?.[route];
  if (conv) body = body.replace(/<p\b[^>]*>(.*?)<\/p>/gs, (m, inner: string) => {
    if (!/<(strong|b)\b/.test(inner)) return m;
    const t = plain(inner); const lvl = conv[t];
    return lvl ? `<${lvl}>${escText(t)}</${lvl}>` : m;
  });
  for (const [start, text] of ((F as any).insertHeadings?.[route] || []) as [string, string][]) {
    let done = false;
    body = body.replace(/<p\b[^>]*>(.*?)<\/p>/gs, (m, inner: string) => {
      if (done || !plain(inner).startsWith(start)) return m;
      done = true; return `<h2>${escText(text)}</h2>${m}`;
    });
  }
  const drop: string[] = (F as any).dropHeadings?.[route] || [];
  if (drop.length) body = body.replace(/<h([2-6])\b[^>]*>(.*?)<\/h\1>/gs, (m, _l, inner: string) => drop.includes(plain(inner)) ? '' : m);
  for (const [text, nth, to] of ((F as any).renameHeadings?.[route] || []) as [string, number, string][]) {
    let c = 0;
    body = body.replace(/<h([2-6])\b([^>]*)>(.*?)<\/h\1>/gs, (m, l, attrs, inner: string) =>
      plain(inner) === text && ++c === nth ? `<h${l}${attrs}>${escText(to)}</h${l}>` : m);
  }
  return body;
}

export function fixPageBody(route: string, body: string): string {
  if (route === '/') return body;
  body = applyRenames(body);
  body = headings(route, body);
  body = addSrcset(body);
  body = eagerFirst(route, body);
  body = captions(body);
  body = emptyLinks(body);
  body = deadLinks(body);
  // WordPress hCard classes in the comment list: no style or search engine uses them
  body = body.replaceAll(' class="comment-author vcard"', ' class="comment-author"').replaceAll('<b class="fn">', '<b>');
  return alts(body);
}
export const fixParts = (html: string): string => alts(applyRenames(html));
export const altFor = (src: string): string | undefined => (F.alt as any)[src];
export const description = (route: string): string | undefined => (F.descriptions as any)[route];
