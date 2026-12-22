// Geometria 3D paramétrica do "Monte seu projeto", gerada a partir do modelo (modelo.js).
// Não importa o Three.js: recebe THREE por parâmetro (roda no navegador e no Node).
// Sem DOM: as texturas (texturaMadeira, em textura.js) são aplicadas depois pela cena.
//
// Eixos: Y para cima; o cômodo ocupa x 0..largura, z 0..profundidade, parede 0 em z = 0.
// Cada móvel é montado em coordenadas locais: x 0..largura, y 0..altura, z 0..profundidade,
// com o fundo em z = 0 e a frente em z = profundidade; posicionarMovel leva para o cômodo.
//
// Peças animáveis seguem as regras de explorar3d.js:
// - porta_<n>: grupo com pivô na dobradiça; userData.abre (esquerda|direita|cima|baixo) e
//   userData.angulo em graus. Basculante também é porta (abre cima ou baixo).
// - gaveta_<n>: grupo que desliza para +z local; userData.curso em metros.
// - puxador_<n>: filho da porta/gaveta, rente à face da frente (perfil embutido, não altera a caixa).

import { caixaPlanta } from './modelo.js';
import { rodapeDe } from './frentes.js';
import { desenharItem, materiaisDosItens, temDesenho } from './aparelhos.js';

const E = 0.018; // espessura do MDF da caixa
const F = 0.018; // espessura das frentes
const FUNDO = 0.006; // chapa do fundo
const FOLGA = 0.003; // folga entre frentes
const TAMPO = 0.03; // espessura da bancada sobre o móvel
const RECUO_RODAPE = 0.05;
const ANGULO_PORTA = 100;
const ANGULO_BASCULANTE = 80;
const PAREDE_ESP = 0.1;
const PAREDE_FRENTE_ALT = 0.3; // parede da frente baixa para a câmera enxergar o interior

export function criarMateriais(THREE) {
  const mat = (nome, props) => Object.assign(new THREE.MeshStandardMaterial(props), { name: nome });
  return {
    MDF: mat('MDF', { color: '#d2b994', roughness: 0.6 }),
    MDF_Interno: mat('MDF_Interno', { color: '#ece7dc', roughness: 0.7 }),
    Puxador: mat('Puxador', { color: '#b7bbbf', metalness: 0.9, roughness: 0.35 }),
    Bancada: mat('Bancada', { color: '#e8e6e1', roughness: 0.3 }),
    Parede: mat('Parede', { color: '#f3f1ec', roughness: 0.95 }),
    Piso: mat('Piso', { color: '#cfc6b8', roughness: 0.85 }),
    LED: mat('LED', { color: '#fff3d6', emissive: '#ffcf8a', emissiveIntensity: 1 }),
    Obstaculo: mat('Obstaculo', { color: '#9aa3ab', roughness: 0.8, transparent: true, opacity: 0.6 }),
    ...materiaisDosItens(THREE),
  };
}

// Caixa com canto mínimo (x0, y0, z0) e medidas (lx, ly, lz).
function caixa(THREE, nome, material, x0, y0, z0, lx, ly, lz) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(lx, ly, lz), material);
  m.name = nome;
  m.position.set(x0 + lx / 2, y0 + ly / 2, z0 + lz / 2);
  return m;
}

