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
let falhasGL = 0; // o 3D com partes faltando já estragou um vídeo

const navegador = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await navegador.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 4 / 3, isMobile: true, hasTouch: true, bypassCSP: true });
const p = await ctx.newPage();
p.on('console', (m) => { if (/GL_INVALID/.test(m.text())) falhasGL += 1; });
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

// Um cômodo só, do começo ao fim, com os toques de verdade: nada aparece pronto.
const esperar = async (pronto, passoMs = 50) => {
  for (let i = 0; i < 150; i += 1) {
    if (await pronto()) return;
    await p.clock.runFor(passoMs);
    await new Promise((ok) => { setTimeout(ok, 60); });
  }
  throw new Error('A tela esperada não apareceu.');
};
const existe = (sel) => async () => (await p.locator(sel).count()) > 0;
async function digitar(sel, texto, porLetra = 0.07) {
  await tocar(sel, 0.1, 0.45);
  for (const letra of texto) {
    await p.keyboard.type(letra);
    await quadro(porLetra);
  }
  await animar(0.3);
}
async function arrastarRegua(alvo, seg = 1.1) {
  const b = await p.locator('.mt-regua').first().boundingBox();
  const r = await p.locator('.mt-regua').first().evaluate((e) => (e.value - e.min) / (e.max - e.min));
  const f = await p.locator('.mt-regua').first().evaluate((e, v) => (v - e.min) / (e.max - e.min), alvo);
  const px = (k) => b.x + 15 + (b.width - 30) * k;
  await arrastar(px(r), b.y + b.height / 2, px(f), b.y + b.height / 2, seg);
  await animar(0.4);
}
// Põe um móvel no cômodo e volta a mostrar o cômodo inteiro
async function adicionar(tipo, { busca, depois = 0.8 } = {}) {
  if (busca) await digitar('[data-busca]', busca);
  await tocar(`[data-k="add-${tipo}"]`, depois);
  await tocar('[data-acao="sair"]', 0.9, 0.45);
}
// O envio é simulado: nada vai para o servidor nem para o WhatsApp
let soltarEnvio;
const envioLiberado = new Promise((ok) => { soltarEnvio = ok; });
let mensagem = '';
let imagemProjeto = '';
await p.route('**/api/projetos', async (r) => {
  if (r.request().method() === 'GET') { await r.fulfill({ status: 204 }); return; }
  await envioLiberado;
  await r.fulfill({ status: 201, json: { url: '/projeto/exemplo' } });
});
await p.route('https://wa.me/**', async (r) => {
  mensagem = new URL(r.request().url()).searchParams.get('text').replaceAll(new URL(base).origin, 'https://moveistubarao.vercel.app');
  const html = (t) => t.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/https:\S+/, (u) => `<u>${u}</u>`);
  await r.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><meta name="viewport" content="width=device-width"><style>
    body { margin: 0; height: 100vh; display: grid; grid-template-rows: auto 1fr auto; font: 16px/1.4 system-ui, sans-serif; background: #ece5dd; color: #1f2d3a; }
    header { padding: 14px 16px; background: #0b6b5b; color: #fff; font-weight: 600; } header small { display: block; font-weight: 400; opacity: .85; }
    main { padding: 16px; display: flex; flex-direction: column; justify-content: flex-end; }
    .m { align-self: flex-end; width: 86%; padding: 6px; border-radius: 12px; background: #d9fdd3; box-shadow: 0 1px 2px rgba(0,0,0,.2); }
    .m img { display: block; width: 100%; border-radius: 8px; } .m p { margin: 8px 6px 6px; white-space: pre-line; overflow-wrap: anywhere; } u { color: #0b6b9b; }
    footer { padding: 12px 16px 18px; } footer div { padding: 12px 16px; border-radius: 24px; background: #fff; color: #667; }</style>
    <header>WhatsApp da marcenaria<small>Móveis Planejados Tubarão</small></header>
    <main><div class="m"><img src="${imagemProjeto}" alt=""><p>${html(mensagem)}</p></div></main><footer><div>Mensagem</div></footer>` });
});

await por(seta.x, seta.y, 0);
passo('Escolha o cômodo', 'Ou comece por um modelo pronto.');
await parar(0.8);
await tocar('[data-nome="Cozinha"]', 0.3);
await tocar('[data-continuar]', 0.4);

passo('Informe as medidas', 'De parede a parede, em centímetros.');
await naCena(() => { scrollTo(0, 120); });
for (let i = 0; i < 2; i += 1) await tocar('[data-soma="0.1"][data-de="largura"]', 0, i ? 0.1 : 0.6);
for (let i = 0; i < 6; i += 1) await tocar('[data-soma="-0.1"][data-de="profundidade"]', 0, i ? 0.08 : 0.5);
await parar(0.5);
await tocar('.mt-vazio [type="submit"]', 0.4);

passo('Marque a porta e a janela', 'Toque na parede. Assim nenhum móvel fica na frente.');
await tocar('.mt-parede-2 span', 0.5);
await tocar('[data-ab-alvo="janela"]', 0.4, 0.5);
await tocar('.mt-parede-3 span', 0.6, 0.5);
await tocar('[data-comecar]', 0);
await esperar(() => naCena(() => Boolean(window.monte.cena())));
await p.clock.runFor(1500);
await animar(0.3);
await parar(1.2); // o cômodo vazio, com piso e paredes

passo('Adicione os móveis', 'Toque num item da lista. Ele entra encostado na parede.');
await tocar('[data-k="add-balcao"]', 1.2);
await parar(0.3);

passo('Ajuste o tamanho', 'Deslize a régua, use + e − ou digite.');
await arrastarRegua(120, 1.3);
await parar(0.3);

passo('Troque porta por gaveta', 'Toque na porta do desenho e escolha Gaveta.');
await tocar('[data-secao="frentes"]', 0.9);
await parar(0.3);
await tocar('.mt-peca >> nth=0', 0.5);
await parar(0.4);
await tocar('[data-acao="peca-tipo"][data-tipo="gaveta"]', 0.7);
await parar(0.7);

passo('Mude a medida de cada peça', 'Toque na gaveta ou na porta e ajuste.');
await arrastarRegua(await p.locator('.mt-regua').first().evaluate((e) => Number(e.min)), 1);
await parar(0.4);
await tocar('.mt-peca >> nth=-1', 0.5);
await parar(0.3);
for (let i = 0; i < 6; i += 1) await tocar('[data-acao="passo"] >> nth=0', 0, i ? 0.08 : 0.5);
await animar(0.4);
await parar(0.7);
await tocar('[data-acao="sair"]', 0.9, 0.5);

passo('Complete o cômodo', 'Use a busca ou os grupos, como Eletros.');
await adicionar('cuba_cozinha', { busca: 'pia' });
await adicionar('aereo');
await tocar('[data-grupo="eletro"]', 0.3, 0.45);
await adicionar('fogao');
await adicionar('geladeira');

passo('Veja tudo em 3D', 'Gire com o dedo e abra as portas.');
await tocar('[data-alca]', 0.9);
await arrastar(W * 0.4, H * 0.5, W * 0.58, H * 0.5, 1.3);
await arrastar(W * 0.6, H * 0.5, W * 0.38, H * 0.47, 1.5);
await tocar('[data-portas]', 1.2);
await parar(0.8);
await tocar('[data-portas]', 0.9, 0.3);

passo('Confira e preencha', 'Nome, cidade e observações ajudam no orçamento.');
await tocar('[data-aba="enviar"]', 0);
await esperar(existe('.mt-conf img'), 100);
await parar(1.3);
imagemProjeto = await p.evaluate(async () => {
  const b = await (await fetch(document.querySelector('.mt-conf img').src)).blob();
  return new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); });
});
const rolar = async (sel, seg) => {
  const [de, ate] = await p.evaluate((s) => {
    const c = document.querySelector('[data-conteudo]');
    const y = document.querySelector(s).getBoundingClientRect().top - c.getBoundingClientRect().top + c.scrollTop;
    return [c.scrollTop, Math.max(0, Math.min(c.scrollHeight - c.clientHeight, y - c.clientHeight * 0.3))];
  }, sel);
  await animar(seg, (t) => p.evaluate((y) => { document.querySelector('[data-conteudo]').scrollTop = y; }, de + (ate - de) * suave(t)));
};
await rolar('#mt-p-nome', 1.2);
await digitar('#mt-p-nome', 'Maria');
await digitar('#mt-p-cidade', 'Tubarão');
await digitar('#mt-p-obs', 'Quero puxador preto.', 0.05);

passo('Envie pelo WhatsApp', 'A mensagem abre pronta, com o link do projeto.');
await p.evaluate(() => document.activeElement.blur());
await rolar('.mt-enviar', 0.6);
await tocar('.mt-enviar', 0);
await esperar(async () => /Enviando/.test(await p.locator('.mt-enviar').innerText()));
await animar(0.7);
soltarEnvio();
await esperar(() => Boolean(mensagem));
await p.waitForURL('https://wa.me/**');
await p.waitForSelector('.m img');
await parar(3);
await navegador.close();
if (falhasGL) throw new Error(`O 3D falhou ao desenhar (${falhasGL} avisos): o vídeo sairia com partes faltando.`);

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
