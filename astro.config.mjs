import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Wave gating mirrors src/config/rollout.ts so the sitemap only lists
// URLs that are actually built for the active wave.
const ACTIVE_WAVE = Math.min(4, Math.max(1, Number(process.env.PUBLIC_ACTIVE_WAVE || 1)));

// Slugs are wave-tagged in the data files. The sitemap filter below keeps
// every built URL (Astro only builds active-wave pages via getStaticPaths)
// and stamps an ISO lastmod on each entry.
export default defineConfig({
  site: 'https://menupriceinsights.com',
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      serialize(item) {
        item.lastmod = new Date().toISOString();
        return item;
      },
      filter(page) {
        // Never list utility endpoints or anything outside the active build.
        if (page.includes('/llms.txt')) return false;
        return true;
      },
    }),
  ],
  build: {
    format: 'directory',
  },
});

export { ACTIVE_WAVE };
