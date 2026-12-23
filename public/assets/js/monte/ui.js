// Interface do "Monte seu projeto": tela inicial, abas do cômodo, catálogo, edição do móvel,
// planta e dados do envio. Estado único com atualização imutável; cada mudança redesenha o
// painel, sincroniza a cena 3D e salva no navegador (localStorage, com espera de 400 ms).
import {
  criarComodo, criarMovel, caixaPlanta, sobreposicoes, definirColunas, moverFrente,
  definirAbertura, limitarMovel, serializar, paredeDoObstaculo, porNaParede,
} from './modelo.js';
import {
  acrescentar, aplicarMudanca, buscarItens, cabeNoComodo, ehEncaixado, espacoNasParedes, faixaNoApoio, itensDoComodo,
  retirar, suporteDe, tipoDoComodo, trechosLivres,
} from './encaixe.js';
import {
  pecasDe, enquadrarFrente, faixaDaAltura, faixaDaLargura, mudarAltura, mudarLargura, trocarTipo, podeJuntar, juntar, pilhaDe, mudarPilha,
  gavetaEmCima, podeGavetaEmCima, dividir, podeDividir, tirar, modelosDeFrente, mesmoArranjo,
} from './frentes.js';
import { plantaSVG } from './planta.js';
import { pendencias } from './conferir.js';
import { comAberturas } from './aberturas.js';
import { validarProjeto } from './validar.js';
import {
  gerarPacote, baixarPDF, tirarFoto, prepararFoto, MAX_FOTOS, enviar, criarLink, mensagemWhatsApp, linkWhatsApp, tempoDeMontagem, TEMPO_MINIMO, LIMITE_ENVIO,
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
// De frente para a parede, o canto de onde se mede fica à esquerda (fundo e direita) ou à direita.
const CANTO = ['esquerdo', 'esquerdo', 'direito', 'direito'];
const NOMES_FRENTE = { porta: 'Porta', gaveta: 'Gaveta', basculante: 'Basculante', nicho: 'Aberto' };
const ABERTURAS = {
  porta: [['esquerda', 'Dobradiça à esquerda'], ['direita', 'Dobradiça à direita']],
  basculante: [['cima', 'Abre para cima'], ['baixo', 'Abre para baixo']],
};
const NOMES_OBST = { coluna: 'Coluna', janela: 'Janela', porta: 'Porta', viga: 'Viga' };
// Foto do item em 3D, gerada por scripts/miniaturas-monte.mjs
const icone = (tipo) => `<img class="mt-modulo-ico" src="assets/img/monte/${tipo}.webp" alt="" width="240" height="180" loading="lazy" decoding="async">`;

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

// Atualiza `alvo` para ficar igual ao HTML sem recriar o que já existe: o foco, o dedo no controle
// deslizante e a rolagem continuam onde estavam enquanto as medidas mudam.
function igualar(de, para) {
  for (const a of [...de.attributes]) if (!para.hasAttribute(a.name)) de.removeAttribute(a.name);
  for (const a of para.attributes) if (de.getAttribute(a.name) !== a.value) de.setAttribute(a.name, a.value);
  const valor = para.value; // antes: igualarFilhos pode tirar o texto de dentro do textarea novo
  igualarFilhos(de, para);
  if (de.localName === 'input') {
    if (de.type === 'checkbox' || de.type === 'radio') de.checked = para.hasAttribute('checked');
    else if (de.value !== valor) de.value = valor;
  } else if (de.localName === 'textarea' || de.localName === 'select') {
    if (de.value !== valor) de.value = valor;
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

// Desenho de uma peça (0 0 32 24) para os botões de tipo e de abertura
const linha = (d) => `<path d="${d}"/>`;
const TRACO_PECA = {
  porta: (abre) => (abre === 'direita' ? linha('M24 4L8 12l16 8M11 10v4') : linha('M8 4l16 8-16 8M21 10v4')),
  gaveta: () => linha('M5 12h22M13 7.5h6M13 16.5h6'),
  basculante: (abre) => (abre === 'baixo' ? linha('M7 20l9-15 9 15M14 7h4') : linha('M7 4l9 15 9-15M14 17h4')),
  nicho: () => linha('M5 12h22'),
};
const desenhoPeca = (tipo, abre) => `<svg viewBox="0 0 32 24" aria-hidden="true" focusable="false"><rect x="5" y="3" width="22" height="18"${tipo === 'nicho' ? ' class="mt-vao"' : ''}/>${TRACO_PECA[tipo](abre)}</svg>`;

// Miniatura da frente do móvel, na proporção de verdade, para os modelos prontos
function miniatura(movel, catalogo) {
  const k = Math.min(64 / movel.largura, 44 / movel.altura);
  const n = (v) => Math.round(v * 10) / 10;
  const W = n(movel.largura * k);
  const H = n(movel.altura * k);
  const partes = pecasDe(movel, catalogo).map((p) => {
    const [x, y, w, h] = [p.x * k, H - (p.y + p.altura) * k, p.largura * k, p.altura * k].map(n);
    let puxador = '';
    if (p.tipo === 'gaveta') puxador = linha(`M${n(x + w * 0.35)} ${n(y + h / 2)}h${n(w * 0.3)}`);
    if (p.tipo === 'basculante') puxador = linha(`M${n(x + w * 0.35)} ${n(y + h - 3)}h${n(w * 0.3)}`);
    if (p.tipo === 'porta') puxador = linha(`M${n(p.abre === 'esquerda' ? x + w - 3 : x + 3)} ${n(y + h / 2 - Math.min(4, h / 4))}v${n(Math.min(8, h / 2))}`);
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}"${p.tipo === 'nicho' ? ' class="mt-vao"' : ''}/>${puxador}`;
  }).join('');
  return `<svg viewBox="-1 -1 ${W + 2} ${H + 2}" width="${W + 2}" height="${H + 2}" aria-hidden="true" focusable="false"><rect width="${W}" height="${H}"/>${partes}</svg>`;
}

// ---------- interface ----------
export function iniciarUI(raiz, { estado: inicial, catalogo, acabamentos, cena: carregarCena }) {
  const el = (sel) => raiz.querySelector(sel);
  const inicio = el('[data-inicio]');
  const editor = el('[data-editor]');
  const conteudo = el('[data-conteudo]');
  const listaComodos = el('[data-comodos]');
  const abasEl = el('[data-abas]');
  const secoesEl = el('[data-abas-movel]');
  const pecasEl = el('[data-pecas]');
  const palco = pecasEl.parentElement;
  const carga = el('[data-carga]');
  const erroCena = el('[data-erro-cena]');
  const avisoInicio = el('[data-aviso]');
  const btVoltar = el('[data-voltar]');
  const formVazio = el('[data-form-vazio]');
  const btPortas = el('[data-portas]');
  const painel = el('[data-painel]');
  const alca = el('[data-alca]');
  const btSair = el('[data-acao="sair"]');
  const btDesfazer = el('[data-acao="desfazer"]');
  const btRefazer = el('[data-acao="refazer"]');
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
    peca: null, // porta, gaveta ou vão escolhido: { c, i }
    ajustadas: {}, // peças que a pessoa já mediu, por coluna: as outras é que cedem espaço
    origem: null, // o que a peça era antes de trocar de tipo, para poder voltar
    medida: {}, // medida escolhida em cada grupo de medidas
    obst: 0, // obstáculo aberto
    grupo: null, // grupo do catálogo à mostra (null: todos)
    lista: 'novo', // aba Móveis: 'novo' (catálogo) ou 'meus' (o que já está no cômodo)
    busca: '', // palavra digitada na busca do catálogo
    verTudo: false, // catálogo com os itens de todos os cômodos
    avisos: [],
    nota: inicial.aviso ?? null,
  };
  const historico = [];
  const futuro = []; // o que foi desfeito e ainda pode voltar
  let ultima = { chave: null, em: 0 };
  let cena = null;
  let carregando = null;
  let timerSalvar = 0;
  // Envio: fora do `estado` para que o progresso não redesenhe o painel nem a cena.
  // fase: ocioso | trabalhando | erro | enviado
  let envio = { fase: 'ocioso', msg: '' };
  let exportando = false;
  let fotos = []; // fotos do lugar: { blob, url }; ficam só na memória da página até o envio
  let recadoFotos = '';
  let previa = { chave: null, urls: [] }; // imagem de cada cômodo na conferência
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
        futuro.length = 0;
        // o primeiro cômodo não se desfaz: o botão levaria para a tela inicial, sem como refazer
        if (antes.comodos.length) historico.push(antes); else historico.length = 0;
        if (historico.length > MAX_DESFAZER) historico.shift();
        ultima = { chave, em: agora };
      }
      clearTimeout(timerSalvar);
      timerSalvar = setTimeout(salvar, ESPERA_SALVAR);
    }
    renderizar();
  }
  addEventListener('pagehide', () => { if (timerSalvar) salvar(); });

  const desfazer = () => andar(historico, futuro);
  const refazer = () => andar(futuro, historico);
  // Tira um projeto de uma pilha e guarda o atual na outra.
  function andar(de, para) {
    const projeto = de.pop();
    if (!projeto) return;
    para.push(estado.projeto);
    ultima = { chave: null, em: 0 };
    const comodo = projeto.comodos.find((c) => c.id === estado.comodoId) ?? projeto.comodos[0] ?? null;
    const sel = comodo?.moveis.some((m) => m.id === estado.sel) ? estado.sel : null;
    estado = { ...estado, projeto, comodoId: comodo?.id ?? null, sel, ajustadas: {}, origem: null, avisos: [], nota: null };
    toast.hidden = true;
    salvar();
    renderizar();
  }
  let timerToast = 0;
  function avisar(texto) {
    atualizar((s) => ({ ...s, avisos: [texto] }));
  }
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
        const antes = c.moveis[i];
        const r = limitarMovel(fn(copiar(antes)), catalogo, c);
        c.moveis = aplicarMudanca(c, r.movel, catalogo);
        avisos = r.avisos;
        return c;
      });
      return { ...novo, avisos, nota: null };
    }, chave);
  }

  // Medidas do cômodo mudaram: reajusta móveis e obstáculos para dentro dele.
  function reajustarComodo(c, antes) {
    const avisos = [];
    c.moveis = c.moveis.map((m) => {
      const r = limitarMovel(m, catalogo, c);
      avisos.push(...r.avisos);
      return r.movel;
    });
    c.obstaculos = c.obstaculos.map((o) => limitarObstaculo(o, c, paredeDoObstaculo(o, antes)));
    return avisos;
  }

  // `parede`: porta ou janela que continua encostada quando o cômodo muda de tamanho.
  function limitarObstaculo(o, c, parede = null) {
    const n = { ...o };
    n.largura = limitar(n.largura, 0.05, c.largura);
    n.profundidade = limitar(n.profundidade, 0.05, c.profundidade);
    n.altura = limitar(n.altura, 0.05, c.altura);
    n.x = arred(limitar(n.x, 0, c.largura - n.largura));
    n.y = arred(limitar(n.y, 0, c.profundidade - n.profundidade));
    n.elevacao = arred(limitar(n.elevacao, 0, c.altura - n.altura));
    return Number.isInteger(parede) ? porNaParede(n, c, parede) : n;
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
          if (id) editar(id); else sairDaEdicao();
        },
        aoAbrir: () => rotularPortas(),
        aoGirar: () => {
          marcarVista(null);
          if (focoAtual) { giradoEm = chaveEdicao(); focoAtual = 'girado'; }
        },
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
    for (const par of sobreposicoes(comodo, catalogo)) par.forEach((id) => { if (!id.startsWith('o_')) ids.add(id); });
    return ids;
  }

  function sincronizarCena() {
    const comodo = comodoDe(estado);
    if (!cena || !comodo || editor.hidden || exportando) return;
    cena.desenhar(estado.projeto, comodo.id);
    cena.definirConflitos([...conflitosDe(comodo)]);
    cena.selecionar(estado.sel);
    sincronizarFoco();
    rotularPortas();
  }

  // ---------- móvel visto de frente (portas e gavetas) ----------
  // Na parte de portas e gavetas a câmera vai para a frente do móvel e cada porta ou gaveta vira um
  // botão em cima do 3D. `verFrente` fica falso enquanto a pessoa olha o cômodo inteiro.
  let verFrente = true;
  let focoAtual = ''; // '<modo> <id>', ou 'girado' depois que a pessoa mexeu na câmera
  let giradoEm = '';
  const chaveEdicao = () => `${estado.sel} ${estado.secao}`;
  const movelAtual = () => comodoDe(estado)?.moveis.find((m) => m.id === estado.sel) ?? null;
  const defDe = (m) => catalogo.modulos[m.tipo];
  const ehPlanejado = (m) => defDe(m).grupo === 'planejado';
  const temCores = (m) => ehPlanejado(m) || Boolean(defDe(m).cor);
  const secaoDe = (m) => ((estado.secao === 'frentes' && !m.colunas.length) || (estado.secao === 'cores' && !temCores(m)) ? 'medidas' : estado.secao);
  const editandoFrentes = () => {
    const m = estado.aba === 'editar' ? movelAtual() : null;
    return m && secaoDe(m) === 'frentes' ? m : null;
  };
  // Onde a câmera fica: de frente (portas e gavetas), de perto (tamanho e cores) ou no cômodo todo.
  function sincronizarFoco() {
    const m = estado.aba === 'editar' ? movelAtual() : null;
    if (focoAtual === 'girado' && m && giradoEm === chaveEdicao()) return;
    let modo = '';
    if (m && verFrente) modo = { frentes: 'frente', medidas: 'perto', cores: 'perto' }[secaoDe(m)] ?? '';
    const novo = modo ? `${modo} ${m.id}` : '';
    if (novo === focoAtual) return;
    focoAtual = novo;
    if (modo === 'frente') cena.focar(m.id);
    else if (modo === 'perto') cena.aproximar(m.id);
    else cena.desfocar();
    marcarVista(modo === 'frente' ? 'frente' : modo === 'perto' ? null : 'perspectiva');
  }
  function rotularPortas() {
    const m = movelAtual();
    btPortas.textContent = cena?.abertas(m?.id) ? 'Fechar portas' : 'Abrir portas';
    btPortas.hidden = Boolean(m && !m.colunas.length);
  }
  const nomePeca = (p) => `${NOMES_FRENTE[p.tipo]}, ${paraCm(p.largura)} por ${paraCm(p.altura)} centímetros`;
  function desenharPecas() {
    const m = verFrente ? editandoFrentes() : null;
    pecasEl.hidden = !m;
    if (!m) { pecasEl.replaceChildren(); return; }
    const e = enquadrarFrente(m, palco.clientWidth, palco.clientHeight);
    const topo = e.y + m.altura * e.escala;
    const px = (v) => `${Math.round(v * 10) / 10}px`;
    trocarHtml(pecasEl, pecasDe(m, catalogo).map((p) => {
      const w = p.largura * e.escala;
      const h = p.altura * e.escala;
      const ativa = estado.peca?.c === p.c && estado.peca.i === p.i;
      const medida = w >= 62 && h >= 20 ? `${paraCm(p.largura)} × ${paraCm(p.altura)}` : h >= 20 && w >= 30 ? paraCm(p.altura) : '';
      return `<button type="button" class="mt-peca" data-acao="peca" data-c="${p.c}" data-i="${p.i}" data-k="peca-${p.c}-${p.i}" data-pos="${px(e.x + p.x * e.escala)} ${px(topo - (p.y + p.altura) * e.escala)} ${px(w)} ${px(h)}" aria-pressed="${ativa}" aria-label="${nomePeca(p)}">${medida ? `<span>${medida}</span>` : ''}</button>`;
    }).join(''));
    // posição por script: a política de segurança da página não aceita style no HTML gerado
    for (const b of pecasEl.children) [b.style.left, b.style.top, b.style.width, b.style.height] = b.dataset.pos.split(' ');
  }
  new ResizeObserver(desenharPecas).observe(palco);
  pecasEl.addEventListener('click', (e) => { if (e.target === pecasEl) atualizar((s) => ({ ...s, peca: null })); });

  function editar(id) {
    verFrente = true;
    atualizar((s) => ({ ...s, sel: id, aba: 'editar', peca: null, ajustadas: {}, origem: null, avisos: [], nota: null }));
    conteudo.scrollTop = 0;
    abrirFolha();
  }
  function sairDaEdicao() {
    atualizar((s) => ({ ...s, sel: null, aba: s.aba === 'editar' ? 'moveis' : s.aba, peca: null, avisos: [] }));
    conteudo.scrollTop = 0;
  }

  // ---------- telas ----------
  function mostrarInicio(adicionando) {
    mostrarEtapa('comodo');
    inicio.hidden = false;
    editor.hidden = true;
    document.documentElement.classList.remove('mt-aberto');
    scrollTo(0, 0);
    desenharMedidas();
    btVoltar.hidden = !adicionando;
    const nome = formVazio.querySelector('[name="nome"]');
    nome.value = estado.projeto.comodos.length ? `Cômodo ${estado.projeto.comodos.length + 1}` : 'Cômodo';
    marcarNome();
  }
  // Botão Voltar do celular: fecha a planta ampliada ou o editor, em vez de sair do site.
  const pilha = [];
  function abrirCamada(aoVoltar) {
    pilha.push(aoVoltar);
    history.pushState({ monte: pilha.length }, '');
  }
  function fecharCamada(senao) { if (pilha.length) history.back(); else senao(); }
  addEventListener('popstate', () => { pilha.pop()?.(); });

  // Editando um móvel, o Voltar do celular volta para o cômodo; só depois sai do editor.
  let saindo = false;
  function voltarDoEditor() {
    if (estado.aba === 'editar' && !saindo) { sairDaEdicao(); abrirCamada(voltarDoEditor); return; }
    saindo = false;
    mostrarInicio(estado.projeto.comodos.length > 0);
  }
  function sairDoEditor() {
    saindo = pilha.length > 0;
    fecharCamada(() => mostrarInicio(estado.projeto.comodos.length > 0));
  }
  function entrarNoEditor() {
    // vindo da tela de medidas, o Voltar passa a sair do editor em vez de voltar às medidas
    if (pilha.length) pilha[pilha.length - 1] = voltarDoEditor;
    else if (telaPequena.matches) abrirCamada(voltarDoEditor);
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
      aba: 'moveis',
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
        abrirCamada(() => focarEtapa('comodo'));
        perguntarAberturas(renovarIds(c), `Modelo: ${bt.querySelector('.mt-modelo-nome').textContent}`);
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
    if (formVazio.querySelector('[data-etapa="medidas"]').hidden) return;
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
    // o Voltar do celular volta uma tela de cada vez: aberturas, medidas, cômodo
    const voltarAsMedidas = () => { focarEtapa('medidas'); abrirCamada(() => focarEtapa('comodo')); };
    if (pilha.length) pilha[pilha.length - 1] = voltarAsMedidas; else abrirCamada(voltarAsMedidas);
    perguntarAberturas(criarComodo({ nome, largura, profundidade, altura }, catalogo), `Passo 3 de 3: ${nome}`);
  });
  btVoltar.addEventListener('click', entrarNoEditor);

  // ---------- porta e janela, antes dos móveis ----------
  let novo = null; // { comodo, alvo: 'porta' | 'janela', porta, janela }: ainda fora do projeto
  const alvoAberturas = formVazio.querySelector('[data-aberturas]');
  // Como os lugares aparecem no desenho visto de cima: de lado a lado, ou do fundo para a frente
  const LUGARES = [['inicio', 'À esquerda', 'Ao fundo'], ['meio', 'No meio', 'No meio'], ['fim', 'À direita', 'À frente']];
  function perguntarAberturas(comodo, titulo) {
    novo = { comodo, alvo: 'porta', porta: null, janela: null };
    formVazio.querySelector('[data-ab-passo]').textContent = titulo;
    desenharAberturas();
    focarEtapa('aberturas');
  }
  function desenharAberturas() {
    const { comodo, alvo } = novo;
    const escolha = novo[alvo];
    const pronto = comAberturas(comodo, novo);
    const nome = { porta: 'Porta', janela: 'Janela' };
    const resumo = (e) => (e === 'nao' ? 'não tem' : e ? NOMES_PAREDE[e.parede].toLowerCase() : 'escolha a parede');
    const abas = ['porta', 'janela'].map((t) => `<button type="button" class="mt-med-aba" data-ab-alvo="${t}" data-k="ab-${t}" aria-pressed="${t === alvo}"><strong>${nome[t]}</strong><span>${resumo(novo[t])}</span></button>`).join('');
    const k = Math.min(200 / comodo.largura, 104 / comodo.profundidade);
    const n = (v) => Math.round(v * k * 10) / 10;
    const [w, h] = [n(comodo.largura), n(comodo.profundidade)];
    const caixas = comodo.moveis.map((m) => caixaPlanta(m, comodo)).map((b) => `<rect x="${n(b.x0)}" y="${n(b.z0)}" width="${n(b.x1 - b.x0)}" height="${n(b.z1 - b.z0)}" class="mt-ab-movel"/>`).join('');
    const vaos = pronto.obstaculos.map((o) => {
      const deitado = o.parede % 2 === 0;
      const [x, y] = [n(o.x) + (o.parede === 1 ? n(o.largura) : 0), n(o.y) + (o.parede === 2 ? n(o.profundidade) : 0)];
      return `<rect x="${deitado ? x : x - 4}" y="${deitado ? y - 4 : y}" width="${deitado ? n(o.largura) : 8}" height="${deitado ? 8 : n(o.profundidade)}" rx="2" class="mt-ab-${o.tipo}"/>`;
    }).join('');
    const paredes = NOMES_PAREDE.map((t, i) => `<label class="mt-parede mt-parede-${i}"><input type="radio" name="mt-ab-parede" value="${i}" data-k="ab-p${i}"${escolha?.parede === i ? ' checked' : ''}><span>${t}</span></label>`).join('');
    const lugares = escolha && escolha !== 'nao' ? LUGARES.map(([id, deitada, emPe]) => `<button type="button" class="mt-chip" data-ab-onde="${id}" data-k="ab-o-${id}" aria-pressed="${escolha.onde === id}">${escolha.parede % 2 ? emPe : deitada}</button>`).join('') : '';
    const semJanela = alvo === 'janela' && !lugares ? `<button type="button" class="mt-chip" data-ab-nao data-k="ab-nao" aria-pressed="${escolha === 'nao'}">Não tem janela</button>` : '';
    const naFrente = sobreposicoes(pronto, catalogo).filter((par) => par.some((id) => id.startsWith('o_'))).flat().filter((id) => !id.startsWith('o_'));
    const nomes = [...new Set(naFrente.map((id) => nomeMovel(comodo.moveis.find((m) => m.id === id))))];
    const dica = nomes.length ? `Nesse lugar já tem ${nomes.slice(0, 2).join(' e ').toLowerCase()}${nomes.length > 2 ? ' e outros itens' : ''}. Você pode mudar no editor.` : 'Se não souber ainda, comece assim mesmo e marque depois.';
    trocarHtml(alvoAberturas, `<div class="mt-med-abas mt-ab-abas" role="group" aria-label="O que marcar">${abas}</div>
      <fieldset class="mt-mapa"><legend class="mt-sr">Em qual parede fica a ${alvo}?</legend><div class="mt-mapa-grade">${paredes}
        <div class="mt-ab-desenho"><svg viewBox="-6 -6 ${w + 12} ${h + 12}" aria-hidden="true" focusable="false"><rect width="${w}" height="${h}" class="mt-ab-piso"/>${caixas}${vaos}</svg></div></div></fieldset>
      <div class="mt-chips" data-k="ab-lugares">${lugares}${semJanela}</div>
      <p class="mt-dica" role="status">${esc(dica)}</p>`);
  }
  alvoAberturas.addEventListener('change', (e) => {
    if (e.target.name !== 'mt-ab-parede') return;
    novo[novo.alvo] = { parede: Number(e.target.value), onde: novo[novo.alvo]?.onde ?? (novo.alvo === 'porta' ? 'fim' : 'meio') };
    desenharAberturas();
  });
  alvoAberturas.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.abAlvo) novo.alvo = b.dataset.abAlvo;
    else if (b.dataset.abOnde) novo[novo.alvo] = { ...novo[novo.alvo], onde: b.dataset.abOnde };
    else novo.janela = novo.janela === 'nao' ? null : 'nao';
    desenharAberturas();
  });
  formVazio.querySelector('[data-comecar]').addEventListener('click', () => adicionarComodo(comAberturas(novo.comodo, novo)));
  formVazio.querySelector('[data-ab-voltar]').addEventListener('click', () => fecharCamada(() => focarEtapa('comodo')));

  // Começo em telas curtas: que cômodo é, quanto mede e onde ficam a porta e a janela.
  function mostrarEtapa(nome) {
    formVazio.querySelectorAll('[data-etapa]').forEach((e) => { e.hidden = e.dataset.etapa !== nome; });
    el('[data-modelos]').hidden = nome !== 'comodo';
    el('[data-partidas]').classList.toggle('mt-so-medidas', nome !== 'comodo');
    formVazio.querySelector('[data-nome-escolhido]').textContent = campoVazio('nome').value;
  }
  function focarEtapa(nome) {
    mostrarEtapa(nome);
    formVazio.scrollIntoView({ block: telaPequena.matches && nome !== 'comodo' ? 'start' : 'nearest' });
    formVazio.querySelector(`[data-etapa="${nome}"] h2`).focus({ preventScroll: true });
  }
  formVazio.querySelector('[data-continuar]').addEventListener('click', () => {
    abrirCamada(() => focarEtapa('comodo'));
    focarEtapa('medidas');
    desenharMedidas();
  });
  formVazio.querySelector('[data-trocar-comodo]').addEventListener('click', () => fecharCamada(() => focarEtapa('comodo')));

  // Tela inicial: nome pronto com um toque, botões de + e −, e o desenho do piso na proporção certa
  const campoVazio = (nome) => formVazio.querySelector(`[name="${nome}"]`);
  function medidaVazia(nome) {
    const lim = catalogo.comodo;
    const [min, max] = nome === 'altura' ? [lim.peDireitoMin, lim.peDireitoMax] : [lim.ladoMin, lim.ladoMax];
    const v = lerMedida(campoVazio(nome).value, min, max);
    return { v, min, max };
  }
  function marcarNome() {
    formVazio.querySelectorAll('[data-nome]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.nome === campoVazio('nome').value)));
  }
  function desenharMedidas() {
    const l = medidaVazia('largura').v;
    const p = medidaVazia('profundidade').v;
    const alvo = formVazio.querySelector('[data-croqui]');
    if (!l || !p || l <= 0 || p <= 0) { alvo.innerHTML = ''; return; }
    const k = Math.min(150 / l, 70 / p);
    const w = Math.max(14, l * k);
    const h = Math.max(14, p * k);
    const x = (240 - w) / 2;
    const y = 26 + (70 - h) / 2;
    alvo.innerHTML = `<svg viewBox="0 0 240 104" aria-hidden="true" focusable="false">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" class="mt-croqui-piso"/>
      <text x="120" y="${y - 9}" text-anchor="middle">${paraCm(l)} cm</text>
      <text x="${x + w + 9}" y="${y + h / 2 + 5}">${paraCm(p)} cm</text></svg>`;
  }
  formVazio.addEventListener('input', (e) => { marcarErro(e.target.name, false); desenharMedidas(); });
  formVazio.addEventListener('click', (e) => {
    const nome = e.target.closest('[data-nome]');
    if (nome) { campoVazio('nome').value = nome.dataset.nome; marcarNome(); }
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
    setTimeout(() => {
      if (focoAtual.startsWith('perto')) cena?.aproximar(estado.sel);
      else if (nome && !focoAtual) cena?.vista(nome);
    }, 80);
  }
  raiz.querySelectorAll('[data-vista]').forEach((bt) => bt.addEventListener('click', () => {
    verFrente = bt.dataset.vista === 'frente' && Boolean(editandoFrentes());
    if (focoAtual === 'girado') giradoEm = '';
    if (cena) sincronizarFoco();
    desenharPecas();
    if (focoAtual) return;
    marcarVista(bt.dataset.vista);
    cena?.vista(bt.dataset.vista);
  }));
  btPortas.addEventListener('click', () => {
    if (!cena) return;
    cena.alternarPortas(estado.sel ?? undefined);
    rotularPortas();
  });
  el('[data-tentar]').addEventListener('click', garantirCena);

  // ---------- renderização do painel ----------
  // Grupo de medidas: escolhe-se uma e ela ganha um controle grande (deslizar, + e −, ou digitar).
  // itens: [{ campo, rotulo, valor, min, max }] em metros.
  function medidor(id, alvo, itens) {
    const at = itens.find((i) => i.campo === estado.medida[id]) ?? itens[0];
    const passo = at.max - at.min < 0.1 ? 0.005 : 0.01;
    const max = Math.max(at.min, at.max);
    const abas = itens.length < 2 ? '' : `<div class="mt-med-abas" role="group" aria-label="Medida para ajustar">${itens.map((i) => `<button type="button" class="mt-med-aba" data-acao="medida" data-grupo="${id}" data-qual="${i.campo}" data-k="${id}-${i.campo}" aria-pressed="${i === at}"><span>${itens.length > 3 && i.rotulo === 'Profundidade' ? '<abbr title="Profundidade">Profund.</abbr>' : esc(i.rotulo)}</span><strong>${paraCm(i.valor)}</strong></button>`).join('')}</div>`;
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

  // Barra de cima: os cômodos ou, com um móvel em edição, o nome dele e o que se faz com ele inteiro.
  function htmlTopo(comodo, m) {
    if (m) {
      const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
      return `<h2 class="mt-topo-nome" data-k="topo-nome">${esc(nomeMovel(m))}</h2>
        <button type="button" class="mt-topo-bt" data-acao="duplicar" data-k="duplicar" aria-label="Duplicar móvel"${comodo.moveis.length >= MAX_MOVEIS ? ' disabled' : ''}>${ico('M9 9h11v11H9zM5 15H4V4h11v1')}</button>
        <button type="button" class="mt-topo-bt mt-perigo" data-acao="excluir" data-k="excluir" aria-label="Excluir móvel">${ico('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5')}</button>`;
    }
    const abas = estado.projeto.comodos.map((c) => `<button type="button" class="mt-comodo" data-acao="ir-comodo" data-id="${esc(c.id)}" aria-pressed="${c === comodo}" data-k="c-${esc(c.id)}">${esc(c.nome || 'Cômodo')}</button>`);
    if (estado.projeto.comodos.length < MAX_COMODOS) abas.push('<button type="button" class="mt-comodo mt-comodo-novo" data-acao="novo-comodo" data-k="novo-comodo">+ Cômodo</button>');
    return abas.join('');
  }

  function htmlAvisos(comodo) {
    const itens = [...estado.avisos];
    const nomes = new Map(comodo.moveis.map((m) => [m.id, nomeMovel(m)]));
    const nomeDe = (id) => nomes.get(id) ?? `${NOMES_OBST[comodo.obstaculos[Number(id.slice(2))]?.tipo] ?? 'Obstáculo'}`;
    for (const [a, b] of sobreposicoes(comodo, catalogo)) {
      if (estado.aba === 'editar' && estado.sel && a !== estado.sel && b !== estado.sel) continue;
      const [na, nb] = [nomeDe(a), nomeDe(b)];
      itens.push(na === nb ? `Dois móveis iguais (${na}) estão no mesmo lugar.` : `${na} e ${nb} estão no mesmo lugar.`);
    }
    const v = validarProjeto(estado.projeto, catalogo);
    if (!v.ok) itens.push(...v.erros.slice(0, 3));
    if (!itens.length && !estado.nota) return '';
    const unicos = [...new Set(itens)];
    const nota = estado.nota ? `<p class="mt-nota">${esc(estado.nota)}</p>` : '';
    return `<div class="mt-avisos">${nota}${itens.length ? `<ul>${unicos.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div>`;
  }

  // Escolha da parede num desenho do cômodo visto de cima.
  function mapaDeParedes(nome, atual, attrs, { solto = false } = {}) {
    const op = (v, t) => `<label class="mt-parede mt-parede-${v}"><input type="radio" name="${nome}" value="${v}" data-campo="parede" ${attrs} data-k="${nome}-${v}"${v === atual ? ' checked' : ''}><span>${t}</span></label>`;
    return `<fieldset class="mt-mapa"><legend>Em qual parede? <span>(cômodo visto de cima)</span></legend>
      <div class="mt-mapa-grade">${NOMES_PAREDE.map((t, i) => op(String(i), t)).join('')}${solto ? op('livre', 'Solto') : ''}</div></fieldset>`;
  }

  function medidasObstaculo(o, c) {
    const parede = paredeDoObstaculo(o, c);
    const altura = { campo: 'altura', rotulo: 'Altura', valor: o.altura, min: 0.05, max: c.altura };
    const chao = { campo: 'elevacao', rotulo: 'Do chão', valor: o.elevacao, min: 0, max: c.altura - o.altura };
    if (parede === null) {
      return [
        { campo: 'largura', rotulo: 'Largura', valor: o.largura, min: 0.05, max: c.largura }, altura,
        { campo: 'profundidade', rotulo: 'Profund.', valor: o.profundidade, min: 0.05, max: c.profundidade },
        { campo: 'x', rotulo: 'Da esquerda', valor: o.x, min: 0, max: c.largura - o.largura },
        { campo: 'y', rotulo: 'Do fundo', valor: o.y, min: 0, max: c.profundidade - o.profundidade }, chao,
      ];
    }
    const [vao, pos, comp] = parede % 2 === 0 ? ['largura', 'x', c.largura] : ['profundidade', 'y', c.profundidade];
    return [
      { campo: vao, rotulo: 'Largura', valor: o[vao], min: 0.05, max: comp }, altura,
      { campo: pos, rotulo: `Canto ${CANTO[parede].slice(0, 3)}.`, valor: o[pos], min: 0, max: comp - o[vao] }, chao,
    ];
  }

  function abaComodo(c) {
    const lim = catalogo.comodo;
    const obst = c.obstaculos.map((o, i) => {
      const a = `data-alvo="obst" data-i="${i}"`;
      const aberto = i === estado.obst;
      const resumo = `<button type="button" class="mt-item" data-acao="abrir-obst" data-i="${i}" data-k="o${i}-abrir" aria-expanded="${aberto}"><span>${NOMES_OBST[o.tipo]}</span><span class="mt-item-med">${paraCm(paredeDoObstaculo(o, c) % 2 ? o.profundidade : o.largura)} × ${paraCm(o.altura)} cm</span></button>`;
      if (!aberto) return `<li data-k="o${i}">${resumo}</li>`;
      return `<li class="mt-obst" data-k="o${i}">${resumo}
        ${o.tipo === 'janela' || o.tipo === 'porta' ? mapaDeParedes(`mt-o${i}-parede`, String(paredeDoObstaculo(o, c)), a) : ''}
        ${medidor(`o${i}`, a, medidasObstaculo(o, c))}
        <button type="button" class="mt-bt-texto mt-perigo" data-acao="remover-obst" data-i="${i}" data-k="o${i}-rm">Remover ${NOMES_OBST[o.tipo].toLowerCase()}</button>
      </li>`;
    }).join('');
    const a = 'data-alvo="comodo"';
    const lado = (v) => Math.min(lim.ladoMax, Math.max(8, v)); // régua até 8 m; acima disso, digitando
    return `${chipsDeTipo(c)}
      <h2 class="mt-titulo">Medidas do cômodo</h2>
      ${medidor('comodo', a, [
        { campo: 'largura', rotulo: 'Largura', valor: c.largura, min: lim.ladoMin, max: lado(c.largura) },
        { campo: 'profundidade', rotulo: 'Profundidade', valor: c.profundidade, min: lim.ladoMin, max: lado(c.profundidade) },
        { campo: 'altura', rotulo: 'Pé-direito', valor: c.altura, min: lim.peDireitoMin, max: lim.peDireitoMax },
      ])}
      ${htmlCores(c)}
      <h3 class="mt-sub">Portas, janelas e colunas</h3>
      <p class="mt-dica">Marque o que os móveis precisam respeitar.</p>
      ${obst ? `<ul class="mt-lista mt-itens">${obst}</ul>` : ''}
      <div class="mt-chips">${c.obstaculos.length < MAX_OBSTACULOS ? Object.entries(NOMES_OBST).map(([v, t]) => `<button type="button" class="mt-chip" data-acao="add-obst" data-tipo="${v}" data-k="add-obst-${v}">+ ${t}</button>`).join('') : ''}</div>
      <div class="mt-rodape-aba">
        <div class="mt-campo"><label for="mt-comodo-nome">Nome do cômodo</label><input id="mt-comodo-nome" type="text" maxlength="60" enterkeyhint="done" value="${esc(c.nome)}" data-campo="nome" ${a} data-k="comodo-nome"></div>
        <button type="button" class="mt-bt-texto mt-perigo" data-acao="excluir-comodo" data-k="excluir-comodo">Excluir este cômodo</button></div>`;
  }

  // Cor da parede e piso: só para ver se o móvel combina com a casa.
  function htmlCores(c) {
    const lista = (campo, titulo, opcoes, fundo) => {
      if (!opcoes?.length) return '';
      const atual = opcoes.find((x) => x.id === c[campo]) ?? opcoes[0];
      return `<fieldset class="x3d-grupo" data-k="g-${campo}"><legend>${titulo}</legend><div class="x3d-mdf">${opcoes.map((x) => `<label class="x3d-amostra" title="${esc(x.nome)}"><input type="radio" name="mt-${campo}" value="${esc(x.id)}" data-campo="${campo}" data-alvo="comodo" data-k="${campo}-${esc(x.id)}"${x === atual ? ' checked' : ''} aria-label="${esc(x.nome)}"><span class="x3d-amostra-cor" style="background:${esc(fundo(x))}"></span></label>`).join('')}</div>
        <p class="x3d-mdf-nome">${esc(atual.nome)}</p></fieldset>`;
    };
    const piso = (x) => (x.tipo === 'placa' ? `conic-gradient(${x.base} 25%,${x.veio} 0 26%,${x.base} 0 50%,${x.veio} 0 51%,${x.base} 0 75%,${x.veio} 0 76%,${x.base} 0 99%,${x.veio} 0)`
      : `repeating-linear-gradient(90deg,${x.base} 0 5px,${x.veio} 5px 6px,${x.base} 6px 11px)`);
    return lista('corParede', 'Cor da parede', acabamentos.paredes, (x) => x.cor) + lista('piso', 'Piso', acabamentos.pisos, piso);
  }

  // Que cômodo é: decide o que o catálogo mostra.
  function chipsDeTipo(c) {
    const atual = tipoDoComodo(c);
    return `<h2 class="mt-titulo">Que cômodo é este?</h2>
      <div class="mt-nomes mt-tipo-comodo" role="group" aria-label="Que cômodo é este?">${Object.entries(catalogo.ambientes).map(([id, nome]) => `<button type="button" class="mt-chip" data-acao="tipo-comodo" data-tipo-comodo="${id}" data-k="amb-${id}" aria-pressed="${id === atual}">${esc(nome)}</button>`).join('')}</div>`;
  }

  // Contas que olham o cômodo inteiro: refeitas só quando ele muda.
  const contas = new WeakMap();
  function contaDe(c, chave, fazer) {
    if (!contas.has(c)) contas.set(c, new Map());
    const m = contas.get(c);
    if (!m.has(chave)) m.set(chave, fazer());
    return m.get(chave);
  }
  const cabeAqui = (c, tipo) => contaDe(c, tipo, () => cabeNoComodo(c, tipo, catalogo));

  function abaMoveis(c) {
    const n = c.moveis.length;
    const verMeus = estado.lista === 'meus' && n > 0;
    const bt = (id, t) => `<button type="button" class="mt-tr-bt" data-acao="lista" data-lista="${id}" data-k="lista-${id}" aria-pressed="${(id === 'meus') === verMeus}">${t}</button>`;
    const troca = n ? `<div class="mt-troca" role="group" aria-label="O que mostrar" data-k="troca">${bt('novo', '+ Adicionar')}${bt('meus', `Neste cômodo (${n})`)}</div>` : '';
    return `${troca}<div data-k="corpo-${verMeus ? 'meus' : 'novo'}">${verMeus ? htmlMeus(c) : htmlCatalogo(c)}</div>`;
  }

  function htmlMeus(c) {
    const lista = c.moveis.map((m) => `<li data-k="li-${esc(m.id)}"><button type="button" class="mt-meu" data-acao="selecionar" data-id="${esc(m.id)}" data-k="sel-${esc(m.id)}">
        ${m.colunas.length ? miniatura(m, catalogo) : icone(m.tipo)}<span>${esc(nomeMovel(m))}</span><span class="mt-modulo-med">${paraCm(m.largura)} × ${paraCm(m.altura < 0.1 ? m.profundidade : m.altura)} cm</span></button></li>`).join('');
    return `<p class="mt-dica">Toque num item, aqui ou no 3D, para mudar.</p><ul class="mt-meus">${lista}</ul>`;
  }

  function htmlCatalogo(c) {
    const tipo = tipoDoComodo(c);
    const grupos = itensDoComodo(catalogo, estado.verTudo ? null : tipo);
    const aberto = grupos.find((g) => g.id === estado.grupo) ?? null;
    const cheio = c.moveis.length >= MAX_MOVEIS ? ' disabled' : '';
    const card = ([id, d]) => {
      const cabe = cabeAqui(c, id);
      return `<button type="button" class="mt-modulo${cabe ? '' : ' mt-nao-cabe'}" data-acao="add-movel" data-tipo="${id}" data-k="add-${id}"${cheio}>
        ${icone(id)}
        <span class="mt-modulo-nome">${esc(d.nome)}</span>
        <span class="mt-modulo-med">${cabe ? `${paraCm(d.largura[0])} × ${paraCm(d.altura[0] < 0.1 ? d.profundidade[0] : d.altura[0])} cm` : 'Sem espaço livre'}</span>
      </button>`;
    };
    const busca = `<div class="mt-busca" data-k="busca"><label class="mt-sr" for="mt-busca">Buscar item</label>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.3 15.3L20 20"/></svg>
        <input id="mt-busca" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" maxlength="40" placeholder="Buscar: forno, pia, cama…" value="${esc(estado.busca)}" data-busca data-k="campo-busca">
        ${estado.busca ? '<button type="button" class="mt-topo-bt" data-acao="limpar-busca" data-k="limpar-busca" aria-label="Limpar busca"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' : ''}</div>`;
    if (estado.busca.trim()) {
      const achados = buscarItens(catalogo, estado.busca, tipo);
      return `${busca}<p class="mt-dica" role="status" data-k="achados">${achados.length ? `${achados.length} ${achados.length === 1 ? 'item encontrado' : 'itens encontrados'}` : 'Nenhum item com esse nome. Tente outra palavra ou escreva o que precisa nas observações, em Enviar.'}</p>
        <div class="mt-catalogo" data-k="resultado">${achados.map(card).join('')}</div>`;
    }
    const filtro = [{ id: '', nome: 'Tudo' }, ...grupos].map((g) => `<button type="button" class="mt-chip" data-acao="grupo" data-grupo="${g.id}" data-k="grupo-${g.id}" aria-pressed="${g.id === (aberto?.id ?? '')}">${esc(g.nome)}</button>`).join('');
    const secoes = (aberto ? [aberto] : grupos).map((g) => `<section data-k="g-${g.id}" aria-label="${esc(g.nome)}"><h3 class="mt-sub">${esc(g.nome)}</h3><div class="mt-catalogo">${g.itens.map(card).join('')}</div></section>`).join('');
    const nome = catalogo.ambientes[tipo];
    const outros = tipo ? `<button type="button" class="mt-bt-texto mt-largo" data-acao="ver-tudo" data-k="ver-tudo" aria-pressed="${estado.verTudo}">${estado.verTudo ? `Mostrar só o que é de ${esc(nome.toLowerCase())}` : 'Mostrar itens de outros cômodos'}</button>` : '';
    return `${busca}
      <div data-k="pergunta">${tipo ? '' : `${chipsDeTipo(c)}<p class="mt-dica">Assim mostramos só o que combina com ele.</p>`}</div>
      <div data-k="espaco">${htmlEspaco(c)}</div>
      <div class="mt-filtro" role="group" aria-label="Mostrar" data-k="filtro">${filtro}</div>
      <div data-k="secoes">${secoes}</div>
      ${outros}`;
  }

  // Quanto sobra no chão, junto de cada parede.
  function htmlEspaco(c) {
    if (!c.moveis.length) return '';
    const livres = contaDe(c, '#espaco', () => espacoNasParedes(c, catalogo));
    return `<h3 class="mt-espaco-t">Espaço que sobra em cada parede</h3>
      <dl class="mt-espaco">${NOMES_PAREDE.map((t, i) => `<div><dt>${t}</dt><dd>${livres[i] < 0.05 ? 'cheia' : `${paraCm(Math.floor(livres[i] * 100) / 100)} cm`}</dd></div>`).join('')}</dl>`;
  }

  // A parede vista de frente, com o que já está nela e o espaço que sobra dos lados do móvel.
  function tiraDaParede(m, c) {
    const { comp, livres, cheios } = trechosLivres(c, m, m.parede, catalogo);
    const eu = [m.posicao, m.posicao + m.largura];
    const vaos = livres.flatMap((l) => {
      const [a, b] = [l.posicao, l.posicao + l.largura];
      return b <= eu[0] || a >= eu[1] ? [[a, b]] : [[a, eu[0]], [eu[1], b]];
    }).filter(([a, b]) => b - a > 0.005);
    const L = 320;
    const k = L / comp;
    const espelho = CANTO[m.parede] === 'direito';
    const x = ([a, b]) => Math.round((espelho ? comp - b : a) * k * 10) / 10;
    const w = ([a, b]) => Math.round((b - a) * k * 10) / 10;
    const caixa = (t, classe) => `<rect x="${x(t)}" y="22" width="${w(t)}" height="26" class="${classe}"/>`;
    const maior = Math.max(0, ...vaos.map(([a, b]) => b - a));
    const texto = maior ? `Sobram ${vaos.map((v) => [x(v), v]).sort((a, b) => a[0] - b[0]).map(([, [a, b]]) => `${paraCm(b - a)} cm`).join(' e ')} livres nesta parede.` : 'Não sobra espaço nesta parede, nesta altura.';
    return `<div class="mt-tira" data-k="tira"><svg viewBox="-1 0 ${L + 2} 50" aria-hidden="true" focusable="false">
        <rect x="0" y="22" width="${L}" height="26" class="mt-tira-parede"/>${cheios.map(([a, b]) => caixa([Math.max(0, a), Math.min(comp, b)], 'mt-tira-outro')).join('')}${caixa(eu, 'mt-tira-eu')}
        ${vaos.filter((v) => w(v) >= 30).map((v) => `<text x="${x(v) + w(v) / 2}" y="15" text-anchor="middle">${paraCm(v[1] - v[0])}</text>`).join('')}</svg>
      <p class="mt-dica">${texto}</p></div>`;
  }

  // Portas e gavetas. Sem peça escolhida: modelos prontos para o móvel todo. Com uma peça: só ela.
  function htmlFrentes(m) {
    const pecas = pecasDe(m, catalogo);
    const n = pecas.findIndex((p) => p.c === estado.peca?.c && p.i === estado.peca.i);
    return n < 0 ? htmlArranjos(m, pecas) : htmlPeca(m, pecas, n);
  }

  function contador({ rotulo, valor, acao, min, max, k, nome }) {
    const bt = (d, sinal, nomeAcao, parado) => `<button type="button" class="mt-passo" data-acao="${acao}" data-delta="${d}" data-k="${k}${d}" aria-label="${nomeAcao} ${nome}"${parado ? ' disabled' : ''}>${sinal}</button>`;
    return `<div class="mt-contador" data-k="${k}"><span>${rotulo}</span>${bt(-1, '−', 'Menos', valor <= min)}<output data-k="${k}n">${valor}</output>${bt(1, '+', 'Mais', valor >= max)}</div>`;
  }

  function htmlArranjos(m, pecas) {
    const cartoes = modelosDeFrente(m, catalogo).map((mod) => `<button type="button" class="mt-arranjo" data-acao="arranjo" data-arranjo="${mod.id}" data-k="arranjo-${mod.id}" aria-pressed="${mesmoArranjo(m.colunas, mod.colunas)}">${miniatura({ ...m, colunas: mod.colunas }, catalogo)}<span>${mod.nome}</span></button>`).join('');
    const cols = m.colunas.length;
    return `<div data-k="arranjos">
      <button type="button" class="mt-convite" data-acao="peca" data-c="${pecas[0].c}" data-i="${pecas[0].i}" data-k="primeira-peca">Toque numa porta ou gaveta do desenho para mudar só ela</button>
      <h3 class="mt-sub">Modelos prontos</h3>
      <div class="mt-arranjos">${cartoes}</div>
      ${contador({ rotulo: 'Colunas lado a lado', valor: cols, acao: 'colunas', min: definirColunas(m, cols - 1, catalogo).colunas.length === cols ? cols : 1, max: definirColunas(m, cols + 1, catalogo).colunas.length === cols || m.largura / (cols + 1) < 0.15 ? cols : 30, k: 'cols', nome: 'uma coluna' })}</div>`;
  }

  function htmlPeca(m, pecas, n) {
    const p = pecas[n];
    const a = `data-alvo="movel" data-c="${p.c}" data-i="${p.i}"`;
    const ix = `data-c="${p.c}" data-i="${p.i}"`;
    const col = m.colunas[p.c];
    const ir = (d, nome, ponta) => {
      const q = pecas[(n + d + pecas.length) % pecas.length];
      return `<button type="button" class="mt-topo-bt" data-acao="peca" data-c="${q.c}" data-i="${q.i}" data-k="peca-ir${d}" aria-label="${nome}"${pecas.length < 2 ? ' disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${ponta}"/></svg></button>`;
    };
    const tipos = Object.entries(NOMES_FRENTE).map(([t, nome]) => `<button type="button" class="mt-tipo" data-acao="peca-tipo" data-tipo="${t}" ${ix} data-k="tipo-${t}" aria-pressed="${t === p.tipo}">${desenhoPeca(t, 'esquerda')}<span>${nome}</span></button>`).join('');
    const medidas = [
      { campo: 'peca-altura', rotulo: 'Altura', valor: p.altura, ...faixaDaAltura(m, p.c, p.i, catalogo) },
      { campo: 'peca-largura', rotulo: 'Largura', valor: p.largura, ...faixaDaLargura(m, p.c, catalogo) },
    ].filter((x) => x.max - x.min > 0.004);
    const fixas = medidas.length ? '' : '<p class="mt-dica" data-k="peca-inteira">Esta parte ocupa o móvel inteiro. O tamanho dela muda junto com o do móvel, em Tamanho.</p>';
    const aberturas = ABERTURAS[p.tipo]
      ? `<div class="mt-aberturas" role="group" aria-label="Como abre" data-k="aberturas">${ABERTURAS[p.tipo].map(([v, t]) => `<button type="button" class="mt-tipo mt-tipo-largo" data-acao="peca-abre" data-abre="${v}" ${ix} data-k="abre-${v}" aria-pressed="${v === p.abre}">${desenhoPeca(p.tipo, v)}<span>${t}</span></button>`).join('')}</div>` : '';
    const pilha = p.tipo === 'gaveta' || p.tipo === 'nicho' ? pilhaDe(m, p.c, p.i, catalogo) : null;
    const quantas = pilha && pilha.max > pilha.min
      ? contador({ rotulo: p.tipo === 'gaveta' ? 'Gavetas empilhadas' : 'Vãos empilhados', valor: pilha.n, acao: 'peca-pilha', min: pilha.min, max: pilha.max, k: 'pilha', nome: p.tipo === 'gaveta' ? 'uma gaveta' : 'um vão' }) : '';
    const mais = [
      podeGavetaEmCima(m, p.c, p.i, catalogo) && ['gaveta', 'Pôr gaveta em cima'],
      !pilha && podeDividir(m, p.c, p.i, catalogo) && ['dividir', 'Dividir em duas'],
      p.i < col.frentes.length - 1 && ['subir', 'Mover para cima'],
      p.i > 0 && ['descer', 'Mover para baixo'],
      col.frentes.length > 1 && ['tirar', `Tirar ${p.tipo === 'nicho' ? 'este vão' : `est${p.tipo === 'basculante' ? 'e basculante' : `a ${NOMES_FRENTE[p.tipo].toLowerCase()}`}`}`],
    ].filter(Boolean).map(([op, t]) => `<button type="button" class="mt-bt-texto${op === 'tirar' ? ' mt-perigo' : ''}" data-acao="peca-op" data-op="${op}" ${ix} data-k="op-${op}">${t}</button>`).join('');
    return `<div class="mt-editar-peca" data-k="editar-peca">
      <div class="mt-peca-nav">${ir(-1, 'Parte anterior', 'M15 5l-7 7 7 7')}<p aria-live="polite"><strong>${NOMES_FRENTE[p.tipo]}</strong> <span>${n + 1} de ${pecas.length}</span></p>${ir(1, 'Próxima parte', 'M9 5l7 7-7 7')}
        <button type="button" class="mt-bt-texto" data-acao="peca-fechar" data-k="peca-fechar">Modelos</button></div>
      <div class="mt-tipos" role="group" aria-label="O que vai aqui">${tipos}</div>
      <div data-k="peca-juntar">${podeJuntar(m, p.c, p.i, catalogo) ? `<button type="button" class="mt-convite" data-acao="peca-op" data-op="juntar" ${ix} data-k="op-juntar">Juntar ${p.tipo === 'porta' ? 'numa porta só' : 'num basculante só'}</button>` : ''}</div>
      <div data-k="peca-medidas">${medidas.length ? medidor('peca', a, medidas) : fixas}</div>
      <div data-k="peca-quantas">${quantas}</div>
      ${aberturas}
      ${mais ? `<div class="mt-chips" data-k="peca-mais">${mais}</div>` : ''}</div>`;
  }

  // Grupo de cores próprio do item (aparelho, tecido ou metal); só madeira usa as cores do MDF.
  const grupoDeCor = (m) => (defDe(m).cor ?? []).find((g) => g !== 'madeira') ?? null;
  const mesmaCor = (m, x) => (ehPlanejado(m) ? ehPlanejado(x) : grupoDeCor(m) !== null && grupoDeCor(m) === grupoDeCor(x));

  function abaEditar(c) {
    const m = movelAtual();
    const d = catalogo.modulos[m.tipo];
    const a = 'data-alvo="movel"';
    const livre = m.parede === null;
    const base = ehEncaixado(m, catalogo) ? suporteDe(m, c, catalogo) : null;
    const medidas = [['largura', 'Largura'], ['altura', 'Altura'], ['profundidade', 'Profundidade'], ['elevacao', 'Do chão']]
      // quem fica em cima ou dentro de outro móvel tem a altura do chão definida por ele
      .filter(([campo]) => d[campo][1] !== d[campo][2] && !(campo === 'elevacao' && base))
      .map(([campo, rotulo]) => ({ campo, rotulo, valor: m[campo], min: d[campo][1], max: d[campo][2] }));
    const girado = m.rotacao === 90 || m.rotacao === 270;
    const ladoX = girado ? m.profundidade : m.largura;
    const ladoZ = girado ? m.largura : m.profundidade;
    const parede = m.parede % 2 === 0 ? c.largura : c.profundidade;
    const folga = Math.max(0, parede - m.largura);
    const lados = CANTO[m.parede] === 'esquerdo' ? [['Canto esquerdo', 0], ['No meio', folga / 2], ['Canto direito', folga]] : [['Canto esquerdo', folga], ['No meio', folga / 2], ['Canto direito', 0]];
    const posicao = livre
      ? medidor('livre', a, [
        { campo: 'x', rotulo: 'Da esquerda', valor: m.x, min: 0, max: Math.max(0, c.largura - ladoX) },
        { campo: 'z', rotulo: 'Do fundo', valor: m.z, min: 0, max: Math.max(0, c.profundidade - ladoZ) },
      ])
      : `<div class="mt-aberturas mt-lados" role="group" aria-label="Lugar na parede">${lados.map(([t, v]) => `<button type="button" class="mt-tipo" data-acao="encostar" data-pos="${arred(v)}" data-k="lado-${t.slice(-4)}" aria-pressed="${Math.abs(m.posicao - v) < 0.002}">${t}</button>`).join('')}</div>
        <p class="mt-rotulo">Distância do canto ${CANTO[m.parede]}</p>${medidor('canto', a, [{ campo: 'posicao', rotulo: 'Distância do canto', valor: m.posicao, min: 0, max: folga }])}`;
    // Em cima do balcão ou dentro da torre: desliza só no espaço do móvel que o segura
    const noApoio = () => {
      const nome = nomeMovel(base).toLowerCase();
      const abrir = `<button type="button" class="mt-bt-texto mt-largo" data-acao="selecionar" data-id="${esc(base.id)}" data-k="abrir-base">Mudar ${esc(nome)}</button>`;
      if (d.embute) return `<p class="mt-dica">Fica dentro da ${esc(nome)} e anda junto com ela. Para mudar a altura dele, mova o vão aberto da ${esc(nome)}.</p>${abrir}`;
      const f = faixaNoApoio(m, c, catalogo);
      if (!f) return `<p class="mt-dica">Fica em cima do móvel (${esc(nome)}) e anda junto com ele. Arraste no 3D para mudar de lugar.</p>${posicao}${abrir}`;
      const espelhado = CANTO[m.parede] === 'direito';
      const pontos = [['À esquerda', espelhado ? f.max : f.min], ['No meio', (f.min + f.max) / 2], ['À direita', espelhado ? f.min : f.max]];
      return `<p class="mt-dica">Fica em cima do móvel (${esc(nome)}) e anda junto com ele.</p>
        <div class="mt-aberturas mt-lados" role="group" aria-label="Lugar em cima do móvel">${pontos.map(([t, v]) => `<button type="button" class="mt-tipo" data-acao="encostar" data-pos="${arred(v)}" data-k="apoio-${t.slice(-4)}" aria-pressed="${Math.abs(m.posicao - v) < 0.002}">${t}</button>`).join('')}</div>
        ${f.max - f.min > 0.004 ? `<p class="mt-rotulo">Distância do canto ${CANTO[m.parede]} da parede</p>${medidor('apoio', a, [{ campo: 'posicao', rotulo: 'Distância do canto', valor: m.posicao, min: f.min, max: f.max }])}` : ''}${abrir}`;
    };
    const amostras = mdfs.map((x) => {
      const fundo = x.tipo === 'madeirado' && x.veio
        ? `repeating-linear-gradient(90deg,${x.base} 0 5px,${x.veio} 5px 6px,${x.base} 6px 11px)` : x.base;
      return `<label class="x3d-amostra" title="${esc(x.nome)}"><input type="radio" name="mt-mdf" value="${esc(x.id)}" data-campo="mdf" ${a} data-k="mdf-${esc(x.id)}"${x.id === m.mdf ? ' checked' : ''} aria-label="${esc(x.nome)}${x.marca ? `, ${esc(x.marca)}` : ''}"><span class="x3d-amostra-cor" style="background:${esc(fundo)}"></span></label>`;
    }).join('');
    const mdfAtual = mdfs.find((x) => x.id === m.mdf);
    const corDoItem = () => {
      const g = grupoDeCor(m);
      if (!g) return '';
      const cores = catalogo.cores[g];
      return `<fieldset class="x3d-grupo"><legend>${{ aparelho: 'Cor do aparelho', tecido: 'Cor do tecido', metal: 'Cor do metal' }[g]}</legend><div class="x3d-mdf">${cores.map((x) => `<label class="x3d-amostra" title="${esc(x.nome)}"><input type="radio" name="mt-cor" value="${esc(x.id)}" data-campo="cor" ${a} data-k="cor-${esc(x.id)}"${x.id === m.cor ? ' checked' : ''} aria-label="${esc(x.nome)}"><span class="x3d-amostra-cor" style="background:${esc(x.cor)}"></span></label>`).join('')}</div>
        <p class="x3d-mdf-nome">${esc(cores.find((x) => x.id === m.cor)?.nome ?? '')}</p></fieldset>`;
    };
    const chips = puxadores.map((p) => `<label class="x3d-chip"><input type="radio" name="mt-pux" value="${esc(p.id)}" data-campo="puxador" ${a} data-k="pux-${esc(p.id)}"${p.id === m.puxador ? ' checked' : ''}><span>${esc(p.nome)}</span></label>`).join('');
    const secao = secaoDe(m);
    const corpo = {
      medidas: () => `${medidor('movel', a, medidas)}
        ${m.colunas.length ? `<label class="x3d-tg"><input type="checkbox" data-campo="tampo" ${a} data-k="tampo"${m.tampo ? ' checked' : ''}> Tampo de bancada por cima</label>` : ''}`,
      posicao: () => (base ? noApoio() : `${mapaDeParedes('mt-parede', livre ? 'livre' : String(m.parede), a, { solto: true })}
        ${livre ? '' : tiraDaParede(m, c)}${posicao}
        ${livre ? `<button type="button" class="mt-bt-texto" data-acao="girar" data-k="girar">Girar 90° (${m.rotacao}°)</button>` : ''}
        <p class="mt-dica">Ou arraste o móvel no 3D para deslizar ${livre ? 'pelo chão' : 'ao longo da parede'}.</p>`),
      frentes: () => htmlFrentes(m),
      cores: () => `${corDoItem()}${ehPlanejado(m) || d.cor?.includes('madeira') ? `<fieldset class="x3d-grupo"><legend>${ehPlanejado(m) ? 'Cor do MDF' : 'Cor da madeira'}</legend><div class="x3d-mdf">${amostras}</div>
        <p class="x3d-mdf-nome">${mdfAtual ? esc(mdfAtual.nome + (mdfAtual.marca ? ` · ${mdfAtual.marca}` : '')) : ''}</p></fieldset>` : ''}
        ${m.colunas.length ? `<fieldset class="x3d-grupo"><legend>Puxador</legend><div class="x3d-chips">${chips}</div></fieldset>` : ''}
        ${c.moveis.some((x) => x !== m && mesmaCor(m, x)) ? `<button type="button" class="mt-bt-texto mt-largo" data-acao="cor-em-todos" data-k="cor-em-todos">${ehPlanejado(m) ? 'Usar em todos os móveis do cômodo' : 'Usar em todos os itens parecidos'}</button>` : ''}`,
    }[secao]();
    return `<div class="mt-secao" data-k="corpo-${secao}">${corpo}</div>`;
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
      ${htmlConferir(p)}
      ${htmlFotos()}
      <h3 class="mt-sub">Seus dados <span class="mt-opcional">(opcional)</span></h3>
      <div class="mt-dupla"><div class="mt-campo"><label for="mt-p-nome">Seu nome</label><input id="mt-p-nome" type="text" maxlength="60" autocomplete="name" value="${esc(p.nome)}" data-campo="nome" ${a} data-k="p-nome"></div>
      <div class="mt-campo"><label for="mt-p-cidade">Cidade</label><input id="mt-p-cidade" type="text" maxlength="60" autocomplete="address-level2" value="${esc(p.cidade)}" data-campo="cidade" ${a} data-k="p-cidade"></div></div>
      <div class="mt-campo"><label for="mt-p-obs">Observações</label><textarea id="mt-p-obs" rows="2" maxlength="2000" data-campo="observacoes" ${a} data-k="p-obs">${esc(p.observacoes)}</textarea></div>
      <div class="mt-isca" aria-hidden="true"><label for="mt-p-site">Deixe em branco</label><input id="mt-p-site" name="site" type="text" tabindex="-1" autocomplete="off" data-isca></div>
      <div class="mt-envio" data-envio>${htmlEnvio()}</div>
      ${htmlLevar()}`;
  }

  // Conferência: imagem e itens de cada cômodo e o que pode ter sido esquecido.
  function htmlConferir(p) {
    const faltas = pendencias(p, catalogo);
    const comodos = p.comodos.map((c, i) => {
      const nomes = new Map();
      c.moveis.forEach((m) => nomes.set(nomeMovel(m), (nomes.get(nomeMovel(m)) ?? 0) + 1));
      const itens = [...nomes].map(([n, q]) => (q > 1 ? `${q} × ${n}` : n)).join(', ');
      return `<li class="mt-conf-comodo" data-k="conf-${esc(c.id)}">${previa.urls[i] ? `<img src="${previa.urls[i]}" alt="${esc(c.nome)} em 3D" width="640" height="400">` : '<span class="mt-conf-espera" aria-hidden="true"></span>'}
        <div><strong>${esc(c.nome)}</strong><span>${paraCm(c.largura)} × ${paraCm(c.profundidade)} cm, pé-direito ${paraCm(c.altura)} cm</span>
        <span>${c.moveis.length ? esc(itens) : 'Sem móveis'}</span></div></li>`;
    }).join('');
    const lista = faltas.map((f, i) => `<li data-k="falta-${i}"><span>${esc(f.texto)}</span><button type="button" class="mt-bt-texto" data-acao="resolver" data-i="${i}" data-k="resolver-${i}">${f.acao}</button></li>`).join('');
    return `<div data-k="conferir"><h3 class="mt-sub">Confira o projeto</h3><ul class="mt-conf">${comodos}</ul>
      ${lista ? `<div class="mt-faltas"><p>Antes de enviar, veja se é isso mesmo:</p><ul>${lista}</ul></div>` : '<p class="mt-tudo-certo">Tudo certo para enviar.</p>'}</div>`;
  }
  // Fotografa os cômodos para a conferência, só quando o projeto mudou desde a última vez.
  let previaPronta = Promise.resolve(); // o envio espera a conferência soltar a cena
  function fazerPrevia() {
    previaPronta = previaPronta.then(fotografarComodos);
    agendarPacote();
  }
  // Adianta as imagens e o PDF enquanto a pessoa confere o projeto: ao tocar em enviar, só falta mandar.
  // Nada sai do aparelho antes do toque.
  let pacotePronto = { chave: null, pacote: null };
  const imagensProntas = {};
  let timerPacote = 0;
  let servidorAvisado = 0;
  const chavePacote = () => JSON.stringify(estado.projeto);
  function agendarPacote() {
    if (Date.now() - servidorAvisado > 4 * 60000) {
      servidorAvisado = Date.now();
      fetch('/api/projetos').catch(() => {}); // só acorda o servidor
    }
    clearTimeout(timerPacote);
    timerPacote = setTimeout(() => { previaPronta = previaPronta.then(adiantarPacote); }, 400);
  }
  async function adiantarPacote() {
    const chave = chavePacote();
    const pode = () => estado.aba === 'enviar' && !editor.hidden;
    if (envio.fase === 'trabalhando' || exportando || pacotePronto.chave === chave || !pode() || !validarProjeto(estado.projeto, catalogo).ok) return;
    const c = await garantirCena();
    if (exportando || !pode()) return;
    exportando = true;
    try {
      pacotePronto = { chave, pacote: await gerarPacote(estado.projeto, c ?? null, catalogo, { imagens: imagensProntas, continuar: pode }) };
    } catch { /* interrompido ou sem espaço: o envio gera de novo e mostra o erro, se houver */ } finally {
      exportando = false;
      sincronizarCena();
    }
  }
  async function fotografarComodos() {
    const chave = JSON.stringify(estado.projeto.comodos);
    if (previa.chave === chave || exportando) return;
    const c = await garantirCena();
    if (!c || exportando || estado.aba !== 'enviar') return;
    exportando = true;
    const urls = [];
    try {
      for (const comodo of estado.projeto.comodos) {
        c.desenhar(estado.projeto, comodo.id);
        urls.push(URL.createObjectURL(await c.renderizarPara(640, 400, 'perspectiva', { qualidade: 0.75 })));
      }
    } catch (e) {
      console.warn('[monte]', e);
    }
    previa.urls.forEach((u) => URL.revokeObjectURL(u));
    previa = { chave, urls };
    exportando = false;
    renderizar();
  }

  function htmlFotos() {
    const lista = fotos.map((f, i) => `<li data-k="foto-${f.url}"><img src="${f.url}" alt="Foto ${i + 1} do lugar"><button type="button" class="mt-foto-x" data-acao="tirar-anexo" data-i="${i}" data-k="foto-x-${i}" aria-label="Remover foto ${i + 1}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`).join('');
    return `<div data-k="fotos"><h3 class="mt-sub">Fotos do lugar <span class="mt-opcional">(opcional)</span></h3>
      <p class="mt-dica" id="mt-fotos-dica">Ajudam no orçamento. Até ${MAX_FOTOS}. Só vê quem tem o link do projeto, que vai para a marcenaria. Evite mostrar pessoas e documentos.</p>
      ${lista ? `<ul class="mt-fotos">${lista}</ul>` : ''}
      ${fotos.length < MAX_FOTOS ? `<label class="btn btn-outline mt-anexar"><input type="file" accept="image/*" multiple data-fotos data-k="fotos-campo" aria-describedby="mt-fotos-dica">${fotos.length ? 'Adicionar mais fotos' : 'Adicionar fotos'}</label>` : ''}
      <p class="mt-dica" role="status">${esc(recadoFotos)}</p></div>`;
  }
  async function anexarFotos(arquivos) {
    const cabem = [...arquivos].slice(0, MAX_FOTOS - fotos.length);
    recadoFotos = 'Preparando as fotos…';
    renderizar();
    let falhou = '';
    for (const a of cabem) {
      try {
        const blob = await prepararFoto(a);
        if (fotos.length < MAX_FOTOS) fotos = [...fotos, { blob, url: URL.createObjectURL(blob) }];
      } catch (e) { falhou = e.message; }
    }
    recadoFotos = falhou || (arquivos.length > cabem.length ? `Ficaram as primeiras ${MAX_FOTOS} fotos.` : '');
    renderizar();
  }

  // Link para abrir uma cópia do projeto em outro aparelho. Só é criado quando a pessoa pede.
  let copia = { chave: null, url: '', msg: '', criando: false };
  function htmlLevar() {
    const valido = copia.url && copia.chave === serializar(estado.projeto);
    const link = valido ? `<div class="mt-link"><input type="text" readonly value="${esc(copia.url)}" aria-label="Link do projeto" data-link data-k="link">
        <button type="button" class="mt-bt-texto" data-acao="copiar-link" data-k="copiar-link">Copiar</button></div>` : '';
    const bt = copia.criando ? 'Criando o link…' : navigator.share && dedo.matches ? 'Compartilhar o link' : 'Copiar o link';
    return `<div class="mt-levar" data-k="levar"><h3 class="mt-sub">Continuar em outro aparelho</h3>
      <p class="mt-dica">Crie um link para abrir este projeto no computador ou mostrar para a família. Quem abre recebe uma cópia: as mudanças de um não aparecem para o outro. As fotos do lugar não vão junto.</p>
      <button type="button" class="btn btn-outline" data-acao="levar" data-k="bt-levar"${copia.criando ? ' disabled' : ''}>${bt}</button>${link}
      <p class="mt-dica" role="status">${esc(copia.msg)}</p></div>`;
  }
  async function copiarLink() {
    try {
      await navigator.clipboard.writeText(copia.url);
      copia.msg = 'Link copiado. Agora é só colar onde quiser.';
    } catch {
      copia.msg = 'Toque no link acima e escolha copiar.';
    }
    renderizar();
    if (!copia.msg.startsWith('Link')) conteudo.querySelector('[data-link]')?.select();
  }
  async function levar() {
    if (copia.criando) return;
    const chave = serializar(estado.projeto);
    if (copia.chave !== chave || !copia.url) {
      copia = { chave, url: '', msg: '', criando: true };
      renderizar();
      try {
        copia.url = await criarLink(estado.projeto, conteudo.querySelector('[data-isca]')?.value ?? '');
      } catch (e) { copia.msg = e.message; }
      copia.criando = false;
      renderizar();
      if (!copia.url) return;
    }
    if (navigator.share && dedo.matches) {
      try { await navigator.share({ title: 'Meu projeto de móveis', url: copia.url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    await copiarLink();
  }

  function htmlEnvio() {
    const ocupado = envio.fase === 'trabalhando' ? ' disabled' : '';
    const status = envio.msg ? `<p class="mt-envio-status${envio.fase === 'erro' ? ' mt-envio-erro' : ''}" data-envio-status>${esc(envio.msg)}</p>`
      : '<p class="mt-envio-status" data-envio-status></p>';
    const reserva = envio.fase !== 'erro' ? '' : `<div class="mt-envio-reserva">
        <a class="btn btn-outline" href="${esc(linkWhatsApp(raiz.dataset.whatsapp, mensagemWhatsApp(estado.projeto, catalogo)))}" rel="noopener">Enviar só o texto pelo WhatsApp</a>
        <button type="button" class="btn btn-outline" data-acao="baixar-pdf"${ocupado}>Baixar meu projeto (PDF)</button>
      </div>`;
    const enviando = ocupado && envio.acao === 'enviar';
    return `<button type="button" class="btn btn-primary mt-enviar${enviando ? ' mt-enviando' : ''}" data-acao="enviar"${ocupado}>${enviando ? '<span class="mt-giro" aria-hidden="true"></span>Enviando…' : 'Enviar para a marcenaria'}</button>
      <p class="mt-dica">Salvamos o projeto com as imagens e o PDF e abrimos o WhatsApp com o link para a marcenaria.</p>
      <div role="status" aria-live="polite">${status}</div>${reserva}
      <div class="mt-acoes">
        ${reserva ? '' : `<button type="button" class="btn btn-outline" data-acao="baixar-pdf"${ocupado}>Baixar meu projeto (PDF)</button>`}
        <button type="button" class="btn btn-outline" data-acao="tirar-foto"${ocupado}>Tirar foto</button>
      </div>`;
  }

  function mostrarEnvio(fase, msg, acao = envio.acao) {
    envio = { fase, msg, acao };
    const alvo = conteudo.querySelector('[data-envio]');
    if (alvo) alvo.innerHTML = htmlEnvio();
  }
  function mostrarProgresso(msg) {
    envio.msg = msg;
    const alvo = conteudo.querySelector('[data-envio-status]');
    if (alvo) alvo.textContent = msg;
  }

  // Gera imagens/PDF trocando o cômodo da cena; no fim devolve a cena ao cômodo da tela.
  async function exportar(tarefa, acao) {
    if (envio.fase === 'trabalhando') return;
    mostrarEnvio('trabalhando', acao === 'enviar' ? 'Salvando o projeto. O WhatsApp já vai abrir.' : 'Preparando…', acao);
    const c = await garantirCena();
    await previaPronta;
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
        const reservado = fotos.reduce((s, f) => s + f.blob.size, 0);
        const adiantado = pacotePronto.chave === chavePacote() && pacotePronto.pacote.total + reservado <= LIMITE_ENVIO;
        const pacote = adiantado ? pacotePronto.pacote : await gerarPacote(estado.projeto, c, catalogo, {
          reservado,
          imagens: imagensProntas,
          aoProgresso: (f) => mostrarProgresso(`Montando as imagens e o PDF… ${Math.round(f * 100)}%`),
        });
        const tempo = () => tempoDeMontagem(Date.now(), inicioSalvo(), inicioPagina);
        if (tempo() < TEMPO_MINIMO) {
          mostrarProgresso('Aguarde alguns segundos…');
          await new Promise((ok) => { setTimeout(ok, (TEMPO_MINIMO - tempo()) * 1000 + 300); });
        }
        mostrarProgresso('Salvando o projeto. O WhatsApp já vai abrir.');
        await enviar(estado.projeto, pacote, {
          fotos: fotos.map((f) => f.blob),
          tempoMontagem: tempo(),
          numeroWhatsApp: raiz.dataset.whatsapp,
          catalogo,
          site: isca,
        });
      }, 'enviar');
      mostrarEnvio('enviado', 'Projeto salvo. Abrindo o WhatsApp…');
    } catch (e) {
      console.warn('[monte]', e);
      mostrarEnvio('erro', `${e.message} Você ainda pode mandar o resumo pelo WhatsApp e anexar o PDF${fotos.length ? ' e as fotos' : ''}.`);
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
    if (estado.aba === 'editar' && !movelAtual()) estado = { ...estado, aba: 'moveis', sel: null };
    const m = estado.aba === 'editar' ? movelAtual() : null;
    if (!m?.colunas[estado.peca?.c]?.frentes[estado.peca?.i]) estado = { ...estado, peca: null };
    const foco = document.activeElement && raiz.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    const rolagem = conteudo.scrollTop;
    trocarHtml(listaComodos, htmlTopo(comodo, m));
    editor.classList.toggle('mt-editando', Boolean(m));
    btSair.setAttribute('aria-label', m ? 'Voltar ao cômodo' : 'Sair do editor');
    abasEl.hidden = Boolean(m);
    secoesEl.hidden = !m;
    btDesfazer.disabled = !historico.length;
    btRefazer.disabled = !futuro.length;
    const marcar = (lista, attr, atual) => lista.querySelectorAll('[role="tab"]').forEach((b) => {
      const ativo = b.dataset[attr] === atual;
      b.setAttribute('aria-selected', String(ativo));
      b.tabIndex = ativo ? 0 : -1;
    });
    marcar(abasEl, 'aba', estado.aba);
    if (m) {
      marcar(secoesEl, 'secao', secaoDe(m));
      secoesEl.querySelector('[data-secao="frentes"]').hidden = !m.colunas.length;
      secoesEl.querySelector('[data-secao="cores"]').hidden = !temCores(m);
    }
    const corpo = { comodo: abaComodo, moveis: abaMoveis, editar: abaEditar, planta: abaPlanta, enviar: abaEnviar }[estado.aba](comodo);
    conteudo.setAttribute('aria-labelledby', m ? `mt-secao-${secaoDe(m)}` : `mt-aba-${estado.aba}`);
    trocarHtml(conteudo, `<div data-k="aba-${estado.aba}">${corpo}</div>`);
    // sobre o 3D, para o painel não pular (e o toque não errar o botão) quando um aviso aparece
    trocarHtml(avisosEl, htmlAvisos(comodo));
    conteudo.scrollTop = rolagem;
    mostrarSeTemMais();
    desenharPecas();
    if (foco) conteudo.querySelector(`[data-k="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true })
      ?? listaComodos.querySelector(`[data-k="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
    raiz.dispatchEvent(new CustomEvent('monte:render', { detail: { aba: estado.aba } }));
    sincronizarCena();
    if (estado.aba === 'enviar') fazerPrevia();
  }

  // Seta no pé do painel enquanto houver opções escondidas mais abaixo
  const temMais = el('[data-tem-mais]');
  function mostrarSeTemMais() {
    temMais.hidden = conteudo.scrollHeight - conteudo.scrollTop - conteudo.clientHeight < 28;
  }
  conteudo.addEventListener('scroll', mostrarSeTemMais, { passive: true });
  new ResizeObserver(mostrarSeTemMais).observe(conteudo);

  // ---------- ações ----------
  function irAba(aba) {
    atualizar((s) => ({ ...s, aba, sel: null, peca: null, avisos: [] }));
    conteudo.scrollTop = 0;
    abrirFolha();
  }
  abasEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-aba]');
    if (b) irAba(b.dataset.aba);
  });
  function irSecao(secao) {
    verFrente = true;
    atualizar((s) => ({ ...s, secao, peca: null, avisos: [] }));
    conteudo.scrollTop = 0;
    abrirFolha();
  }
  secoesEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-secao]');
    if (b) irSecao(b.dataset.secao);
  });
  // setas do teclado passam de uma aba para a outra
  [abasEl, secoesEl].forEach((lista) => lista.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const abas = [...lista.querySelectorAll('[role="tab"]:not([hidden])')];
    const i = abas.findIndex((b) => b.getAttribute('aria-selected') === 'true');
    const b = abas[(i + (e.key === 'ArrowRight' ? 1 : -1) + abas.length) % abas.length];
    if (lista === abasEl) irAba(b.dataset.aba); else irSecao(b.dataset.secao);
    b.focus();
  }));

  function adicionarMovel(tipo, modelo = null) {
    const comodo = comodoDe(estado);
    if (comodo.moveis.length >= MAX_MOVEIS) return;
    const r = acrescentar(copiar(comodo), tipo, catalogo, modelo);
    if (r.moveis.length > MAX_MOVEIS) { avisar(`Cada cômodo aceita até ${MAX_MOVEIS} itens.`); return; }
    const secao = estado.secao === 'frentes' || !modelo ? 'medidas' : estado.secao;
    verFrente = true;
    atualizar((s) => ({ ...comComodo(s, (c) => { c.moveis = r.moveis; return c; }), sel: r.movel.id, aba: 'editar', secao, peca: null, ajustadas: {}, origem: null, avisos: r.avisos, nota: null, busca: '', lista: 'novo' }));
    conteudo.scrollTop = 0;
    if (r.recado) avisarComDesfazer(r.recado);
  }

  // Mudança na divisão do móvel: as medidas já acertadas deixam de valer e a escolha acompanha a peça.
  function mudarFrentes(fn, pecaNova = () => null, origem = null) {
    editarMovel(estado.sel, fn);
    atualizar((s) => ({ ...s, peca: pecaNova(movelAtual()), ajustadas: {}, origem }));
  }
  function escolherPeca(peca) {
    verFrente = true;
    const abriu = Boolean(peca) !== Boolean(estado.peca);
    atualizar((s) => ({ ...s, peca, avisos: [] }));
    if (abriu) conteudo.scrollTop = 0;
    if (peca) abrirFolha();
  }
  // Peças (da coluna) ou colunas (do móvel) que a pessoa já acertou, para as outras cederem primeiro.
  function lembrarAjuste(grupo, i) {
    const antes = estado.ajustadas[grupo] ?? [];
    if (!antes.includes(i)) estado = { ...estado, ajustadas: { ...estado.ajustadas, [grupo]: [...antes, i] } };
    return antes;
  }

  function acao(bt) {
    const d = bt.dataset;
    const ci = Number(d.c);
    const fi = Number(d.i);
    switch (d.acao) {
      case 'aba': irAba(d.aba); break;
      case 'ampliar-planta': ampliarPlanta(); break;
      case 'ir-comodo': atualizar((s) => ({ ...s, comodoId: d.id, sel: null, peca: null, avisos: [], busca: '', lista: 'novo' })); break;
      case 'sair': if (estado.aba === 'editar') sairDaEdicao(); else sairDoEditor(); break;
      case 'novo-comodo': sairDoEditor(); break;
      case 'enviar': acaoEnviar(); break;
      case 'levar': levar(); break;
      case 'copiar-link': copiarLink(); break;
      case 'baixar-pdf': acaoBaixar('pdf'); break;
      case 'tirar-foto': acaoBaixar('foto'); break;
      case 'add-movel': adicionarMovel(d.tipo); break;
      case 'selecionar': editar(d.id); break;
      case 'passo': darPasso(bt); break;
      case 'grupo': atualizar((s) => ({ ...s, grupo: d.grupo || null })); break;
      case 'lista':
        atualizar((s) => ({ ...s, lista: d.lista }));
        conteudo.scrollTop = 0;
        break;
      case 'resolver': {
        const f = pendencias(estado.projeto, catalogo)[fi];
        if (!f) break;
        atualizar((s) => ({ ...s, comodoId: f.comodo, sel: null, peca: null, aba: f.aba === 'editar' ? 'moveis' : f.aba, avisos: [] }));
        conteudo.scrollTop = 0;
        abrirFolha();
        if (f.movel) { editar(f.movel); irSecao('posicao'); }
        if (f.aba === 'comodo') conteudo.querySelector('[data-k="add-obst-porta"]')?.scrollIntoView({ block: 'center' });
        break;
      }
      case 'tirar-anexo':
        URL.revokeObjectURL(fotos[fi]?.url);
        fotos = fotos.filter((_, i) => i !== fi);
        recadoFotos = '';
        renderizar();
        conteudo.querySelector('[data-fotos]')?.focus();
        break;
      case 'limpar-busca':
        atualizar((s) => ({ ...s, busca: '' }));
        conteudo.querySelector('[data-busca]').focus();
        break;
      case 'ver-tudo':
        atualizar((s) => ({ ...s, verTudo: !s.verTudo, grupo: null }));
        conteudo.querySelector('.mt-filtro')?.scrollIntoView({ block: 'nearest' });
        break;
      case 'tipo-comodo':
        atualizar((s) => ({ ...comComodo(s, (c) => {
          // nome ainda genérico acompanha a escolha; um nome dado pela pessoa fica
          if (/^cômodo( \d+)?$/i.test(c.nome) || Object.values(catalogo.ambientes).includes(c.nome)) c.nome = catalogo.ambientes[d.tipoComodo];
          c.tipo = d.tipoComodo;
          return c;
        }), grupo: null, verTudo: false }));
        break;
      case 'medida': atualizar((s) => ({ ...s, medida: { ...s.medida, [d.grupo]: d.qual } })); break;
      case 'abrir-obst': atualizar((s) => ({ ...s, obst: s.obst === fi ? -1 : fi })); break;
      case 'desfazer': desfazer(); break;
      case 'refazer': refazer(); break;
      case 'colunas': mudarFrentes((m) => definirColunas(m, m.colunas.length + Number(d.delta), catalogo)); break;
      case 'arranjo': mudarFrentes((m) => ({ ...m, colunas: modelosDeFrente(m, catalogo).find((x) => x.id === d.arranjo)?.colunas ?? m.colunas })); break;
      case 'peca': escolherPeca({ c: ci, i: fi }); break;
      case 'peca-fechar': escolherPeca(null); break;
      case 'peca-tipo': {
        const r = trocarTipo(movelAtual(), { c: ci, i: fi }, d.tipo, catalogo, estado.origem);
        mudarFrentes((m) => ({ ...m, colunas: r.movel.colunas }), () => r.peca, r.origem);
        break;
      }
      case 'peca-abre': editarMovel(estado.sel, (m) => definirAbertura(m, ci, fi, d.abre)); break;
      case 'peca-pilha': {
        const { c, i } = estado.peca;
        const p = pilhaDe(movelAtual(), c, i, catalogo);
        const n = p.n + Number(d.delta);
        const o = estado.origem;
        const mesma = o && !o.colunas && o.c === c && o.i === p.inicio && o.n === p.n;
        mudarFrentes((m) => mudarPilha(m, c, i, n, catalogo), () => ({ c, i: p.inicio + n - 1 }), mesma ? { ...o, n } : null);
        break;
      }
      case 'peca-op': {
        if (d.op === 'gaveta') mudarFrentes((m) => gavetaEmCima(m, ci, fi, catalogo), () => ({ c: ci, i: fi + 1 }));
        if (d.op === 'juntar') {
          const r = juntar(movelAtual(), ci, fi, catalogo);
          mudarFrentes((m) => ({ ...m, colunas: r.movel.colunas }), () => r.peca);
        }
        if (d.op === 'dividir') mudarFrentes((m) => dividir(m, ci, fi, catalogo), () => ({ c: ci, i: fi + 1 }));
        if (d.op === 'subir') mudarFrentes((m) => moverFrente(m, ci, fi, 1), () => ({ c: ci, i: fi + 1 }));
        if (d.op === 'descer') mudarFrentes((m) => moverFrente(m, ci, fi, -1), () => ({ c: ci, i: fi - 1 }));
        if (d.op === 'tirar') {
          const r = tirar(movelAtual(), ci, fi, catalogo);
          mudarFrentes((m) => ({ ...m, colunas: r.movel.colunas }), () => ({ c: ci, i: r.ficouAberto ? fi : Math.max(0, fi - 1) }));
          if (r.ficouAberto) avisarComDesfazer('O lugar ficou aberto.');
        }
        break;
      }
      case 'encostar': editarMovel(estado.sel, (m) => ({ ...m, posicao: Number(d.pos) })); break;
      case 'cor-em-todos':
        atualizar((s) => comComodo(s, (c) => {
          const m = movelAtual();
          c.moveis.filter((x) => mesmaCor(m, x)).forEach((x) => { if (ehPlanejado(m)) { x.mdf = m.mdf; x.puxador = m.puxador; } else x.cor = m.cor; });
          return c;
        }));
        avisarComDesfazer('Todos ficaram com a mesma cor.');
        break;
      case 'girar': editarMovel(estado.sel, (m) => ({ ...m, rotacao: (m.rotacao + 90) % 360 })); break;
      case 'duplicar': {
        const c = comodoDe(estado);
        const m = c.moveis.find((x) => x.id === estado.sel);
        if (!m || c.moveis.length >= MAX_MOVEIS) break;
        // o que se apoia ou fica em volta de outro móvel acha o próprio lugar; os planejados vão para o lado
        if (!ehPlanejado(m)) { adicionarMovel(m.tipo, m); break; }
        const novo = { ...copiar(m), id: novoId('m') };
        if (novo.parede === null) { novo.x += 0.1; novo.z += 0.1; } else novo.posicao += novo.largura;
        const r = limitarMovel(novo, catalogo, c);
        atualizar((s) => ({ ...comComodo(s, (cc) => { cc.moveis.push(r.movel); return cc; }), sel: r.movel.id, peca: null, ajustadas: {}, origem: null, avisos: r.avisos }));
        break;
      }
      case 'excluir': {
        const alvo = movelAtual();
        const saida = retirar(comodoDe(estado), alvo.id, catalogo);
        atualizar((s) => ({ ...comComodo(s, (c) => { c.moveis = saida.moveis; return c; }), sel: null, aba: 'moveis', peca: null, avisos: [] }));
        avisarComDesfazer(`${ehPlanejado(alvo) ? 'Móvel' : 'Item'} excluído${saida.levou ? ', com o que estava nele' : ''}.`);
        break;
      }
      case 'add-obst':
        atualizar((s) => ({ ...comComodo(s, (c) => { c.obstaculos.push(novoObstaculo(d.tipo, c)); return c; }), obst: comodoDe(s).obstaculos.length, avisos: [] }));
        conteudo.scrollTop += (conteudo.querySelector('.mt-obst')?.getBoundingClientRect().top ?? 0) - conteudo.getBoundingClientRect().top - 8;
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
      atualizar((s) => ({ ...s, projeto: { ...s.projeto, [campo]: String(valor) } }), `projeto|${campo}`);
    } else if (d.alvo === 'comodo') {
      atualizar((s) => {
        let avisos = [];
        const novo = comComodo(s, (c) => {
          if (campo === 'nome') { c.nome = String(valor).slice(0, 60); return c; }
          if (campo === 'corParede' || campo === 'piso') { c[campo] = String(valor); return c; }
          const lim = catalogo.comodo;
          const [min, max] = campo === 'altura' ? [lim.peDireitoMin, lim.peDireitoMax] : [lim.ladoMin, lim.ladoMax];
          const antes = { ...c };
          c[campo] = arred(limitar(n, min, max));
          if (Math.abs(c[campo] - n) > 1e-6) avisos.push(`Medida ajustada para ${paraCm(c[campo])} cm (de ${paraCm(min)} a ${paraCm(max)} cm).`);
          avisos = avisos.concat(reajustarComodo(c, antes));
          return c;
        });
        return { ...novo, avisos };
      }, chave);
    } else if (d.alvo === 'obst') {
      atualizar((s) => ({
        ...comComodo(s, (c) => {
          const o = { ...c.obstaculos[fi] };
          const parede = campo === 'parede' ? Number(valor) : paredeDoObstaculo(o, c);
          if (campo !== 'parede') o[campo] = n;
          c.obstaculos[fi] = campo === 'parede' ? porNaParede(o, c, parede) : limitarObstaculo(o, c, parede);
          return c;
        }),
        avisos: [],
      }), chave);
    } else if (d.alvo === 'movel') {
      const antes = campo.startsWith('peca-') ? lembrarAjuste(campo === 'peca-altura' ? `c${ci}` : 'colunas', campo === 'peca-altura' ? fi : ci) : null;
      editarMovel(estado.sel, (m) => {
        switch (campo) {
          case 'parede': {
            if (valor === 'livre') {
              if (m.parede === null) return m;
              const cx = caixaPlanta(m, comodoDe(estado));
              return { ...m, rotacao: m.parede * 90, parede: null, x: cx.x0, z: cx.z0 };
            }
            return { ...m, parede: Number(valor), posicao: m.parede === Number(valor) ? m.posicao : 0, recuo: m.parede === Number(valor) ? m.recuo : undefined };
          }
          case 'mdf': case 'puxador': case 'cor': return { ...m, [campo]: String(valor) };
          case 'tampo': return { ...m, tampo: Boolean(valor) };
          case 'peca-altura': return mudarAltura(m, ci, fi, n, catalogo, antes);
          case 'peca-largura': return mudarLargura(m, ci, n, catalogo, antes);
          default: return { ...m, [campo]: arred(n) };
        }
      }, chave);
    }
  }

  // Ctrl+Z e Ctrl+Shift+Z (ou Ctrl+Y); dentro de um campo de texto valem para o texto
  addEventListener('keydown', (e) => {
    if (editor.hidden || !(e.ctrlKey || e.metaKey) || e.altKey || e.target.closest?.('input[type="text"], textarea, dialog')) return;
    const tecla = e.key.toLowerCase();
    if (tecla !== 'z' && tecla !== 'y') return;
    e.preventDefault();
    if (tecla === 'y' || e.shiftKey) refazer(); else desfazer();
  });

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
  let timerTexto = 0;
  conteudo.addEventListener('input', (e) => {
    // nome, cidade e observações já entram no PDF adiantado numa pausa da digitação
    if (e.target.matches('[data-alvo="projeto"]')) { clearTimeout(timerTexto); timerTexto = setTimeout(() => { if (e.target.isConnected && !e.isComposing) aplicarCampo(e.target); }, 500); }
    if (e.target.matches('[data-busca]')) { const busca = e.target.value; atualizar((s) => ({ ...s, busca })); }
    if (e.target.matches('[data-regua]')) aplicarCampo(e.target, arred(Number(e.target.value) / 100));
  });
  conteudo.addEventListener('change', (e) => {
    if (e.target.matches('[data-fotos]')) { const lista = [...e.target.files]; e.target.value = ''; if (lista.length) anexarFotos(lista); return; }
    const inp = e.target.closest('[data-campo]');
    if (!inp) return;
    if (!inp.matches('[data-regua]')) aplicarCampo(inp);
    // cômodo com outro tamanho: a câmera volta a mostrar tudo
    if ((inp.dataset.alvo === 'comodo' && ['largura', 'profundidade', 'altura'].includes(inp.dataset.campo)) || inp.dataset.alvo === 'movel') reenquadrar();
  });
  // Enter aplica sem esperar sair do campo; no celular também fecha o teclado
  conteudo.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('input[type="text"]')) return;
    e.preventDefault();
    if (dedo.matches) e.target.blur(); else if (e.target.dataset.campo) aplicarCampo(e.target);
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
      document.activeElement.scrollIntoView({ block: document.activeElement.matches('[data-busca]') ? 'start' : 'center' });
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
