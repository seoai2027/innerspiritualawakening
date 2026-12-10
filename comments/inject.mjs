// Comments (10 Dec 2026). Runs last in `npm run build`, after agent-md.mjs.
// For each page in dist with the old WordPress comment form: replaces the form with one that posts to
// /api/comments (Pages Function + D1), and adds /comments.js. Old comments in the HTML are not touched.
// Turnstile site key: build variable TURNSTILE_SITE_KEY (Pages project > Settings > Variables).
import fs from 'node:fs';
import path from 'node:path';

const DIST = 'dist';
const TEST_KEY = '1x00000000000000000000AA'; // Cloudflare test key: always passes, only for local tests
const siteKey = process.env.TURNSTILE_SITE_KEY || TEST_KEY;
if (siteKey === TEST_KEY) console.warn('comments: TURNSTILE_SITE_KEY is not set, the Turnstile test key is used');

const FORM_RE = /<form action="\/wp-comments-post\.php"[\s\S]*?<\/form>/;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const form = (route) => `<form action="/api/comments" method="post" id="commentform" class="comment-form" data-sitekey="${esc(siteKey)}">`
  + `<p class="comment-notes">Comments show after a review. Please keep them on topic.</p>`
  + `<p class="comment-replying" hidden><span></span> <a href="#respond" class="comment-cancel-reply">Cancel reply</a></p>`
  + `<p><label for="comment">Comment <span >*</span></label> <textarea id="comment" name="comment" cols="45" rows="8" minlength="2" maxlength="3000" required></textarea></p>`
  + `<p><label for="author">Name <span >*</span></label> <input id="author" name="author" type="text" value="" size="30" maxlength="80" autocomplete="name" required></p>`
  + `<p aria-hidden="true" style="position:absolute;left:-9999px"><label for="website">Leave this field empty</label> <input id="website" name="website" type="text" value="" tabindex="-1" autocomplete="off"></p>`
  + `<div id="cf-turnstile"></div>`
  + `<p><input name="submit" type="submit" id="submit" class="submit" value="Post Comment"> <input type="hidden" name="page" value="${esc(route)}"> <input type="hidden" name="parent" value=""></p>`
  + `<p class="comment-msg" role="status" aria-live="polite"></p></form>`;

function* htmlFiles(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* htmlFiles(p);
    else if (e.name === 'index.html') yield p;
  }
}

let n = 0;
for (const file of htmlFiles(DIST)) {
  let html = fs.readFileSync(file, 'utf8');
  if (!FORM_RE.test(html)) continue;
  const rel = path.relative(DIST, path.dirname(file)).split(path.sep).join('/');
  const route = rel ? `/${rel}/` : '/';
  html = html.replace(FORM_RE, () => form(route));
  if (!html.includes('src="/comments.js"')) html = html.replace('</body>', '<script src="/comments.js" defer></script></body>');
  fs.writeFileSync(file, html);
  n++;
}
fs.copyFileSync('comments/client.js', path.join(DIST, 'comments.js'));
console.log(`comments: form replaced on ${n} pages`);
