// Shared parts: header (menu with the current item), footer, page templates, comments and post cards.
// Values come from src/data/*.json; the HTML comes from src/components/*.html. No page content is written here.
import site from '../data/site.json';
import pagesData from '../data/pages.json';
import tdata from '../data/templates.json';
import cdata from '../data/comments.json';
import cards from '../data/cards.json';
import headerHtml from '../components/header.html?raw';
import footerHtml from '../components/footer.html?raw';
import formHtml from '../components/comment-form.html?raw';
import fs from 'node:fs';

const tplFiles = import.meta.glob('../components/templates/*.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
export const templateNames = Object.keys(tdata);

type Item = { liClass: string; home: boolean; href: string; label: string; aClass: string; pageId: string | null; children: Item[] };
export const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function socials(h: string): string {
  site.socials.forEach((u: string, i: number) => { h = h.replaceAll(`@@SOCIAL${i}@@`, u); });
  return h;
}

// ---------- header menu: one menu, current item and its parents marked from the route ----------
const CARET = '<span class="caret"><svg aria-hidden="true" viewBox="0 0 320 512"><path d="M31.3 192h257.3c17.8 0 26.7 21.5 14.1 34.1L174.1 354.8c-7.8 7.8-20.5 7.8-28.3 0L17.2 226.1C4.6 213.5 13.5 192 31.3 192z"/></svg></span>';
const isCurrent = (it: Item, route: string): boolean => it.href === route;
const hasCurrent = (it: Item, route: string): boolean => it.children.some((c) => isCurrent(c, route) || hasCurrent(c, route));
function menuItems(items: Item[], route: string): string {
  return items.map((it) => {
    const cur = isCurrent(it, route); const sub = it.children.length > 0;
    const cls = [sub && 'has-sub', cur && 'is-cur', hasCurrent(it, route) && 'is-anc'].filter(Boolean).join(' ');
    const a = `<a href="${esc(it.href)}"${cur ? ' aria-current="page"' : ''}${sub ? ' aria-expanded="false"' : ''}>${esc(it.label)}${sub ? CARET : ''}</a>`;
    return `<li${cls ? ` class="${cls}"` : ''}>${a}${sub ? `<ul>${menuItems(it.children, route)}</ul>` : ''}</li>`;
  }).join('');
}
export function header(route: string): string {
  return socials(headerHtml).replace('<!--menu:0-->', menuItems(site.menu as Item[], route));
}
// footer menus: the current page item gets the classes and aria-current WordPress gave it
const pageIds = new Map((pagesData as any[]).map((p) => [p.route, p.wpId]));
function currentItem(h: string, route: string): string {
  return h.replace(/<li(?: class="([^"]*)")?><a href="([^"]*)"([^>]*?) class="([^"]*)"/g, (m, cls, href, mid, acls) => {
    if (href !== route) return m;
    const c = [cls, 'current-menu-item', 'page_item', `page-item-${pageIds.get(route) || ''}`, 'current_page_item'].filter(Boolean).join(' ');
    return `<li class="${c}"><a href="${href}" aria-current="page"${mid} class="${acls} item-active"`;
  });
}
export const footer = (route: string): string => fill(currentItem(socials(footerHtml), route), route, null);

