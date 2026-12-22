// Exportação do "Monte seu projeto": imagens por cômodo, planta em PNG, PDF (jsPDF, carregado
// sob demanda), "Tirar foto" e envio para a marcenaria (upload + WhatsApp com o link).
// As funções puras do começo (etapas de qualidade, texto do WhatsApp, nomes) são testadas no Node.
import { resumoTexto, tabelaMoveis, serializar } from './modelo.js';
import { pecasDe } from './frentes.js';
import { plantaSVG } from './planta.js';
import { nomesAcabamento, textoAcabamento, contatoDaPagina } from './apoio.js';

const MB = 1024 * 1024;
const cm = (m) => String(Math.round(m * 1000) / 10).replace('.', ',');
// Limite da API (4 MB) menos uma folga para os cabeçalhos do multipart; o JSON é contado à parte.
export const LIMITE_ENVIO = 4 * MB - 64 * 1024;
export const LIMITE_PDF = 2.5 * MB;
export const VISTAS = ['frente', 'cima', 'perspectiva'];
// Etapas tentadas em ordem até o pacote (arquivos + PDF + JSON) caber no limite.
// As mesmas imagens entram nos arquivos e no PDF: cada etapa renderiza uma vez só.
export const ETAPAS = [
  { largura: 1600, altura: 1000, qualidade: 0.82, planta: 1200 },
  { largura: 1600, altura: 1000, qualidade: 0.72, planta: 1200 },
  { largura: 1280, altura: 800, qualidade: 0.72, planta: 1000 },
  { largura: 1280, altura: 800, qualidade: 0.6, planta: 900 },
  { largura: 1024, altura: 640, qualidade: 0.6, planta: 800 },
  { largura: 800, altura: 500, qualidade: 0.5, planta: 700 },
];
const m2 = (n) => Number(n).toFixed(2).replace('.', ',');

const NOMES_VISTA = { frente: 'Frente', cima: 'De cima', perspectiva: 'Perspectiva 3/4' };

// ---------- funções puras ----------

/** Tenta cada etapa até `gerar(etapa)` devolver um resultado com `total <= limite`. */
export async function gerarDentroDoLimite(gerar, etapas, limite) {
  for (const etapa of etapas) {
    const r = await gerar(etapa);
    if (r.total <= limite) return { ...r, etapa };
  }
  return null;
}

export const tamanhoTotal = (arquivos) => [...arquivos.values()].reduce((s, b) => s + b.size, 0);

/** Nomes da API para as vistas e plantas: c<i>-frente.jpg … c<i>-planta.png. */
export function montarArquivos(vistas, plantas) {
  const arquivos = new Map();
  plantas.forEach((planta, i) => {
    for (const v of VISTAS) if (vistas[i]) arquivos.set(`c${i}-${v}.jpg`, vistas[i][v]);
    arquivos.set(`c${i}-planta.png`, planta);
  });
  return arquivos;
}

/** Bytes do envio (arquivos + PDF + JSON) ou Infinity se o PDF passar do limite próprio. */
export function totalDoPacote(arquivos, pdf, tamanhoJson) {
  if (pdf.size > LIMITE_PDF) return Infinity;
  return tamanhoTotal(arquivos) + pdf.size + tamanhoJson;
}

export const TEMPO_MINIMO = 20; // segundos, igual ao da API
/** Segundos de montagem: o maior entre o início salvo do projeto e a abertura da página. */
export const tempoDeMontagem = (agora, inicioSalvo, inicioPagina) =>
  Math.max(0, (agora - (Number.isFinite(inicioSalvo) ? inicioSalvo : agora)) / 1000, (agora - inicioPagina) / 1000);

const doisDigitos = (n) => String(n).padStart(2, '0');
/** "2026-12-09" na data local. */
export const dataArquivo = (d = new Date()) => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
export const dataBR = (d = new Date()) => `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()}`;

export function mensagemWhatsApp(projeto, catalogo, linkProjeto) {
  const texto = resumoTexto(projeto, catalogo);
  return linkProjeto ? `${texto}\n\nVeja o projeto completo: ${linkProjeto}` : texto;
}

