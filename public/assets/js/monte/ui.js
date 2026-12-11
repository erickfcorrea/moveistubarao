// Interface do "Monte seu projeto": tela inicial, abas do cômodo, catálogo, edição do móvel,
// planta e dados do envio. Estado único com atualização imutável; cada mudança redesenha o
// painel, sincroniza a cena 3D e salva no navegador (localStorage, com espera de 400 ms).
import {
  criarComodo, criarMovel, caixaPlanta, sobreposicoes, definirColunas, trocarFrente, moverFrente,
  definirAbertura, limitarMovel, serializar,
} from './modelo.js';
import { plantaSVG } from './planta.js';
import { validarProjeto } from './validar.js';
import {
  gerarPacote, baixarPDF, tirarFoto, enviar, mensagemWhatsApp, linkWhatsApp, tempoDeMontagem, TEMPO_MINIMO,
} from './exportar.js';

export const CHAVE_SALVO = 'monte-projeto-v1';
// Início da montagem (epoch ms), gravado uma vez e mantido entre recargas (tempo mínimo do envio).
export const CHAVE_INICIO = 'monte-inicio-v1';
const MAX_COMODOS = 6;
const MAX_MOVEIS = 40;
const MAX_OBSTACULOS = 40;
const ESPERA_SALVAR = 400;
const NOMES_PAREDE = ['Fundo', 'Direita', 'Frente', 'Esquerda'];
const NOMES_FRENTE = { porta: 'Porta', gaveta: 'Gaveta', basculante: 'Basculante', nicho: 'Nicho aberto' };
const NOMES_ABRE = { esquerda: 'Dobradiça à esquerda', direita: 'Dobradiça à direita', cima: 'Abre para cima', baixo: 'Abre para baixo' };
const ABRE_DE = { porta: ['esquerda', 'direita'], basculante: ['cima', 'baixo'] };
const NOMES_OBST = { coluna: 'Coluna', janela: 'Janela', porta: 'Porta', viga: 'Viga' };
const ABAS = [['comodo', 'Cômodo'], ['moveis', 'Móveis'], ['editar', 'Editar'], ['planta', 'Planta'], ['enviar', 'Enviar']];

