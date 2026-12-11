// Site estático: cada página vira um .html em dist/ (mesmos endereços de antes: cozinhas.html etc.).
// A CSP de scripts é gerada pelo Astro (meta com hashes); o header do vercel.json cuida do resto.
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Arruma o HTML final: tira espaço no fim das linhas (trechos condicionais) e ajusta o que as ilhas React geram.
const semEspacoNoFim = {
  name: 'sem-espaco-no-fim',
  hooks: {
    'astro:build:done': ({ dir }) => {
      const pasta = fileURLToPath(dir);
      for (const f of readdirSync(pasta).filter((n) => n.endsWith('.html'))) {
        const caminho = `${pasta}/${f}`;
        let html = readFileSync(caminho, 'utf8').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
        // ilhas React: tags vazias no estilo HTML (<img>, não <img/>) e o <style> das ilhas no <head>
        html = html.replace(/<(img|link|meta|source|br|hr|input)(\b[^>]*?)\s*\/>/g, '<$1$2>');
        const estilos = [];
        html = html.replace(/<body>[\s\S]*<\/body>/, (corpo) => corpo.replace(/<style>[\s\S]*?<\/style>/g, (m) => { estilos.push(m); return ''; }));
        if (estilos.length) html = html.replace('</head>', `${estilos.join('')}\n</head>`);
        writeFileSync(caminho, html);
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
