// Portas, gavetas, basculantes e vãos abertos: medidas reais, faixas permitidas, modelos prontos
// e as mudanças feitas numa parte só do móvel. Módulo puro (sem DOM), usado pela interface e pela cena.
//
// "Peça" é uma frente dentro de uma coluna: { c: coluna, i: índice de baixo para cima }.
// O projeto guarda larguras e alturas como frações; aqui entram e saem metros.

import { trocarFrente } from './modelo.js';

const EPS = 1e-6;
const TAMPO = 0.03; // espessura da bancada sobre o móvel
const RODAPE = 0.1; // rodapé dos móveis de piso
const LARGURA_MIN = 0.15; // coluna sem porta
const ALTURA_MIN = { porta: 0.15, basculante: 0.15, nicho: 0.05 };
const GAVETA_NOVA = 0.16;
const MAX_FRENTES = 20;
const ABRE = { porta: 'esquerda', gaveta: 'baixo', basculante: 'cima', nicho: 'baixo' };

const copiar = (o) => JSON.parse(JSON.stringify(o));
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const teto = (v) => Math.ceil(v - 1e-9);
const piso = (v) => Math.floor(v + 1e-9);

export function rodapeDe(movel, def) {
  if (!movel.colunas.length) return 0;
  if (typeof def?.rodape === 'number') return def.rodape;
  return movel.elevacao <= EPS ? RODAPE : 0;
}

// Faixa do móvel ocupada pelas frentes: acima do rodapé e abaixo do tampo.
export function areaDasFrentes(movel, catalogo) {
  const base = rodapeDe(movel, catalogo.modulos[movel.tipo]);
  return { base, altura: (movel.tampo ? movel.altura - TAMPO : movel.altura) - base };
}

// Retângulo de cada peça visto de frente, em metros, com a origem embaixo à esquerda.
// Ordem de leitura: coluna por coluna, de cima para baixo.
export function pecasDe(movel, catalogo) {
  const area = areaDasFrentes(movel, catalogo);
  const pecas = [];
  let x = 0;
  movel.colunas.forEach((col, c) => {
    const largura = col.largura * movel.largura;
    let y = area.base;
    const daColuna = col.frentes.map((f, i) => {
      const altura = f.altura * area.altura;
      const p = { c, i, tipo: f.tipo, abre: f.abre, x, y, largura, altura };
      y += altura;
      return p;
    });
    pecas.push(...daColuna.reverse());
    x += largura;
  });
  return pecas;
}

// Enquadra a frente do móvel na área livre da tela (px). A cena 3D e os botões por cima dela usam
// a mesma conta, por isso cada botão cai exatamente sobre a sua porta ou gaveta.
export function enquadrarFrente(movel, larguraPx, alturaPx, { lado = 16, topo = 14, pe = 90 } = {}) {
  const livre = Math.max(60, alturaPx - topo - pe);
  const escala = Math.min((larguraPx - 2 * lado) / movel.largura, livre / movel.altura);
  return {
    escala, // px por metro
    x: (larguraPx - movel.largura * escala) / 2,
    y: topo + (livre - movel.altura * escala) / 2,
  };
}

// ---------- faixas ----------

const alturaMax = (tipo, catalogo) => catalogo.frentes[tipo]?.alturaMax ?? Infinity;
const larguraMax = (tipo, catalogo) => catalogo.frentes[tipo]?.larguraMax ?? Infinity;

// Limites de altura de uma frente, em fração da coluna. O máximo do catálogo vale sobre a altura
// do móvel (como em validar.js); o mínimo, sobre a altura real da peça.
function limitesAltura(movel, tipo, catalogo) {
  const util = areaDasFrentes(movel, catalogo).altura;
  const min = (tipo === 'gaveta' ? catalogo.frentes.gaveta.alturaMin : ALTURA_MIN[tipo]) / util;
  return { min, max: Math.min(1, alturaMax(tipo, catalogo) / movel.altura) };
}

