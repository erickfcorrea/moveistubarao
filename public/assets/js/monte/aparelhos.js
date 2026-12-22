// Eletros, louças, camas, sofás, mesas e acessórios do "Monte seu projeto", desenhados na hora com
// as medidas escolhidas. Recebe THREE por parâmetro, como geometria.js, e usa os mesmos eixos:
// x 0..largura, y 0..altura, z 0..profundidade, com o fundo em z = 0 e a frente em z = profundidade.
// Nada passa da caixa do item: é ela que o editor usa para encostar uma coisa na outra.

// Materiais próprios. Corpo, Tecido e Metal trocam de cor conforme a escolha da pessoa (cena.js).
export function materiaisDosItens(THREE) {
  const mat = (nome, props) => Object.assign(new THREE.MeshStandardMaterial(props), { name: nome });
  return {
    Corpo: mat('Corpo', { color: '#b9bdc1', metalness: 0.75, roughness: 0.36 }),
    Tecido: mat('Tecido', { color: '#8d9196', roughness: 0.95 }),
    Metal: mat('Metal', { color: '#1f2022', metalness: 0.3, roughness: 0.5 }),
    Cromado: mat('Cromado', { color: '#d9dde0', metalness: 1, roughness: 0.16 }),
    Inox: mat('Inox', { side: THREE.DoubleSide, color: '#b4b8bc', metalness: 0.85, roughness: 0.34 }),
    Preto: mat('Preto', { color: '#17181a', roughness: 0.5 }),
    VidroPreto: mat('VidroPreto', { color: '#0b0c0e', metalness: 0.2, roughness: 0.08 }),
    Vidro: mat('Vidro', { color: '#dcefee', roughness: 0.05, transparent: true, opacity: 0.24, depthWrite: false }),
    Espelho: mat('Espelho', { color: '#e8eef0', metalness: 1, roughness: 0.03 }),
    Louca: mat('Louca', { side: THREE.DoubleSide, color: '#fbfbf9', roughness: 0.14 }),
    Branco: mat('Branco', { color: '#f6f5f1', roughness: 0.6 }),
    Lencol: mat('Lencol', { color: '#fbf9f4', roughness: 0.95 }),
    Cinza: mat('Cinza', { color: '#a9adb0', roughness: 0.6 }),
    Marca: mat('Marca', { color: '#3c4044', roughness: 0.6 }),
    Folha: mat('Folha', { color: '#4d7a44', roughness: 0.8, side: THREE.DoubleSide }),
    Terra: mat('Terra', { color: '#4b382a', roughness: 1 }),
    Cupula: mat('Cupula', { color: '#fff1d2', emissive: '#ffca7a', emissiveIntensity: 0.55, roughness: 0.9 }),
    Agua: mat('Agua', { color: '#a9d3dc', roughness: 0.05, transparent: true, opacity: 0.6 }),
  };
}

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const PI = Math.PI;

// Formas básicas, sempre por canto mínimo e medidas (blocos) ou por centro da base (cilindros).
function formas(THREE, M, g) {
  const por = (geo, mat, nome) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = nome;
    g.add(m);
    return m;
  };
  // Bloco com cantos arredondados. `eixo`: direção em que a peça é "extrudada" (cantos maiores no
  // plano dos outros dois); `b`: arredondado das bordas.
  function bloco(mat, x, y, z, lx, ly, lz, r = 0, eixo = 'z', b = null) {
    const menor = Math.min(lx, ly, lz);
    if (r <= 0.0005 || menor < 0.004) {
      const m = por(new THREE.BoxGeometry(lx, ly, lz), mat, 'bloco');
      m.position.set(x + lx / 2, y + ly / 2, z + lz / 2);
      return m;
    }
    const [a, h, c] = { z: [lx, ly, lz], y: [lx, lz, ly], x: [lz, ly, lx] }[eixo];
    const raio = Math.min(r, a / 2 - 0.0005, h / 2 - 0.0005);
    const borda = Math.min(b ?? raio * 0.7, raio * 0.95, c / 2 - 0.0005);
    const p = a / 2 - borda;
    const q = h / 2 - borda;
    const k = Math.max(0.0005, raio - borda);
    const s = new THREE.Shape();
    s.moveTo(-p + k, -q);
    s.lineTo(p - k, -q); s.absarc(p - k, -q + k, k, -PI / 2, 0, false);
    s.lineTo(p, q - k); s.absarc(p - k, q - k, k, 0, PI / 2, false);
    s.lineTo(-p + k, q); s.absarc(-p + k, q - k, k, PI / 2, PI, false);
    s.lineTo(-p, -q + k); s.absarc(-p + k, -q + k, k, PI, PI * 1.5, false);
    const geo = new THREE.ExtrudeGeometry(s, { depth: c - 2 * borda, bevelEnabled: true, bevelSize: borda, bevelThickness: borda, bevelSegments: 3, curveSegments: 5 });
    geo.translate(0, 0, borda - c / 2);
    if (eixo === 'y') geo.rotateX(-PI / 2);
    if (eixo === 'x') geo.rotateY(PI / 2);
    const m = por(geo, mat, 'bloco');
    m.position.set(x + lx / 2, y + ly / 2, z + lz / 2);
    return m;
  }
  // Cilindro ou cone: centro da ponta inicial, comprimento no eixo
  function cil(mat, x, y, z, r, c, eixo = 'y', r2 = r, n = 24) {
    const geo = new THREE.CylinderGeometry(r2, r, c, n);
    if (eixo === 'x') geo.rotateZ(-PI / 2);
    if (eixo === 'z') geo.rotateX(PI / 2);
    const m = por(geo, mat, 'cilindro');
    m.position.set(x + (eixo === 'x' ? c / 2 : 0), y + (eixo === 'y' ? c / 2 : 0), z + (eixo === 'z' ? c / 2 : 0));
    return m;
  }
  // Perfil [raio, altura] girado em volta do eixo vertical; sx e sz deixam oval
  function torno(mat, x, y, z, pontos, sx = 1, sz = 1, n = 28) {
    const m = por(new THREE.LatheGeometry(pontos.map(([r, h]) => new THREE.Vector2(r, h)), n), mat, 'torno');
    m.position.set(x, y, z);
    m.scale.set(sx, 1, sz);
    return m;
  }
  function tubo(mat, pontos, r, n = 24, reto = false) {
    const v = pontos.map((p) => new THREE.Vector3(...p));
    let curva;
    if (reto) {
      curva = new THREE.CurvePath();
      for (let i = 1; i < v.length; i += 1) curva.add(new THREE.LineCurve3(v[i - 1], v[i]));
    } else curva = new THREE.CatmullRomCurve3(v, false, 'centripetal');
    return por(new THREE.TubeGeometry(curva, n, r, 8, false), mat, 'tubo');
  }
  const barra = (mat, a, b, r) => tubo(mat, [a, b], r, 1, true);
  function argola(mat, x, y, z, r, t, eixo = 'z', n = 32) {
    const geo = new THREE.TorusGeometry(r, t, 8, n);
    if (eixo === 'y') geo.rotateX(PI / 2);
    if (eixo === 'x') geo.rotateY(PI / 2);
    const m = por(geo, mat, 'argola');
    m.position.set(x, y, z);
    return m;
  }
  // Bojo aberto em cima (cuba, tanque, banheira): borda, paredes inclinadas e fundo com ralo
  function bojo(mat, x, y, z, lx, ly, lz, { r = 0.05, borda = 0.02, fundo = 0.8 } = {}) {
    const contorno = (a, c, k) => {
      const pts = [];
      const raio = Math.min(k, a / 2 - 0.001, c / 2 - 0.001);
      [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sz, q]) => {
        for (let i = 0; i <= 6; i += 1) {
          const t = (q + i / 6) * (PI / 2);
          pts.push([sx * (a / 2 - raio) + raio * Math.cos(t), sz * (c / 2 - raio) + raio * Math.sin(t)]);
        }
      });
      return pts;
    };
    const aneis = [
      [contorno(lx, lz, r), -Math.min(0.012, ly * 0.2)], [contorno(lx, lz, r), 0],
      [contorno(lx - 2 * borda, lz - 2 * borda, r * 0.8), 0],
      [contorno((lx - 2 * borda) * (0.5 + fundo / 2), (lz - 2 * borda) * (0.5 + fundo / 2), r), -ly * 0.75],
      [contorno((lx - 2 * borda) * fundo, (lz - 2 * borda) * fundo, r), -ly + 0.004],
    ];
    const pos = [];
    const idx = [];
    aneis.forEach(([c, h]) => c.forEach(([a, b]) => pos.push(a, h, b)));
    const n = aneis[0][0].length;
    for (let k = 0; k < aneis.length - 1; k += 1) {
      for (let i = 0; i < n; i += 1) {
        const j = (i + 1) % n;
        const [a, b, c, d] = [k * n + i, k * n + j, (k + 1) * n + i, (k + 1) * n + j];
        idx.push(a, c, b, b, c, d);
      }
    }
    const centro = pos.length / 3;
    pos.push(0, -ly + 0.002, 0);
    const u = (aneis.length - 1) * n;
    for (let i = 0; i < n; i += 1) idx.push(u + i, centro, u + ((i + 1) % n));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const liso = geo.toNonIndexed();
    liso.computeVertexNormals();
    liso.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((liso.attributes.position.count) * 2), 2));
    const m = por(liso, mat, 'bojo');
    m.position.set(x + lx / 2, y + ly, z + lz / 2);
    cil(M.Cromado, x + lx / 2, y + 0.003, z + lz / 2, Math.min(0.028, lx * 0.08), 0.004);
    return m;
  }
  // Torneira alta em arco: base em (x, y, z), bico para a frente (+z)
  function torneira(x, y, z, h, alcance, r = 0.011) {
    cil(M.Cromado, x, y, z, r * 2.1, 0.012);
    const a = Math.min(alcance / 2, h * 0.45);
    const pts = [[x, y, z], [x, y + h - r - a, z]];
    for (let i = 1; i <= 8; i += 1) { const t = (i / 8) * PI; pts.push([x, y + h - r - a + Math.sin(t) * a, z + a - Math.cos(t) * a]); }
    pts.push([x, y + h - r - a - Math.min(0.05, h * 0.2), z + 2 * a]);
    tubo(M.Cromado, pts, r, 40);
    barra(M.Cromado, [x + r, y + h * 0.22, z], [x + r + 0.045, y + h * 0.3, z], r * 0.55);
  }
  return { por, bloco, cil, torno, tubo, barra, argola, bojo, torneira };
}