// ---------- comments (WordPress comment list markup, built from src/data/comments.json) ----------
type Cmt = { id: number; parent: number; author: string; url: string; date: string; dateGmt: string; userId: number; html: string };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function wpDate(d: string): string {
  const [ymd, hms] = d.split(' '); const [y, m, day] = ymd.split('-').map(Number); const [hh, mm] = hms.split(':').map(Number);
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${MONTHS[m - 1]} ${day}, ${y} at ${h12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`;
}
function isoLocal(c: Cmt): string {
  const off = Math.round((Date.parse(c.date.replace(' ', 'T') + 'Z') - Date.parse(c.dateGmt.replace(' ', 'T') + 'Z')) / 60000);
  const s = off < 0 ? '-' : '+'; const a = Math.abs(off);
  return `${c.date.replace(' ', 'T')}${s}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}
function authorHtml(c: Cmt): string {
  if (!c.url) return esc(c.author);
  let href = c.url.replace(/^(https?:\/\/[^/]+)/i, (m) => m.toLowerCase()).replace(/^http:\/\//, 'https://'); let rel = 'ugc external nofollow';
  const m = href.match(/^https?:\/\/(?:www\.)?([^/]+)(\/.*)?$/i);
  if (m && site.url.includes(m[1])) { href = m[2] || '/'; rel = 'ugc'; }
  return `<a href="${esc(href)}" class="url" rel="${rel}">${esc(c.author)}</a>`;
}
export function comments(route: string, postId: string | null): string {
  const list: Cmt[] = (postId && (cdata.comments as any)[postId]) || (cdata.comments as any)[route] || [];
  const author = postId ? (cdata.postAuthor as any)[postId] : null;
  const kids = new Map<number, Cmt[]>();
  for (const c of list) { if (!kids.has(c.parent)) kids.set(c.parent, []); kids.get(c.parent)!.push(c); }
  let alt = 0; let thread = 0;
  const one = (c: Cmt, depth: number): string => {
    const cls = ['comment'];
    if (c.userId > 0 && (cdata.users as any)[String(c.userId)]) {
      cls.push('byuser', `comment-author-${(cdata.users as any)[String(c.userId)]}`);
      if (String(c.userId) === String(author)) cls.push('bypostauthor');
    }
    if (alt % 2) cls.push('odd', 'alt'); else cls.push('even');
    alt++;
    if (depth === 1) { if (thread % 2) cls.push('thread-odd', 'thread-alt'); else cls.push('thread-even'); thread++; }
    cls.push(`depth-${depth}`);
    const ch = kids.get(c.id) || [];
    if (ch.length) cls.push('parent');
    const reply = depth < 5 ? `<div class="reply"><a rel="nofollow" class="comment-reply-link" href="#comment-${c.id}" data-commentid="${c.id}" data-postid="${postId}" data-belowelement="div-comment-${c.id}" data-respondelement="respond" data-replyto="Reply to ${esc(c.author)}" aria-label="Reply to ${esc(c.author)}">Reply</a></div>` : '';
    const inner = ch.map((k) => one(k, depth + 1)).join('\n');
    return `<li id="comment-${c.id}" class="${cls.join(' ')}">\n<article id="div-comment-${c.id}" class="comment-body">\n<footer class="comment-meta">\n<div class="comment-author vcard">\n<b class="fn">${authorHtml(c)}</b> <span class="says">says:</span>\t\t\t\t\t</div>\n\n<div class="comment-metadata">\n<a href="${route}#comment-${c.id}"><time datetime="${isoLocal(c)}">${wpDate(c.date)}</time></a>\t\t\t\t\t</div>\n\n</footer>\n\n<div class="comment-content">\n${c.html}\n</div>\n\n${reply}\t\t\t</article>\n`
      + (ch.length ? `<ol class="children">\n${inner}\n</ol>\n` : '') + '</li>';
  };
  const top = kids.get(0) || [];
  const n = list.length;
  const title = n ? `\n\n<h2 class="title-comments">\n${n === 1 ? 'One Response' : `${n} Responses`}\t\t</h2>\n\n\n<ol class="comment-list">\n${top.map((c) => one(c, 1)).join('\n')}\n</ol>\n` : '';
  return title + formHtml.replaceAll('@@ROUTE@@', route).replaceAll('@@POSTID@@', postId || '0') + '\n';
}

// ---------- post cards (Elementor Posts widget, cards skin): newest posts first ----------
export type NewPost = { route: string; date: string; title: string; excerpt: string; image?: string; imageAlt?: string };
let newPosts: NewPost[] = [];
export const setNewPosts = (p: NewPost[]): void => { newPosts = p; };
const DATE_FMT = (d: Date): string => `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
export function webpSize(publicPath: string): { w: number; h: number } | null {
  try {
    const b = fs.readFileSync(`public${publicPath}`);
    const t = b.toString('ascii', 12, 16);
    if (t === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    if (t === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (t === 'VP8L') { const v = b.readUInt32LE(21); return { w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff) }; }
  } catch { /* no file */ }
  return null;
}
function newCard(sample: string, p: NewPost): string {
  const old = (sample.match(/<a class="post__read-more" href="([^"]+)"/) || [])[1] || '';
  let h = sample.replaceAll(`href="${old}"`, `href="${esc(p.route)}"`)
    .replace(/\bpost-\d+\b/, 'post-new').replace(/ category-[\w-]+/g, '')
    .replace(/(<a href="[^"]*">\s*)[\s\S]*?(\s*<\/a>\s*<\/(?:h3|div)>)/, `$1${esc(p.title)}$2`)
    .replace(/aria-label="Read more about [^"]*"/, `aria-label="Read more about ${esc(p.title)}"`)
    .replace(/(<div class="post__excerpt">\s*<p>)[\s\S]*?(<\/p>)/, `$1${esc(p.excerpt)}$2`)
    .replace(/(<span class="post-date">\s*)[^<]*?(\s*<\/span>)/, `$1${DATE_FMT(new Date(p.date))}$2`);
  if (p.image) {
    const s = webpSize(p.image);
    const cls = (h.match(/<img\b[^>]*class="([^"]*)"/) || [])[1] || '';
    h = h.replace(/<picture\b[\s\S]*?<\/picture>|<img\b[^>]*>/, `<img src="${esc(p.image)}" alt="${esc(p.imageAlt || '')}"${s ? ` width="${s.w}" height="${s.h}"` : ''} class="${cls}" loading="lazy" decoding="async">`);
  } else {
    h = h.replace(/<a class="post__thumbnail__link"[\s\S]*?<\/a>/, '').replace(' has-post-thumbnail', '');
  }
  return h;
}
function cardsHtml(wid: string): string {
  const w = (cards.widgets as any)[wid]; if (!w) return '';
  const all = [...cards.posts.map((p: any) => ({ route: p.route, date: p.date, mig: true })), ...newPosts.map((p) => ({ ...p, mig: false }))]
    .sort((a: any, b: any) => Date.parse(b.date) - Date.parse(a.date)).slice(0, w.n);
  return all.map((p: any) => (p.mig ? w.cards[p.route] || '' : newCard(w.sample, p))).join('\n');
}

// ---------- tokens inside page content, templates and the footer ----------
export function fill(h: string, route: string, postId: string | null): string {
  return h.replace(/@@COMMENTS@@/g, () => comments(route, postId)).replace(/@@CARDS:([0-9a-f]+)@@/g, (_, id) => cardsHtml(id));
}

// ---------- page templates (one HTML file each in src/components/templates) ----------
/** The template has its own comments block (for example the blog post template). */
export const templateHasComments = (name: string): boolean => tplFiles[`../components/templates/${name}.html`].includes('@@COMMENTS@@');

export function renderTemplate(name: string, o: { frameClass: string; slots: Record<string, string | null>; body: string; noBody?: boolean }): string {
  let h = tplFiles[`../components/templates/${name}.html`];
  const t = (tdata as any)[name];
  if (o.noBody) h = h.replace(new RegExp(`<!--opt:${t.bodyId}-->[\\s\\S]*?<!--/opt:${t.bodyId}-->`), '');
  for (const [k, v] of Object.entries(o.slots)) {
    if (v === null) h = h.replace(new RegExp(`<!--opt:${k}-->[\\s\\S]*?<!--/opt:${k}-->`), '');
    else h = h.replace(`@@S:${k}@@`, () => v);
  }
  h = h.replace(/<!--\/?opt:[0-9a-f]+-->/g, '').replace('@@BODY@@', () => o.body).replace('@@FRAMECLASS@@', o.frameClass);
  return h;
}

/** Slots of a new template page (front matter): title, featured image; the other slots as on the template's sample page. */
export function newPageSlots(name: string, d: { title: string; image?: string; imageAlt?: string }): Record<string, string | null> {
  const t = (tdata as any)[name]; const out: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(t.newPageSlots as Record<string, string>)) {
    if (t.slots[k] === 'title') out[k] = v.replace('@@TITLE@@', esc(d.title));
    else if (k === t.featuredSlot) {
      if (!d.image) { out[k] = null; continue; }
      const s = webpSize(d.image);
      out[k] = v.replace('@@IMG@@', `<img src="${esc(d.image)}" alt="${esc(d.imageAlt || '')}"${s ? ` width="${s.w}" height="${s.h}"` : ''} class="attachment-large size-large" loading="eager" fetchpriority="high" decoding="async">`);
    } else out[k] = v.replace('@@IMG@@', '');
  }
  return out;
}

/** Post content of a new template page: the Markdown HTML in one Text Editor widget, then the comments, as on the migrated pages. */
export function newPageBody(id: string, html: string, withComments: boolean): string {
  const section = (inner: string, uid: string): string => `<section class="section top-section element elementor-element-${uid}a section-boxed section-height-default section-height-default"><div class="container column-gap-default"><div class="column col-100 top-column element elementor-element-${uid}b"><div class="widget-wrap element-populated">${inner}</div></div></div></section>`;
  let out = section(`<div class="element widget widget-text-editor">${html}</div>`, `${id}s`);
  if (withComments) out += section('<div class="element widget widget-post-comments"><section id="comments" class="comments-area">@@COMMENTS@@</section></div>', `${id}k`);
  return `<div class="el">${out}</div>`;
}
