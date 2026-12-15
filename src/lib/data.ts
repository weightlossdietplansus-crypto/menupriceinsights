import chainsJson from '../data/chains.json';
import menuItemsJson from '../data/menuItems.json';
import comparisonsJson from '../data/comparisons.json';
import guidesJson from '../data/guides.json';
import photosJson from '../data/photos.json';
import { isWaveActive } from '../config/rollout';

export interface Chain {
  slug: string;
  name: string;
  category: string;
  wave: number;
  avgComboPriceUsd: number;
  doorDashMarkupPct: number;
  uberEatsMarkupPct: number;
  rewardsAppName: string;
  topValueDealSummary: string;
  chainOverview: string;
}

export interface MenuItem {
  id: string;
  chainSlug: string;
  itemName: string;
  section: string;
  baselinePriceUsd: number;
  calories: number;
  proteinGrams: number;
  tags: string[];
  proteinPerDollar: number;
  caloriesPerDollar: number;
}

export interface Article {
  slug: string;
  title: string;
  wave: number;
  section?: string;
  chainSlugs: string[];
  summary: string;
  intro: string;
  verdict: string;
  faqs: { question: string; answer: string }[];
}

const slugAliases: Record<string, string> = {
  'chipotle-mexican-grill': 'chipotle',
  'sonic-drive-in': 'sonic',
  'freddys-frozen-custard': 'freddys',
  'the-habit-burger-grill': 'habit-burger',
  'dutch-bros-coffee': 'dutch-bros',
};
const normSlug = (s: string) => slugAliases[s] || s;

export const chains = (chainsJson as Chain[]).map((c) => ({ ...c, slug: normSlug(c.slug) }));
export const menuItems = (menuItemsJson as MenuItem[]).map((i) => ({
  ...i,
  chainSlug: normSlug(i.chainSlug),
}));
export const comparisons = comparisonsJson as Article[];
export const guides = guidesJson as Article[];
export const photos = photosJson as Record<
  string,
  { attribution: string; sourceUrl?: string; width?: number; height?: number; bytes?: number }
>;

export const activeChains = chains.filter((c) => isWaveActive(c.wave));
export const activeComparisons = comparisons.filter((a) => isWaveActive(a.wave));
export const activeGuides = guides.filter((a) => isWaveActive(a.wave));

export const chainBySlug = (slug: string) => chains.find((c) => c.slug === slug);
export const itemsForChain = (slug: string) => menuItems.filter((i) => i.chainSlug === slug);

export const categoryImage: Record<string, string> = {
  Burgers: '/images/chains/burgers.webp',
  Chicken: '/images/chains/chicken.webp',
  Mexican: '/images/chains/mexican.webp',
  'Coffee & Bakery': '/images/chains/coffee-bakery.webp',
  Pizza: '/images/chains/pizza.webp',
  Sandwiches: '/images/chains/sandwiches.webp',
  'Asian & Bowls': '/images/chains/asian-bowls.webp',
  'Casual Dining': '/images/chains/casual-dining.webp',
};

export const guideImage = (slug: string): string => {
  if (slug.includes('protein')) return '/images/guides/protein.webp';
  if (slug.includes('markup') || slug.includes('delivery') || slug.includes('doordash')) return '/images/guides/delivery.webp';
  if (slug.includes('inflation') || slug.includes('state')) return '/images/guides/inflation.webp';
  if (slug.includes('coffee') || slug.includes('starbucks') || slug.includes('dunkin')) return '/images/guides/coffee.webp';
  if (slug.includes('breakfast')) return '/images/guides/breakfast.webp';
  return '/images/guides/value-meals.webp';
};

export const attributionFor = (publicPath: string): string | undefined =>
  photos[publicPath.replace(/^\//, '')]?.attribution;

export const money = (n: number) => `$${n.toFixed(2)}`;
export const avgMarkup = (c: Chain) => (c.doorDashMarkupPct + c.uberEatsMarkupPct) / 2;

export function breadcrumbSchema(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function faqSchema(faqs: { question: string; answer: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
}

export function articleSchema(title: string, description: string, url: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description,
    url,
    author: { '@type': 'Organization', name: 'MenuPriceInsights' },
    publisher: { '@type': 'Organization', name: 'MenuPriceInsights' },
    dateModified: new Date().toISOString().slice(0, 10),
  };
}
