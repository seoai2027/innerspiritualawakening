// Markdown for agents + llms.txt (10 Dec 2026). Runs after css-split in `npm run build`.
// For each page in dist: writes a clean Markdown copy (/x/ -> /x.md, / -> /index.md),
// adds <link rel="alternate" type="text/markdown"> to the page, and writes dist/llms.txt
// from the hand-written head in public/llms.txt plus one section per site area.
import fs from 'node:fs';
import path from 'node:path';
import { parseHTML } from 'linkedom';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';

const SITE = 'https://innerspiritualawakening.com';
const DIST = 'dist';
const pages = JSON.parse(fs.readFileSync('src/data/pages.json', 'utf8'));
const mdPath = (route) => (route === '/' ? '/index.md' : route.replace(/\/$/, '') + '.md');

// parts of the page body that are not content
const DROP = ['script', 'style', 'noscript', 'svg', 'form', 'template', '.screen-reader-text', '.comments-area',
  '.widget-progress-tracker', '.widget-share-buttons', '.share-btn', '.wpr-grid-item-lightbox', '.yt-facade-play'];

const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced', emDelimiter: '*' });
td.use(gfm);
td.addRule('yt', { filter: (n) => n.nodeName === 'BUTTON' && n.getAttribute('data-yt'),
  replacement: (_c, n) => `\n\n[Watch the video on YouTube](https://www.youtube.com/watch?v=${n.getAttribute('data-yt')})\n\n` });
td.addRule('iframe', { filter: 'iframe', replacement: (_c, n) => {
  const src = n.getAttribute('src') || n.getAttribute('data-src') || '';
  const label = /spotify/.test(src) ? 'Listen on Spotify' : /soundcloud/.test(src) ? 'Listen on SoundCloud' : 'Embedded media';
  return src ? `\n\n[${label}](${src})\n\n` : '';
} });
td.addRule('button', { filter: 'button', replacement: (c) => c });
td.remove(['picture source']);

const abs = (u) => (!u || /^(https?:|mailto:|tel:|#|data:)/.test(u) ? u : new URL(u, SITE).href);
const clean = (s) => s.replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const yamlStr = (s) => JSON.stringify(s || '');

const entries = [];
for (const pg of pages) {
  const route = pg.route;
  const file = path.join(DIST, route, 'index.html');
  if (!fs.existsSync(file)) continue;
  let html = fs.readFileSync(file, 'utf8');
  const { document } = parseHTML(html);
  const robots = document.querySelector('meta[name="robots"]')?.getAttribute('content') || '';
  if (/noindex/.test(robots)) continue;
  const title = (document.querySelector('title')?.textContent || '').trim();
  const desc = (document.querySelector('meta[name="description"]')?.getAttribute('content') || '').trim();
  const main = [...document.body.children].find((e) => e.tagName === 'DIV');
  if (!main) continue;
  DROP.forEach((q) => main.querySelectorAll(q).forEach((e) => e.remove()));
  main.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') || img.getAttribute('data-src');
    if (src) img.setAttribute('src', abs(src));
    img.removeAttribute('title');
  });
  main.querySelectorAll('a[href]').forEach((a) => a.setAttribute('href', abs(a.getAttribute('href'))));
  const h1 = (main.querySelector('h1')?.textContent || title).replace(/\s+/g, ' ').trim();
  let body = clean(td.turndown(main.innerHTML));
  if (!/^# /m.test(body)) body = `# ${h1}\n\n${body}`;
  const url = SITE + route;
  const md = `---\ntitle: ${yamlStr(title)}\ndescription: ${yamlStr(desc)}\nurl: ${url}\nauthor: Rajiv Agarwal\n---\n\n${body}\n`;
  const out = path.join(DIST, mdPath(route));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, md);
  // let agents find the Markdown copy
  const link = `<link rel="alternate" type="text/markdown" href="${mdPath(route)}">`;
  if (!html.includes('type="text/markdown"')) fs.writeFileSync(file, html.replace('</head>', `${link}</head>`));
  entries.push({ route, h1, desc });
}

// llms.txt: hand-written head (public/llms.txt) with links moved to .md, then one section per area
const head = fs.readFileSync('public/llms.txt', 'utf8').trim()
  .replace(/\]\((https:\/\/innerspiritualawakening\.com)(\/[^)]*)\)/g, (_m, s, r) => `](${s}${mdPath(r)})`);
const inHead = new Set([...head.matchAll(/\]\(https:\/\/innerspiritualawakening\.com([^)]*)\.md\)/g)].map((m) => (m[1] === '/index' ? '/' : m[1] + '/')));
const groups = new Map();
for (const e of entries) {
  if (e.route === '/' || /\/page\/\d+\/$/.test(e.route)) continue;
  const parts = e.route.split('/').filter(Boolean);
  const key = parts.length > 1 ? '/' + parts[0] + '/' : (entries.some((x) => x.route !== e.route && x.route.startsWith(e.route)) ? e.route : '');
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(e);
}
const headLabels = new Map([...head.matchAll(/- \[([^\]]+)\]\(https:\/\/innerspiritualawakening\.com([^)]*)\.md\)/g)].map((m) => [m[2] + '/', m[1]]));
const titleCase = (slug) => slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const LABELS = { '/sri-ramakrishna-paramahams-life-biography/': 'Sri Ramakrishna Paramahamsa', '/swami-bhagawan-nityananda-baba/': 'Swami Nityananda of Ganeshpuri', '/j-krishnamurti/': 'J. Krishnamurti', '/melbourne/': 'Spiritual Teacher in Melbourne' };
const nameOf = (key) => (key ? LABELS[key] || headLabels.get(key) || titleCase(key.replace(/\//g, '')) : 'Articles');
const line = (e) => `- [${e.h1}](${SITE}${mdPath(e.route)})${e.desc ? ': ' + e.desc : ''}`;
const sections = [...groups.entries()]
  .sort(([a, x], [b, y]) => (a === '' ? -1 : b === '' ? 1 : y.length - x.length))
  .map(([key, list]) => {
    const items = list.filter((e) => !(inHead.has(e.route) && e.route === key) || list.length === 1)
      .sort((a, b) => (a.route === key ? -1 : b.route === key ? 1 : a.h1.localeCompare(b.h1)));
    return `## ${nameOf(key)}\n${items.map(line).join('\n')}`;
  });
const note = 'Each page has a Markdown copy: add .md to the page path (for example /ramana-maharshi.md). The home page is /index.md.';
fs.writeFileSync(path.join(DIST, 'llms.txt'), `${head}\n\n${note}\n\n${sections.join('\n\n')}\n`);
console.log(`agent-md: ${entries.length} Markdown pages, llms.txt with ${groups.size} sections`);