// Puxador em barra: vertical (y) ou horizontal (x), com os dois apoios
function puxador(f, mat, x, y, z, c, eixo = 'y', sai = 0.03) {
  const r = 0.009;
  f.cil(mat, x, y, z + sai - r, r, c, eixo, r, 12);
  const p = c * 0.12;
  for (const t of [p, c - p]) f.cil(mat, x + (eixo === 'x' ? t : 0), y + (eixo === 'y' ? t : 0), z, r * 0.8, sai - r, 'z', r * 0.8, 10);
}

const pes = (f, mat, w, d, h, r, m = 0.04, r2 = r) => {
  for (const x of [m, w - m]) for (const z of [m, d - m]) f.cil(mat, x, 0, z, r, h, 'y', r2, 14);
};

function bocas(f, M, w, d, y, x0 = 0, z0 = 0) {
  const n = w >= 0.68 ? 5 : w >= 0.42 ? 4 : 2;
  const pos = n === 2 ? [[0.5, 0.27], [0.5, 0.73]] : [[0.26, 0.27], [0.74, 0.27], [0.26, 0.73], [0.74, 0.73]];
  if (n === 5) pos.push([0.5, 0.5]);
  pos.forEach(([a, b], i) => {
    const x = x0 + w * a;
    const z = z0 + d * b;
    const r = i === 4 ? 0.052 : i % 3 === 0 ? 0.034 : 0.042;
    f.cil(M.Inox, x, y, z, r * 1.15, 0.007);
    f.cil(M.Preto, x, y + 0.007, z, r, 0.008, 'y', r * 0.92);
    // trempe: cruz com quatro pés
    const L = Math.min(w * (n === 5 ? 0.15 : 0.2), d * 0.21, 0.12);
    f.bloco(M.Preto, x - L, y + 0.024, z - 0.005, 2 * L, 0.01, 0.01);
    f.bloco(M.Preto, x - 0.005, y + 0.024, z - L, 0.01, 0.01, 2 * L);
    for (const [sx, sz] of [[-L, -0.005], [L - 0.01, -0.005], [-0.005, -L], [-0.005, L - 0.01]]) f.bloco(M.Preto, x + sx, y, z + sz, 0.01, 0.026, 0.01);
  });
}

function fogao(f, M, w, h, d, embutir) {
  const topo = h - 0.036;
  const pe = 0.07;
  const corpo = d - 0.05;
  // o de embutir fica entre balcões, com rodapé recuado no lugar dos pés
  if (embutir) f.bloco(M.Preto, 0.01, 0, 0.02, w - 0.02, pe + 0.01, corpo - 0.07);
  else for (const x of [0.04, w - 0.04]) for (const z of [0.05, corpo - 0.05]) f.cil(M.Preto, x, 0, z, 0.018, pe + 0.01);
  f.bloco(M.Corpo, 0, pe, 0, w, topo - pe - 0.012, corpo, 0.006);
  f.bloco(M.Inox, 0, topo - 0.014, 0, w, 0.014, d - 0.012, 0.006, 'y');
  bocas(f, M, w - 0.04, corpo - 0.06, topo, 0.02, 0.04);
  // painel de botões
  f.bloco(M.Corpo, 0.002, topo - 0.115, corpo, w - 0.004, 0.095, 0.02, 0.005);
  const n = w >= 0.68 ? 6 : 5;
  for (let i = 0; i < n; i += 1) {
    const x = (w * (i + 0.75)) / (n + 0.5);
    f.cil(M.Preto, x, topo - 0.068, corpo + 0.02, 0.02, 0.022, 'z', 0.017);
    f.bloco(M.Branco, x - 0.0015, topo - 0.066, corpo + 0.042, 0.003, 0.014, 0.001);
  }
  // porta do forno com vidro e gaveta
  const base = pe + 0.09;
  const ph = topo - 0.125 - base;
  f.bloco(M.Corpo, 0.004, base, corpo, w - 0.008, ph, 0.018, 0.006);
  f.bloco(M.VidroPreto, w * 0.13, base + ph * 0.16, corpo + 0.018, w * 0.74, ph * 0.56, 0.003, 0.0015);
  puxador(f, M.Inox, w * 0.12, base + ph - 0.045, corpo + 0.018, w * 0.76, 'x', 0.031);
  f.bloco(M.Corpo, 0.004, pe + 0.004, corpo, w - 0.008, 0.08, 0.018, 0.006);
}

function forno(f, M, w, h, d, micro) {
  f.bloco(M.Cinza, 0.02, 0.012, 0, w - 0.04, h - 0.024, d - 0.05);
  const z = d - 0.05;
  f.bloco(M.Corpo, 0, 0, z, w, h, 0.02, 0.004);
  if (micro) {
    f.bloco(M.VidroPreto, 0.02, 0.045, z + 0.02, w * 0.72, h - 0.09, 0.006, 0.002);
    f.bloco(M.VidroPreto, w * 0.77, 0.045, z + 0.02, w * 0.2, h - 0.09, 0.006, 0.002);
    f.bloco(M.Agua, w * 0.8, h - 0.1, z + 0.026, w * 0.14, 0.03, 0.001);
    for (let i = 0; i < 9; i += 1) f.cil(M.Cinza, w * (0.82 + (i % 3) * 0.05), 0.08 + Math.floor(i / 3) * 0.045, z + 0.026, 0.008, 0.002, 'z', 0.008, 12);
    puxador(f, M.Inox, w * 0.735, 0.06, z + 0.02, h - 0.12, 'y', 0.03);
    return;
  }
  f.bloco(M.VidroPreto, 0.012, h - 0.115, z + 0.02, w - 0.024, 0.1, 0.005, 0.002);
  f.bloco(M.Agua, w / 2 - 0.045, h - 0.08, z + 0.025, 0.09, 0.03, 0.001);
  for (const x of [0.2, 0.8]) f.cil(M.Inox, w * x, h - 0.065, z + 0.025, 0.021, 0.02, 'z', 0.019);
  f.bloco(M.VidroPreto, 0.012, 0.015, z + 0.02, w - 0.024, h - 0.145, 0.007, 0.003);
  f.bloco(M.Marca, w * 0.17, h * 0.17, z + 0.027, w * 0.66, h * 0.36, 0.0008);
  puxador(f, M.Inox, w * 0.08, h - 0.175, z + 0.027, w * 0.84, 'x', 0.023);
}

