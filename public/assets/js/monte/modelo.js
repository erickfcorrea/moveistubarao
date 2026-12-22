// Modelo de dados do "Monte seu projeto": criação, limites, frentes, sobreposição e textos.
// Módulo puro (sem DOM, sem efeitos colaterais): roda no navegador e no Node (node --test).
// Medidas em metros, de baixo para cima. Paredes: 0 fundo, 1 direita, 2 frente, 3 esquerda.
//
// Convenções de posição (usadas por planta.js e geometria.js):
// - Móvel encostado na parede (parede 0..3): `posicao` é a distância, ao longo da parede, do
//   canto de menor x (paredes 0 e 2) ou de menor z (paredes 1 e 3) até a borda do móvel.
//   `largura` corre ao longo da parede e `profundidade` para dentro do cômodo.
//   `rotacao` acompanha a parede (parede * 90) e é recalculada pelos limites.
// - Móvel livre (parede null): `x`, `z` são o canto de menor x e menor z da caixa já girada
//   (em 90/270 a caixa troca largura e profundidade).
// - `recuo` (opcional, só na parede): distância entre a parede e o fundo do item, como o cooktop
//   no meio do tampo ou a TV na frente do painel.
// - Obstáculo: `x`, `y` são o canto de menor x e menor z em planta (y = z da planta),
//   `largura` corre em x e `profundidade` em z.

import { pecasDe } from './frentes.js'; // frentes.js também usa este módulo: só dentro das funções

export const VERSAO = 1;

const EPS = 1e-6;
const RODAPE_TORRE = 0.1; // rodapé dos móveis de piso (frentes.js)
const LIMITES_COMODO = { ladoMin: 1, ladoMax: 15, peDireitoMin: 2.2, peDireitoMax: 4 };
const NOMES_PAREDE = ['do fundo', 'direita', 'da frente', 'esquerda'];

// ---------- utilitários ----------

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const arred = (v) => Math.round(v * 1000) / 1000;
const num = (v, padrao) => (typeof v === 'number' && Number.isFinite(v) ? v : padrao);
const copiar = (o) => JSON.parse(JSON.stringify(o));
const fmt = (n) => n.toFixed(2).replace('.', ',');

