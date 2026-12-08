// css-split.mjs (step 6, post-build): split the bundled site CSS per page group and purge each group.
// Runs after `astro build` (package.json build script), so the Cloudflare build splits the CSS of new pages too.
// - Group: the data-css-group attribute of <body> (a template name, or the route of a one-off page).
// - Content per group: the group's built pages + scripts/css-fixtures/<group>.html (if any) + src/scripts/site.ts.
// - Heading-class selectors are swapped for placeholder classes during the purge, so PurgeCSS keeps them.
// - Group CSS of 15 KiB gzipped or less is inlined as <style> on groups of fewer than 5 pages; larger CSS, and the CSS of
//   template groups of 5 pages or more, goes to one hashed file per group in /_astro/ (cached a year).
// - Shared file: units most groups have go to /_astro/shared.<hash>.css (cached a year), linked before the group CSS,
//   when moving them does not change the cascade (see the shared-file part below).
// - After PurgeCSS: each selector is tested with querySelector (linkedom) on the group's pages and fixture, without
//   state pseudo-classes and pseudo-elements; a selector that matches nothing is removed (a rule with no selector left goes).
//   Selectors with classes site.ts adds, and selectors the parser cannot test, are kept.
// - scripts/css-drop/<group>.json (optional, from css_coverage.py): rules a browser coverage run found unused; removed first.
// - The bundled CSS file is removed when no page links it any more.
// Usage: node scripts/css-split.mjs   (from the project folder)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { PurgeCSS } from 'purgecss';
import purgeHtml from 'purgecss-from-html';
import { parseHTML } from 'linkedom';

const DIST = 'dist';
const GROUP_LINK_MIN = 5;   // a template group with 5 or more pages gets a cached file, so the next page of the group loads no CSS again (8 Dec 2026)
const INLINE_MAX = 15 * 1024; // 14 KiB in the skill; raised to 15 KiB (30 Nov 2026) so the home page CSS (14.3 KiB) is inline, not render-blocking
const htmlFiles = fs.readdirSync(DIST, { recursive: true }).map(String).filter((f) => f.endsWith('.html')).map((f) => path.join(DIST, f));
const linkRe = /<link rel="stylesheet" href="(\/_astro\/[^"]+\.css)"\s*\/?>/g;

// pages by group
const groups = new Map();
const bundles = new Set();
for (const f of htmlFiles) {
  const h = fs.readFileSync(f, 'utf8');
  const g = (h.match(/<body[^>]*data-css-group="([^"]*)"/) || [])[1];
  if (!g) continue;
  const links = [...h.matchAll(linkRe)].map((m) => m[1]);
  if (!links.length) continue;
  links.forEach((l) => bundles.add(l));
  if (!groups.has(g)) groups.set(g, { files: [], links });
  groups.get(g).files.push(f);
}
// safelist: every class word site.ts uses (it adds classes at run time)
const ts = fs.existsSync('src/scripts/site.ts') ? fs.readFileSync('src/scripts/site.ts', 'utf8') : '';
const tsWords = [...new Set(ts.match(/[A-Za-z][\w-]{2,}/g) || [])];
const extraSafe = fs.existsSync('scripts/css-safelist.json') ? JSON.parse(fs.readFileSync('scripts/css-safelist.json', 'utf8')) : { standard: [], greedy: [] };

const HX = /:is\(h1,h2,h3,h4,h5,h6,div\):where\(\.hx-h([1-6])\)/g;
const SKIP = ':where(:not([class*="hx-h"]))';
const SKIPRE = /:where\(:not\(\[class\*="hx-h"\]\)\)/g;
// split a selector list on top-level commas
function splitSel(sel) {
  const out = []; let depth = 0, cur = '';
  for (const ch of sel) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out;
}
const slug = (g) => g.replace(/^\/|\/$/g, '').replace(/[^a-z0-9]+/gi, '-') || 'home';


