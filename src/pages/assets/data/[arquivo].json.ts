// assets/data/*.json servidos ao navegador: cópias de src/dados e o catálogo de fotos (quiz e galeria).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, DADOS, IMG, descricaoFoto, cor } from '../../../lib/site.mjs';
const ler = (n) => readFileSync(join(RAIZ, 'src/dados', n), 'utf8');
export function getStaticPaths() { return ['fotos', 'acabamentos', 'modulos'].map((arquivo) => ({ params: { arquivo } })); }
export async function GET({ params }) {
  if (params.arquivo !== 'fotos') return new Response(ler(`${params.arquivo}.json`));
  const estilos = JSON.parse(ler('estilos.json'));
  const fotos = [];
  for (const a of DADOS.ambientes) for (const [i, n] of a.fotos.entries()) {
    const c = `${a.pasta}/${n}`;
    fotos.push({ id: c, ambiente: a.pasta, nome_ambiente: a.menu, pagina: a.arquivo, src: `${IMG}/${c}.webp`, src800: `${IMG}/${c}-800.webp`,
      alt: descricaoFoto(a, i, n), cor: await cor(c), estilos: estilos[c] ?? [] });
  }
  return new Response(JSON.stringify(fotos, null, 1) + '\n');
}
