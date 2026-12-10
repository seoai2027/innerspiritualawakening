// Forms (11 Dec 2026). Runs after subscribe/inject.mjs in `npm run build`.
// Connects the old Elementor forms (contact, meetup, event registration; they posted nowhere)
// to Web3Forms. Settings: forms/forms.json. Script: forms/client.js, copied to dist/forms.js.
// Without JavaScript the form posts to Web3Forms directly.
import fs from 'node:fs';
import path from 'node:path';

const DIST = 'dist';
const SITE = 'https://innerspiritualawakening.com';
const cfg = JSON.parse(fs.readFileSync('forms/forms.json', 'utf8'));
const ids = Object.keys(cfg.forms).join('|');
const FORM_RE = new RegExp(
  `<form class="form" method="post" name="New Form" aria-label="New Form">\\s*` +
  `<input type="hidden" name="post_id" value="\\d+">\\s*` +
  `<input type="hidden" name="form_id" value="(${ids})">[\\s\\S]*?<\\/form>`, 'g');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function rewrite(formHtml, id, route) {
  const f = cfg.forms[id];
  let s = formHtml;
  // old WordPress hidden inputs: not needed
  s = s.replace(/\s*<input type="hidden" name="(post_id|form_id|referer_title|queried_id)" value="[^"]*">/g, '');
  // plain field names (Web3Forms uses "email" as Reply-To)
  s = s.replace(/name="form_fields\[(name|email|message)\]"/g, 'name="$1"');
  s = s.replace(/name="form_fields\[94f1c62\]"/g, 'name="Additional guests"');
  s = s.replace(/<option value=""><\/option>/g, '');
  // autocomplete hints
  s = s.replace(/(<input[^>]*name="name")/, '$1 autocomplete="name"');
  s = s.replace(/(<input[^>]*name="email")/, '$1 autocomplete="email"');
  const head =
    `<form class="form" method="post" action="${esc(cfg.endpoint)}" name="New Form" aria-label="${esc(f.name)}"` +
    ` data-w3f-form="${esc(f.name)}" data-w3f-endpoint="${esc(cfg.endpoint)}"` +
    ` data-w3f-success="${esc(cfg.success)}" data-w3f-error="${esc(cfg.error)}">` +
    `<input type="hidden" name="access_key" value="${esc(cfg.access_key)}">` +
    `<input type="hidden" name="subject" value="${esc(f.subject)}">` +
    `<input type="hidden" name="from_name" value="${esc(cfg.from_name)}">` +
    `<input type="hidden" name="redirect" value="${esc(SITE + route + '?sent=1')}">` +
    `<input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off" aria-hidden="true" style="display:none">`;
  return s.replace(/^<form[^>]*>/, head);
}

function* htmlFiles(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* htmlFiles(p);
    else if (e.name.endsWith('.html')) yield p;
  }
}

let n = 0;
for (const file of htmlFiles(DIST)) {
  let html = fs.readFileSync(file, 'utf8');
  if (!html.includes('name="form_id"')) continue;
  const rel = path.relative(DIST, path.dirname(file)).split(path.sep).join('/');
  const route = file.endsWith('index.html') ? (rel ? `/${rel}/` : '/') : '/';
  let hit = 0;
  html = html.replace(FORM_RE, (m, id) => { hit++; return rewrite(m, id, route); });
  if (!hit) continue;
  if (!html.includes('/forms.js')) html = html.replace('</body>', '<script src="/forms.js" defer></script></body>');
  fs.writeFileSync(file, html);
  n += hit;
}
fs.copyFileSync('forms/client.js', path.join(DIST, 'forms.js'));
console.log(`forms: ${n} forms connected to Web3Forms`);
