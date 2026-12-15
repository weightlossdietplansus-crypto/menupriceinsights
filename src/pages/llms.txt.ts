import type { APIRoute } from 'astro';
import { activeChains, activeComparisons, activeGuides, money } from '../lib/data';

export const prerender = true;

const SITE = 'https://menupriceinsights.com';

export const GET: APIRoute = () => {
  const lines: string[] = [
    '# MenuPriceInsights',
    '',
    '> Real US restaurant menu prices, nutrition value and delivery markup insights across 50 major chains. Prices are US national baseline estimates for 2026 and vary by state, city and franchise operator.',
    '',
    '## Chain menus',
    '',
  ];
  for (const c of activeChains) {
    lines.push(
      `- [${c.name} Menu and Prices](${SITE}/menus/${c.slug}-menu-prices/): ${c.category} chain, typical combo about ${money(c.avgComboPriceUsd)}, estimated DoorDash markup ${c.doorDashMarkupPct} percent, Uber Eats markup ${c.uberEatsMarkupPct} percent. Full menu with calories, protein and protein per dollar.`
    );
  }
  lines.push('', '## Calculators', '');
  const calcs: [string, string][] = [
    ['delivery-markup-calculator', 'Compare pickup vs DoorDash vs Uber Eats totals with menu markup, fees, tax and tip for any tracked chain.'],
    ['takeout-order-builder', 'Build a takeout order from real menu items and track price, calories, protein and remaining budget.'],
    ['protein-per-dollar-finder', 'Leaderboard of 800 plus menu items ranked by grams of protein per dollar and calories per dollar.'],
    ['restaurant-tip-tax-splitter', 'Split a restaurant bill with state sales tax and tip, pre-tax or post-tax, for 1 to 12 people.'],
  ];
  for (const [slug, desc] of calcs) {
    lines.push(`- [${slug.replace(/-/g, ' ')}](${SITE}/calculators/${slug}/): ${desc}`);
  }
  lines.push('', '## Comparisons', '');
  for (const a of activeComparisons) {
    lines.push(`- [${a.title}](${SITE}/compare/${a.slug}/): ${a.summary}`);
  }
  lines.push('', '## Value guides and insights', '');
  for (const a of activeGuides) {
    lines.push(`- [${a.title}](${SITE}/${a.section}/${a.slug}/): ${a.summary}`);
  }
  lines.push(
    '',
    '## Trust and methodology',
    '',
    `- [Methodology](${SITE}/methodology/): How baseline prices, regional tiers, nutrition scores and delivery markup are estimated.`,
    `- [About](${SITE}/about/): What MenuPriceInsights publishes and how it stays independent.`,
    `- [Disclaimer](${SITE}/disclaimer/): Independent informational status and price variability.`,
    ''
  );
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
