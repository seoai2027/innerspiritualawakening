// Shared helpers for the comment Pages Functions (functions/api/*.js).
// Kept outside functions/ so Pages does not treat this file as a route.

export const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Robots-Tag': 'noindex', ...extra },
  });

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const enc = new TextEncoder();
const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Moderation links stop working after this many days (security check F18). */
export const LINK_DAYS = 7;

/** HMAC signature for a comment id and an expiry time (Unix seconds). The moderation link carries it,
 *  so nobody can guess a link, and an old or forwarded link stops working. */
export async function sign(secret, id, exp) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(`comment:${id}:${exp}`)));
}

export async function verify(secret, id, exp, sig) {
  if (!secret || !sig) return false;
  if (!Number.isInteger(exp) || exp < Date.now() / 1000) return false;
  const good = await sign(secret, id, exp);
  if (good.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < good.length; i++) diff |= good.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

// Cloudflare Turnstile test secret: always passes and reports hostname example.com. Local tests only.
const TS_TEST_SECRET = '1x0000000000000000000000000000000AA';

/** Server-side Turnstile check (F04, F05). Passes only when siteverify succeeds, the token was solved on
 *  the same hostname that received the POST, and the widget action matches. Fails closed. */
export async function turnstileOk(env, request, token, action) {
  const secret = env.TURNSTILE_SECRET || '';
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({
      secret,
      response: String(token || ''),
      remoteip: request.headers.get('CF-Connecting-IP') || '',
    }),
  }).then((x) => x.json()).catch(() => ({ success: false }));
  if (!r.success) return false;
  if (secret === TS_TEST_SECRET) return true;
  return r.hostname === new URL(request.url).hostname && (!action || r.action === action);
}
