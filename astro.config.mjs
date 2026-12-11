// Site estático: cada página vira um .html em dist/ (mesmos endereços de antes: cozinhas.html etc.).
// A CSP de scripts é gerada pelo Astro (meta com hashes); o header do vercel.json cuida do resto.
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Trechos condicionais ({x && ...}) deixam linhas só com espaços; tira espaço no fim das linhas do HTML final.
const semEspacoNoFim = {
  name: 'sem-espaco-no-fim',
  hooks: {
    'astro:build:done': ({ dir }) => {
      const pasta = fileURLToPath(dir);
      for (const f of readdirSync(pasta).filter((n) => n.endsWith('.html'))) {
        const caminho = `${pasta}/${f}`;
        writeFileSync(caminho, readFileSync(caminho, 'utf8').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n'));
      }
    },
  },
};

export default defineConfig({
  site: 'https://moveistubarao.vercel.app',
  output: 'static',
  build: { format: 'file', assets: 'assets/astro' },
  trailingSlash: 'never',
  compressHTML: false, // espaços entre elementos aparecem na tela (ex.: entre botões lado a lado)
  integrations: [react(), semEspacoNoFim],
  markdown: { syntaxHighlight: false },
  security: {
    csp: {
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }] },
    },
  },
  vite: { build: { assetsInlineLimit: 0 } },
});