function limitesLargura(movel, coluna, catalogo) {
  const tipos = coluna.frentes.map((f) => f.tipo);
  const min = tipos.includes('porta') ? catalogo.frentes.porta.larguraMin : LARGURA_MIN;
  return { min: min / movel.largura, max: Math.min(1, ...tipos.map((t) => larguraMax(t, catalogo) / movel.largura)) };
}

// Muda valores[i] e compensa nos outros: primeiro nos que a pessoa ainda não ajustou, a começar
// pelos vizinhos. Assim, acertar a segunda gaveta não desfaz a medida da primeira.
function compensar(valores, limites, i, alvo, jaAjustados = []) {
  const outros = valores.map((_, j) => j).filter((j) => j !== i)
    .sort((a, b) => jaAjustados.includes(a) - jaAjustados.includes(b) || Math.abs(a - i) - Math.abs(b - i) || b - a);
  const cede = (j) => Math.max(0, valores[j] - limites[j].min);
  const recebe = (j) => Math.max(0, limites[j].max - valores[j]);
  const soma = (fn) => outros.reduce((s, j) => s + fn(j), 0);
  const min = Math.max(Math.min(limites[i].min, valores[i]), valores[i] - soma(recebe));
  const max = Math.min(Math.max(limites[i].max, valores[i]), valores[i] + soma(cede));
  if (alvo === undefined) return { min, max };
  const novos = [...valores];
  let falta = limitar(alvo, min, max) - valores[i];
  novos[i] += falta;
  for (const j of outros) {
    const parte = falta > 0 ? Math.min(falta, cede(j)) : Math.max(falta, -recebe(j));
    novos[j] -= parte;
    falta -= parte;
  }
  return novos;
}

const alturas = (col) => col.frentes.map((f) => f.altura);
const larguras = (movel) => movel.colunas.map((col) => col.largura);

export function faixaDaAltura(movel, c, i, catalogo) {
  const col = movel.colunas[c];
  const util = areaDasFrentes(movel, catalogo).altura;
  const r = compensar(alturas(col), col.frentes.map((f) => limitesAltura(movel, f.tipo, catalogo)), i);
  return { min: r.min * util, max: r.max * util };
}

export function faixaDaLargura(movel, c, catalogo) {
  const r = compensar(larguras(movel), movel.colunas.map((col) => limitesLargura(movel, col, catalogo)), c);
  return { min: r.min * movel.largura, max: r.max * movel.largura };
}

// ---------- mudanças numa peça ----------

export function mudarAltura(movel, c, i, metros, catalogo, jaAjustadas) {
  const m = copiar(movel);
  const col = m.colunas[c];
  const lim = col.frentes.map((f) => limitesAltura(m, f.tipo, catalogo));
  compensar(alturas(col), lim, i, metros / areaDasFrentes(m, catalogo).altura, jaAjustadas).forEach((v, j) => { col.frentes[j].altura = v; });
  return m;
}

export function mudarLargura(movel, c, metros, catalogo, jaAjustadas) {
  const m = copiar(movel);
  const lim = m.colunas.map((col) => limitesLargura(m, col, catalogo));
  compensar(larguras(m), lim, c, metros / m.largura, jaAjustadas).forEach((v, j) => { m.colunas[j].largura = v; });
  return m;
}

// Quantas peças iguais cabem numa altura (fração da coluna).
function faixaDeQuantidade(movel, tipo, altura, catalogo) {
  const lim = limitesAltura(movel, tipo, catalogo);
  const min = Math.max(1, teto(altura / lim.max));
  // vão aberto conta como prateleira: abaixo de 15 cm não serve para nada
  const menor = tipo === 'nicho' ? 0.15 / areaDasFrentes(movel, catalogo).altura : lim.min;
  return { min, max: Math.max(min, Math.min(MAX_FRENTES, piso(altura / menor))) };
}

const repetir = (n, frente, altura) => Array.from({ length: n }, () => ({ ...frente, altura: altura / n }));

