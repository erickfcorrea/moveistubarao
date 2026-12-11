// Gera as versões derivadas de todas as fotos do site (rode depois de trocar/adicionar fotos):
//   npm run imagens
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gerarDerivadas, recorteRetrato, imagemOg } from '../src/lib/imagens.mjs';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const site = JSON.parse(readFileSync(`${raiz}/src/dados/site.json`, 'utf8'));
for (const a of site.ambientes) {
  for (const n of a.fotos) await gerarDerivadas(raiz, `${a.pasta}/${n}`);
  await imagemOg(raiz, `${a.pasta}/${a.fotos[0]}`);
}
await imagemOg(raiz, '3d/cozinha-render');
console.log('Imagens em dia.');
