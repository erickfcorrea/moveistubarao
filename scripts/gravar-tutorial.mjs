// Grava o vídeo do tutorial do "Monte seu projeto" usando o próprio site, com uma seta mostrando os toques.
// Rode de novo quando as telas do editor mudarem (precisa de playwright e ffmpeg):
//   npm run build && (cd dist && python3 -m http.server 8000) &
//   node scripts/gravar-tutorial.mjs http://127.0.0.1:8000
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://127.0.0.1:8000';
const [W, H] = [405, 720]; // 9:16, na largura de um celular comum
const QPS = 15;
const pasta = mkdtempSync(join(tmpdir(), 'tutorial-'));
const quadros = []; // [arquivo, segundos]
const passos = [];
let tempo = 0;

const navegador = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await navegador.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 4 / 3, isMobile: true, hasTouch: true, bypassCSP: true });
const p = await ctx.newPage();
p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
await p.addInitScript(() => { try { localStorage.setItem('monte-tutorial-v1', '1'); } catch { /* about:blank */ } });
await p.clock.install();
await p.goto(`${base}/monte-seu-projeto.html`);
await p.waitForSelector('.mt.pronto');
// some com o que não faz parte da explicação e põe a seta
await p.addStyleTag({ content: `.mt-ver-tutorial { display: none !important; }
  *, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition-duration: 0s !important; }
  #seta { position: fixed; left: 0; top: 0; z-index: 99999; width: 46px; height: 46px; pointer-events: none; filter: drop-shadow(0 2px 3px rgba(0,0,0,.45)); }
  #toque { position: fixed; z-index: 99998; width: 60px; height: 60px; margin: -30px 0 0 -30px; border-radius: 50%; background: rgba(217,115,26,.45); border: 3px solid #d9731a; opacity: 0; pointer-events: none; }` });
await p.evaluate(() => {
  document.body.insertAdjacentHTML('beforeend', '<div id="toque"></div><svg id="seta" viewBox="0 0 24 24"><path d="M4 2l15 11.2-6.6.9 3.9 7-3 1.6-3.8-7.1L4.6 20z" fill="#d9731a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>');
  window.porSeta = (x, y, toque = 0) => {
    document.getElementById('seta').style.transform = `translate(${x - 8}px, ${y - 4}px)`;
    const t = document.getElementById('toque');
    Object.assign(t.style, { left: `${x}px`, top: `${y}px`, opacity: toque ? 1 - toque * 0.7 : 0, transform: `scale(${0.4 + toque * 0.8})` });
  };
});

