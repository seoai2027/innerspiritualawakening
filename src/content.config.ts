// Content collections for new pages, one per template. A file whose name starts with "_" is not built (see the _example.md files).
//   src/posts       -> blog post template      URL /<file name>/
//   src/teachers    -> teacher page template   URL /<parent>/<file name>/ (or /<file name>/)
//   src/meditations -> meditation template     URL /<parent>/<file name>/
//   src/podcasts    -> podcast episode template URL /podcast/<file name>/
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const description = z.string().min(140, 'description: 140 to 155 characters').max(155, 'description: 140 to 155 characters');
const parent = z.string().regex(/^[a-z0-9-]+(\/[a-z0-9-]+)*$/, 'parent: a URL path without slashes at the ends, for example zen-buddhism').optional();
const image = z.string().regex(/^\/images\/.+\.webp$/, 'image: a WebP file in public/images, for example /images/posts/my-image.webp');
const base = {
  title: z.string().min(5),
  metaTitle: z.string().optional(),
  description,
  pubDate: z.coerce.date(),
  updated: z.coerce.date().optional(),
  author: z.string().min(2).default('Rajiv Agarwal'),
  comments: z.boolean().default(true),
  draft: z.boolean().default(false),
};
const loader = (dir: string) => glob({ pattern: ['**/*.md', '!**/_*.md'], base: `./src/${dir}` });

export const collections = {
  posts: defineCollection({ loader: loader('posts'), schema: z.object({ ...base, image, imageAlt: z.string().min(5), excerpt: z.string().optional() }) }),
  teachers: defineCollection({ loader: loader('teachers'), schema: z.object({ ...base, parent, image: image.optional(), imageAlt: z.string().optional() }) }),
  meditations: defineCollection({ loader: loader('meditations'), schema: z.object({ ...base, parent, image: image.optional(), imageAlt: z.string().optional() }) }),
  podcasts: defineCollection({ loader: loader('podcasts'), schema: z.object({ ...base, episode: z.number({ error: 'episode: the podcast number, for example 38' }).int().positive(), image: image.optional(), imageAlt: z.string().optional() }) }),
};
