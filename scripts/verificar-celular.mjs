// Verifica, num navegador de verdade, as páginas no celular e no computador:
// nada pode passar da largura da tela, botões e links com pelo menos 44 px e sem erros de acessibilidade (axe).
// Uso: node scripts/verificar-celular.mjs http://127.0.0.1:8000   (precisa de playwright e axe-core instalados)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://127.0.0.1:8000';
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const paginas = ['index.html', 'cozinhas.html', 'quartos.html', 'projeto-3d.html', 'explorar-3d.html', 'monte-seu-projeto.html', '404.html'];
const telas = [{ width: 320, height: 640, celular: true }, { width: 390, height: 844, celular: true }, { width: 1280, height: 800 }];
const falhas = [];
const navegador = await chromium.launch();
for (const t of telas) {
  const ctx = await navegador.newContext({ viewport: { width: t.width, height: t.height }, isMobile: !!t.celular, hasTouch: !!t.celular });
  for (const pg of paginas) {
    const p = await ctx.newPage();
    const bloqueios = [];
    p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) bloqueios.push(m.text().slice(0, 120)); });
    await p.goto(`${base}/${pg}`, { waitUntil: 'networkidle' }).catch(() => {});
    const r = await p.evaluate(async (fonte) => {
      (0, eval)(fonte);
      const vis = (e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && !e.closest('[inert]'); };
      const pequenos = [...document.querySelectorAll('a, button')].filter((e) => vis(e) && !e.closest('p')).filter((e) => { const b = e.getBoundingClientRect(); return b.width < 44 || b.height < 44; }).map((e) => e.outerHTML.slice(0, 80));
      const a = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] });
      const csp = !!document.querySelector('meta[http-equiv="content-security-policy"]');
      return { csp, largura: document.documentElement.scrollWidth, pequenos, axe: a.violations.map((v) => `${v.id} (${v.nodes.length})`) };
    }, axe);
    const onde = `${pg} em ${t.width}px`;
    if (!r.csp) falhas.push(`${onde}: sem a política de segurança (meta CSP)`);
    if (bloqueios.length) falhas.push(`${onde}: bloqueado pela CSP: ${bloqueios[0]}`);
    if (r.largura > t.width) falhas.push(`${onde}: página mais larga que a tela (${r.largura}px)`);
    if (t.celular && r.pequenos.length) falhas.push(`${onde}: alvos de toque menores que 44px: ${r.pequenos.slice(0, 3).join(' | ')}`);
    if (r.axe.length) falhas.push(`${onde}: acessibilidade: ${r.axe.join(', ')}`);
    await p.close();
  }
  await ctx.close();
}
await navegador.close();

// Cena da home sem animação: "reduzir movimento" ligado ou navegador sem WebGL mostram 4 imagens paradas e nenhum 3D.
for (const [modo, opcoes, args] of [['reduzir movimento', { reducedMotion: 'reduce' }, []], ['sem WebGL', {}, ['--disable-webgl', '--disable-3d-apis']]]) {
  const nav = await chromium.launch({ args });
  const p = await (await nav.newContext({ viewport: { width: 390, height: 844 }, ...opcoes })).newPage();
  await p.goto(`${base}/index.html`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.cena--parado', { timeout: 10000 }).catch(() => {});
  const r = await p.evaluate(() => ({
    canvas: document.querySelectorAll('.cena canvas').length,
    imagens: [...document.querySelectorAll('.cena-parada')].filter((i) => i.getBoundingClientRect().height > 0).length,
  }));
  if (r.canvas || r.imagens !== 4) falhas.push(`index.html (${modo}): esperado 4 imagens paradas e nenhum 3D; veio ${r.imagens} imagens e ${r.canvas} canvas`);
  await nav.close();
}
console.log(falhas.join('\n') || 'Tudo certo no celular e no computador.');
process.exit(falhas.length ? 1 : 0);
