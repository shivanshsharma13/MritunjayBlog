/**
 * Blogspot → Supabase migration
 * Fetches all posts from mritunjaysharma13.blogspot.com and upserts them into the `blogs` table.
 *
 * Run from the project root:
 *   node migration/migrate-blogspot.js
 *
 * Requires Node 18+ (built-in fetch). Reads credentials from .env.local.
 */

require('dotenv').config({ path: '.env.local' });
const { createClient } = require('@supabase/supabase-js');

// ── Config ────────────────────────────────────────────────────────────────────

const BLOG_URL   = 'https://mritunjaysharma13.blogspot.com';
const BATCH_SIZE = 25; // Blogger API max per request

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY; // service role bypasses RLS

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌  Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// ── Helpers ───────────────────────────────────────────────────────────────────

function stripHtml(html) {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Strips Blogger's inline styles / classes / font tags and returns clean,
 * semantic HTML that the Quill editor and blog reader can render nicely.
 *
 * Kept tags: h1–h4, p, br, strong, b, em, i, u, s, del,
 *            ul, ol, li, blockquote, a (href only), img (src + alt only)
 * Everything else is either unwrapped (div, span, font, …) or dropped.
 */
function cleanContent(html) {
  if (!html) return '';

  let out = html;

  // 1. Remove <script> and <style> blocks entirely
  out = out.replace(/<script[\s\S]*?<\/script>/gi, '');
  out = out.replace(/<style[\s\S]*?<\/style>/gi, '');

  // 2. Strip all inline style and class attributes from every tag
  out = out.replace(/\s+style="[^"]*"/gi, '');
  out = out.replace(/\s+style='[^']*'/gi, '');
  out = out.replace(/\s+class="[^"]*"/gi, '');
  out = out.replace(/\s+class='[^']*'/gi, '');

  // 3. Strip all data-* attributes
  out = out.replace(/\s+data-[a-z-]+="[^"]*"/gi, '');

  // 4. Unwrap <font>, <span>, <div> → keep their inner content
  out = out.replace(/<\/?font[^>]*>/gi, '');
  out = out.replace(/<\/?span[^>]*>/gi, '');
  out = out.replace(/<div[^>]*>/gi, '');
  out = out.replace(/<\/div>/gi, '\n');

  // 5. Collapse <a> — keep href, strip everything else
  out = out.replace(/<a\b[^>]*href="([^"]*)"[^>]*>/gi, '<a href="$1">');
  out = out.replace(/<a\b[^>]*href='([^']*)'[^>]*>/gi, "<a href='$1'>");
  // Remove <a> tags that have no href at all
  out = out.replace(/<a\b(?![^>]*href)[^>]*>/gi, '');

  // 6. Collapse <img> — keep src and alt only
  out = out.replace(/<img\b[^>]*>/gi, (match) => {
    const src  = (match.match(/src="([^"]*)"/)  || match.match(/src='([^']*)'/))  ?.[1] ?? '';
    const alt  = (match.match(/alt="([^"]*)"/)  || match.match(/alt='([^']*)'/))  ?.[1] ?? '';
    return src ? `<img src="${src}" alt="${alt}">` : '';
  });

  // 7. Strip any remaining unknown / presentational tags but keep their text
  const keepTags = new Set([
    'h1','h2','h3','h4',
    'p','br',
    'strong','b','em','i','u','s','del',
    'ul','ol','li',
    'blockquote',
    'a','img',
  ]);
  out = out.replace(/<\/?([a-z][a-z0-9]*)\b[^>]*>/gi, (match, tag) => {
    return keepTags.has(tag.toLowerCase()) ? match : '';
  });

  // 8. Decode common HTML entities
  out = out
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi,  '&')
    .replace(/&lt;/gi,   '<')
    .replace(/&gt;/gi,   '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi,  "'");

  // 9. Collapse excessive blank lines (3+ newlines → 2)
  out = out.replace(/\n{3,}/g, '\n\n').trim();

  return out;
}

