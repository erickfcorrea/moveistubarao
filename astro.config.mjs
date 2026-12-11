// Site estático: cada página vira um .html em dist/ (mesmos endereços de antes: cozinhas.html etc.).
// A CSP de scripts é gerada pelo Astro (meta com hashes); o header do vercel.json cuida do resto.
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  site: 'https://moveistubarao.vercel.app',
  output: 'static',
  build: { format: 'file', assets: 'assets/astro' },
  trailingSlash: 'never',
  integrations: [react()],
  markdown: { syntaxHighlight: false },
  security: {
    csp: {
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }] },
    },
  },
  vite: { build: { assetsInlineLimit: 0 } },
});
