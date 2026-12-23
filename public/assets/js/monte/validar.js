// Validação do projeto (esquema, faixas e contagens), compartilhada entre o navegador e a API.
// Módulo puro: sem DOM e sem importar nada.

const MAX_COMODOS = 6;
const MAX_MOVEIS = 40;
const MAX_OBSTACULOS = 40;
const MAX_COLUNAS = 30;
const MAX_FRENTES = 20;
const MAX_ERROS = 30;
const EPS = 1e-6;
const TOL_SOMA = 0.01;

const ID_TEXTO = /^[A-Za-z0-9_-]{1,40}$/;
const ID_ACABAMENTO = /^[a-z0-9-]{1,40}$/;
const TIPOS_FRENTE = ['porta', 'gaveta', 'basculante', 'nicho'];
const ABRE = {
  porta: ['esquerda', 'direita'],
  basculante: ['cima', 'baixo'],
  gaveta: ['baixo'],
  nicho: ['baixo'],
};
const TIPOS_OBSTACULO = ['coluna', 'janela', 'porta', 'viga'];

const numero = (v) => typeof v === 'number' && Number.isFinite(v);
const objeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const naFaixa = (v, min, max) => numero(v) && v >= min - EPS && v <= max + EPS;
const fmt = (n) => String(Math.round(n * 1000) / 1000).replace('.', ',');

export function validarProjeto(obj, catalogo) {
  const erros = [];
  const erro = (msg) => {
    if (erros.length < MAX_ERROS) erros.push(msg);
  };

  if (!objeto(obj)) return { ok: false, erros: ['O projeto deve ser um objeto.'] };
  if (obj.versao !== 1) erro('Versão do projeto não suportada.');
  for (const [campo, max] of [['nome', 80], ['cidade', 80], ['observacoes', 2000]]) {
    const v = obj[campo];
    if (v === undefined) continue;
    if (typeof v !== 'string') erro(`O campo "${campo}" deve ser texto.`);
    else if (v.length > max) erro(`O campo "${campo}" passa de ${max} caracteres.`);
  }
  if (!Array.isArray(obj.comodos)) {
    erro('A lista de cômodos é obrigatória.');
    return { ok: false, erros };
  }
  if (obj.comodos.length > MAX_COMODOS) erro(`Máximo de ${MAX_COMODOS} cômodos por projeto.`);
  obj.comodos.slice(0, MAX_COMODOS).forEach((c, i) => validarComodo(c, i, catalogo, erro));
  return { ok: erros.length === 0, erros };
}

function validarComodo(c, i, catalogo, erro) {
  const p = `Cômodo ${i + 1}`;
  if (!objeto(c)) return erro(`${p}: formato inválido.`);
  if (typeof c.id !== 'string' || !ID_TEXTO.test(c.id)) erro(`${p}: identificador inválido.`);
  if (typeof c.nome !== 'string' || c.nome.length > 60) erro(`${p}: nome inválido (texto de até 60 caracteres).`);
  if (c.tipo !== undefined && !Object.hasOwn(catalogo.ambientes, c.tipo)) erro(`${p}: tipo de cômodo desconhecido.`);
  for (const campo of ['corParede', 'piso']) {
    if (c[campo] !== undefined && (typeof c[campo] !== 'string' || !ID_ACABAMENTO.test(c[campo]))) erro(`${p}: "${campo}" inválido.`);
  }
  if (c.semJanela !== undefined && typeof c.semJanela !== 'boolean') erro(`${p}: "semJanela" deve ser verdadeiro ou falso.`);
  const lim = catalogo.comodo;
  if (!naFaixa(c.largura, lim.ladoMin, lim.ladoMax)) erro(`${p}: largura deve ser um número entre ${fmt(lim.ladoMin)} e ${fmt(lim.ladoMax)} m.`);
  if (!naFaixa(c.profundidade, lim.ladoMin, lim.ladoMax)) erro(`${p}: profundidade deve ser um número entre ${fmt(lim.ladoMin)} e ${fmt(lim.ladoMax)} m.`);
  if (!naFaixa(c.altura, lim.peDireitoMin, lim.peDireitoMax)) erro(`${p}: pé-direito deve ser um número entre ${fmt(lim.peDireitoMin)} e ${fmt(lim.peDireitoMax)} m.`);

  if (!Array.isArray(c.obstaculos)) erro(`${p}: lista de obstáculos inválida.`);
  else if (c.obstaculos.length > MAX_OBSTACULOS) erro(`${p}: máximo de ${MAX_OBSTACULOS} obstáculos.`);
  else c.obstaculos.forEach((o, j) => validarObstaculo(o, `${p}, obstáculo ${j + 1}`, erro));

  if (!Array.isArray(c.moveis)) return erro(`${p}: lista de móveis inválida.`);
  if (c.moveis.length > MAX_MOVEIS) return erro(`${p}: máximo de ${MAX_MOVEIS} móveis por cômodo.`);
  const ids = new Set();
  c.moveis.forEach((m, j) => {
    validarMovel(m, `${p}, móvel ${j + 1}`, catalogo, erro);
    if (objeto(m) && typeof m.id === 'string') {
      if (ids.has(m.id)) erro(`${p}, móvel ${j + 1}: identificador repetido.`);
      ids.add(m.id);
    }
  });
}

function validarObstaculo(o, p, erro) {
  if (!objeto(o)) return erro(`${p}: formato inválido.`);
  if (!TIPOS_OBSTACULO.includes(o.tipo)) erro(`${p}: tipo inválido.`);
  if (o.parede !== null && ![0, 1, 2, 3].includes(o.parede)) erro(`${p}: parede inválida.`);
  for (const campo of ['x', 'y', 'elevacao']) {
    if (!naFaixa(o[campo], 0, 20)) erro(`${p}: "${campo}" deve ser um número entre 0 e 20 m.`);
  }
  for (const campo of ['largura', 'profundidade', 'altura']) {
    if (!numero(o[campo]) || o[campo] <= 0 || o[campo] > 20) erro(`${p}: "${campo}" deve ser um número maior que 0 e até 20 m.`);
  }
}

