// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pages from './src/data/pages.json' with { type: 'json' };

const SITE = 'https://innerspiritualawakening.com';
// lastmod per URL from the WordPress export; noindex pages and the 404 page stay out of the sitemap
const lastmod = new Map(pages.filter((p) => p.lastmod).map((p) => [SITE + p.route, p.lastmod]));
const hidden = new Set(pages.filter((p) => p.noindex).map((p) => SITE + p.route));
// lastmod for new template pages: from their front matter (updated, else pubDate)
const extra = new Map();
for (const [dir, base] of [['src/posts', ''], ['src/teachers', ''], ['src/meditations', ''], ['src/podcasts', 'podcast']]) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.md') || f.startsWith('_')) continue;
    const fm = (fs.readFileSync(`${dir}/${f}`, 'utf8').split('---')[1] || '');
    const get = (k) => (fm.match(new RegExp(`^${k}:\\s*["']?([^"'\\n]+)`, 'm')) || [])[1];
    const pre = get('parent') || base;
    const d = get('updated') || get('pubDate');
    if (d) extra.set(`${SITE}/${pre ? pre + '/' : ''}${f.replace(/\.md$/, '')}/`, new Date(d).toISOString());
  }
}

export default defineConfig({
  site: SITE,
  trailingSlash: 'always',
  build: { format: 'directory' },
  compressHTML: false,
  output: 'static',
  integrations: [
    // podcast archive: old list page numbers (WordPress had up to /podcast/page/7/) that the build no longer makes
    // get a 301 to the last list page, added to dist/_redirects (14 Dec 2026)
    {
      name: 'podcast-old-pages',
      hooks: {
        'astro:build:done': ({ dir }) => {
          const d = fileURLToPath(new URL('.', dir)).replace(/[\\/]?$/, path.sep); // decodes %20 in 'Astro sites'
          const has = (n) => fs.existsSync(`${d}podcast/page/${n}/index.html`);
          let last = 1; while (has(last + 1)) last++;
          const to = last === 1 ? '/podcast/' : `/podcast/page/${last}/`;
          const rules = [];
          for (let n = last + 1; n <= 7; n++) rules.push(`/podcast/page/${n}/ ${to} 301`, `/podcast/page/${n} ${to} 301`);
          if (rules.length) fs.appendFileSync(`${d}_redirects`, `\n${rules.join('\n')}\n`);
        },
      },
    },
    sitemap({
      filter: (page) => !hidden.has(page) && !page.includes('/404'),
      serialize(item) {
        const lm = lastmod.get(item.url) || extra.get(item.url);
        if (lm) item.lastmod = lm;
        return item;
      },
    }),
  ],
});
