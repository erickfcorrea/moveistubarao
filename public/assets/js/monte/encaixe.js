// O que combina com cada cômodo e como as coisas se encaixam: cooktop e cuba em cima do balcão,
// forno no vão da torre, TV na frente do painel, cadeira em volta da mesa. Módulo puro (sem DOM).
//
// Quem se apoia não guarda de quem depende: isso é descoberto pela posição (`suporteDe`). Assim o
// projeto salvo continua simples, e mudar o balcão leva junto o que está em cima dele.

import { caixaPlanta, criarMovel, limitarMovel, livreEm, acomodarVizinhos } from './modelo.js';
import { pecasDe, areaDasFrentes, mudarAltura } from './frentes.js';

const PERTO = 0.02; // tolerância para reconhecer que uma coisa está encaixada na outra
const AFASTA = 0.06; // aparelhos ficam a 6 cm da parede, no fundo do tampo
const MIN_RESTO = 0.12; // menor parte que sobra ao abrir um vão na torre
const GAVETA_MAX = 0.35;

const arred = (v) => Math.round(v * 1000) / 1000;
const limitar = (v, min, max) => Math.min(Math.max(min, max), Math.max(min, v));
const copiar = (o) => JSON.parse(JSON.stringify(o));
const defDe = (m, catalogo) => catalogo.modulos[m.tipo] ?? {};

// ---------- cômodos ----------

const PELO_NOME = [
  ['cozinha', /cozinha|copa|gourmet/i], ['lavanderia', /lavander|servi[cç]o/i],
  ['banheiro', /banh|lavabo/i], ['escritorio', /escrit|home ?office|estudo/i],
  ['quarto', /quarto|su[ií]te|dormit/i], ['sala', /sala|estar|jantar|living/i],
];
// Tipo escolhido pela pessoa ou, sem escolha, o que o nome do cômodo indica (null: não dá para saber).
export function tipoDoComodo(comodo) {
  return comodo.tipo ?? PELO_NOME.find(([, re]) => re.test(comodo.nome ?? ''))?.[0] ?? null;
}

// Itens do catálogo separados por grupo; sem tipo, vem tudo.
export function itensDoComodo(catalogo, tipo) {
  const itens = Object.entries(catalogo.modulos).filter(([, d]) => !tipo || d.ambientes.includes(tipo));
  return Object.entries(catalogo.grupos)
    .map(([id, nome]) => ({ id, nome, itens: itens.filter(([, d]) => d.grupo === id) }))
    .filter((g) => g.itens.length);
}

// ---------- busca ----------

const semAcento = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Itens do catálogo todo cujo nome (ou apelido) tem todas as palavras digitadas: primeiro os do cômodo.
export function buscarItens(catalogo, texto, tipo = null) {
  const palavras = semAcento(texto).split(' ').filter(Boolean).map((p) => (p.length > 3 ? p.replace(/s$/, '') : p));
  if (!palavras.length) return [];
  const pontos = ([, d]) => {
    const nome = semAcento(d.nome);
    const comeca = nome.startsWith(palavras[0]) ? 0 : palavras.every((p) => ` ${nome}`.includes(` ${p}`)) ? 1 : 2;
    return comeca * 2 + (!tipo || d.ambientes.includes(tipo) ? 0 : 1);
  };
  return Object.entries(catalogo.modulos)
    .filter(([, d]) => { const alvo = ` ${semAcento(`${d.nome} ${d.busca ?? ''}`)}`; return palavras.every((p) => alvo.includes(` ${p}`)); })
    .sort((a, b) => pontos(a) - pontos(b));
}

// ---------- espaço livre ----------

