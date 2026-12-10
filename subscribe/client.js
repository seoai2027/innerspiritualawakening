// Subscribe form: posts with fetch and shows a message. Without JS, the form posts and the page reloads.
document.querySelectorAll('form.subscribe-form').forEach((form) => {
  const msg = form.querySelector('.subscribe-msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const r = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
      const d = await r.json();
      msg.textContent = d.ok ? 'Thank you. You are subscribed.' : 'Please type a valid email address.';
      if (d.ok) form.reset();
    } catch { msg.textContent = 'Something went wrong. Please try again.'; }
    btn.disabled = false;
  });
});
const q = new URLSearchParams(location.search).get('subscribed');
if (q) document.querySelectorAll('.subscribe-msg').forEach((m) => {
  m.textContent = q === '1' ? 'Thank you. You are subscribed.' : 'Please type a valid email address.';
});
