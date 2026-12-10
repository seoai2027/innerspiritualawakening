// Subscribe (11 Dec 2026): saves the email to D1 table `subscribers`. No other action.
export async function onRequestPost({ request, env }) {
  let f;
  try { f = await request.formData(); } catch { return done(request, '/', false); }
  const p = String(f.get('page') || '/');
  const back = /^\/(?![\/\\])/.test(p) ? p : '/';            // same-site path only
  if (f.get('website')) return done(request, back);            // honeypot: bots fill it
  const email = String(f.get('email') || '').trim().toLowerCase();
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return done(request, back, false);

  await env.DB.prepare(
    `INSERT INTO subscribers (email, page, created) VALUES (?, ?, ?)
     ON CONFLICT(email) DO NOTHING`
  ).bind(email, back.slice(0, 300), new Date().toISOString()).run();

  return done(request, back);
}

function done(request, back, ok = true) {
  if ((request.headers.get('Accept') || '').includes('application/json'))
    return new Response(JSON.stringify({ ok }), { status: ok ? 200 : 400, headers: { 'Content-Type': 'application/json' } });
  const url = new URL(back, request.url);
  url.searchParams.set('subscribed', ok ? '1' : '0');
  return Response.redirect(url.toString(), 303);
}
