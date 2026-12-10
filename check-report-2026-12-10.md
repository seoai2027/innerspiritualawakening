# Astro check: innerspiritualawakening.com (second run)

| Item | Value |
| --- | --- |
| Site | innerspiritualawakening.com (F:\Astro sites\innerspiritualawakening) |
| Check date | 10 December 2026, second run, after the fixes |
| Build | `npm run build` on a copy (npm ci): exit 0, no errors, 249 pages, sitemap built. 10 [WARN] lines, all from the empty src/posts, src/teachers, src/meditations and src/podcasts collections. |
| Sources used | WXR, static export, WordPress plugin redirects, dist/_redirects, bulk-redirects.csv |
| Method | HTML files in dist/ and the source exports only. No page rendered. No live site check. |

## Counts by status

| Status | First run | Now |
| --- | --- | --- |
| Done | 81 | 94 |
| Issue found | 16 | 1 |
| Manual | 13 | 13 |
| N/A | 12 | 14 |
| To do | 0 | 0 |
| Total | 122 | 122 |

## Rows that changed since the first run

| Row | Priority | Check | Was | Now |
| --- | --- | --- | --- | --- |
| 64 | High | Remove raw shortcodes such as [gallery] or [contact-form-7]. | Issue found | Done |
| 65 | High | Remove encoding errors, HTML entities and placeholder text. | Issue found | Done |
| 72 | High | Give content images descriptive alt text. Use alt="" on decorative images. | Issue found | Done |
| 76 | High | Do not lazy-load the LCP (hero) image. | Issue found | Done |
| 163 | High | Compare the meta description of each page on the old site with the same page on Astro. | Issue found | Done |
| 44 | Medium | Copy the Open Graph tags from the old site unchanged. | Issue found | Done |
| 51 | Medium | Add Organization or LocalBusiness (ProfessionalService) schema on the home page. | Issue found | N/A |
| 54 | Medium | Add Person schema for authors and link it from posts. | Issue found | Done |
| 58 | Medium | Compare schema with the old static HTML. | Issue found | Done |
| 59 | Medium | Make JSON-LD values match visible content. | Issue found | Done |
| 75 | Medium | Use responsive srcset and sizes for large images. | Issue found | Done |
| 83 | Medium | Keep content images in <img> or <picture> tags, not CSS backgrounds. | Issue found | N/A |
| 91 | Medium | Give icon-only buttons and links an aria-label. | Issue found | Done |
| 52 | Low | Add WebSite schema. | Issue found | Done |
| 79 | Low | Use descriptive file names. | Issue found | Done |

## How the fixes were made

The migration pipeline cannot run now (its work folder is gone), so the fixes are in a build-time layer that the pipeline does not write: `src/lib/fixes.ts` + `src/data/fixes.json` (content fixes) and `src/lib/schema.ts` + `src/data/schema.json` (JSON-LD). New image files are in `public/images` (responsive copies for 152 images that had no srcset, and 39 renamed copies of 12 images and their size versions). `_tools/redirects3.py` has a new config option `mediaCatchAll` (false for this site). The home page HTML is byte-for-byte the same as before the fixes.

## Open issues

| Row | Priority | Check | Finding |
| --- | --- | --- | --- |
| 68 | Low | Decide what happens to WordPress comments. | 612 comments kept as static HTML. The comment form on the pages with comments still posts to /wp-comments-post.php, which does not exist on the new site: a new comment gets a 404. Connect the form to a form service or remove it. |

## Decisions and conflicts

- **Content images as CSS backgrounds (row 83):** not changed. The home page hero must stay as it is (PageSpeed 100). The 13 Monk chapter pages use the same hero pattern, so they are also kept. Marked N/A by decision.
- **Organization schema (row 51):** not added, by decision (personal site, Person node only). Marked N/A.
- **lang and og:locale:** `en` and `en_US` by decision (worldwide site). The master checklist suggests en-AU for Australian sites.
- **Restored meta descriptions:** 2 of the 4 old texts had faults (a missing space, a stray quote mark). They are restored with those faults corrected, so they are not word-for-word the same as the old site.
- **Schema:** no conflict with the final schema plan.

## Go-live actions (not code)

- Upload `bulk-redirects.csv` (2,915 rules) to a Cloudflare Bulk Redirect list before the DNS switch. The logo catch-all is removed, so without the list these old image URLs return 404.
- `?attachment_id=` and `?s=` URLs return the home page. `_redirects` cannot match a query string: add Cloudflare Redirect Rules after launch if you want them to 301 or 404.

## Manual rows still to do

| Row | Priority | Phase | Check | What to do |
| --- | --- | --- | --- | --- |
| 18 | High | Pre-launch | Send http and the non-preferred host (www or non-www) to one version in one hop. | Cloudflare: Always Use HTTPS, plus one 301 Redirect Rule www.innerspiritualawakening.com -> innerspiritualawakening.com (preferred host from the WXR). |
| 31 | High | Pre-launch | Confirm /robots.txt returns 200 as plain text. | public/robots.txt is in dist/. Check the status after deploy. |
| 57 | High | Pre-launch | Validate every template with zero errors. | JSON-LD parses on all 249 pages: 0 dangling @id, 0 duplicate @id. Run the Rich Results Test after deploy on /, one post, one podcast episode, one chapter and one teacher page. |
| 123 | High | Post-launch | Add the GA4 tag to every page and fire it once. | GA4 G-S9PEBM5B7M (same as the old site) on all 249 pages, one config call each. Check in Tag Assistant after launch. |
| 130 | High | Pre-launch | Serve HTTPS with a valid certificate on the apex and www. | Cloudflare, after the custom domain is added. |
| 4 | Medium | Pre-launch | Lower DNS TTL 24 to 48 hours before the switch. | Cloudflare DNS: only if nameservers or A/CNAME records change. |
| 66 | Medium | Pre-launch | Test embedded videos, maps and iframes. | 40 iframes: 37 Spotify, 3 SoundCloud. All lazy. None has a title attribute. Test on a phone. |
| 118 | Medium | Pre-launch | Test tel: and mailto: links. | No tel: links. 3 mailto: links (rajiv@innerspiritualawakening.com on 2 pages, kiranswa@gmail.com on /nisargadatta-maharaj/audio-talks-mp3/). Test on a phone after deploy. |
| 133 | Medium | Pre-launch | Set Cloudflare SSL/TLS mode to Full (strict). | Cloudflare > SSL/TLS > Full (strict). |
| 134 | Medium | Pre-launch | Turn on Always Use HTTPS. | Cloudflare > SSL/TLS > Edge Certificates. |
| 141 | Medium | Pre-launch | Check the Cloudflare WAF and bot rules do not block Googlebot or Bingbot. | GSC URL Inspection after launch. |
| 67 | Low | Pre-launch | Style tables, lists, blockquotes and code blocks. | Needs a rendered page. Not checked (no render). |
| 142 | Low | Pre-launch | Scan security headers. | securityheaders.com after deploy. |