// Troca o tipo da peça e preenche o mesmo espaço: uma porta alta vira gavetas empilhadas, por exemplo.
export function mudarTipo(movel, c, i, tipo, catalogo) {
  const frente = movel.colunas[c]?.frentes[i];
  if (!frente || frente.tipo === tipo) return copiar(movel);
  const m = copiar(movel);
  const col = m.colunas[c];
  const q = faixaDeQuantidade(m, tipo, frente.altura, catalogo);
  if (col.frentes.length - 1 + q.min > MAX_FRENTES) return m;
  const abre = tipo === 'porta' && c % 2 === 1 ? 'direita' : ABRE[tipo];
  col.frentes.splice(i, 1, ...repetir(q.min, { tipo, abre }, frente.altura));
  // coluna larga demais (ou estreita demais) para o tipo novo: refaz as colunas pelas regras do modelo
  const lim = limitesLargura(m, col, catalogo);
  if (col.largura > lim.max + EPS || col.largura < lim.min - EPS) return trocarFrente(movel, c, i, tipo, catalogo);
  return m;
}

// Troca o tipo lembrando de onde a peça veio. Uma porta que virou duas gavetas volta a ser a porta
// inteira, e não duas portas pequenas. `origem` é o que a troca anterior devolveu.
export function trocarTipo(movel, { c, i }, tipo, catalogo, origem = null) {
  const doGrupo = origem && (origem.colunas || (c === origem.c && i >= origem.i && i < origem.i + origem.n));
  let base = movel;
  let peca = { c, i };
  if (doGrupo) {
    base = copiar(movel);
    peca = { c: origem.c, i: origem.i };
    if (origem.colunas) {
      base.colunas = copiar(origem.colunas);
    } else {
      const { frentes } = base.colunas[c];
      const altura = frentes.slice(origem.i, origem.i + origem.n).reduce((s, f) => s + f.altura, 0);
      frentes.splice(origem.i, origem.n, { ...origem.frente, altura });
    }
  }
  const frente = base.colunas[peca.c].frentes[peca.i];
  if (frente.tipo === tipo) return { movel: base, peca, origem: null };
  const novo = mudarTipo(base, peca.c, peca.i, tipo, catalogo);
  const refeitas = novo.colunas.length !== base.colunas.length;
  const n = novo.colunas[peca.c]?.frentes.length - base.colunas[peca.c].frentes.length + 1;
  return {
    movel: novo,
    peca: refeitas ? { c: Math.min(peca.c, novo.colunas.length - 1), i: peca.i } : { c: peca.c, i: peca.i + n - 1 },
    origem: refeitas ? { ...peca, colunas: copiar(base.colunas) } : { ...peca, n, frente: copiar(frente) },
  };
}

// Portas (ou basculantes) vizinhas que cabem numa só: todas as do trecho ou, se passarem do limite, um par.
function trechoParaJuntar(movel, c, i, catalogo) {
  const { frentes } = movel.colunas[c];
  const { tipo } = frentes[i];
  if (tipo !== 'porta' && tipo !== 'basculante') return null;
  const { max } = limitesAltura(movel, tipo, catalogo);
  const [a, b] = trecho(movel.colunas[c], i);
  return [[a, b], [i, i + 2], [i - 1, i + 1]].find(([x, y]) => y - x > 1 && x >= a && y <= b
    && frentes.slice(x, y).reduce((s, f) => s + f.altura, 0) <= max + EPS) ?? null;
}
export const podeJuntar = (movel, c, i, catalogo) => trechoParaJuntar(movel, c, i, catalogo) !== null;
export function juntar(movel, c, i, catalogo) {
  const m = copiar(movel);
  const t = trechoParaJuntar(m, c, i, catalogo);
  if (!t) return { movel: m, peca: { c, i } };
  const { frentes } = m.colunas[c];
  const altura = Math.min(1, frentes.slice(t[0], t[1]).reduce((s, f) => s + f.altura, 0));
  frentes.splice(t[0], t[1] - t[0], { ...frentes[i], altura });
  return { movel: m, peca: { c, i: t[0] } };
}

