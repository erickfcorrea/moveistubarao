// Cena 3D do "Monte seu projeto": desenha o cômodo e os móveis do modelo, seleção por toque,
// arraste no chão (ao longo da parede ou livre em x/z), abrir/fechar frentes e renderização
// para imagens. Renderiza só sob demanda. Não importa o Three.js: recebe THREE e as libs.
import { criarMateriais, construirMovel, construirComodo, posicionarMovel } from './geometria.js';
import { texturaMadeira, texturaPlacas } from './textura.js';
import { enquadrarFrente } from './frentes.js';
import { apoiadosEm, furosDe, suporteDe } from './encaixe.js';

const PASSO = 0.01; // arraste em passos de 1 cm
const IMA = 0.05; // distância para encaixar nas pontas e nos vizinhos
const ARRASTE_MIN = 6; // px até um toque virar arraste
const COR_SELECAO = '#9c6b3c';
const COR_CONFLITO = '#c0392b';

const PUXADORES = {
  gola: { cor: '#b7bbbf', metal: 0.9, rug: 0.35 },
  cava: { cor: '#2a2018', metal: 0, rug: 0.8 },
  preto: { cor: '#1b1b1b', metal: 0.2, rug: 0.55 },
  dourado: { cor: '#b98d34', metal: 1, rug: 0.35 },
  inox: { cor: '#c4c8cc', metal: 1, rug: 0.3 },
};

const arred = (v) => Math.round(v / PASSO) * PASSO;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Posição ao longo da parede depois do arraste: encaixa nas pontas da parede e nas bordas dos
// vizinhos (lista de {posicao, largura}) quando perto, senão arredonda a 1 cm. Fica dentro da parede.
export function encaixarNaParede(posicao, largura, comprimento, vizinhos = []) {
  const max = Math.max(0, comprimento - largura);
  const alvos = [0, max];
  for (const v of vizinhos) alvos.push(v.posicao + v.largura, v.posicao - largura);
  let melhor = null;
  for (const a of alvos) {
    if (a < -1e-9 || a > max + 1e-9) continue;
    const d = Math.abs(a - posicao);
    if (d <= IMA && (!melhor || d < melhor.d)) melhor = { a, d };
  }
  const v = melhor ? melhor.a : arred(posicao);
  return Math.round(Math.min(max, Math.max(0, v)) * 1000) / 1000;
}

