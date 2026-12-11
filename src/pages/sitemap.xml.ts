import { DADOS } from '../lib/site.mjs';
export function GET() {
  const paginas = ['', ...DADOS.ambientes.map((a) => a.arquivo), 'projeto-3d.html', 'explorar-3d.html', 'monte-seu-projeto.html'];
  const urls = paginas.map((p) => `  <url><loc>${DADOS.url}/${p}</loc></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
}
