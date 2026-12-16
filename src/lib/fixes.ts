// Image alt text lookup for the JSON-LD image captions (src/lib/schema.ts).
// The content fixes this file used to make at build time (image renames, alt text, srcset, headings, captions,
// empty and dead links) are written into the page files and data, 16 Dec 2026.
import F from '../data/fixes.json';
export const altFor = (src: string): string | undefined => (F.alt as any)[src];
