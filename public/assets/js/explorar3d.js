// Explorar em 3D: ambientes interativos (three.js r187, carregado só ao clicar em "Entrar")
const AMBIENTES = [
  { id: 'cozinha', nome: 'Cozinha', entrar: 'Entrar na cozinha' },
  { id: 'sala', nome: 'Sala', entrar: 'Entrar na sala' },
  { id: 'quarto', nome: 'Quarto', entrar: 'Entrar no quarto' },
  { id: 'banheiro', nome: 'Banheiro', entrar: 'Entrar no banheiro' },
  { id: 'lavanderia', nome: 'Lavanderia', entrar: 'Entrar na lavanderia' },
  { id: 'area_gourmet', nome: 'Área gourmet', entrar: 'Entrar na área gourmet' },
];
const raiz = document.querySelector('.x3d');
if (raiz) iniciarCapa(raiz);

function iniciarCapa(sec) {
  const app = sec.querySelector('.x3d-app');
  const btEntrar = sec.querySelector('.x3d-entrar');
  const carga = sec.querySelector('.x3d-carga');
  const barra = sec.querySelector('.x3d-carga-barra');
  const erro = sec.querySelector('.x3d-erro');
  const listaAmb = sec.querySelector('.x3d-ambientes');
  const imgCapa = sec.querySelector('.x3d-capa img');
  const srcCapa = sec.querySelector('.x3d-capa source');
  let ocupado = false, libs = null, descartar = null;

  const progresso = (p) => {
    const v = Math.round(Math.max(0, Math.min(1, p)) * 100);
    barra.style.transform = 'scaleX(' + v / 100 + ')';
    carga.setAttribute('aria-valuenow', String(v));
  };

  // Ambiente inicial: ?ambiente=sala (se existir na lista)
  const pedido = new URLSearchParams(location.search).get('ambiente');
  let atual = AMBIENTES.find((a) => a.id === pedido) || AMBIENTES[0];

  const trocarCapa = (a) => {
    srcCapa.srcset = 'assets/img/3d/' + a.id + '-render-800.webp 800w, assets/img/3d/' + a.id + '-render.webp 1600w';
    imgCapa.src = 'assets/img/3d/' + a.id + '-render-800.webp';
    imgCapa.alt = 'Render do ambiente ' + a.nome.toLowerCase() + ' planejado em MDF';
    btEntrar.textContent = a.entrar;
  };

  // Seletor de ambientes (radios); some o que não tiver GLB publicado
  const radios = AMBIENTES.map((a) => {
    const lb = document.createElement('label');
    lb.className = 'x3d-chip';
    const inp = document.createElement('input');
    inp.type = 'radio'; inp.name = 'x3d-amb'; inp.value = a.id; inp.checked = a === atual;
    const tx = document.createElement('span');
    tx.textContent = a.nome;
    lb.append(inp, tx);
    listaAmb.append(lb);
    inp.addEventListener('change', () => { if (inp.checked) escolher(a); });
    // a build pode informar quais GLBs existem (data-ambientes="cozinha,sala"); senão, confere com HEAD
    const conhecidos = (sec.dataset.ambientes || '').split(',').map((x) => x.trim()).filter((x) => x && !x.includes('{'));
    const checar = conhecidos.length
      ? (conhecidos.includes(a.id) ? Promise.resolve({ ok: true }) : Promise.reject(new Error('ausente')))
      : fetch('assets/3d/' + a.id + '.glb', { method: 'HEAD' });
    checar
      .then((r) => { if (!r.ok) throw 0; a.ok = true; })
      .catch(() => {
        lb.hidden = true;
        if (a === atual) {
          const outro = AMBIENTES.find((b) => b.ok) || AMBIENTES[0];
          if (outro !== a) { const r = radios[AMBIENTES.indexOf(outro)]; r.checked = true; escolher(outro); }
        }
      })
      .finally(() => { listaAmb.hidden = AMBIENTES.filter((b) => b.ok).length < 2; });
    return inp;
  });
  listaAmb.hidden = true;
  // sem render próprio ainda: usa a capa da cozinha
  imgCapa.addEventListener('error', () => {
    if (/cozinha-render/.test(imgCapa.currentSrc || imgCapa.src)) return;
    srcCapa.srcset = 'assets/img/3d/cozinha-render-800.webp 800w, assets/img/3d/cozinha-render.webp 1600w';
    imgCapa.src = 'assets/img/3d/cozinha-render-800.webp';
  });
  trocarCapa(atual);

  async function escolher(a) {
    atual = a;
    const u = new URL(location.href);
    u.searchParams.set('ambiente', a.id);
    history.replaceState(null, '', u);
    if (!descartar && !ocupado) { trocarCapa(a); return; }
    await abrir();
  }

  async function abrir() {
    if (ocupado) return;
    ocupado = true;
    const a = atual;
    erro.hidden = true;
    carga.hidden = false;
    btEntrar.disabled = true;
    radios.forEach((r) => { r.disabled = true; });
    if (descartar) { descartar(); descartar = null; }
    trocarCapa(a);
    app.dataset.estado = 'carregando';
    progresso(0.03);
    try {
      if (!libs) {
        // em sequência: menos conexões simultâneas em servidores simples
        const THREE = await import('../vendor/three/three.module.min.js');
        const { OrbitControls } = await import('../vendor/three/addons/controls/OrbitControls.js');
        const { GLTFLoader } = await import('../vendor/three/addons/loaders/GLTFLoader.js');
        const { RoomEnvironment } = await import('../vendor/three/addons/environments/RoomEnvironment.js');
        libs = { THREE, OrbitControls, GLTFLoader, RoomEnvironment };
      }
      progresso(0.15);
      descartar = await montar(sec, libs, a, (p) => progresso(0.15 + p * 0.85));
      app.dataset.estado = 'pronto';
      carga.hidden = true;
      // o ambiente aparece inteiro, com as opções junto
      const r = sec.querySelector('.x3d-palco').getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight * .75) {
        app.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
    } catch (e) {
      console.warn('[explorar3d]', e);
      app.dataset.estado = 'capa';
      carga.hidden = true;
      btEntrar.disabled = false;
      sec.querySelector('.x3d-entrar-wrap').hidden = false;
      erro.textContent = 'Não foi possível abrir o 3D neste aparelho. Tente de novo ou veja a foto acima.';
      erro.hidden = false;
    }
    radios.forEach((r) => { r.disabled = false; });
    ocupado = false;
    if (atual !== a) abrir();
  }

  btEntrar.addEventListener('click', abrir);
}

