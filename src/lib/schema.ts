// Schema layer (10 Dec 2026): builds each page's JSON-LD from the migrated graph (src/data/pages.json) plus
// src/data/schema.json, and makes the small content fixes that go with it (post byline, chapter headings,
// copyright section, Apple links without a country). The migration pipeline does not write this file or schema.json,
// so a pipeline rebuild keeps them. Plan: "INSA schema plan: final".
import S from '../data/schema.json';
import { fixPageBody, fixParts, applyRenames, altFor, description } from './fixes';

const SITE = S.site.url.replace(/\/$/, '');
const PERSON_ID = S.person['@id'];
const WEBSITE_ID = `${SITE}/#website`;
const ref = (id: string) => ({ '@id': id });
const abs = (u: string) => (u.startsWith('http') ? u : SITE + u);
const licence = new Set<string>(S.licence.images.map(applyRenames));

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
  if (jsonld) { const j = JSON.parse(route === '/' ? jsonld : applyRenames(jsonld)); nodes = j['@graph'] || [j]; }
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

// head tags: worldwide locale; the post author line in the Twitter card
// a heading typo also sits in the meta description and og tags taken from the page text (with - or –)
function fixText(route: string, s: any): any {
  const h = (S.h1Fixes as any)[route];
  if (!h || typeof s !== 'string') return s;
  return s.replaceAll(h[0], h[1]).replaceAll(h[0].replace(' - ', ' – '), h[1].replace(' - ', ' – '));
}
export function fixHead(route: string, head: any): any {
  const og = { ...(head.og || {}), locale: S.site.ogLocale };
  for (const k of ['title', 'description']) og[k] = fixText(route, og[k]);
  head = { ...head, title: fixText(route, head.title), description: fixText(route, head.description) };
  const d = description(route);
  if (d) { head.description = d; og.description = d; }
  if (route !== '/' && og.image) og.image = applyRenames(og.image);
  // pages with a meta description but no og:description (old site gave them a text excerpt): use the meta description
  if (route !== '/' && !og.description && head.description) og.description = head.description;
  let twitter = head.twitter;
  if (twitter && twitter.label1 === 'Written by') twitter = { ...twitter, data1: S.person.name };
  return { ...head, og, twitter };
}

// page HTML: Apple links without a country, chapter heading typos, post byline, copyright section
export function fixBody(route: string, template: string | null | undefined, body: string): string {
  for (const [from, to] of S.replace) body = body.replaceAll(from, to);
  const h = (S.h1Fixes as any)[route];
  if (h) body = fixText(route, body);
  if (template === S.byline.template) body = body.replace('</h1>', '</h1>' + S.byline.html);
  if (route === S.copyrightSection.route) {
    const i = body.lastIndexOf('</p>');
    if (i >= 0) body = body.slice(0, i + 4) + S.copyrightSection.html + body.slice(i + 4);
  }
  return fixPageBody(route, body);
}

// shared parts (header, footer) carry links too
export const fixLinks = (html: string, route = ''): string => {
  const h = S.replace.reduce((s: string, [from, to]: string[]) => s.replaceAll(from, to), html);
  return route === '/' ? h : fixParts(h);
};
