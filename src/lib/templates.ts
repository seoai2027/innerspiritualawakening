// New pages from Markdown (src/posts, src/teachers, src/meditations, src/podcasts): URLs, template names and schema.
import site from '../data/site.json';

export const COLLECTIONS = {
  posts: { template: 'blog', type: 'post', base: '' },
  teachers: { template: 'teacher', type: 'page', base: '' },
  meditations: { template: 'meditation', type: 'page', base: '' },
  podcasts: { template: 'podcast', type: 'podcast', base: 'podcast' },
} as const;
export type Coll = keyof typeof COLLECTIONS;

/** URL: /<base or parent>/<file name>/ (WordPress permalinks /%postname%/, child pages under their parent, podcasts under /podcast/). */
export const entryRoute = (coll: Coll, id: string, parent?: string): string => {
  const pre = parent || COLLECTIONS[coll].base;
  return `/${pre ? pre + '/' : ''}${id.replace(/\.md$/, '')}/`;
};

const abs = (u: string): string => new URL(u, site.url).href;
export function entryGraph(coll: Coll, d: any, route: string): object {
  const url = abs(route);
  const person = { '@id': site.organizationId };
  const graph: any[] = [
    { '@type': 'WebPage', '@id': url, url, name: d.metaTitle || d.title, isPartOf: { '@id': `${site.url}#website` }, description: d.description,
      datePublished: d.pubDate.toISOString(), dateModified: (d.updated || d.pubDate).toISOString(), inLanguage: site.lang,
      ...(d.image ? { primaryImageOfPage: { '@id': `${url}#primaryimage` } } : {}) },
    { '@type': 'WebSite', '@id': `${site.url}#website`, url: site.url, name: site.name, publisher: person, inLanguage: site.lang },
    { '@type': site.businessType, '@id': site.organizationId, name: site.name, url: site.url },
  ];
  if (coll === 'posts' || coll === 'podcasts') {
    graph.push({ '@type': coll === 'posts' ? 'BlogPosting' : 'Article', '@id': `${url}#article`, headline: d.title, description: d.description,
      mainEntityOfPage: { '@id': url }, datePublished: d.pubDate.toISOString(), dateModified: (d.updated || d.pubDate).toISOString(),
      author: person, publisher: person, inLanguage: site.lang, ...(d.image ? { image: { '@id': `${url}#primaryimage` } } : {}) });
  }
  if (d.image) graph.push({ '@type': 'ImageObject', '@id': `${url}#primaryimage`, url: abs(d.image), contentUrl: abs(d.image), caption: d.imageAlt, inLanguage: site.lang });
  return { '@context': 'https://schema.org', '@graph': graph };
}
