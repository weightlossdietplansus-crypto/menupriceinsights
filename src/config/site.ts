export const site = {
  name: 'MenuPriceInsights',
  url: 'https://menupriceinsights.com',
  tagline: 'Real US restaurant menu prices, nutrition and delivery markup insights.',
  email: 'info@menupriceinsights.com',
  enableAds: false,
  nav: [
    { label: 'Chain Menus', href: '/menus/' },
    { label: 'Value Meals', href: '/best/' },
    { label: 'Compare', href: '/compare/' },
    { label: 'Insights', href: '/insights/' },
    { label: 'Calculators', href: '/calculators/' },
    { label: 'Methodology', href: '/methodology/' },
  ],
};

export const fmtUsd = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
