// RSS feed: blog posts (migrated and new), newest first
import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import site from '../data/site.json';
import pages from '../data/pages.json';
import cards from '../data/cards.json';
import { entryRoute } from '../lib/templates';
import fixes from '../data/fixes.json';

export async function GET(context) {
  const byRoute = new Map(pages.map((p) => [p.route, p]));
  const old = cards.posts.map((p) => { const r = byRoute.get(p.route) || {}; return { title: r.h1 || r.title, description: fixes.descriptions[p.route] || r.description || '', pubDate: new Date(p.date), link: p.route }; });
  const fresh = (await getCollection('posts', ({ data }) => !data.draft)).map((e) => ({ title: e.data.title, description: e.data.description, pubDate: e.data.pubDate, link: entryRoute('posts', e.id) }));
  return rss({
    title: site.name,
    description: site.description || site.name,
    site: context.site,
    customData: `<language>${site.lang.toLowerCase()}</language>`,
    items: [...old, ...fresh].sort((a, b) => b.pubDate - a.pubDate),
  });
}