// Trechos livres ao longo de uma parede para um móvel com a altura e a profundidade de `m`.
// `posicao` corre como a do móvel: do fundo ou da esquerda da planta.
export function trechosLivres(comodo, m, parede, catalogo) {
  const deitada = parede % 2 === 0;
  const comp = deitada ? comodo.largura : comodo.profundidade;
  const faixa = { ...m, parede, posicao: 0, largura: comp, rotacao: parede * 90, recuo: undefined };
  const ocupa = (c) => {
    const cx = c.moveis[0] ? caixaPlanta(c.moveis[0], comodo) : { x0: c.obstaculos[0].x, x1: c.obstaculos[0].x + c.obstaculos[0].largura, z0: c.obstaculos[0].y, z1: c.obstaculos[0].y + c.obstaculos[0].profundidade };
    return livreEm(c, faixa, catalogo) ? [] : [deitada ? [cx.x0, cx.x1] : [cx.z0, cx.z1]];
  };
  const cheios = [
    ...comodo.moveis.filter((o) => o.id !== m.id).flatMap((o) => ocupa({ ...comodo, moveis: [o], obstaculos: [] })),
    ...(comodo.obstaculos ?? []).flatMap((o) => ocupa({ ...comodo, moveis: [], obstaculos: [o] })),
  ].sort((a, b) => a[0] - b[0]);
  const livres = [];
  let ate = 0;
  for (const [a, b] of [...cheios, [comp, comp]]) {
    if (a - ate > 0.005) livres.push({ posicao: arred(ate), largura: arred(a - ate) });
    ate = Math.max(ate, b);
  }
  return { comp, livres, cheios };
}

// Maior trecho livre no chão, junto de cada parede, para um móvel de 60 cm de profundidade.
export function espacoNasParedes(comodo, catalogo) {
  const m = { ...criarMovel('balcao', catalogo), profundidade: 0.6 };
  return [0, 1, 2, 3].map((p) => Math.max(0, ...trechosLivres(comodo, m, p, catalogo).livres.map((l) => l.largura)));
}

// Dá para pôr este item no cômodo, nem que seja mais estreito, sem bater em nada?
export function cabeNoComodo(comodo, tipo, catalogo) {
  const r = acrescentar(comodo, tipo, catalogo);
  const c = { ...comodo, moveis: r.moveis };
  const antes = new Set(comodo.moveis.map((m) => m.id));
  return r.moveis.filter((m) => !antes.has(m.id)).every((m) => dentroDoComodo(m, comodo) && livreEm(c, m, catalogo));
}

// ---------- coordenadas do móvel ----------
// u corre na largura do móvel (da esquerda de quem olha de frente) e v do fundo para a frente.

const giroDe = (m) => (m.parede === null || m.parede === undefined ? m.rotacao ?? 0 : m.parede * 90);

function paraLocal(base, comodo, x, z) {
  const c = caixaPlanta(base, comodo);
  switch (giroDe(base)) {
    case 90: return { u: z - c.z0, v: c.x1 - x };
    case 180: return { u: c.x1 - x, v: c.z1 - z };
    case 270: return { u: c.z1 - z, v: x - c.x0 };
    default: return { u: x - c.x0, v: z - c.z0 };
  }
}
function doLocal(base, comodo, u, v) {
  const c = caixaPlanta(base, comodo);
  switch (giroDe(base)) {
    case 90: return { x: c.x1 - v, z: c.z0 + u };
    case 180: return { x: c.x1 - u, z: c.z1 - v };
    case 270: return { x: c.x0 + v, z: c.z1 - u };
    default: return { x: c.x0 + u, z: c.z0 + v };
  }
}
const centroDe = (m, comodo) => {
  const c = caixaPlanta(m, comodo);
  return { x: (c.x0 + c.x1) / 2, z: (c.z0 + c.z1) / 2 };
};
const localDe = (base, comodo, m) => {
  const p = centroDe(m, comodo);
  return paraLocal(base, comodo, p.x, p.z);
};

// Põe `m` com o centro em (u, v) de `base`, virado para o mesmo lado (mais `giro` graus).
function porEm(base, comodo, m, u, v, giro = 0) {
  const p = doLocal(base, comodo, u, v);
  const n = { ...m };
  if (base.parede !== null && !giro) {
    const aoLongo = base.parede % 2 === 0 ? p.x : p.z;
    n.parede = base.parede;
    n.rotacao = base.parede * 90;
    n.posicao = arred(Math.max(0, aoLongo - m.largura / 2));
    n.recuo = arred(Math.max(0, (base.recuo ?? 0) + v - m.profundidade / 2));
    if (!n.recuo) delete n.recuo;
    delete n.x;
    delete n.z;
    return n;
  }
  n.parede = null;
  n.posicao = 0;
  n.rotacao = (giroDe(base) + giro) % 360;
  delete n.recuo;
  const deitado = n.rotacao % 180 !== 0;
  n.x = arred(p.x - (deitado ? m.profundidade : m.largura) / 2);
  n.z = arred(p.z - (deitado ? m.largura : m.profundidade) / 2);
  return n;
}