// ---------- selector test (linkedom) ----------
const STATE = /:(?:hover|focus|focus-visible|focus-within|active|checked|visited|target|disabled|enabled|placeholder-shown|-webkit-[\w-]+|-moz-[\w-]+)(?![\w-])/g;
const PSEUDO_EL = /::?(?:before|after|placeholder|selection|marker|first-letter|first-line|backdrop|-webkit-[\w-]+|-moz-[\w-]+)(?:\([^)]*\))?/g;
function testable(sel) {
  let s = sel.replace(PSEUDO_EL, '').replace(STATE, '').trim();
  s = s.replace(/\s*[>+~]\s*$/, '').trim();
  return s || '*';
}
function pruneUnits(units, docs, keepWords) {
  const out = [];
  for (const u of units) {
    if (u.startsWith('@media') || u.startsWith('@supports') || u.startsWith('@container') || u.startsWith('@layer')) {
      const i = u.indexOf('{');
      const inner = pruneUnits(topUnits(u.slice(i + 1, -1)), docs, keepWords);
      if (inner.length) out.push(`${u.slice(0, i)}{${inner.join('')}}`);
      continue;
    }
    if (u.startsWith('@')) { out.push(u); continue; }
    const i = u.indexOf('{'); if (i < 0) { out.push(u); continue; }
    const sels = splitSel(u.slice(0, i));
    const keep = sels.filter((one) => {
      const cls = one.match(/\.[A-Za-z_][\w-]*/g) || [];
      if (cls.some((c) => keepWords.has(c.slice(1)))) return true;
      const t = testable(one);
      try { return docs.some((d) => d.querySelector(t)); } catch { return true; }
    });
    if (keep.length) out.push(keep.length === sels.length ? u : `${keep.join(',')}${u.slice(i)}`);
  }
  return out;
}
const tsSet = new Set(tsWords);

let inlined = 0, linked = 0;
const report = [];
const results = new Map();

// top-level CSS statements (rules, @media blocks, @font-face ...)
function topUnits(css) {
  const out = []; let depth = 0, start = 0, q = null;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { out.push(css.slice(start, i + 1).trim()); start = i + 1; } }
    else if (c === ';' && depth === 0) { out.push(css.slice(start, i + 1).trim()); start = i + 1; }
  }
  return out.filter(Boolean);
}
// rules that a coverage run found unused in every state (scripts/css-drop/<group>.json, written by css_coverage.py)
function applyDrop(css, name) {
  const f = `scripts/css-drop/${name}.json`;
  if (!fs.existsSync(f)) return css;
  const drop = new Set(JSON.parse(fs.readFileSync(f, 'utf8')).map((d) => `${d.media}\u0000${d.rule}`));
  const keep = [];
  for (const u of topUnits(css)) {
    if (u.startsWith('@media')) {
      const i = u.indexOf('{'); const prelude = u.slice(0, i).trim();
      const inner = topUnits(u.slice(i + 1, -1)).filter((r) => !drop.has(`${prelude}\u0000${r}`));
      if (inner.length) keep.push(`${u.slice(0, i)}{${inner.join('')}}`);
    } else if (!drop.has(`\u0000${u}`)) keep.push(u);
  }
  return keep.join('');
}
for (const [g, info] of groups) {
  let css = info.links.map((l) => fs.readFileSync(path.join(DIST, l), 'utf8')).join('\n');
  css = css.replace(HX, '.hxkeep$1').replace(SKIPRE, '.hxskip');
  const fixture = `scripts/css-fixtures/${slug(g)}.html`;
  const content = [...info.files];
  if (fs.existsSync(fixture)) content.push(fixture);
  const res = await new PurgeCSS().purge({
    content,
    css: [{ raw: css }],
    extractors: [{ extractor: purgeHtml, extensions: ['html'] }],
    safelist: {
      standard: [...tsWords, ...extraSafe.standard, 'hxkeep1', 'hxkeep2', 'hxkeep3', 'hxkeep4', 'hxkeep5', 'hxkeep6', 'hxskip'],
      greedy: (extraSafe.greedy || []).map((x) => new RegExp(x)),
    },
    fontFace: true,
    keyframes: true,
    variables: true, // remove custom properties no kept rule uses (WordPress global-style colours and similar)
  });
  let out = res[0].css.replace(/\.hxkeep([1-6])/g, ':is(h1,h2,h3,h4,h5,h6,div):where(.hx-h$1)').replace(/\.hxskip/g, SKIP);
  // heading-class copies only for hx classes used in this group
  const used = new Set();
  for (const f of content) for (const m of fs.readFileSync(f, 'utf8').matchAll(/hx-h([1-6])/g)) used.add(m[1]);
  out = out.replace(/(^|[{};])([^{};@]+)\{/g, (m, pre, sel) => {
    if (!sel.includes('.hx-h')) return m;
    const items = splitSel(sel).filter((x) => { const k = x.match(/\.hx-h([1-6])/); return !k || used.has(k[1]); });
    return items.length ? `${pre}${items.join(',')}{` : `${pre}@@EMPTY@@{`;
  });
  out = out.replace(/@@EMPTY@@\{[^}]*\}/g, ''); // rules whose selector list became empty
  out = applyDrop(out, slug(g));
  const docs = content.map((f) => parseHTML(fs.readFileSync(f, 'utf8')).document);
  results.set(g, { info, docs, units: pruneUnits(topUnits(out), docs, tsSet) });
}

