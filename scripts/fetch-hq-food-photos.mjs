#!/usr/bin/env node
/**
 * Fetch real, free-license food photography from Wikimedia Commons.
 *
 * No synthetic / AI-generated images are ever used. Every photo must pass:
 *   - LicenseShortName is CC BY, CC BY-SA, CC0, or Public Domain
 *     (NC / ND variants are rejected)
 *   - original width >= 1600px
 *   - landscape aspect ratio between 1.30 and 1.85
 *
 * Outputs WebP files under public/images/** and attribution metadata in
 * src/data/photos.json. Idempotent: existing files are skipped unless
 * --force is passed. If a slot cannot be filled from Wikimedia, an
 * already-fetched photo is copied into that slot and flagged reused:true
 * in photos.json (reported honestly in the console summary).
 *
 * Usage: node scripts/fetch-hq-food-photos.mjs [--force]
 */
import { mkdir, readFile, writeFile, copyFile, stat, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PHOTOS_JSON = path.join(ROOT, 'src', 'data', 'photos.json');
const FORCE = process.argv.includes('--force');
const API = 'https://commons.wikimedia.org/w/api.php';
const UA =
  'MenuPriceInsights/1.0 (static site food photography fetch; contact via site) Node fetch';

// ---------------------------------------------------------------- slots
// out: path relative to public/. queries tried in order until an unused,
// filter-passing candidate is found. keywords: title must contain at least
// one (keeps search results on-subject).
const SLOTS = [
  {
    out: 'images/hero/american-burger-fries.webp',
    width: 1600, height: 900, maxBytes: 158_000,
    queries: ['cheeseburger french fries', 'burger and fries', 'hamburger fries plate'],
    keywords: ['burger', 'cheeseburger', 'hamburger'],
  },
  {
    out: 'images/chains/burgers.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['cheeseburger fries', 'hamburger plate', 'bacon cheeseburger'],
    keywords: ['burger', 'cheeseburger', 'hamburger'],
  },
  {
    out: 'images/chains/chicken.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['fried chicken sandwich', 'crispy chicken sandwich', 'fried chicken plate'],
    keywords: ['chicken'],
  },
  {
    out: 'images/chains/mexican.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['tacos plate', 'burrito plate', 'street tacos'],
    keywords: ['taco', 'burrito', 'quesadilla', 'enchilada'],
  },
  {
    out: 'images/chains/coffee-bakery.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['iced coffee glass', 'iced latte', 'coffee croissant pastry'],
    keywords: ['coffee', 'latte', 'croissant', 'pastry', 'espresso', 'cappuccino'],
  },
  {
    out: 'images/chains/pizza.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['pizza slice', 'pepperoni pizza', 'cheese pizza'],
    keywords: ['pizza'],
  },
  {
    out: 'images/chains/sandwiches.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['deli sandwich', 'club sandwich', 'sandwich plate'],
    keywords: ['sandwich', 'submarine', 'panini'],
  },
  {
    out: 'images/chains/asian-bowls.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['noodle bowl', 'ramen bowl', 'noodles bowl chopsticks'],
    keywords: ['noodle', 'ramen', 'udon', 'pho'],
  },
  {
    out: 'images/chains/casual-dining.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['chicken wings plate', 'salad bowl', 'grilled chicken plate restaurant'],
    keywords: ['wings', 'salad', 'chicken', 'steak', 'ribs'],
  },
  {
    out: 'images/guides/value-meals.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['burger fries meal', 'cheeseburger meal tray', 'fried chicken fries meal'],
    keywords: ['burger', 'cheeseburger', 'chicken', 'meal', 'fries'],
  },
  {
    out: 'images/guides/protein.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['grilled chicken breast plate', 'chicken wings sauce', 'grilled chicken salad bowl'],
    keywords: ['chicken', 'wings', 'steak', 'salmon', 'egg'],
  },
  {
    out: 'images/guides/delivery.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['pizza box pepperoni', 'pizza delivery box', 'takeout burger fries'],
    keywords: ['pizza', 'burger', 'takeout', 'takeaway'],
  },
  {
    out: 'images/guides/inflation.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['hamburger restaurant meal', 'breakfast plate eggs bacon', 'grocery store food aisle'],
    keywords: ['burger', 'hamburger', 'breakfast', 'grocery', 'food', 'meal', 'eggs'],
  },
  {
    out: 'images/guides/coffee.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['iced coffee', 'latte art cup', 'coffee cup cafe table'],
    keywords: ['coffee', 'latte', 'espresso', 'cappuccino'],
  },
  {
    out: 'images/guides/breakfast.webp',
    width: 1200, height: 675, maxBytes: 133_000,
    queries: ['pancakes breakfast syrup', 'breakfast sandwich egg', 'pancakes plate'],
    keywords: ['pancake', 'breakfast', 'waffle'],
  },
];

// ------------------------------------------------------------- filtering
const ALLOWED_LICENSE = /^(CC BY|CC BY-SA)( \d+(\.\d+)?)?$|^CC0( \d+(\.\d+)?)?$|^Public domain$/i;
const REJECT_TITLE =
  /\b(logo|menu|sign|building|interior|exterior|map|diagram|illustration|drawing|painting|poster|advertisement|raw meat|uncooked)\b/i;
// Avoid chain-branded packaging shots (wrapped burgers, branded cups/trays);
// generic appetising food reads better as site headers.
const REJECT_BRAND =
  /mcdonald|burger king|wendy|taco bell|kfc|domino|dunkin|culver|red baron|starbucks|pizza hut|popeyes|chick-fil|chipotle|panera|arby|five guys|shake shack|whataburger|dairy queen|little caesar|papa john|jason's deli/i;

function stripHtml(html) {
  if (!html) return '';
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function candidateFromPage(page, slot, rank) {
  const info = page.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata ?? {};
  const license = stripHtml(meta.LicenseShortName?.value ?? '');
  const author = stripHtml(meta.Artist?.value ?? '');
  const title = (page.title ?? '').replace(/^File:/, '');
  const { width, height, mime, descriptionurl } = info;
  const url = (info.url ?? '').split('?')[0]; // drop utm_* tracking params

  if (!ALLOWED_LICENSE.test(license)) return null;
  if (!width || !height || width < 1600) return null;
  const aspect = width / height;
  if (aspect < 1.30 || aspect > 1.85) return null;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return null;
  if (REJECT_TITLE.test(title) || REJECT_BRAND.test(title)) return null;
  const lowerTitle = title.toLowerCase();
  if (!slot.keywords.some((k) => lowerTitle.includes(k))) return null;
  // Attribution must be usable: a real, reasonably short author name.
  if (!author || author.length > 80 || /https?:\/\//i.test(author)) return null;
  if (/unknown/i.test(author)) return null;

  // Score: prefer aspect near 16:9, width in a sane download range,
  // JPEGs, and earlier search ranks (relevance).
  let score = 100 - rank * 0.4;
  score -= Math.abs(aspect - 16 / 9) * 40;
  if (width >= 2000 && width <= 4200) score += 10;
  else if (width > 6000) score -= 12; // avoid enormous originals
  if (mime === 'image/jpeg') score += 5;

  return { title, author, license, width, height, url, sourceUrl: descriptionurl, score };
}

// ------------------------------------------------------------------ API
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (res.status === 429) throw new Error(`Wikimedia API rate-limited (HTTP 429)`);
      if (!res.ok) throw new Error(`Wikimedia API HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (/429/.test(err.message) || attempt === 3) throw err;
      await sleep(1000 * attempt);
    }
  }
  throw lastErr;
}

async function searchCandidates(query, slot) {
  const found = [];
  let offset = 0;
  for (let pageNum = 0; pageNum < 2; pageNum++) {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      generator: 'search',
      gsrsearch: `${query} filetype:bitmap`,
      gsrnamespace: '6', // File:
      gsrlimit: '50',
      gsroffset: String(offset),
      prop: 'imageinfo',
      iiprop: 'url|size|mime|extmetadata',
      iiextmetadatafilter: 'LicenseShortName|Artist',
    });
    const data = await fetchJson(`${API}?${params}`);
    const pages = data.query?.pages ?? [];
    pages.forEach((page, i) => {
      const c = candidateFromPage(page, slot, offset + i);
      if (c) found.push(c);
    });
    if (!data.continue?.gsroffset) break;
    offset = data.continue.gsroffset;
    await sleep(250);
  }
  return found.sort((a, b) => b.score - a.score);
}

async function downloadOriginal(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`download HTTP ${res.status} for ${url}`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.startsWith('image/')) throw new Error(`unexpected content-type ${type} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

// -------------------------------------------------------------- convert
async function convertToWebp(sharp, input, slot, destAbs) {
  let best = null;
  for (const quality of [82, 76, 70, 64, 58, 52, 46, 40, 34]) {
    const buf = await sharp(input)
      .rotate() // honour EXIF orientation
      .resize(slot.width, slot.height, { fit: 'cover', position: 'centre' })
      .webp({ quality, effort: 6 })
      .toBuffer();
    best = buf;
    if (buf.length <= slot.maxBytes) break;
  }
  const tmp = `${destAbs}.tmp`;
  await writeFile(tmp, best);
  await rename(tmp, destAbs);
  return best.length;
}

// ----------------------------------------------------------------- main
async function main() {
  let sharp;
  try {
    sharp = (await import('sharp')).default;
  } catch {
    console.error('ERROR: sharp is not installed. Run `npm install` in the project first.');
    process.exit(1);
  }

  let prior = {};
  if (existsSync(PHOTOS_JSON)) {
    try {
      prior = JSON.parse(await readFile(PHOTOS_JSON, 'utf8'));
    } catch {
      prior = {};
    }
  }

  const results = {};
  const usedSourceUrls = new Set();
  const fetched = []; // {slot, destAbs, entry} successfully obtained this run or prior
  const reuseCounts = new Map(); // donor out -> times copied, to vary fallbacks
  let uniqueFetched = 0;
  let reusedCount = 0;
  let skippedCount = 0;
  let rateLimited = false; // HTTP 429: stop all further Wikimedia requests
  const failures = [];

  for (const slot of SLOTS) {
    const destAbs = path.join(PUBLIC_DIR, slot.out);
    await mkdir(path.dirname(destAbs), { recursive: true });

    // Idempotent skip: file exists, attribution known, and it is a real
    // fetch (reused fallback copies are retried on the next run).
    if (!FORCE && existsSync(destAbs) && prior[slot.out]?.attribution && !prior[slot.out].reused) {
      const entry = prior[slot.out];
      const { size } = await stat(destAbs);
      results[slot.out] = { ...entry, bytes: size };
      if (entry.sourceUrl) usedSourceUrls.add(entry.sourceUrl);
      fetched.push({ slot, destAbs, entry: results[slot.out] });
      skippedCount++;
      console.log(`SKIP (exists) ${slot.out} (${size} bytes)`);
      continue;
    }

    let filled = false;
    let lastError = rateLimited ? new Error('Wikimedia HTTP 429 earlier in run; requests stopped') : null;
    for (const query of slot.queries) {
      if (filled || rateLimited) break;
      let candidates;
      try {
        candidates = await searchCandidates(query, slot);
      } catch (err) {
        lastError = err;
        console.error(`  query "${query}" failed: ${err.message}`);
        if (/429/.test(err.message)) rateLimited = true;
        continue;
      }
      const unused = candidates.filter((c) => !usedSourceUrls.has(c.sourceUrl));
      console.log(
        `  query "${query}": ${candidates.length} filter-passing candidate(s), ${unused.length} unused`,
      );
      // Try candidates in score order; a bad/corrupt original falls
      // through to the next candidate instead of failing the slot.
      for (const chosen of unused.slice(0, 6)) {
        try {
          await sleep(1000); // pace original downloads
          const original = await downloadOriginal(chosen.url);
          const bytes = await convertToWebp(sharp, original, slot, destAbs);
          const entry = {
            attribution: `Photo: ${chosen.author} / Wikimedia Commons (${chosen.license})`,
            sourceUrl: chosen.sourceUrl,
            width: slot.width,
            height: slot.height,
            bytes,
          };
          results[slot.out] = entry;
          usedSourceUrls.add(chosen.sourceUrl);
          fetched.push({ slot, destAbs, entry });
          uniqueFetched++;
          filled = true;
          console.log(
            `OK   ${slot.out} <- "${chosen.title}" ` +
              `(${chosen.width}x${chosen.height} ${chosen.license}, by ${chosen.author}) -> ${bytes} bytes`,
          );
          break;
        } catch (err) {
          lastError = err;
          console.error(`  download/convert failed for "${chosen.title}": ${err.message}`);
          if (/429/.test(err.message)) {
            rateLimited = true;
            break;
          }
        }
      }
      await sleep(500);
    }
    if (filled) continue;

    // Fallback: reuse an already-fetched photo (prefer same dimensions,
    // rotate donors so fallbacks are not all the identical image).
    const sameSize = fetched.filter(
      (f) => f.slot.width === slot.width && f.slot.height === slot.height,
    );
    const pool = sameSize.length ? sameSize : fetched;
    const donor = [...pool].sort(
      (a, b) => (reuseCounts.get(a.slot.out) ?? 0) - (reuseCounts.get(b.slot.out) ?? 0),
    )[0];
    if (donor) reuseCounts.set(donor.slot.out, (reuseCounts.get(donor.slot.out) ?? 0) + 1);
    if (donor) {
      await copyFile(donor.destAbs, destAbs);
      const { size } = await stat(destAbs);
      const entry = {
        attribution: donor.entry.attribution,
        sourceUrl: donor.entry.sourceUrl,
        width: donor.entry.width,
        height: donor.entry.height,
        bytes: size,
        reused: true,
      };
      results[slot.out] = entry;
      reusedCount++;
      failures.push(`${slot.out}: reused ${donor.slot.out} (${lastError?.message ?? 'no candidate found'})`);
      console.log(`REUSE ${slot.out} <- copy of ${donor.slot.out} (${size} bytes)`);
    } else {
      failures.push(`${slot.out}: FAILED, no photo available (${lastError?.message ?? 'no candidate found'})`);
      console.error(`FAIL ${slot.out}: no candidate and nothing to reuse`);
    }
  }

  await mkdir(path.dirname(PHOTOS_JSON), { recursive: true });
  await writeFile(PHOTOS_JSON, JSON.stringify(results, null, 2) + '\n');

  console.log('\n--- Summary ---');
  console.log(`Slots: ${SLOTS.length}`);
  console.log(`Unique photos fetched this run: ${uniqueFetched}`);
  console.log(`Skipped (already existed): ${skippedCount}`);
  console.log(`Reused copies (fallback): ${reusedCount}`);
  console.log(`Failed slots: ${SLOTS.length - Object.keys(results).length}`);
  if (failures.length) {
    console.log('Failures / fallbacks:');
    for (const f of failures) console.log(`  - ${f}`);
  }
  console.log(`Wrote ${path.relative(ROOT, PHOTOS_JSON)} with ${Object.keys(results).length} entries.`);

  if (Object.keys(results).length === 0) process.exit(1);
}

main().catch((err) => {
  console.error(`FATAL: ${err.stack ?? err.message}`);
  process.exit(1);
});