function validarMovel(m, p, catalogo, erro) {
  if (!objeto(m)) return erro(`${p}: formato inválido.`);
  if (typeof m.id !== 'string' || !ID_TEXTO.test(m.id)) erro(`${p}: identificador inválido.`);
  const def = Object.hasOwn(catalogo.modulos, m.tipo) ? catalogo.modulos[m.tipo] : null;
  if (!def) return erro(`${p}: tipo de móvel desconhecido.`);
  if (m.parede !== null && ![0, 1, 2, 3].includes(m.parede)) erro(`${p}: parede inválida.`);
  if (!numero(m.posicao) || m.posicao < 0 || m.posicao > 20) erro(`${p}: posição deve ser um número entre 0 e 20 m.`);
  if (m.parede === null && (!naFaixa(m.x, 0, 20) || !naFaixa(m.z, 0, 20))) erro(`${p}: x e z devem ser números entre 0 e 20 m.`);
  if (![0, 90, 180, 270].includes(m.rotacao)) erro(`${p}: rotação inválida.`);
  for (const campo of ['largura', 'altura', 'profundidade', 'elevacao']) {
    const [, min, max] = def[campo];
    if (!naFaixa(m[campo], min, max)) erro(`${p} (${def.nome}): ${campo} deve ser um número entre ${fmt(min)} e ${fmt(max)} m.`);
  }
  for (const campo of ['mdf', 'puxador']) {
    if (typeof m[campo] !== 'string' || !ID_ACABAMENTO.test(m[campo])) erro(`${p}: "${campo}" inválido.`);
  }
  if (m.cor !== undefined && (typeof m.cor !== 'string' || !ID_ACABAMENTO.test(m.cor))) erro(`${p}: cor inválida.`);
  if (m.recuo !== undefined && !naFaixa(m.recuo, 0, 20)) erro(`${p}: distância da parede inválida.`);
  if (typeof m.tampo !== 'boolean') erro(`${p}: "tampo" deve ser verdadeiro ou falso.`);

  if (!Array.isArray(m.colunas)) return erro(`${p}: lista de colunas inválida.`);
  if (m.colunas.length > MAX_COLUNAS) return erro(`${p}: máximo de ${MAX_COLUNAS} colunas.`);
  if (m.colunas.length && !objeto(m.colunas[0])) return erro(`${p}: coluna inválida.`);
  let soma = 0;
  m.colunas.forEach((col, j) => {
    const pc = `${p}, coluna ${j + 1}`;
    if (!objeto(col) || !Array.isArray(col.frentes)) return erro(`${pc}: formato inválido.`);
    if (!numero(col.largura) || col.largura <= 0 || col.largura > 1) return erro(`${pc}: largura (fração) inválida.`);
    soma += col.largura;
    if (col.frentes.length < 1 || col.frentes.length > MAX_FRENTES) return erro(`${pc}: deve ter de 1 a ${MAX_FRENTES} frentes.`);
    validarFrentes(col, numero(m.largura) ? col.largura * m.largura : 0, numero(m.altura) ? m.altura : 0, pc, catalogo, erro);
  });
  if (m.colunas.length && Math.abs(soma - 1) > TOL_SOMA) erro(`${p}: as larguras das colunas devem somar 1.`);
}

function validarFrentes(col, larguraM, alturaMovel, p, catalogo, erro) {
  const lim = catalogo.frentes;
  let soma = 0;
  col.frentes.forEach((f, k) => {
    const pf = `${p}, frente ${k + 1}`;
    if (!objeto(f) || !TIPOS_FRENTE.includes(f.tipo)) return erro(`${pf}: tipo inválido.`);
    if (!numero(f.altura) || f.altura <= 0 || f.altura > 1) return erro(`${pf}: altura (fração) inválida.`);
    if (!ABRE[f.tipo].includes(f.abre)) erro(`${pf}: abertura inválida para ${f.tipo}.`);
    soma += f.altura;
    const h = f.altura * alturaMovel;
    if (f.tipo === 'porta') {
      if (larguraM < lim.porta.larguraMin - EPS || larguraM > lim.porta.larguraMax + EPS) erro(`${pf}: porta deve ter de ${fmt(lim.porta.larguraMin)} a ${fmt(lim.porta.larguraMax)} m de largura.`);
      if (h > lim.porta.alturaMax + EPS) erro(`${pf}: porta passa de ${fmt(lim.porta.alturaMax)} m de altura.`);
    } else if (f.tipo === 'gaveta') {
      if (larguraM > lim.gaveta.larguraMax + EPS) erro(`${pf}: gaveta passa de ${fmt(lim.gaveta.larguraMax)} m de largura.`);
      if (h < lim.gaveta.alturaMin - 0.01 || h > lim.gaveta.alturaMax + EPS) erro(`${pf}: gaveta deve ter de ${fmt(lim.gaveta.alturaMin)} a ${fmt(lim.gaveta.alturaMax)} m de altura.`);
    } else if (f.tipo === 'basculante') {
      if (larguraM > lim.basculante.larguraMax + EPS || h > lim.basculante.alturaMax + EPS) erro(`${pf}: basculante passa de ${fmt(lim.basculante.larguraMax)} × ${fmt(lim.basculante.alturaMax)} m.`);
    }
  });
  if (Math.abs(soma - 1) > TOL_SOMA) erro(`${p}: as alturas das frentes devem somar 1.`);
}
