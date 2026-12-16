import fs from 'node:fs'; import path from 'node:path';
const R = process.argv[2];
const X = await import(path.join(R, 'src/lib/__bake_fixes.ts'));
const S = JSON.parse(fs.readFileSync(path.join(R, 'src/data/schema.json'), 'utf8'));
const F = JSON.parse(fs.readFileSync(path.join(R, 'src/data/fixes.json'), 'utf8'));
const rd = (p: string) => fs.readFileSync(path.join(R, p), 'utf8');
const wr = (p: string, s: string) => fs.writeFileSync(path.join(R, p), s);
const srep = (s: string) => S.replace.reduce((h: string, [a, b]: string[]) => h.replaceAll(a, b), s);
const fixText = (route: string, s: any) => { const h = S.h1Fixes[route]; if (!h || typeof s !== 'string') return s; return s.replaceAll(h[0], h[1]).replaceAll(h[0].replace(' - ', ' – '), h[1].replace(' - ', ' – ')); };
const vcard = (b: string) => b.replaceAll(' class="comment-author vcard"', ' class="comment-author"').replaceAll('<b class="fn">', '<b>');
const generic = (s: string) => X.alts(vcard(X.deadLinks(X.emptyLinks(X.captions(X.addSrcset(X.applyRenames(srep(s))))))));
const walk = (o: any, f: (s: string) => string): any => typeof o === 'string' ? f(o) : Array.isArray(o) ? o.map((x) => walk(x, f)) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(v, f)])) : o;
const indentOf = (txt: string) => { const o = JSON.parse(txt); for (const k of [0, 1, 2, '\t']) { const out = JSON.stringify(o, null, k as any); if (txt === out || txt === out + '\n') return [k, txt.endsWith('\n') ? '\n' : '']; } return [1, '\n']; };
const wj = (p: string, o: any, orig: string) => { const [k, nl] = indentOf(orig); wr(p, JSON.stringify(o, null, k as any) + nl); };
const pagesTxt = rd('src/data/pages.json'); const pages = JSON.parse(pagesTxt);
let files = 0;
for (const p of pages) {
  const route = p.route;
  if (p.file && route !== '/') {
    let s = rd(`src/content/pages/${p.file}`); const b = s;
    s = fixText(route, srep(s));
    if (route === S.copyrightSection.route) { const i = s.lastIndexOf('</p>'); if (i >= 0) s = s.slice(0, i + 4) + S.copyrightSection.html + s.slice(i + 4); }
    s = X.fixPageBody(route, s);
    if (s !== b) { wr(`src/content/pages/${p.file}`, s); files++; }
  }
  if (p.slots && route !== '/') p.slots = walk(p.slots, (v) => generic(fixText(route, v)));
  // head fields (fixHead)
  p.title = fixText(route, p.title); p.description = fixText(route, p.description);
  const og = p.og || (p.og = {});
  og.title = fixText(route, og.title); og.description = fixText(route, og.description);
  const d = F.descriptions[route]; if (d) { p.description = d; og.description = d; }
  if (route !== '/' && og.image) og.image = X.applyRenames(og.image);
  if (route !== '/' && !og.description && p.description) og.description = p.description;
  if (p.twitter && p.twitter.label1 === 'Written by') p.twitter = { ...p.twitter, data1: S.person.name };
}
wj('src/data/pages.json', pages, pagesTxt);
for (const f of ['templates.json', 'cards.json', 'comments.json']) { const t = rd(`src/data/${f}`); wj(`src/data/${f}`, walk(JSON.parse(t), generic), t); }
for (const f of ['header.html', 'footer.html']) wr(`src/components/${f}`, X.fixParts(srep(rd(`src/components/${f}`))));
console.log('content files changed', files);
