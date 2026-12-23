import { DADOS, PRODUTOS, IMG } from '../lib/site.mjs';
export function GET() {
  // As fotos entram junto da página de cada ambiente, para aparecerem na busca de imagens
  const ambientes = DADOS.ambientes.map((a) => ({ p: a.arquivo, fotos: a.fotos.map((n) => `${DADOS.url}/${IMG}/${a.pasta}/${n}.webp`) }));
  const paginas = [{ p: '', fotos: [] }, ...ambientes, ...[...PRODUTOS.map((p) => p.arquivo), 'guia-moveis-planejados.html', 'projeto-3d.html', 'explorar-3d.html', 'monte-seu-projeto.html'].map((p) => ({ p, fotos: [] }))];
  const urls = paginas.map(({ p, fotos }) => `  <url><loc>${DADOS.url}/${p}</loc>${fotos.map((f) => `<image:image><image:loc>${f}</image:loc></image:image>`).join('')}</url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>\n`);
}