function novoId(prefixo) {
  return `${prefixo}_${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`;
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// ---------- criação ----------

export function criarProjeto() {
  return { versao: VERSAO, nome: '', cidade: '', observacoes: '', comodos: [] };
}

export function criarComodo({ nome = 'Cômodo', largura = 3, profundidade = 3, altura = 2.7, tipo = null } = {}, catalogo) {
  const lim = catalogo?.comodo ?? LIMITES_COMODO;
  return {
    id: novoId('c'),
    nome: String(nome),
    ...(tipo ? { tipo } : {}),
    largura: limitar(num(largura, 3), lim.ladoMin, lim.ladoMax),
    profundidade: limitar(num(profundidade, 3), lim.ladoMin, lim.ladoMax),
    altura: limitar(num(altura, 2.7), lim.peDireitoMin, lim.peDireitoMax),
    obstaculos: [],
    moveis: [],
  };
}

// Colunas "n" a partir de um modelo de colunas; porta alterna esquerda/direita por coluna.
function montarColunas(base, n) {
  const colunas = [];
  for (let i = 0; i < n; i += 1) {
    const origem = base[Math.min(i, base.length - 1)];
    const total = origem.frentes.reduce((s, f) => s + (f.altura ?? 1 / origem.frentes.length), 0);
    colunas.push({
      largura: 1 / n,
      frentes: origem.frentes.map((f) => ({
        tipo: f.tipo,
        altura: (f.altura ?? 1 / origem.frentes.length) / total,
        abre: f.tipo === 'porta' ? (i % 2 === 0 ? 'esquerda' : 'direita') : f.abre,
      })),
    });
  }
  return colunas;
}

function colunasPadrao(def, largura) {
  const spec = def.frentes;
  if (!spec.colunas.length) return [];
  if (spec.colunasPorLargura) {
    const n = Math.max(1, Math.ceil(largura / spec.colunasPorLargura.max - 1e-9));
    return montarColunas(spec.colunas, n);
  }
  return spec.colunas.map((c) => ({
    largura: 1 / spec.colunas.length,
    frentes: c.frentes.map((f) => ({
      tipo: f.tipo,
      altura: (f.altura ?? 1 / c.frentes.length) / c.frentes.reduce((s, g) => s + (g.altura ?? 1 / c.frentes.length), 0),
      abre: f.abre,
    })),
  }));
}

export function criarMovel(tipo, catalogo, { parede = 0, posicao = 0, x = 0, z = 0, rotacao = 0 } = {}) {
  const def = catalogo.modulos[tipo];
  if (!def) throw new Error(`Tipo de móvel desconhecido: ${tipo}`);
  const movel = {
    id: novoId('m'),
    tipo,
    parede,
    posicao: parede === null ? 0 : posicao,
    rotacao: parede === null ? rotacao : parede * 90,
    largura: def.largura[0],
    altura: def.altura[0],
    profundidade: def.profundidade[0],
    elevacao: def.elevacao[0],
    mdf: catalogo.padrao.mdf,
    puxador: catalogo.padrao.puxador,
    tampo: Boolean(def.tampo),
    colunas: [],
  };
  if (parede === null) {
    movel.x = x;
    movel.z = z;
  }
  // aparelhos e estofados têm cor própria; o que é só de madeira usa a cor do MDF
  const cores = (def.cor ?? []).find((g) => g !== 'madeira');
  if (cores) movel.cor = catalogo.cores[cores][0].id;
  movel.colunas = colunasPadrao(def, movel.largura);
  return movel;
}

// ---------- geometria em planta ----------

// Caixa do móvel em planta, em coordenadas do cômodo (x 0..largura, z 0..profundidade).
export function caixaPlanta(movel, comodo) {
  const w = movel.largura;
  const d = movel.profundidade;
  const p = movel.posicao;
  const r = movel.recuo ?? 0;
  switch (movel.parede) {
    case 0: return { x0: p, x1: p + w, z0: r, z1: r + d };
    case 1: return { x0: comodo.largura - r - d, x1: comodo.largura - r, z0: p, z1: p + w };
    case 2: return { x0: p, x1: p + w, z0: comodo.profundidade - r - d, z1: comodo.profundidade - r };
    case 3: return { x0: r, x1: r + d, z0: p, z1: p + w };
    default: {
      const girado = movel.rotacao === 90 || movel.rotacao === 270;
      const lx = girado ? d : w;
      const lz = girado ? w : d;
      return { x0: movel.x, x1: movel.x + lx, z0: movel.z, z1: movel.z + lz };
    }
  }
}

// ---------- portas e janelas do cômodo ----------

// Parede em que a porta ou janela está encostada (null: solta no cômodo, como coluna e viga).
export function paredeDoObstaculo(o, comodo) {
  if (o.tipo !== 'janela' && o.tipo !== 'porta') return null;
  const encosta = [o.y, comodo.largura - o.x - o.largura, comodo.profundidade - o.y - o.profundidade, o.x].map((d) => Math.abs(d) < 0.005);
  if (encosta[o.parede]) return o.parede;
  const i = encosta.indexOf(true);
  return i < 0 ? null : i;
}

// Leva a porta ou janela para uma parede: a medida que corre na parede continua a mesma.
export function porNaParede(o, comodo, parede) {
  const antes = paredeDoObstaculo(o, comodo) ?? o.parede ?? 0;
  const deitada = (p) => p % 2 === 0;
  const vao = deitada(antes) ? o.largura : o.profundidade;
  const esp = deitada(antes) ? o.profundidade : o.largura;
  const canto = deitada(antes) ? o.x : o.y;
  const comprimento = deitada(parede) ? comodo.largura : comodo.profundidade;
  const largura = Math.min(vao, comprimento);
  const pos = limitar(canto, 0, comprimento - largura);
  const medidas = deitada(parede) ? { largura, profundidade: esp, x: pos } : { largura: esp, profundidade: largura, y: pos };
  const n = { ...o, ...medidas, parede };
  if (parede === 0) n.y = 0;
  if (parede === 1) n.x = arred(comodo.largura - n.largura);
  if (parede === 2) n.y = arred(comodo.profundidade - n.profundidade);
  if (parede === 3) n.x = 0;
  return n;
}

const sobrepoe = (a0, a1, b0, b1) => a0 < b1 - 1e-9 && b0 < a1 - 1e-9;

const itemMovel = (m, comodo) => ({ id: m.id, movel: m, caixa: caixaPlanta(m, comodo), y0: m.elevacao, y1: m.elevacao + m.altura });
const itemObstaculo = (o, i) => ({
  id: `o_${i}`,
  movel: null,
  caixa: { x0: o.x, x1: o.x + o.largura, z0: o.y, z1: o.y + o.profundidade },
  y0: o.elevacao,
  y1: o.elevacao + o.altura,
});

// Encaixes que não são erro: tapete embaixo de tudo, cadeira embaixo da mesa, cuba no balcão,
// forno na torre. Quem se encaixa tem o centro em cima do móvel que o segura.
function encaixa(a, b, catalogo) {
  const d = catalogo?.modulos[a.movel?.tipo];
  if (!d) return false;
  if (d.passa === true) return true;
  if (!b.movel) return false;
  if (d.passa?.includes(b.movel.tipo)) return true;
  const seguraEste = d.apoia ? d.apoia.em.includes(b.movel.tipo) : d.embute && b.movel.tipo === 'torre';
  if (!seguraEste) return false;
  const x = (a.caixa.x0 + a.caixa.x1) / 2;
  const z = (a.caixa.z0 + a.caixa.z1) / 2;
  if (x < b.caixa.x0 || x > b.caixa.x1 || z < b.caixa.z0 || z > b.caixa.z1) return false;
  if (d.apoia) return Math.abs(a.y0 + (d.apoia.afunda ?? 0) - b.y1) < 0.02;
  // embutido: só dentro de um vão aberto da torre
  const r = b.movel;
  const util = r.altura - RODAPE_TORRE;
  return r.colunas.some((c) => {
    let y = r.elevacao + RODAPE_TORRE;
    return c.frentes.some((f) => {
      const [y0, y1] = [y, y + f.altura * util];
      y = y1;
      return f.tipo === 'nicho' && a.y0 > y0 - 0.02 && a.y1 < y1 + 0.02;
    });
  });
}

const batem = (a, b, catalogo) => sobrepoe(a.caixa.x0, a.caixa.x1, b.caixa.x0, b.caixa.x1)
  && sobrepoe(a.caixa.z0, a.caixa.z1, b.caixa.z0, b.caixa.z1)
  && sobrepoe(a.y0, a.y1, b.y0, b.y1)
  && !encaixa(a, b, catalogo) && !encaixa(b, a, catalogo);

// O móvel, nesse lugar, não bate em nada do cômodo?
export function livreEm(comodo, movel, catalogo) {
  const item = itemMovel(movel, comodo);
  return !comodo.moveis.some((m) => m.id !== movel.id && batem(item, itemMovel(m, comodo), catalogo))
    && !(comodo.obstaculos ?? []).some((o, i) => batem(item, itemObstaculo(o, i), catalogo));
}

export function sobreposicoes(comodo, catalogo) {
  const itens = [...comodo.moveis.map((m) => itemMovel(m, comodo)), ...(comodo.obstaculos ?? []).map(itemObstaculo)];
  const pares = [];
  for (let i = 0; i < itens.length; i += 1) {
    for (let j = i + 1; j < itens.length; j += 1) {
      if ((itens[i].movel || itens[j].movel) && batem(itens[i], itens[j], catalogo)) pares.push([itens[i].id, itens[j].id]);
    }
  }
  return pares;
}

// ---------- frentes ----------

// Menor largura máxima entre os tipos de frente presentes e menor largura de porta.
function faixaDeColunas(movel, catalogo) {
  const tipos = new Set(movel.colunas.flatMap((c) => c.frentes.map((f) => f.tipo)));
  const f = catalogo.frentes;
  let max = Infinity;
  if (tipos.has('porta')) max = Math.min(max, f.porta.larguraMax);
  if (tipos.has('gaveta')) max = Math.min(max, f.gaveta.larguraMax);
  if (tipos.has('basculante')) max = Math.min(max, f.basculante.larguraMax);
  const min = tipos.has('porta') ? f.porta.larguraMin : 0;
  return { min, max };
}

function nDeColunas(movel, n, catalogo) {
  const { min, max } = faixaDeColunas(movel, catalogo);
  const nMin = Number.isFinite(max) ? Math.max(1, Math.ceil(movel.largura / max - 1e-9)) : 1;
  const nMax = min > 0 ? Math.max(nMin, Math.floor(movel.largura / min + 1e-9)) : Math.max(nMin, Math.floor(n));
  return limitar(Math.round(n), nMin, nMax);
}

function colunasDentroDosLimites(movel, catalogo) {
  const f = catalogo.frentes;
  return movel.colunas.every((c) => {
    const w = c.largura * movel.largura;
    return c.frentes.every((fr) => {
      if (fr.tipo === 'porta') return w >= f.porta.larguraMin - EPS && w <= f.porta.larguraMax + EPS;
      if (fr.tipo === 'gaveta') return w <= f.gaveta.larguraMax + EPS;
      if (fr.tipo === 'basculante') return w <= f.basculante.larguraMax + EPS;
      return true;
    });
  });
}

export function definirColunas(movel, n, catalogo) {
  const novo = copiar(movel);
  if (!novo.colunas.length) return novo;
  const alvo = nDeColunas(novo, num(n, novo.colunas.length), catalogo);
  if (alvo === novo.colunas.length && colunasDentroDosLimites(novo, catalogo)) return novo;
  novo.colunas = montarColunas(novo.colunas, alvo);
  return novo;
}

const alturaMax = (tipo, catalogo) => catalogo.frentes[tipo]?.alturaMax ?? Infinity;

// Divide uma frente em partes iguais para que nenhuma passe da altura máxima do tipo.
function dividirFrente(frente, metros, catalogo) {
  const max = alturaMax(frente.tipo, catalogo);
  if (metros <= max + EPS) return [frente];
  const k = Math.ceil(metros / max - 1e-9);
  return Array.from({ length: k }, () => ({ ...frente, altura: frente.altura / k }));
}

function dividirColuna(coluna, alturaMovel, catalogo) {
  coluna.frentes = coluna.frentes.flatMap((f) => dividirFrente(f, f.altura * alturaMovel, catalogo));
}

const ABRE_PADRAO = { porta: 'esquerda', gaveta: 'baixo', basculante: 'cima', nicho: 'baixo' };
const ABRE_VALIDO = {
  porta: ['esquerda', 'direita'],
  basculante: ['cima', 'baixo'],
  gaveta: ['baixo'],
  nicho: ['baixo'],
};

// O catálogo é opcional só por compatibilidade: sem ele a frente apenas muda de tipo, sem
// dividir alturas nem refazer colunas. A interface deve sempre passá-lo.
export function trocarFrente(movel, col, idx, novoTipo, catalogo) {
  const novo = copiar(movel);
  const coluna = novo.colunas[col];
  const frente = coluna?.frentes[idx];
  if (!frente || !ABRE_PADRAO[novoTipo] || frente.tipo === novoTipo) return novo;
  const antigo = frente.tipo;
  const abreAntigo = frente.abre;
  const metros = frente.altura * novo.altura;
  frente.tipo = novoTipo;
  frente.abre = ABRE_VALIDO[novoTipo].includes(frente.abre) ? frente.abre : ABRE_PADRAO[novoTipo];
  if (!catalogo) return novo;

  const max = alturaMax(novoTipo, catalogo);
  const pecas = [frente];
  if (metros > max + EPS) {
    let corpo = max;
    let resto = metros - max;
    const minGaveta = catalogo.frentes.gaveta.alturaMin;
    if (novoTipo === 'gaveta' && resto < minGaveta - EPS) {
      corpo = metros - minGaveta;
      resto = minGaveta;
    }
    frente.altura = corpo / novo.altura;
    const sobra = { tipo: antigo, altura: resto / novo.altura, abre: ABRE_VALIDO[antigo].includes(abreAntigo) ? abreAntigo : ABRE_PADRAO[antigo] };
    pecas.push(...dividirFrente(sobra, resto, catalogo));
  }
  coluna.frentes.splice(idx, 1, ...pecas);
  if (!colunasDentroDosLimites(novo, catalogo)) return definirColunas(novo, novo.colunas.length, catalogo);
  return novo;
}

// Frentes ficam ordenadas de baixo para cima: delta +1 sobe a frente, -1 desce.
export function moverFrente(movel, col, idx, delta) {
  const novo = copiar(movel);
  const frentes = novo.colunas[col]?.frentes;
  const destino = idx + delta;
  if (!frentes || !frentes[idx] || destino < 0 || destino >= frentes.length) return novo;
  [frentes[idx], frentes[destino]] = [frentes[destino], frentes[idx]];
  return novo;
}

export function definirAbertura(movel, col, idx, abre) {
  const novo = copiar(movel);
  const frente = novo.colunas[col]?.frentes[idx];
  if (frente && ABRE_VALIDO[frente.tipo].includes(abre)) frente.abre = abre;
  return novo;
}

// ---------- limites ----------

function limitarFrentes(movel, catalogo) {
  if (!movel.colunas.length) return movel;
  let novo = definirColunas(movel, movel.colunas.length, catalogo);
  novo.colunas.forEach((c) => dividirColuna(c, novo.altura, catalogo));
  return novo;
}

// Medida em centímetros para os avisos do editor (uma casa só quando precisa).
const fmtCm = (n) => String(Math.round(n * 1000) / 10).replace('.', ',');

export function limitarMovel(movel, catalogo, comodo) {
  const def = catalogo.modulos[movel.tipo];
  const avisos = [];
  const m = copiar(movel);
  const nome = def.nome;

  const campos = [['largura', 'Largura'], ['altura', 'Altura'], ['profundidade', 'Profundidade'], ['elevacao', 'Elevação']];
  for (const [campo, rotulo] of campos) {
    const [padrao, min, max] = def[campo];
    const original = num(m[campo], padrao);
    const v = limitar(original, min, max);
    m[campo] = v;
    if (Math.abs(v - original) > EPS) {
      avisos.push(`${nome}: ${rotulo.toLowerCase()} ajustada para ${fmtCm(v)} cm (${original > max ? 'máximo' : 'mínimo'} do módulo).`);
    }
  }

  if (comodo && m.elevacao + m.altura > comodo.altura + EPS) {
    const [, minElev] = def.elevacao;
    const elev = Math.max(minElev, comodo.altura - m.altura);
    m.elevacao = elev;
    if (elev + m.altura > comodo.altura + EPS) {
      m.altura = Math.max(def.altura[1], comodo.altura - elev);
    }
    avisos.push(`${nome}: ajustado para caber no pé-direito de ${fmtCm(comodo.altura)} cm.`);
  }

  if (m.parede === null || m.parede === undefined) {
    m.parede = null;
    m.rotacao = [0, 90, 180, 270].includes(m.rotacao) ? m.rotacao : 0;
    m.posicao = 0;
    delete m.recuo;
    if (comodo) {
      const girado = m.rotacao === 90 || m.rotacao === 270;
      const lx = girado ? m.profundidade : m.largura;
      const lz = girado ? m.largura : m.profundidade;
      const x = limitar(num(m.x, 0), 0, Math.max(0, comodo.largura - lx));
      const z = limitar(num(m.z, 0), 0, Math.max(0, comodo.profundidade - lz));
      if (Math.abs(x - num(m.x, 0)) > EPS || Math.abs(z - num(m.z, 0)) > EPS) {
        avisos.push(`${nome}: posição ajustada para ficar dentro do cômodo.`);
      }
      m.x = arred(x);
      m.z = arred(z);
    }
  } else {
    m.rotacao = m.parede * 90;
    delete m.x;
    delete m.z;
    if (m.recuo === undefined) delete m.recuo;
    else {
      const fundo = comodo ? (m.parede % 2 === 0 ? comodo.profundidade : comodo.largura) - m.profundidade : Infinity;
      m.recuo = arred(limitar(num(m.recuo, 0), 0, Math.max(0, fundo)));
      if (!m.recuo) delete m.recuo;
    }
    if (comodo) {
      const comprimento = m.parede % 2 === 0 ? comodo.largura : comodo.profundidade;
      const maxPos = comprimento - m.largura;
      if (maxPos < 0) {
        avisos.push(`${nome}: não cabe nesta parede (${fmtCm(comprimento)} cm).`);
        m.posicao = 0;
      } else {
        const pos = limitar(num(m.posicao, 0), 0, maxPos);
        if (Math.abs(pos - num(m.posicao, 0)) > EPS) avisos.push(`${nome}: posição ajustada para ficar dentro da parede.`);
        m.posicao = arred(pos);
      }
    } else {
      m.posicao = Math.max(0, num(m.posicao, 0));
    }
  }

  const antes = JSON.stringify(m.colunas);
  const final = limitarFrentes(m, catalogo);
  if (JSON.stringify(final.colunas) !== antes) avisos.push(`${nome}: frentes reajustadas aos limites de largura e altura.`);
  return { movel: final, avisos };
}

// Um móvel mudou de largura: os que estavam encostados depois dele, na mesma parede, acompanham, e os
// que ele alcançaria dão lugar. Se não couberem na parede, ninguém sai do lugar (o editor avisa).
export function acomodarVizinhos(comodo, antes, depois) {
  if (depois.parede === null || antes.parede !== depois.parede || antes.largura === depois.largura) return comodo.moveis;
  const comprimento = depois.parede % 2 === 0 ? comodo.largura : comodo.profundidade;
  const mexidos = [{ m: antes, fim: antes.posicao + antes.largura, novoFim: depois.posicao + depois.largura }];
  const posicoes = new Map();
  const fila = comodo.moveis.filter((m) => m.id !== antes.id && m.parede === antes.parede && m.posicao >= antes.posicao + antes.largura - 0.002)
    .sort((a, b) => a.posicao - b.posicao);
  for (const m of fila) {
    const daFaixa = mexidos.filter((x) => m.posicao >= x.fim - 0.002
      && sobrepoe(m.elevacao, m.elevacao + m.altura, x.m.elevacao, x.m.elevacao + x.m.altura));
    if (!daFaixa.length) continue;
    const novoFim = Math.max(...daFaixa.map((x) => x.novoFim));
    if (!daFaixa.some((x) => m.posicao - x.fim < 0.002) && novoFim <= m.posicao) continue;
    const posicao = arred(novoFim);
    if (posicao + m.largura > comprimento + EPS) return comodo.moveis;
    posicoes.set(m.id, posicao);
    mexidos.push({ m, fim: m.posicao + m.largura, novoFim: posicao + m.largura });
  }
  return comodo.moveis.map((m) => (posicoes.has(m.id) ? { ...m, posicao: posicoes.get(m.id) } : m));
}

// ---------- serialização ----------

export function serializar(projeto) {
  return JSON.stringify(projeto);
}

export function desserializar(txt) {
  let obj;
  try {
    obj = JSON.parse(txt);
  } catch {
    return { projeto: criarProjeto(), aviso: 'O arquivo do projeto está ilegível. Começando um projeto vazio.' };
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { projeto: criarProjeto(), aviso: 'O arquivo do projeto não tem o formato esperado. Começando um projeto vazio.' };
  }
  if (obj.versao !== VERSAO) {
    return { projeto: criarProjeto(), aviso: 'Este projeto foi salvo em outra versão do editor e não pode ser aberto. Começando um projeto vazio.' };
  }
  if (!Array.isArray(obj.comodos)) {
    return { projeto: criarProjeto(), aviso: 'O projeto salvo está incompleto. Começando um projeto vazio.' };
  }
  const projeto = {
    ...obj,
    nome: typeof obj.nome === 'string' ? obj.nome : '',
    cidade: typeof obj.cidade === 'string' ? obj.cidade : '',
    observacoes: typeof obj.observacoes === 'string' ? obj.observacoes : '',
  };
  return { projeto, aviso: null };
}

// ---------- textos ----------

const MEDIDAS = (m) => `${fmt(m.largura)} × ${fmt(m.altura)} × ${fmt(m.profundidade)}`;
const SIGLA_ABRE = { esquerda: 'esq.', direita: 'dir.', cima: 'cima', baixo: 'baixo' };

// "1 gaveta de 80 × 20 cm + 2 portas (esq./dir.) de 40 × 57 cm": as iguais ficam juntas, com a medida real de cada uma.
function descreverFrentes(movel, catalogo) {
  const todas = pecasDe(movel, catalogo);
  if (!todas.length) return '—';
  const grupos = [
    ['porta', 'porta', 'portas'],
    ['gaveta', 'gaveta', 'gavetas'],
    ['basculante', 'basculante', 'basculantes'],
    ['nicho', 'nicho', 'nichos'],
  ];
  const partes = [];
  for (const [tipo, um, varios] of grupos) {
    const porMedida = new Map();
    todas.filter((f) => f.tipo === tipo).forEach((f) => {
      const medida = `${fmtCm(f.largura)} × ${fmtCm(f.altura)} cm`;
      porMedida.set(medida, [...(porMedida.get(medida) ?? []), f]);
    });
    for (const [medida, lista] of porMedida) {
      const abre = tipo === 'porta' || tipo === 'basculante' ? ` (${lista.map((f) => SIGLA_ABRE[f.abre]).join('/')})` : '';
      partes.push(`${plural(lista.length, um, varios)}${abre} de ${medida}`);
    }
  }
  return partes.join(' + ');
}

function descreverPosicao(movel) {
  if (movel.parede === null) return `Livre (x ${fmt(movel.x ?? 0)} m, z ${fmt(movel.z ?? 0)} m)`;
  return `Parede ${NOMES_PAREDE[movel.parede]}, a ${fmt(movel.posicao)} m do canto`;
}

const ehPlanejado = (m, catalogo) => (catalogo.modulos[m.tipo]?.grupo ?? 'planejado') === 'planejado';

// Cor própria do item (inox, tecido cinza...), como aparece nas tabelas.
function nomesDeCor(m, catalogo) {
  const grupo = (catalogo.modulos[m.tipo]?.cor ?? []).find((g) => g !== 'madeira');
  return catalogo.cores?.[grupo]?.find((c) => c.id === m.cor)?.nome ?? '';
}

// "3 móveis", ou "3 móveis e 2 outros itens" quando há eletros, camas, louças...
export function contarItens(moveis, catalogo) {
  const n = moveis.filter((m) => ehPlanejado(m, catalogo)).length;
  const outros = moveis.length - n;
  if (!outros) return plural(n, 'móvel', 'móveis');
  return `${plural(n, 'móvel planejado', 'móveis planejados')} e ${plural(outros, 'outro item', 'outros itens')}`;
}

export function tabelaMoveis(comodo, catalogo) {
  return comodo.moveis.map((m) => ({
    planejado: ehPlanejado(m, catalogo),
    nome: catalogo.modulos[m.tipo]?.nome ?? m.tipo,
    medidas: MEDIDAS(m),
    frentes: descreverFrentes(m, catalogo),
    mdf: m.mdf,
    puxador: m.puxador,
    cor: nomesDeCor(m, catalogo),
    madeira: Boolean(catalogo.modulos[m.tipo]?.cor?.includes('madeira')),
    posicao: descreverPosicao(m),
  }));
}

export function resumoTexto(projeto, catalogo) {
  const linhas = ['Projeto de móveis planejados'];
  if (projeto.nome) linhas.push(`Projeto: ${projeto.nome}`);
  if (projeto.cidade) linhas.push(`Cidade: ${projeto.cidade}`);
  linhas.push('');
  for (const c of projeto.comodos) {
    linhas.push(`${c.nome} ${fmt(c.largura)} × ${fmt(c.profundidade)} m (pé-direito ${fmt(c.altura)}): ${contarItens(c.moveis, catalogo)}`);
  }
  linhas.push('');
  linhas.push(`Total: ${plural(projeto.comodos.length, 'cômodo', 'cômodos')}, ${contarItens(projeto.comodos.flatMap((c) => c.moveis), catalogo)}.`);
  if (projeto.observacoes) linhas.push(`Observações: ${projeto.observacoes}`);
  return linhas.join('\n');
}
