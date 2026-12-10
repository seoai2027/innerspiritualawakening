// Subscribe (11 Dec 2026). Runs after comments/inject.mjs in `npm run build`.
// Replaces the old footer form (form_id eee0df1, posted nowhere) with one that posts to /api/subscribe
// (Pages Function + D1 table `subscribers`), and adds /subscribe.js.
import fs from 'node:fs';
import path from 'node:path';

const DIST = 'dist';
// Same Turnstile widget and build variable as comments/inject.mjs (F02).
const TEST_KEY = '1x00000000000000000000AA'; // Cloudflare test key: always passes, only for local tests
const siteKey = process.env.TURNSTILE_SITE_KEY || TEST_KEY;
if (siteKey === TEST_KEY) console.warn('subscribe: TURNSTILE_SITE_KEY is not set, the Turnstile test key is used');
const FORM_RE = /<form class="form" method="post" name="New Form" aria-label="New Form">\s*<input type="hidden" name="post_id" value="\d+">\s*<input type="hidden" name="form_id" value="eee0df1">[\s\S]*?<\/form>/;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const form = (route) => `<form class="form subscribe-form" action="/api/subscribe" method="post" aria-label="Subscribe" data-sitekey="${esc(siteKey)}">`
  + `<input type="hidden" name="page" value="${esc(route)}">`
  + `<span aria-hidden="true" style="position:absolute;left:-9999px"><input name="website" type="text" value="" tabindex="-1" autocomplete="off"></span>`
  + `<div class="form-fields-wrapper labels-above">`
  + `<div class="field-group column col-100"><label for="subscribe-email" class="screen-only">Email address</label>`
  + `<input size="1" type="email" name="email" id="subscribe-email" class="field size-sm field-textual" placeholder="Your Email Address" autocomplete="email" maxlength="254" required></div>`
  + `<div class="field-group column field-type-submit col-20 e-form__buttons"><button class="el-button size-sm" type="submit"><span class="button-content-wrapper"><span class="button-text">Subscribe</span></span></button></div>`
  + `</div><div class="subscribe-ts"></div><p class="subscribe-msg" role="status" aria-live="polite"></p></form>`;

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
  if (!FORM_RE.test(html)) continue;
  const rel = path.relative(DIST, path.dirname(file)).split(path.sep).join('/');
  const route = file.endsWith('index.html') ? (rel ? `/${rel}/` : '/') : '/';
  html = html.replace(FORM_RE, () => form(route));
  if (!html.includes('/subscribe.js')) html = html.replace('</body>', '<script src="/subscribe.js" defer></script></body>');
  fs.writeFileSync(file, html);
  n++;
}
fs.copyFileSync('subscribe/client.js', path.join(DIST, 'subscribe.js'));
console.log(`subscribe: form replaced on ${n} pages`);