// Trecho de peças vizinhas do mesmo tipo em volta de i: [início, fim).
function trecho(col, i) {
  const { tipo } = col.frentes[i];
  let a = i;
  let b = i + 1;
  while (a > 0 && col.frentes[a - 1].tipo === tipo) a -= 1;
  while (b < col.frentes.length && col.frentes[b].tipo === tipo) b += 1;
  return [a, b];
}

// Gavetas (ou prateleiras) empilhadas: quantas são e quantas cabem no mesmo espaço.
export function pilhaDe(movel, c, i, catalogo) {
  const col = movel.colunas[c];
  const [a, b] = trecho(col, i);
  const altura = col.frentes.slice(a, b).reduce((s, f) => s + f.altura, 0);
  const q = faixaDeQuantidade(movel, col.frentes[i].tipo, altura, catalogo);
  return { n: b - a, min: q.min, max: Math.min(q.max, MAX_FRENTES - col.frentes.length + (b - a)), inicio: a, altura };
}

export function mudarPilha(movel, c, i, n, catalogo) {
  const m = copiar(movel);
  const p = pilhaDe(m, c, i, catalogo);
  const alvo = limitar(n, p.min, Math.max(p.min, p.max));
  m.colunas[c].frentes.splice(p.inicio, p.n, ...repetir(alvo, m.colunas[c].frentes[i], p.altura));
  return m;
}

// Põe uma gaveta no alto da peça (porta, basculante ou vão).
export function podeGavetaEmCima(movel, c, i, catalogo) {
  const f = movel.colunas[c]?.frentes[i];
  if (!f || f.tipo === 'gaveta' || movel.colunas[c].frentes.length >= MAX_FRENTES) return false;
  const util = areaDasFrentes(movel, catalogo).altura;
  return f.altura * util >= GAVETA_NOVA + ALTURA_MIN[f.tipo] - EPS
    && movel.colunas[c].largura * movel.largura <= catalogo.frentes.gaveta.larguraMax + EPS;
}
export function gavetaEmCima(movel, c, i, catalogo) {
  const m = copiar(movel);
  if (!podeGavetaEmCima(m, c, i, catalogo)) return m;
  const f = m.colunas[c].frentes[i];
  const altura = GAVETA_NOVA / areaDasFrentes(m, catalogo).altura;
  f.altura -= altura;
  m.colunas[c].frentes.splice(i + 1, 0, { tipo: 'gaveta', altura, abre: 'baixo' });
  return m;
}

export function podeDividir(movel, c, i, catalogo) {
  const f = movel.colunas[c]?.frentes[i];
  if (!f || movel.colunas[c].frentes.length >= MAX_FRENTES) return false;
  return f.altura / 2 >= limitesAltura(movel, f.tipo, catalogo).min - EPS;
}
export function dividir(movel, c, i, catalogo) {
  const m = copiar(movel);
  if (podeDividir(m, c, i, catalogo)) m.colunas[c].frentes.splice(i, 1, ...repetir(2, m.colunas[c].frentes[i], m.colunas[c].frentes[i].altura));
  return m;
}

// Tira a peça e dá o espaço dela às vizinhas. Quando elas não podem crescer tanto, o espaço fica aberto.
export function tirar(movel, c, i, catalogo) {
  const m = copiar(movel);
  const col = m.colunas[c];
  const outras = col.frentes.filter((_, j) => j !== i);
  const lim = outras.map((f) => limitesAltura(m, f.tipo, catalogo));
  let resto = col.frentes[i].altura;
  const cabe = outras.reduce((s, f, j) => s + Math.max(0, lim[j].max - f.altura), 0);
  if (!outras.length || cabe < resto - EPS) {
    col.frentes[i] = { tipo: 'nicho', altura: resto, abre: 'baixo' };
    return { movel: m, ficouAberto: true };
  }
  const perto = outras.map((_, j) => j).sort((a, b) => Math.abs(a + 0.5 - i) - Math.abs(b + 0.5 - i));
  for (const j of perto) {
    const parte = Math.min(resto, Math.max(0, lim[j].max - outras[j].altura));
    outras[j].altura += parte;
    resto -= parte;
  }
  col.frentes = outras;
  return { movel: m, ficouAberto: false };
}