function geladeira(f, M, w, h, d, tipo) {
  const z = d - 0.09;
  const esp = 0.055;
  const pe = 0.045;
  f.bloco(M.Marca, 0.02, 0, 0.03, w - 0.04, pe, z - 0.03);
  f.bloco(M.Corpo, 0, pe, 0, w, h - pe, z, 0.012, 'z', 0.004);
  const porta = (x, y, lw, lh, lado) => {
    f.bloco(M.Corpo, x, y, z + 0.004, lw, lh, esp, 0.014);
    const c = Math.min(0.55, lh * 0.55);
    const px = lado === 'e' ? x + 0.035 : x + lw - 0.035;
    puxador(f, M.Inox, px, tipo === 'duas' ? y + (lh - c) / 2 : y > h / 2 ? y + 0.06 : y + lh - c - 0.06, z + 0.004 + esp, c, 'y', 0.03);
  };
  const v = 0.004;
  if (tipo === 'duas') {
    const e = w * 0.43;
    porta(v, pe + v, e - v * 1.5, h - pe - 2 * v, 'd');
    porta(e + v, pe + v, w - e - 2 * v, h - pe - 2 * v, 'e');
    // água e gelo na porta
    f.bloco(M.VidroPreto, e * 0.24, h * 0.52, z + 0.004 + esp, e * 0.5, h * 0.19, 0.003, 0.0015);
    f.bloco(M.Marca, e * 0.3, h * 0.53, z + 0.007 + esp, e * 0.38, h * 0.1, 0.001);
    f.bloco(M.Agua, e * 0.36, h * 0.665, z + 0.007 + esp, e * 0.26, 0.03, 0.001);
  } else if (tipo === 'mini') {
    porta(v, pe + v, w - 2 * v, h - pe - 2 * v, 'd');
  } else {
    const corte = pe + (h - pe) * 0.68;
    porta(v, pe + v, w - 2 * v, corte - pe - 2 * v, 'd');
    porta(v, corte, w - 2 * v, h - corte - v, 'd');
    f.bloco(M.VidroPreto, w * 0.12, corte + (h - corte) * 0.42, z + 0.004 + esp, w * 0.2, 0.035, 0.002);
  }
}

function lavadora(f, M, w, h, d, seca) {
  const z = d - 0.045;
  f.bloco(M.Marca, 0.03, 0, 0.03, w - 0.06, 0.02, z - 0.06);
  f.bloco(M.Corpo, 0, 0.015, 0, w, h - 0.015, z, 0.014);
  f.bloco(M.VidroPreto, w * 0.03, h - 0.115, z - 0.002, w * 0.94, 0.09, 0.006, 0.0025);
  f.cil(M.Inox, w * 0.5, h - 0.07, z + 0.004, 0.03, 0.022, 'z', 0.027);
  f.bloco(M.Agua, w * 0.64, h - 0.086, z + 0.0045, w * 0.2, 0.032, 0.001);
  if (!seca) f.bloco(M.Corpo, w * 0.07, h - 0.1, z + 0.003, w * 0.27, 0.06, 0.006, 0.003);
  const y = (h - 0.115) * 0.52;
  const r = Math.min(w * 0.33, (h - 0.2) * 0.42);
  f.argola(M.Inox, w / 2, y, z + 0.008, r, 0.018);
  f.argola(M.Preto, w / 2, y, z + 0.006, r - 0.028, 0.016);
  const vidro = f.por(new f.THREE.SphereGeometry(1, 28, 14, 0, PI * 2, 0, PI / 2), M.VidroPreto, 'vidro');
  vidro.rotation.x = PI / 2;
  vidro.scale.set(r - 0.03, 0.028, r - 0.03);
  vidro.position.set(w / 2, y, z + 0.002);
  f.bloco(M.Inox, w / 2 + r - 0.012, y - 0.05, z + 0.02, 0.022, 0.1, 0.02, 0.008);
  if (!seca) f.bloco(M.Marca, w * 0.76, 0.05, z - 0.001, w * 0.16, 0.07, 0.002);
}

function cama(f, M, w, h, d) {
  const base = Math.min(0.34, h * 0.42);
  // cabeceira em gomos, base e colchão
  f.bloco(M.MDF, 0, 0, 0, w, h, 0.03, 0.006);
  const n = Math.max(2, Math.round(w / 0.32));
  const gy = base + 0.06;
  const gomo = (w - 0.04) / n;
  if (h - gy > 0.12) for (let i = 0; i < n; i += 1) f.bloco(M.Tecido, 0.02 + i * gomo + 0.003, gy, 0.026, gomo - 0.006, h - gy - 0.02, 0.055, 0.025);
  f.bloco(M.MDF, 0.03, 0.07, 0.03, w - 0.06, base - 0.07, d - 0.05, 0.01, 'y');
  pes(f, M.Preto, w, d, 0.075, 0.022, 0.12);
  const ct = Math.min(h - 0.12, base + 0.24);
  f.bloco(M.Lencol, 0.02, base, 0.08, w - 0.04, ct - base, d - 0.09, 0.06, 'y', 0.035);
  // edredom caindo dos lados, com a dobra do lençol
  const ini = 0.62;
  f.bloco(M.Tecido, 0, base + 0.05, ini, w, ct - base - 0.012, d - ini, 0.06, 'y', 0.035);
  f.bloco(M.Lencol, 0.002, base + 0.08, ini - 0.06, w - 0.004, ct - base - 0.034, 0.2, 0.03, 'x');
  const t = w > 1.15 ? 2 : 1;
  const lt = Math.min(0.68, (w - 0.12) / t);
  for (let i = 0; i < t; i += 1) {
    const x = (w * (i + 0.5)) / t - lt / 2;
    const a = f.bloco(M.Lencol, x + 0.01, ct - 0.015, 0.13, lt - 0.02, 0.12, 0.38, 0.09, 'y', 0.055);
    a.rotation.x = 0.16;
    if (t > 1) {
      const b = f.bloco(M.Tecido, x + 0.09, ct + 0.005, 0.33, lt - 0.18, 0.1, 0.28, 0.07, 'y', 0.045);
      b.rotation.x = 0.5;
    }
  }
}

function sofa(f, M, w, h, d, lugares, chaise = 0) {
  const pe = 0.07;
  const br = Math.min(0.2, w * 0.13);
  const ass = Math.min(0.43, h * 0.5);
  const enc = 0.2;
  const dc = chaise ? Math.min(0.95, d * 0.62) : d; // profundidade do corpo, sem a chaise
  const ha = Math.min(0.62, h * 0.74);
  for (const x of [0.07, w - 0.07]) for (const z of [0.07, dc - 0.07]) f.cil(M.Preto, x, 0, z, 0.018, pe + 0.02, 'y', 0.024, 12);
  f.bloco(M.Tecido, 0.01, pe, 0.01, w - 0.02, ass - pe - 0.13, dc - 0.03, 0.03);
  f.bloco(M.Tecido, 0, pe, 0, w, h - pe - 0.1, enc, 0.05);
  f.bloco(M.Tecido, 0, pe, 0, br, ha - pe, dc, 0.055, 'z', 0.04);
  if (!chaise) f.bloco(M.Tecido, w - br, pe, 0, br, ha - pe, dc, 0.055, 'z', 0.04);
  else f.bloco(M.Tecido, w - br, pe, 0, br, ha - pe, dc, 0.055, 'z', 0.04);
  const uw = w - 2 * br;
  const lu = uw / lugares;
  for (let i = 0; i < lugares; i += 1) {
    const x = br + i * lu;
    const longo = chaise && i === lugares - 1;
    f.bloco(M.Tecido, x + 0.004, ass - 0.14, enc - 0.03, lu - 0.008, 0.15, (longo ? d : dc) - enc + 0.03, 0.05, 'y', 0.045);
    const e = f.bloco(M.Tecido, x + 0.008, ass + 0.005, enc - 0.05, lu - 0.016, h - ass - 0.035, 0.18, 0.075, 'z', 0.065);
    e.rotation.x = -0.12;
    if (longo) {
      f.bloco(M.Tecido, x + 0.004, pe, dc - 0.06, lu - 0.008, ass - pe - 0.13, d - dc + 0.04, 0.03);
      for (const px of [x + 0.07, x + lu - 0.07]) f.cil(M.Preto, px, 0, d - 0.1, 0.018, pe + 0.02, 'y', 0.024, 12);
    }
  }
  if (lugares > 1) {
    const a = f.bloco(M.Lencol, br + 0.03, ass + 0.02, enc + 0.12, 0.36, 0.34, 0.11, 0.09, 'z', 0.05);
    a.rotation.x = -0.28;
  }
}

function cadeira(f, M, w, h, d) {
  const ass = Math.min(0.46, h * 0.54);
  const pe = (x, z, tx, tz) => f.barra(M.MDF, [x, 0.0, z], [tx, ass - 0.02, tz], 0.013);
  const m = 0.03;
  pe(m, m, 0.06, 0.08); pe(w - m, m, w - 0.06, 0.08); pe(m, d - m, 0.06, d - 0.08); pe(w - m, d - m, w - 0.06, d - 0.08);
  f.bloco(M.Tecido, 0.015, ass - 0.035, 0.03, w - 0.03, 0.06, d - 0.045, 0.07, 'y', 0.026);
  for (const x of [0.07, w - 0.07]) f.barra(M.MDF, [x, ass - 0.02, 0.07], [x, h * 0.72, 0.04], 0.012);
  const e = f.bloco(M.Tecido, 0.02, ass + 0.14, 0.022, w - 0.04, h - ass - 0.15, 0.045, 0.07, 'z', 0.02);
  e.rotation.x = -0.05;
}