// ---------- quem está apoiado em quem ----------

const topoDe = (m) => m.elevacao + m.altura;
export const ehEncaixado = (m, catalogo) => Boolean(defDe(m, catalogo).apoia || defDe(m, catalogo).embute);

const vaosDe = (torre, catalogo) => pecasDe(torre, catalogo).filter((p) => p.tipo === 'nicho');
const aceita = (base, m, catalogo) => {
  const d = defDe(m, catalogo);
  if (d.apoia) return d.apoia.em.includes(base.tipo);
  if (d.embute) return base.tipo === 'torre';
  return Boolean(d.pendura?.includes(base.tipo));
};

export function suporteDe(m, comodo, catalogo) {
  const d = defDe(m, catalogo);
  if (!d.apoia && !d.embute && !d.pendura) return null;
  return comodo.moveis.find((b) => {
    if (b.id === m.id || !aceita(b, m, catalogo)) return false;
    const { u, v } = localDe(b, comodo, m);
    if (u < -PERTO || u > b.largura + PERTO) return false;
    if (d.pendura) return b.parede !== null && b.parede === m.parede && Math.abs((m.recuo ?? 0) - b.profundidade) < PERTO;
    if (v < -PERTO || v > b.profundidade + PERTO) return false;
    if (d.apoia) return Math.abs(m.elevacao + (d.apoia.afunda ?? 0) - topoDe(b)) < PERTO;
    return vaosDe(b, catalogo).some((p) => u > p.x && u < p.x + p.largura
      && Math.abs(b.elevacao + p.y - m.elevacao) < PERTO && p.altura > m.altura - PERTO);
  }) ?? null;
}
export const apoiadosEm = (base, comodo, catalogo) => comodo.moveis.filter((m) => suporteDe(m, comodo, catalogo)?.id === base.id);

// Recortes no tampo para as cubas, em medidas locais do móvel.
export function furosDe(base, comodo, catalogo) {
  return comodo.moveis.filter((m) => defDe(m, catalogo).apoia?.afunda && aceita(base, m, catalogo) && suporteDe(m, comodo, catalogo)?.id === base.id)
    .map((m) => {
      const { u, v } = localDe(base, comodo, m);
      return { x0: arred(u - m.largura / 2 + 0.02), x1: arred(u + m.largura / 2 - 0.02), z0: arred(v - m.profundidade / 2 + 0.02), z1: arred(v + m.profundidade / 2 - 0.02) };
    });
}

// ---------- em cima do balcão ----------

const fundoIdeal = (base, m) => Math.min(base.profundidade / 2, m.profundidade / 2 + AFASTA);

function apoiarEm(base, comodo, m, catalogo, u, v = fundoIdeal(base, m)) {
  const n = porEm(base, comodo, m,
    base.largura < m.largura ? base.largura / 2 : limitar(u, m.largura / 2, base.largura - m.largura / 2),
    base.profundidade < m.profundidade ? base.profundidade / 2 : limitar(v, m.profundidade / 2, base.profundidade - m.profundidade / 2));
  n.elevacao = arred(topoDe(base) - (defDe(m, catalogo).apoia.afunda ?? 0));
  return n;
}

