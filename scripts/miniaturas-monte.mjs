// Miniaturas do catálogo do "Monte seu projeto": fotografa cada item com o mesmo 3D do editor.
// Também fotografa os modelos prontos da tela inicial (modelo-<nome>.webp).
// Rode de novo quando um item ou um modelo mudar de forma ou entrar no catálogo.
// Uso: node scripts/miniaturas-monte.mjs [tipo ... | modelos]   (precisa do playwright instalado)
import { createServer } from 'node:http';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const PASTA = 'public/assets/img/monte';
const catalogo = JSON.parse(readFileSync('src/dados/modulos.json', 'utf8'));
const acabamentos = JSON.parse(readFileSync('src/dados/acabamentos.json', 'utf8'));
const pedidos = process.argv.slice(2);
const modelos = !pedidos.length || pedidos.includes('modelos')
  ? readdirSync('src/dados/modelos-monte').map((f) => f.replace('.json', '')).filter((n) => n !== 'vazio') : [];
const tipos = pedidos.length ? pedidos.filter((t) => t !== 'modelos') : Object.keys(catalogo.modulos);
const TIPO = { '.js': 'text/javascript', '.html': 'text/html' };

const servidor = createServer((req, res) => {
  const caminho = join('public', normalize(new URL(req.url, 'http://x').pathname));
  if (req.url === '/') { res.setHeader('content-type', 'text/html'); res.end('<!doctype html><canvas></canvas>'); return; }
  if (!existsSync(caminho)) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', TIPO[extname(caminho)] ?? 'application/octet-stream');
  res.end(readFileSync(caminho));
}).listen(0);
const base = `http://127.0.0.1:${servidor.address().port}/`;
const navegador = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await navegador.newPage();
p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
await p.goto(base);
mkdirSync(PASTA, { recursive: true });

await p.evaluate(async ({ cat, mdfs }) => {
  const THREE = await import('/assets/vendor/three/three.module.min.js');
  const { RoomEnvironment } = await import('/assets/vendor/three/addons/environments/RoomEnvironment.js');
  const { criarMateriais, construirMovel } = await import('/assets/js/monte/geometria.js');
  const { criarMovel } = await import('/assets/js/monte/modelo.js');
  const { texturaMadeira } = await import('/assets/js/monte/textura.js');
  const [W, H] = [240, 180];
  const canvas = document.querySelector('canvas');
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(2);
  r.setSize(W, H);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 0.72;
  const cena = new THREE.Scene();
  cena.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
  const sol = new THREE.DirectionalLight('#fff4e6', 1.6);
  sol.position.set(1.5, 3, 2.5);
  cena.add(sol, new THREE.HemisphereLight('#fffaf0', '#a8916f', 0.5));
  const mats = criarMateriais(THREE);
  const mdf = mdfs.find((m) => m.id === cat.padrao.mdf);
  mats.MDF.map = texturaMadeira(THREE, mdf.base, mdf.veio, 7);
  mats.MDF.color.set('#ffffff');
  // puxador rente à frente, como na cena do editor
  Object.assign(mats.Puxador, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const cam = new THREE.PerspectiveCamera(24, W / H, 0.2, 40);
  const saida = document.createElement('canvas');
  [saida.width, saida.height] = [W, H];
  const g2 = saida.getContext('2d');
  g2.imageSmoothingQuality = 'high';
  window.fotografar = (tipo) => {
    const def = cat.modulos[tipo];
    const cor = cat.cores[(def.cor ?? []).find((c) => c !== 'madeira')]?.[0];
    for (const nome of ['Corpo', 'Tecido', 'Metal']) if (cor) { mats[nome].color.set(cor.cor); mats[nome].metalness = cor.metal ?? 0; mats[nome].roughness = cor.rug ?? 0.95; }
    const g = construirMovel(THREE, criarMovel(tipo, cat), mats, cat);
    cena.add(g);
    const caixa = new THREE.Box3().setFromObject(g);
    const c = caixa.getCenter(new THREE.Vector3());
    const dir = new THREE.Vector3(0.62, def.altura[0] < 0.1 && def.profundidade[0] > 0.3 ? 1.1 : 0.42, 1).normalize();
    cam.position.copy(c).addScaledVector(dir, 10);
    cam.lookAt(c);
    cam.updateMatrixWorld(true);
    // aproxima até os cantos da caixa encostarem na margem
    const cantos = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? caixa.max.x : caixa.min.x, i & 2 ? caixa.max.y : caixa.min.y, i & 4 ? caixa.max.z : caixa.min.z));
    let [perto, longe] = [0.05, 40];
    for (let i = 0; i < 40; i += 1) {
      const d = (perto + longe) / 2;
      cam.position.copy(c).addScaledVector(dir, d);
      cam.updateMatrixWorld(true);
      const cabe = cantos.every((q) => { const v = q.clone().project(cam); return Math.abs(v.x) < 0.93 && Math.abs(v.y) < 0.93 && v.z < 1; });
      if (cabe) longe = d; else perto = d;
    }
    cam.position.copy(c).addScaledVector(dir, longe);
    cam.updateMatrixWorld(true);
    r.render(cena, cam);
    g2.clearRect(0, 0, W, H);
    g2.drawImage(canvas, 0, 0, W, H);
    cena.remove(g);
    return saida.toDataURL('image/webp', 0.82).split(',')[1];
  };
}, { cat: catalogo, mdfs: acabamentos.mdf });
let total = 0;
for (const tipo of tipos) {
  const bytes = Buffer.from(await p.evaluate((t) => window.fotografar(t), tipo), 'base64');
  writeFileSync(join(PASTA, `${tipo}.webp`), bytes);
  total += bytes.length;
}
console.log(`${tipos.length} miniaturas, ${Math.round(total / 1024)} KB`);

await p.evaluate(async ({ cat, acab }) => {
  const THREE = await import('/assets/vendor/three/three.module.min.js');
  const { OrbitControls } = await import('/assets/vendor/three/addons/controls/OrbitControls.js');
  const { RoomEnvironment } = await import('/assets/vendor/three/addons/environments/RoomEnvironment.js');
  const { criarCena } = await import('/assets/js/monte/cena.js');
  const canvas = document.body.appendChild(document.createElement('canvas'));
  canvas.style.cssText = 'display:block;width:480px;height:300px';
  const cena = criarCena(canvas, THREE, { THREE, OrbitControls, RoomEnvironment, catalogo: cat, acabamentos: acab }, {});
  window.fotografarModelo = async (projeto) => {
    cena.desenhar(projeto, projeto.comodos[0].id);
    const b = await createImageBitmap(await cena.renderizarPara(1440, 900, 'perspectiva', { qualidade: 0.95 }));
    const s = document.createElement('canvas');
    [s.width, s.height] = [440, 400];
    const g = s.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(b, 215, 0, 990, 900, 0, 0, 440, 400); // só o cômodo, sem a sobra dos lados
    return s.toDataURL('image/webp', 0.8).split(',')[1];
  };
}, { cat: catalogo, acab: acabamentos });
for (const nome of modelos) {
  const projeto = JSON.parse(readFileSync(`src/dados/modelos-monte/${nome}.json`, 'utf8'));
  writeFileSync(join(PASTA, `modelo-${nome}.webp`), Buffer.from(await p.evaluate((x) => window.fotografarModelo(x), projeto), 'base64'));
}
console.log(`${modelos.length} modelos`);
await navegador.close();
servidor.close();