const PUXADORES = {
  gola: { cor: '#b7bbbf', metal: 0.9, rug: 0.35 },
  cava: { cor: '#2a2018', metal: 0, rug: 0.8 },
  preto: { cor: '#1b1b1b', metal: 0.2, rug: 0.55 },
  dourado: { cor: '#b98d34', metal: 1, rug: 0.35 },
  inox: { cor: '#c4c8cc', metal: 1, rug: 0.3 },
  push: null,
};
const NOMES_ELETRO = { geladeira: 'Geladeira', cooktop: 'Cooktop', forno: 'Forno', coifa: 'Coifa' };
const CATALOGO_RESERVA = {
  mdf: [
    { id: 'carvalho-nordico', nome: 'Carvalho Nórdico', marca: 'Guararapes', tipo: 'madeirado', base: '#d2b994', veio: '#a88a62' },
    { id: 'branco-diamante', nome: 'Branco Diamante', marca: 'Duratex', tipo: 'unicolor', base: '#f2f1ec' },
  ],
  puxadores: [{ id: 'gola', nome: 'Perfil gola em alumínio' }, { id: 'push', nome: 'Sem puxador (toque)' }],
};

async function carregarCatalogo() {
  try {
    const r = await fetch('assets/data/acabamentos.json', { cache: 'force-cache' });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    if (!Array.isArray(d.mdf) || !d.mdf.length) throw new Error('vazio');
    return { mdf: d.mdf, puxadores: (d.puxadores || []).filter((p) => p.id in PUXADORES) };
  } catch (e) {
    return CATALOGO_RESERVA;
  }
}