// Lugar livre em cima do móvel: no meio, se der; senão, o mais perto do meio. null: não cabe.
function vagaEm(base, comodo, m, catalogo) {
  if (m.largura > base.largura + 1e-6 || m.profundidade > base.profundidade + PERTO) return null;
  const outros = apoiadosEm(base, comodo, catalogo).filter((o) => o.id !== m.id)
    .map((o) => ({ u: localDe(base, comodo, o).u, l: o.largura }));
  const meio = base.largura / 2;
  const cand = [meio, m.largura / 2, base.largura - m.largura / 2, ...outros.flatMap((o) => [o.u - (o.l + m.largura) / 2, o.u + (o.l + m.largura) / 2])]
    .filter((u) => u >= m.largura / 2 - 1e-6 && u <= base.largura - m.largura / 2 + 1e-6)
    .sort((a, b) => Math.abs(a - meio) - Math.abs(b - meio));
  return cand.find((u) => outros.every((o) => Math.abs(o.u - u) >= (o.l + m.largura) / 2 - 1e-6)
    && livreEm(comodo, apoiarEm(base, comodo, m, catalogo, u), catalogo)) ?? null;
}

// ---------- dentro da torre ----------

function embutirEm(torre, comodo, m, vao) {
  const n = porEm(torre, comodo, m, vao.x + vao.largura / 2, torre.profundidade - m.profundidade / 2);
  n.elevacao = arred(torre.elevacao + vao.y);
  return n;
}

// Abre na torre um vão do tamanho do aparelho, sem mexer nos vãos já ocupados.
function abrirVao(torre, comodo, m, catalogo) {
  if (m.profundidade > torre.profundidade + 1e-6) return null;
  const dentro = apoiadosEm(torre, comodo, catalogo);
  const ocupada = (p) => dentro.some((o) => o.id !== m.id && o.elevacao < torre.elevacao + p.y + p.altura - PERTO && torre.elevacao + p.y < topoDe(o) - PERTO);
  const ideal = defDe(m, catalogo).elevacao[0];
  const resto = (p) => p.altura - m.altura;
  const p = pecasDe(torre, catalogo)
    .filter((q) => !ocupada(q) && q.largura >= m.largura - PERTO && resto(q) >= -1e-6 && (q.tipo === 'nicho' || resto(q) < 0.005 || resto(q) >= MIN_RESTO))
    .sort((a, b) => (b.tipo === 'nicho') - (a.tipo === 'nicho') || Math.abs(a.y - ideal) - Math.abs(b.y - ideal))[0];
  if (!p) return null;
  let n = copiar(torre);
  const util = areaDasFrentes(torre, catalogo).altura;
  const sobra = resto(p);
  let i = p.i;
  if (p.tipo === 'nicho' && sobra < MIN_RESTO) {
    n = mudarAltura(n, p.c, i, m.altura, catalogo);
  } else if (sobra >= MIN_RESTO) {
    const vao = { tipo: 'nicho', altura: m.altura / util, abre: 'baixo' };
    const tipo = p.tipo === 'porta' && sobra <= GAVETA_MAX ? 'gaveta' : p.tipo;
    const outra = { tipo, altura: sobra / util, abre: tipo === 'gaveta' ? 'baixo' : p.abre };
    const embaixo = p.y < ideal; // o que sobra fica embaixo, e o aparelho na altura das mãos
    n.colunas[p.c].frentes.splice(i, 1, ...(embaixo ? [outra, vao] : [vao, outra]));
    if (embaixo) i += 1;
  } else {
    n.colunas[p.c].frentes[i] = { tipo: 'nicho', altura: p.altura / util, abre: 'baixo' };
  }
  n = limitarMovel(n, catalogo, comodo).movel;
  const vao = pecasDe(n, catalogo).find((q) => q.c === p.c && q.i === i);
  return vao?.tipo === 'nicho' ? { torre: n, vao } : null;
}

// ---------- item novo ----------

// Lugar para um móvel: o primeiro vão livre nas paredes (fundo, esquerda, direita, frente), sem
// bater em móveis, portas e janelas. Os soltos vão para o meio do cômodo.
export const lugarParaNovo = (comodo, movel, catalogo) => acharLugar(comodo, movel, catalogo)
  ?? (movel.tipo === 'ilha' || catalogo?.modulos[movel.tipo].solto
    ? { parede: null, x: arred(Math.max(0, comodo.largura - movel.largura) / 2), z: arred(Math.max(0, comodo.profundidade - movel.profundidade) / 2) }
    : { parede: 0, posicao: 0 });

