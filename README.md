# innerspiritualawakening.com (Astro)

Static Astro site, rebuilt from the WordPress site (Elementor Pro). It has no WordPress, theme or plugin code.
Host: Cloudflare Pages. Build command `npm run build`, output folder `dist`, Node version in `.nvmrc`.

## Commands (Windows PowerShell, in this folder)

```powershell
npm install          # first time only, or after package.json changes
npm run dev          # local preview with live reload: http://localhost:4321
npm run build        # full build to dist (also splits the CSS per page group)
npm run preview      # serve dist: http://localhost:4321
```

## Where things are

| What | File |
| --- | --- |
| Header (logo, menu, social icons) | `src/components/header.html` |
| Menu items | `src/data/site.json` (`menu`) |
| Footer | `src/components/footer.html` |
| Page templates (one file each: one change updates every page of that template) | `src/components/templates/teacher.html`, `meditation.html`, `podcast.html`, `blog.html` |
| Which pages use a template, and their title, image and SEO tags | `src/data/pages.json` (`template`, `slots`, `title`, `description` ...) |
| Page content (or the post content of a template page) | `src/content/pages/<url>.html` |
| Comments (all approved WordPress comments) | `src/data/comments.json` |
| Comment form | `src/components/comment-form.html` |
| Post cards (blog page and footer "Wisdom & Insights") | `src/data/cards.json`, written by `src/lib/parts.ts` |
| Site name, social links, analytics ID | `src/data/site.json` |
| CSS (one source file) | `src/styles/site.css` |
| Script (menu, mobile menu, YouTube, share buttons, progress bar, lightbox, comment reply) | `src/scripts/site.ts` |
| Images (WebP, hero images also AVIF) | `public/images/` |
| Redirects | `public/_redirects` and `bulk-redirects.csv` (Cloudflare Bulk Redirects) |
| Security and cache headers | `public/_headers` |

## Add a new page

There is one folder per template. Copy the `_example.md` file in the folder, rename the copy, and change the values.
The file name becomes the URL.

| Template | Folder | URL |
| --- | --- | --- |
| Blog post | `src/posts` | `/<file name>/` |
| Teacher page | `src/teachers` | `/<parent>/<file name>/` (or `/<file name>/` with no parent) |
| Meditation page | `src/meditations` | `/<parent>/<file name>/` |
| Podcast episode | `src/podcasts` | `/podcast/<file name>/` |

```powershell
Copy-Item src\posts\_example.md src\posts\my-new-post.md
notepad src\posts\my-new-post.md
npm run dev
```

- Put the image in `public\images\` as a WebP file and write its path in `image:` (for example `/images/posts/my-image.webp`).
- `description` must be 140 to 155 characters. The build stops with a clear error if a field is missing or wrong.
- `draft: true` keeps the page out of the build.
- A new podcast episode needs `episode:` (its number). The newest number shows first on `/podcast/`, 12 episodes a page; list pages are added by the build. The build stops if a number is missing or used twice. Old episodes keep their numbers in `src/data/pages.json` (`episode`, `cardTitle`).
- A new blog post appears on the blog page, in the footer post cards, in `/rss.xml` and in the sitemap automatically.

## Add a comment

Comments are in `src/data/comments.json`, under the WordPress post ID of the page (the `wpId` value in `pages.json`),
or under the page URL for a new page. Add an entry such as:

```json
{ "id": 9001, "parent": 0, "author": "Name", "url": "", "date": "2026-12-01 10:30:00", "dateGmt": "2026-12-01 10:30:00", "userId": 0, "html": "<p>The comment text.</p>" }
```

`parent` is the ID of the comment it replies to (0 for a new thread). The form sends comments by email once Web3Forms is connected.

## Push to GitHub

```powershell
powershell -ExecutionPolicy Bypass -File "F:\Astro sites\push-to-github.ps1" -Site innerspiritualawakening
```

## Class names (after the clean-up, 8 Dec 2026)

The markup has no WordPress, Elementor or plugin names and no data- attributes (except the few site.ts reads:
data-yt, data-share, data-src, data-lightbox, data-css-group and the comment-reply ones).
Builder class names are short: "elementor" became "el", and "elementor-xxx" became "xxx"
(for example elementor-heading-title -> heading-title, elementor-element-3262332 -> element-3262332,
elementor-4910 -> el-4910). The full old -> new list is in simplify-map.json.

## Schema layer (10 December 2026)

The JSON-LD of every page is built at build time by `src/lib/schema.ts` from the migrated graph in `src/data/pages.json` plus `src/data/schema.json` (Person, WebSite, ProfilePage, Books, Chapters, PodcastSeries and episodes, `about` for teacher and scripture pages, image licence). The same layer adds the "By Rajiv Agarwal" line under the H1 of blog posts, the copyright section on /terms-conditions/, two chapter heading fixes and Apple links without a country. The migration pipeline does not write these two files, so a pipeline rebuild keeps them. To change the schema, edit `src/data/schema.json` and run `npm run build`.