// ---------- utilitários ----------
const copiar = (o) => JSON.parse(JSON.stringify(o));
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const arred = (v) => Math.round(v * 1000) / 1000;
const fmt = (n) => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lerNumero = (v) => {
  const n = parseFloat(String(v).trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const novoId = (p) => `${p}_${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`;

// Dá ids novos ao cômodo e aos móveis (os modelos de partida têm ids fixos).
export function renovarIds(comodo) {
  const c = copiar(comodo);
  c.id = novoId('c');
  c.moveis.forEach((m) => { m.id = novoId('m'); });
  return c;
}

// Lugar para um móvel novo: o primeiro vão livre nas paredes (fundo, esquerda, direita, frente),
// entre móveis da mesma faixa de altura. Sem vão, fica no começo da parede do fundo.
export function lugarParaNovo(comodo, movel) {
  if (movel.tipo === 'ilha') {
    return { parede: null, x: arred(Math.max(0, (comodo.largura - movel.largura) / 2)), z: arred(Math.max(0, (comodo.profundidade - movel.profundidade) / 2)) };
  }
  for (const parede of [0, 3, 1, 2]) {
    const comp = parede % 2 === 0 ? comodo.largura : comodo.profundidade;
    const ocupados = comodo.moveis
      .filter((m) => m.parede === parede && m.elevacao < movel.elevacao + movel.altura && movel.elevacao < m.elevacao + m.altura)
      .map((m) => [m.posicao, m.posicao + m.largura])
      .sort((a, b) => a[0] - b[0]);
    let pos = 0;
    for (const [a, b] of ocupados) {
      if (a - pos >= movel.largura - 1e-9) break;
      pos = Math.max(pos, b);
    }
    if (pos + movel.largura <= comp + 1e-9) return { parede, posicao: arred(pos) };
  }
  return { parede: 0, posicao: 0 };
}

// Muda a altura (m) de uma frente e redistribui o resto entre as outras da coluna.
export function alturaDaFrente(movel, c, i, metros, catalogo) {
  const m = copiar(movel);
  const col = m.colunas[c];
  if (!col || col.frentes.length < 2 || !col.frentes[i]) return m;
  const f = col.frentes[i];
  let min = 0.05;
  if (f.tipo === 'gaveta') min = catalogo.frentes.gaveta.alturaMin;
  const alvo = limitar(metros, min, m.altura - 0.05 * (col.frentes.length - 1)) / m.altura;
  const resto = 1 - f.altura;
  const novoResto = 1 - alvo;
  col.frentes.forEach((x, j) => {
    if (j === i) x.altura = alvo;
    else x.altura = resto > 1e-9 ? (x.altura * novoResto) / resto : novoResto / (col.frentes.length - 1);
  });
  return m;
}

function normalizarColuna(col) {
  const soma = col.frentes.reduce((s, f) => s + f.altura, 0) || 1;
  col.frentes.forEach((f) => { f.altura /= soma; });
}

// ---------- interface ----------
export function iniciarUI(raiz, { estado: inicial, catalogo, acabamentos, cena: carregarCena }) {
  const el = (sel) => raiz.querySelector(sel);
  const inicio = el('[data-inicio]');
  const editor = el('[data-editor]');
  const conteudo = el('[data-conteudo]');
  const listaComodos = el('[data-comodos]');
  const abasEl = el('[data-abas]');
  const carga = el('[data-carga]');
  const erroCena = el('[data-erro-cena]');
  const avisoInicio = el('[data-aviso]');
  const btVoltar = el('[data-voltar]');
  const formVazio = el('[data-form-vazio]');
  const btPortas = el('[data-portas]');
  const nomeMovel = (m) => catalogo.modulos[m.tipo]?.nome ?? m.tipo;
  const mdfs = acabamentos.mdf ?? [];
  const puxadores = acabamentos.puxadores ?? [];

  let estado = {
    projeto: inicial.projeto,
    comodoId: inicial.projeto.comodos[0]?.id ?? null,
    sel: null,
    aba: 'moveis',
    avisos: [],
    nota: inicial.aviso ?? null,
  };
  let cena = null;
  let carregando = null;
  let timerSalvar = 0;
  // Envio: fora do `estado` para que o progresso não redesenhe o painel nem a cena.
  // fase: ocioso | trabalhando | erro | enviado
  let envio = { fase: 'ocioso', msg: '' };
  let exportando = false;
  const inicioPagina = Date.now();
  function inicioSalvo() {
    try {
      let v = Number(localStorage.getItem(CHAVE_INICIO));
      if (!v) { v = Date.now(); localStorage.setItem(CHAVE_INICIO, String(v)); }
      return v;
    } catch { return NaN; }
  }
  // Projeto novo (sem cômodos) começa a contar agora, sem herdar o início de um projeto antigo.
  function reiniciarMontagem() {
    try { localStorage.setItem(CHAVE_INICIO, String(Date.now())); } catch { /* sem armazenamento */ }
  }
  if (!inicial.projeto.comodos.length) reiniciarMontagem(); else inicioSalvo();

  // ---------- estado ----------
  const obter = () => estado;
  function salvar() {
    clearTimeout(timerSalvar);
    timerSalvar = 0;
    try { localStorage.setItem(CHAVE_SALVO, serializar(estado.projeto)); } catch { /* sem armazenamento */ }
  }
  function atualizar(fn) {
    const antes = estado.projeto;
    estado = fn(estado);
    if (estado.projeto !== antes) {
      clearTimeout(timerSalvar);
      timerSalvar = setTimeout(salvar, ESPERA_SALVAR);
    }
    renderizar();
  }
  addEventListener('pagehide', () => { if (timerSalvar) salvar(); });

  const comodoDe = (s) => s.projeto.comodos.find((c) => c.id === s.comodoId) ?? s.projeto.comodos[0] ?? null;

  // Troca o cômodo atual por fn(cômodo) dentro de um novo projeto.
  function comComodo(s, fn) {
    const atual = comodoDe(s);
    const comodos = s.projeto.comodos.map((c) => (c === atual ? fn(copiar(c)) : c));
    return { ...s, projeto: { ...s.projeto, comodos } };
  }

  function editarMovel(id, fn) {
    atualizar((s) => {
      let avisos = [];
      const novo = comComodo(s, (c) => {
        const i = c.moveis.findIndex((m) => m.id === id);
        if (i < 0) return c;
        const r = limitarMovel(fn(copiar(c.moveis[i])), catalogo, c);
        c.moveis[i] = r.movel;
        avisos = r.avisos;
        return c;
      });
      return { ...novo, avisos, nota: null };
    });
  }

  // Medidas do cômodo mudaram: reajusta móveis e obstáculos para dentro dele.
  function reajustarComodo(c) {
    const avisos = [];
    c.moveis = c.moveis.map((m) => {
      const r = limitarMovel(m, catalogo, c);
      avisos.push(...r.avisos);
      return r.movel;
    });
    c.obstaculos = c.obstaculos.map((o) => limitarObstaculo(o, c));
    return avisos;
  }

  function limitarObstaculo(o, c) {
    const n = { ...o };
    n.largura = limitar(n.largura, 0.05, c.largura);
    n.profundidade = limitar(n.profundidade, 0.05, c.profundidade);
    n.altura = limitar(n.altura, 0.05, c.altura);
    n.x = arred(limitar(n.x, 0, c.largura - n.largura));
    n.y = arred(limitar(n.y, 0, c.profundidade - n.profundidade));
    n.elevacao = arred(limitar(n.elevacao, 0, c.altura - n.altura));
    return n;
  }

  function novoObstaculo(tipo, c) {
    const H = c.altura;
    const base = {
      coluna: { parede: null, x: 0, y: 0, largura: 0.3, profundidade: 0.3, altura: H, elevacao: 0 },
      janela: { parede: 0, x: Math.max(0, c.largura / 2 - 0.6), y: 0, largura: 1.2, profundidade: 0.1, altura: 1.2, elevacao: 1 },
      porta: { parede: 2, x: Math.max(0, c.largura - 1.1), y: c.profundidade - 0.1, largura: 0.8, profundidade: 0.1, altura: Math.min(2.1, H), elevacao: 0 },
      viga: { parede: null, x: 0, y: Math.max(0, c.profundidade / 2 - 0.1), largura: c.largura, profundidade: 0.2, altura: 0.3, elevacao: H - 0.3 },
    }[tipo];
    return limitarObstaculo({ tipo, ...base }, c);
  }

  // ---------- cena ----------
  async function garantirCena() {
    if (cena) return cena;
    if (!carregando) {
      carga.hidden = false;
      erroCena.hidden = true;
      carregando = carregarCena({
        aoSelecionar: (id) => atualizar((s) => ({ ...s, sel: id, aba: id ? 'editar' : s.aba, avisos: [] })),
        aoMover: (id, nova) => editarMovel(id, (m) => ({ ...m, ...nova })),
      }).then((c) => {
        cena = c;
        carga.hidden = true;
        sincronizarCena();
        return c;
      }).catch((e) => {
        console.warn('[monte]', e);
        carregando = null;
        carga.hidden = true;
        erroCena.hidden = false;
      });
    }
    return carregando;
  }

  function conflitosDe(comodo) {
    const ids = new Set();
    for (const par of sobreposicoes(comodo)) par.forEach((id) => { if (!id.startsWith('o_')) ids.add(id); });
    return ids;
  }

  function sincronizarCena() {
    const comodo = comodoDe(estado);
    if (!cena || !comodo || editor.hidden || exportando) return;
    cena.desenhar(estado.projeto, comodo.id);
    cena.definirConflitos([...conflitosDe(comodo)]);
    cena.selecionar(estado.sel);
  }

  // ---------- telas ----------
  function mostrarInicio(adicionando) {
    inicio.hidden = false;
    editor.hidden = true;
    btVoltar.hidden = !adicionando;
    const nome = formVazio.querySelector('[name="nome"]');
    nome.value = estado.projeto.comodos.length ? `Cômodo ${estado.projeto.comodos.length + 1}` : 'Cômodo';
  }
  function mostrarEditor() {
    inicio.hidden = true;
    editor.hidden = false;
    // a tela inicial é mais longa: volta ao topo para o editor ocupar a tela inteira
    scrollTo(0, 0);
    garantirCena();
    renderizar();
  }

  function adicionarComodo(comodo) {
    if (estado.projeto.comodos.length >= MAX_COMODOS) return;
    if (!estado.projeto.comodos.length) reiniciarMontagem();
    atualizar((s) => ({
      ...s,
      projeto: { ...s.projeto, comodos: [...s.projeto.comodos, comodo] },
      comodoId: comodo.id,
      sel: null,
      aba: comodo.moveis.length ? 'editar' : 'moveis',
      avisos: [],
      nota: null,
    }));
    mostrarEditor();
  }

  // Modelos de partida
  raiz.querySelectorAll('[data-modelo]').forEach((bt) => {
    bt.addEventListener('click', async () => {
      bt.disabled = true;
      try {
        const r = await fetch(`assets/data/modelos-monte/${bt.dataset.modelo}.json`, { cache: 'force-cache' });
        if (!r.ok) throw new Error(String(r.status));
        const dados = await r.json();
        const c = dados.comodos?.[0];
        if (!c || !validarProjeto({ ...dados, comodos: [c] }, catalogo).ok) throw new Error('modelo inválido');
        adicionarComodo(renovarIds(c));
      } catch (e) {
        console.warn('[monte]', e);
        avisoInicio.textContent = 'Não foi possível carregar esse modelo. Tente de novo ou comece com o cômodo vazio.';
        avisoInicio.hidden = false;
      } finally {
        bt.disabled = false;
      }
    });
  });

  formVazio.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(formVazio);
    const lim = catalogo.comodo;
    const largura = lerNumero(f.get('largura'));
    const profundidade = lerNumero(f.get('profundidade'));
    const altura = lerNumero(f.get('altura'));
    const erros = [];
    if (largura === null || largura < lim.ladoMin || largura > lim.ladoMax) erros.push(`largura de ${fmt(lim.ladoMin)} a ${fmt(lim.ladoMax)} m`);
    if (profundidade === null || profundidade < lim.ladoMin || profundidade > lim.ladoMax) erros.push(`profundidade de ${fmt(lim.ladoMin)} a ${fmt(lim.ladoMax)} m`);
    if (altura === null || altura < lim.peDireitoMin || altura > lim.peDireitoMax) erros.push(`pé-direito de ${fmt(lim.peDireitoMin)} a ${fmt(lim.peDireitoMax)} m`);
    if (erros.length) {
      avisoInicio.textContent = `Confira as medidas: ${erros.join('; ')}.`;
      avisoInicio.hidden = false;
      return;
    }
    avisoInicio.hidden = true;
    const nome = String(f.get('nome') || '').trim().slice(0, 60) || 'Cômodo';
    adicionarComodo(criarComodo({ nome, largura, profundidade, altura }, catalogo));
  });
  btVoltar.addEventListener('click', mostrarEditor);

  // Barra da câmera
  raiz.querySelectorAll('[data-vista]').forEach((bt) => bt.addEventListener('click', () => {
    raiz.querySelectorAll('[data-vista]').forEach((b) => b.setAttribute('aria-pressed', String(b === bt)));
    cena?.vista(bt.dataset.vista);
  }));
  btPortas.addEventListener('click', () => {
    if (!cena) return;
    const abriu = cena.alternarPortas(estado.sel ?? undefined);
    btPortas.textContent = abriu ? 'Fechar portas' : 'Abrir portas';
  });
  el('[data-tentar]').addEventListener('click', garantirCena);

  // ---------- renderização do painel ----------
  function campoNumero({ k, rotulo, valor, acao, extra = '', faixa = null, passo = true }) {
    const id = `mt-${k}`;
    const dica = faixa ? `<span class="mt-faixa">${fmt(faixa[0])} a ${fmt(faixa[1])} m</span>` : '';
    const bt = (d, txt, nomeAcao) => (passo ? `<button type="button" class="mt-passo" data-acao="passo" data-delta="${d}" ${acao} ${extra} data-k="${k}${d > 0 ? '+' : '-'}" aria-label="${nomeAcao} 1 cm em ${esc(rotulo.toLowerCase())}">${txt}</button>` : '');
    return `<div class="mt-campo">
      <label for="${id}">${esc(rotulo)} ${dica}</label>
      <div class="mt-numero">${bt(-0.01, '−', 'Diminuir')}<input id="${id}" type="text" inputmode="decimal" autocomplete="off" value="${fmt(valor)}" data-numero ${acao} ${extra} data-k="${k}"><span class="mt-un" aria-hidden="true">m</span>${bt(0.01, '+', 'Aumentar')}</div>
    </div>`;
  }

  function htmlComodos() {
    const atual = comodoDe(estado);
    const abas = estado.projeto.comodos.map((c) => `<button type="button" class="mt-comodo" data-acao="ir-comodo" data-id="${esc(c.id)}" aria-pressed="${c === atual}" data-k="c-${esc(c.id)}">${esc(c.nome || 'Cômodo')}</button>`);
    if (estado.projeto.comodos.length < MAX_COMODOS) abas.push('<button type="button" class="mt-comodo mt-comodo-novo" data-acao="novo-comodo" data-k="novo-comodo">+ Cômodo</button>');
    return abas.join('');
  }

  function htmlAvisos(comodo) {
    const itens = [...estado.avisos];
    const nomes = new Map(comodo.moveis.map((m) => [m.id, nomeMovel(m)]));
    const nomeDe = (id) => nomes.get(id) ?? `${NOMES_OBST[comodo.obstaculos[Number(id.slice(2))]?.tipo] ?? 'Obstáculo'}`;
    for (const [a, b] of sobreposicoes(comodo)) {
      if (estado.aba === 'editar' && estado.sel && a !== estado.sel && b !== estado.sel) continue;
      itens.push(`${nomeDe(a)} e ${nomeDe(b)} estão no mesmo lugar.`);
    }
    const v = validarProjeto(estado.projeto, catalogo);
    if (!v.ok) itens.push(...v.erros.slice(0, 3));
    if (!itens.length && !estado.nota) return '';
    const nota = estado.nota ? `<p class="mt-nota">${esc(estado.nota)}</p>` : '';
    return `<div class="mt-avisos" role="status">${nota}${itens.length ? `<ul>${itens.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div>`;
  }

  function abaComodo(c) {
    const lim = catalogo.comodo;
    const obst = c.obstaculos.map((o, i) => {
      const a = `data-alvo="obst" data-i="${i}"`;
      const num = (campo, rotulo) => campoNumero({ k: `o${i}-${campo}`, rotulo, valor: o[campo], acao: `data-campo="${campo}"`, extra: a });
      return `<li class="mt-obst">
        <div class="mt-linha">
          <label class="mt-sr" for="mt-o${i}-tipo">Tipo do obstáculo ${i + 1}</label>
          <select id="mt-o${i}-tipo" data-campo="tipo" ${a} data-k="o${i}-tipo">${Object.entries(NOMES_OBST).map(([v, t]) => `<option value="${v}"${v === o.tipo ? ' selected' : ''}>${t}</option>`).join('')}</select>
          <button type="button" class="mt-bt-texto" data-acao="remover-obst" data-i="${i}" data-k="o${i}-rm">Remover</button>
        </div>
        <div class="mt-grade">${num('x', 'Distância da esquerda')}${num('y', 'Distância do fundo')}${num('largura', 'Largura')}${num('profundidade', 'Profundidade')}${num('altura', 'Altura')}${num('elevacao', 'Altura do chão')}</div>
      </li>`;
    }).join('');
    const a = 'data-alvo="comodo"';
    return `<h2 class="mt-titulo">Cômodo</h2>
      <div class="mt-campo"><label for="mt-comodo-nome">Nome</label><input id="mt-comodo-nome" type="text" maxlength="60" value="${esc(c.nome)}" data-campo="nome" ${a} data-k="comodo-nome"></div>
      <div class="mt-grade">
        ${campoNumero({ k: 'comodo-largura', rotulo: 'Largura', valor: c.largura, acao: `data-campo="largura" ${a}`, faixa: [lim.ladoMin, lim.ladoMax] })}
        ${campoNumero({ k: 'comodo-profundidade', rotulo: 'Profundidade', valor: c.profundidade, acao: `data-campo="profundidade" ${a}`, faixa: [lim.ladoMin, lim.ladoMax] })}
        ${campoNumero({ k: 'comodo-altura', rotulo: 'Pé-direito', valor: c.altura, acao: `data-campo="altura" ${a}`, faixa: [lim.peDireitoMin, lim.peDireitoMax] })}
      </div>
      <h3 class="mt-sub">Obstáculos</h3>
      <p class="mt-dica">Colunas, janelas, portas e vigas que os móveis precisam respeitar.</p>
      ${obst ? `<ul class="mt-lista">${obst}</ul>` : ''}
      <div class="mt-chips">${c.obstaculos.length < MAX_OBSTACULOS ? Object.entries(NOMES_OBST).map(([v, t]) => `<button type="button" class="mt-chip" data-acao="add-obst" data-tipo="${v}" data-k="add-obst-${v}">+ ${t}</button>`).join('') : ''}</div>
      <div class="mt-rodape-aba"><button type="button" class="mt-bt-texto mt-perigo" data-acao="excluir-comodo" data-k="excluir-comodo">Excluir este cômodo</button></div>`;
  }

  function abaMoveis(c) {
    const cards = Object.entries(catalogo.modulos).map(([tipo, d]) => `<button type="button" class="mt-modulo" data-acao="add-movel" data-tipo="${tipo}" data-k="add-${tipo}"${c.moveis.length >= MAX_MOVEIS ? ' disabled' : ''}>
        <span class="mt-modulo-nome">${esc(d.nome)}</span>
        <span class="mt-modulo-med">${fmt(d.largura[0])} × ${fmt(d.altura[0])} m</span>
      </button>`).join('');
    const lista = c.moveis.map((m) => `<li><button type="button" class="mt-item${m.id === estado.sel ? ' ativo' : ''}" data-acao="selecionar" data-id="${esc(m.id)}" data-k="sel-${esc(m.id)}">
        <span>${esc(nomeMovel(m))}</span><span class="mt-item-med">${fmt(m.largura)} × ${fmt(m.altura)} × ${fmt(m.profundidade)}</span></button></li>`).join('');
    return `<h2 class="mt-titulo">Adicionar móvel</h2>
      <div class="mt-catalogo">${cards}</div>
      <h3 class="mt-sub">Neste cômodo</h3>
      ${lista ? `<ul class="mt-lista mt-itens">${lista}</ul>` : '<p class="mt-dica">Nenhum móvel ainda. Toque num módulo acima para colocar no cômodo.</p>'}`;
  }

  function htmlFrentes(m) {
    if (!m.colunas.length) return '';
    const a = 'data-alvo="movel"';
    const colunas = m.colunas.map((col, ci) => {
      const n = col.frentes.length;
      const itens = col.frentes.map((f, fi) => ({ f, fi })).reverse().map(({ f, fi }) => {
        const k = `f${ci}-${fi}`;
        const ix = `data-c="${ci}" data-i="${fi}"`;
        const abre = ABRE_DE[f.tipo]
          ? `<label class="mt-sr" for="mt-${k}-abre">Abertura</label><select id="mt-${k}-abre" data-campo="frente-abre" ${a} ${ix} data-k="${k}-abre">${ABRE_DE[f.tipo].map((v) => `<option value="${v}"${v === f.abre ? ' selected' : ''}>${NOMES_ABRE[v]}</option>`).join('')}</select>`
          : '';
        return `<li class="mt-frente">
          <div class="mt-linha">
            <label class="mt-sr" for="mt-${k}-tipo">Tipo da frente</label>
            <select id="mt-${k}-tipo" data-campo="frente-tipo" ${a} ${ix} data-k="${k}-tipo">${Object.entries(NOMES_FRENTE).map(([v, t]) => `<option value="${v}"${v === f.tipo ? ' selected' : ''}>${t}</option>`).join('')}</select>
            ${abre}
          </div>
          <div class="mt-linha">
            ${n > 1 ? campoNumero({ k: `${k}-alt`, rotulo: 'Altura', valor: f.altura * m.altura, acao: `data-campo="frente-altura" ${a}`, extra: ix }) : `<p class="mt-dica">Altura ${fmt(m.altura)} m</p>`}
            <div class="mt-ordem">
              <button type="button" class="mt-ico" data-acao="frente-mover" data-delta="1" ${ix} data-k="${k}-up" aria-label="Subir ${esc(NOMES_FRENTE[f.tipo].toLowerCase())}"${fi === n - 1 ? ' disabled' : ''}>↑</button>
              <button type="button" class="mt-ico" data-acao="frente-mover" data-delta="-1" ${ix} data-k="${k}-down" aria-label="Descer ${esc(NOMES_FRENTE[f.tipo].toLowerCase())}"${fi === 0 ? ' disabled' : ''}>↓</button>
              <button type="button" class="mt-ico" data-acao="frente-remover" ${ix} data-k="${k}-rm" aria-label="Remover ${esc(NOMES_FRENTE[f.tipo].toLowerCase())}"${n < 2 ? ' disabled' : ''}>×</button>
            </div>
          </div>
        </li>`;
      }).join('');
      const titulo = m.colunas.length > 1 ? `<h4 class="mt-col-titulo">Coluna ${ci + 1} <span>${fmt(col.largura * m.largura)} m</span></h4>` : '';
      return `<div class="mt-coluna">${titulo}<ul class="mt-lista">${itens}</ul>
        <button type="button" class="mt-bt-texto" data-acao="frente-add" data-c="${ci}" data-k="f${ci}-add"${n >= 20 ? ' disabled' : ''}>+ Dividir em mais uma frente</button></div>`;
    }).join('');
    return `<h3 class="mt-sub">Colunas e frentes</h3>
      <div class="mt-contador">
        <span id="mt-ncol-rot">Colunas</span>
        <button type="button" class="mt-passo" data-acao="colunas" data-delta="-1" data-k="col-" aria-label="Menos uma coluna"${m.colunas.length < 2 ? ' disabled' : ''}>−</button>
        <output aria-labelledby="mt-ncol-rot" data-k="ncol">${m.colunas.length}</output>
        <button type="button" class="mt-passo" data-acao="colunas" data-delta="1" data-k="col+" aria-label="Mais uma coluna">+</button>
      </div>
      <p class="mt-dica">As frentes aparecem de cima para baixo, como no móvel.</p>
      ${colunas}`;
  }

  function abaEditar(c) {
    const m = c.moveis.find((x) => x.id === estado.sel);
    if (!m) {
      return `<h2 class="mt-titulo">Editar móvel</h2><p class="mt-dica">Toque num móvel no 3D ou escolha um na aba Móveis.</p>
        ${c.moveis.length ? '' : '<button type="button" class="btn btn-primary" data-acao="aba" data-aba="moveis" data-k="ir-moveis">Adicionar um móvel</button>'}`;
    }
    const d = catalogo.modulos[m.tipo];
    const a = 'data-alvo="movel"';
    const med = (campo, rotulo) => (d[campo][1] === d[campo][2] ? '' : campoNumero({ k: `m-${campo}`, rotulo, valor: m[campo], acao: `data-campo="${campo}" ${a}`, faixa: [d[campo][1], d[campo][2]] }));
    const livre = m.parede === null;
    const posicao = livre
      ? `${campoNumero({ k: 'm-x', rotulo: 'Distância da esquerda', valor: m.x, acao: `data-campo="x" ${a}` })}${campoNumero({ k: 'm-z', rotulo: 'Distância do fundo', valor: m.z, acao: `data-campo="z" ${a}` })}
         <div class="mt-campo"><span class="mt-rotulo">Giro</span><button type="button" class="mt-bt-texto" data-acao="girar" data-k="girar">Girar 90° (${m.rotacao}°)</button></div>`
      : campoNumero({ k: 'm-posicao', rotulo: 'Distância do canto', valor: m.posicao, acao: `data-campo="posicao" ${a}` });
    const amostras = mdfs.map((x) => {
      const fundo = x.tipo === 'madeirado' && x.veio
        ? `repeating-linear-gradient(90deg,${x.base} 0 5px,${x.veio} 5px 6px,${x.base} 6px 11px)` : x.base;
      return `<label class="x3d-amostra" title="${esc(x.nome)}"><input type="radio" name="mt-mdf" value="${esc(x.id)}" data-campo="mdf" ${a} data-k="mdf-${esc(x.id)}"${x.id === m.mdf ? ' checked' : ''} aria-label="${esc(x.nome)}${x.marca ? `, ${esc(x.marca)}` : ''}"><span class="x3d-amostra-cor" style="background:${esc(fundo)}"></span></label>`;
    }).join('');
    const mdfAtual = mdfs.find((x) => x.id === m.mdf);
    const chips = puxadores.map((p) => `<label class="x3d-chip"><input type="radio" name="mt-pux" value="${esc(p.id)}" data-campo="puxador" ${a} data-k="pux-${esc(p.id)}"${p.id === m.puxador ? ' checked' : ''}><span>${esc(p.nome)}</span></label>`).join('');
    return `<h2 class="mt-titulo">${esc(d.nome)}</h2>
      <h3 class="mt-sub">Medidas</h3>
      <div class="mt-grade">${med('largura', 'Largura')}${med('altura', 'Altura')}${med('profundidade', 'Profundidade')}${med('elevacao', 'Altura do chão')}</div>
      <h3 class="mt-sub">Posição</h3>
      <div class="mt-grade">
        <div class="mt-campo"><label for="mt-m-parede">Parede</label>
          <select id="mt-m-parede" data-campo="parede" ${a} data-k="m-parede">${NOMES_PAREDE.map((t, i) => `<option value="${i}"${m.parede === i ? ' selected' : ''}>${t}</option>`).join('')}<option value="livre"${livre ? ' selected' : ''}>Solto no cômodo</option></select>
        </div>
        ${posicao}
      </div>
      <p class="mt-dica">No 3D, arraste o móvel selecionado para deslizar ${livre ? 'pelo chão' : 'ao longo da parede'}.</p>
      ${htmlFrentes(m)}
      <fieldset class="x3d-grupo"><legend>Cor do MDF</legend><div class="x3d-mdf">${amostras}</div>
        <p class="x3d-mdf-nome">${mdfAtual ? esc(mdfAtual.nome + (mdfAtual.marca ? ` · ${mdfAtual.marca}` : '')) : ''}</p></fieldset>
      ${m.colunas.length ? `<fieldset class="x3d-grupo"><legend>Puxador</legend><div class="x3d-chips">${chips}</div></fieldset>` : ''}
      ${m.colunas.length ? `<label class="x3d-tg"><input type="checkbox" data-campo="tampo" ${a} data-k="tampo"${m.tampo ? ' checked' : ''}> Tampo de bancada por cima</label>` : ''}
      <div class="mt-acoes">
        <button type="button" class="btn btn-outline" data-acao="duplicar" data-k="duplicar"${c.moveis.length >= MAX_MOVEIS ? ' disabled' : ''}>Duplicar</button>
        <button type="button" class="btn btn-outline mt-perigo" data-acao="excluir" data-k="excluir">Excluir</button>
      </div>`;
  }

  function abaPlanta(c) {
    return `<h2 class="mt-titulo">Planta de ${esc(c.nome)}</h2>
      <p class="mt-dica">Medidas em centímetros. A parede do fundo fica em cima.</p>
      <div class="mt-planta">${plantaSVG(c, catalogo, { largura: larguraPlanta(), fonte: 11, destaque: estado.sel })}</div>
      <button type="button" class="btn btn-outline mt-ampliar" data-acao="ampliar-planta" data-k="ampliar-planta">Ampliar planta</button>`;
  }

  // Desenha a planta no tamanho real do painel (1 px do SVG = 1 px na tela), para o texto não encolher.
  function larguraPlanta() {
    const w = abasEl.clientWidth || raiz.clientWidth || 340;
    return Math.max(280, Math.round(w - 34));
  }

  // Planta em tela cheia, com zoom por botões (o celular também aceita pinça).
  function ampliarPlanta() {
    const c = comodoDe(estado);
    if (!c) return;
    let zoom = 1;
    const base = Math.max(320, Math.min(window.innerWidth - 24, 1400));
    const fundo = document.createElement('div');
    fundo.className = 'mt-planta-tela';
    fundo.setAttribute('role', 'dialog');
    fundo.setAttribute('aria-modal', 'true');
    fundo.setAttribute('aria-label', `Planta de ${c.nome}`);
    fundo.innerHTML = `<div class="mt-planta-barra">
        <strong>Planta de ${esc(c.nome)}</strong>
        <span class="mt-planta-zoom">
          <button type="button" class="mt-passo" data-z="-1" aria-label="Diminuir">−</button>
          <button type="button" class="mt-passo" data-z="1" aria-label="Aumentar">+</button>
          <button type="button" class="btn btn-primary" data-fechar>Fechar</button>
        </span></div>
      <div class="mt-planta-rolagem">${plantaSVG(c, catalogo, { largura: base, fonte: 14, destaque: estado.sel })}</div>`;
    const svg = fundo.querySelector('svg');
    const aplicar = () => { svg.style.width = `${Math.round(base * zoom)}px`; svg.style.height = 'auto'; };
    aplicar();
    const anterior = document.activeElement;
    const fechar = () => { fundo.remove(); document.removeEventListener('keydown', tecla); document.documentElement.classList.remove('mt-sem-rolagem'); anterior?.focus?.(); };
    const tecla = (e) => { if (e.key === 'Escape') fechar(); };
    fundo.addEventListener('click', (e) => {
      const z = e.target.closest('[data-z]');
      if (z) { zoom = Math.min(4, Math.max(1, zoom + Number(z.dataset.z) * 0.5)); aplicar(); }
      if (e.target.closest('[data-fechar]')) fechar();
    });
    document.addEventListener('keydown', tecla);
    document.documentElement.classList.add('mt-sem-rolagem');
    document.body.append(fundo);
    fundo.querySelector('[data-fechar]').focus();
  }

  function abaEnviar() {
    const p = estado.projeto;
    const a = 'data-alvo="projeto"';
    return `<h2 class="mt-titulo">Enviar para a marcenaria</h2>
      <p class="mt-dica">Tudo é opcional. O telefone não é preciso: ele já chega pelo WhatsApp.</p>
      <div class="mt-campo"><label for="mt-p-nome">Seu nome</label><input id="mt-p-nome" type="text" maxlength="60" autocomplete="name" value="${esc(p.nome)}" data-campo="nome" ${a} data-k="p-nome"></div>
      <div class="mt-campo"><label for="mt-p-cidade">Cidade</label><input id="mt-p-cidade" type="text" maxlength="60" autocomplete="address-level2" value="${esc(p.cidade)}" data-campo="cidade" ${a} data-k="p-cidade"></div>
      <div class="mt-campo"><label for="mt-p-obs">Observações</label><textarea id="mt-p-obs" rows="4" maxlength="2000" data-campo="observacoes" ${a} data-k="p-obs">${esc(p.observacoes)}</textarea></div>
      <div class="mt-isca" aria-hidden="true"><label for="mt-p-site">Deixe em branco</label><input id="mt-p-site" name="site" type="text" tabindex="-1" autocomplete="off" data-isca></div>
      <div class="mt-envio" data-envio>${htmlEnvio()}</div>`;
  }

  function htmlEnvio() {
    const ocupado = envio.fase === 'trabalhando' ? ' disabled' : '';
    const status = envio.msg ? `<p class="mt-envio-status${envio.fase === 'erro' ? ' mt-envio-erro' : ''}" data-envio-status>${esc(envio.msg)}</p>`
      : '<p class="mt-envio-status" data-envio-status></p>';
    const reserva = envio.fase !== 'erro' ? '' : `<div class="mt-envio-reserva">
        <a class="btn btn-outline" href="${esc(linkWhatsApp(raiz.dataset.whatsapp, mensagemWhatsApp(estado.projeto, catalogo)))}" rel="noopener">Enviar só o texto pelo WhatsApp</a>
        <button type="button" class="btn btn-outline" data-acao="baixar-pdf"${ocupado}>Baixar meu projeto (PDF)</button>
      </div>`;
    return `<button type="button" class="btn btn-primary mt-enviar" data-acao="enviar"${ocupado}>Enviar para a marcenaria</button>
      <p class="mt-dica">Montamos as imagens e o PDF, salvamos o projeto e abrimos o WhatsApp com o link para a marcenaria.</p>
      <div role="status" aria-live="polite">${status}</div>${reserva}
      <div class="mt-acoes">
        ${reserva ? '' : `<button type="button" class="btn btn-outline" data-acao="baixar-pdf"${ocupado}>Baixar meu projeto (PDF)</button>`}
        <button type="button" class="btn btn-outline" data-acao="tirar-foto"${ocupado}>Tirar foto</button>
      </div>`;
  }

  function mostrarEnvio(fase, msg) {
    envio = { fase, msg };
    const alvo = conteudo.querySelector('[data-envio]');
    if (alvo) alvo.innerHTML = htmlEnvio();
  }
  function mostrarProgresso(msg) {
    envio.msg = msg;
    const alvo = conteudo.querySelector('[data-envio-status]');
    if (alvo) alvo.textContent = msg;
  }

  // Gera imagens/PDF trocando o cômodo da cena; no fim devolve a cena ao cômodo da tela.
  async function exportar(tarefa) {
    if (envio.fase === 'trabalhando') return;
    mostrarEnvio('trabalhando', 'Preparando…');
    const c = await garantirCena();
    exportando = true;
    try {
      return await tarefa(c ?? null);
    } finally {
      exportando = false;
      sincronizarCena();
    }
  }

  async function acaoEnviar() {
    const v = validarProjeto(estado.projeto, catalogo);
    if (!v.ok) { mostrarEnvio('erro', `O projeto tem dados inválidos: ${v.erros.slice(0, 2).join('; ')}`); return; }
    if (envio.fase === 'trabalhando') return;
    const isca = conteudo.querySelector('[data-isca]')?.value ?? '';
    try {
      await exportar(async (c) => {
        const pacote = await gerarPacote(estado.projeto, c, catalogo, {
          aoProgresso: (f) => mostrarProgresso(`Montando as imagens e o PDF… ${Math.round(f * 100)}%`),
        });
        const tempo = () => tempoDeMontagem(Date.now(), inicioSalvo(), inicioPagina);
        if (tempo() < TEMPO_MINIMO) {
          mostrarProgresso('Aguarde alguns segundos…');
          await new Promise((ok) => { setTimeout(ok, (TEMPO_MINIMO - tempo()) * 1000 + 300); });
        }
        mostrarProgresso('Enviando o projeto…');
        await enviar(estado.projeto, pacote, {
          tempoMontagem: tempo(),
          numeroWhatsApp: raiz.dataset.whatsapp,
          catalogo,
          site: isca,
        });
      });
      mostrarEnvio('enviado', 'Projeto salvo. Abrindo o WhatsApp…');
    } catch (e) {
      console.warn('[monte]', e);
      mostrarEnvio('erro', `${e.message} Você ainda pode mandar o resumo pelo WhatsApp e anexar o PDF.`);
    }
  }

  async function acaoBaixar(tipo) {
    // depois de uma falha no envio, os botões de reserva continuam à vista
    if (envio.fase === 'trabalhando') return;
    const fase = envio.fase === 'erro' ? 'erro' : 'ocioso';
    try {
      await exportar(async (c) => {
        if (tipo === 'foto') {
          if (!c) throw new Error('O 3D não abriu neste aparelho, então não há foto para tirar.');
          await tirarFoto(c);
        } else {
          mostrarProgresso('Montando o PDF…');
          await baixarPDF(estado.projeto, c, catalogo);
        }
      });
      mostrarEnvio(fase, tipo === 'foto' ? 'Foto baixada.' : 'PDF baixado.');
    } catch (e) {
      console.warn('[monte]', e);
      mostrarEnvio(fase, e.message);
    }
  }

  function renderizar() {
    if (editor.hidden) return;
    const comodo = comodoDe(estado);
    if (!comodo) { mostrarInicio(false); return; }
    const foco = document.activeElement && raiz.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    const rolagem = conteudo.scrollTop;
    listaComodos.innerHTML = htmlComodos();
    abasEl.querySelectorAll('[data-aba]').forEach((b) => {
      const ativo = b.dataset.aba === estado.aba;
      b.setAttribute('aria-selected', String(ativo));
      b.tabIndex = ativo ? 0 : -1;
    });
    const corpo = { comodo: abaComodo, moveis: abaMoveis, editar: abaEditar, planta: abaPlanta, enviar: abaEnviar }[estado.aba](comodo);
    conteudo.setAttribute('aria-labelledby', `mt-aba-${estado.aba}`);
    conteudo.innerHTML = htmlAvisos(comodo) + corpo;
    conteudo.scrollTop = rolagem;
    if (foco) conteudo.querySelector(`[data-k="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true })
      ?? listaComodos.querySelector(`[data-k="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
    raiz.dispatchEvent(new CustomEvent('monte:render', { detail: { aba: estado.aba } }));
    sincronizarCena();
  }

  // ---------- ações ----------
  function irAba(aba, focar) {
    atualizar((s) => ({ ...s, aba, avisos: [] }));
    conteudo.scrollTop = 0;
    if (focar) abasEl.querySelector(`[data-aba="${aba}"]`)?.focus();
  }
  abasEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-aba]');
    if (b) irAba(b.dataset.aba);
  });
  abasEl.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = ABAS.findIndex(([id]) => id === estado.aba);
    const j = (i + (e.key === 'ArrowRight' ? 1 : -1) + ABAS.length) % ABAS.length;
    irAba(ABAS[j][0], true);
  });

  function adicionarMovel(tipo) {
    const comodo = comodoDe(estado);
    if (comodo.moveis.length >= MAX_MOVEIS) return;
    const base = criarMovel(tipo, catalogo);
    const lugar = lugarParaNovo(comodo, base);
    const r = limitarMovel(criarMovel(tipo, catalogo, lugar), catalogo, comodo);
    atualizar((s) => ({ ...comComodo(s, (c) => { c.moveis.push(r.movel); return c; }), sel: r.movel.id, aba: 'editar', avisos: r.avisos, nota: null }));
  }

  function acao(bt) {
    const d = bt.dataset;
    const ci = Number(d.c);
    const fi = Number(d.i);
    switch (d.acao) {
      case 'aba': irAba(d.aba); break;
      case 'ampliar-planta': ampliarPlanta(); break;
      case 'ir-comodo': atualizar((s) => ({ ...s, comodoId: d.id, sel: null, avisos: [] })); break;
      case 'novo-comodo': mostrarInicio(true); break;
      case 'enviar': acaoEnviar(); break;
      case 'baixar-pdf': acaoBaixar('pdf'); break;
      case 'tirar-foto': acaoBaixar('foto'); break;
      case 'add-movel': adicionarMovel(d.tipo); break;
      case 'selecionar': atualizar((s) => ({ ...s, sel: d.id, aba: 'editar', avisos: [] })); break;
      case 'passo': {
        const inp = bt.parentElement.querySelector('input');
        const v = lerNumero(inp.value);
        if (v !== null) aplicarCampo(inp, arred(v + Number(d.delta)));
        break;
      }
      case 'colunas': editarMovel(estado.sel, (m) => definirColunas(m, m.colunas.length + Number(d.delta), catalogo)); break;
      case 'frente-mover': editarMovel(estado.sel, (m) => moverFrente(m, ci, fi, Number(d.delta))); break;
      case 'frente-remover': editarMovel(estado.sel, (m) => {
        const col = m.colunas[ci];
        if (col && col.frentes.length > 1) { col.frentes.splice(fi, 1); normalizarColuna(col); }
        return m;
      }); break;
      case 'frente-add': editarMovel(estado.sel, (m) => {
        const col = m.colunas[ci];
        if (!col) return m;
        const n = col.frentes.length;
        col.frentes.forEach((f) => { f.altura *= n / (n + 1); });
        col.frentes.push({ tipo: 'nicho', altura: 1 / (n + 1), abre: 'baixo' });
        return m;
      }); break;
      case 'girar': editarMovel(estado.sel, (m) => ({ ...m, rotacao: (m.rotacao + 90) % 360 })); break;
      case 'duplicar': {
        const c = comodoDe(estado);
        const m = c.moveis.find((x) => x.id === estado.sel);
        if (!m || c.moveis.length >= MAX_MOVEIS) break;
        const novo = { ...copiar(m), id: novoId('m') };
        if (novo.parede === null) { novo.x += 0.1; novo.z += 0.1; } else novo.posicao += novo.largura;
        const r = limitarMovel(novo, catalogo, c);
        atualizar((s) => ({ ...comComodo(s, (cc) => { cc.moveis.push(r.movel); return cc; }), sel: r.movel.id, avisos: r.avisos }));
        break;
      }
      case 'excluir':
        atualizar((s) => ({ ...comComodo(s, (c) => { c.moveis = c.moveis.filter((m) => m.id !== s.sel); return c; }), sel: null, aba: 'moveis', avisos: [] }));
        break;
      case 'add-obst':
        atualizar((s) => ({ ...comComodo(s, (c) => { c.obstaculos.push(novoObstaculo(d.tipo, c)); return c; }), avisos: [] }));
        break;
      case 'remover-obst':
        atualizar((s) => ({ ...comComodo(s, (c) => { c.obstaculos.splice(fi, 1); return c; }), avisos: [] }));
        break;
      case 'excluir-comodo': {
        const c = comodoDe(estado);
        if (!confirm(`Excluir o cômodo "${c.nome}" e os móveis dele?`)) break;
        atualizar((s) => {
          const comodos = s.projeto.comodos.filter((x) => x.id !== c.id);
          return { ...s, projeto: { ...s.projeto, comodos }, comodoId: comodos[0]?.id ?? null, sel: null, avisos: [] };
        });
        if (!estado.projeto.comodos.length) { salvar(); reiniciarMontagem(); mostrarInicio(false); }
        break;
      }
      default: break;
    }
  }

  function aplicarCampo(inp, valorNum) {
    const d = inp.dataset;
    const campo = d.campo;
    const ci = Number(d.c);
    const fi = Number(d.i);
    const valor = valorNum ?? (inp.type === 'checkbox' ? inp.checked : inp.value);
    const n = valorNum ?? (inp.hasAttribute('data-numero') ? lerNumero(valor) : null);
    if (inp.hasAttribute('data-numero') && n === null) { renderizar(); return; }

    if (d.alvo === 'projeto') {
      atualizar((s) => ({ ...s, projeto: { ...s.projeto, [campo]: String(valor) } }));
    } else if (d.alvo === 'comodo') {
      atualizar((s) => {
        let avisos = [];
        const novo = comComodo(s, (c) => {
          if (campo === 'nome') { c.nome = String(valor).slice(0, 60); return c; }
          const lim = catalogo.comodo;
          const [min, max] = campo === 'altura' ? [lim.peDireitoMin, lim.peDireitoMax] : [lim.ladoMin, lim.ladoMax];
          c[campo] = arred(limitar(n, min, max));
          if (Math.abs(c[campo] - n) > 1e-6) avisos.push(`Medida ajustada para ${fmt(c[campo])} m (de ${fmt(min)} a ${fmt(max)} m).`);
          avisos = avisos.concat(reajustarComodo(c));
          return c;
        });
        return { ...novo, avisos };
      });
    } else if (d.alvo === 'obst') {
      atualizar((s) => ({
        ...comComodo(s, (c) => {
          const o = { ...c.obstaculos[fi] };
          if (campo === 'tipo') o.tipo = String(valor); else o[campo] = n;
          c.obstaculos[fi] = limitarObstaculo(o, c);
          return c;
        }),
        avisos: [],
      }));
    } else if (d.alvo === 'movel') {
      editarMovel(estado.sel, (m) => {
        switch (campo) {
          case 'parede': {
            if (valor === 'livre') {
              if (m.parede === null) return m;
              const cx = caixaPlanta(m, comodoDe(estado));
              return { ...m, rotacao: m.parede * 90, parede: null, x: cx.x0, z: cx.z0 };
            }
            return { ...m, parede: Number(valor), posicao: m.parede === Number(valor) ? m.posicao : 0 };
          }
          case 'mdf': case 'puxador': return { ...m, [campo]: String(valor) };
          case 'tampo': return { ...m, tampo: Boolean(valor) };
          case 'frente-tipo': return trocarFrente(m, ci, fi, String(valor), catalogo);
          case 'frente-abre': return definirAbertura(m, ci, fi, String(valor));
          case 'frente-altura': return alturaDaFrente(m, ci, fi, n, catalogo);
          default: return { ...m, [campo]: arred(n) };
        }
      });
    }
  }

  conteudo.addEventListener('click', (e) => {
    const bt = e.target.closest('[data-acao]');
    if (bt && !bt.disabled) acao(bt);
  });
  listaComodos.addEventListener('click', (e) => {
    const bt = e.target.closest('[data-acao]');
    if (bt) acao(bt);
  });
  conteudo.addEventListener('change', (e) => {
    const inp = e.target.closest('[data-campo]');
    if (inp) aplicarCampo(inp);
  });
  // Enter num campo numérico aplica sem esperar sair do campo
  conteudo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('input[data-numero]')) { e.preventDefault(); aplicarCampo(e.target); }
  });

  // ---------- começo ----------
  if (estado.nota) {
    avisoInicio.textContent = estado.nota;
    avisoInicio.hidden = false;
  }
  if (estado.projeto.comodos.length) mostrarEditor(); else mostrarInicio(false);

  return { obter, atualizar, cena: () => cena };
}