export function criarCena(canvas, THREE, libs, { aoSelecionar = () => {}, aoMover = () => {}, aoGirar = () => {}, aoAbrir = () => {} } = {}) {
  const { OrbitControls, RoomEnvironment, catalogo, acabamentos } = libs;
  const ac = new AbortController();
  const on = (el, ev, fn, o) => el.addEventListener(ev, fn, { signal: ac.signal, ...o });
  const toque = matchMedia('(pointer: coarse)').matches;
  const reduzMov = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const celular = toque || innerWidth < 760;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !celular || devicePixelRatio < 2 });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, celular ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const cena = new THREE.Scene();
  // Fundo em degradê quente: o cômodo se destaca do fundo
  const fundoCanvas = document.createElement('canvas');
  fundoCanvas.width = 4;
  fundoCanvas.height = 256;
  const gf = fundoCanvas.getContext('2d');
  const grad = gf.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#d9d2c6');
  grad.addColorStop(0.6, '#c9bfb0');
  grad.addColorStop(1, '#b3a794');
  gf.fillStyle = grad;
  gf.fillRect(0, 0, 4, 256);
  const fundo = new THREE.CanvasTexture(fundoCanvas);
  fundo.colorSpace = THREE.SRGBColorSpace;
  cena.background = fundo;
  let envRT = null;
  if (RoomEnvironment) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    cena.environment = envRT.texture;
    cena.environmentIntensity = 1;
    pmrem.dispose();
  }
  const sol = new THREE.DirectionalLight('#fff4e6', 1.5);
  sol.castShadow = true;
  sol.shadow.mapSize.set(celular ? 1024 : 2048, celular ? 1024 : 2048);
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.02;
  cena.add(sol, sol.target, new THREE.HemisphereLight('#fffaf0', '#a8916f', 0.55));

  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 120);
  const controles = new OrbitControls(camera, canvas);
  controles.enableDamping = !reduzMov;
  controles.dampingFactor = 0.08;
  controles.maxPolarAngle = Math.PI * 0.495;
  controles.minDistance = 0.8;
  controles.screenSpacePanning = false;

  // ---------- materiais por acabamento ----------
  const base = criarMateriais(THREE);
  const matsMDF = new Map();
  const matsPux = new Map();
  const texturas = [];
  const mdfPorId = new Map((acabamentos?.mdf ?? []).map((m) => [m.id, m]));

  function materialMDF(id) {
    if (matsMDF.has(id)) return matsMDF.get(id);
    const info = mdfPorId.get(id);
    const m = base.MDF.clone();
    if (info?.tipo === 'madeirado' && info.veio) {
      const t = texturaMadeira(THREE, info.base, info.veio, 7 + id.length * 131);
      texturas.push(t);
      m.map = t;
      m.color.set('#ffffff');
    } else if (info) {
      m.color.set(info.base);
    }
    matsMDF.set(id, m);
    return m;
  }
  function materialPuxador(id) {
    if (matsPux.has(id)) return matsPux.get(id);
    const cfg = PUXADORES[id] ?? PUXADORES.gola;
    const m = base.Puxador.clone();
    m.color.set(cfg.cor);
    m.metalness = cfg.metal;
    m.roughness = cfg.rug;
    // O puxador fica rente à face da frente: sem isso as faces brigam (z-fighting)
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -4;
    matsPux.set(id, m);
    return m;
  }

  // Cor própria do item: inox, tecido cinza, metal preto... (grupos em catalogo.cores)
  const matsCor = new Map();
  const BASE_DA_COR = { aparelho: base.Corpo, tecido: base.Tecido, metal: base.Metal };
  function materialDaCor(grupo, id) {
    const chave = `${grupo} ${id}`;
    if (!matsCor.has(chave)) {
      const info = catalogo.cores[grupo].find((c) => c.id === id) ?? catalogo.cores[grupo][0];
      const m = BASE_DA_COR[grupo].clone();
      m.color.set(info.cor);
      m.metalness = info.metal ?? 0;
      m.roughness = info.rug ?? 0.95;
      matsCor.set(chave, m);
    }
    return matsCor.get(chave);
  }

  // ---------- estado da cena ----------
  let comodoAtual = null;
  let grupoComodo = null;
  let chaveComodo = '';
  const grupos = new Map(); // id do móvel -> { json, g, movel, pecas: [] }
  let selecionado = null;
  let conflitos = new Set();
  let perto = null; // id do móvel que a câmera acompanha de perto
  let foco = null; // id do móvel visto de frente, sozinho, para editar portas e gavetas
  const realce = new THREE.Box3Helper(new THREE.Box3(), COR_SELECAO);
  realce.visible = false;
  cena.add(realce);

  let quadro = 0;
  let ativo = true;
  let sombraSuja = true;
  let ultimo = 0;
  const pedir = () => { if (!quadro && ativo) quadro = requestAnimationFrame(desenharQuadro); };
  controles.addEventListener('change', pedir);
  controles.addEventListener('start', aoGirar);

  function descartarObjeto(o) {
    o.traverse((x) => { if (x.geometry) x.geometry.dispose(); });
  }

  function registrarPecas(g) {
    const pecas = [];
    g.traverse((o) => {
      if (/^porta_\d+$/.test(o.name)) {
        const abre = o.userData.abre ?? 'esquerda';
        const ang = THREE.MathUtils.degToRad(Number(o.userData.angulo) || 95);
        // esquerda gira para -Y, direita para +Y; basculante "cima" gira -X e "baixo" +X (abre para +Z)
        const eixo = abre === 'cima' || abre === 'baixo' ? 'x' : 'y';
        const delta = abre === 'direita' || abre === 'baixo' ? ang : -ang;
        pecas.push({ o, tipo: 'porta', eixo, delta, rot0: o.rotation[eixo], t: 0, para: 0 });
      } else if (/^gaveta_\d+$/.test(o.name)) {
        pecas.push({ o, tipo: 'gaveta', curso: Number(o.userData.curso) || 0.4, z0: o.position.z, t: 0, para: 0 });
      }
    });
    pecas.forEach((p) => { p.o.userData.peca = p; });
    return pecas;
  }

  function montarMovel(movel, furos) {
    const g = construirMovel(THREE, movel, base, catalogo, furos);
    const grupoCor = (catalogo.modulos[movel.tipo].cor ?? []).find((c) => c !== 'madeira');
    const cor = grupoCor ? materialDaCor(grupoCor, movel.cor) : null;
    const mdf = materialMDF(movel.mdf);
    const pux = materialPuxador(movel.puxador);
    g.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = !o.material.transparent;
      o.receiveShadow = true;
      if (cor && o.material === BASE_DA_COR[grupoCor]) o.material = cor;
      else if (o.material === base.MDF) o.material = mdf;
      else if (o.material === base.Puxador) o.material = pux;
    });
    posicionarMovel(g, movel, comodoAtual);
    return { g, pecas: registrarPecas(g) };
  }

  // Piso de madeira, paredes em tons quentes e rodapé
  const pisos = acabamentos?.pisos ?? [];
  const paredes = acabamentos?.paredes ?? [];
  const PISO_PADRAO = { id: '', tipo: 'madeira', base: '#b48a5e', veio: '#7d5a3a' };
  const matsPiso = new Map();
  function materialPiso(id) {
    const info = pisos.find((x) => x.id === id) ?? pisos[0] ?? PISO_PADRAO;
    if (!matsPiso.has(info.id)) {
      const map = info.tipo === 'placa' ? texturaPlacas(THREE, info.base, info.veio) : texturaMadeira(THREE, info.base, info.veio, 31);
      texturas.push(map);
      const m = new THREE.MeshStandardMaterial({ map, roughness: info.tipo === 'placa' ? 0.45 : 0.7 });
      m.userData.placa = info.tipo === 'placa';
      matsPiso.set(info.id, m);
    }
    return matsPiso.get(info.id);
  }
  // cada parede num tom um pouco diferente, para os cantos aparecerem
  const matsParede = new Map();
  function materiaisParede(id) {
    const cor = (paredes.find((x) => x.id === id) ?? paredes[0])?.cor ?? '#efe6d8';
    if (!matsParede.has(cor)) {
      matsParede.set(cor, [1, 0.955, 1.02, 0.955].map((k) => {
        const m = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.95 });
        m.color.multiplyScalar(k);
        return m;
      }));
    }
    return matsParede.get(cor);
  }
  const matRodape = new THREE.MeshStandardMaterial({ color: '#f8f5ef', roughness: 0.6 });
  function vestirComodo(g, comodo) {
    const { largura: L, profundidade: P } = comodo;
    const matPiso = materialPiso(comodo.piso);
    const matParede = materiaisParede(comodo.corParede);
    g.traverse((o) => {
      if (o.name === 'piso') {
        o.material = matPiso;
        // placas de 60 cm, ou tábuas de ~20 cm por 1,2 m: a textura gira para o veio seguir a largura
        const uv = o.geometry.attributes.uv;
        for (let k = 0; k < uv.count; k += 1) {
          if (matPiso.userData.placa) uv.setXY(k, uv.getX(k) * (L / 1.2), uv.getY(k) * (P / 1.2));
          else uv.setXY(k, uv.getY(k) * (P / 0.8), uv.getX(k) * (L / 2.4));
        }
        uv.needsUpdate = true;
      } else if (/^parede_\d$/.test(o.name)) {
        o.material = matParede[Number(o.name.slice(7))];
      }
    });
    const RH = 0.07;
    const RE = 0.012;
    const rod = (parede, x, z, lx, lz) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(lx, RH, lz), matRodape);
      m.name = 'rodape_parede';
      m.userData.parede = parede;
      m.position.set(x + lx / 2, RH / 2, z + lz / 2);
      m.receiveShadow = true;
      g.add(m);
    };
    rod(0, 0, 0, L, RE);
    rod(1, L - RE, 0, RE, P);
    rod(3, 0, 0, RE, P);
  }

  function enquadrar() {
    const { largura: L, profundidade: P, altura: H } = comodoAtual;
    const ext = Math.max(L, P);
    sol.position.set(L * 0.7, H + ext * 1.2, P + ext * 0.8);
    sol.target.position.set(L / 2, 0, P / 2);
    const e = ext * 0.75 + 0.5;
    Object.assign(sol.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 0.1, far: ext * 5 + 10 });
    sol.shadow.camera.updateProjectionMatrix();
    controles.maxDistance = ext * 3 + 4;
  }

  // Câmera que enquadra a esfera que envolve a caixa (centro c, metade da diagonal r), olhando de dir.
  function enquadrarEsfera(c, r, dir, aspecto, fovGraus) {
    const v = THREE.MathUtils.degToRad(fovGraus);
    const h = 2 * Math.atan(Math.tan(v / 2) * aspecto);
    const d = r / Math.sin(Math.min(v, h) / 2);
    return { pos: c.clone().addScaledVector(dir.clone().normalize(), d), alvo: c.clone() };
  }

  // Caixa dos móveis do cômodo (ou null sem móveis).
  function caixaDosMoveis() {
    if (!grupos.size) return null;
    const b = new THREE.Box3();
    grupos.forEach((it) => { it.g.updateMatrixWorld(true); b.expandByObject(it.g); });
    return b.isEmpty() ? null : b;
  }

  function posicaoVista(nome, aspecto = camera.aspect, fovGraus = camera.fov) {
    const { largura: L, profundidade: P, altura: H } = comodoAtual;
    if (nome === 'cima') {
      const c = new THREE.Vector3(L / 2, 0, P / 2);
      const r = Math.hypot(L, P) / 2 + 0.2;
      const { pos } = enquadrarEsfera(c, r, new THREE.Vector3(0, 1, 0.002), aspecto, fovGraus);
      return { pos, alvo: c };
    }
    if (nome === 'frente') {
      // Enquadra os móveis (ou o cômodo vazio) olhando de frente para a parede do fundo
      const b = caixaDosMoveis() ?? new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(L, H, 0.1));
      b.min.y = 0;
      b.max.y = Math.max(b.max.y, Math.min(H, 2.2));
      b.expandByVector(new THREE.Vector3(0.25, 0.1, 0));
      const c = b.getCenter(new THREE.Vector3());
      const v = THREE.MathUtils.degToRad(fovGraus);
      const tanV = Math.tan(v / 2);
      const tanH = tanV * aspecto;
      const tam = b.getSize(new THREE.Vector3());
      const d = Math.max(tam.x / 2 / tanH, tam.y / 2 / tanV) * 1.08 + tam.z;
      return { pos: new THREE.Vector3(c.x, c.y + 0.15, b.min.z + d), alvo: c };
    }
    const c = new THREE.Vector3(L / 2, H * 0.4, P / 2);
    const r = Math.sqrt(L * L + P * P + H * H) / 2;
    return enquadrarEsfera(c, r, new THREE.Vector3(0.55, 0.75, 0.9), aspecto, fovGraus);
  }

  // ---------- foco num móvel ----------
  // Câmera de frente para o móvel, na mesma escala que a interface usa para pôr os botões por cima.
  function posicaoFoco() {
    const it = grupos.get(foco);
    const w = palco.clientWidth;
    const h = palco.clientHeight;
    if (!it || !w || !h) return null;
    const { largura, altura, profundidade } = it.movel;
    const e = enquadrarFrente(it.movel, w, h);
    const dist = (h / 2) / (Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * e.escala);
    const desvio = camera.view?.enabled ? camera.view.offsetY : 0;
    const y = altura / 2 - (h / 2 - desvio - (e.y + (altura * e.escala) / 2)) / e.escala;
    it.g.updateMatrixWorld(true);
    return {
      pos: it.g.localToWorld(new THREE.Vector3(largura / 2, y, profundidade + dist)),
      alvo: it.g.localToWorld(new THREE.Vector3(largura / 2, y, profundidade)),
    };
  }
  // Com foco, só aparecem o móvel, o piso e a parede em que ele está.
  function aplicarFoco() {
    const it = foco ? grupos.get(foco) : null;
    // o forno aparece no vão da torre
    const dentro = it ? new Set(apoiadosEm(it.movel, comodoAtual, catalogo).map((m) => m.id)) : null;
    grupos.forEach((x, id) => { x.g.visible = !it || id === foco || dentro.has(id); });
    grupoComodo?.children.forEach((o) => { o.visible = !it || o.name === 'piso' || o.name === `parede_${it.movel.parede}`; });
    controles.enabled = !it;
    controles.maxPolarAngle = it ? Math.PI : Math.PI * 0.495;
    controles.minDistance = it ? 0.1 : 0.8;
    atualizarRealce();
    sombraSuja = true;
  }
  // O móvel de perto, um pouco de lado, ainda no lugar dele no cômodo.
  function posicaoPerto() {
    const it = grupos.get(perto);
    const { largura, altura, profundidade } = it.movel;
    it.g.updateMatrixWorld(true);
    const c = it.g.localToWorld(new THREE.Vector3(largura / 2, altura / 2, profundidade / 2));
    const dir = new THREE.Vector3(0.5, 0.42, 1).applyQuaternion(it.g.quaternion);
    const r = Math.max(0.5, Math.hypot(largura, altura, profundidade) / 2) * 1.12;
    c.y -= r * 0.14; // os botões da câmera ocupam o pé da tela
    return enquadrarEsfera(c, r, dir, camera.aspect, camera.fov);
  }
  function aproximar(id) {
    if (!grupos.has(id)) return;
    foco = null;
    perto = id;
    aplicarFoco();
    irPara(posicaoPerto(), 0.6);
  }
  // De perto, some o móvel que ficar entre a câmera e o que está em edição.
  const raioPerto = new THREE.Ray();
  function esconderDaFrente(cam) {
    const it = grupos.get(perto);
    if (!it) return;
    const { largura, altura, profundidade } = it.movel;
    const alvos = [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]
      .map(([x, y]) => it.g.localToWorld(new THREE.Vector3(largura * x, altura * y, profundidade)));
    const p = new THREE.Vector3();
    const segura = suporteDe(it.movel, comodoAtual, catalogo)?.id;
    grupos.forEach((x, id) => {
      if (id === perto || id === segura) return;
      x.caixa ??= new THREE.Box3().setFromObject(x.g);
      x.g.visible = !x.caixa.containsPoint(cam.position) && !alvos.some((a) => {
        raioPerto.origin.copy(cam.position);
        raioPerto.direction.copy(a).sub(cam.position).normalize();
        return raioPerto.intersectBox(x.caixa, p) && p.distanceTo(cam.position) < a.distanceTo(cam.position) - 0.01;
      });
    });
  }
  // Tira da frente as paredes que ficariam entre a câmera e o cômodo.
  function esconderParedes(cam) {
    if (!grupoComodo || foco) return;
    if (perto) esconderDaFrente(cam);
    const { largura: L, profundidade: P } = comodoAtual;
    const ve = [cam.position.z > 0, cam.position.x < L, cam.position.z < P, cam.position.x > 0];
    grupoComodo.children.forEach((o) => {
      const n = o.userData.parede ?? (o.name.startsWith('parede_') ? Number(o.name.slice(7)) : null);
      if (n !== null && n !== 2) o.visible = ve[n];
    });
  }
  function irPara({ pos, alvo }, dur) {
    Object.assign(tween, { ativo: true, t: 0, dur: reduzMov ? 0.001 : dur, p0: camera.position.clone(), p1: pos, a0: controles.target.clone(), a1: alvo });
    pedir();
  }
  function focar(id) {
    if (!grupos.has(id)) return;
    foco = id;
    perto = null;
    aplicarFoco();
    const p = posicaoFoco();
    if (p) irPara(p, 0.5);
  }
  function desfocar() {
    if (!foco && !perto) return;
    foco = null;
    perto = null;
    aplicarFoco();
    vista('perspectiva');
  }

  const tween = { ativo: false };
  function vista(nome) {
    if (!comodoAtual) return;
    if (perto) { perto = null; aplicarFoco(); }
    irPara(posicaoVista(nome), 0.8);
  }

  function atualizarRealce() {
    const item = selecionado && grupos.get(selecionado);
    if (!item || foco) { realce.visible = false; return; }
    item.g.updateMatrixWorld(true);
    realce.box.setFromObject(item.g);
    realce.box.expandByScalar(0.01);
    realce.material.color.set(conflitos.has(selecionado) ? COR_CONFLITO : COR_SELECAO);
    realce.visible = true;
  }

  function desenhar(projeto, comodoId) {
    const comodo = projeto.comodos.find((c) => c.id === comodoId) ?? projeto.comodos[0];
    if (!comodo) return;
    const trocouComodo = !comodoAtual || comodoAtual.id !== comodo.id;
    comodoAtual = comodo;
    const chave = JSON.stringify([comodo.id, comodo.largura, comodo.profundidade, comodo.altura, comodo.obstaculos, comodo.corParede, comodo.piso]);
    if (chave !== chaveComodo) {
      if (grupoComodo) { cena.remove(grupoComodo); descartarObjeto(grupoComodo); }
      grupoComodo = construirComodo(THREE, comodo, base);
      vestirComodo(grupoComodo, comodo);
      grupoComodo.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = o.name.startsWith('obstaculo'); } });
      cena.add(grupoComodo);
      const mudouTamanho = !chaveComodo || trocouComodo;
      chaveComodo = chave;
      enquadrar();
      // as posições dos móveis dependem das medidas do cômodo
      grupos.forEach((it) => { cena.remove(it.g); descartarObjeto(it.g); });
      grupos.clear();
      if (mudouTamanho) {
        const { pos, alvo } = posicaoVista('perspectiva');
        camera.position.copy(pos);
        controles.target.copy(alvo);
        controles.update();
      }
    }
    // Reconstrói só os móveis que mudaram
    const vivos = new Set();
    for (const m of comodo.moveis) {
      vivos.add(m.id);
      const furos = furosDe(m, comodo, catalogo);
      const json = JSON.stringify([m, furos]);
      const atual = grupos.get(m.id);
      if (atual && atual.json === json) continue;
      if (atual) { cena.remove(atual.g); descartarObjeto(atual.g); }
      const { g, pecas } = montarMovel(m, furos);
      // quem está mexendo com as portas abertas continua vendo o móvel aberto
      if (atual?.pecas.some((p) => p.para === 1)) pecas.forEach((p) => { p.t = 1; p.para = 1; aplicarPeca(p); });
      cena.add(g);
      grupos.set(m.id, { json, g, pecas, movel: m });
    }
    for (const [id, it] of grupos) {
      if (!vivos.has(id)) { cena.remove(it.g); descartarObjeto(it.g); grupos.delete(id); }
    }
    if (selecionado && !grupos.has(selecionado)) selecionado = null;
    if ((foco && !grupos.has(foco)) || (perto && !grupos.has(perto))) desfocar(); else aplicarFoco();
    pedir();
  }

  function definirConflitos(ids) {
    conflitos = new Set(ids);
    atualizarRealce();
    pedir();
  }

  function selecionar(id) {
    selecionado = id && grupos.has(id) ? id : null;
    atualizarRealce();
    pedir();
  }

  function alternarPortas(id) {
    const lista = id ? [grupos.get(id)].filter(Boolean) : [...grupos.values()];
    const pecas = lista.flatMap((it) => it.pecas);
    const abrir = !pecas.some((p) => p.para === 1);
    pecas.forEach((p) => { p.para = abrir ? 1 : 0; });
    pedir();
    return abrir;
  }

  // O móvel (ou, sem id, algum deles) está com portas ou gavetas abertas?
  function abertas(id) {
    const lista = id ? [grupos.get(id)].filter(Boolean) : [...grupos.values()];
    return lista.some((it) => it.pecas.some((p) => p.para === 1));
  }

  function aplicarPeca(p) {
    const k = easeInOut(p.t);
    if (p.tipo === 'porta') p.o.rotation[p.eixo] = p.rot0 + p.delta * k;
    else p.o.position.z = p.z0 + p.curso * k;
  }

  function desenharQuadro(agora) {
    quadro = 0;
    const dt = Math.min(0.05, ultimo ? (agora - ultimo) / 1000 : 0.016);
    ultimo = agora;
    let continuar = false;
    for (const it of grupos.values()) {
      for (const p of it.pecas) {
        if (p.t === p.para) continue;
        const passo = dt / (reduzMov ? 0.001 : (p.tipo === 'porta' ? 0.6 : 0.45));
        p.t = p.para > p.t ? Math.min(p.para, p.t + passo) : Math.max(p.para, p.t - passo);
        aplicarPeca(p);
        sombraSuja = true;
        continuar = true;
      }
    }
    if (tween.ativo) {
      tween.t = Math.min(1, tween.t + dt / tween.dur);
      const k = easeInOut(tween.t);
      camera.position.lerpVectors(tween.p0, tween.p1, k);
      controles.target.lerpVectors(tween.a0, tween.a1, k);
      if (tween.t >= 1) tween.ativo = false;
      continuar = true;
    }
    if (controles.update()) continuar = true;
    esconderParedes(camera);
    if (sombraSuja) { renderer.shadowMap.needsUpdate = true; sombraSuja = false; }
    renderer.render(cena, camera);
    if (continuar) pedir(); else ultimo = 0;
  }

  // ---------- tamanho ----------
  const palco = canvas.parentElement;
  function redimensionar() {
    const w = palco.clientWidth;
    const h = palco.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 62 : 50;
    // no celular os botões da câmera ficam embaixo: o cômodo sobe um pouco para não ficar atrás deles
    if (innerWidth < 1000 && h > 220) camera.setViewOffset(w, h, 0, 24, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    const p = foco && posicaoFoco();
    if (p) {
      tween.ativo = false;
      camera.position.copy(p.pos);
      controles.target.copy(p.alvo);
      controles.update();
    }
    esconderParedes(camera);
    // mudar o tamanho limpa o canvas: desenha já, para não piscar enquanto o painel sobe e desce.
    // Sem o mapa de sombras pronto, o piso e as paredes não seriam desenhados.
    if (sombraSuja) { renderer.shadowMap.needsUpdate = true; sombraSuja = false; }
    renderer.render(cena, camera);
    pedir();
  }
  const ro = new ResizeObserver(redimensionar);
  ro.observe(palco);
  on(document, 'visibilitychange', () => {
    ativo = !document.hidden;
    if (ativo) pedir(); else if (quadro) { cancelAnimationFrame(quadro); quadro = 0; }
  });

  // ---------- toque, seleção e arraste ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function raio(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray;
  }
  function acertar(e) {
    const alvos = [...grupos.values()].map((it) => it.g).filter((g) => g.visible);
    const hit = raio(e).intersectObjects(alvos, true)[0];
    if (!hit) return null;
    let o = hit.object;
    let peca = null;
    while (o && !o.userData.movelId) {
      if (!peca && o.userData.peca) peca = o.userData.peca;
      o = o.parent;
    }
    return o ? { id: o.userData.movelId, peca, ponto: hit.point } : null;
  }

  let ini = null;
  let arraste = null;
  const plano = new THREE.Plane();
  const ponto = new THREE.Vector3();

  function novaPosicao(e) {
    if (!raio(e).ray.intersectPlane(plano, ponto)) return null;
    const { movel } = arraste;
    const dx = ponto.x - arraste.p0.x;
    const dz = ponto.z - arraste.p0.z;
    if (movel.parede === null || movel.parede === undefined) {
      const girado = movel.rotacao === 90 || movel.rotacao === 270;
      const lx = girado ? movel.profundidade : movel.largura;
      const lz = girado ? movel.largura : movel.profundidade;
      const lim = (v, max) => Math.round(Math.min(Math.max(0, max), Math.max(0, arred(v))) * 1000) / 1000;
      return { x: lim(movel.x + dx, comodoAtual.largura - lx), z: lim(movel.z + dz, comodoAtual.profundidade - lz) };
    }
    const aoLongo = movel.parede % 2 === 0 ? dx : dz;
    const comprimento = movel.parede % 2 === 0 ? comodoAtual.largura : comodoAtual.profundidade;
    const vizinhos = comodoAtual.moveis.filter((m) => m.id !== movel.id && m.parede === movel.parede
      && m.elevacao < movel.elevacao + movel.altura && movel.elevacao < m.elevacao + m.altura);
    return { parede: movel.parede, posicao: encaixarNaParede(movel.posicao + aoLongo, movel.largura, comprimento, vizinhos) };
  }

  on(canvas, 'pointerdown', (e) => {
    if (ini) return;
    ini = { x: e.clientX, y: e.clientY, id: e.pointerId, moveu: false, hit: acertar(e) };
    // Arraste só no móvel já selecionado: o resto do gesto gira a câmera
    if (ini.hit && ini.hit.id === selecionado) {
      const it = grupos.get(selecionado);
      plano.set(new THREE.Vector3(0, 1, 0), -ini.hit.ponto.y);
      arraste = { movel: it.movel, g: it.g, p0: ini.hit.ponto.clone(), nova: null };
      controles.enabled = false;
      canvas.setPointerCapture(e.pointerId);
    }
  });
  on(canvas, 'pointermove', (e) => {
    if (!ini || e.pointerId !== ini.id) return;
    if (!ini.moveu && Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > ARRASTE_MIN) ini.moveu = true;
    if (!arraste || !ini.moveu) return;
    const nova = novaPosicao(e);
    if (!nova) return;
    arraste.nova = nova;
    posicionarMovel(arraste.g, { ...arraste.movel, ...nova }, comodoAtual);
    atualizarRealce();
    sombraSuja = true;
    pedir();
  });
  const soltar = (e) => {
    if (!ini || e.pointerId !== ini.id) return;
    const { hit, moveu } = ini;
    ini = null;
    controles.enabled = !foco;
    if (arraste) {
      const { movel, nova } = arraste;
      arraste = null;
      if (moveu && nova) { aoMover(movel.id, nova); return; }
    }
    if (moveu || e.type === 'pointercancel') return;
    if (!hit) { if (selecionado) aoSelecionar(null); return; }
    if (hit.peca) {
      hit.peca.para = hit.peca.para ? 0 : 1;
      pedir();
      aoAbrir();
    }
    if (hit.id !== selecionado) aoSelecionar(hit.id);
  };
  on(canvas, 'pointerup', soltar);
  on(canvas, 'pointercancel', soltar);

  // ---------- imagens ----------
  function paraBlob(tipo, qualidade) {
    return new Promise((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error('Falha ao gerar a imagem.'))), tipo, qualidade));
  }

  function fotoAtual() {
    renderer.render(cena, camera);
    // toBlob copia o quadro na hora da chamada, ainda no mesmo ciclo do render
    return paraBlob('image/png');
  }

  async function renderizarPara(largura, altura, nomeVista = 'perspectiva', { portasFechadas = true, qualidade = 0.82 } = {}) {
    if (!comodoAtual) throw new Error('Nenhum cômodo para renderizar.');
    const salvo = [];
    if (portasFechadas) {
      for (const it of grupos.values()) {
        for (const p of it.pecas) {
          salvo.push([p, p.t, p.para]);
          p.t = 0; p.para = 0;
          aplicarPeca(p);
        }
      }
    }
    const focoAntes = foco;
    if (foco) { foco = null; aplicarFoco(); }
    const realceVisivel = realce.visible;
    realce.visible = false;
    const pr = renderer.getPixelRatio();
    const aspecto = largura / altura;
    let cam;
    if (nomeVista === 'cima') {
      const { largura: L, profundidade: P } = comodoAtual;
      const m = 0.4;
      let w = L + 2 * m;
      let h = P + 2 * m;
      if (w / h > aspecto) h = w / aspecto; else w = h * aspecto;
      cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 100);
      cam.position.set(L / 2, comodoAtual.altura + 5, P / 2);
      cam.up.set(0, 0, -1);
      cam.lookAt(L / 2, 0, P / 2);
    } else {
      cam = new THREE.PerspectiveCamera(50, aspecto, 0.05, 120);
      const { pos, alvo } = posicaoVista(nomeVista, aspecto, 50);
      cam.position.copy(pos);
      cam.lookAt(alvo);
    }
    esconderParedes(cam);
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(1);
    renderer.setSize(largura, altura, false);
    renderer.render(cena, cam);
    const blob = paraBlob('image/jpeg', qualidade);
    // devolve a tela ao estado de antes no mesmo ciclo (o usuário não vê a troca)
    renderer.setPixelRatio(pr);
    realce.visible = realceVisivel;
    salvo.forEach(([p, t, para]) => { p.t = t; p.para = para; aplicarPeca(p); });
    if (focoAntes) { foco = focoAntes; aplicarFoco(); }
    sombraSuja = true;
    redimensionar();
    renderer.render(cena, camera);
    return blob;
  }

  function destruir() {
    ativo = false;
    if (quadro) cancelAnimationFrame(quadro);
    ro.disconnect();
    ac.abort();
    controles.dispose();
    cena.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    [...matsMDF.values(), ...matsPux.values(), ...matsCor.values(), ...Object.values(base), matPiso, matRodape, ...matsParede].forEach((m) => m.dispose());
    texturas.forEach((t) => t.dispose());
    if (envRT) envRT.dispose();
    fundo.dispose();
    renderer.dispose();
  }

  // Ponto da tela (clientX/Y) no centro da frente do móvel, na câmera atual (usado em testes e dicas).
  function pontoNaTela(id) {
    const it = grupos.get(id);
    if (!it) return null;
    const { largura, altura, profundidade } = it.movel;
    const p = new THREE.Vector3(largura / 2, altura / 2, profundidade).applyMatrix4(it.g.matrixWorld).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  redimensionar();
  return { desenhar, selecionar, vista, focar, aproximar, desfocar, abertas, alternarPortas, renderizarPara, fotoAtual, destruir, definirConflitos, pontoNaTela };
}
