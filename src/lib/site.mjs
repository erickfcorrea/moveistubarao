// Dados e utilidades compartilhadas pelas páginas (antes em scripts/build.py).
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { runInThisContext } from 'node:vm';
import { medidas, recorteRetrato, imagemOg, corMedia } from './imagens.mjs';

// o build do Astro roda a partir da raiz do projeto (o código empacotado fica em dist/, então import.meta.url não serve)
export const RAIZ = process.cwd();
const ler = (rel) => readFileSync(join(RAIZ, rel), 'utf8');
export const DADOS = JSON.parse(ler('src/dados/site.json'));
export const C = DADOS.contato;
export const DESCRICOES = JSON.parse(ler('src/dados/descricoes.json'));
export const IMG = 'assets/img';
/** Textos de cada ambiente: título para a busca, resumo, explicação e fotos de exemplo. */
export const TEXTOS = JSON.parse(ler('src/dados/textos.json'));
/** Páginas de um móvel só (guarda-roupa, painel de TV...), com fotos que também estão na página do ambiente. */
export const PRODUTOS = JSON.parse(ler('src/dados/produtos.json'));
export const TOTAL_FOTOS = DADOS.ambientes.reduce((n, a) => n + a.fotos.length, 0);
export const NOMES_MDF = new Intl.ListFormat('pt-BR').format(JSON.parse(ler('src/dados/acabamentos.json')).mdf.map((m) => m.nome));

/** Endereço com hash do conteúdo (CRLF normalizado, igual no Windows e no CI). */
export function versao(caminho) {
  const bytes = readFileSync(join(RAIZ, 'public', caminho)).toString('latin1').replace(/\r\n/g, '\n');
  return `${caminho}?v=${createHash('sha256').update(Buffer.from(bytes, 'latin1')).digest('hex').slice(0, 10)}`;
}

const svg = (corpo, preenchido = false) => `<svg viewBox="0 0 24 24" ${preenchido ? 'fill="currentColor"'
  : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${corpo}</svg>`;
