// /api/moderate?id=12&exp=1797000000&sig=...  (the link in the alert email; expires after LINK_DAYS)
// GET shows the comment with Approve and Delete buttons. Only the POST from a button changes data,
// because mail scanners open links in emails automatically.
import { verify, esc, LINK_DAYS } from '../../comments/shared.js';

const page = (title, inner, status = 200) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<meta name="robots" content="noindex"><title>${esc(title)}</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:640px;margin:2rem auto;padding:0 1rem}`
    + `blockquote{white-space:pre-wrap;background:#f4f4f4;padding:1rem;margin:1rem 0}button{font-size:1rem;padding:.6rem 1.2rem;margin:0 .5rem .5rem 0;cursor:pointer}</style>`
    + `</head><body>${inner}</body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } }
  );

const notFound = () => page('Not found', `<p>This link is not valid, has expired (links work for ${LINK_DAYS} days), or the comment was deleted. Moderate older comments in the D1 console.</p>`, 404);

async function load(env, url) {
  const id = Number(url.searchParams.get('id'));
  const exp = Number(url.searchParams.get('exp'));
  if (!Number.isInteger(id) || !(await verify(env.MOD_SECRET, id, exp, url.searchParams.get('sig') || ''))) return null;
  return env.DB.prepare('SELECT * FROM comments WHERE id = ?').bind(id).first();
}

export async function onRequestGet({ request, env }) {
  const c = await load(env, new URL(request.url));
  if (!c) return notFound();
  const approve = c.status === 'approved' ? '' : '<button name="action" value="approve">Approve</button>';
  return page('Moderate comment',
    `<h1>Comment on <a href="${esc(c.page)}">${esc(c.page)}</a></h1>`
    + `<p><b>${esc(c.name)}</b> &middot; ${esc(c.created.slice(0, 16).replace('T', ' '))} UTC &middot; status: <b>${esc(c.status)}</b></p>`
    + `<blockquote>${esc(c.body)}</blockquote><form method="post">${approve}<button name="action" value="delete">Delete</button></form>`);
}

export async function onRequestPost({ request, env }) {
  const c = await load(env, new URL(request.url));
  if (!c) return notFound();
  const action = String((await request.formData()).get('action') || '');
  if (action === 'approve') {
    await env.DB.prepare("UPDATE comments SET status = 'approved' WHERE id = ?").bind(c.id).run();
    return page('Approved', `<p>Approved. <a href="${esc(c.page)}#comment-d${c.id}">View the comment</a> (it can take up to 30 seconds to show).</p>`);
  }
  if (action === 'delete') {
    await env.DB.prepare('DELETE FROM comments WHERE id = ? OR parent = ?').bind(c.id, `d${c.id}`).run();
    return page('Deleted', '<p>Deleted.</p>');
  }
  return page('Error', '<p>Unknown action.</p>', 400);
}