// O mesmo, mas null quando não há lugar livre.
function acharLugar(comodo, movel, catalogo) {
  const def = catalogo?.modulos[movel.tipo];
  const cabe = (lugar) => livreEm(comodo, { ...movel, rotacao: 0, ...lugar }, catalogo);
  if (movel.tipo === 'ilha' || def?.solto) {
    const maxX = Math.max(0, comodo.largura - movel.largura);
    const maxZ = Math.max(0, comodo.profundidade - movel.profundidade);
    const meio = { parede: null, x: arred(maxX / 2), z: arred(maxZ / 2) };
    if (cabe(meio)) return meio;
    const pontos = [];
    for (let i = 0; i <= 8; i += 1) for (let j = 0; j <= 8; j += 1) pontos.push({ parede: null, x: arred((maxX * i) / 8), z: arred((maxZ * j) / 8) });
    const longe = (p) => Math.hypot(p.x - meio.x, p.z - meio.z);
    return pontos.sort((a, b) => longe(a) - longe(b)).find(cabe) ?? null;
  }
  const noMeio = def && ['mobilia', 'decoracao'].includes(def.grupo);
  for (const parede of [0, 3, 1, 2]) {
    const deitada = parede % 2 === 0;
    const max = (deitada ? comodo.largura : comodo.profundidade) - movel.largura;
    if (max < -1e-9) continue;
    const bordas = [
      ...comodo.moveis.map((m) => caixaPlanta(m, comodo)),
      ...(comodo.obstaculos ?? []).map((o) => ({ x0: o.x, x1: o.x + o.largura, z0: o.y, z1: o.y + o.profundidade })),
    ].flatMap((c) => (deitada ? [c.x1, c.x0 - movel.largura] : [c.z1, c.z0 - movel.largura]));
    const cand = [...new Set([0, ...bordas, max].map(arred))].filter((p) => p >= 0 && p <= max + 1e-9).sort((a, b) => a - b);
    if (noMeio) cand.unshift(arred(max / 2));
    const posicao = cand.find((p) => cabe({ parede, posicao: p }));
    if (posicao !== undefined) return { parede, posicao };
  }
  return null;
}

// Sem lugar na largura normal: usa o maior trecho livre, se o item puder ser estreito assim.
function estreitar(m, comodo, catalogo) {
  const def = catalogo.modulos[m.tipo];
  if (m.tipo === 'ilha' || def.solto || def.grupo !== 'planejado') return null;
  const [, min, max] = def.largura;
  const vao = [0, 3, 1, 2].flatMap((parede) => trechosLivres(comodo, m, parede, catalogo).livres.map((l) => ({ ...l, parede })))
    .sort((a, b) => b.largura - a.largura)[0];
  if (!vao || vao.largura < min) return null;
  return { ...m, parede: vao.parede, posicao: vao.posicao, largura: Math.min(max, Math.floor(vao.largura * 100 + 1e-6) / 100) };
}

// Lugares em volta da mesa, já virados para ela.
function lugaresEmVolta(mesa, m, comodo) {
  const entra = m.profundidade * 0.35; // o assento entra um pouco embaixo do tampo
  const lado = (comprimento) => {
    const n = Math.max(1, Math.floor(comprimento / (m.largura + 0.1)));
    return Array.from({ length: n }, (_, i) => (comprimento * (i + 0.5)) / n);
  };
  const fora = m.profundidade / 2 - entra;
  const { largura: L, profundidade: P } = mesa;
  const frente = lado(L).map((u) => porEm(mesa, comodo, m, u, P + fora, 180));
  if (mesa.parede !== null || mesa.tipo === 'escrivaninha') return frente;
  return [...frente, ...lado(L).map((u) => porEm(mesa, comodo, m, u, -fora, 360)),
    ...(mesa.tipo === 'ilha' ? [] : [porEm(mesa, comodo, m, L + fora, P / 2, 90), porEm(mesa, comodo, m, -fora, P / 2, 270)])];
}
const dentroDoComodo = (m, comodo) => {
  const c = caixaPlanta(m, comodo);
  return c.x0 >= 0 && c.z0 >= 0 && c.x1 <= comodo.largura && c.z1 <= comodo.profundidade;
};