// ---------- shared file: CSS most groups have goes to one cached file (8 Dec 2026) ----------
// A unit (rule or @media block) that is exactly the same in at least SHARE_MIN of the groups goes to /_astro/shared.<hash>.css,
// linked before the group CSS. Moving a unit to the front changes the rule order, so a unit moves only when, in every
// group that has it, no unit that stays in the group CSS and comes before it sets the same property (shorthands count)
// on an element both can match (tested on the group's pages and fixture, without state classes and pseudo-classes).
// In a group that does not have the unit, the unit matches nothing (the purge removed it there), so it has no effect.
const SHARE_MIN = 0.8;
const family = (p) => {
  p = p.replace(/^-(webkit|moz|ms|o)-/, '');
  if (p.startsWith('--')) return p;
  if (p === 'all') return '*';
  if (/^(top|right|bottom|left|inset)/.test(p)) return 'inset';
  if (/^(row-gap|column-gap|gap|grid-gap)$/.test(p)) return 'gap';
  if (/^(place|align|justify)-/.test(p)) return 'align';
  return p.split('-')[0];
};
function rulesOf(u) {
  if (/^@media\s*(print|\(width\s*<=\s*-1px\))/.test(u)) return [];   // print, and Elementor's never-true breakpoint: no screen effect
  if (/^@(media|supports|container|layer)/.test(u)) { const i = u.indexOf('{'); return topUnits(u.slice(i + 1, -1)).flatMap(rulesOf); }
  if (u.startsWith('@')) return [];
  const i = u.indexOf('{'); if (i < 0) return [];
  const props = new Set([...u.slice(i + 1, -1).matchAll(/(?:^|;)\s*([-\w]+)\s*:/g)].map((m) => family(m[1])));
  return [{ sels: splitSel(u.slice(0, i)), props }];
}
// classes site.ts adds or removes at run time: left out of the element test, so the test covers every state
const runtimeCls = [...new Set([...ts.matchAll(/classList\.(?:add|toggle|remove)\(\s*'([\w-]+)'/g)].map((m) => m[1]))];
const stateFree = (sel) => { let t = sel; for (const w of runtimeCls) t = t.replace(new RegExp(`\\.${w}(?![\\w-])`, 'g'), ''); return testable(t.replace(/:not\(\s*\)/g, '')) || '*'; };
// specificity [ids, classes, types] of one selector; null when :is/:not/:has/:matches make it uncertain
function spec(sel) {
  let t = sel.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, '');
  if (/:(is|not|has|matches|nth-child\(.*\bof\b)/.test(t)) return null;
  t = t.replace(/\[[^\]]*\]/g, ' .a ').replace(/::?(before|after|first-letter|first-line|placeholder|selection|marker|backdrop|-[\w-]+)/g, ' e ');
  const ids = (t.match(/#[\w-]+/g) || []).length;
  const cls = (t.match(/\.[\w-]+|:[\w-]+(\([^)]*\))?/g) || []).length;
  const typ = (t.replace(/#[\w-]+|\.[\w-]+|:[\w-]+(\([^)]*\))?/g, ' ').match(/(^|[\s>+~])[a-zA-Z][\w-]*/g) || []).length;
  return [ids, cls, typ];
}
const sameSpec = (a, b) => { const x = spec(a), y = spec(b); return !x || !y || (x[0] === y[0] && x[1] === y[1] && x[2] === y[2]); };
// a clash: the same property (family) on an element both selectors match, with the same specificity (else order does not matter)
function clash(g, gi, x, s) {
  for (const rs of rulesC(gi, s)) for (const rx of rulesC(gi, x)) {
    if (!(rs.props.has('*') || rx.props.has('*') || [...rs.props].some((p) => rx.props.has(p)))) continue;
    for (const a of rs.sels) {
      const ea = elsOf(g, gi, [a]); if (ea && !ea.size) continue;
      for (const b of rx.sels) {
        if (!sameSpec(a, b)) continue;
        const eb = elsOf(g, gi, [b]); if (eb && !eb.size) continue;
        if (!ea || !eb) return true;
        const [p, q] = ea.size < eb.size ? [ea, eb] : [eb, ea];
        for (const e of p) if (q.has(e)) return true;
      }
    }
  }
  return false;
}
const allG = [...results.keys()];
const info2 = new Map();
for (const g of allG) {
  const r = results.get(g);
  // element test on at most 8 pages of the group plus its fixture: the pages of one group share one template
  const d = r.docs.length > 9 ? [...r.docs.slice(0, 8), r.docs[r.docs.length - 1]] : r.docs;
  info2.set(g, { pos: new Map(r.units.map((u, i) => [u, i])), rules: new Map(), els: new Map(), docs: d });
}
const rulesC = (gi, u) => { if (!gi.rules.has(u)) gi.rules.set(u, rulesOf(u)); return gi.rules.get(u); };
function elsOf(g, gi, sels) {
  const key = sels.join(',');
  if (gi.els.has(key)) return gi.els.get(key);
  let set = new Set();
  for (const one of sels) {
    const t = stateFree(one);
    for (const d of gi.docs) { try { d.querySelectorAll(t).forEach((e) => set.add(e)); } catch { set = null; break; } }
    if (!set) break;
  }
  gi.els.set(key, set); return set;   // null: could not test (treated as matching everything)
}
const count = new Map();
for (const g of allG) for (const u of new Set(results.get(g).units)) count.set(u, (count.get(u) || 0) + 1);
const cand = new Set([...count].filter(([, n]) => n >= Math.ceil(allG.length * SHARE_MIN)).map(([u]) => u));
const order = [];   // one order for the candidates (all groups keep the source order, so their orders agree)
for (const g of allG) { let at = -1; for (const u of results.get(g).units) if (cand.has(u)) { const k = order.indexOf(u); if (k < 0) order.splice(++at, 0, u); else at = k; } }
const moved = new Set();
for (const s of order) {
  let ok = true;
  for (const g of allG) {
    const gi = info2.get(g); const at = gi.pos.get(s); if (at === undefined) continue;
    const units = results.get(g).units;
    for (let i = 0; i < at && ok; i++) if (!moved.has(units[i]) && clash(g, gi, units[i], s)) ok = false;
    if (!ok) break;
  }
  if (ok) moved.add(s);
}
const sharedCss = order.filter((u) => moved.has(u)).join('');
let sharedTag = '';
if (sharedCss) {
  const name = `/_astro/shared.${crypto.createHash('sha256').update(sharedCss).digest('hex').slice(0, 10)}.css`;
  fs.writeFileSync(path.join(DIST, name), sharedCss);
  sharedTag = `<link rel="stylesheet" href="${name}">`;
  for (const r of results.values()) r.units = r.units.filter((u) => !moved.has(u));
  console.log(`css-split: shared file ${Math.round(sharedCss.length / 1024)} KB (${Math.round(zlib.gzipSync(sharedCss).length / 1024)} KB gzip), ${moved.size} of ${cand.size} common units`);
}
for (const [g, { info, units }] of results) {
  const out = units.join('');
  const gz = zlib.gzipSync(out).length;
  let tag = sharedTag;
  if (!out) { /* nothing page-specific */ }
  else if (gz <= INLINE_MAX && info.files.length < GROUP_LINK_MIN) {
    tag += `<style>${out}</style>`;
    inlined++;
  } else {
    const hash = crypto.createHash('sha256').update(out).digest('hex').slice(0, 10);
    const name = `/_astro/${slug(g)}.${hash}.css`;
    fs.writeFileSync(path.join(DIST, name), out);
    tag += `<link rel="stylesheet" href="${name}">`;
    linked++;
  }
  for (const f of info.files) {
    let h = fs.readFileSync(f, 'utf8');
    let first = true;
    h = h.replace(linkRe, () => (first ? ((first = false), tag) : ''));
    fs.writeFileSync(f, h);
  }
  report.push([g, info.files.length, Math.round(out.length / 1024), Math.round(gz / 1024)]);
}
// remove bundles no page links any more
for (const b of bundles) {
  const still = htmlFiles.some((f) => fs.readFileSync(f, 'utf8').includes(b));
  if (!still) fs.rmSync(path.join(DIST, b));
}
console.log(`css-split: ${groups.size} groups, ${inlined} inlined, ${linked} linked`);
if (process.env.CSS_SPLIT_REPORT) for (const r of report) console.log(r.join('\t'));
