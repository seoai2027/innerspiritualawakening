// Schema layer (10 Dec 2026): builds each page's JSON-LD from the migrated graph (src/data/pages.json) plus
// src/data/schema.json, and makes the small content fixes that go with it (post byline, chapter headings,
// copyright section, Apple links without a country). The migration pipeline does not write this file or schema.json,
// so a pipeline rebuild keeps them. Plan: "INSA schema plan: final".
import S from '../data/schema.json';
import { altFor } from './fixes';

const SITE = S.site.url.replace(/\/$/, '');
const PERSON_ID = S.person['@id'];
const WEBSITE_ID = `${SITE}/#website`;
const ref = (id: string) => ({ '@id': id });
const abs = (u: string) => (u.startsWith('http') ? u : SITE + u);
const licence = new Set<string>(S.licence.images);
// pages written by Rajiv: Article node (articles.routes) and byline (those routes, chapters, podcast episodes)
const ARTICLES = new Set<string>((S as any).articles.routes);
const hasByline = (route: string) => ARTICLES.has(route) || route in (S.chapters as any) || route in (S.episodes as any);
// FAQPage (20 Dec 2026): questions and answers read from the page HTML, so the schema always matches the text
const FAQ = new Set<string>(((S as any).faq?.routes) || []);
const plain = (h: string) => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
function faqItems(body: string): any[] {
  const i = body.search(/<h2\b[^>]*>\s*Frequently Asked Questions\s*<\/h2>/i);
  if (i < 0) return [];
  const out: any[] = [];
  for (const part of body.slice(i).split(/<h3\b[^>]*>/).slice(1)) {
    const [q, rest] = part.split(/<\/h3>/);
    const stop = rest.search(/<h2\b|<\/div>/);
    const answer = [...(stop < 0 ? rest : rest.slice(0, stop)).matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => plain(m[1])).filter(Boolean).join(' ');
    const name = plain(q).replace(/^\d+\.\s*/, '');
    if (name && answer) out.push({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text: answer } });
  }
  return out;
}
const h1Text = (body: string): string | undefined => {
  const m = body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/);
  return m ? m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim() : undefined;
};

// every old Yoast person or organisation id becomes the one Person
const OLD_ID = /#\/schema\/person\/[0-9a-f]+$|#organization$/;
function walk(o: any): any {
  if (Array.isArray(o)) return o.map(walk);
  if (o && typeof o === 'object') {
    const out: any = {};
    for (const [k, v] of Object.entries(o)) {
      if (k === '@id' && typeof v === 'string' && OLD_ID.test(v)) out[k] = PERSON_ID;
      else if (k === 'inLanguage') out[k] = S.site.inLanguage;
      else out[k] = walk(v);
    }
    return out;
  }
  return o;
}
const types = (n: any): string[] => [].concat(n['@type'] || []);
const isType = (n: any, t: string) => types(n).includes(t);

function websiteNode() {
  return { '@type': 'WebSite', '@id': WEBSITE_ID, url: S.site.url, name: S.site.name, alternateName: S.site.alternateName,
    description: S.site.description, publisher: ref(PERSON_ID), inLanguage: S.site.inLanguage };
}
function licenceFields() {
  const l = S.licence;
  return { creator: ref(PERSON_ID), creditText: l.creditText, copyrightNotice: l.copyrightNotice, license: l.license, acquireLicensePage: l.acquireLicensePage };
}

