// @ts-check
import { defineConfig } from 'astro/config';
import remarkGfm from 'remark-gfm';
import { remarkBookContent } from './src/lib/remark-book-content.js';

// https://astro.build/config
export default defineConfig({
  markdown: {
    remarkPlugins: [remarkGfm, remarkBookContent],
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      defaultColor: false,
    },
  },
});