export const linkWhatsApp = (numero, texto) => `https://wa.me/${String(numero).replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;

// As fontes padrão do PDF só têm Latin-1: troca o que fica fora por equivalentes simples.
const TROCAS = { '–': '-', '—': '-', '…': '...', '↔': '<->', '→': '->', '‘': "'", '’': "'", '“': '"', '”': '"', ' ': ' ' };
export const latin1 = (t) => String(t ?? '').replace(/[^\n\x20-\x7e\xa1-\xff]/g, (c) => TROCAS[c] ?? '');

// ---------- navegador ----------

let jspdfCarregando = null;
/** Injeta o jsPDF vendorizado uma única vez e devolve o construtor. */
export function carregarJsPDF() {
  if (window.jspdf?.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  if (!jspdfCarregando) {
    jspdfCarregando = new Promise((ok, falha) => {
      const s = document.createElement('script');
      s.src = 'assets/vendor/jspdf/jspdf.umd.min.js';
      s.async = true;
      const erro = () => { jspdfCarregando = null; s.remove(); falha(new Error('Não foi possível carregar o gerador de PDF.')); };
      s.onload = () => (window.jspdf?.jsPDF ? ok(window.jspdf.jsPDF) : erro());
      s.onerror = erro;
      document.head.appendChild(s);
    });
  }
  return jspdfCarregando;
}

function canvasParaBlob(canvas, tipo, qualidade) {
  return new Promise((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error('Falha ao gerar a imagem.'))), tipo, qualidade));
}

/** Converte um SVG (texto) num PNG com a largura pedida, mantendo a proporção. */
export async function svgParaPNG(svg, largura) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = Math.round(largura);
    const h = Math.round(w * (img.naturalHeight / img.naturalWidth));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return await canvasParaBlob(canvas, 'image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

const bytesDe = async (blob) => new Uint8Array(await blob.arrayBuffer());

function tamanhoImagem(blob) {
  return createImageBitmap(blob).then((b) => { const r = { w: b.width, h: b.height }; b.close(); return r; });
}

/** Renderiza as 3 vistas de cada cômodo (portas fechadas). Sem cena (3D indisponível), devolve []. */
async function renderizarComodos(projeto, cena, { largura, altura, qualidade }, aoPasso) {
  const saida = [];
  if (!cena) return saida;
  for (const comodo of projeto.comodos) {
    cena.desenhar(projeto, comodo.id);
    const vistas = {};
    for (const v of VISTAS) {
      vistas[v] = await cena.renderizarPara(largura, altura, v, { portasFechadas: true, qualidade });
      aoPasso?.();
    }
    saida.push(vistas);
  }
  return saida;
}

async function plantasPNG(projeto, catalogo, largura) {
  const r = [];
  for (const c of projeto.comodos) r.push(await svgParaPNG(plantaSVG(c, catalogo, { largura }), largura));
  return r;
}

// ---------- PDF ----------

async function montarPDF(projeto, catalogo, plantas, vistas, contato) {
  const JsPDF = await carregarJsPDF();
  const doc = new JsPDF({ unit: 'mm', format: 'a4', compress: true });
  const W = 210;
  const H = 297;
  const M = 15;
  const util = W - 2 * M;
  const t = (s) => latin1(s);
  const agora = new Date();
  const nomes = await nomesAcabamento();

  function rodape() {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(110);
    doc.setDrawColor(200);
    doc.line(M, H - 14, W - M, H - 14);
    doc.text(t([contato.empresa, contato.telefone, contato.site].filter(Boolean).join('  ·  ')), M, H - 9);
    doc.text(t(`Página ${doc.getNumberOfPages()}`), W - M, H - 9, { align: 'right' });
    doc.setTextColor(30);
  }
  function titulo(txt, y, tam = 16) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(tam);
    doc.setTextColor(30);
    doc.text(t(txt), M, y);
    doc.setFont('helvetica', 'normal');
  }
  async function imagem(blob, tipo, x, y, larguraMax, alturaMax) {
    const { w, h } = await tamanhoImagem(blob);
    const k = Math.min(larguraMax / w, alturaMax / h);
    const lw = w * k;
    const lh = h * k;
    doc.addImage(await bytesDe(blob), tipo, x + (larguraMax - lw) / 2, y, lw, lh, undefined, 'FAST');
    return lh;
  }
  function legenda(txt, y) {
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(t(txt), M, y);
    doc.setTextColor(30);
  }

  // capa
  titulo('Projeto de móveis planejados', M + 10, 22);
  doc.setFontSize(11);
  doc.setTextColor(90);
  doc.text(t(`Montado em ${contato.site.replace(/^https?:\/\//, '')} em ${dataBR(agora)}`), M, M + 18);
  doc.setTextColor(30);
  let y = M + 32;
  doc.setFontSize(11);
  const resumo = resumoTexto(projeto, catalogo).split('\n').slice(1).join('\n');
  for (const linha of doc.splitTextToSize(t(resumo), util)) {
    if (y > H - 24) { rodape(); doc.addPage(); y = M + 6; }
    doc.text(linha, M, y);
    y += 6;
  }
  rodape();

  // Cada móvel visto de frente, todos na mesma escala, com a medida de cada porta, gaveta e vão.
  function desenharFrentes(c) {
    const moveis = c.moveis.filter((m) => m.colunas.length);
    if (!moveis.length) return;
    const escala = Math.min(34, util / Math.max(...moveis.map((m) => m.largura))); // mm por metro
    const nova = (continua) => {
      doc.addPage();
      titulo(`${c.nome}: portas e gavetas${continua ? ' (continuação)' : ''}`, M + 6, 14);
      legenda('Cada parte com largura × altura, em centímetros', M + 13);
    };
    nova(false);
    let x = M;
    let topo = M + 19;
    let alturaDaLinha = 0;
    moveis.forEach((m) => {
      const nome = `${catalogo.modulos[m.tipo]?.nome ?? m.tipo} ${cm(m.largura)} × ${cm(m.altura)} × ${cm(m.profundidade)}`;
      doc.setFontSize(8.5);
      const w = m.largura * escala;
      const h = m.altura * escala;
      const ocupa = Math.max(w, doc.getTextWidth(t(nome)));
      if (x > M && x + ocupa > M + util) { x = M; topo += alturaDaLinha + 8; alturaDaLinha = 0; }
      if (topo + h + 6 > H - 20) { rodape(); nova(true); x = M; topo = M + 19; alturaDaLinha = 0; }
      doc.setTextColor(30);
      doc.text(t(nome), x, topo + 3);
      const y0 = topo + 5;
      doc.setDrawColor(90);
      doc.setFillColor(248, 244, 237);
      doc.rect(x, y0, w, h, 'FD');
      for (const p of pecasDe(m, catalogo)) {
        const [px, py, pw, ph] = [x + p.x * escala, y0 + h - (p.y + p.altura) * escala, p.largura * escala, p.altura * escala];
        if (p.tipo === 'nicho') doc.setFillColor(255, 255, 255); else doc.setFillColor(240, 228, 208);
        doc.rect(px, py, pw, ph, 'FD');
        const estreita = pw < 13;
        const linhas = estreita && ph >= 7 ? [`${cm(p.largura)} ×`, cm(p.altura)] : [`${cm(p.largura)} × ${cm(p.altura)}`];
        if (pw >= 13 && ph >= 9) linhas.push(p.tipo === 'nicho' ? 'aberto' : p.tipo);
        doc.setFontSize(Math.min(7, estreita ? pw * 0.75 : 7, ph * 2));
        const passo = doc.getFontSize() * 0.42;
        linhas.forEach((l, k) => doc.text(t(l), px + pw / 2, py + ph / 2 + passo * (k - (linhas.length - 1) / 2) + passo * 0.33, { align: 'center' }));
      }
      x += ocupa + 8;
      alturaDaLinha = Math.max(alturaDaLinha, h + 5);
    });
    rodape();
  }

  for (let i = 0; i < projeto.comodos.length; i++) {
    const c = projeto.comodos[i];
    const v = vistas[i];
    const cab = `${c.nome}: ${m2(c.largura)} × ${m2(c.profundidade)} m, pé-direito ${m2(c.altura)} m`;

    // página 1: planta + perspectiva
    doc.addPage();
    titulo(cab, M + 6, 14);
    y = M + 12;
    legenda('Planta (medidas em centímetros)', y + 3);
    y += 6;
    y += await imagem(plantas[i], 'PNG', M, y, util, v ? 120 : H - y - 24) + 6;
    if (v) {
      legenda(NOMES_VISTA.perspectiva, y + 3);
      await imagem(v.perspectiva, 'JPEG', M, y + 6, util, H - y - 30);
    }
    rodape();

    // página 2: frente + de cima
    if (v) {
      doc.addPage();
      titulo(cab, M + 6, 14);
      y = M + 12;
      for (const nome of ['frente', 'cima']) {
        legenda(NOMES_VISTA[nome], y + 3);
        y += 6 + await imagem(v[nome], 'JPEG', M, y + 6, util, 118) + 6;
      }
      rodape();
    }

    // página 3+: tabela de móveis
    doc.addPage();
    titulo(`${c.nome}: móveis`, M + 6, 14);
    y = M + 14;
    const linhas = tabelaMoveis(c, catalogo);
    if (!linhas.length) {
      doc.setFontSize(10);
      doc.text(t('Nenhum móvel neste cômodo.'), M, y + 4);
    } else {
      const cols = [
        { k: 'nome', r: 'Móvel', w: 28 },
        { k: 'medidas', r: 'Medidas', w: 30 },
        { k: 'frentes', r: 'Frentes', w: 46 },
        { k: 'acab', r: 'Acabamento', w: 36 },
        { k: 'posicao', r: 'Posição', w: util - 140 },
      ];
      const cabecalho = () => {
        doc.setFillColor(235, 238, 241);
        doc.rect(M, y, util, 7, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        let x = M;
        for (const col of cols) { doc.text(t(col.r), x + 1.5, y + 4.8); x += col.w; }
        doc.setFont('helvetica', 'normal');
        y += 7;
      };
      cabecalho();
      doc.setFontSize(8.5);
      for (const l of linhas) {
        const valores = { ...l, acab: textoAcabamento(nomes, l) };
        const partes = cols.map((col) => doc.splitTextToSize(t(valores[col.k]), col.w - 3));
        const alt = Math.max(...partes.map((p) => p.length)) * 3.8 + 3;
        if (y + alt > H - 20) { rodape(); doc.addPage(); y = M + 6; cabecalho(); doc.setFontSize(8.5); }
        let x = M;
        partes.forEach((p, k) => { doc.text(p, x + 1.5, y + 4); x += cols[k].w; });
        y += alt;
        doc.setDrawColor(215);
        doc.line(M, y, M + util, y);
      }
    }
    rodape();
    desenharFrentes(c);
  }
  return doc.output('blob');
}

// Renderiza uma etapa: vistas + plantas + PDF com as mesmas imagens.
async function gerarEtapa(projeto, cena, catalogo, etapa, contato, aoPasso) {
  const plantas = await plantasPNG(projeto, catalogo, etapa.planta);
  const vistas = await renderizarComodos(projeto, cena, etapa, aoPasso);
  const pdf = await montarPDF(projeto, catalogo, plantas, vistas, contato);
  return { arquivos: montarArquivos(vistas, plantas), pdf };
}

/**
 * Gera tudo o que vai para a marcenaria: 3 vistas + planta por cômodo e o PDF.
 * Baixa a qualidade por etapas até o pacote (com o JSON) caber no limite do envio.
 */
export async function gerarPacote(projeto, cena, catalogo, { aoProgresso } = {}) {
  const contato = contatoDaPagina();
  const tamanhoJson = new Blob([serializar(projeto)]).size;
  const porEtapa = (cena ? projeto.comodos.length * VISTAS.length : 0) + 1;
  let feitos = 0;
  let total = porEtapa;
  const passo = () => { feitos += 1; aoProgresso?.(Math.min(0.99, feitos / total)); };
  const r = await gerarDentroDoLimite(async (etapa) => {
    if (etapa !== ETAPAS[0]) total += porEtapa;
    const g = await gerarEtapa(projeto, cena, catalogo, etapa, contato, passo);
    passo();
    return { ...g, total: totalDoPacote(g.arquivos, g.pdf, tamanhoJson) };
  }, ETAPAS, LIMITE_ENVIO);
  if (!r) throw new Error('O projeto ficou grande demais para enviar. Tente com menos cômodos ou menos móveis.');
  aoProgresso?.(1);
  return { arquivos: r.arquivos, pdf: r.pdf };
}

function baixar(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function baixarPDF(projeto, cena, catalogo) {
  const contato = contatoDaPagina();
  const r = await gerarDentroDoLimite(async (etapa) => {
    const plantas = await plantasPNG(projeto, catalogo, etapa.planta);
    const pdf = await montarPDF(projeto, catalogo, plantas, await renderizarComodos(projeto, cena, etapa), contato);
    return { pdf, total: pdf.size };
  }, ETAPAS, LIMITE_PDF);
  if (!r) throw new Error('O PDF ficou grande demais. Tente com menos cômodos.');
  baixar(r.pdf, `meu-projeto-${dataArquivo()}.pdf`);
  return r.pdf;
}

export async function tirarFoto(cena) {
  const png = await cena.fotoAtual();
  baixar(png, `foto-${dataArquivo()}.png`);
  return png;
}

/**
 * Envia o pacote para a API e abre o WhatsApp com o resumo e o link do projeto.
 * Em caso de falha lança um Error com mensagem em português (para mostrar na tela).
 */
export async function enviar(projeto, pacote, { tempoMontagem, numeroWhatsApp, catalogo, site = '', navegar = (u) => location.assign(u) }) {
  const fd = new FormData();
  fd.append('projeto', serializar(projeto));
  fd.append('site', site);
  fd.append('tempoMontagem', String(Math.floor(tempoMontagem)));
  for (const [nome, blob] of pacote.arquivos) fd.append(nome, blob, nome);
  fd.append('projeto.pdf', pacote.pdf, 'projeto.pdf');

  let resp;
  try {
    resp = await fetch('/api/projetos', { method: 'POST', body: fd });
  } catch {
    throw new Error('Não foi possível enviar agora. Confira a conexão e tente de novo.');
  }
  let corpo = null;
  try { corpo = await resp.json(); } catch { /* resposta sem JSON */ }
  if (!resp.ok || !corpo?.url) {
    throw new Error(corpo?.erro ? `Não foi possível enviar: ${corpo.erro}` : 'Não foi possível enviar agora. Tente de novo em instantes.');
  }
  navegar(linkWhatsApp(numeroWhatsApp, mensagemWhatsApp(projeto, catalogo, location.origin + corpo.url)));
  return { url: corpo.url };
}