export const ICONE = {
  email: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  telefone: svg('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
  local: svg('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  instagram: svg('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/>'),
  facebook: svg('<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8.5a.5.5 0 0 1 .5-.5z"/>'),
  whatsapp: svg('<path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.98L2 22l5.17-1.5A9.95 9.95 0 1 0 12.04 2zm0 18.13a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3.07.9.92-2.99-.2-.31a8.2 8.2 0 1 1 6.85 3.73zm4.5-6.14c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.55.12-.17.25-.64.8-.78.97-.14.16-.29.18-.53.06a6.7 6.7 0 0 1-3.34-2.92c-.25-.43.25-.4.72-1.34.08-.16.04-.3-.02-.42-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47a.9.9 0 0 0-.65.3 2.74 2.74 0 0 0-.86 2.04 4.76 4.76 0 0 0 1 2.53 10.9 10.9 0 0 0 4.17 3.68c1.55.67 2.16.73 2.93.61.47-.07 1.46-.6 1.66-1.17.2-.58.2-1.07.15-1.17-.06-.1-.22-.16-.47-.28z"/>', true),
};

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
export const descricaoFoto = (a, i, nome) => DESCRICOES[`${a.pasta}/${nome}`] ?? `${a.alt} ${i + 1}`;
export const cor = (caminho) => corMedia(RAIZ, caminho);
export const og = (caminho) => imagemOg(RAIZ, caminho);
export const retrato = (caminho) => recorteRetrato(RAIZ, caminho);
export const tamanhos = (caminho) => medidas(RAIZ, caminho);
export const existe = (rel) => existsSync(join(RAIZ, rel));

// O mesmo arquivo roda no navegador, como script comum: ele define globalThis.mosaico.
runInThisContext(ler('public/assets/js/mosaico.js'));
/** Quanto cada foto ocupa no mosaico com 2, 3 e 4 colunas: [[colunas, linhas], ...] para cada caso. */
export async function vaosDoMosaico(caminhos) {
  const medidasFotos = await Promise.all(caminhos.map((c) => tamanhos(c)));
  const proporcoes = medidasFotos.map(({ w, h }) => w / h);
  return [2, 3, 4].map((cols) => globalThis.mosaico(proporcoes, cols));
}

/** <link>/<script> versionados dos módulos que existirem em public/assets/css|js/<nome>. */
const MODULOS_ES = new Set(['explorar3d', 'monte', 'projeto']);
export function recursos(...modulos) {
  const tags = [];
  for (const m of modulos) {
    if (existe(`public/assets/css/${m}.css`)) tags.push(`<link rel="stylesheet" href="${versao(`assets/css/${m}.css`)}">`);
    if (existe(`public/assets/js/${m}.js`)) tags.push(`<script${MODULOS_ES.has(m) ? ' type="module"' : ' defer'} src="${versao(`assets/js/${m}.js`)}"></script>`);
  }
  return tags.join('\n');
}

/** Parcial HTML de src/partials com os marcadores {{CHAVE}} trocados. */
export function parcial(nome, campos = {}) {
  const arq = join(RAIZ, 'src/partials', `${nome}.html`);
  if (!existsSync(arq)) return '';
  const numero = C.telefone_link.replace(/^\+/, '');
  // whatsapp_editor_teste (site.json) desvia só os envios do editor 3D; apague a linha para voltar ao número da empresa
  const globais = { TUTORIAL_VIDEO: versao('assets/video/tutorial-monte.mp4'), TUTORIAL_CAPA: versao('assets/video/tutorial-monte.webp'), WHATSAPP_NUMERO: numero, WHATSAPP_EDITOR: C.whatsapp_editor_teste || numero, WHATSAPP_URL: C.whatsapp, INSTAGRAM_URL: C.instagram,
    TELEFONE: C.telefone, SITE_URL: DADOS.url, SITE_NOME: esc(DADOS.nome) };
  let texto = readFileSync(arq, 'utf8');
  for (const [k, v] of Object.entries({ ...globais, ...campos })) texto = texto.split(`{{${k}}}`).join(v);
  return texto;
}

const jsonLd = (d) => JSON.stringify(d).replace(/<\//g, '<\\/');
/** Quem é a empresa, onde fica e o que faz, no formato que o Google e outros buscadores leem. */
export function dadosEstruturados() {
  const e = DADOS.empresa, site = `${DADOS.url}/`;
  return jsonLd({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'FurnitureStore', '@id': `${site}#empresa`, name: DADOS.nome, description: DADOS.descricao, url: site,
        image: `${DADOS.url}/${IMG}/marca/og.jpg`, logo: `${DADOS.url}/${IMG}/marca/logo.png`, telephone: C.telefone_link, email: C.email,
        address: { '@type': 'PostalAddress', ...e.endereco, addressCountry: 'BR' }, geo: { '@type': 'GeoCoordinates', ...e.geo },
        areaServed: e.area_atendida, hasMap: C.mapa, sameAs: [C.instagram, C.facebook],
        makesOffer: DADOS.ambientes.map((a) => ({
          '@type': 'Offer', itemOffered: { '@type': 'Service', name: TEXTOS[a.pasta].nome, description: TEXTOS[a.pasta].resumo, url: site + a.arquivo },
        })),
      },
      { '@type': 'WebSite', '@id': `${site}#site`, name: DADOS.nome, url: site, inLanguage: 'pt-BR', publisher: { '@id': `${site}#empresa` } },
    ],
  });
}
/** Caminho da página para o Google: [[nome, arquivo], ...] depois de "Início". */
export const trilha = (niveis) => jsonLd({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: [['Início', ''], ...niveis].map(([name, arquivo], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${DADOS.url}/${arquivo}` })),
});

/** Padrões SVG e opções do simulador a partir de src/dados/acabamentos.json. */
export function simuladorCampos() {
  const ac = JSON.parse(ler('src/dados/acabamentos.json'));
  const ind = ' '.repeat(28);
  const padroes = [], mdf = [], pux = [];
  ac.mdf.forEach((m, i) => {
    const corpo = m.tipo === 'madeirado'
      ? `<rect width="600" height="400" fill="${m.base}"/><rect width="600" height="400" fill="${m.veio}" filter="url(#sim-grain)"/><rect width="600" height="400" fill="${m.veio}" filter="url(#sim-grain-fine)" opacity=".35"/>`
      : `<rect width="600" height="400" fill="${m.base}"/><rect width="600" height="400" fill="#000" filter="url(#sim-grain-fine)" opacity=".06"/>`;
    padroes.push(`${ind}<pattern id="sim-m-${m.id}" patternUnits="userSpaceOnUse" width="600" height="400">${corpo}</pattern>`);
    const nome = esc(m.nome);
    mdf.push(`${ind}<label class="sim-chip sim-swatch"><input type="radio" name="sim-madeira" value="${m.id}" data-nome="${nome} (${esc(m.marca)})"${i === 0 ? ' checked' : ''}><svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="url(#sim-m-${m.id})"/></svg><span>${nome}<small>${esc(m.marca)}</small></span></label>`);
  });
  ac.puxadores.forEach((x, i) => pux.push(`${ind}<label class="sim-chip sim-chip-text"><input type="radio" name="sim-puxador" value="${x.id}" data-nome="${esc(x.frase)}"${i === 0 ? ' checked' : ''}><span>${esc(x.nome)}</span></label>`));
  return { SIM_PADROES: padroes.join('\n'), SIM_MDF: mdf.join('\n'), SIM_PUXADORES: pux.join('\n') };
}

export const ORDEM_3D = ['cozinha', 'sala', 'quarto', 'banheiro', 'lavanderia', 'area_gourmet'];

/** <img> responsivo com srcset 480/800/1600 e medidas reais; no banner (prioridade) usa o recorte em retrato no celular. */
export async function fotoHtml(caminho, alt, i, classe = '', prioridade = false, sizes = '(max-width: 1000px) 50vw, 33vw') {
  const grande = `${IMG}/${caminho}.webp`;
  const { w, h, w800, w480 } = await tamanhos(caminho);
  const srcset = [w480 ? `${IMG}/${caminho}-480.webp ${w480}w` : null, w800 < w ? `${IMG}/${caminho}-800.webp ${w800}w` : null, `${grande} ${w}w`].filter(Boolean).join(', ');
  const carga = prioridade ? 'fetchpriority="high"' : (i < 3 ? 'loading="eager"' : 'loading="lazy"');
  const img = `<img${classe ? ` class="${classe}"` : ''} src="${grande}" srcset="${srcset}" sizes="${prioridade ? '100vw' : sizes}" width="${w}" height="${h}" alt="${esc(alt)}" ${carga} decoding="async">`;
  return prioridade ? `<picture><source media="(max-width: 760px)" srcset="${await retrato(caminho)}">${img}</picture>` : img;
}
