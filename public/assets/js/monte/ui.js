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
const MAX_DESFAZER = 40;
const JUNTAR_MUDANCAS = 800; // ms: arrastar o controle conta como uma mudança só
const NOMES_PAREDE = ['Fundo', 'Direita', 'Frente', 'Esquerda'];
const NOMES_FRENTE = { porta: 'Porta', gaveta: 'Gaveta', basculante: 'Basculante', nicho: 'Nicho aberto' };
const NOMES_ABRE = { esquerda: 'Dobradiça à esquerda', direita: 'Dobradiça à direita', cima: 'Abre para cima', baixo: 'Abre para baixo' };
const ABRE_DE = { porta: ['esquerda', 'direita'], basculante: ['cima', 'baixo'] };
const NOMES_OBST = { coluna: 'Coluna', janela: 'Janela', porta: 'Porta', viga: 'Viga' };
// Desenhos simples dos módulos para o catálogo
const TRACOS = {
  balcao: '<path d="M8 12h32v22H8zM24 12v22M21 18v5M27 18v5M6 12h36"/>',
  aereo: '<path d="M8 8h32v17H8zM24 8v17M21 17v5M27 17v5"/><path d="M8 35h32" stroke-dasharray="2 3"/>',
  torre: '<path d="M15 4h18v32H15zM15 15h18M15 23h18M29 8v4M29 27v5"/>',
  guarda_roupa: '<path d="M7 4h34v32H7zM18.5 4v32M29.5 4v32M16 17v6M21 17v6M32 17v6"/>',
  gaveteiro: '<path d="M12 9h24v27H12zM12 18h24M12 27h24M21 13.5h6M21 22.5h6M21 31.5h6"/>',
  nicho: '<path d="M8 13h32v14H8zM24 13v14"/>',
  painel: '<path d="M6 7h36v24H6zM15 7v24M24 7v24M33 7v24"/>',
  ilha: '<path d="M4 12h40M7 12v23h34V12M24 12v23M7 20h34M7 27.5h34"/>',
  bancada: '<path d="M4 16h40v4H4zM9 20v15M39 20v15"/>',
};
const icone = (tipo) => `<svg class="mt-modulo-ico" viewBox="0 0 48 40" aria-hidden="true" focusable="false">${TRACOS[tipo] ?? TRACOS.nicho}</svg>`;
const ABAS = [['comodo', 'Cômodo'], ['moveis', 'Móveis'], ['editar', 'Editar'], ['planta', 'Planta'], ['enviar', 'Enviar']];

