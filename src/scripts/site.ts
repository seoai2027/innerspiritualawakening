// site.ts: the only script on the site. It replaces the Elementor, Elementor Pro, Royal Addons, SmartMenus and comment-reply scripts.
// Parts: background lazy-load, header menu (desktop sub-menus, menu button, sub-menus in the menu panel),
// YouTube click-to-load, share buttons, reading progress bar, image lightbox, comment reply.

// ---------- background lazy-load (Elementor e-lazyloaded) ----------
const lazy = document.querySelectorAll<HTMLElement>('.e-con.e-parent:not(.e-lazyloaded)');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('e-lazyloaded'); io.unobserve(e.target); }
    });
  }, { rootMargin: '200px 0px 200px 0px' });
  lazy.forEach((el) => io.observe(el));
} else {
  lazy.forEach((el) => el.classList.add('e-lazyloaded'));
}

// ---------- header menu ----------
// Desktop (1025px and wider): a sub-menu opens on hover or keyboard focus and closes 0.5 s after the pointer leaves.
// A deeper level opens at the side, to the left when there is no space on the right.
// Menu button (1024px and narrower) and touch: the first tap on a parent opens its sub-menu, the second tap follows the link.
const hd = document.querySelector<HTMLElement>('.hd');
if (hd) {
  const toggle = hd.querySelector<HTMLButtonElement>('.hd-toggle');
  const narrow = window.matchMedia('(width <= 1024px)');
  const parents = Array.from(hd.querySelectorAll<HTMLLIElement>('.hd-menu li.has-sub'));
  const timers = new Map<HTMLLIElement, number>();
  const setSub = (li: HTMLLIElement, open: boolean): void => {
    li.classList.toggle('open', open);
    li.firstElementChild?.setAttribute('aria-expanded', String(open));
    if (!open) { li.querySelectorAll<HTMLLIElement>('li.open').forEach((c) => setSub(c, false)); return; }
    const ul = li.lastElementChild as HTMLElement;
    ul.classList.remove('left');
    if (!narrow.matches && li.parentElement?.closest('li') && ul.getBoundingClientRect().right > document.documentElement.clientWidth) ul.classList.add('left');
  };
  // close every open sub-menu that is not on the path of li: not li, not a parent of li, not inside li
  const closeOthers = (li: HTMLLIElement): void => parents.forEach((o) => {
    if (o !== li && !o.contains(li) && !li.contains(o) && o.classList.contains('open')) setSub(o, false);
  });
  const closeAll = (): void => parents.forEach((li) => li.classList.contains('open') && setSub(li, false));
  parents.forEach((li) => {
    const a = li.firstElementChild as HTMLAnchorElement;
    let touch = false; let wasOpen: boolean | null = null;
    li.addEventListener('mouseenter', () => { if (narrow.matches) return; window.clearTimeout(timers.get(li)); closeOthers(li); setSub(li, true); });
    li.addEventListener('mouseleave', () => { if (!narrow.matches) timers.set(li, window.setTimeout(() => setSub(li, false), 500)); });
    li.addEventListener('focusin', () => { if (!narrow.matches) { closeOthers(li); setSub(li, true); } });
    li.addEventListener('focusout', (e) => { if (!narrow.matches && !li.contains(e.relatedTarget as Node)) setSub(li, false); });
    a.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; wasOpen = li.classList.contains('open'); });
    a.addEventListener('click', (e) => {
      const open = wasOpen ?? li.classList.contains('open'); wasOpen = null;
      if (a.getAttribute('href') === '#' || ((narrow.matches || touch) && !open)) {
        e.preventDefault(); closeOthers(li); setSub(li, narrow.matches ? !open : true);
      }
    });
  });
  const setMenu = (open: boolean): void => {
    hd.classList.toggle('menu-open', open);
    toggle?.setAttribute('aria-expanded', String(open));
    if (!open) closeAll();
  };
  toggle?.addEventListener('click', () => setMenu(!hd.classList.contains('menu-open')));
  document.addEventListener('click', (e) => { if (!hd.contains(e.target as Node)) closeAll(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (hd.classList.contains('menu-open')) { setMenu(false); toggle?.focus(); } else closeAll();
  });
  narrow.addEventListener('change', () => setMenu(false));
}

