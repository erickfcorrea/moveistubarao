// Compara o site gerado pelo Astro (dist/) com uma cópia do site antigo, página por página:
// texto visível, links, imagens (src/srcset/alt/medidas), metadados, JSON-LD, scripts e estilos carregados.
// Uso: node scripts/paridade.mjs <pasta-antiga> dist
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'node-html-parser';

const [antiga, nova] = process.argv.slice(2);
const PAGINAS = ['index.html', 'cozinhas.html', 'quartos.html', 'sala.html', 'banheiros.html', 'escritorio.html', 'comercial.html',
  'projeto-3d.html', 'explorar-3d.html', 'monte-seu-projeto.html', 'projeto.html', '404.html'];
const sem = (u) => (u || '').replace(/\?v=[0-9a-f]+/g, '');
const limpo = (t) => t.replace(/\s+/g, ' ').trim();

function resumo(html) {
  const d = parse(html, { comment: false });
  d.querySelectorAll('script:not([type="application/ld+json"]), style').forEach((e) => { if (!e.getAttribute('src')) e.remove(); });
  const attrs = (sel, ...nomes) => d.querySelectorAll(sel).map((e) => nomes.map((n) => sem(e.getAttribute(n))).join('|'));
  return {
    titulo: limpo(d.querySelector('title')?.text || ''),
    meta: attrs('meta[name], meta[property]', 'name', 'property', 'content').filter((m) => !m.startsWith('|content-security')).sort(),
    links: attrs('link', 'rel', 'href', 'media', 'as').sort(),
    hrefs: attrs('a', 'href', 'target', 'rel', 'aria-label', 'class'),
    imgs: attrs('img, source', 'src', 'srcset', 'sizes', 'alt', 'width', 'height', 'loading', 'fetchpriority', 'media'),
    scripts: attrs('script[src]', 'src', 'type', 'defer'),
    jsonld: d.querySelectorAll('script[type="application/ld+json"]').map((e) => JSON.stringify(JSON.parse(e.text))),
    ids: d.querySelectorAll('[id]').map((e) => e.id),
    aria: attrs('[aria-label], [aria-controls], [aria-expanded], [role]', 'aria-label', 'aria-controls', 'aria-expanded', 'role'),
    data: d.querySelectorAll('*').flatMap((e) => Object.entries(e.attributes).filter(([k]) => k.startsWith('data-') || k === 'style').map(([k, v]) => `${e.tagName}.${k}=${sem(v)}`)),
    form: attrs('input, select, textarea, button, option, label', 'name', 'type', 'id', 'for', 'value', 'required', 'autocomplete', 'maxlength', 'placeholder'),
    texto: limpo(d.querySelector('body')?.text || ''),
  };
}

// cor de fundo enquanto a foto carrega (--ph) pode variar até 2 por canal (decodificação WebP)
const canaisPh = (v) => { const m = /--ph:#([0-9a-f]{6})/.exec(v); return m && [0, 2, 4].map((j) => parseInt(m[1].slice(j, j + 2), 16)); };
const mesmoTom = (x, y) => {
  if (x === y) return true;
  const [p, q] = [canaisPh(x), canaisPh(y)];
  return !!p && !!q && x.replace(/#[0-9a-f]{6}/, '') === y.replace(/#[0-9a-f]{6}/, '') && p.every((v, j) => Math.abs(v - q[j]) <= 2);
};
let falhas = 0;
for (const pg of PAGINAS) {
  const pn = join(nova, pg);
  if (!existsSync(pn)) { console.log(`${pg}: FALTA no site novo`); falhas++; continue; }
  const a = resumo(readFileSync(join(antiga, pg), 'utf8'));
  const n = resumo(readFileSync(pn, 'utf8'));
  for (const k of Object.keys(a)) {
    const [x, y] = [JSON.stringify(a[k]), JSON.stringify(n[k])];
    if (k === 'data' && a[k].length === n[k].length && a[k].every((v, j) => mesmoTom(v, n[k][j]))) continue;
    if (x !== y) {
      falhas++;
      const xs = [].concat(a[k]), ys = [].concat(n[k]);
      const i = xs.findIndex((v, j) => v !== ys[j]);
      console.log(`${pg} [${k}] difere no item ${i}:\n  antigo: ${String(xs[i]).slice(0, 220)}\n  novo:   ${String(ys[i]).slice(0, 220)}`);
    }
  }
}
for (const extra of ['sitemap.xml', 'robots.txt', 'site.webmanifest', 'assets/data/acabamentos.json', 'assets/data/modulos.json']) {
  const pn = join(nova, extra);
  const igual = existsSync(pn) && readFileSync(pn, 'utf8').replace(/\r\n/g, '\n') === readFileSync(join(antiga, extra), 'utf8').replace(/\r\n/g, '\n');
  if (!igual) { console.log(`${extra}: difere ou falta`); falhas++; }
}
const fa = JSON.parse(readFileSync(join(antiga, 'assets/data/fotos.json'), 'utf8'));
const fn = existsSync(join(nova, 'assets/data/fotos.json')) ? JSON.parse(readFileSync(join(nova, 'assets/data/fotos.json'), 'utf8')) : [];
const canais = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const fotosOk = fa.length === fn.length && fa.every((f, i) => {
  const { cor, ...r } = f; const { cor: c2, ...r2 } = fn[i] || {};
  return JSON.stringify(r) === JSON.stringify(r2) && canais(cor).every((v, j) => Math.abs(v - canais(c2)[j]) <= 2);
});
if (!fotosOk) { console.log('assets/data/fotos.json: difere'); falhas++; }
console.log(falhas ? `${falhas} diferença(s)` : 'Paridade OK');
process.exit(falhas ? 1 : 0);