// Textura de madeira procedural: veio vertical que se repete
function texturaMadeira(THREE, base, veio, semente) {
  const w = 256, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  let s = semente || 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = veio;
  for (let i = 0; i < 70; i++) {
    const x0 = rnd() * w;
    const amp = 2 + rnd() * 7;
    const freq = 0.5 + rnd() * 1.5;
    const fase = rnd() * Math.PI * 2;
    g.globalAlpha = 0.08 + rnd() * 0.3;
    g.lineWidth = 0.6 + rnd() * 2.6;
    g.beginPath();
    for (let y = 0; y <= h; y += 8) {
      // período múltiplo da altura para emendar sem costura
      const x = x0 + Math.sin((y / h) * Math.PI * 2 * Math.round(freq * 2) + fase) * amp;
      if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
    // cópia deslocada para emendar na horizontal
    if (x0 < 12 || x0 > w - 12) {
      g.save(); g.translate(x0 < 12 ? w : -w, 0); g.stroke(); g.restore();
    }
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

async function montar(sec, libs, amb, aoProgresso) {
  const { THREE, OrbitControls, GLTFLoader, RoomEnvironment } = libs;
  const ac = new AbortController();
  const on = (el, ev, fn, o) => el.addEventListener(ev, fn, Object.assign({ signal: ac.signal }, o));
  sec.querySelectorAll('[data-lista]').forEach((el) => { el.textContent = ''; });
  const palco = sec.querySelector('.x3d-palco');
  const canvas = sec.querySelector('.x3d-canvas');
  const painel = sec.querySelector('.x3d-painel');
  const barraCam = sec.querySelector('.x3d-barra');
  const dpad = sec.querySelector('.x3d-dpad');
  const dica = sec.querySelector('.x3d-dica');
  const linkOrc = sec.querySelector('.x3d-orcar');
  const numero = (sec.dataset.whatsapp || '').replace(/\D/g, '');
  const toque = matchMedia('(pointer: coarse)').matches;
  const reduzMov = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const celular = toque || innerWidth < 760;

  const catalogoP = carregarCatalogo();

  // Renderizador
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !celular || devicePixelRatio < 2, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, celular ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const cena = new THREE.Scene();
  cena.background = new THREE.Color('#e9e6e0');
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  cena.environment = envRT.texture;
  cena.environmentIntensity = 0.8;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 60);

  // Modelo
  const loader = new GLTFLoader();
  const gltf = await new Promise((ok, falha) => {
    loader.load('assets/3d/' + amb.id + '.glb', ok, (ev) => {
      if (ev.lengthComputable && ev.total) aoProgresso((ev.loaded / ev.total) * 0.9);
    }, falha);
  });
  const modelo = gltf.scene;
  cena.add(modelo);
  modelo.updateMatrixWorld(true);

  const caixa = new THREE.Box3().setFromObject(modelo);
  const tam = caixa.getSize(new THREE.Vector3());
  const centro = caixa.getCenter(new THREE.Vector3());
  const piso = caixa.min.y;

  // Luz principal com sombra suave
  const sol = new THREE.DirectionalLight('#fff4e6', 1.6);
  sol.position.set(centro.x + tam.x * 0.4, piso + Math.max(tam.y, 2.5) * 1.6, centro.z + Math.max(tam.z, 2) * 1.2);
  sol.target.position.copy(centro);
  sol.castShadow = true;
  const sm = celular ? 1024 : 2048;
  sol.shadow.mapSize.set(sm, sm);
  const ext = Math.max(tam.x, tam.z) * 0.75 + 0.5;
  Object.assign(sol.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 0.1, far: 30 });
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.02;
  sol.shadow.radius = 4;
  cena.add(sol, sol.target);
  cena.add(new THREE.HemisphereLight('#ffffff', '#b9a58c', 0.35));

  // Coleta dos nós e materiais do contrato
  const mats = { MDF: [], LED: [], Puxador: [] };
  const portas = [], gavetas = [], puxadores = [], eletros = [], leds = [], cams = {};
  const clicaveis = [];
  let temUV = false;
  const vistosMat = new Set();
  modelo.traverse((o) => {
    const n = o.name || '';
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (!m || vistosMat.has(m)) return;
        vistosMat.add(m);
        const base = (m.name || '').replace(/\.\d+$/, '');
        if (mats[base]) mats[base].push(m);
      });
      if (o.geometry && o.geometry.attributes.uv) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        if (ms.some((m) => m && /^MDF(\.\d+)?$/.test(m.name || ''))) temUV = true;
      }
    }
    if (/^porta_/.test(n)) portas.push(o);
    else if (/^gaveta_/.test(n)) gavetas.push(o);
    else if (/^puxador_/.test(n)) puxadores.push(o);
    else if (/^eletro_/.test(n)) eletros.push(o);
    else if (/^led_/.test(n)) leds.push(o);
    else if (/^cam_/.test(n)) cams[n.slice(4)] = o;
  });
  // sub-peças (gaveta_1_fundo, eletro_x_porta...) ficam com o grupo de cima
  const soTopo = (lista) => lista.filter((o) => { for (let p = o.parent; p; p = p.parent) if (lista.includes(p)) return false; return true; });
  [portas, gavetas, eletros].forEach((l) => { const t = soTopo(l); l.length = 0; l.push(...t); });
  mats.LED.forEach((m) => { m.userData.emissivaOriginal = m.emissiveIntensity || 1; });

  // Peças móveis: guardam o estado fechado e animam até o alvo
  const moveis = [];
  const registrar = (o, tipo) => {
    const ex = o.userData || {};
    const item = { o, tipo, t: 0, de: 0, para: 0, inicio: 0, rot0: o.rotation.clone(), pos0: o.position.clone() };
    if (tipo === 'porta') {
      const ang = THREE.MathUtils.degToRad(Number(ex.angulo) || 95);
      const abre = String(ex.abre || 'esquerda').toLowerCase();
      item.eixo = abre === 'cima' ? 'x' : 'y';
      // dobradiça à esquerda gira para -Y; à direita para +Y; basculante sobe girando em -X (abre para +Z)
      item.delta = abre === 'direita' ? ang : -ang;
    } else {
      item.curso = Number(ex.curso) || 0.4;
    }
    o.userData.movel = item;
    moveis.push(item);
    o.traverse((m) => { if (m.isMesh) clicaveis.push(m); });
  };
  portas.forEach((o) => registrar(o, 'porta'));
  gavetas.forEach((o) => registrar(o, 'gaveta'));

  // Luz pontual quente junto das fitas (no máximo 3, sem sombra)
  const luzesLed = leds.slice(0, 3).map((o) => {
    const p = new THREE.PointLight('#ffcf8a', 1.2, 2.2, 2);
    o.getWorldPosition(p.position);
    p.position.y -= 0.05;
    cena.add(p);
    return p;
  });

  // Controles
  const controles = new OrbitControls(camera, canvas);
  controles.enableDamping = !reduzMov;
  controles.dampingFactor = 0.08;
  controles.minPolarAngle = 0.05;
  controles.maxPolarAngle = Math.PI * 0.495;
  controles.minDistance = 0.6;
  controles.maxDistance = Math.max(tam.x, tam.y, tam.z) * 2.6 + 2;
  controles.screenSpacePanning = false;

  const posVazio = (nome) => (cams[nome] ? cams[nome].getWorldPosition(new THREE.Vector3()) : null);
  const alvo = posVazio('alvo') || new THREE.Vector3(centro.x, piso + Math.min(tam.y, 2.2) * 0.45, centro.z);
  const dist = Math.max(tam.x, tam.y) * 1.25 + 1;
  const presets = {
    frente: posVazio('frente') || new THREE.Vector3(centro.x, piso + 1.6, caixa.max.z + dist),
    cima: posVazio('cima') || new THREE.Vector3(centro.x, piso + Math.max(tam.y, 2.4) + dist * 0.9, centro.z + 0.4),
    dentro: posVazio('dentro') || new THREE.Vector3(centro.x + tam.x * 0.15, piso + 1.6, caixa.max.z + 0.6),
  };
  // Celular em pé: a câmera feita para tela larga corta os lados do móvel; recua e sobe um pouco para caber o conjunto
  if (palco.clientWidth < palco.clientHeight * 1.1) {
    presets.frente.sub(alvo).multiplyScalar(1.35).add(alvo);
    presets.frente.y += 0.35;
  }
  camera.position.copy(presets.frente);
  controles.target.copy(alvo);
  controles.update();

  // Limites para andar e para o alvo do orbit
  const margem = 0.25;
  const lim = {
    x0: caixa.min.x + margem, x1: caixa.max.x - margem,
    z0: caixa.min.z + margem, z1: caixa.max.z + 1.2,
  };
  if (lim.x1 - lim.x0 < 1) { lim.x0 = centro.x - 0.5; lim.x1 = centro.x + 0.5; }
  if (lim.z1 - lim.z0 < 1) { lim.z0 = centro.z - 0.5; lim.z1 = centro.z + 0.5; }
  const limitarAlvo = () => {
    const t = controles.target;
    t.x = THREE.MathUtils.clamp(t.x, caixa.min.x, caixa.max.x);
    t.y = THREE.MathUtils.clamp(t.y, piso + 0.1, caixa.max.y);
    t.z = THREE.MathUtils.clamp(t.z, caixa.min.z, caixa.max.z + 1);
    if (camera.position.y < piso + 0.15) camera.position.y = piso + 0.15;
  };

  // Laço de renderização sob demanda
  let quadro = 0, ativo = true, sombraSuja = true, ultimo = 0;
  const pedir = () => { if (!quadro && ativo) quadro = requestAnimationFrame(desenhar); };
  controles.addEventListener('change', () => { limitarAlvo(); pedir(); });

  const tween = { ativo: false };
  const teclas = new Set();
  const andar = { on: false, yaw: 0, pitch: 0 };

  function desenhar(agora) {
    quadro = 0;
    const dt = Math.min(0.05, ultimo ? (agora - ultimo) / 1000 : 0.016);
    ultimo = agora;
    let continuar = false;

    // portas e gavetas
    for (const it of moveis) {
      if (it.t === it.para) continue;
      const dur = reduzMov ? 1 : (it.tipo === 'porta' ? 0.7 : 0.5);
      const passo = dt / dur;
      it.t = it.para > it.t ? Math.min(it.para, it.t + passo) : Math.max(it.para, it.t - passo);
      const k = easeInOut(it.t);
      if (it.tipo === 'porta') it.o.rotation[it.eixo] = it.rot0[it.eixo] + it.delta * k;
      else it.o.position.z = it.pos0.z + it.curso * k;
      sombraSuja = true;
      continuar = true;
    }

    // transição de câmera
    if (tween.ativo) {
      tween.t = Math.min(1, tween.t + dt / tween.dur);
      const k = easeInOut(tween.t);
      camera.position.lerpVectors(tween.p0, tween.p1, k);
      controles.target.lerpVectors(tween.a0, tween.a1, k);
      if (tween.t >= 1) tween.ativo = false;
      continuar = true;
    }

    if (andar.on) {
      continuar = moverAndando(dt) || continuar;
      atualizarOlhar();
    } else if (controles.update()) {
      continuar = true;
    }

    if (sombraSuja) { renderer.shadowMap.needsUpdate = true; sombraSuja = false; }
    renderer.render(cena, camera);
    if (continuar) pedir(); else ultimo = 0;
  }

  // Tamanho
  const redimensionar = () => {
    const w = palco.clientWidth, h = palco.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 62 : 50;
    camera.updateProjectionMatrix();
    pedir();
  };
  const ro = new ResizeObserver(redimensionar);
  ro.observe(palco);

  // Pausa com a aba oculta ou fora da tela
  const visib = () => {
    ativo = !document.hidden;
    if (ativo) pedir(); else if (quadro) { cancelAnimationFrame(quadro); quadro = 0; }
  };
  on(document, 'visibilitychange', visib);

  // Câmeras prontas
  const btsCam = [...barraCam.querySelectorAll('[data-cam]')];
  const btAndar = barraCam.querySelector('[data-andar]');
  const irPara = (nome) => {
    if (andar.on) alternarAndar(false);
    btsCam.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cam === nome)));
    const p1 = presets[nome];
    const a1 = nome === 'dentro' && cams.dentro && !cams.alvo ? new THREE.Vector3(centro.x, piso + 0.9, centro.z) : alvo;
    Object.assign(tween, { ativo: true, t: 0, dur: reduzMov ? 0.001 : 0.9, p0: camera.position.clone(), p1: p1.clone(), a0: controles.target.clone(), a1: a1.clone() });
    pedir();
  };
  btsCam.forEach((b) => on(b, 'click', () => irPara(b.dataset.cam)));

  // Modo andar
  const olharDir = new THREE.Vector3();
  function atualizarOlhar() {
    const cp = Math.cos(andar.pitch);
    olharDir.set(Math.sin(andar.yaw) * cp, Math.sin(andar.pitch), -Math.cos(andar.yaw) * cp);
    camera.lookAt(camera.position.x + olharDir.x, camera.position.y + olharDir.y, camera.position.z + olharDir.z);
  }
  const dpadAtivo = new Set();
  function moverAndando(dt) {
    let f = 0, l = 0;
    if (teclas.has('w') || teclas.has('arrowup') || dpadAtivo.has('frente')) f += 1;
    if (teclas.has('s') || teclas.has('arrowdown') || dpadAtivo.has('tras')) f -= 1;
    if (teclas.has('a') || dpadAtivo.has('esq')) l -= 1;
    if (teclas.has('d') || dpadAtivo.has('dir')) l += 1;
    // setas laterais giram no teclado
    if (teclas.has('arrowleft')) andar.yaw -= dt * 1.6;
    if (teclas.has('arrowright')) andar.yaw += dt * 1.6;
    const girando = teclas.has('arrowleft') || teclas.has('arrowright');
    if (!f && !l) return girando;
    const v = 1.4 * dt;
    const sx = Math.sin(andar.yaw), cz = -Math.cos(andar.yaw);
    camera.position.x = THREE.MathUtils.clamp(camera.position.x + (sx * f - cz * l) * v, lim.x0, lim.x1);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z + (cz * f + sx * l) * v, lim.z0, lim.z1);
    return true;
  }
  function alternarAndar(on) {
    andar.on = on;
    btAndar.setAttribute('aria-pressed', String(on));
    controles.enabled = !on;
    dpad.hidden = !(on && toque);
    if (on) {
      btsCam.forEach((b) => b.setAttribute('aria-pressed', 'false'));
      tween.ativo = false;
      const dir = controles.target.clone().sub(camera.position);
      andar.yaw = Math.atan2(dir.x, -dir.z);
      andar.pitch = 0;
      camera.position.set(
        THREE.MathUtils.clamp(camera.position.x, lim.x0, lim.x1),
        piso + 1.6,
        THREE.MathUtils.clamp(camera.position.z, lim.z0, lim.z1),
      );
      canvas.focus({ preventScroll: true });
    } else {
      const d = new THREE.Vector3(); camera.getWorldDirection(d);
      controles.target.copy(camera.position).addScaledVector(d, 2);
      limitarAlvo();
      controles.update();
    }
    pedir();
  }
  on(btAndar, 'click', () => alternarAndar(!andar.on));

  const teclasAndar = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
  const aoTeclar = (e) => {
    if (!andar.on) return;
    const k = e.key.toLowerCase();
    if (!teclasAndar.has(k)) return;
    const alvoEl = e.target;
    if (alvoEl && /^(INPUT|TEXTAREA|SELECT)$/.test(alvoEl.tagName)) return;
    e.preventDefault();
    teclas.add(k);
    pedir();
  };
  const aoSoltar = (e) => { teclas.delete(e.key.toLowerCase()); };
  on(window, 'keydown', aoTeclar);
  on(window, 'keyup', aoSoltar);
  on(window, 'blur', () => teclas.clear());

  dpad.querySelectorAll('[data-mover]').forEach((b) => {
    const dir = b.dataset.mover;
    const solta = () => dpadAtivo.delete(dir);
    on(b, 'pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); dpadAtivo.add(dir); pedir(); });
    on(b, 'pointerup', solta);
    on(b, 'pointercancel', solta);
    on(b, 'lostpointercapture', solta);
    on(b, 'contextmenu', (e) => e.preventDefault());
  });

  // Ponteiro no canvas: olhar (modo andar), clique em portas, destaque ao passar o mouse
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let ini = null;
  const acharMovel = (ev) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(clicaveis, false);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.movel) o = o.parent;
      if (o && o.visible) return o.userData.movel;
    }
    return null;
  };
  on(canvas, 'pointerdown', (e) => {
    ini = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, id: e.pointerId, moveu: false };
    if (andar.on) canvas.setPointerCapture(e.pointerId);
  });
  let hoverItem = null;
  const destaque = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#9c6b3c'));
  destaque.visible = false;
  cena.add(destaque);
  let hoverPendente = null;
  on(canvas, 'pointermove', (e) => {
    if (ini && e.pointerId === ini.id) {
      if (Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > 6) ini.moveu = true;
      if (andar.on) {
        andar.yaw += (e.clientX - ini.lx) * 0.005;
        andar.pitch = THREE.MathUtils.clamp(andar.pitch - (e.clientY - ini.ly) * 0.004, -1.2, 1.2);
        ini.lx = e.clientX; ini.ly = e.clientY;
        pedir();
      }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    if (!hoverPendente) {
      hoverPendente = e;
      requestAnimationFrame(() => {
        const it = acharMovel(hoverPendente);
        hoverPendente = null;
        if (it === hoverItem) return;
        hoverItem = it;
        canvas.style.cursor = it ? 'pointer' : '';
        destaque.visible = !!it;
        if (it) destaque.box.setFromObject(it.o).expandByScalar(0.004);
        pedir();
      });
    } else hoverPendente = e;
  }, { passive: true });
  on(canvas, 'pointerleave', () => {
    if (hoverItem) { hoverItem = null; destaque.visible = false; canvas.style.cursor = ''; pedir(); }
  });
  const aoSoltarPonteiro = (e) => {
    if (!ini || e.pointerId !== ini.id) return;
    const clique = !ini.moveu;
    ini = null;
    if (!clique || e.type === 'pointercancel') return;
    const it = acharMovel(e);
    if (it) { alternarMovel(it); esconderDica(); }
  };
  on(canvas, 'pointerup', aoSoltarPonteiro);
  on(canvas, 'pointercancel', aoSoltarPonteiro);

  function alternarMovel(it, abrir) {
    it.para = abrir === undefined ? (it.para ? 0 : 1) : (abrir ? 1 : 0);
    if (hoverItem === it) destaque.visible = false;
    atualizarBtAbrir();
    pedir();
  }

  // Dica de primeira vez
  let dicaTimer = 0;
  const esconderDica = () => {
    if (dica.hidden) return;
    dica.classList.add('sai');
    clearTimeout(dicaTimer);
    dicaTimer = setTimeout(() => { dica.hidden = true; }, 400);
    try { localStorage.setItem('x3d-dica', '1'); } catch (e) { /* sem storage */ }
  };
  let jaViu = false;
  try { jaViu = localStorage.getItem('x3d-dica') === '1'; } catch (e) { /* sem storage */ }
  if (moveis.length && !jaViu) {
    dica.hidden = false;
    dicaTimer = setTimeout(esconderDica, 6000);
  }

  // Painel de opções
  const catalogo = await catalogoP;
  const estado = { mdf: catalogo.mdf[0], pux: catalogo.puxadores[0] || null, led: true, eletros: {} };
  const texturas = new Map();

  const aplicarMDF = (m) => {
    estado.mdf = m;
    let map = null;
    if (m.tipo === 'madeirado' && m.veio && temUV) {
      if (!texturas.has(m.id)) texturas.set(m.id, texturaMadeira(THREE, m.base, m.veio, 7 + m.id.length * 131));
      map = texturas.get(m.id);
    }
    mats.MDF.forEach((mat) => {
      const tinhaMapa = !!mat.map;
      mat.map = map;
      mat.color.set(map ? '#ffffff' : m.base);
      if (tinhaMapa !== !!map) mat.needsUpdate = true;
    });
    sec.querySelector('.x3d-mdf-nome').textContent = m.nome + (m.marca ? ' · ' + m.marca : '');
    atualizarOrcamento();
    pedir();
  };
  const aplicarPux = (p) => {
    estado.pux = p;
    const cfg = p ? PUXADORES[p.id] : null;
    puxadores.forEach((o) => { o.visible = !!cfg || !p; });
    if (cfg) mats.Puxador.forEach((mat) => { mat.color.set(cfg.cor); mat.metalness = cfg.metal; mat.roughness = cfg.rug; });
    sombraSuja = true;
    atualizarOrcamento();
    pedir();
  };
  const aplicarLed = (on) => {
    estado.led = on;
    mats.LED.forEach((mat) => { mat.emissiveIntensity = on ? mat.userData.emissivaOriginal : 0; });
    luzesLed.forEach((l) => { l.intensity = on ? 1.2 : 0; });
    atualizarOrcamento();
    pedir();
  };

  const listaMdf = sec.querySelector('[data-lista="mdf"]');
  catalogo.mdf.forEach((m, i) => {
    const lb = document.createElement('label');
    lb.className = 'x3d-amostra';
    lb.title = m.nome;
    const inp = document.createElement('input');
    inp.type = 'radio'; inp.name = 'x3d-mdf'; inp.value = m.id; inp.checked = i === 0;
    inp.setAttribute('aria-label', m.nome + (m.marca ? ', ' + m.marca : ''));
    const sw = document.createElement('span');
    sw.className = 'x3d-amostra-cor';
    sw.style.background = m.tipo === 'madeirado' && m.veio
      ? 'repeating-linear-gradient(90deg,' + m.base + ' 0 5px,' + m.veio + ' 5px 6px,' + m.base + ' 6px 11px)'
      : m.base;
    lb.append(inp, sw);
    inp.addEventListener('change', () => aplicarMDF(m));
    listaMdf.append(lb);
  });

  const listaPux = sec.querySelector('[data-lista="puxadores"]');
  catalogo.puxadores.forEach((p, i) => {
    const lb = document.createElement('label');
    lb.className = 'x3d-chip';
    const inp = document.createElement('input');
    inp.type = 'radio'; inp.name = 'x3d-pux'; inp.value = p.id; inp.checked = i === 0;
    const tx = document.createElement('span');
    tx.textContent = p.nome;
    lb.append(inp, tx);
    inp.addEventListener('change', () => aplicarPux(p));
    listaPux.append(lb);
  });
  if (!puxadores.length && !mats.Puxador.length) listaPux.closest('fieldset').hidden = true;

  const inLed = sec.querySelector('[data-led]');
  on(inLed, 'change', () => aplicarLed(inLed.checked));
  if (!mats.LED.length && !leds.length) inLed.closest('label').hidden = true;

  const listaEl = sec.querySelector('[data-lista="eletros"]');
  eletros.forEach((o) => {
    const chave = o.name.slice(7).replace(/[_.]\d+$/, '');
    const nome = (o.userData && o.userData.rotulo) || NOMES_ELETRO[chave] || chave.charAt(0).toUpperCase() + chave.slice(1).replace(/_/g, ' ');
    estado.eletros[nome] = true;
    const lb = document.createElement('label');
    lb.className = 'x3d-tg';
    const inp = document.createElement('input');
    inp.type = 'checkbox'; inp.checked = true;
    lb.append(inp, document.createTextNode(' ' + nome));
    inp.addEventListener('change', () => {
      o.visible = inp.checked;
      estado.eletros[nome] = inp.checked;
      sombraSuja = true;
      atualizarOrcamento();
      pedir();
    });
    listaEl.append(lb);
  });

  const btAbrir = sec.querySelector('[data-abrir-tudo]');
  function atualizarBtAbrir() {
    const algumAberto = moveis.some((it) => it.para === 1);
    btAbrir.textContent = algumAberto ? 'Fechar tudo' : 'Abrir tudo';
  }
  btAbrir.hidden = !moveis.length;
  on(btAbrir, 'click', () => {
    const abrir = !moveis.some((it) => it.para === 1);
    moveis.forEach((it, i) => {
      if (reduzMov) alternarMovel(it, abrir);
      else setTimeout(() => alternarMovel(it, abrir), i * 40);
    });
    esconderDica();
  });

  function atualizarOrcamento() {
    if (!linkOrc) return;
    const partes = ['Olá! Montei um ambiente no Explorar 3D do site e quero um orçamento.', 'Ambiente: ' + amb.nome];
    if (estado.mdf) partes.push('MDF: ' + estado.mdf.nome + (estado.mdf.marca ? ' (' + estado.mdf.marca + ')' : ''));
    if (estado.pux) partes.push('Puxador: ' + estado.pux.nome);
    partes.push('LED: ' + (estado.led ? 'sim' : 'não'));
    const el = Object.keys(estado.eletros).filter((k) => estado.eletros[k]);
    if (el.length) partes.push('Itens: ' + el.join(', '));
    const base = numero ? 'https://wa.me/' + numero : 'https://wa.me/';
    linkOrc.href = base + '?text=' + encodeURIComponent(partes.join('\n'));
  }

  // Painel recolhível no celular
  const alca = painel.querySelector('.x3d-painel-alca');
  on(alca, 'click', () => {
    const aberto = alca.getAttribute('aria-expanded') !== 'true';
    alca.setAttribute('aria-expanded', String(aberto));
    painel.classList.toggle('aberto', aberto);
  });

  // Tela cheia
  const btTela = barraCam.querySelector('[data-tela-cheia]');
  const alvoTela = sec.querySelector('.x3d-app');
  if (!document.fullscreenEnabled && !alvoTela.webkitRequestFullscreen) btTela.hidden = true;
  on(btTela, 'click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else {
      const p = (alvoTela.requestFullscreen || alvoTela.webkitRequestFullscreen).call(alvoTela);
      if (p && p.catch) p.catch(() => {});
    }
  });
  on(document, 'fullscreenchange', () => {
    btTela.setAttribute('aria-pressed', String(!!document.fullscreenElement));
    btTela.setAttribute('aria-label', document.fullscreenElement ? 'Sair da tela cheia' : 'Tela cheia');
  });

  // Estado inicial
  aplicarMDF(estado.mdf);
  if (estado.pux) aplicarPux(estado.pux);
  aplicarLed(true);
  atualizarBtAbrir();
  aoProgresso(1);

  canvas.hidden = false;
  barraCam.hidden = false;
  painel.hidden = false;
  sec.querySelector('.x3d-entrar-wrap').hidden = true;
  redimensionar();
  sombraSuja = true;
  pedir();

  // Liberação de memória ao sair
  const descartar = () => {
    ativo = false;
    if (quadro) cancelAnimationFrame(quadro);
    ro.disconnect();
    controles.dispose();
    ac.abort();
    teclas.clear(); dpadAtivo.clear();
    if (andar.on) { btAndar.setAttribute('aria-pressed', 'false'); dpad.hidden = true; }
    canvas.style.cursor = '';
    cena.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        Object.values(m).forEach((v) => { if (v && v.isTexture) v.dispose(); });
        m.dispose();
      });
    });
    texturas.forEach((t) => t.dispose());
    envRT.dispose();
    renderer.dispose();
  };
  on(window, 'pagehide', (e) => { if (!e.persisted) descartar(); });
  return descartar;
}
