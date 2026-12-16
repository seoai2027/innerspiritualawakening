// Post-build: adds contextual internal links from src/data/internal-links.json to dist HTML (16 Dec 2026).
// Each link: page route -> { a: anchor text, pre/post: text around it in the same text node, href }.
// Only plain text in content blocks (p, li, td, blockquote) is changed; never inside links, headings,
// buttons, nav, header, footer, forms or comments. Text not found is skipped and listed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const MAP = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/internal-links.json'), 'utf8'));
const VOID = new Set(['area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr']);
const SKIPTAG = new Set(['a','h1','h2','h3','h4','h5','h6','script','style','button','figcaption','nav','header','footer','form','select','textarea','svg','iframe','noscript','label','title']);
const SKIPCLS = /comment|widget-posts|posts-container|post__card|nav-menu|share|breadcrumb|toc|byline|subscribe|wpcf7|newsletter/;
const BLOCK = new Set(['p','li','td','th','blockquote','dd','dt']);
const TOK = /(<!--[\s\S]*?-->|<[^>]+>)/;

function linkPage(html, links) {
  const a0 = html.indexOf('</header>'); const z = html.lastIndexOf('<footer');
  if (a0 < 0) return { html, done: 0, miss: links };
  const start = a0 + 9; const end = z > start ? z : html.length;
  const parts = html.slice(start, end).split(TOK);
  const region = html.slice(start, end);
  // a target already linked on the page (or a second run of this script) is left as it is
  const todo = links.map((l) => ({ ...l, key: l.pre + l.a + l.post, ok: region.includes(`href="${l.href}"`), had: region.includes(`href="${l.href}"`) }));
  const stack = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p || p.startsWith('<!--')) continue;
    if (p.startsWith('<')) {
      const m = p.match(/^<\s*(\/)?\s*([a-zA-Z0-9]+)([^>]*)>/);
      if (!m) continue;
      const tag = m[2].toLowerCase(); const attrs = m[3];
      if (m[1]) { for (let k = stack.length - 1; k >= 0; k--) if (stack[k].tag === tag) { stack.length = k; break; } continue; }
      if (attrs.trim().endsWith('/') || VOID.has(tag)) continue;
      const cls = (attrs.match(/class\s*=\s*"([^"]*)"/) || [])[1] || '';
      const id = (attrs.match(/\bid\s*=\s*"([^"]*)"/) || [])[1] || '';
      stack.push({ tag, skip: SKIPTAG.has(tag) || SKIPCLS.test(cls) || SKIPCLS.test(id), block: BLOCK.has(tag) });
      continue;
    }
    if (stack.some((s) => s.skip) || !stack.some((s) => s.block)) continue;
    // find every link in the original text first, then insert from the end, so offsets stay valid
    const hits = [];
    for (const l of todo) {
      if (l.ok) continue;
      const k = p.indexOf(l.key);
      if (k < 0) continue;
      const at = k + l.pre.length;
      if (hits.some((h) => at < h.end && at + l.a.length > h.at)) continue;
      hits.push({ at, end: at + l.a.length, l }); l.ok = true;
    }
    let t = p;
    for (const h of hits.sort((x, y) => y.at - x.at)) {
      t = t.slice(0, h.at) + `<a href="${h.l.href}">${h.l.a}</a>` + t.slice(h.end);
    }
    parts[i] = t;
  }
  const out = html.slice(0, start) + parts.join('') + html.slice(end);
  return { html: out, done: todo.filter((l) => l.ok && !l.had).length, miss: todo.filter((l) => !l.ok) };
}

let done = 0, miss = 0; const missed = [];
for (const [route, links] of Object.entries(MAP)) {
  const file = path.join(DIST, route, 'index.html');
  if (!fs.existsSync(file)) { miss += links.length; missed.push(`${route} (no page)`); continue; }
  const r = linkPage(fs.readFileSync(file, 'utf8'), links);
  fs.writeFileSync(file, r.html);
  done += r.done; miss += r.miss.length;
  for (const l of r.miss) missed.push(`${route} -> ${l.href} "${l.a}"`);
}
console.log(`internal-links: ${done} links added, ${miss} not found`);
if (missed.length) console.log(missed.slice(0, 20).join('\n'));