function lugarEspecial(m, comodo, catalogo) {
  const d = defDe(m, catalogo);
  if (d.pendura) {
    const painel = comodo.moveis.find((b) => aceita(b, m, catalogo) && b.parede !== null && b.largura >= m.largura && !apoiadosEm(b, comodo, catalogo).length);
    if (painel) return porEm(painel, comodo, m, painel.largura / 2, painel.profundidade + m.profundidade / 2);
  }
  for (const alvo of d.sobre ? comodo.moveis.filter((b) => d.sobre.includes(b.tipo)) : []) {
    // encosta na parede do móvel que está embaixo, mesmo que ele esteja afastado dela
    const n = porEm(alvo, comodo, m, alvo.largura / 2, m.profundidade / 2 - (alvo.recuo ?? 0));
    if (livreEm(comodo, n, catalogo)) return n;
  }
  for (const mesa of d.junto ? comodo.moveis.filter((b) => d.junto.includes(b.tipo)) : []) {
    const n = lugaresEmVolta(mesa, m, comodo).find((x) => dentroDoComodo(x, comodo) && livreEm(comodo, x, catalogo));
    if (n) return n;
  }
  const vista = d.olha && comodo.moveis.find((b) => d.olha.includes(b.tipo) && b.parede !== null);
  if (vista) {
    const comp = vista.parede % 2 === 0 ? comodo.largura : comodo.profundidade;
    const c = centroDe(vista, comodo);
    const posicao = arred(limitar((vista.parede % 2 === 0 ? c.x : c.z) - m.largura / 2, 0, comp - m.largura));
    const n = { ...m, parede: (vista.parede + 2) % 4, posicao };
    if (m.largura <= comp && livreEm(comodo, n, catalogo)) return n;
  }
  const janela = m.tipo === 'cortina' && (comodo.obstaculos ?? []).find((o) => o.tipo === 'janela' && [0, 1, 2, 3].includes(o.parede)
    && !comodo.moveis.some((x) => x.tipo === 'cortina' && x.parede === o.parede));
  if (janela) {
    const deitada = janela.parede % 2 === 0;
    const vao = deitada ? janela.largura : janela.profundidade;
    const comp = deitada ? comodo.largura : comodo.profundidade;
    const largura = arred(limitar(vao + 0.4, d.largura[1], Math.min(d.largura[2], comp)));
    const posicao = arred(limitar((deitada ? janela.x : janela.y) + vao / 2 - largura / 2, 0, comp - largura));
    return { ...m, largura, parede: janela.parede, posicao };
  }
  return null;
}

const artigo = (nome) => (/a( |$)/.test(nome.split(' ')[0]) ? `uma ${nome.toLowerCase()}` : `um ${nome.toLowerCase()}`);