// ---------- utilitários ----------
const copiar = (o) => JSON.parse(JSON.stringify(o));
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const arred = (v) => Math.round(v * 1000) / 1000;
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// O editor mostra centímetros; o projeto guarda metros.
export const paraCm = (n) => String(Math.round(n * 1000) / 10).replace('.', ',');
const lerNumero = (v) => {
  const n = parseFloat(String(v).trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
// Lê uma medida digitada em centímetros e devolve metros. Quem digita em metros por hábito
// ("3" ou "0,8") também é entendido, desde que o valor só faça sentido assim.
export function lerMedida(texto, min = 0, max = Infinity) {
  const n = lerNumero(texto);
  if (n === null) return null;
  const m = n / 100;
  if (m < min - 1e-9 && n >= min - 1e-9 && n <= max + 1e-9) return arred(n);
  return arred(m);
}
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

// Atualiza `alvo` para ficar igual ao HTML sem recriar o que já existe: o foco, o dedo no controle
// deslizante e a rolagem continuam onde estavam enquanto as medidas mudam.
function igualar(de, para) {
  for (const a of [...de.attributes]) if (!para.hasAttribute(a.name)) de.removeAttribute(a.name);
  for (const a of para.attributes) if (de.getAttribute(a.name) !== a.value) de.setAttribute(a.name, a.value);
  igualarFilhos(de, para);
  if (de.localName === 'input') {
    if (de.type === 'checkbox' || de.type === 'radio') de.checked = para.hasAttribute('checked');
    else if (de.value !== para.value) de.value = para.value;
  } else if (de.localName === 'textarea' || de.localName === 'select') {
    if (de.value !== para.value) de.value = para.value;
  }
}
function igualarFilhos(de, para) {
  const novos = [...para.childNodes];
  novos.forEach((n, i) => {
    const v = de.childNodes[i];
    if (!v) { de.append(n); return; }
    const mesmo = v.nodeType === n.nodeType && v.nodeName === n.nodeName
      && (v.nodeType !== 1 || (v.dataset?.k === n.dataset?.k && v.id === n.id && v.getAttribute('type') === n.getAttribute('type')));
    if (!mesmo) v.replaceWith(n);
    else if (v.nodeType === 1) igualar(v, n);
    else if (v.nodeValue !== n.nodeValue) v.nodeValue = n.nodeValue;
  });
  while (de.childNodes.length > novos.length) de.lastChild.remove();
}
function trocarHtml(alvo, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  igualarFilhos(alvo, t.content);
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
  const painel = el('[data-painel]');
  const alca = el('[data-alca]');
  const btDesfazer = el('[data-acao="desfazer"]');
  const toast = el('[data-toast]');
  const avisosEl = el('[data-avisos]');
  const telaPequena = matchMedia('(max-width: 999px)');
  const dedo = matchMedia('(pointer: coarse)');
  const nomeMovel = (m) => catalogo.modulos[m.tipo]?.nome ?? m.tipo;
  const mdfs = acabamentos.mdf ?? [];
  const puxadores = acabamentos.puxadores ?? [];

  let estado = {
    projeto: inicial.projeto,
    comodoId: inicial.projeto.comodos[0]?.id ?? null,
    sel: null,
    aba: 'moveis',
    secao: 'medidas', // parte aberta na edição do móvel
    medida: {}, // medida escolhida em cada grupo de medidas
    obst: 0, // obstáculo aberto
    avisos: [],
    nota: inicial.aviso ?? null,
  };
  const historico = [];
  let ultima = { chave: null, em: 0 };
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
  // `chave` identifica o controle: mudanças seguidas nele viram um passo só no desfazer.
  function atualizar(fn, chave = null) {
    const antes = estado.projeto;
    estado = fn(estado);
    if (estado.projeto !== antes) {
      const agora = Date.now();
      const continua = chave && chave === ultima.chave && agora - ultima.em < JUNTAR_MUDANCAS;
      if (continua) {
        ultima.em = agora;
      } else if (JSON.stringify(antes) !== JSON.stringify(estado.projeto)) {
        historico.push(antes);
        if (historico.length > MAX_DESFAZER) historico.shift();
        ultima = { chave, em: agora };
      }
      clearTimeout(timerSalvar);
      timerSalvar = setTimeout(salvar, ESPERA_SALVAR);
    }
    renderizar();
  }
  addEventListener('pagehide', () => { if (timerSalvar) salvar(); });

  function desfazer() {
    const projeto = historico.pop();
    if (!projeto) return;
    ultima = { chave: null, em: 0 };
    const comodo = projeto.comodos.find((c) => c.id === estado.comodoId) ?? projeto.comodos[0] ?? null;
    const sel = comodo?.moveis.some((m) => m.id === estado.sel) ? estado.sel : null;
    estado = { ...estado, projeto, comodoId: comodo?.id ?? null, sel, avisos: [], nota: null };
    toast.hidden = true;
    salvar();
    renderizar();
  }
  let timerToast = 0;
  function avisarComDesfazer(texto) {
    toast.querySelector('span').textContent = texto;
    toast.hidden = false;
    clearTimeout(timerToast);
    timerToast = setTimeout(() => { toast.hidden = true; }, 6000);
  }

  const comodoDe = (s) => s.projeto.comodos.find((c) => c.id === s.comodoId) ?? s.projeto.comodos[0] ?? null;

  // Troca o cômodo atual por fn(cômodo) dentro de um novo projeto.
  function comComodo(s, fn) {
    const atual = comodoDe(s);
    const comodos = s.projeto.comodos.map((c) => (c === atual ? fn(copiar(c)) : c));
    return { ...s, projeto: { ...s.projeto, comodos } };
  }

  function editarMovel(id, fn, chave = null) {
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
    }, chave);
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
        aoSelecionar: (id) => {
          atualizar((s) => ({ ...s, sel: id, aba: id ? 'editar' : s.aba, avisos: [] }));
          if (id) abrirFolha();
        },
        aoGirar: () => marcarVista(null),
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
    document.documentElement.classList.remove('mt-aberto');
    scrollTo(0, 0);
    desenharMedidas();
    btVoltar.hidden = !adicionando;
    const nome = formVazio.querySelector('[name="nome"]');
    nome.value = estado.projeto.comodos.length ? `Cômodo ${estado.projeto.comodos.length + 1}` : 'Cômodo';
  }
  // Botão Voltar do celular: fecha a planta ampliada ou o editor, em vez de sair do site.
  const pilha = [];
  function abrirCamada(aoVoltar) {
    pilha.push(aoVoltar);
    history.pushState({ monte: pilha.length }, '');
  }
  function fecharCamada(senao) { if (pilha.length) history.back(); else senao(); }
  addEventListener('popstate', () => { pilha.pop()?.(); });

  function entrarNoEditor() {
    if (telaPequena.matches && !pilha.length) abrirCamada(() => mostrarInicio(estado.projeto.comodos.length > 0));
    mostrarEditor();
  }
  function mostrarEditor() {
    inicio.hidden = true;
    editor.hidden = false;
    document.documentElement.classList.add('mt-aberto');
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
    entrarNoEditor();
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

  const erroMedidas = formVazio.querySelector('[data-erro-medidas]');
  function marcarErro(nome, errado) {
    const campo = formVazio.querySelector(`[name="${nome}"]`);
    if (errado) campo.setAttribute('aria-invalid', 'true'); else campo.removeAttribute('aria-invalid');
    if (!errado) erroMedidas.hidden = true;
  }
  formVazio.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(formVazio);
    const lim = catalogo.comodo;
    const largura = lerMedida(f.get('largura'), lim.ladoMin, lim.ladoMax);
    const profundidade = lerMedida(f.get('profundidade'), lim.ladoMin, lim.ladoMax);
    const altura = lerMedida(f.get('altura'), lim.peDireitoMin, lim.peDireitoMax);
    const erros = [];
    marcarErro('largura', false);
    marcarErro('profundidade', false);
    marcarErro('altura', false);
    if (largura === null || largura < lim.ladoMin || largura > lim.ladoMax) { erros.push(`largura de ${paraCm(lim.ladoMin)} a ${paraCm(lim.ladoMax)} cm`); marcarErro('largura', true); }
    if (profundidade === null || profundidade < lim.ladoMin || profundidade > lim.ladoMax) { erros.push(`profundidade de ${paraCm(lim.ladoMin)} a ${paraCm(lim.ladoMax)} cm`); marcarErro('profundidade', true); }
    if (altura === null || altura < lim.peDireitoMin || altura > lim.peDireitoMax) { erros.push(`pé-direito de ${paraCm(lim.peDireitoMin)} a ${paraCm(lim.peDireitoMax)} cm`); marcarErro('altura', true); }
    if (erros.length) {
      erroMedidas.textContent = `Confira as medidas: ${erros.join('; ')}.`;
      erroMedidas.hidden = false;
      formVazio.querySelector('[aria-invalid="true"]').focus();
      return;
    }
    avisoInicio.hidden = true;
    const nome = String(f.get('nome') || '').trim().slice(0, 60) || 'Cômodo';
    adicionarComodo(criarComodo({ nome, largura, profundidade, altura }, catalogo));
  });
  btVoltar.addEventListener('click', entrarNoEditor);

  // Tela inicial: nome pronto com um toque, botões de + e −, e o desenho do piso na proporção certa
  const campoVazio = (nome) => formVazio.querySelector(`[name="${nome}"]`);
  function medidaVazia(nome) {
    const lim = catalogo.comodo;
    const [min, max] = nome === 'altura' ? [lim.peDireitoMin, lim.peDireitoMax] : [lim.ladoMin, lim.ladoMax];
    const v = lerMedida(campoVazio(nome).value, min, max);
    return { v, min, max };
  }
  function desenharMedidas() {
    const l = medidaVazia('largura').v;
    const p = medidaVazia('profundidade').v;
    const alvo = formVazio.querySelector('[data-croqui]');
    if (!l || !p || l <= 0 || p <= 0) { alvo.innerHTML = ''; return; }
    const k = Math.min(150 / l, 92 / p);
    const w = Math.max(14, l * k);
    const h = Math.max(14, p * k);
    const x = (240 - w) / 2;
    const y = 26 + (92 - h) / 2;
    alvo.innerHTML = `<svg viewBox="0 0 240 134" aria-hidden="true" focusable="false">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" class="mt-croqui-piso"/>
      <text x="120" y="${y - 9}" text-anchor="middle">${paraCm(l)} cm</text>
      <text x="${x + w + 9}" y="${y + h / 2 + 5}">${paraCm(p)} cm</text></svg>`;
  }
  formVazio.addEventListener('input', (e) => { marcarErro(e.target.name, false); desenharMedidas(); });
  formVazio.addEventListener('click', (e) => {
    const nome = e.target.closest('[data-nome]');
    if (nome) campoVazio('nome').value = nome.dataset.nome;
    const mais = e.target.closest('[data-soma]');
    if (mais) {
      const { v, min, max } = medidaVazia(mais.dataset.de);
      marcarErro(mais.dataset.de, false);
      campoVazio(mais.dataset.de).value = paraCm(limitar((v ?? min) + Number(mais.dataset.soma), min, max));
      desenharMedidas();
    }
  });

  // Barra da câmera
  function marcarVista(nome) {
    raiz.querySelectorAll('[data-vista]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.vista === nome)));
  }
  // Depois que o espaço do 3D muda, enquadra de novo, a não ser que a pessoa tenha girado a câmera.
  function reenquadrar() {
    const nome = raiz.querySelector('[data-vista][aria-pressed="true"]')?.dataset.vista;
    if (nome) setTimeout(() => cena?.vista(nome), 80);
  }
  raiz.querySelectorAll('[data-vista]').forEach((bt) => bt.addEventListener('click', () => {
    marcarVista(bt.dataset.vista);
    cena?.vista(bt.dataset.vista);
  }));
  btPortas.addEventListener('click', () => {
    if (!cena) return;
    const abriu = cena.alternarPortas(estado.sel ?? undefined);
    btPortas.textContent = abriu ? 'Fechar portas' : 'Abrir portas';
  });
  el('[data-tentar]').addEventListener('click', garantirCena);

  // ---------- renderização do painel ----------
  function campoNumero({ k, rotulo, valor, acao, extra = '' }) {
    const id = `mt-${k}`;
    const bt = (d, txt, nomeAcao) => `<button type="button" class="mt-passo" data-acao="passo" data-delta="${d}" data-k="${k}${d > 0 ? '+' : '-'}" aria-label="${nomeAcao} ${esc(rotulo.toLowerCase())}">${txt}</button>`;
    return `<div class="mt-campo">
      <label for="${id}">${esc(rotulo)} <span class="mt-faixa">cm</span></label>
      <div class="mt-numero" data-medida>${bt(-0.01, '−', 'Diminuir')}<input id="${id}" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" value="${paraCm(valor)}" data-numero ${acao} ${extra} data-k="${k}">${bt(0.01, '+', 'Aumentar')}</div>
    </div>`;
  }

  // Grupo de medidas: escolhe-se uma e ela ganha um controle grande (deslizar, + e −, ou digitar).
  // itens: [{ campo, rotulo, valor, min, max }] em metros.
  function medidor(id, alvo, itens) {
    const at = itens.find((i) => i.campo === estado.medida[id]) ?? itens[0];
    const passo = at.max - at.min < 0.1 ? 0.005 : 0.01;
    const max = Math.max(at.min, at.max);
    const abas = itens.length < 2 ? '' : `<div class="mt-med-abas" role="group" aria-label="Medida para ajustar">${itens.map((i) => `<button type="button" class="mt-med-aba" data-acao="medida" data-grupo="${id}" data-qual="${i.campo}" data-k="${id}-${i.campo}" aria-pressed="${i === at}"><span>${esc(i.rotulo)}</span><strong>${paraCm(i.valor)}</strong></button>`).join('')}</div>`;
    const attrs = `data-campo="${at.campo}" ${alvo} data-min="${at.min}" data-max="${max}"`;
    const nome = esc(at.rotulo.toLowerCase());
    return `<div class="mt-med">${abas}
      <div class="mt-med-ctl" data-medida>
        <button type="button" class="mt-passo" data-acao="passo" data-delta="${-passo}" data-k="${id}-menos" aria-label="Diminuir ${nome}">−</button>
        <div class="mt-med-valor"><label class="mt-sr" for="mt-${id}-valor">${esc(at.rotulo)} em centímetros</label>
          <input id="mt-${id}-valor" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" value="${paraCm(at.valor)}" data-numero ${attrs} data-k="${id}-valor"><span aria-hidden="true">cm</span></div>
        <button type="button" class="mt-passo" data-acao="passo" data-delta="${passo}" data-k="${id}-mais" aria-label="Aumentar ${nome}">+</button>
      </div>
      <input type="range" class="mt-regua" min="${arred(at.min * 100)}" max="${arred(max * 100)}" step="${passo * 100}" value="${arred(at.valor * 100)}" aria-label="${esc(at.rotulo)}" aria-valuetext="${paraCm(at.valor)} centímetros" data-regua ${attrs} data-k="${id}-regua"${max - at.min < 1e-9 ? ' disabled' : ''}>
      <p class="mt-med-faixa"><span>${paraCm(at.min)} cm</span><span>${paraCm(max)} cm</span></p>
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
    return `<div class="mt-avisos">${nota}${itens.length ? `<ul>${itens.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div>`;
  }

  function abaComodo(c) {
    const lim = catalogo.comodo;
    const obst = c.obstaculos.map((o, i) => {
      const a = `data-alvo="obst" data-i="${i}"`;
      const aberto = i === estado.obst;
      const resumo = `<button type="button" class="mt-item" data-acao="abrir-obst" data-i="${i}" data-k="o${i}-abrir" aria-expanded="${aberto}"><span>${NOMES_OBST[o.tipo]}</span><span class="mt-item-med">${paraCm(o.largura)} × ${paraCm(o.altura)} cm</span></button>`;
      if (!aberto) return `<li data-k="o${i}">${resumo}</li>`;
      return `<li class="mt-obst" data-k="o${i}">${resumo}
        ${medidor(`o${i}`, a, [
          { campo: 'largura', rotulo: 'Largura', valor: o.largura, min: 0.05, max: c.largura },
          { campo: 'altura', rotulo: 'Altura', valor: o.altura, min: 0.05, max: c.altura },
          { campo: 'profundidade', rotulo: 'Profund.', valor: o.profundidade, min: 0.05, max: c.profundidade },
          { campo: 'x', rotulo: 'Da esquerda', valor: o.x, min: 0, max: c.largura - o.largura },
          { campo: 'y', rotulo: 'Do fundo', valor: o.y, min: 0, max: c.profundidade - o.profundidade },
          { campo: 'elevacao', rotulo: 'Do chão', valor: o.elevacao, min: 0, max: c.altura - o.altura },
        ])}
        <button type="button" class="mt-bt-texto mt-perigo" data-acao="remover-obst" data-i="${i}" data-k="o${i}-rm">Remover ${NOMES_OBST[o.tipo].toLowerCase()}</button>
      </li>`;
    }).join('');
    const a = 'data-alvo="comodo"';
    const lado = (v) => Math.min(lim.ladoMax, Math.max(8, v)); // régua até 8 m; acima disso, digitando
    return `<h2 class="mt-titulo">Medidas do cômodo</h2>
      ${medidor('comodo', a, [
        { campo: 'largura', rotulo: 'Largura', valor: c.largura, min: lim.ladoMin, max: lado(c.largura) },
        { campo: 'profundidade', rotulo: 'Profundidade', valor: c.profundidade, min: lim.ladoMin, max: lado(c.profundidade) },
        { campo: 'altura', rotulo: 'Pé-direito', valor: c.altura, min: lim.peDireitoMin, max: lim.peDireitoMax },
      ])}
      <h3 class="mt-sub">Portas, janelas e colunas</h3>
      <p class="mt-dica">Marque o que os móveis precisam respeitar.</p>
      ${obst ? `<ul class="mt-lista mt-itens">${obst}</ul>` : ''}
      <div class="mt-chips">${c.obstaculos.length < MAX_OBSTACULOS ? Object.entries(NOMES_OBST).map(([v, t]) => `<button type="button" class="mt-chip" data-acao="add-obst" data-tipo="${v}" data-k="add-obst-${v}">+ ${t}</button>`).join('') : ''}</div>
      <div class="mt-rodape-aba">
        <div class="mt-campo"><label for="mt-comodo-nome">Nome do cômodo</label><input id="mt-comodo-nome" type="text" maxlength="60" enterkeyhint="done" value="${esc(c.nome)}" data-campo="nome" ${a} data-k="comodo-nome"></div>
        <button type="button" class="mt-bt-texto mt-perigo" data-acao="excluir-comodo" data-k="excluir-comodo">Excluir este cômodo</button></div>`;
  }

  function abaMoveis(c) {
    const cards = Object.entries(catalogo.modulos).map(([tipo, d]) => `<button type="button" class="mt-modulo" data-acao="add-movel" data-tipo="${tipo}" data-k="add-${tipo}"${c.moveis.length >= MAX_MOVEIS ? ' disabled' : ''}>
        ${icone(tipo)}
        <span class="mt-modulo-nome">${esc(d.nome)}</span>
        <span class="mt-modulo-med">${paraCm(d.largura[0])} × ${paraCm(d.altura[0])} cm</span>
      </button>`).join('');
    const lista = c.moveis.map((m) => `<li><button type="button" class="mt-item${m.id === estado.sel ? ' ativo' : ''}" data-acao="selecionar" data-id="${esc(m.id)}" data-k="sel-${esc(m.id)}">
        <span>${esc(nomeMovel(m))}</span><span class="mt-item-med">${paraCm(m.largura)} × ${paraCm(m.altura)} × ${paraCm(m.profundidade)} cm</span></button></li>`).join('');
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
            ${n > 1 ? campoNumero({ k: `${k}-alt`, rotulo: 'Altura', valor: f.altura * m.altura, acao: `data-campo="frente-altura" ${a}`, extra: ix }) : `<p class="mt-dica">Altura ${paraCm(m.altura)} cm</p>`}
            <div class="mt-ordem">
              <button type="button" class="mt-ico" data-acao="frente-mover" data-delta="1" ${ix} data-k="${k}-up" aria-label="Subir ${esc(NOMES_FRENTE[f.tipo].toLowerCase())}"${fi === n - 1 ? ' disabled' : ''}>↑</button>
              <button type="button" class="mt-ico" data-acao="frente-mover" data-delta="-1" ${ix} data-k="${k}-down" aria-label="Descer ${esc(NOMES_FRENTE[f.tipo].toLowerCase())}"${fi === 0 ? ' disabled' : ''}>↓</button>
              <button type="button" class="mt-ico" data-acao="frente-remover" ${ix} data-k="${k}-rm" aria-label="Remover ${esc(NOMES_FRENTE[f.tipo].toLowerCase())}"${n < 2 ? ' disabled' : ''}>×</button>
            </div>
          </div>
        </li>`;
      }).join('');
      const titulo = m.colunas.length > 1 ? `<h4 class="mt-col-titulo">Coluna ${ci + 1} <span>${paraCm(col.largura * m.largura)} cm</span></h4>` : '';
      return `<div class="mt-coluna">${titulo}<ul class="mt-lista">${itens}</ul>
        <button type="button" class="mt-bt-texto" data-acao="frente-add" data-c="${ci}" data-k="f${ci}-add"${n >= 20 ? ' disabled' : ''}>+ Adicionar divisão</button></div>`;
    }).join('');
    return `<div class="mt-contador">
        <span id="mt-ncol-rot">Colunas</span>
        <button type="button" class="mt-passo" data-acao="colunas" data-delta="-1" data-k="col-" aria-label="Menos uma coluna"${m.colunas.length < 2 ? ' disabled' : ''}>−</button>
        <output aria-labelledby="mt-ncol-rot" data-k="ncol">${m.colunas.length}</output>
        <button type="button" class="mt-passo" data-acao="colunas" data-delta="1" data-k="col+" aria-label="Mais uma coluna">+</button>
      </div>
      <p class="mt-dica">De cima para baixo, como no móvel.</p>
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
    const livre = m.parede === null;
    const medidas = [['largura', 'Largura'], ['altura', 'Altura'], ['profundidade', 'Profundidade'], ['elevacao', 'Do chão']]
      .filter(([campo]) => d[campo][1] !== d[campo][2])
      .map(([campo, rotulo]) => ({ campo, rotulo, valor: m[campo], min: d[campo][1], max: d[campo][2] }));
    const girado = m.rotacao === 90 || m.rotacao === 270;
    const ladoX = girado ? m.profundidade : m.largura;
    const ladoZ = girado ? m.largura : m.profundidade;
    const parede = m.parede % 2 === 0 ? c.largura : c.profundidade;
    const posicao = livre
      ? medidor('livre', a, [
        { campo: 'x', rotulo: 'Da esquerda', valor: m.x, min: 0, max: Math.max(0, c.largura - ladoX) },
        { campo: 'z', rotulo: 'Do fundo', valor: m.z, min: 0, max: Math.max(0, c.profundidade - ladoZ) },
      ])
      : `<p class="mt-rotulo">Distância do canto da parede</p>${medidor('canto', a, [{ campo: 'posicao', rotulo: 'Distância do canto', valor: m.posicao, min: 0, max: Math.max(0, parede - m.largura) }])}`;
    const paredes = [...NOMES_PAREDE.map((t, i) => [String(i), t]), ['livre', 'Solto']]
      .map(([v, t]) => `<label class="x3d-chip"><input type="radio" name="mt-parede" value="${v}" data-campo="parede" ${a} data-k="parede-${v}"${(livre ? 'livre' : String(m.parede)) === v ? ' checked' : ''}><span>${t}</span></label>`).join('');
    const amostras = mdfs.map((x) => {
      const fundo = x.tipo === 'madeirado' && x.veio
        ? `repeating-linear-gradient(90deg,${x.base} 0 5px,${x.veio} 5px 6px,${x.base} 6px 11px)` : x.base;
      return `<label class="x3d-amostra" title="${esc(x.nome)}"><input type="radio" name="mt-mdf" value="${esc(x.id)}" data-campo="mdf" ${a} data-k="mdf-${esc(x.id)}"${x.id === m.mdf ? ' checked' : ''} aria-label="${esc(x.nome)}${x.marca ? `, ${esc(x.marca)}` : ''}"><span class="x3d-amostra-cor" style="background:${esc(fundo)}"></span></label>`;
    }).join('');
    const mdfAtual = mdfs.find((x) => x.id === m.mdf);
    const chips = puxadores.map((p) => `<label class="x3d-chip"><input type="radio" name="mt-pux" value="${esc(p.id)}" data-campo="puxador" ${a} data-k="pux-${esc(p.id)}"${p.id === m.puxador ? ' checked' : ''}><span>${esc(p.nome)}</span></label>`).join('');
    const secoes = [['medidas', 'Medidas'], ['posicao', 'Posição'], ...(m.colunas.length ? [['frentes', 'Portas']] : []), ['cores', 'Cores']];
    const secao = secoes.some(([id]) => id === estado.secao) ? estado.secao : 'medidas';
    const corpo = {
      medidas: () => medidor('movel', a, medidas),
      posicao: () => `<fieldset class="x3d-grupo mt-paredes"><legend>Parede</legend><div class="x3d-chips">${paredes}</div></fieldset>
        ${posicao}
        ${livre ? `<button type="button" class="mt-bt-texto" data-acao="girar" data-k="girar">Girar 90° (${m.rotacao}°)</button>` : ''}
        <p class="mt-dica">Ou arraste o móvel no 3D para deslizar ${livre ? 'pelo chão' : 'ao longo da parede'}.</p>`,
      frentes: () => htmlFrentes(m),
      cores: () => `<fieldset class="x3d-grupo"><legend>Cor do MDF</legend><div class="x3d-mdf">${amostras}</div>
        <p class="x3d-mdf-nome">${mdfAtual ? esc(mdfAtual.nome + (mdfAtual.marca ? ` · ${mdfAtual.marca}` : '')) : ''}</p></fieldset>
        ${m.colunas.length ? `<fieldset class="x3d-grupo"><legend>Puxador</legend><div class="x3d-chips">${chips}</div></fieldset>
        <label class="x3d-tg"><input type="checkbox" data-campo="tampo" ${a} data-k="tampo"${m.tampo ? ' checked' : ''}> Tampo de bancada por cima</label>` : ''}`,
    }[secao]();
    return `<div class="mt-cab"><h2 class="mt-titulo">${esc(d.nome)}</h2>
        <button type="button" class="mt-bt-texto" data-acao="duplicar" data-k="duplicar"${c.moveis.length >= MAX_MOVEIS ? ' disabled' : ''}>Duplicar</button>
        <button type="button" class="mt-bt-texto mt-perigo" data-acao="excluir" data-k="excluir">Excluir</button></div>
      <div class="mt-secoes" role="group" aria-label="O que editar">${secoes.map(([id, t]) => `<button type="button" data-acao="secao" data-secao="${id}" data-k="secao-${id}" aria-pressed="${id === secao}">${t}</button>`).join('')}</div>
      <div class="mt-secao" data-k="corpo-${secao}">${corpo}</div>`;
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
    const remover = () => { fundo.remove(); document.removeEventListener('keydown', tecla); document.documentElement.classList.remove('mt-sem-rolagem'); anterior?.focus?.(); };
    const fechar = () => fecharCamada(remover);
    const tecla = (e) => { if (e.key === 'Escape') fechar(); };
    fundo.addEventListener('click', (e) => {
      const z = e.target.closest('[data-z]');
      if (z) { zoom = Math.min(4, Math.max(1, zoom + Number(z.dataset.z) * 0.5)); aplicar(); }
      if (e.target.closest('[data-fechar]')) fechar();
    });
    document.addEventListener('keydown', tecla);
    document.documentElement.classList.add('mt-sem-rolagem');
    document.body.append(fundo);
    abrirCamada(remover);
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
    trocarHtml(listaComodos, htmlComodos());
    btDesfazer.disabled = !historico.length;
    abasEl.querySelectorAll('[data-aba]').forEach((b) => {
      const ativo = b.dataset.aba === estado.aba;
      b.setAttribute('aria-selected', String(ativo));
      b.tabIndex = ativo ? 0 : -1;
    });
    const corpo = { comodo: abaComodo, moveis: abaMoveis, editar: abaEditar, planta: abaPlanta, enviar: abaEnviar }[estado.aba](comodo);
    conteudo.setAttribute('aria-labelledby', `mt-aba-${estado.aba}`);
    trocarHtml(conteudo, `<div data-k="aba-${estado.aba}">${corpo}</div>`);
    // sobre o 3D, para o painel não pular (e o toque não errar o botão) quando um aviso aparece
    trocarHtml(avisosEl, htmlAvisos(comodo));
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
    abrirFolha();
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
    atualizar((s) => ({ ...comComodo(s, (c) => { c.moveis.push(r.movel); return c; }), sel: r.movel.id, aba: 'editar', secao: 'medidas', avisos: r.avisos, nota: null }));
    conteudo.scrollTop = 0;
  }

  function acao(bt) {
    const d = bt.dataset;
    const ci = Number(d.c);
    const fi = Number(d.i);
    switch (d.acao) {
      case 'aba': irAba(d.aba); break;
      case 'ampliar-planta': ampliarPlanta(); break;
      case 'ir-comodo': atualizar((s) => ({ ...s, comodoId: d.id, sel: null, avisos: [] })); break;
      case 'novo-comodo': case 'sair': fecharCamada(() => mostrarInicio(true)); break;
      case 'enviar': acaoEnviar(); break;
      case 'baixar-pdf': acaoBaixar('pdf'); break;
      case 'tirar-foto': acaoBaixar('foto'); break;
      case 'add-movel': adicionarMovel(d.tipo); break;
      case 'selecionar': atualizar((s) => ({ ...s, sel: d.id, aba: 'editar', avisos: [] })); break;
      case 'passo': darPasso(bt); break;
      case 'medida': atualizar((s) => ({ ...s, medida: { ...s.medida, [d.grupo]: d.qual } })); break;
      case 'secao': atualizar((s) => ({ ...s, secao: d.secao })); conteudo.scrollTop = 0; break;
      case 'abrir-obst': atualizar((s) => ({ ...s, obst: s.obst === fi ? -1 : fi })); break;
      case 'desfazer': desfazer(); break;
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
        avisarComDesfazer('Móvel excluído.');
        break;
      case 'add-obst':
        atualizar((s) => ({ ...comComodo(s, (c) => { c.obstaculos.push(novoObstaculo(d.tipo, c)); return c; }), obst: comodoDe(s).obstaculos.length, avisos: [] }));
        break;
      case 'remover-obst':
        atualizar((s) => ({ ...comComodo(s, (c) => { c.obstaculos.splice(fi, 1); return c; }), obst: -1, avisos: [] }));
        avisarComDesfazer('Obstáculo removido.');
        break;
      case 'excluir-comodo': {
        const c = comodoDe(estado);
        if (!confirm(`Excluir o cômodo "${c.nome}" e os móveis dele?`)) break;
        atualizar((s) => {
          const comodos = s.projeto.comodos.filter((x) => x.id !== c.id);
          return { ...s, projeto: { ...s.projeto, comodos }, comodoId: comodos[0]?.id ?? null, sel: null, avisos: [] };
        });
        if (!estado.projeto.comodos.length) { salvar(); reiniciarMontagem(); fecharCamada(() => mostrarInicio(false)); }
        break;
      }
      default: break;
    }
  }

  function darPasso(bt) {
    const inp = bt.closest('[data-medida]').querySelector('input[data-numero]');
    const v = lerNumero(inp.value);
    if (v !== null) aplicarCampo(inp, arred(v / 100 + Number(bt.dataset.delta)));
  }

  function aplicarCampo(inp, valorNum) {
    const d = inp.dataset;
    const campo = d.campo;
    const ci = Number(d.c);
    const fi = Number(d.i);
    const valor = valorNum ?? (inp.type === 'checkbox' ? inp.checked : inp.value);
    const n = valorNum ?? (inp.hasAttribute('data-numero') ? lerMedida(valor, Number(d.min ?? 0), Number(d.max ?? Infinity)) : null);
    const chave = valorNum === undefined ? null : [d.alvo, estado.comodoId, estado.sel, campo, d.c, d.i].join('|');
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
          if (Math.abs(c[campo] - n) > 1e-6) avisos.push(`Medida ajustada para ${paraCm(c[campo])} cm (de ${paraCm(min)} a ${paraCm(max)} cm).`);
          avisos = avisos.concat(reajustarComodo(c));
          return c;
        });
        return { ...novo, avisos };
      }, chave);
    } else if (d.alvo === 'obst') {
      atualizar((s) => ({
        ...comComodo(s, (c) => {
          const o = { ...c.obstaculos[fi] };
          if (campo === 'tipo') o.tipo = String(valor); else o[campo] = n;
          c.obstaculos[fi] = limitarObstaculo(o, c);
          return c;
        }),
        avisos: [],
      }), chave);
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
      }, chave);
    }
  }

  // Segurar o + ou o − repete o passo
  let espera = 0;
  let repete = 0;
  let repetiu = false;
  const pararPasso = () => { clearTimeout(espera); clearInterval(repete); };
  conteudo.addEventListener('pointerdown', (e) => {
    const bt = e.target.closest('[data-acao="passo"]');
    if (!bt || e.button > 0) return;
    pararPasso();
    repetiu = false;
    espera = setTimeout(() => {
      repetiu = true;
      repete = setInterval(() => { if (bt.isConnected) darPasso(bt); else pararPasso(); }, 70);
    }, 400);
  });
  ['pointerup', 'pointercancel'].forEach((ev) => addEventListener(ev, pararPasso));
  conteudo.addEventListener('pointerleave', pararPasso);

  editor.addEventListener('click', (e) => {
    const bt = e.target.closest('[data-acao]');
    if (!bt || bt.disabled) return;
    if (bt.dataset.acao === 'passo' && repetiu) { repetiu = false; return; }
    acao(bt);
  });
  conteudo.addEventListener('input', (e) => {
    if (e.target.matches('[data-regua]')) aplicarCampo(e.target, arred(Number(e.target.value) / 100));
  });
  conteudo.addEventListener('change', (e) => {
    const inp = e.target.closest('[data-campo]');
    if (!inp) return;
    if (!inp.matches('[data-regua]')) aplicarCampo(inp);
    // cômodo com outro tamanho: a câmera volta a mostrar tudo
    if (inp.dataset.alvo === 'comodo' && inp.dataset.campo !== 'nome') reenquadrar();
  });
  // Enter aplica sem esperar sair do campo; no celular também fecha o teclado
  conteudo.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('input[type="text"]')) return;
    e.preventDefault();
    if (dedo.matches) e.target.blur(); else aplicarCampo(e.target);
  });
  // Tocar numa medida já seleciona o número: é só digitar o novo
  let recemFocado = null;
  conteudo.addEventListener('focusin', (e) => {
    recemFocado = e.target.matches('input[data-numero]') ? e.target : null;
    recemFocado?.select();
  });
  // no toque, o cursor é posto depois do foco: seleciona de novo no primeiro toque
  conteudo.addEventListener('click', (e) => {
    if (e.target === recemFocado) recemFocado.select();
    recemFocado = null;
  });

  // ---------- painel do celular: sobe, desce e respeita o teclado ----------
  const ALTURA_BAIXA = 58;
  function definirFolha(nome) {
    if (editor.dataset.folha === nome && !editor.style.getPropertyValue('--folha')) return;
    editor.dataset.folha = nome;
    editor.style.removeProperty('--folha');
    alca.setAttribute('aria-expanded', String(nome !== 'baixa'));
    alca.setAttribute('aria-label', nome === 'baixa' ? 'Abrir painel' : 'Recolher painel');
    reenquadrar();
  }
  function abrirFolha() {
    const grande = estado.aba === 'planta' || estado.aba === 'enviar';
    if (grande) definirFolha('alta');
    else if (editor.dataset.folha === 'baixa' || editor.dataset.folha === 'alta') definirFolha('media');
  }
  let puxa = null;
  let puxou = false;
  alca.addEventListener('pointerdown', (e) => {
    puxa = { y: e.clientY, h: painel.getBoundingClientRect().height, total: editor.clientHeight };
    puxou = false;
    alca.setPointerCapture(e.pointerId);
  });
  alca.addEventListener('pointermove', (e) => {
    if (!puxa) return;
    const dy = puxa.y - e.clientY;
    if (!puxou && Math.abs(dy) < 6) return;
    puxou = true;
    puxa.atual = limitar(puxa.h + dy, ALTURA_BAIXA, puxa.total - 150);
    editor.dataset.folha = 'puxando';
    editor.style.setProperty('--folha', `${puxa.atual}px`);
  });
  const soltarAlca = () => {
    if (!puxa) return;
    const { atual, total } = puxa;
    puxa = null;
    if (!puxou) return;
    const f = atual / total;
    definirFolha(f < 0.28 ? 'baixa' : f < 0.62 ? 'media' : 'alta');
  };
  alca.addEventListener('pointerup', soltarAlca);
  alca.addEventListener('pointercancel', soltarAlca);
  alca.addEventListener('click', () => {
    if (puxou) { puxou = false; return; }
    definirFolha(editor.dataset.folha === 'baixa' ? 'media' : 'baixa');
  });

  const vv = window.visualViewport;
  function ajustarTeclado() {
    const digitando = conteudo.contains(document.activeElement) && document.activeElement.matches('input[type="text"], textarea');
    const aberto = telaPequena.matches && !editor.hidden && digitando && vv.scale < 1.05 && innerHeight - vv.height > 140;
    const antes = editor.classList.contains('mt-teclado');
    editor.classList.toggle('mt-teclado', aberto);
    if (aberto) {
      editor.style.setProperty('--vv', `${vv.height}px`);
      editor.style.setProperty('--vt', `${vv.offsetTop}px`);
      document.activeElement.scrollIntoView({ block: 'center' });
    } else {
      editor.style.removeProperty('--vv');
      editor.style.removeProperty('--vt');
    }
    if (antes !== aberto) reenquadrar();
  }
  if (vv) { vv.addEventListener('resize', ajustarTeclado); vv.addEventListener('scroll', ajustarTeclado); }

  // ---------- começo ----------
  if (estado.nota) {
    avisoInicio.textContent = estado.nota;
    avisoInicio.hidden = false;
  }
  if (estado.projeto.comodos.length) mostrarEditor(); else mostrarInicio(false);

  return { obter, atualizar, cena: () => cena };
}
