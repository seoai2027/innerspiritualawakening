// Comment form and approved comments (copied to dist/comments.js by comments/inject.mjs).
// Old WordPress comments stay in the static HTML. This script adds approved D1 comments in the same markup.
(() => {
  const form = document.getElementById('commentform');
  if (!form) return;
  const respond = document.getElementById('respond');
  const area = respond.parentElement;
  const msg = form.querySelector('.comment-msg');
  const replyNote = form.querySelector('.comment-replying');
  const page = form.elements.page.value;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const fmt = (iso) => new Date(iso).toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric' });

  function render(c, depth) {
    const li = el('li', `comment depth-${depth}`);
    li.id = `comment-d${c.id}`;
    const art = el('article', 'comment-body');
    const who = el('div', 'comment-author');
    who.append(el('b', null, c.name), ' ', el('span', 'says', 'says:'));
    const link = el('a');
    link.href = `#comment-d${c.id}`;
    const time = el('time', null, fmt(c.created));
    time.dateTime = c.created;
    link.append(time);
    const when = el('div', 'comment-metadata');
    when.append(link);
    const meta = el('footer', 'comment-meta');
    meta.append(who, when);
    const content = el('div', 'comment-content');
    for (const para of c.body.split(/\n{2,}/)) {
      const p = el('p');
      para.split('\n').forEach((line, i) => { if (i) p.append(el('br')); p.append(line); });
      content.append(p);
    }
    art.append(meta, content);
    if (depth < 5) {
      const reply = el('div', 'reply');
      const a = el('a', 'comment-reply-link', 'Reply');
      a.href = '#respond';
      a.rel = 'nofollow';
      a.dataset.commentid = `d${c.id}`;
      a.dataset.replyto = `Reply to ${c.name}`;
      reply.append(a);
      art.append(reply);
    }
    li.append(art);
    return li;
  }

  function list() {
    let ol = area.querySelector('ol.comment-list');
    if (!ol) {
      area.insertBefore(el('h2', 'title-comments'), respond);
      ol = el('ol', 'comment-list');
      area.insertBefore(ol, respond);
    }
    return ol;
  }

  function add(c) {
    const host = c.parent && document.getElementById(`comment-${c.parent}`);
    if (host) {
      let kids = host.querySelector(':scope > ol.children');
      if (!kids) { kids = el('ol', 'children'); host.append(kids); host.classList.add('parent'); }
      const depth = Math.min(Number((host.className.match(/depth-(\d)/) || [0, 1])[1]) + 1, 5);
      kids.append(render(c, depth));
    } else {
      list().append(render(c, 1));
    }
  }

  function updateTitle() {
    const h = area.querySelector('h2.title-comments');
    const n = area.querySelectorAll('li.comment').length;
    if (h) h.textContent = n === 1 ? 'One Response' : `${n} Responses`;
  }

  fetch(`/api/comments?page=${encodeURIComponent(page)}`)
    .then((r) => (r.ok ? r.json() : { comments: [] }))
    .then((d) => { if (d.comments && d.comments.length) { d.comments.forEach(add); updateTitle(); } })
    .catch(() => {});

  // Turnstile loads only when a visitor starts to use the form, so it costs nothing on page load.
  // Same loader as subscribe.js: api.js loads once even when both forms are on the page.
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
  let tsLoading = false;
  function loadTurnstile() {
    if (tsLoading) return;
    tsLoading = true;
    whenTurnstile(() => window.turnstile.render('#cf-turnstile', { sitekey: form.dataset.sitekey, action: 'comment' }));
  }
  form.addEventListener('focusin', loadTurnstile);

  function clearReply() {
    form.elements.parent.value = '';
    replyNote.hidden = true;
  }
  area.addEventListener('click', (e) => {
    const a = e.target.closest('.comment-reply-link');
    if (a) {
      e.preventDefault();
      form.elements.parent.value = a.dataset.commentid || '';
      replyNote.querySelector('span').textContent = a.dataset.replyto || 'Reply';
      replyNote.hidden = false;
      respond.scrollIntoView({ behavior: 'smooth', block: 'start' });
      form.elements.comment.focus({ preventScroll: true });
      return;
    }
    if (e.target.closest('.comment-cancel-reply')) { e.preventDefault(); clearReply(); }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    loadTurnstile();
    const token = form.querySelector('[name="cf-turnstile-response"]');
    if (!token || !token.value) {
      msg.textContent = 'One moment: the spam check is still running. Please press Post Comment again.';
      return;
    }
    const btn = form.querySelector('[type="submit"]');
    btn.disabled = true;
    msg.textContent = 'Sending...';
    try {
      const r = await fetch('/api/comments', { method: 'POST', body: new FormData(form) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok) {
        form.reset();
        clearReply();
        msg.textContent = 'Thank you. Your comment is awaiting approval.';
      } else {
        msg.textContent = d.error || 'Sorry, something went wrong. Please try again.';
      }
    } catch {
      msg.textContent = 'Network error. Please try again.';
    }
    btn.disabled = false;
    if (window.turnstile) window.turnstile.reset('#cf-turnstile');
  });
})();
