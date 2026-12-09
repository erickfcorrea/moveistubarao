// Exportação do "Monte seu projeto": imagens por cômodo, planta em PNG, PDF (jsPDF, carregado
// sob demanda), "Tirar foto" e envio para a marcenaria (upload + WhatsApp com o link).
// As funções puras do começo (etapas de qualidade, texto do WhatsApp, nomes) são testadas no Node.
import { resumoTexto, tabelaMoveis, serializar } from './modelo.js';
import { plantaSVG } from './planta.js';

const MB = 1024 * 1024;
// Abaixo dos 4 MB da API, com folga para o JSON e o cabeçalho do multipart.
export const LIMITE_ENVIO = 3.8 * MB;
export const LIMITE_PDF = 2.5 * MB;
export const VISTAS = ['frente', 'cima', 'perspectiva'];
// Etapas tentadas em ordem até o pacote caber no limite.
export const ETAPAS = [
  { largura: 1600, altura: 1000, qualidade: 0.82 },
  { largura: 1600, altura: 1000, qualidade: 0.72 },
  { largura: 1280, altura: 800, qualidade: 0.72 },
  { largura: 1280, altura: 800, qualidade: 0.6 },
  { largura: 1024, altura: 640, qualidade: 0.6 },
];
// Imagens menores dentro do PDF (o PDF tem limite próprio de 2,5 MB).
export const ETAPAS_PDF = [
  { largura: 960, altura: 600, qualidade: 0.72 },
  { largura: 800, altura: 500, qualidade: 0.6 },
  { largura: 640, altura: 400, qualidade: 0.5 },
];
const LARGURA_PLANTA = 1200;
const m2 = (n) => Number(n).toFixed(2).replace('.', ',');

let acabamentos = null;
// Nomes legíveis do MDF e do puxador (o projeto guarda só os ids).
async function nomesAcabamento() {
  if (!acabamentos) acabamentos = fetch('assets/data/acabamentos.json').then((r) => r.json()).catch(() => ({}));
  const a = await acabamentos;
  const mapa = (lista) => new Map((lista ?? []).map((x) => [x.id, x.nome]));
  return { mdf: mapa(a.mdf), puxador: mapa(a.puxadores) };
}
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
      s.onload = () => (window.jspdf?.jsPDF ? ok(window.jspdf.jsPDF) : falha(new Error('jsPDF não carregou.')));
      s.onerror = () => { jspdfCarregando = null; s.remove(); falha(new Error('Não foi possível carregar o gerador de PDF.')); };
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

async function plantasPNG(projeto, catalogo) {
  const r = [];
  for (const c of projeto.comodos) r.push(await svgParaPNG(plantaSVG(c, catalogo, { largura: LARGURA_PLANTA }), LARGURA_PLANTA));
  return r;
}

function contatoDaPagina() {
  const d = document.querySelector('.mt')?.dataset ?? {};
  return { site: d.site ?? location.origin, telefone: d.telefone ?? '', empresa: d.empresa ?? '' };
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
        const valores = { ...l, acab: `MDF ${nomes.mdf.get(l.mdf) ?? l.mdf}; puxador ${nomes.puxador.get(l.puxador) ?? l.puxador}` };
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
  }
  return doc.output('blob');
}

async function gerarPDF(projeto, cena, catalogo, plantas, aoPasso) {
  const contato = contatoDaPagina();
  const r = await gerarDentroDoLimite(async (etapa) => {
    const vistas = await renderizarComodos(projeto, cena, etapa, aoPasso);
    const pdf = await montarPDF(projeto, catalogo, plantas, vistas, contato);
    return { pdf, total: pdf.size };
  }, ETAPAS_PDF, LIMITE_PDF);
  if (!r) throw new Error('O PDF ficou grande demais. Tente com menos cômodos.');
  return r.pdf;
}

/**
 * Gera tudo o que vai para a marcenaria: 3 vistas + planta por cômodo e o PDF.
 * Baixa a qualidade das imagens por etapas até o pacote caber no limite do envio.
 */
export async function gerarPacote(projeto, cena, catalogo, { aoProgresso } = {}) {
  const n = projeto.comodos.length;
  const passosPorRodada = cena ? n * VISTAS.length : 0;
  let feitos = 0;
  let total = n + 2 * passosPorRodada + 1;
  const passo = () => { feitos += 1; aoProgresso?.(Math.min(1, feitos / total)); };

  const plantas = [];
  for (const c of projeto.comodos) {
    plantas.push(await svgParaPNG(plantaSVG(c, catalogo, { largura: LARGURA_PLANTA }), LARGURA_PLANTA));
    passo();
  }
  const pdf = await gerarPDF(projeto, cena, catalogo, plantas, passo);
  passo();
  const r = await gerarDentroDoLimite(async (etapa) => {
    if (etapa !== ETAPAS[0]) { total += passosPorRodada; }
    const vistas = await renderizarComodos(projeto, cena, etapa, passo);
    const arquivos = new Map();
    projeto.comodos.forEach((_, i) => {
      for (const v of VISTAS) if (vistas[i]) arquivos.set(`c${i}-${v}.jpg`, vistas[i][v]);
      arquivos.set(`c${i}-planta.png`, plantas[i]);
    });
    return { arquivos, total: tamanhoTotal(arquivos) + pdf.size };
  }, ETAPAS, LIMITE_ENVIO);
  if (!r) throw new Error('O projeto ficou grande demais para enviar. Tente com menos cômodos.');
  aoProgresso?.(1);
  return { arquivos: r.arquivos, pdf };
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
  const plantas = await plantasPNG(projeto, catalogo);
  const pdf = await gerarPDF(projeto, cena, catalogo, plantas);
  baixar(pdf, `meu-projeto-${dataArquivo()}.pdf`);
  return pdf;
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
