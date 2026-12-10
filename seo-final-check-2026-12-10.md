# SEO final check: innerspiritualawakening.com (Astro)

| Item | Value |
| --- | --- |
| Date | 10 December 2026 |
| Compared | dist (248 pages) with the old static export (publication-c8ba18.zip) and the WXR file |
| Method | HTML files only. No live site check. |
| Build | `npm run build` on a copy: exit 0, 249 pages. 60 changed files copied to F:\...\dist |

## Result

| Check | Result |
| --- | --- |
| Title tags | 247 of 248 are the same as the old site. The old export of /nisargadatta-maharaj/ is a "One moment, please..." bot page, so it has no old title to compare. The new title is correct. |
| Meta descriptions | 152 are the same as the old site. 2 are restored with typo fixes. 94 pages had no meta description on the old site; the new site uses auto text for them (see "To do"). |
| H1 | 1 H1 on every page, same text as the old H1. 2 changes by intent: "Chater 4" typo fixed, and Ajja had 2 H1s on the old site. |
| H2/H3 | Fixed. See "Changes made". |
| Redundant headings | Fixed: 6 removed, 1 renamed. |
| Page text | All 248 pages match the old text (5-word match 97% or more). The heading changes add or remove no words, except the 6 removed duplicate titles and the new headings. |
| Old images | 802 WXR attachments, 883 image URLs on old pages (src and srcset) and 907 upload files in the export: all redirect to an existing file after the fix. |
| Alt text | 406 images in use. All have alt text. 1 `alt=""` on a divider image (/blog/), which is decorative. |
| Image file names | 0 non-descriptive names in use. |
| Comments | All 873 approved WXR comments are in comments.json (876 rows). 612 show on the pages, the same count the old site showed. See "To do". |
| Redirects | 1,328 old URLs (WXR, static export, categories, tags): 248 are live pages, 984 redirect in 1 hop to a live page or file. 0 gaps, 0 chains, 0 loops. The other 96 URLs in the WXR are menu items and CSS entries, which never had a public page. |

## Changes made

All changes are in the fixes layer, because the pipeline cannot run (its work folder is gone). Backups: `*.bak-20261210b`.

| File | Change |
| --- | --- |
| src/lib/fixes.ts | New `headings()` step in `fixPageBody`. |
| src/data/fixes.json | New keys `headings`, `insertHeadings`, `dropHeadings`, `renameHeadings`, `replaceHtml`. |
| bulk-redirects.csv | 4 new rows for Elementor thumbnail URLs (one is on the old Monk in the Mansion page). |

Headings:

- 31 pages: 238 bold-only lines that acted as headings are now H2 (FAQ questions on /what-is-satsang/ are H3). Same text, no rewording. Mostly podcast transcripts, Vanaja stories, My Journey, Dark Night, mindfulness pages.
- 5 long pages with no headings got new H2s that I wrote from the content: Mai interview transcript (6), Dineshanand (6), Sarvanandji (5), Why Is There Conflict in Relationships (4), Deep Breathing (1).
- Ajja: 4 inline bold lines with line breaks are now H2.
- Removed the H2 that repeats the H1 on 6 pages: Advaita Vedanta Philosophy, Dvaita Vedanta, Ramana Death and Last Words, Ramana Teachings, Ajja, Advaita and Buddhist Traps.
- Krishnamurti Quotes: the second "Quotes on Life" H2 is now "More J. Krishnamurti Quotes on Life".
- New H2s use the site's default content H2 style (2rem, weight 500), the same as other posts. Home page not changed.

Left as they are, by decision: 8 short pages (430 to 765 words, essays or quote lists) with no subheadings; the FAQ H3 "What is satsang?" on the page of the same name; 2 different events with the same card title on /events/.

## To do

1. **Meta descriptions (94 pages).** The old site had none. The auto text is cut at the 155 mark with "…" on 71 pages, and 12 start with "Seeker:". Main groups: Monk in the Mansion (15), A Thousand Doors (13), Nisargadatta (10), Events (9), Podcast (8). Write proper descriptions in `fixes.json` → `descriptions`.
2. **Comment form.** It still posts to /wp-comments-post.php, which gives a 404. Connect it to Web3Forms or remove it.
3. **Hidden comments.** 261 approved comments on 47 pages were not shown on the old site (template had no comment list), so they are not shown now. Largest: Ramanasramam (20), Ramana Maharshi (17), Arunachala (16), Healing Request (16). Show them only if you want a change from the old site.
4. **Go-live.** Upload bulk-redirects.csv (now 2,919 rows) to Cloudflare Bulk Redirects. Push src/lib/fixes.ts, src/data/fixes.json and bulk-redirects.csv to GitHub.
