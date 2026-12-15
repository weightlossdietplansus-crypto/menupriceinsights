#!/usr/bin/env node
// Delta-only IndexNow submission.
// Compares the freshly built dist/sitemap-0.xml against the live sitemap and
// POSTs only newly added or modified URLs. Pass --all for initial launch.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const HOST = 'menupriceinsights.com';
const SITE = `https://${HOST}`;
const submitAll = process.argv.includes('--all');

function findKey() {
  const files = readdirSync('public').filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));
  if (!files.length) throw new Error('No IndexNow key file found in public/');
  return files[0].replace(/\.txt$/, '');
}

function parseSitemap(xml) {
  const entries = new Map();
  const blocks = xml.match(/<url>[\s\S]*?<\/url>/g) || [];
  for (const block of blocks) {
    const loc = block.match(/<loc>([^<]+)<\/loc>/)?.[1]?.trim();
    const lastmod = block.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1]?.trim() || '';
    if (loc) entries.set(loc, lastmod);
  }
  return entries;
}

async function main() {
  const key = findKey();
  const localPath = join('dist', 'sitemap-0.xml');
  if (!existsSync(localPath)) {
    throw new Error('dist/sitemap-0.xml not found. Run npm run build first.');
  }
  const local = parseSitemap(readFileSync(localPath, 'utf8'));

  let changed = [...local.keys()];
  if (!submitAll) {
    let live = new Map();
    try {
      const res = await fetch(`${SITE}/sitemap-0.xml`);
      if (res.ok) live = parseSitemap(await res.text());
      else console.log(`Live sitemap fetch returned ${res.status}; treating all URLs as new.`);
    } catch (err) {
      console.log(`Live sitemap unreachable (${err.message}); treating all URLs as new.`);
    }
    changed = [...local.entries()]
      .filter(([loc, lastmod]) => !live.has(loc) || live.get(loc) !== lastmod)
      .map(([loc]) => loc);
  }

  if (!changed.length) {
    console.log('IndexNow: no new or modified URLs. Nothing to submit.');
    return;
  }

  console.log(`IndexNow: submitting ${changed.length} URL(s).`);
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host: HOST,
      key,
      keyLocation: `${SITE}/${key}.txt`,
      urlList: changed,
    }),
  });
  console.log(`IndexNow response: ${res.status} ${res.statusText}`);
  if (!res.ok && res.status !== 202) {
    console.log(await res.text());
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