// ---------- YouTube click-to-load (the iframe loads only after a click) ----------
document.querySelectorAll<HTMLButtonElement>('.yt-facade').forEach((b) => {
  b.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${b.dataset.yt}?autoplay=1&rel=0`;
    f.title = 'YouTube video'; f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    f.allowFullscreen = true; f.className = 'elementor-video-iframe';
    b.replaceWith(f);
  });
});

// ---------- share buttons (Elementor Pro Share Buttons) ----------
const SHARE: Record<string, string> = {
  facebook: 'https://www.facebook.com/sharer.php?u={url}',
  twitter: 'https://twitter.com/intent/tweet?text={title}&url={url}',
  x: 'https://twitter.com/intent/tweet?text={title}&url={url}',
  linkedin: 'https://www.linkedin.com/shareArticle?mini=true&url={url}&title={title}',
  pinterest: 'https://www.pinterest.com/pin/create/button/?url={url}&description={title}',
  reddit: 'https://reddit.com/submit?url={url}&title={title}',
  whatsapp: 'https://api.whatsapp.com/send?text=*{title}*%0A{url}',
  telegram: 'https://telegram.me/share/url?url={url}&text={title}',
  email: 'mailto:?subject={title}&body={url}',
};
document.querySelectorAll<HTMLElement>('[data-share]').forEach((b) => {
  const go = (): void => {
    const t = SHARE[b.dataset.share || '']; if (!t) return;
    const u = t.replace('{url}', encodeURIComponent(location.href)).replace('{title}', encodeURIComponent(document.title));
    if (u.startsWith('mailto:')) location.href = u; else window.open(u, '', 'width=600,height=600');
  };
  b.addEventListener('click', go);
  b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
});

// ---------- reading progress bar (Elementor Pro Progress Tracker, horizontal, whole page) ----------
const bars = document.querySelectorAll<HTMLElement>('.scrolling-tracker-horizontal .current-progress');
if (bars.length) {
  const upd = (): void => {
    const h = document.documentElement.scrollHeight - window.innerHeight;
    const p = h > 0 ? Math.min(100, Math.max(0, (window.scrollY / h) * 100)) : 0;
    bars.forEach((b) => { b.style.width = `${p}%`; });
  };
  window.addEventListener('scroll', upd, { passive: true }); upd();
}

// ---------- image lightbox (Elementor lightbox and Royal Addons media grid) ----------
const IMG_RE = /\.(webp|avif|jpe?g|png|gif)(\?.*)?$/i;
let box: HTMLDivElement | null = null;
function lightbox(list: string[], start: number): void {
  let i = start;
  if (!box) {
    box = document.createElement('div'); box.className = 'site-lightbox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    box.innerHTML = '<button type="button" class="site-lightbox-close" aria-label="Close">&times;</button><button type="button" class="site-lightbox-prev" aria-label="Previous">&#8249;</button><img alt=""><button type="button" class="site-lightbox-next" aria-label="Next">&#8250;</button>';
    document.body.appendChild(box);
  }
  const b = box; const img = b.querySelector('img') as HTMLImageElement;
  const show = (): void => { img.src = list[i]; b.classList.toggle('single', list.length < 2); };
  const close = (): void => { b.classList.remove('open'); document.removeEventListener('keydown', key); };
  const key = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') { i = (i + 1) % list.length; show(); }
    if (e.key === 'ArrowLeft') { i = (i - 1 + list.length) % list.length; show(); }
  };
  (b.querySelector('.site-lightbox-close') as HTMLElement).onclick = close;
  (b.querySelector('.site-lightbox-next') as HTMLElement).onclick = () => { i = (i + 1) % list.length; show(); };
  (b.querySelector('.site-lightbox-prev') as HTMLElement).onclick = () => { i = (i - 1 + list.length) % list.length; show(); };
  b.onclick = (e) => { if (e.target === b) close(); };
  document.addEventListener('keydown', key);
  show(); b.classList.add('open'); (b.querySelector('.site-lightbox-close') as HTMLElement).focus();
}
const galleryOf = (el: Element): Element => el.closest('.widget, .wpr-grid') || document.body;
document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
  if (!IMG_RE.test(a.getAttribute('href') || '') || a.dataset.lightbox === 'no') return;
  a.addEventListener('click', (e) => {
    e.preventDefault();
    const links = Array.from(galleryOf(a).querySelectorAll<HTMLAnchorElement>('a[href]')).filter((x) => IMG_RE.test(x.getAttribute('href') || '') && x.dataset.lightbox !== 'no');
    lightbox(links.map((x) => x.href), Math.max(0, links.indexOf(a)));
  });
});
document.querySelectorAll<HTMLElement>('.wpr-grid-item-lightbox [data-src]').forEach((s) => {
  const item = s.closest('.wpr-grid-item') as HTMLElement;
  (item || s).style.cursor = 'pointer';
  (item || s).addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a[href]')) return;
    const all = Array.from(galleryOf(s).querySelectorAll<HTMLElement>('.wpr-grid-item-lightbox [data-src]'));
    lightbox(all.map((x) => x.dataset.src || ''), all.indexOf(s));
  });
});

// ---------- comment reply (WordPress comment-reply: the form moves below the comment) ----------
const respond = document.getElementById('respond');
if (respond) {
  const home = document.createElement('div'); home.style.display = 'none'; respond.parentNode?.insertBefore(home, respond);
  const cancel = document.getElementById('cancel-comment-reply-link');
  const parentField = respond.querySelector<HTMLInputElement>('#comment_parent');
  document.querySelectorAll<HTMLAnchorElement>('.comment-reply-link').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const below = document.getElementById(a.dataset.belowelement || '');
      if (!below) return;
      below.after(respond);
      if (parentField) parentField.value = a.dataset.commentid || '0';
      if (cancel) cancel.style.display = '';
      respond.querySelector<HTMLTextAreaElement>('textarea')?.focus();
    });
  });
  cancel?.addEventListener('click', (e) => {
    e.preventDefault();
    home.after(respond); if (parentField) parentField.value = '0'; cancel.style.display = 'none';
  });
}
