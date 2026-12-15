# MenuPriceInsights.com

Static Astro + Tailwind site covering US restaurant menu prices, nutrition value and delivery markup across 50 chains, with 4 interactive calculators, chain comparisons and value guides. Built for GitHub + Cloudflare Pages.

## Local development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build                 # Wave 1 (default)
PUBLIC_ACTIVE_WAVE=4 npm run build   # all waves, about 135 pages
npm run check-copy            # copy guardrail check over dist HTML
```

## Cloudflare Pages deployment

1. Push this repository to GitHub.
2. In Cloudflare Dashboard, go to Workers and Pages, Create, Pages, Connect to Git, and select the repository.
3. Build settings:
   - Framework preset: Astro
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Node version: 22 (set `NODE_VERSION=22` if needed)
4. Environment variables:
   - `PUBLIC_ACTIVE_WAVE=1` for launch. Increment to 2, 3, then 4 to unlock later rollout waves, then redeploy.
5. Add the custom domain `menupriceinsights.com` (and `www` redirect) under the Pages project, Custom domains.
6. After the first deploy, run the IndexNow initial submission from GitHub Actions (workflow_dispatch with submit_all checked) or locally with `node scripts/submit-indexnow.mjs --all`.

## Rollout waves

Content is tagged by wave in `src/data/chains.json`, `src/data/comparisons.json` and `src/data/guides.json`. `src/config/rollout.ts` reads `PUBLIC_ACTIVE_WAVE` (1 to 4, default 1). Inactive wave pages are not built and do not appear in the sitemap or llms.txt.

- Wave 1: homepage, 5 hubs, 5 trust pages, 4 calculators, top 15 chains, 5 flagship reports.
- Waves 2 to 4: remaining 35 chains, 30 comparisons total, 25 guides total.

## Data and photos

- `scripts/generate-data.mjs` regenerates `src/data/chains.json` and `src/data/menuItems.json`.
- `scripts/fetch-hq-food-photos.mjs` fetches free-license food photography from Wikimedia Commons and converts it to WebP under `public/images/`, writing attributions to `src/data/photos.json`. Run with `npm run fetch-photos`.

## IndexNow

The key file lives in `public/<key>.txt`. `.github/workflows/indexnow.yml` runs on push to main and on manual dispatch, waits 90 seconds for the Cloudflare Pages deploy, builds, and submits only new or modified URLs via `scripts/submit-indexnow.mjs`. Set the repository variable `PUBLIC_ACTIVE_WAVE` to match the Cloudflare Pages environment so the sitemap comparison is like for like.
