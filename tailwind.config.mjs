/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      colors: {
        alabaster: '#F8FAFC',
        harbor: '#0F172A',
        crimson: { DEFAULT: '#DC2626', hover: '#B91C1C' },
        value: '#047857',
        mint: { DEFAULT: '#ECFDF5', border: '#A7F3D0' },
        amberwarm: { DEFAULT: '#B45309', bg: '#FEF3C7' },
        cardborder: '#E2E8F0',
      },
      fontFamily: {
        heading: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