// Acrescenta um item já no lugar certo. Devolve a nova lista, o item e um recado, quando foi preciso
// pôr também um balcão ou uma torre. `modelo`: item existente a copiar (duplicar).
export function acrescentar(comodo, tipo, catalogo, modelo = null) {
  const def = catalogo.modulos[tipo];
  const c = { ...comodo, moveis: [...comodo.moveis] };
  const base = criarMovel(tipo, catalogo);
  const m = modelo ? { ...copiar(modelo), id: base.id } : base;
  delete m.recuo;
  const fim = (movel, recado = null) => {
    const r = limitarMovel(movel, catalogo, c);
    c.moveis.push(r.movel);
    return { moveis: c.moveis, movel: r.movel, avisos: r.avisos, recado };
  };
  const trocar = (x) => { c.moveis = c.moveis.map((y) => (y.id === x.id ? x : y)); };

  if (def.apoia || def.embute) {
    const tentar = (b) => {
      if (def.apoia) {
        const u = vagaEm(b, c, m, catalogo);
        return u === null ? null : apoiarEm(b, c, m, catalogo, u);
      }
      const r = abrirVao(b, c, m, catalogo);
      if (!r) return null;
      trocar(r.torre);
      return embutirEm(r.torre, c, m, r.vao);
    };
    const ordem = def.apoia?.em ?? ['torre'];
    const bases = c.moveis.filter((b) => aceita(b, m, catalogo)).sort((a, b) => ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo));
    for (const b of bases) {
      const n = tentar(b);
      if (n) return fim(n);
    }
    // nada livre: entra junto o móvel que segura este item
    const tb = ordem[0];
    const db = catalogo.modulos[tb];
    const nova = criarMovel(tb, catalogo);
    nova.largura = limitar(Math.max(nova.largura, m.largura + (def.apoia ? 0.1 : 0)), db.largura[1], db.largura[2]);
    const posta = limitarMovel({ ...nova, ...lugarParaNovo(c, nova, catalogo) }, catalogo, c).movel;
    c.moveis.push(posta);
    const n = tentar(posta);
    if (n) return fim(n, `Colocamos também ${artigo(db.nome)} para ${def.apoia ? 'apoiar' : 'embutir'}.`);
    c.moveis.pop();
  }
  const especial = lugarEspecial(m, c, catalogo);
  if (especial) return fim(especial);
  const lugar = acharLugar(c, m, catalogo);
  if (lugar) return fim({ ...m, ...lugar });
  const estreito = estreitar(m, c, catalogo);
  if (estreito) return fim(estreito, `Largura de ${String(Math.round(estreito.largura * 100))} cm, para caber no espaço que sobrava.`);
  return fim({ ...m, ...lugarParaNovo(c, m, catalogo) });
}

// ---------- mudança num item ----------

// Encosta de novo no apoio mais próximo o item que mudou de tamanho ou de lugar.
function assentar(m, comodo, catalogo) {
  const d = defDe(m, catalogo);
  const p = centroDe(m, comodo);
  const bases = comodo.moveis.filter((b) => b.id !== m.id && aceita(b, m, catalogo));
  if (d.pendura) {
    if (m.parede === null) return { movel: m };
    const b = bases.find((x) => { const { u } = localDe(x, comodo, m); return x.parede === m.parede && u > 0 && u < x.largura; });
    const n = { ...m };
    if (b) n.recuo = b.profundidade; else delete n.recuo;
    return { movel: n };
  }
  const distancia = (b) => {
    const { u, v } = paraLocal(b, comodo, p.x, p.z);
    return Math.hypot(u - limitar(u, 0, b.largura), v - limitar(v, 0, b.profundidade));
  };
  const b = bases.sort((x, y) => distancia(x) - distancia(y))[0];
  if (!b) return { movel: m };
  const { u, v } = paraLocal(b, comodo, p.x, p.z);
  if (d.apoia) return { movel: apoiarEm(b, comodo, m, catalogo, u, v) };
  const y = m.elevacao - b.elevacao;
  const vao = vaosDe(b, catalogo).filter((q) => q.largura > m.largura - 0.05).sort((q, r) => Math.abs(q.y - y) - Math.abs(r.y - y))[0];
  if (!vao) return { movel: m };
  // o vão acompanha a altura do aparelho
  const ocupados = apoiadosEm(b, comodo, catalogo).filter((o) => o.id !== m.id)
    .map((o) => vaosDe(b, catalogo).find((q) => q.c === vao.c && Math.abs(b.elevacao + q.y - o.elevacao) < PERTO)?.i).filter((i) => i !== undefined);
  const torre = Math.abs(vao.altura - m.altura) > 0.004 ? mudarAltura(b, vao.c, vao.i, m.altura, catalogo, ocupados) : b;
  const novo = pecasDe(torre, catalogo).find((q) => q.c === vao.c && q.i === vao.i);
  return { movel: embutirEm(torre, comodo, m, novo), torre };
}