// ---------- modelos prontos ----------

// Arranjos que cabem neste móvel, do jeito que ele está agora: [{ id, nome, colunas }].
export function modelosDeFrente(movel, catalogo) {
  const { largura: w, altura: h } = movel;
  const util = areaDasFrentes(movel, catalogo).altura;
  const f = catalogo.frentes;
  const alto = h > 1.3;
  const frente = (tipo, abre = ABRE[tipo]) => ({ tipo, abre });
  const encher = (tipo, altura, abre) => repetir(faixaDeQuantidade(movel, tipo, altura, catalogo).min, frente(tipo, abre), altura);
  const lado = (c, n) => (n > 1 && c % 2 === 1 ? 'direita' : 'esquerda');
  const colunas = (n, fn) => Array.from({ length: n }, (_, c) => ({ largura: 1 / n, frentes: fn(c) }));
  const gavetas = () => {
    const q = faixaDeQuantidade(movel, 'gaveta', 1, catalogo);
    return repetir(limitar(Math.round(util / 0.22), q.min, q.max), frente('gaveta'), 1);
  };
  const nPortas = Math.max(1, teto(w / f.porta.larguraMax));
  const temPorta = w / nPortas >= f.porta.larguraMin - EPS && util >= ALTURA_MIN.porta;
  const temGaveta = util >= f.gaveta.alturaMin;
  const nLargas = Math.max(1, teto(w / f.gaveta.larguraMax));
  const lista = [];

  if (temPorta) lista.push({ id: 'portas', nome: nPortas > 1 ? 'Só portas' : 'Uma porta', colunas: colunas(nPortas, (c) => encher('porta', 1, lado(c, nPortas))) });
  if (temPorta && !alto && util >= 0.5) {
    const g = GAVETA_NOVA / util;
    lista.push({ id: 'gaveta-portas', nome: 'Gaveta e portas', colunas: colunas(nPortas, (c) => [...encher('porta', 1 - g, lado(c, nPortas)), { ...frente('gaveta'), altura: g }]) });
  }
  if (temGaveta && !alto) lista.push({ id: 'gavetas', nome: 'Só gavetas', colunas: colunas(nLargas, gavetas) });
  if (temGaveta && !alto && w >= 2 * f.porta.larguraMin && util >= 0.3) {
    const n = Math.max(2, nPortas);
    lista.push({ id: 'gavetas-ao-lado', nome: 'Gavetas ao lado', colunas: colunas(n, (c) => (c === 0 ? gavetas() : encher('porta', 1, lado(c, n)))) });
  }
  if (temPorta && alto) {
    const g = 0.22 / util;
    lista.push({ id: 'gavetas-embaixo', nome: 'Gavetas embaixo', colunas: colunas(nPortas, (c) => [...repetir(2, frente('gaveta'), 2 * g), ...encher('porta', 1 - 2 * g, lado(c, nPortas))]) });
    lista.push({ id: 'vao-no-meio', nome: 'Vão no meio', colunas: colunas(nPortas, (c) => [...encher('porta', 0.4, lado(c, nPortas)), { ...frente('nicho'), altura: 0.2 }, ...encher('porta', 0.4, lado(c, nPortas))]) });
  }
  if (h <= 0.95 && movel.elevacao > EPS && util >= ALTURA_MIN.basculante) {
    lista.push({ id: 'basculante', nome: 'Basculante', colunas: colunas(Math.max(1, teto(w / f.basculante.larguraMax)), () => encher('basculante', 1)) });
  }
  lista.push({ id: 'aberto', nome: 'Aberto', colunas: colunas(nLargas, () => repetir(limitar(Math.round(util / 0.35), 1, MAX_FRENTES), frente('nicho'), 1)) });
  return lista;
}

// Mesma divisão, sem comparar medidas: serve para marcar o modelo em uso.
export const mesmoArranjo = (a, b) => a.length === b.length
  && a.every((col, c) => col.frentes.length === b[c].frentes.length && col.frentes.every((f, i) => f.tipo === b[c].frentes[i].tipo));
