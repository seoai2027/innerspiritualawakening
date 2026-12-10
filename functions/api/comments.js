// GET  /api/comments?page=/some-post/  -> approved comments for that page
// POST /api/comments                   -> new comment, saved as pending, alert email to the site owner
//
// Bindings and variables (Pages project > Settings):
//   DB                D1 binding
//   TURNSTILE_SECRET  secret
//   MOD_SECRET        secret, long random string (signs the moderation link)
//   EMAIL_TOKEN       secret, API token with Email Sending permission (optional: no email without it)
//   ACCOUNT_ID        Cloudflare account id
//   NOTIFY_TO         your verified destination address (Gmail)
//   NOTIFY_FROM       sender on a domain set up for Email Sending, for example comments@innerspiritualawakening.com
import { json, sign, esc, turnstileOk, LINK_DAYS } from '../../comments/shared.js';

const PAGE_RE = /^\/[a-z0-9\-/]{0,200}$/;
const PARENT_RE = /^d?\d{1,9}$/;

export async function onRequestGet({ request, env }) {
  const page = new URL(request.url).searchParams.get('page') || '';
  if (!PAGE_RE.test(page)) return json({ error: 'Bad page.' }, 400);
  const { results } = await env.DB.prepare(
    "SELECT id, parent, name, body, created FROM comments WHERE page = ? AND status = 'approved' ORDER BY created"
  ).bind(page).all();
  return json({ comments: results }, 200, { 'Cache-Control': 'public, max-age=30' });
}

export async function onRequestPost({ request, env, waitUntil }) {
  let form;
  try { form = await request.formData(); } catch { return json({ error: 'Bad request.' }, 400); }
  const get = (k) => String(form.get(k) || '').trim();

  // Honeypot: a person never fills this field. Bots get a fake success and nothing is saved.
  if (get('website')) return json({ ok: true });

  const page = get('page');
  const name = get('author').replace(/\s+/g, ' ');
  const body = get('comment').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n');
  const parent = PARENT_RE.test(get('parent')) ? get('parent') : null;

  if (!PAGE_RE.test(page)) return json({ error: 'Bad page.' }, 400);
  if (name.length < 1 || name.length > 80) return json({ error: 'Please give a name (up to 80 characters).' }, 400);
  if (body.length < 2 || body.length > 3000) return json({ error: 'Please write a comment (up to 3,000 characters).' }, 400);
  if ((body.match(/https?:\/\/|www\./gi) || []).length > 1) return json({ error: 'Please include no more than one link.' }, 400);

  if (!(await turnstileOk(env, request, get('cf-turnstile-response'), 'comment')))
    return json({ error: 'The spam check failed. Please reload the page and try again.' }, 403);

  // F19: the page must exist in this deployment, so no junk rows for paths that do not exist.
  if (env.ASSETS) {
    const pg = await env.ASSETS.fetch(new URL(page, request.url)).catch(() => null);
    if (pg && pg.body) pg.body.cancel();
    if (!pg || pg.status !== 200) return json({ error: 'Bad page.' }, 400);
  }

  const row = await env.DB.prepare(
    "INSERT INTO comments (page, parent, name, body, status, created) VALUES (?, ?, ?, ?, 'pending', ?) RETURNING id"
  ).bind(page, parent, name, body, new Date().toISOString()).first();

  waitUntil(notify(env, new URL(request.url).origin, { id: row.id, page, name, body }).catch((e) => console.log('email error', e)));
  return json({ ok: true });
}

async function notify(env, origin, c) {
  if (!env.EMAIL_TOKEN || !env.ACCOUNT_ID || !env.NOTIFY_TO || !env.NOTIFY_FROM || !env.MOD_SECRET) return;
  const exp = Math.floor(Date.now() / 1000) + LINK_DAYS * 86400;
  const link = `${origin}/api/moderate?id=${c.id}&exp=${exp}&sig=${await sign(env.MOD_SECRET, c.id, exp)}`;
  const text = `New comment on ${origin}${c.page}\n\nFrom: ${c.name}\n\n${c.body}\n\nApprove or delete (link works for ${LINK_DAYS} days): ${link}\n`;
  const html = `<p>New comment on <a href="${esc(origin + c.page)}">${esc(c.page)}</a></p>`
    + `<p><b>${esc(c.name)}</b></p><p style="white-space:pre-wrap">${esc(c.body)}</p>`
    + `<p><a href="${esc(link)}">Approve or delete</a></p>`;
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.ACCOUNT_ID}/email/sending/send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.EMAIL_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: env.NOTIFY_TO, from: env.NOTIFY_FROM, subject: `New comment from ${c.name}`.slice(0, 120), text, html }),
  });
  if (!r.ok) console.log('email send failed', r.status, await r.text());
}