// Aplica a mudança de um móvel ao cômodo: vizinhos encostados abrem lugar e tudo o que está em
// cima ou dentro dele vai junto.
export function aplicarMudanca(comodo, depois, catalogo) {
  const antes = comodo.moveis.find((m) => m.id === depois.id);
  if (!antes) return comodo.moveis;
  const d = defDe(antes, catalogo);
  if (d.apoia || d.embute || d.pendura) {
    const c = { ...comodo, moveis: comodo.moveis.map((m) => (m.id === depois.id ? depois : m)) };
    const r = assentar(depois, c, catalogo);
    return c.moveis.map((m) => {
      if (m.id === depois.id) return r.movel;
      if (!r.torre) return m;
      if (m.id === r.torre.id) return r.torre;
      // o vão mudou de altura: os outros aparelhos da torre sobem ou descem com os vãos deles
      const velha = suporteDe(m, comodo, catalogo);
      return velha?.id === r.torre.id ? levarJunto(m, velha, r.torre, comodo, c, catalogo) : m;
    });
  }
  const ligados = new Map(); // item apoiado -> móvel que o segura
  comodo.moveis.forEach((m) => { const s = suporteDe(m, comodo, catalogo); if (s) ligados.set(m.id, s); });
  const firmes = comodo.moveis.filter((m) => !ligados.has(m.id)).map((m) => (m.id === depois.id ? depois : m));
  const movidos = new Map(acomodarVizinhos({ ...comodo, moveis: firmes }, antes, depois).map((m) => [m.id, m]));
  const c = { ...comodo, moveis: comodo.moveis.map((m) => movidos.get(m.id) ?? m) };
  c.moveis = c.moveis.map((m) => {
    const velho = ligados.get(m.id);
    const novo = velho && movidos.get(velho.id);
    if (!novo || novo === velho) return m;
    return levarJunto(m, velho, novo, comodo, c, catalogo);
  });
  return c.moveis;
}

function levarJunto(m, velho, novo, comodo, c, catalogo) {
  const d = defDe(m, catalogo);
  const { u, v } = localDe(velho, comodo, m);
  // no meio do balcão continua no meio; senão, guarda a distância da borda mais próxima
  const nu = Math.abs(u - velho.largura / 2) < 0.01 ? novo.largura / 2 : u > velho.largura / 2 ? novo.largura - (velho.largura - u) : u;
  if (d.apoia) return apoiarEm(novo, c, m, catalogo, nu, Math.abs(v - velho.profundidade / 2) < 0.01 ? novo.profundidade / 2 : v);
  if (d.pendura) {
    const n = porEm(novo, c, m, nu, novo.profundidade + m.profundidade / 2);
    n.elevacao = arred(Math.max(0, m.elevacao + novo.elevacao - velho.elevacao));
    return n;
  }
  const y = m.elevacao - velho.elevacao;
  const vao = vaosDe(novo, catalogo).filter((q) => q.altura > m.altura - PERTO).sort((q, r) => Math.abs(q.y - y) - Math.abs(r.y - y))[0];
  return vao ? embutirEm(novo, c, m, vao) : { ...porEm(novo, c, m, nu, novo.profundidade - m.profundidade / 2), elevacao: arred(novo.elevacao + y) };
}

// Tira o móvel e o que estava em cima ou dentro dele. A TV fica na parede quando o painel sai.
export function retirar(comodo, id, catalogo) {
  const base = comodo.moveis.find((m) => m.id === id);
  const juntos = base ? apoiadosEm(base, comodo, catalogo) : [];
  const sai = new Set([id, ...juntos.filter((m) => ehEncaixado(m, catalogo)).map((m) => m.id)]);
  const moveis = comodo.moveis.filter((m) => !sai.has(m.id)).map((m) => {
    if (!juntos.includes(m)) return m;
    const n = { ...m };
    delete n.recuo;
    return n;
  });
  return { moveis, levou: sai.size - 1 };
}

// Trecho livre para deslizar o item em cima do móvel que o segura: { min, max } de `posicao`.
export function faixaNoApoio(m, comodo, catalogo) {
  const b = suporteDe(m, comodo, catalogo);
  if (!b || b.parede === null || m.parede !== b.parede) return null;
  return { base: b, min: b.posicao, max: Math.max(b.posicao, arred(b.posicao + b.largura - m.largura)) };
}