function planta(f, M, w, h, d) {
  const r = Math.min(w, d) / 2;
  const cx = w / 2;
  const cz = d / 2;
  const hv = Math.min(0.42, h * 0.3);
  const rv = Math.min(r * 0.62, hv * 0.62);
  f.torno(M.Branco, cx, 0, cz, [[0, 0.002], [rv * 0.68, 0.002], [rv * 0.8, hv * 0.25], [rv, hv - 0.01], [rv, hv], [rv * 0.88, hv], [rv * 0.86, hv * 0.9]]);
  f.cil(M.Terra, cx, hv * 0.86, cz, rv * 0.86, 0.012);
  // folhas largas em volta do caule, cada uma arqueada
  const n = 15;
  for (let i = 0; i < n; i += 1) {
    const ang = i * 2.39996;
    const k = i / (n - 1);
    const sai = r * (0.97 - 0.5 * k);
    const y1 = hv + (h - hv) * (0.32 + 0.6 * k);
    const [c, s] = [Math.cos(ang), Math.sin(ang)];
    f.tubo(M.Folha, [[cx, hv * 0.88, cz], [cx + c * sai * 0.22, hv + (y1 - hv) * 0.6, cz + s * sai * 0.22], [cx + c * sai * 0.5, y1, cz + s * sai * 0.5]], 0.005, 10);
    const larg = Math.min(0.085, r * 0.34);
    const pos = [];
    const idx = [];
    const seg = 7;
    for (let j = 0; j <= seg; j += 1) {
      const t = j / seg;
      const raio = sai * (0.42 + 0.58 * t);
      const y = Math.min(h - 0.004, y1 + (h - hv) * (0.09 * Math.sin(t * PI * 0.8) - 0.17 * t * t));
      const lw = larg * Math.sin(PI * Math.min(1, 0.08 + t * 0.92)) * 0.95;
      // as pontas laterais nunca passam da caixa do vaso
      const lado = Math.min(lw, Math.sqrt(Math.max(0, r * r * 0.99 - raio * raio)));
      pos.push(cx + c * raio - s * lado, y - lado * 0.25, cz + s * raio + c * lado, cx + c * raio, y, cz + s * raio, cx + c * raio + s * lado, y - lado * 0.25, cz + s * raio - c * lado);
      if (j) for (const q of [0, 1]) { const a = (j - 1) * 3 + q; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
    }
    const geo = new f.THREE.BufferGeometry();
    geo.setAttribute('position', new f.THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    f.por(geo, M.Folha, 'folha');
  }
}

const DESENHOS = {
  fogao: (f, M, w, h, d) => fogao(f, M, w, h, d, false),
  fogao_embutir: (f, M, w, h, d) => fogao(f, M, w, h, d, true),
  cooktop_inducao(f, M, w, h, d) {
    f.bloco(M.VidroPreto, 0, 0, 0, w, h - 0.0012, d, 0.012, 'y', 0.002);
    const y = h - 0.0008;
    const z = w >= 0.42 ? [[0.27, 0.3, 0.09], [0.73, 0.28, 0.075], [0.27, 0.72, 0.075], [0.73, 0.68, 0.1]] : [[0.5, 0.28, 0.08], [0.5, 0.68, 0.1]];
    z.forEach(([a, b, r]) => {
      const k = Math.min(r, w * (w >= 0.42 ? 0.2 : 0.4));
      for (const q of [k, k * 0.55]) {
        const anel = f.por(new f.THREE.RingGeometry(q - 0.004, q, 48), M.Marca, 'anel');
        anel.rotation.x = -PI / 2;
        anel.position.set(w * a, y + 0.0006, d * b);
      }
    });
    for (let i = 0; i < 6; i += 1) f.cil(M.Cinza, w * (0.3 + i * 0.08), y - 0.0003, d * 0.94, 0.006, 0.0008);
  },
  cooktop_gas(f, M, w, h, d) {
    f.bloco(M.VidroPreto, 0, 0, 0, w, 0.01, d, 0.012, 'y', 0.003);
    bocas(f, M, w - 0.02, d * 0.82, 0.01, 0.01, 0.01);
    const n = w >= 0.68 ? 5 : w >= 0.42 ? 4 : 2;
    for (let i = 0; i < n; i += 1) f.cil(M.Inox, w * (0.5 + (i - (n - 1) / 2) * Math.min(0.14, 0.7 / n)), 0.01, d * 0.92, 0.017, 0.022, 'y', 0.015);
  },
  forno: (f, M, w, h, d) => forno(f, M, w, h, d, false),
  micro_ondas_embutir: (f, M, w, h, d) => forno(f, M, w, h, d, true),
  micro_ondas(f, M, w, h, d) {
    for (const x of [0.05, w - 0.05]) for (const z of [0.05, d - 0.09]) f.cil(M.Preto, x, 0, z, 0.012, 0.012);
    const z = d - 0.045;
    f.bloco(M.Corpo, 0, 0.01, 0, w, h - 0.01, z, 0.01);
    f.bloco(M.Corpo, 0.003, 0.014, z, w * 0.75, h - 0.02, 0.014, 0.005);
    f.bloco(M.VidroPreto, w * 0.05, 0.05, z + 0.014, w * 0.62, h - 0.1, 0.002);
    f.bloco(M.VidroPreto, w * 0.77, 0.016, z, w * 0.215, h - 0.024, 0.012, 0.004);
    f.bloco(M.Agua, w * 0.8, h - 0.065, z + 0.012, w * 0.155, 0.028, 0.001);
    for (let i = 0; i < 12; i += 1) f.bloco(M.Cinza, w * (0.8 + (i % 3) * 0.055), 0.045 + Math.floor(i / 3) * 0.033, z + 0.012, w * 0.04, 0.018, 0.001);
    puxador(f, M.Inox, w * 0.72, 0.045, z + 0.014, h - 0.085, 'y', 0.03);
  },
  geladeira: (f, M, w, h, d) => geladeira(f, M, w, h, d, 'uma'),
  geladeira_duas: (f, M, w, h, d) => geladeira(f, M, w, h, d, 'duas'),
  frigobar: (f, M, w, h, d) => geladeira(f, M, w, h, d, 'mini'),
  lava_loucas(f, M, w, h, d) {
    const z = d - 0.055;
    f.bloco(M.Marca, 0.02, 0, 0.02, w - 0.04, 0.09, z - 0.05);
    f.bloco(M.Corpo, 0, 0.08, 0, w, h - 0.08, z, 0.008);
    f.bloco(M.Corpo, 0.003, 0.1, z, w - 0.006, h - 0.225, 0.022, 0.006);
    f.bloco(M.VidroPreto, 0.003, h - 0.118, z, w - 0.006, 0.112, 0.022, 0.006);
    f.bloco(M.Agua, w * 0.4, h - 0.075, z + 0.022, w * 0.2, 0.028, 0.001);
    for (let i = 0; i < 4; i += 1) f.cil(M.Cinza, w * (0.68 + i * 0.07), h - 0.061, z + 0.022, 0.007, 0.002, 'z', 0.007, 12);
    puxador(f, M.Inox, w * 0.1, h - 0.18, z + 0.022, w * 0.8, 'x', 0.031);
  },
  coifa(f, M, w, h, d) {
    // chaminé, tronco de pirâmide e aba com filtros
    const aba = 0.06;
    const tr = Math.min(0.24, h * 0.32);
    const cw = Math.min(0.3, w * 0.5);
    const cd = Math.min(0.26, d * 0.6);
    f.bloco(M.Corpo, 0, 0, 0, w, aba, d, 0.004);
    const v = [[0, aba, 0], [w, aba, 0], [w, aba, d], [0, aba, d], [(w - cw) / 2, aba + tr, 0], [(w + cw) / 2, aba + tr, 0], [(w + cw) / 2, aba + tr, cd], [(w - cw) / 2, aba + tr, cd]];
    const faces = [[3, 2, 6, 7], [2, 1, 5, 6], [0, 3, 7, 4], [1, 0, 4, 5]];
    const pos = faces.flatMap(([a, b, c, e]) => [a, b, c, a, c, e].flatMap((i) => v[i]));
    const geo = new f.THREE.BufferGeometry();
    geo.setAttribute('position', new f.THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    f.por(geo, M.Corpo, 'coifa');
    f.bloco(M.Corpo, (w - cw) / 2, aba + tr, 0, cw, h - aba - tr, cd, 0.003);
    for (const x of [0.06, w / 2 + 0.01]) f.bloco(M.Cinza, x, -0.0 + 0.0005, 0.07, w / 2 - 0.07, 0.001, d - 0.14);
    for (let i = 0; i < 4; i += 1) f.cil(M.Preto, w * (0.41 + i * 0.06), aba / 2, d - 0.004, 0.008, 0.004, 'z', 0.008, 12);
    for (const x of [0.2, 0.8]) f.cil(M.Cupula, w * x, 0.0002, d * 0.5, 0.025, 0.002);
  },
  depurador(f, M, w, h, d) {
    f.bloco(M.Corpo, 0, 0, 0, w, h, d - 0.03, 0.006);
    f.bloco(M.Corpo, 0, 0, d - 0.034, w, h * 0.55, 0.034, 0.008);
    f.bloco(M.Cupula, w * 0.35, 0.0003, d * 0.7, w * 0.3, 0.002, 0.05);
    for (let i = 0; i < 4; i += 1) f.bloco(M.Preto, w * (0.72 + i * 0.05), h * 0.18, d - 0.001, 0.014, 0.014, 0.001);
  },
  purificador(f, M, w, h, d) {
    f.bloco(M.Corpo, 0, 0, 0, w, h, d * 0.72, 0.03);
    f.bloco(M.Corpo, 0, h * 0.62, 0, w, h * 0.38, d, 0.03);
    f.bloco(M.Marca, w * 0.08, 0, d * 0.6, w * 0.84, 0.03, d * 0.4, 0.012, 'y');
    f.bloco(M.VidroPreto, w * 0.12, h * 0.75, d - 0.004, w * 0.76, h * 0.17, 0.006);
    f.cil(M.Inox, w / 2, h * 0.55, d * 0.86, 0.014, h * 0.08);
    f.torno(M.Vidro, w / 2, 0.031, d * 0.86, [[0, 0], [0.026, 0], [0.032, 0.1]]);
  },
  cafeteira(f, M, w, h, d) {
    f.bloco(M.Corpo, 0, 0, 0, w, h, d * 0.55, 0.025);
    f.bloco(M.Corpo, 0, h * 0.68, 0, w, h * 0.32, d * 0.95, 0.025);
    f.bloco(M.Marca, w * 0.05, 0, d * 0.45, w * 0.9, 0.035, d * 0.55, 0.012, 'y');
    f.cil(M.Inox, w / 2, h * 0.6, d * 0.76, 0.022, h * 0.09);
    f.torno(M.Louca, w / 2, 0.036, d * 0.76, [[0, 0], [0.022, 0], [0.034, 0.03], [0.036, 0.06], [0.032, 0.06], [0.028, 0.012]]);
    f.cil(M.Inox, w / 2, h * 0.86, d * 0.95, 0.02, d * 0.045, 'z');
  },
  airfryer(f, M, w, h, d) {
    f.bloco(M.Corpo, 0, 0.01, 0, w, h - 0.01, d - 0.075, 0.075, 'y', 0.045);
    f.bloco(M.Preto, w * 0.08, 0, 0.04, w * 0.84, 0.02, d - 0.16, 0.05, 'y', 0.005);
    f.bloco(M.Marca, w * 0.09, 0.03, d - 0.095, w * 0.82, h * 0.5, 0.03, 0.03, 'z', 0.012);
    f.bloco(M.Preto, w / 2 - 0.022, h * 0.3, d - 0.075, 0.044, 0.05, 0.075, 0.012);
    f.cil(M.VidroPreto, w / 2, h * 0.76, d - 0.082, w * 0.17, 0.012, 'z');
  },
  lavadora: (f, M, w, h, d) => lavadora(f, M, w, h, d, false),
  secadora: (f, M, w, h, d) => lavadora(f, M, w, h, d, true),
  lavadora_topo(f, M, w, h, d) {
    pes(f, M.Preto, w, d, 0.03, 0.02, 0.05);
    const hc = h - 0.13;
    f.bloco(M.Corpo, 0, 0.02, 0, w, hc - 0.02, d, 0.025);
    f.bloco(M.Corpo, 0, hc - 0.02, 0, w, 0.15, d * 0.26, 0.02);
    f.bloco(M.VidroPreto, w * 0.05, hc + 0.025, d * 0.26 - 0.003, w * 0.9, 0.085, 0.005, 0.002);
    f.cil(M.Inox, w * 0.74, hc + 0.067, d * 0.26 + 0.002, 0.03, 0.022, 'z', 0.027);
    f.bloco(M.Agua, w * 0.14, hc + 0.05, d * 0.26 + 0.0025, w * 0.24, 0.035, 0.001);
    f.bloco(M.VidroPreto, w * 0.08, hc - 0.002, d * 0.32, w * 0.84, 0.012, d * 0.6, 0.03, 'y', 0.004);
    f.bloco(M.Inox, w / 2 - 0.07, hc + 0.008, d * 0.85, 0.14, 0.014, 0.025, 0.006);
  },
  aquecedor(f, M, w, h, d) {
    f.bloco(M.Corpo, 0, h * 0.12, 0, w, h * 0.76, d, 0.012);
    f.cil(M.Cinza, w / 2, h * 0.88, d / 2, Math.min(0.055, d * 0.4), h * 0.12);
    f.bloco(M.VidroPreto, w * 0.3, h * 0.24, d - 0.001, w * 0.4, 0.07, 0.001);
    f.bloco(M.Agua, w * 0.4, h * 0.27, d - 0.0002, w * 0.2, 0.03, 0.0002);
    [0.25, 0.5, 0.75].forEach((x) => f.cil(M.Inox, w * x, 0, d / 2, 0.011, h * 0.13));
    for (let i = 0; i < 5; i += 1) f.bloco(M.Marca, w * 0.25, h * (0.74 + i * 0.022), d - 0.001, w * 0.5, 0.004, 0.001);
  },
  tv(f, M, w, h, d) {
    f.bloco(M.Preto, w * 0.25, h * 0.2, 0, w * 0.5, h * 0.5, d * 0.6, 0.01);
    f.bloco(M.Preto, 0, 0, d * 0.45, w, h, d * 0.55 - 0.003, 0.008, 'z', 0.003);
    f.bloco(M.VidroPreto, 0.008, 0.014, d - 0.006, w - 0.016, h - 0.022, 0.006);
  },
  ar_condicionado(f, M, w, h, d) {
    f.bloco(M.Branco, 0, 0, 0, w, h, d, 0.045, 'x', 0.01);
    f.bloco(M.Marca, w * 0.05, h * 0.07, d * 0.62, w * 0.9, 0.02, d * 0.34);
    f.bloco(M.Branco, w * 0.05, h * 0.13, d - 0.012, w * 0.9, 0.05, 0.01, 0.004);
    f.bloco(M.Agua, w * 0.86, h * 0.52, d - 0.0008, 0.05, 0.022, 0.0008);
  },
  monitor(f, M, w, h, d) {
    f.bloco(M.Preto, w * 0.3, 0, 0, w * 0.4, 0.012, d, 0.03, 'y', 0.004);
    f.bloco(M.Preto, w / 2 - 0.022, 0.01, d * 0.24, 0.044, h * 0.5, 0.02, 0.006);
    const hh = Math.min(h * 0.78, w * 0.62);
    f.bloco(M.Preto, 0, h - hh, d * 0.36, w, hh, 0.028, 0.006, 'z', 0.003);
    f.bloco(M.VidroPreto, 0.007, h - hh + 0.016, d * 0.36 + 0.028, w - 0.014, hh - 0.023, 0.001);
  },
  notebook(f, M, w, h, d) {
    const base = Math.min(d * 0.74, 0.25);
    f.bloco(M.Corpo, 0, 0, d - base, w, 0.016, base, 0.012, 'y', 0.004);
    f.bloco(M.Preto, w * 0.06, 0.0155, d - base * 0.88, w * 0.88, 0.001, base * 0.44);
    f.bloco(M.Cinza, w * 0.36, 0.0155, d - base * 0.36, w * 0.28, 0.001, base * 0.28);
    // tela inclinada para trás, dentro da profundidade
    const ang = Math.atan2(Math.max(0.01, d - base - 0.012), h - 0.02);
    const alt = (h - 0.02) / Math.cos(ang) - 0.006;
    const tela = new f.THREE.Group();
    const t = f.dentro(tela);
    t.bloco(M.Corpo, 0, 0, -0.008, w, alt, 0.008, 0.01, 'z', 0.002);
    t.bloco(M.VidroPreto, 0.007, 0.01, 0, w - 0.014, alt - 0.018, 0.0006);
    tela.position.set(0, 0.012, d - base + 0.008);
    tela.rotation.x = -ang;
    f.g.add(tela);
  },
  impressora(f, M, w, h, d) {
    f.bloco(M.Branco, 0, 0, 0, w, h * 0.72, d * 0.9, 0.02);
    f.bloco(M.Marca, 0.012, h * 0.7, 0.01, w - 0.024, h * 0.24, d * 0.84, 0.02, 'y', 0.012);
    f.bloco(M.Marca, w * 0.12, h * 0.16, d * 0.9 - 0.004, w * 0.76, h * 0.22, 0.006);
    f.bloco(M.Lencol, w * 0.2, h * 0.17, d * 0.72, w * 0.6, 0.004, d * 0.28);
    f.bloco(M.VidroPreto, w * 0.64, h * 0.5, d * 0.9 - 0.003, w * 0.26, h * 0.15, 0.005, 0.002);
  },
  cuba_cozinha(f, M, w, h, d) {
    const fundo = 0.18;
    const n = w >= 0.72 ? 2 : 1;
    const util = d - 0.085; // a torneira fica na faixa de trás
    f.bloco(M.Inox, 0, fundo, 0, w, 0.0035, 0.09, 0.012, 'y', 0.001);
    for (let i = 0; i < n; i += 1) f.bojo(M.Inox, (w / n) * i, 0.003, 0.085, w / n, fundo, util, { r: 0.05, borda: 0.018, fundo: 0.92 });
    f.torneira(w / 2, fundo + 0.003, 0.045, h - fundo - 0.004, Math.min(0.2, util * 0.55));
  },
  tanque(f, M, w, h, d) {
    const ht = h * 0.8;
    const alt = Math.min(0.3, ht * 0.36);
    f.bojo(M.Louca, 0, ht - alt, 0.02, w, alt, d - 0.02, { r: 0.05, borda: 0.03, fundo: 0.75 });
    f.bloco(M.Louca, 0.012, ht - alt - 0.012, 0.03, w - 0.024, alt * 0.96, d - 0.045, 0.05, 'y', 0.02).visible = true;
    f.torno(M.Louca, w / 2, 0, d * 0.42, [[0, 0], [0.13, 0], [0.12, 0.03], [0.085, 0.1], [0.08, ht - alt - 0.1], [0.12, ht - alt]], Math.min(1, w / 0.5), Math.min(1, d / 0.5));
    f.bloco(M.Louca, 0, ht - 0.01, 0, w, 0.07, 0.025, 0.01);
    const y = h - 0.04;
    f.cil(M.Cromado, w / 2, y, 0, 0.022, 0.012, 'z');
    f.tubo(M.Cromado, [[w / 2, y, 0.01], [w / 2, y, 0.11], [w / 2, y - 0.01, 0.13], [w / 2, y - 0.05, 0.135]], 0.011);
    f.bloco(M.Cromado, w / 2 - 0.03, y + 0.018, 0.05, 0.06, 0.012, 0.014, 0.005);
  },
  cuba_banheiro(f, M, w, h, d) {
    const alt = Math.min(0.14, h * 0.44);
    const atras = 0.07;
    const [rx, rz] = [w / 2, (d - atras) / 2];
    f.torno(M.Louca, w / 2, 0, atras + rz, [[0, 0.002], [0.6, 0.002], [0.82, alt * 0.3], [0.97, alt * 0.85], [1, alt], [0.94, alt], [0.88, alt * 0.8], [0.7, alt * 0.35], [0.3, alt * 0.2], [0, alt * 0.18]], rx, rz, 40);
    f.cil(M.Cromado, w / 2, alt * 0.18, atras + rz, 0.022, 0.004);
    f.torneira(w / 2, 0, 0.035, h - 0.002, Math.min(0.17, d * 0.4), 0.011);
  },
  vaso(f, M, w, h, d) {
    const ass = Math.min(0.41, h * 0.53);
    const cx = w / 2;
    const cd = Math.min(0.19, d * 0.3); // caixa acoplada
    f.bloco(M.Louca, 0.01, ass - 0.01, 0, w - 0.02, h - ass - 0.03, cd, 0.03);
    f.bloco(M.Louca, 0, h - 0.035, 0, w, 0.035, cd + 0.01, 0.015);
    f.cil(M.Cromado, cx, h - 0.0062, cd / 2, 0.022, 0.006);
    const zc = cd + (d - cd) / 2 - 0.02;
    const rz = d - zc;
    const rx = w / 2 - 0.005;
    f.torno(M.Louca, cx, 0, zc, [[0, 0], [0.66, 0], [0.62, 0.05], [0.6, ass * 0.35], [0.82, ass * 0.72], [0.97, ass * 0.92], [0.98, ass - 0.012], [0, ass - 0.012]], rx, rz, 36);
    f.bloco(M.Louca, cx - w * 0.29, 0, 0.03, w * 0.58, ass, zc - 0.03, 0.03);
    // assento e tampa fechada
    f.torno(M.Branco, cx, ass - 0.01, zc, [[0, 0], [0.99, 0], [1, 0.008], [0.99, 0.018], [0, 0.018]], rx, rz, 36);
    f.torno(M.Louca, cx, ass + 0.01, zc, [[0, 0], [0.96, 0], [0.97, 0.008], [0.93, 0.018], [0, 0.022]], rx, rz, 36);
  },
  box(f, M, w, h, d) {
    // canto: frente de correr em duas folhas e a lateral direita de vidro
    f.bloco(M.Louca, 0, 0, 0, w, 0.04, d, 0.008, 'y', 0.004);
    f.bloco(M.Branco, 0.03, 0.0395, 0.03, w - 0.06, 0.001, d - 0.06);
    f.cil(M.Cromado, w / 2, 0.04, d / 2, 0.045, 0.002);
    const z = d - 0.03;
    f.bloco(M.Vidro, 0.01, 0.045, z, w * 0.52, h - 0.09, 0.008);
    f.bloco(M.Vidro, w * 0.46, 0.045, z + 0.014, w * 0.54 - 0.02, h - 0.075, 0.008);
    f.bloco(M.Vidro, w - 0.018, 0.045, 0.01, 0.008, h - 0.09, d - 0.045);
    f.bloco(M.Metal, 0, h - 0.045, z - 0.006, w, 0.045, 0.034, 0.005);
    f.bloco(M.Metal, 0, 0.038, z - 0.004, w, 0.016, 0.03, 0.003);
    f.bloco(M.Metal, w - 0.024, h - 0.03, 0, 0.02, 0.03, d - 0.03);
    f.bloco(M.Metal, w - 0.024, 0.038, 0, 0.02, 0.016, d - 0.03);
    f.bloco(M.Metal, 0, 0.04, z - 0.002, 0.016, h - 0.06, 0.02);
    f.bloco(M.Metal, w - 0.022, 0.04, z, 0.022, h - 0.06, 0.028);
    f.cil(M.Metal, w * 0.53, h * 0.42, z + 0.022, 0.007, h * 0.16, 'y', 0.007, 10);
  },
  chuveiro(f, M, w, h, d) {
    const x = w / 2;
    const y = h - 0.03;
    const r = Math.min(w, d) / 2;
    f.cil(M.Metal, x, y, 0, 0.028, 0.012, 'z');
    f.tubo(M.Metal, [[x, y, 0.01], [x, y, d - r - 0.02], [x, y - 0.012, d - r - 0.003], [x, h * 0.52, d - r]], 0.011);
    f.cil(M.Metal, x, h * 0.42, d - r, r, 0.018);
    f.cil(M.Metal, x, h * 0.42 + 0.018, d - r, r * 0.5, 0.03, 'y', 0.016);
    f.cil(M.Cinza, x, h * 0.42 - 0.002, d - r, r * 0.9, 0.002);
    f.cil(M.Metal, x, 0.03, 0, 0.03, 0.03, 'z', 0.026);
  },
  banheira(f, M, w, h, d) {
    f.bojo(M.Louca, 0, 0.09, 0, w, h - 0.09, d, { r: d * 0.42, borda: 0.045, fundo: 0.72 });
    // casca de fora, mais estreita embaixo
    const casca = f.bloco(M.Louca, 0.03, 0, 0.03, w - 0.06, 0.1, d - 0.06, d * 0.4, 'y', 0.02);
    casca.name = 'pe';
    const geo = f.saia(w, d, h - 0.008, 0.06, d * 0.42);
    f.por(geo, M.Louca, 'casca');
    f.bloco(M.Agua, w * 0.17, h * 0.66, d * 0.22, w * 0.66, 0.002, d * 0.56, d * 0.2, 'y', 0.0008);
  },
  toalheiro(f, M, w, h, d) {
    const z = d - 0.03;
    for (const x of [0.012, w - 0.012]) {
      f.cil(M.Metal, x, h - 0.03, 0, 0.012, z, 'z');
      f.cil(M.Metal, x, h * 0.42, 0, 0.012, z * 0.6, 'z');
    }
    f.cil(M.Metal, 0, h - 0.03, z, 0.009, w, 'x');
    f.cil(M.Metal, 0, h * 0.42, z * 0.6, 0.009, w, 'x');
    // toalha dobrada na barra da frente
    f.bloco(M.Lencol, w * 0.22, 0, z + 0.011, w * 0.5, h - 0.02, 0.014, 0.006);
    f.bloco(M.Lencol, w * 0.22, h * 0.24, z - 0.026, w * 0.5, h * 0.76 - 0.02, 0.012, 0.005);
    f.bloco(M.Lencol, w * 0.22, h - 0.028, z - 0.026, w * 0.5, 0.026, 0.05, 0.012, 'x');
  },
  cama_solteiro: cama, cama_casal: cama, cama_queen: cama, cama_king: cama,
  beliche(f, M, w, h, d) {
    const e = 0.055;
    for (const x of [0, w - e]) for (const z of [0, d - e]) f.bloco(M.MDF, x, 0, z, e, h, e, 0.008);
    for (const y of [0.24, h * 0.62]) {
      for (const x of [0.008, w - 0.036]) f.bloco(M.MDF, x, y, e, 0.028, 0.13, d - 2 * e, 0.006);
      for (const z of [0.012, d - 0.04]) f.bloco(M.MDF, e, y, z, w - 2 * e, 0.13, 0.028, 0.006);
      f.bloco(M.MDF, 0.036, y + 0.03, 0.04, w - 0.072, 0.02, d - 0.08);
      f.bloco(M.Lencol, 0.045, y + 0.05, 0.045, w - 0.09, 0.15, d - 0.09, 0.05, 'y', 0.03);
      f.bloco(M.Tecido, 0.042, y + 0.075, d * 0.34, w - 0.084, 0.14, d * 0.66 - 0.045, 0.05, 'y', 0.03);
      f.bloco(M.Lencol, w * 0.17, y + 0.18, 0.08, w * 0.66, 0.1, 0.34, 0.08, 'y', 0.045);
    }
    for (const y of [h * 0.62 + 0.26, h - 0.05]) {
      if (y > h - 0.045) continue;
      f.bloco(M.MDF, w - 0.034, y, e, 0.022, 0.05, d * 0.62, 0.006);
      f.bloco(M.MDF, 0.012, y, e, 0.022, 0.05, d - 2 * e, 0.006);
    }
    for (const z of [d * 0.72, d * 0.9]) f.bloco(M.MDF, w - 0.03, 0.02, z, 0.026, h - 0.05, 0.03, 0.006);
    for (let i = 1; i <= 5; i += 1) f.cil(M.MDF, w - 0.017, (h * 0.7 * i) / 5.4, d * 0.72 + 0.02, 0.013, d * 0.18, 'z', 0.013, 12);
  },
  berco(f, M, w, h, d) {
    const e = 0.045;
    for (const x of [0, w - e]) for (const z of [0, d - e]) f.bloco(M.MDF, x, 0, z, e, h, e, 0.01);
    const y0 = h * 0.32;
    for (const y of [y0, h - 0.06]) {
      for (const z of [0.008, d - 0.038]) f.bloco(M.MDF, e, y, z, w - 2 * e, 0.045, 0.03, 0.008);
      for (const x of [0.008, w - 0.038]) f.bloco(M.MDF, x, y, e, 0.03, 0.045, d - 2 * e, 0.008);
    }
    const grade = (n, p) => { for (let i = 1; i <= n; i += 1) p(i / (n + 1)); };
    grade(Math.round(w / 0.085), (t) => { for (const z of [0.023, d - 0.023]) f.cil(M.MDF, e + (w - 2 * e) * t, y0 + 0.04, z, 0.008, h - y0 - 0.095, 'y', 0.008, 8); });
    grade(Math.round(d / 0.085), (t) => { for (const x of [0.023, w - 0.023]) f.cil(M.MDF, x, y0 + 0.04, e + (d - 2 * e) * t, 0.008, h - y0 - 0.095, 'y', 0.008, 8); });
    f.bloco(M.Lencol, 0.045, y0 + 0.02, 0.045, w - 0.09, 0.13, d - 0.09, 0.04, 'y', 0.025);
    f.bloco(M.Lencol, 0.09, y0 + 0.14, d * 0.25, 0.26, 0.06, d * 0.5, 0.05, 'y', 0.028);
  },
  sofa_2: (f, M, w, h, d) => sofa(f, M, w, h, d, 2),
  sofa_3: (f, M, w, h, d) => sofa(f, M, w, h, d, 3),
  sofa_canto: (f, M, w, h, d) => sofa(f, M, w, h, d, 3, 1),
  poltrona: (f, M, w, h, d) => sofa(f, M, w, h, d, 1),
  puff(f, M, w, h, d) {
    f.bloco(M.Preto, 0.04, 0, 0.04, w - 0.08, 0.04, d - 0.08);
    f.bloco(M.Tecido, 0, 0.03, 0, w, h - 0.03, d, 0.06, 'y', 0.045);
    f.bloco(M.Tecido, -0.0 + 0.002, h * 0.62, 0.002, w - 0.004, 0.008, d - 0.004, 0.06, 'y', 0.003);
  },
  mesa_jantar(f, M, w, h, d) {
    f.bloco(M.MDF, 0, h - 0.035, 0, w, 0.035, d, 0.025, 'y', 0.006);
    f.bloco(M.MDF, 0.09, h - 0.095, 0.09, w - 0.18, 0.06, d - 0.18);
    for (const [x, sx] of [[0.09, -1], [w - 0.09, 1]]) for (const [z, sz] of [[0.09, -1], [d - 0.09, 1]]) {
      f.barra(M.MDF, [x, h - 0.035, z], [x + sx * 0.05, 0.004, z + sz * 0.05], 0.026);
    }
  },
  mesa_redonda(f, M, w, h, d) {
    f.torno(M.MDF, w / 2, h - 0.032, d / 2, [[0, 0], [0.96, 0], [0.995, 0.012], [1, 0.022], [0.99, 0.032], [0, 0.032]], w / 2, d / 2, 56);
    f.torno(M.Metal, w / 2, 0, d / 2, [[0, 0], [0.27, 0], [0.27, 0.012], [0.09, 0.035], [0.045, 0.1], [0.04, h * 0.7], [0.13, h - 0.032]], Math.min(1.3, w), Math.min(1.3, d), 36);
  },
  cadeira,
  banqueta(f, M, w, h, d) {
    const ass = h * 0.72;
    for (const [x, tx] of [[0.02, 0.07], [w - 0.02, w - 0.07]]) for (const [z, tz] of [[0.02, 0.08], [d - 0.02, d - 0.08]]) f.barra(M.Metal, [x, 0.003, z], [tx, ass - 0.02, tz], 0.011);
    const y = ass * 0.34;
    const k = 0.035;
    f.tubo(M.Metal, [[k, y, k + 0.004], [w - k, y, k + 0.004], [w - k, y, d - k - 0.004], [k, y, d - k - 0.004], [k, y, k + 0.004]], 0.008, 4, true);
    f.bloco(M.Tecido, 0.01, ass - 0.03, 0.02, w - 0.02, 0.065, d - 0.03, 0.09, 'y', 0.028);
    f.bloco(M.Tecido, 0.015, ass + 0.05, 0.008, w - 0.03, h - ass - 0.05, 0.045, 0.06, 'z', 0.02);
    for (const x of [0.09, w - 0.09]) f.barra(M.Metal, [x, ass - 0.02, 0.05], [x, ass + 0.1, 0.03], 0.01);
  },
  mesa_centro(f, M, w, h, d) {
    f.bloco(M.MDF, 0, h - 0.035, 0, w, 0.035, d, 0.05, 'y', 0.008);
    f.bloco(M.MDF, 0.07, h * 0.32, 0.07, w - 0.14, 0.02, d - 0.14, 0.02, 'y', 0.004);
    pes(f, M.Preto, w, d, h - 0.03, 0.014, 0.075);
  },
  escrivaninha(f, M, w, h, d) {
    f.bloco(M.MDF, 0, h - 0.03, 0, w, 0.03, d, 0.008, 'y', 0.003);
    f.bloco(M.MDF, w * 0.04, h - 0.15, 0.03, w * 0.92, 0.12, d - 0.08, 0.004);
    for (const i of [0, 1]) {
      f.bloco(M.MDF, w * (0.045 + i * 0.458), h - 0.146, d - 0.052, w * 0.45, 0.112, 0.016, 0.003);
      f.bloco(M.Preto, w * (0.2 + i * 0.458), h - 0.09, d - 0.036, w * 0.14, 0.01, 0.012, 0.004);
    }
    for (const x of [0.03, w - 0.03]) {
      f.bloco(M.Preto, x - 0.016, 0, 0.02, 0.032, h - 0.03, 0.032, 0.004);
      f.bloco(M.Preto, x - 0.016, 0, d - 0.055, 0.032, h - 0.03, 0.032, 0.004);
      f.bloco(M.Preto, x - 0.016, 0, 0.03, 0.032, 0.025, d - 0.06, 0.004);
    }
  },
  cadeira_escritorio(f, M, w, h, d) {
    const cx = w / 2;
    const cz = d / 2;
    const R = Math.min(w, d) / 2 - 0.035;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * PI * 2 + PI / 2;
      const [x, z] = [cx + Math.cos(a) * R, cz + Math.sin(a) * R];
      f.barra(M.Preto, [cx, 0.11, cz], [x, 0.075, z], 0.015);
      f.cil(M.Preto, x - 0.018, 0.028, z, 0.028, 0.036, 'x', 0.028, 16);
    }
    const ass = Math.min(0.48, h * 0.45);
    f.cil(M.Inox, cx, 0.1, cz, 0.022, ass - 0.14);
    f.bloco(M.Preto, cx - 0.11, ass - 0.06, cz - 0.1, 0.22, 0.03, 0.2, 0.01);
    f.bloco(M.Tecido, w * 0.1, ass - 0.035, d * 0.12, w * 0.8, 0.085, d * 0.8, 0.1, 'y', 0.038);
    const e = f.bloco(M.Tecido, w * 0.13, ass + 0.13, d * 0.06, w * 0.74, h - ass - 0.14, 0.07, 0.11, 'z', 0.032);
    e.rotation.x = -0.06;
    f.barra(M.Preto, [cx, ass - 0.04, cz - 0.05], [cx, ass - 0.02, d * 0.06 + 0.02], 0.018);
    f.barra(M.Preto, [cx, ass - 0.02, d * 0.06 + 0.02], [cx, ass + 0.24, d * 0.06 + 0.015], 0.014);
    for (const x of [0.035, w - 0.035]) {
      f.tubo(M.Preto, [[x < cx ? w * 0.16 : w * 0.84, ass - 0.04, cz], [x, ass, cz], [x, ass + 0.19, cz]], 0.013);
      f.bloco(M.Preto, x - 0.033, ass + 0.185, cz - 0.12, 0.066, 0.025, 0.24, 0.02, 'y', 0.009);
    }
  },
  tapete(f, M, w, h, d) {
    f.bloco(M.Tecido, 0, 0, 0, w, h - 0.001, d, 0.03, 'y', 0.003);
    const m = Math.min(0.09, w * 0.07, d * 0.07);
    const y = h - 0.0012;
    for (const z of [m, d - m - 0.018]) f.bloco(M.Lencol, m, y, z, w - 2 * m, 0.001, 0.018);
    for (const x of [m, w - m - 0.018]) f.bloco(M.Lencol, x, y, m, 0.018, 0.001, d - 2 * m);
  },
  espelho(f, M, w, h, d) {
    f.bloco(M.Preto, 0, 0, 0, w, h, d * 0.8, 0.02, 'z', 0.003);
    f.bloco(M.Espelho, 0.009, 0.009, d * 0.8, w - 0.018, h - 0.018, d * 0.2, 0.014, 'z', 0.001);
  },
  cortina(f, M, w, h, d) {
    const y = h - 0.02;
    f.cil(M.Metal ?? M.Preto, 0.02, y, d / 2, 0.011, w - 0.04, 'x');
    for (const x of [0, w - 0.03]) f.bloco(M.Preto, x, y - 0.018, d / 2 - 0.018, 0.03, 0.036, 0.036, 0.012);
    // duas folhas franzidas, abertas para os lados
    const folha = Math.max(0.2, w * 0.27);
    for (const x0 of [0.03, w - 0.03 - folha]) {
      const ondas = Math.max(3, Math.round(folha / 0.085));
      const n = ondas * 8;
      const geo = new f.THREE.PlaneGeometry(folha, h - 0.03, n, 1);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i += 1) p.setZ(i, Math.sin(((p.getX(i) + folha / 2) / folha) * ondas * PI * 2) * d * 0.46);
      geo.computeVertexNormals();
      const mat = M.Tecido;
      const m = f.por(geo, mat, 'cortina');
      m.position.set(x0 + folha / 2, (h - 0.03) / 2 + 0.005, d / 2);
      const verso = f.por(geo.clone(), mat, 'cortina');
      verso.geometry.index.array.reverse();
      verso.geometry.computeVertexNormals();
      verso.position.copy(m.position);
    }
  },
  luminaria_pe(f, M, w, h, d) {
    const [cx, cz] = [w / 2, d / 2];
    const r = Math.min(w, d) / 2;
    f.cil(M.Metal, cx, 0, cz, r * 0.72, 0.022);
    f.cil(M.Metal, cx, 0.02, cz, 0.011, h - 0.2, 'y', 0.011, 14);
    const hc = Math.min(0.3, h * 0.2);
    f.torno(M.Cupula, cx, h - hc, cz, [[r, 0], [r * 0.72, hc], [r * 0.7, hc], [r * 0.97, 0.002], [r, 0]]);
    f.cil(M.Cupula, cx, h - hc * 0.4, cz, r * 0.76, 0.004);
  },
  abajur(f, M, w, h, d) {
    const [cx, cz] = [w / 2, d / 2];
    const r = Math.min(w, d) / 2;
    const hc = h * 0.45;
    f.torno(M.Metal, cx, 0, cz, [[0, 0], [r * 0.5, 0], [r * 0.52, 0.012], [r * 0.14, 0.03], [r * 0.34, h * 0.2], [r * 0.3, h * 0.34], [r * 0.08, h * 0.46], [r * 0.07, h - hc * 0.5], [0, h - hc * 0.5]]);
    f.torno(M.Cupula, cx, h - hc, cz, [[r, 0], [r * 0.66, hc], [r * 0.64, hc], [r * 0.97, 0.002], [r, 0]]);
    f.cil(M.Cupula, cx, h - hc * 0.35, cz, r * 0.7, 0.003);
  },
  planta,
  varal(f, M, w, h, d) {
    for (const x of [0.012, w - 0.012]) {
      f.bloco(M.Metal, x - 0.012, 0, 0, 0.024, h, 0.012, 0.004);
      f.barra(M.Metal, [x, h - 0.012, 0.008], [x, h - 0.012, d - 0.01], 0.008);
      f.barra(M.Metal, [x, 0.012, 0.008], [x, h - 0.012, d * 0.55], 0.006);
    }
    const n = 6;
    for (let i = 0; i < n; i += 1) f.cil(M.Metal, 0.012, h - 0.012, 0.05 + ((d - 0.062) * i) / (n - 1), 0.005, w - 0.024, 'x', 0.005, 10);
  },
  cesto(f, M, w, h, d) {
    f.bloco(M.Tecido, 0, 0, 0, w, h - 0.03, d, 0.06, 'y', 0.02);
    f.bloco(M.MDF, 0, h - 0.035, 0, w, 0.035, d, 0.06, 'y', 0.01);
    for (const x of [0.001, w - 0.007]) f.bloco(M.MDF, x, h * 0.66, d / 2 - 0.05, 0.006, 0.03, 0.1, 0.003);
    for (let i = 1; i < 5; i += 1) f.bloco(M.Tecido, 0.0005, (h * 0.8 * i) / 5, 0.0005, w - 0.001, 0.006, d - 0.001, 0.06, 'y', 0.002);
  },
  lixeira(f, M, w, h, d) {
    const [cx, cz] = [w / 2, d / 2];
    f.torno(M.Metal, cx, 0, cz, [[0, 0], [0.9, 0], [0.92, 0.01], [0.98, h * 0.84], [0, h * 0.84]], w / 2, d / 2);
    f.torno(M.Metal, cx, h * 0.85, cz, [[0, 0], [0.99, 0], [1, 0.015], [0.85, h * 0.11], [0.4, h * 0.15], [0, h * 0.15]], w / 2, d / 2);
    f.torno(M.Preto, cx, h * 0.838, cz, [[0, 0], [0.95, 0], [0.95, h * 0.014], [0, h * 0.014]], w / 2, d / 2);
  },
};

export const temDesenho = (tipo) => Object.hasOwn(DESENHOS, tipo);

// Casca lateral que afina para baixo (banheira solta)
function saia(THREE, w, d, h, recuo, r) {
  const n = 40;
  const alturas = [0.01, h * 0.3, h * 0.7, h];
  const pos = [];
  const idx = [];
  const contorno = (a, c, raio, t) => {
    // retângulo de cantos redondos percorrido por ângulo
    const q = Math.floor(t * 4) % 4;
    const l = (t * 4) % 1;
    const ang = (q + l) * (PI / 2);
    const [sx, sz] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][q];
    return [sx * (a / 2 - raio) + raio * Math.cos(ang), sz * (c / 2 - raio) + raio * Math.sin(ang)];
  };
  alturas.forEach((y) => {
    const k = recuo * Math.pow(1 - y / h, 1.6) * 2;
    const [a, c] = [w - k, d - k];
    for (let i = 0; i < n; i += 1) {
      const [x, z] = contorno(a, c, Math.min(r, c / 2 - 0.001), i / n);
      pos.push(w / 2 + x, y, d / 2 + z);
    }
  });
  for (let k = 0; k < alturas.length - 1; k += 1) {
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      idx.push(k * n + i, (k + 1) * n + i, k * n + j, k * n + j, (k + 1) * n + i, (k + 1) * n + j);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Desenha o item em `g`, dentro da caixa das suas medidas.
export function desenharItem(THREE, g, movel, materiais) {
  const criar = (alvo) => ({
    ...formas(THREE, materiais, alvo), THREE, g: alvo,
    dentro: (outro) => criar(outro),
    saia: (w, d, h, recuo, r) => saia(THREE, w, d, h, recuo, r),
  });
  const { largura, altura, profundidade } = movel;
  DESENHOS[movel.tipo](criar(g), materiais, largura, limitar(altura, 0.001, 10), profundidade);
}
