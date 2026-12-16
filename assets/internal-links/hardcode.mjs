// one-off: write the links from src/data/internal-links.json into the page source (content files and template slots)
import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.argv[2];
const MAP = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/internal-links.json'), 'utf8'));
const pages = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/pages.json'), 'utf8'));
const VOID = new Set(['area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr']);
const SKIPTAG = new Set(['a','h1','h2','h3','h4','h5','h6','script','style','button','figcaption','nav','header','footer','form','select','textarea','svg','iframe','noscript','label','title']);
const SKIPCLS = /comment|widget-posts|posts-container|post__card|nav-menu|share|breadcrumb|toc|byline|subscribe|wpcf7|newsletter/;
const BLOCK = new Set(['p','li','td','th','blockquote','dd','dt']);
const TOK = /(<!--[\s\S]*?-->|<[^>]+>)/;
function link(html, todo, needBlock = true) {
  const parts = html.split(TOK); const stack = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p || p.startsWith('<!--')) continue;
    if (p.startsWith('<')) {
      const m = p.match(/^<\s*(\/)?\s*([a-zA-Z0-9]+)([^>]*)>/); if (!m) continue;
      const tag = m[2].toLowerCase(), attrs = m[3];
      if (m[1]) { for (let k = stack.length - 1; k >= 0; k--) if (stack[k].tag === tag) { stack.length = k; break; } continue; }
      if (attrs.trim().endsWith('/') || VOID.has(tag)) continue;
      const cls = (attrs.match(/class\s*=\s*"([^"]*)"/) || [])[1] || ''; const id = (attrs.match(/\bid\s*=\s*"([^"]*)"/) || [])[1] || '';
      stack.push({ tag, skip: SKIPTAG.has(tag) || SKIPCLS.test(cls) || SKIPCLS.test(id), block: BLOCK.has(tag) }); continue;
    }
    if (stack.some((s) => s.skip) || (needBlock && !stack.some((s) => s.block))) continue;
    const hits = [];
    for (const l of todo) {
      if (l.ok) continue; const k = p.indexOf(l.key); if (k < 0) continue;
      const at = k + l.pre.length; if (hits.some((h) => at < h.end && at + l.a.length > h.at)) continue;
      hits.push({ at, end: at + l.a.length, l }); l.ok = true;
    }
    let t = p; for (const h of hits.sort((x, y) => y.at - x.at)) t = t.slice(0, h.at) + `<a href="${h.l.href}">${h.l.a}</a>` + t.slice(h.end);
    parts[i] = t;
  }
  return parts.join('');
}
let done = 0; const miss = []; let slotEdits = 0;
for (const [route, links] of Object.entries(MAP)) {
  const pg = pages.find((p) => p.route === route);
  const todo = links.map((l) => ({ ...l, key: l.pre + l.a + l.post, ok: false }));
  if (pg?.file) {
    const f = path.join(ROOT, 'src/content/pages', pg.file);
    const before = fs.readFileSync(f, 'utf8'); const after = link(before, todo);
    if (after !== before) fs.writeFileSync(f, after);
  }
  if (pg?.slots) for (const [k, v] of Object.entries(pg.slots)) if (typeof v === 'string') { const nv = link(v, todo, false); if (nv !== v) { pg.slots[k] = nv; slotEdits++; } }
  for (const l of todo) l.ok ? done++ : miss.push(`${route} -> ${l.href} "${l.a}" | ${l.pre}[${l.a}]${l.post}`);
}
if (slotEdits) fs.writeFileSync(path.join(ROOT, 'src/data/pages.json'), JSON.stringify(pages, null, 2));
console.log(`hardcoded ${done}, slot edits ${slotEdits}, missed ${miss.length}`); fs.writeFileSync(path.join(ROOT, '../hardcode-miss.txt'), miss.join('\n'));