let seta = { x: W * 0.7, y: H * 0.85 };
async function quadro(seg, avanca = seg) {
  if (avanca) await p.clock.runFor(Math.round(avanca * 1000));
  const nome = join(pasta, `${String(quadros.length).padStart(4, '0')}.jpg`);
  await p.screenshot({ path: nome, type: 'jpeg', quality: 92 });
  quadros.push([nome, seg]);
  tempo += seg;
}
const passo = (titulo, texto) => passos.push({ em: Math.round(tempo * 10) / 10, titulo, texto });
const animar = async (seg, fn = async () => {}) => {
  const n = Math.round(seg * QPS);
  for (let i = 1; i <= n; i += 1) { await fn(i / n); await quadro(1 / QPS); }
};
const parar = (seg) => quadro(seg, 0.05);
const suave = (t) => t * t * (3 - 2 * t);
const por = (x, y, t) => p.evaluate((a) => window.porSeta(...a), [x, y, t]);
async function irAte(x, y, seg = 0.6) {
  const de = seta;
  await animar(seg, (t) => por(de.x + (x - de.x) * suave(t), de.y + (y - de.y) * suave(t)));
  seta = { x, y };
}
async function centro(sel) {
  const alvo = p.locator(sel).first();
  await alvo.scrollIntoViewIfNeeded();
  const b = await alvo.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function tocar(sel, depois = 0.6, seg = 0.6) {
  const c = await centro(sel);
  await irAte(c.x, c.y, seg);
  await por(c.x, c.y, 0.4);
  await quadro(1 / QPS);
  await p.touchscreen.tap(c.x, c.y);
  await animar(0.2, (t) => por(c.x, c.y, 0.4 + 0.6 * t));
  await por(c.x, c.y, 0);
  if (depois) await animar(depois);
}
async function arrastar(x0, y0, x1, y1, seg) {
  await irAte(x0, y0);
  await p.mouse.move(x0, y0);
  await p.mouse.down();
  await animar(seg, async (t) => {
    const [x, y] = [x0 + (x1 - x0) * suave(t), y0 + (y1 - y0) * suave(t)];
    await p.mouse.move(x, y);
    await por(x, y, 0.4);
  });
  await p.mouse.up();
  seta = { x: x1, y: y1 };
  await por(x1, y1, 0);
}
const naCena = (fn) => p.evaluate(fn);

await por(seta.x, seta.y, 0);
passo('Escolha o cômodo', 'Ou comece por um modelo pronto.');
await parar(0.8);
await tocar('[data-nome="Cozinha"]', 0.3);
await tocar('[data-continuar]', 0.4);

passo('Informe as medidas', 'De parede a parede, em centímetros.');
await naCena(() => { scrollTo(0, 120); });
for (let i = 0; i < 3; i += 1) await tocar('[data-soma="0.1"][data-de="largura"]', 0, i ? 0.1 : 0.6);
await parar(0.5);
await tocar('.mt-vazio [type="submit"]', 0);
for (let i = 0; i < 100 && !(await naCena(() => Boolean(window.monte.cena()))); i += 1) { await p.clock.runFor(50); await new Promise((ok) => { setTimeout(ok, 100); }); }
await p.clock.runFor(1500);
await animar(0.4);

passo('Adicione os móveis', 'Toque num item da lista ou use a busca.');
await parar(0.7);
await tocar('[data-k="add-balcao"]', 1);
await parar(0.4);

passo('Ajuste o tamanho', 'Deslize a régua, use + e − ou digite.');
const regua = await p.locator('.mt-regua').boundingBox();
const r = await p.locator('.mt-regua').evaluate((e) => (e.value - e.min) / (e.max - e.min));
const px = (f) => regua.x + 15 + (regua.width - 30) * f;
await arrastar(px(r), regua.y + regua.height / 2, px(1), regua.y + regua.height / 2, 1.3);
await animar(0.6);

passo('Mude portas e gavetas', 'Toque na porta ou na gaveta que quer trocar.');
await tocar('[data-secao="frentes"]', 0.9);
await parar(0.4);
await tocar('.mt-peca >> nth=0', 0.6);
await parar(0.5);
await tocar('[data-acao="peca-tipo"][data-tipo="gaveta"]', 0.8);
await parar(1);

passo('Veja tudo em 3D', 'Gire com o dedo e abra as portas.');
// cozinha completa, para mostrar o resultado
await p.evaluate(async () => {
  const c = (await (await fetch('assets/data/modelos-monte/cozinha.json')).json()).comodos[0];
  c.obstaculos.push({ tipo: 'porta', parede: 2, x: 0.3, y: 2.5, largura: 0.8, profundidade: 0.1, altura: 2.1, elevacao: 0 }, { tipo: 'janela', parede: 3, x: 0, y: 1, largura: 0.1, profundidade: 1, altura: 1.1, elevacao: 1 });
  window.monte.atualizar((s) => ({ ...s, projeto: { ...s.projeto, comodos: [c] }, comodoId: c.id, sel: null, peca: null, aba: 'moveis' }));
  window.monte.cena().vista('perspectiva');
});
await p.click('[data-alca]');
await p.clock.runFor(1500);
await animar(0.4);
await arrastar(W * 0.4, H * 0.5, W * 0.56, H * 0.5, 1.3);
await tocar('[data-portas]', 1.4);
await parar(0.6);
await arrastar(W * 0.6, H * 0.5, W * 0.42, H * 0.47, 1.4);
await parar(0.4);

passo('Confira e envie', 'A marcenaria recebe o projeto pelo WhatsApp.');
await tocar('[data-aba="enviar"]', 0);
for (let i = 0; i < 60 && !(await p.locator('.mt-conf img').count()); i += 1) { await p.clock.runFor(100); await new Promise((ok) => { setTimeout(ok, 100); }); }
await parar(1.4);
const alvo = await p.evaluate(() => { const c = document.querySelector('[data-conteudo]'); return Math.min(c.scrollHeight - c.clientHeight, document.querySelector('.mt-enviar').getBoundingClientRect().top - c.getBoundingClientRect().top - c.clientHeight / 2); });
await animar(1.4, (t) => p.evaluate((y) => { document.querySelector('[data-conteudo]').scrollTop = y; }, alvo * suave(t)));
const env = await centro('.mt-enviar');
await irAte(env.x, env.y);
await animar(0.5, (t) => por(env.x, env.y, 0.4 + 0.6 * t));
await por(env.x, env.y, 0);
await parar(2.2);
await navegador.close();

mkdirSync('public/assets/video', { recursive: true });
const lista = join(pasta, 'lista.txt');
writeFileSync(lista, [...quadros, quadros.at(-1)].map(([f, s]) => `file '${f}'\nduration ${s.toFixed(4)}`).join('\n'));
const saida = 'public/assets/video/tutorial-monte.mp4';
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lista, '-vf', `fps=${QPS},scale=540:960:flags=lanczos,format=yuv420p`,
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-tune', 'animation', '-movflags', '+faststart', '-an', saida]);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', quadros[0][0], '-vf', 'scale=540:960', '-quality', '75', 'public/assets/video/tutorial-monte.webp']);
writeFileSync('public/assets/js/monte/tutorial-passos.js', `// Gerado por scripts/gravar-tutorial.mjs junto com o vídeo. \`em\`: segundo em que o passo começa.\nexport const PASSOS = [\n${passos.map((x) => `  { em: ${x.em}, titulo: '${x.titulo}', texto: '${x.texto}' },`).join('\n')}\n];\n`);
rmSync(pasta, { recursive: true });
console.log(`${quadros.length} quadros, ${tempo.toFixed(1)} s, ${Math.round(readFileSync(saida).length / 1024)} KB`);