// Chapa horizontal com recortes para as cubas (`furos` em medidas locais: x0, x1, z0, z1).
function chapa(THREE, nome, material, x0, y0, z0, lx, ly, lz, furos) {
  const dentro = furos.map((f) => ({
    x0: Math.max(x0 + 0.005, f.x0), x1: Math.min(x0 + lx - 0.005, f.x1), z0: Math.max(z0 + 0.005, f.z0), z1: Math.min(z0 + lz - 0.005, f.z1),
  })).filter((f) => f.x1 > f.x0 && f.z1 > f.z0);
  if (!dentro.length) return caixa(THREE, nome, material, x0, y0, z0, lx, ly, lz);
  const ret = (Tipo, a, b, c, d) => {
    const s = new Tipo();
    s.moveTo(a, -c); s.lineTo(b, -c); s.lineTo(b, -d); s.lineTo(a, -d); s.closePath();
    return s;
  };
  const forma = ret(THREE.Shape, x0, x0 + lx, z0, z0 + lz);
  dentro.forEach((f) => forma.holes.push(ret(THREE.Path, f.x0, f.x1, f.z0, f.z1)));
  const geo = new THREE.ExtrudeGeometry(forma, { depth: ly, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, material);
  m.name = nome;
  m.position.y = y0;
  return m;
}

export function construirMovel(THREE, movel, materiais, catalogo, furos = []) {
  const def = catalogo.modulos[movel.tipo];
  const g = new THREE.Group();
  g.name = `movel_${movel.id}`;
  g.userData.movelId = movel.id;
  const { largura: w, altura: h, profundidade: d } = movel;

  if (temDesenho(movel.tipo)) {
    desenharItem(THREE, g, movel, materiais);
    return g;
  }

  // Painel e bancada: peça maciça única
  if (!movel.colunas.length) {
    const mat = movel.tipo === 'bancada' ? materiais.Bancada : materiais.MDF;
    g.add(chapa(THREE, movel.tipo, mat, 0, 0, 0, w, h, d, furos));
    return g;
  }

  const r = rodapeDe(movel, def);
  const topoY = movel.tampo ? h - TAMPO : h;
  const dc = d - F; // profundidade da caixa (as frentes ficam à frente dela)
  const M = materiais.MDF;
  const MI = materiais.MDF_Interno;

  if (movel.tampo) g.add(chapa(THREE, 'tampo', materiais.Bancada, 0, topoY, 0, w, TAMPO, d, furos));
  if (r > 0) g.add(caixa(THREE, 'rodape', M, E, 0, 0, w - 2 * E, r, dc - RECUO_RODAPE));

  // Caixa
  g.add(caixa(THREE, 'lateral_esq', M, 0, r, 0, E, topoY - r, dc));
  g.add(caixa(THREE, 'lateral_dir', M, w - E, r, 0, E, topoY - r, dc));
  g.add(caixa(THREE, 'base', MI, E, r, 0, w - 2 * E, E, dc));
  g.add(chapa(THREE, 'topo', MI, E, topoY - E, 0, w - 2 * E, E, dc, furos));
  g.add(caixa(THREE, 'fundo', MI, E, r + E, 0, w - 2 * E, topoY - r - 2 * E, FUNDO));

  const cont = { porta: 0, gaveta: 0, puxador: 0, prateleira: 0 };
  const comPuxador = movel.puxador && movel.puxador !== 'push';
  const alturaUtil = topoY - r;
  let cx = 0;

  movel.colunas.forEach((col, ci) => {
    const cw = col.largura * w;
    const x0 = cx;
    const x1 = cx + cw;
    cx = x1;
    // Divisória entre colunas
    if (ci > 0) {
      // embaixo da cuba a divisória é mais baixa, para não atravessar o bojo
      const cuba = furos.some((f) => x0 > f.x0 - E && x0 < f.x1 + E) ? 0.2 : 0;
      g.add(caixa(THREE, `divisoria_${ci}`, MI, x0 - E / 2, r + E, FUNDO, E, Math.max(E, alturaUtil - 2 * E - cuba), dc - FUNDO));
    }
    const ix0 = ci === 0 ? E : x0 + E / 2; // vão interno da coluna
    const ix1 = ci === movel.colunas.length - 1 ? w - E : x1 - E / 2;

    let y = r;
    col.frentes.forEach((fr, fi) => {
      const fh = fr.altura * alturaUtil;
      const fy0 = y;
      y += fh;
      const fx0 = x0 + FOLGA / 2;
      const fw = cw - FOLGA;
      const fhh = fh - FOLGA;
      const fyy = fy0 + FOLGA / 2;

      if (fr.tipo === 'nicho') {
        // piso e teto do vão, quando há porta ou gaveta em cima ou embaixo dele
        const outra = (k) => col.frentes[k] && (col.frentes[k].tipo !== 'nicho' || k > fi);
        if (outra(fi - 1)) g.add(caixa(THREE, `vao_${ci}_${fi}_piso`, MI, ix0, fy0 - E, FUNDO, ix1 - ix0, E, dc - FUNDO));
        if (outra(fi + 1)) g.add(caixa(THREE, `vao_${ci}_${fi}_teto`, MI, ix0, fy0 + fh, FUNDO, ix1 - ix0, E, dc - FUNDO));
        return;
      }

      if (fr.tipo === 'gaveta') {
        cont.gaveta += 1;
        const n = cont.gaveta;
        const gv = new THREE.Group();
        gv.name = `gaveta_${n}`;
        gv.userData.curso = d * 0.75;
        gv.add(caixa(THREE, `gaveta_${n}_frente`, M, fx0, fyy, dc, fw, fhh, F));
        // Caixa interna da gaveta
        const bx0 = ix0 + 0.013;
        const bw = ix1 - ix0 - 0.026;
        const bz0 = FUNDO + 0.02;
        const bd = dc - bz0;
        const by0 = fy0 + 0.02;
        const bh = Math.max(0.04, fh - 0.06);
        gv.add(caixa(THREE, `gaveta_${n}_fundo`, MI, bx0, by0, bz0, bw, 0.012, bd));
        gv.add(caixa(THREE, `gaveta_${n}_lado_esq`, MI, bx0, by0, bz0, 0.012, bh, bd));
        gv.add(caixa(THREE, `gaveta_${n}_lado_dir`, MI, bx0 + bw - 0.012, by0, bz0, 0.012, bh, bd));
        gv.add(caixa(THREE, `gaveta_${n}_traseira`, MI, bx0, by0, bz0, bw, bh, 0.012));
        if (comPuxador) {
          cont.puxador += 1;
          const pl = Math.min(0.3, fw * 0.5);
          gv.add(caixa(THREE, `puxador_${cont.puxador}`, materiais.Puxador, fx0 + (fw - pl) / 2, fyy + fhh - 0.04, d - 0.015, pl, 0.012, 0.015));
        }
        g.add(gv);
        return;
      }

      // Porta ou basculante: grupo com pivô na dobradiça
      cont.porta += 1;
      const n = cont.porta;
      const abre = fr.abre ?? (fr.tipo === 'basculante' ? 'cima' : 'esquerda');
      const pivo = new THREE.Group();
      pivo.name = `porta_${n}`;
      pivo.userData.abre = abre;
      pivo.userData.angulo = abre === 'cima' || abre === 'baixo' ? ANGULO_BASCULANTE : ANGULO_PORTA;
      let px = fx0;
      let py = fyy;
      if (abre === 'direita') px = fx0 + fw;
      if (abre === 'cima') py = fyy + fhh;
      pivo.position.set(px, py, dc);
      // Folha em coordenadas relativas ao pivô
      pivo.add(caixa(THREE, `porta_${n}_folha`, M, fx0 - px, fyy - py, 0, fw, fhh, F));
      if (comPuxador) {
        cont.puxador += 1;
        let pux;
        if (abre === 'esquerda' || abre === 'direita') {
          const pl = Math.min(0.2, fhh * 0.4);
          const xp = abre === 'esquerda' ? fx0 + fw - 0.04 : fx0 + 0.028;
          // Em balcões o puxador fica no alto da porta; nos demais, no meio
          const yp = movel.elevacao <= 1e-6 && topoY < 1.2 ? fyy + fhh - pl - 0.03 : fyy + (fhh - pl) / 2;
          pux = caixa(THREE, `puxador_${cont.puxador}`, materiais.Puxador, xp - px, yp - py, F - 0.015, 0.012, pl, 0.015);
        } else {
          const pl = Math.min(0.3, fw * 0.5);
          const yp = abre === 'cima' ? fyy + 0.028 : fyy + fhh - 0.04;
          pux = caixa(THREE, `puxador_${cont.puxador}`, materiais.Puxador, fx0 + (fw - pl) / 2 - px, yp - py, F - 0.015, pl, 0.012, 0.015);
        }
        pivo.add(pux);
      }
      g.add(pivo);

      // Prateleira no meio do vão de cada porta lateral
      if (fr.tipo === 'porta') {
        cont.prateleira += 1;
        const ys = fy0 + fh / 2 - E / 2;
        g.add(caixa(THREE, `prateleira_${cont.prateleira}`, MI, ix0, ys, FUNDO, ix1 - ix0, E, dc - FUNDO - 0.02));
      }
    });
  });
  return g;
}

export function construirComodo(THREE, comodo, materiais) {
  const g = new THREE.Group();
  g.name = `comodo_${comodo.id}`;
  const { largura: L, profundidade: P, altura: H } = comodo;
  const t = PAREDE_ESP;

  const piso = new THREE.Mesh(new THREE.PlaneGeometry(L, P), materiais.Piso);
  piso.name = 'piso';
  piso.rotation.x = -Math.PI / 2;
  piso.position.set(L / 2, 0, P / 2);
  g.add(piso);

  // Paredes por fora do cômodo: a face interna coincide com o limite do piso
  g.add(caixa(THREE, 'parede_0', materiais.Parede, -t, 0, -t, L + 2 * t, H, t));
  g.add(caixa(THREE, 'parede_1', materiais.Parede, L, 0, 0, t, H, P));
  g.add(caixa(THREE, 'parede_2', materiais.Parede, -t, 0, P, L + 2 * t, PAREDE_FRENTE_ALT, t));
  g.add(caixa(THREE, 'parede_3', materiais.Parede, -t, 0, 0, t, H, P));

  (comodo.obstaculos ?? []).forEach((o, i) => {
    const m = caixa(THREE, `obstaculo_${i}`, materiais.Obstaculo, o.x, o.elevacao ?? 0, o.y, o.largura, o.altura, o.profundidade);
    m.userData.obstaculo = i;
    g.add(m);
  });
  return g;
}

// Leva o móvel ao cômodo. A rotação em Y é -rotacao (graus): a frente (+z local) aponta para
// dentro do cômodo em cada parede. A origem local (canto fundo-esquerdo) vai ao canto da caixa
// em planta que corresponde à rotação, de modo que a caixa 3D coincide com caixaPlanta.
export function posicionarMovel(group, movel, comodo) {
  const c = caixaPlanta(movel, comodo);
  const rot = movel.parede === null || movel.parede === undefined ? (movel.rotacao ?? 0) : movel.parede * 90;
  const canto = {
    0: [c.x0, c.z0],
    90: [c.x1, c.z0],
    180: [c.x1, c.z1],
    270: [c.x0, c.z1],
  }[((rot % 360) + 360) % 360] ?? [c.x0, c.z0];
  group.position.set(canto[0], movel.elevacao ?? 0, canto[1]);
  group.rotation.set(0, (-rot * Math.PI) / 180, 0);
  return group;
}