export function buildGraph(route: string, jsonld: string | null | undefined, head: any, body: string): string {
  const pageId = SITE + route;
  let nodes: any[] = [];
  if (jsonld) { const j = JSON.parse(jsonld); nodes = j['@graph'] || [j]; }
  nodes = walk(nodes);
  // the site-wide nodes are written once below; the WordPress search action and breadcrumbs are gone
  nodes = nodes.filter((n) => !isType(n, 'WebSite') && !isType(n, 'Person') && !isType(n, 'Organization') && !isType(n, 'BreadcrumbList'));

  const isPage = (n: any) => isType(n, 'WebPage') || isType(n, 'CollectionPage') || isType(n, 'ProfilePage');
  let page = nodes.find((n) => n['@id'] === pageId && isPage(n));
  // paginated pages (/page/N/) carry page 1's node from WordPress: it becomes this page's own node
  if (!page) {
    const first = nodes.find(isPage);
    if (first) {
      const old = first['@id'];
      page = first; page['@id'] = pageId; page.url = pageId;
      for (const n of nodes) for (const k of ['isPartOf', 'mainEntityOfPage']) if (n[k] && n[k]['@id'] === old) n[k] = ref(pageId);
    }
  }
  if (!page) {
    page = { '@type': 'WebPage', '@id': pageId, url: pageId, name: head.title, isPartOf: ref(WEBSITE_ID), inLanguage: S.site.inLanguage };
    if (head.description) page.description = head.description;
    nodes.unshift(page);
  }
  page.isPartOf = ref(WEBSITE_ID);

  // posts: author and publisher are the Person
  for (const n of nodes) if (isType(n, 'Article') || isType(n, 'BlogPosting')) { n.author = ref(PERSON_ID); n.publisher = ref(PERSON_ID); }

  // Rajiv's teacher, scripture and topic pages: Article (author and publisher the Person)
  if (ARTICLES.has(route) && !nodes.some((n) => isType(n, 'Article') || isType(n, 'BlogPosting'))) {
    const art: any = { '@type': 'Article', '@id': `${pageId}#article`, headline: h1Text(body) || page.name, mainEntityOfPage: ref(pageId),
      author: ref(PERSON_ID), publisher: ref(PERSON_ID), inLanguage: S.site.inLanguage };
    if (page.datePublished) art.datePublished = page.datePublished;
    if (page.dateModified) art.dateModified = page.dateModified;
    if (page.primaryImageOfPage) art.image = page.primaryImageOfPage;
    nodes.push(art);
  }

  // FAQ pages: the WebPage is also a FAQPage, its questions are the mainEntity
  if (FAQ.has(route)) {
    const qs = faqItems(body);
    if (qs.length) { page['@type'] = [].concat(page['@type'] || 'WebPage').filter((t: string) => t !== 'FAQPage').concat('FAQPage'); page.mainEntity = qs; }
  }

  // profile page
  if (route === S.profilePage) { page['@type'] = ['WebPage', 'ProfilePage']; page.mainEntity = ref(PERSON_ID); }

  // books and chapters
  const book = (S.books as any)[route];
  if (book) { nodes.push(book); page.mainEntity = ref(book['@id']); }
  const ch = (S.chapters as any)[route];
  if (ch) {
    const b = (S.books as any)[ch.book];
    const id = `${pageId}#chapter`;
    nodes.push({ '@type': 'Chapter', '@id': id, name: ch.name, position: ch.position, url: pageId, author: ref(PERSON_ID),
      isPartOf: { '@type': 'Book', '@id': b['@id'], name: b.name, url: b.url } });
    page.mainEntity = ref(id);
  }

  // podcast
  const ps: any = S.podcastSeries;
  const seriesNode = (full: boolean) => {
    const n: any = { '@type': 'PodcastSeries', '@id': ps['@id'], name: ps.name, url: ps.url };
    if (full) { n.author = ps.author; n.inLanguage = ps.inLanguage; n.sameAs = ps.sameAs; if (ps.webFeed) n.webFeed = ps.webFeed; }
    return n;
  };
  if (route === ps.route) { nodes.push(seriesNode(true)); page.mainEntity = ref(ps['@id']); }
  const ep = (S.episodes as any)[route];
  if (ep) {
    const id = `${pageId}#episode`;
    const n: any = { '@type': 'PodcastEpisode', '@id': id, name: ep.name, url: pageId, partOfSeries: ref(ps['@id']), author: ref(PERSON_ID) };
    if (ep.datePublished) n.datePublished = ep.datePublished;
    if (ep.description) n.description = ep.description;
    if (ep.episodeNumber) n.episodeNumber = ep.episodeNumber;
    if (ep.image) n.image = ep.image;
    n.inLanguage = 'en';
    if (ep.spotify) n.associatedMedia = { '@type': 'MediaObject', url: ep.spotify };
    nodes.push(n, seriesNode(false));
    page.mainEntity = ref(id);
  }

  // teachers and texts the page is about
  const a = (S.about as any)[route];
  if (a) { page.about = a.about; if (a.mentions) page.mentions = a.mentions; }

  // image licence: Rajiv's photos and quote images that this page shows
  const seen = new Set<string>();
  for (const n of nodes) {
    if (!isType(n, 'ImageObject')) continue;
    const u = (n.contentUrl || n.url || '').replace(SITE, '');
    if (licence.has(u)) { Object.assign(n, licenceFields()); seen.add(u); }
    const alt = route === '/' ? undefined : altFor(u);
    if (alt) n.caption = alt;
  }
  for (const m of body.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"[^>]*>/g)) {
    const src = m[1];
    if (!licence.has(src) || seen.has(src)) continue;
    seen.add(src);
    const alt = (m[0].match(/\salt="([^"]*)"/) || [])[1];
    const n: any = { '@type': 'ImageObject', contentUrl: abs(src), url: abs(src), ...licenceFields() };
    if (alt) n.caption = alt.replace(/&amp;/g, '&').replace(/&quot;/g, '"');
    nodes.push(n);
  }

  // full Person only on the profile page, where the text shows the facts; other pages carry the short node
  nodes.push(websiteNode(), route === S.profilePage ? S.person : (S as any).personShort);
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes });
}

// head tags: worldwide locale (all other head fixes are written into src/data/pages.json, 16 Dec 2026)
export function fixHead(route: string, head: any): any {
  return { ...head, og: { ...(head.og || {}), locale: S.site.ogLocale } };
}

// page HTML: post byline. The content fixes (Apple links, heading typos, copyright section, image names,
// alt text, srcset, headings, captions) are written into the page files, 16 Dec 2026.
export function fixBody(route: string, template: string | null | undefined, body: string): string {
  if (template === S.byline.template || hasByline(route)) body = body.replace('</h1>', '</h1>' + S.byline.html);
  return body;
}

// shared parts (header, footer): fixes written into src/components/header.html and footer.html, 16 Dec 2026
export const fixLinks = (html: string, _route = ''): string => html;