function calculateReadingTime(content) {
  const words = stripHtml(content).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/**
 * Derives a URL-safe slug from the Blogger alternate link.
 * e.g. https://…/2026/04/blog-post_13.html  →  "2026-04-blog-post-13"
 */
function extractSlug(alternateLink) {
  try {
    const url    = new URL(alternateLink);
    const parts  = url.pathname.split('/').filter(Boolean);
    // parts: ['2026', '04', 'some-post-name.html']
    const year   = parts[0] ?? '';
    const month  = parts[1] ?? '';
    const name   = (parts[2] ?? '').replace('.html', '').replace(/_/g, '-');
    return `${year}-${month}-${name}`.replace(/[^a-z0-9-]/gi, '').toLowerCase();
  } catch {
    return `post-${Date.now()}`;
  }
}

/**
 * Upgrades a Blogger thumbnail URL to a larger image.
 * Blogger CDN resizing tokens: /s72-c/ → /s800/
 */
function upgradeThumbnail(url) {
  if (!url) return null;
  return url
    .replace(/\/s\d+-c\//,  '/s800/')   // /s72-c/ style
    .replace(/=s\d+-c$/,    '=s800')    // =s72-c query style
    .replace(/=s\d+$/,      '=s800');   // =s72 style
}

function transformEntry(entry) {
  const title   = entry.title?.$t ?? 'Untitled';
  const content = cleanContent(entry.content?.$t ?? '');

  // Alternate (public) URL
  const links         = Array.isArray(entry.link) ? entry.link : [];
  const alternateLink = links.find((l) => l.rel === 'alternate')?.href ?? '';
  const slug          = alternateLink ? extractSlug(alternateLink) : `post-${Date.now()}`;

  // Blogger labels → tags + category
  const categories = Array.isArray(entry.category) ? entry.category : [];
  const tags       = categories.map((c) => c.term).filter(Boolean);
  const category   = tags[0] ?? 'General';

  // Excerpt: first 250 chars of plain text
  const plain   = stripHtml(content);
  const excerpt = plain.length > 250 ? plain.slice(0, 247) + '…' : plain || title;

  return {
    title,
    title_hindi: null,          // all content IS the Hindi title
    slug,
    content,                    // raw HTML from Blogger
    excerpt,
    cover_image: upgradeThumbnail(entry.media$thumbnail?.url ?? null),
    category,
    tags,
    published:    true,
    featured:     false,
    created_at:   entry.published?.$t ?? new Date().toISOString(),
    updated_at:   entry.updated?.$t   ?? new Date().toISOString(),
    reading_time: calculateReadingTime(content),
    likes:        0,
    source_url:   alternateLink || null,
  };
}

// ── Fetching ──────────────────────────────────────────────────────────────────

async function fetchBatch(startIndex) {
  const url = `${BLOG_URL}/feeds/posts/default?start-index=${startIndex}&max-results=${BATCH_SIZE}&alt=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} – ${url}`);
  const json = await res.json();
  return json.feed;
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log(`\n🚀  Migrating ${BLOG_URL} → Supabase\n`);

  let startIndex    = 1;
  let totalMigrated = 0;
  let totalPosts    = null;

  while (true) {
    const rangeEnd = startIndex + BATCH_SIZE - 1;
    process.stdout.write(`Fetching posts ${startIndex}–${rangeEnd}… `);

    let feed;
    try {
      feed = await fetchBatch(startIndex);
    } catch (err) {
      console.error(`\n❌  Fetch failed: ${err.message}`);
      break;
    }

    if (totalPosts === null) {
      totalPosts = parseInt(feed['openSearch$totalResults']?.$t ?? '0', 10);
      console.log(`(${totalPosts} total posts found)`);
    }

    const entries = feed.entry ?? [];
    if (entries.length === 0) {
      console.log('No more entries.');
      break;
    }

    const rows = entries.map(transformEntry);

    const { error } = await supabase
      .from('blogs')
      .upsert(rows, { onConflict: 'slug' });

    if (error) {
      console.error(`\n⚠️   Supabase error: ${error.message}`);
      // Log the offending slugs to help debug
      rows.forEach((r) => console.error(`   slug: ${r.slug}`));
    } else {
      totalMigrated += rows.length;
      console.log(`✓ ${rows.length} upserted (total so far: ${totalMigrated})`);
    }

    // Stop when we've fetched everything
    if (startIndex + BATCH_SIZE - 1 >= totalPosts) break;
    startIndex += BATCH_SIZE;

    // Polite delay — avoid hammering Blogger's servers
    await new Promise((r) => setTimeout(r, 300));
  }

  console.log(`\n✅  Done. ${totalMigrated} / ${totalPosts ?? '?'} posts migrated.\n`);
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
