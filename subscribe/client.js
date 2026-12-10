// Subscribe form: posts with fetch and shows a message. Without JS, the form posts and the page reloads.
// 11 Dec 2026: Turnstile spam check (F02). It loads only when a visitor uses the form (no page-speed cost).
function whenTurnstile(cb) {
  if (window.turnstile) { cb(); return; }
  (window.insaTsQueue = window.insaTsQueue || []).push(cb);
  if (window.insaTsLoading) return;
  window.insaTsLoading = true;
  window.insaTsReady = () => (window.insaTsQueue || []).splice(0).forEach((f) => f());
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=insaTsReady';
  s.async = true;
  document.head.append(s);
}

const MSG = {
  ok: 'Thank you. You are subscribed.',
  bad: 'Please type a valid email address.',
  spam: 'The spam check failed. Please reload the page and try again.',
  wait: 'One moment: the spam check is still running. Please press Subscribe again.',
};

document.querySelectorAll('form.subscribe-form').forEach((form) => {
  const msg = form.querySelector('.subscribe-msg');
  const box = form.querySelector('.subscribe-ts');
  let widget = null;
  let started = false;
  const start = () => {
    if (started || !box) return;
    started = true;
    whenTurnstile(() => { widget = window.turnstile.render(box, { sitekey: form.dataset.sitekey, action: 'subscribe' }); });
  };
  form.addEventListener('focusin', start);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    start();
    const token = form.querySelector('[name="cf-turnstile-response"]');
    if (!token || !token.value) { msg.textContent = MSG.wait; return; }
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const r = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
      const d = await r.json();
      msg.textContent = d.ok ? MSG.ok : d.error === 'spam' ? MSG.spam : MSG.bad;
      if (d.ok) form.reset();
    } catch { msg.textContent = 'Something went wrong. Please try again.'; }
    btn.disabled = false;
    if (window.turnstile && widget !== null) window.turnstile.reset(widget);
  });
});
const q = new URLSearchParams(location.search).get('subscribed');
if (q) document.querySelectorAll('.subscribe-msg').forEach((m) => {
  m.textContent = q === '1' ? MSG.ok : q === '2' ? MSG.spam : MSG.bad;
});
