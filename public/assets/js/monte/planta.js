// Planta baixa 2D do cômodo em SVG puro (string autônoma, sem fontes nem referências externas),
// pronta para ser exibida na página ou rasterizada em canvas para o PDF.
// Coordenadas do cômodo: x ao longo da largura, z ao longo da profundidade; parede 0 em z = 0.
// Paredes: 0 fundo (topo), 1 direita, 2 frente (base), 3 esquerda. Medidas do modelo em metros;
// as cotas saem em centímetros inteiros.
import { caixaPlanta } from './modelo.js';

const FAMILIA = 'Segoe UI, Arial, sans-serif';
const NOMES_PAREDE = ['fundo', 'direita', 'frente', 'esquerda'];
const ROTULO_OBSTACULO = { janela: 'Janela', porta: 'Porta', coluna: 'Coluna', viga: 'Viga' };

const COR = {
  parede: '#3a3a3a', piso: '#fbfaf7', movel: '#e6cfa6', movelBorda: '#7a5c2e', outro: '#e3e8ec', destaque: '#d9731a',
  cota: '#555555', texto: '#222222', obstaculo: '#8a8a8a',
};

function esc(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const n2 = (v) => String(Math.round(v * 100) / 100);
const cm = (m) => String(Math.round(m * 100));

// Hachura a 45 graus recortada manualmente no retângulo (sem clipPath/pattern, que usam url()).
function hachura(x, y, w, h, passo, cor) {
  let d = '';
  for (let c = -h + passo; c < w; c += passo) {
    const xa = Math.max(0, c);
    const xb = Math.min(w, h + c);
    d += `M${n2(x + xa)} ${n2(y + xa - c)}L${n2(x + xb)} ${n2(y + xb - c)}`;
  }
  return d ? `<path d="${d}" stroke="${cor}" stroke-width="1" fill="none"/>` : '';
}

function texto(x, y, conteudo, fs, { ancora = 'middle', cor = COR.texto, peso = 'normal', rot = 0, halo = null } = {}) {
  const giro = rot ? ` transform="rotate(${rot} ${n2(x)} ${n2(y)})"` : '';
  return `<text x="${n2(x)}" y="${n2(y)}" font-family="${FAMILIA}" font-size="${n2(fs)}" font-weight="${peso}" fill="${cor}" text-anchor="${ancora}" dominant-baseline="central"${halo ? ` stroke="${halo}" stroke-width="${n2(fs * 0.35)}" stroke-linejoin="round" paint-order="stroke"` : ''}${giro}>${esc(conteudo)}</text>`;
}

export function plantaSVG(comodo, catalogo, { largura = 800, destaque = null, fonte = null } = {}) {
  const larg = Number.isFinite(largura) && largura > 0 ? largura : 800;
  // Texto: por padrão proporcional ao desenho (PDF); na tela vem em px reais para ficar legível.
  const fs = Number.isFinite(fonte) && fonte > 0 ? Math.min(fonte, larg / 20) : larg / 60;
  const esp = fs * 0.6; // espessura da parede
  const margem = fs * 7.5;
  // Desenho estreito (celular): os nomes das paredes laterais saem e as margens dos lados encolhem.
  const compacta = larg < fs * 45;
  const margemX = compacta ? fs * 4.9 : margem;
  const titulo = fs * 2.5;
  const W = comodo.largura;
  const D = comodo.profundidade;
  const s = (larg - 2 * margemX) / W;
  const ox = margemX;
  const oy = titulo + margem;
  const alturaTotal = oy + D * s + margem + (compacta ? fs * 1.6 : 0);
  const px = (x) => ox + x * s;
  const pz = (z) => oy + z * s;
  const partes = [];

  partes.push(`<rect x="0" y="0" width="${n2(larg)}" height="${n2(alturaTotal)}" fill="#ffffff"/>`);
  partes.push(texto(fs, titulo / 2 + fs * 0.4, comodo.nome, fs * 1.3, { ancora: 'start', peso: 'bold' }));
  partes.push(`<rect x="${n2(px(0))}" y="${n2(pz(0))}" width="${n2(W * s)}" height="${n2(D * s)}" fill="${COR.piso}"/>`);

  // Obstáculos: coluna/viga hachurados; janela/porta viram vãos na parede.
  const vaos = [];
  for (const o of comodo.obstaculos ?? []) {
    const rotulo = ROTULO_OBSTACULO[o.tipo] ?? o.tipo;
    const x = px(o.x);
    const y = pz(o.y);
    const w = o.largura * s;
    const h = o.profundidade * s;
    if (o.tipo === 'janela' || o.tipo === 'porta') {
      let g;
      switch (o.parede) {
        case 0: g = { x, y: pz(0) - esp, w, h: esp }; break;
        case 2: g = { x, y: pz(D), w, h: esp }; break;
        case 1: g = { x: px(W), y, w: esp, h }; break;
        default: g = { x: px(0) - esp, y, w: esp, h };
      }
      vaos.push(`<rect x="${n2(g.x)}" y="${n2(g.y)}" width="${n2(g.w)}" height="${n2(g.h)}" fill="#ffffff" stroke="${COR.obstaculo}" stroke-width="1"/>`);
      const horizontal = o.parede === 0 || o.parede === 2;
      const cx = g.x + g.w / 2;
      const cy = g.y + g.h / 2;
      const dentro = fs * 1.1;
      const lx = horizontal ? cx : (o.parede === 1 ? cx - dentro : cx + dentro);
      const ly = horizontal ? (o.parede === 0 ? cy + dentro : cy - dentro) : cy;
      vaos.push(texto(lx, ly, rotulo, fs * 0.85, { cor: COR.cota, rot: horizontal ? 0 : -90 }));
    } else {
      partes.push(`<rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" fill="#efefef" stroke="${COR.obstaculo}" stroke-width="1"/>`);
      partes.push(hachura(x, y, w, h, 6, COR.obstaculo));
      partes.push(texto(x + w / 2, y + h / 2, rotulo, fs * 0.85, { cor: COR.cota }));
    }
  }

  // Móveis.
  const cadeias = [[], [], [], []];
  const rotulos = []; // desenhados depois das paredes para não ficarem cobertos
  // Convenção de planta: móveis de piso cheios; móveis suspensos (aéreos etc.) tracejados por cima.
  const suspenso = (m) => (m.elevacao ?? 0) >= 1.0;
  const defDe = (m) => catalogo?.modulos?.[m.tipo] ?? {};
  // De baixo para cima: tapetes, móveis, o que está em cima deles e os suspensos. O forno fica dentro da torre.
  const camada = (m) => (defDe(m).passa === true ? 0 : defDe(m).apoia ? 2 : suspenso(m) ? 3 : 1);
  const ordem = (comodo.moveis ?? []).filter((m) => !defDe(m).embute).sort((a, b) => camada(a) - camada(b));
  const ocupado = []; // caixas já rotuladas, para não escrever um rótulo por cima de outro
  const sobrepoe = (a, b) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6;
  let temSuspenso = false;
  for (const m of ordem) {
    const c = caixaPlanta(m, comodo);
    const x = px(c.x0);
    const y = pz(c.z0);
    const w = (c.x1 - c.x0) * s;
    const h = (c.z1 - c.z0) * s;
    const marcado = destaque != null && m.id === destaque;
    const alto = suspenso(m) && !defDe(m).apoia;
    const planejado = (defDe(m).grupo ?? 'planejado') === 'planejado';
    if (alto) temSuspenso = true;
    const traco = alto ? ` stroke-dasharray="${n2(fs * 0.5)} ${n2(fs * 0.35)}"` : '';
    const preenche = marcado ? '#f6c98f' : alto || defDe(m).passa === true ? 'none' : planejado ? COR.movel : COR.outro;
    partes.push(`<rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" fill="${preenche}" stroke="${marcado ? COR.destaque : COR.movelBorda}" stroke-width="${marcado ? 3 : 1.2}"${traco}/>`);
    const nome = catalogo?.modulos?.[m.tipo]?.nome ?? m.tipo;
    const livre = defDe(m).passa !== true && !defDe(m).apoia && !ocupado.some((o) => sobrepoe(o, c));
    // Módulo fino demais (ex.: painel) ou debaixo de outro rótulo: a cadeia de cotas já mostra a largura.
    const fundo = planejado ? COR.movel : COR.outro;
    if (livre && Math.min(w, h) >= fs * 1.2) {
      ocupado.push(c);
      const cabeNome = w >= nome.length * fs * 0.55;
      if (cabeNome && h >= fs * 2.6) {
        rotulos.push(texto(x + w / 2, y + h / 2 - fs * 0.6, nome, fs * 0.85, { halo: fundo }));
        rotulos.push(texto(x + w / 2, y + h / 2 + fs * 0.6, cm(m.largura), fs * 0.85, { peso: 'bold', halo: fundo }));
      } else if (!planejado) {
        // eletros e mobília: o que é interessa mais que a medida
        const curto = nome.split(' ')[0];
        const tam = Math.min(fs * 0.8, (w * 1.7) / curto.length);
        if (tam >= fs * 0.55) rotulos.push(texto(x + w / 2, y + h / 2, curto, tam, { halo: fundo }));
      } else {
        rotulos.push(texto(x + w / 2, y + h / 2, cm(m.largura), fs * 0.85, { peso: 'bold', halo: fundo }));
      }
    }
    const faixa = m.parede === 0 || m.parede === 2 ? [c.x0, c.x1] : m.parede === 1 || m.parede === 3 ? [c.z0, c.z1] : null;
    // Mesma faixa repetida (aéreo em cima do balcão) aparece uma vez só na cadeia de cotas.
    if (faixa && planejado && !cadeias[m.parede].some(([a, b]) => Math.abs(a - faixa[0]) < 0.005 && Math.abs(b - faixa[1]) < 0.005)) cadeias[m.parede].push(faixa);
  }
  if (temSuspenso) rotulos.push(texto(larg - fs, titulo / 2 + fs * 0.4, 'Tracejado: móvel suspenso', fs * 0.8, { ancora: 'end', cor: COR.cota }));

  // Paredes (grossas, por fora do piso) e vãos por cima.
  partes.push(`<rect x="${n2(px(0) - esp / 2)}" y="${n2(pz(0) - esp / 2)}" width="${n2(W * s + esp)}" height="${n2(D * s + esp)}" fill="none" stroke="${COR.parede}" stroke-width="${n2(esp)}"/>`);
  partes.push(...vaos, ...rotulos);

  // Cotas: linha com marcas nas pontas e valor ao centro.
  const cota = (a, b, nivel, vertical, valor, { peso = 'normal', lado = 1 } = {}) => {
    const marca = fs * 0.4;
    const p = (t) => (vertical ? [nivel, t] : [t, nivel]);
    const [x1, y1] = p(a);
    const [x2, y2] = p(b);
    const tick = (X, Y) => (vertical
      ? `M${n2(X - marca)} ${n2(Y)}L${n2(X + marca)} ${n2(Y)}`
      : `M${n2(X)} ${n2(Y - marca)}L${n2(X)} ${n2(Y + marca)}`);
    const linha = `<path d="M${n2(x1)} ${n2(y1)}L${n2(x2)} ${n2(y2)}${tick(x1, y1)}${tick(x2, y2)}" stroke="${COR.cota}" stroke-width="1" fill="none"/>`;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const t = vertical
      ? texto(mx - lado * fs * 0.9, my, valor, fs * 0.9, { cor: COR.cota, peso, rot: -90 })
      : texto(mx, my - lado * fs * 0.9, valor, fs * 0.9, { cor: COR.cota, peso });
    return linha + t;
  };

  const nivelCadeia = fs * 1.8 + esp / 2;
  const nivelTotal = fs * 4.2 + esp / 2;
  const nivelNome = fs * 6.3 + esp / 2;

  // Cadeia de módulos por parede (lado de fora).
  cadeias.forEach((lista, parede) => {
    if (!lista.length) return;
    const ordenados = lista.slice().sort((u, v) => u[0] - v[0]);
    const nivel = [pz(0) - nivelCadeia, px(W) + nivelCadeia, pz(D) + nivelCadeia, px(0) - nivelCadeia][parede];
    const vertical = parede === 1 || parede === 3;
    const eixo = vertical ? pz : px;
    const lado = parede === 0 || parede === 3 ? 1 : -1; // texto para o lado de fora da cota
    const dir = vertical ? -lado : lado;
    for (const [a, b] of ordenados) partes.push(cota(eixo(a), eixo(b), nivel, vertical, cm(b - a), { lado: dir }));
  });

  // Cotas gerais nos quatro lados e nome da parede.
  const geral = [
    [px(0), px(W), pz(0) - nivelTotal, false, cm(W), 1],
    [pz(0), pz(D), px(W) + nivelTotal, true, cm(D), -1],
    [px(0), px(W), pz(D) + nivelTotal, false, cm(W), -1],
    [pz(0), pz(D), px(0) - nivelTotal, true, cm(D), 1],
  ];
  geral.forEach(([a, b, nivel, vertical, valor, lado]) => {
    partes.push(cota(a, b, nivel, vertical, valor, { peso: 'bold', lado: vertical ? -lado : lado }));
  });
  const rot = (i) => `Parede ${i + 1} — ${NOMES_PAREDE[i]}`;
  partes.push(texto(px(W / 2), pz(0) - nivelNome, rot(0), fs, { peso: 'bold' }));
  if (!compacta) partes.push(texto(px(W) + nivelNome, pz(D / 2), rot(1), fs, { peso: 'bold', rot: 90 }));
  partes.push(texto(px(W / 2), pz(D) + nivelNome, rot(2), fs, { peso: 'bold' }));
  if (!compacta) partes.push(texto(px(0) - nivelNome, pz(D / 2), rot(3), fs, { peso: 'bold', rot: -90 }));
  else partes.push(texto(larg / 2, pz(D) + nivelNome + fs * 1.3, 'Parede 2 à direita · Parede 4 à esquerda', fs * 0.8, { cor: COR.cota }));

  const wTxt = n2(larg);
  const hTxt = n2(alturaTotal);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wTxt} ${hTxt}" width="${wTxt}" height="${hTxt}" role="img" aria-label="${esc(`Planta de ${comodo.nome}`)}">${partes.join('')}</svg>`;
}
