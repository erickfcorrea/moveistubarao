// Exportação do "Monte seu projeto": imagens por cômodo, planta em PNG, PDF (jsPDF, carregado
// sob demanda), "Tirar foto" e envio para a marcenaria (upload + WhatsApp com o link).
// As funções puras do começo (etapas de qualidade, texto do WhatsApp, nomes) são testadas no Node.
import { resumoTexto, tabelaMoveis, serializar } from './modelo.js';
import { pecasDe } from './frentes.js';
import { plantaSVG } from './planta.js';
import { nomesAcabamento, textoAcabamento, textoDoComodo, contatoDaPagina } from './apoio.js';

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

/** "2 portas, 3 gavetas e 1 vão aberto", para a planta de frente. */
export function resumoDasFrentes(pecas) {
  const nomes = { gaveta: ['gaveta', 'gavetas'], porta: ['porta', 'portas'], basculante: ['basculante', 'basculantes'], nicho: ['vão aberto', 'vãos abertos'] };
  const partes = Object.entries(nomes).map(([tipo, [um, varios]]) => [pecas.filter((p) => p.tipo === tipo).length, um, varios])
    .filter(([n]) => n).map(([n, um, varios]) => `${n} ${n === 1 ? um : varios}`);
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : partes.join('');
}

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
async function renderizarComodos(projeto, cena, { largura, altura, qualidade }, aoPasso, continuar) {
  const saida = [];
  if (!cena) return saida;
  for (const comodo of projeto.comodos) {
    cena.desenhar(projeto, comodo.id);
    const vistas = {};
    for (const v of VISTAS) {
      if (continuar && !continuar()) throw new Error('Preparo interrompido.');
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

  // Planta de frente: cada móvel como quem olha para ele, todos na mesma escala, com a altura e a
  // largura de cada porta, gaveta e vão, e as medidas totais do lado de fora.
  function desenharFrentes(c) {
    const moveis = c.moveis.filter((m) => m.colunas.length);
    if (!moveis.length) return;
    const COTA = 9; // espaço das medidas totais, à esquerda e embaixo
    const escala = Math.min(58, (util - COTA) / Math.max(...moveis.map((m) => m.largura))); // mm por metro
    const nova = (continua) => {
      doc.addPage();
      titulo(`${c.nome}: planta de frente${continua ? ' (continuação)' : ''}`, M + 6, 14);
      legenda('Cada móvel visto de frente. Medidas em centímetros: "alt." é a altura e "larg." é a largura de cada parte.', M + 13);
    };
    const centro = (linhas, x, y, tam) => {
      doc.setFontSize(tam);
      const passo = tam * 0.42;
      linhas.forEach((l, k) => doc.text(t(l), x, y + passo * (k - (linhas.length - 1) / 2) + passo * 0.33, { align: 'center' }));
    };
    // folha dobrada para o lado da dobradiça: a ponta mostra onde a porta prende
    const abertura = (p, x, y, w, h) => {
      doc.setDrawColor(205, 180, 145);
      doc.setLineWidth(0.15);
      const risco = (x1, y1, x2, y2) => doc.line(x1, y1, x2, y2);
      if (p.tipo === 'porta') {
        const [preso, solto] = p.abre === 'direita' ? [x + w, x] : [x, x + w];
        risco(solto, y, preso, y + h / 2);
        risco(solto, y + h, preso, y + h / 2);
      } else if (p.tipo === 'basculante') {
        const [preso, solto] = p.abre === 'baixo' ? [y + h, y] : [y, y + h];
        risco(x, solto, x + w / 2, preso);
        risco(x + w, solto, x + w / 2, preso);
      }
    };
    nova(false);
    let x = M;
    let topo = M + 20;
    let alturaDaLinha = 0;
    moveis.forEach((m) => {
      const pecas = pecasDe(m, catalogo);
      const nome = catalogo.modulos[m.tipo]?.nome ?? m.tipo;
      const detalhe = `${resumoDasFrentes(pecas)}; profundidade ${cm(m.profundidade)}`;
      const w = m.largura * escala;
      const h = m.altura * escala;
      doc.setFontSize(8);
      const linhasDetalhe = doc.splitTextToSize(t(detalhe), Math.max(w + COTA, 42));
      const cabeca = 5 + linhasDetalhe.length * 3.4;
      const ocupa = Math.max(w + COTA, ...linhasDetalhe.map((l) => doc.getTextWidth(l)), doc.getTextWidth(t(nome)) * 1.4);
      if (x > M && x + ocupa > M + util) { x = M; topo += alturaDaLinha + 6; alturaDaLinha = 0; }
      if (topo + cabeca + h + COTA > H - 18) { rodape(); nova(true); x = M; topo = M + 20; alturaDaLinha = 0; }
      doc.setTextColor(30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(t(nome), x, topo + 3);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(linhasDetalhe, x, topo + 7);
      const x0 = x + COTA;
      const y0 = topo + cabeca + 1;
      doc.setLineWidth(0.3);
      doc.setDrawColor(90);
      doc.setFillColor(248, 244, 237);
      doc.rect(x0, y0, w, h, 'FD');
      for (const p of pecas) {
        const [px, py, pw, ph] = [x0 + p.x * escala, y0 + h - (p.y + p.altura) * escala, p.largura * escala, p.altura * escala];
        if (p.tipo === 'nicho') doc.setFillColor(255, 255, 255); else doc.setFillColor(243, 232, 214);
        doc.rect(px, py, pw, ph, 'F');
        abertura(p, px, py, pw, ph);
        doc.setLineWidth(0.3);
        doc.setDrawColor(90);
        doc.rect(px, py, pw, ph, 'S');
        doc.setTextColor(30);
        const tipo = p.tipo === 'nicho' ? 'Aberto' : p.tipo[0].toUpperCase() + p.tipo.slice(1);
        const linhas = ph >= 10 ? [tipo, `alt. ${cm(p.altura)}`, `larg. ${cm(p.largura)}`]
          : ph >= 6.5 ? [`${tipo}, larg. ${cm(p.largura)}`, `alt. ${cm(p.altura)}`] : [`${tipo}, alt. ${cm(p.altura)}, larg. ${cm(p.largura)}`];
        doc.setFontSize(10);
        const maior = Math.max(...linhas.map((l) => doc.getTextWidth(t(l))));
        centro(linhas, px + pw / 2, py + ph / 2, Math.max(4, Math.min(8, (10 * (pw - 1.5)) / maior, ((ph - 0.6) / linhas.length) * 2.3)));
      }
      // medidas totais
      doc.setLineWidth(0.2);
      doc.setDrawColor(120);
      const xc = x0 - 2.5;
      const yc = y0 + h + 2.5;
      doc.line(xc, y0, xc, y0 + h);
      doc.line(x0, yc, x0 + w, yc);
      for (const y1 of [y0, y0 + h]) doc.line(xc - 1, y1, xc + 1, y1);
      for (const x1 of [x0, x0 + w]) doc.line(x1, yc - 1, x1, yc + 1);
      doc.setFontSize(8);
      doc.text(t(cm(m.altura)), xc - 1.2, y0 + h / 2, { angle: 90, align: 'center' });
      doc.text(t(cm(m.largura)), x0 + w / 2, yc + 3.6, { align: 'center' });
      x += ocupa + 7;
      alturaDaLinha = Math.max(alturaDaLinha, cabeca + 1 + h + COTA);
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
    const cores = textoDoComodo(nomes, c);
    if (cores) { doc.setFontSize(9); doc.text(t(cores), M, H - 18); }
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
// `imagens` guarda as imagens dos cômodos como estão agora, por etapa: mudar só o nome ou a observação refaz apenas o PDF.
async function gerarEtapa(projeto, cena, catalogo, etapa, contato, aoPasso, { imagens, continuar }) {
  const chave = JSON.stringify([Boolean(cena), projeto.comodos]);
  if (imagens && imagens.chave !== chave) Object.assign(imagens, { chave, etapas: new Map() });
  let prontas = imagens?.etapas.get(etapa);
  if (!prontas) {
    const plantas = await plantasPNG(projeto, catalogo, etapa.planta);
    prontas = { plantas, vistas: await renderizarComodos(projeto, cena, etapa, aoPasso, continuar) };
    imagens?.etapas.set(etapa, prontas);
  }
  const { plantas, vistas } = prontas;
  const pdf = await montarPDF(projeto, catalogo, plantas, vistas, contato);
  return { arquivos: montarArquivos(vistas, plantas), pdf };
}

/**
 * Gera tudo o que vai para a marcenaria: 3 vistas + planta por cômodo e o PDF.
 * `reservado`: bytes das fotos do cliente, que vão no mesmo envio.
 * Baixa a qualidade por etapas até o pacote (com o JSON) caber no limite do envio.
 */
export async function gerarPacote(projeto, cena, catalogo, { aoProgresso, reservado = 0, imagens, continuar } = {}) {
  const contato = contatoDaPagina();
  const tamanhoJson = new Blob([serializar(projeto)]).size;
  const porEtapa = (cena ? projeto.comodos.length * VISTAS.length : 0) + 1;
  let feitos = 0;
  let total = porEtapa;
  const passo = () => { feitos += 1; aoProgresso?.(Math.min(0.99, feitos / total)); };
  const r = await gerarDentroDoLimite(async (etapa) => {
    if (etapa !== ETAPAS[0]) total += porEtapa;
    const g = await gerarEtapa(projeto, cena, catalogo, etapa, contato, passo, { imagens, continuar });
    passo();
    return { ...g, total: totalDoPacote(g.arquivos, g.pdf, tamanhoJson) };
  }, ETAPAS, LIMITE_ENVIO - reservado);
  if (!r) throw new Error('O projeto ficou grande demais para enviar. Tente com menos cômodos ou menos móveis.');
  aoProgresso?.(1);
  return { arquivos: r.arquivos, pdf: r.pdf, total: r.total };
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

export const MAX_FOTOS = 4;
const FOTO_MAX = 260 * 1024;
/**
 * Foto do lugar escolhida pelo cliente: diminui e grava de novo como JPEG. A cópia sai sem os dados
 * escondidos do arquivo original (localização, data, modelo do celular).
 */
export async function prepararFoto(arquivo) {
  let img;
  try { img = await createImageBitmap(arquivo); } catch { throw new Error('Não foi possível abrir essa foto. Tente uma imagem JPG ou PNG.'); }
  try {
    for (const [lado, qualidade] of [[1280, 0.75], [1280, 0.6], [1024, 0.55], [800, 0.5]]) {
      const k = Math.min(1, lado / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * k));
      canvas.height = Math.max(1, Math.round(img.height * k));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await canvasParaBlob(canvas, 'image/jpeg', qualidade);
      if (blob.size <= FOTO_MAX || lado === 800) return blob;
    }
    return null;
  } finally {
    img.close();
  }
}

export async function tirarFoto(cena) {
  const png = await cena.fotoAtual();
  baixar(png, `foto-${dataArquivo()}.png`);
  return png;
}

/** Guarda uma cópia do projeto e devolve o link que a abre no editor, em qualquer aparelho. */
export async function criarLink(projeto, site = '') {
  const fd = new FormData();
  fd.append('projeto', serializar(projeto));
  fd.append('site', site);
  fd.append('copia', '1');
  let resp;
  try {
    resp = await fetch('/api/projetos', { method: 'POST', body: fd });
  } catch {
    throw new Error('Não foi possível criar o link agora. Confira a conexão e tente de novo.');
  }
  const corpo = await resp.json().catch(() => null);
  if (!resp.ok || !corpo?.id) throw new Error(corpo?.erro ? `Não foi possível criar o link: ${corpo.erro}` : 'Não foi possível criar o link agora. Tente de novo em instantes.');
  return `${location.origin}/monte-seu-projeto.html?projeto=${corpo.id}`;
}

/**
 * Envia o pacote para a API e abre o WhatsApp com o resumo e o link do projeto.
 * Em caso de falha lança um Error com mensagem em português (para mostrar na tela).
 */
export async function enviar(projeto, pacote, { fotos = [], tempoMontagem, numeroWhatsApp, catalogo, site = '', navegar = (u) => location.assign(u) }) {
  const fd = new FormData();
  fd.append('projeto', serializar(projeto));
  fd.append('site', site);
  fd.append('tempoMontagem', String(Math.floor(tempoMontagem)));
  for (const [nome, blob] of pacote.arquivos) fd.append(nome, blob, nome);
  fotos.forEach((f, i) => fd.append(`foto-${i + 1}.jpg`, f, `foto-${i + 1}.jpg`));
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
