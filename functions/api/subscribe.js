// Subscribe (11 Dec 2026): saves the email to D1 table `subscribers`. No other action.
// Security fixes 11 Dec 2026: same-origin redirect only (F01), Turnstile with hostname and action check (F02, F05).
import { turnstileOk } from '../../comments/shared.js';

export async function onRequestPost({ request, env }) {
  let f;
  try { f = await request.formData(); } catch { return done(request, '/', false); }
  const p = String(f.get('page') || '/');
  // Same-site path only. Parse first, then compare origins: a regex alone let '/<TAB>/evil.example' through.
  const self = new URL(request.url);
  let back = '/';
  try { const u = new URL(p, self); if (u.origin === self.origin) back = u.pathname; } catch { /* keep '/' */ }
  if (f.get('website')) return done(request, back);            // honeypot: bots fill it
  const email = String(f.get('email') || '').trim().toLowerCase();
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return done(request, back, false);
  if (!(await turnstileOk(env, request, f.get('cf-turnstile-response'), 'subscribe'))) return done(request, back, false, 'spam');

  await env.DB.prepare(
    `INSERT INTO subscribers (email, page, created) VALUES (?, ?, ?)
     ON CONFLICT(email) DO NOTHING`
  ).bind(email, back.slice(0, 300), new Date().toISOString()).run();

  return done(request, back);
}

function done(request, back, ok = true, why = '') {
  if ((request.headers.get('Accept') || '').includes('application/json'))
    return new Response(JSON.stringify({ ok, error: why }), { status: ok ? 200 : why === 'spam' ? 403 : 400, headers: { 'Content-Type': 'application/json' } });
  const url = new URL(back, request.url);
  url.searchParams.set('subscribed', ok ? '1' : why === 'spam' ? '2' : '0');
  return Response.redirect(url.toString(), 303);
}
