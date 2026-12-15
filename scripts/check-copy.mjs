#!/usr/bin/env node
// Copy guardrail check over built HTML visible text.
// Fails on em-dashes, en-dashes, double hyphens, underscores in visible copy,
// and banned AI cliches.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const banned = [
  'delve', 'tapestry', 'symphony', 'elevate', 'game-changer',
  'navigating the complexities', "in today's fast-paced world",
  'look no further', 'without further ado', 'unlock', 'testament',
];

function htmlFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...htmlFiles(p));
    else if (name.endsWith('.html')) out.push(p);
  }
  return out;
}

function visibleText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ');
}

const dist = process.argv[2] || 'dist';
let failures = 0;
const files = htmlFiles(dist);
for (const file of files) {
  const text = visibleText(readFileSync(file, 'utf8'));
  const checks = [
    ['em-dash', text.includes('—')],
    ['en-dash', text.includes('–')],
    ['double hyphen', text.includes('--')],
    ['underscore', text.includes('_')],
    ...banned.map((w) => [`banned word "${w}"`, text.toLowerCase().includes(w)]),
  ];
  for (const [label, hit] of checks) {
    if (hit) {
      failures++;
      const idx = label === 'em-dash' ? text.indexOf('—')
        : label === 'en-dash' ? text.indexOf('–')
        : label === 'double hyphen' ? text.indexOf('--')
        : label === 'underscore' ? text.indexOf('_')
        : text.toLowerCase().indexOf(label.match(/"([^"]+)"/)[1]);
      console.log(`${file}: ${label} near "...${text.slice(Math.max(0, idx - 60), idx + 60)}..."`);
    }
  }
}
console.log(`Checked ${files.length} HTML files. Guardrail failures: ${failures}`);
process.exitCode = failures ? 1 : 0;
