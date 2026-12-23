// Verifica, num navegador de verdade, as páginas no celular e no computador:
// nada pode passar da largura da tela, botões e links com pelo menos 44 px e sem erros de acessibilidade (axe).
// Uso: node scripts/verificar-celular.mjs http://127.0.0.1:8000   (precisa de playwright e axe-core instalados)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://127.0.0.1:8000';
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
// 'monte:<aba>' abre o editor e confere cada aba do painel; as seções abrem um móvel ('peca' escolhe uma porta)
// ('busca' e 'meus' são as duas listas da aba Móveis; 'item' e 'apoio' abrem um cooktop do catálogo, que fica em cima do balcão)
const secoes = ['medidas', 'frentes', 'peca', 'posicao', 'cores'];
const abas = ['comodo', 'moveis', 'planta', 'enviar', ...secoes, 'item', 'apoio', 'busca', 'meus'];
const paginas = ['index.html', 'cozinhas.html', 'cozinhas.html#foto-5', 'projeto.html', 'quartos.html', 'painel-de-tv-planejado.html', 'guia-moveis-planejados.html', 'projeto-3d.html', 'explorar-3d.html', 'monte-seu-projeto.html', 'monte-seu-projeto.html#medidas', 'monte-seu-projeto.html#aberturas', 'monte-seu-projeto.html#tutorial', '404.html', ...abas.map((a) => `monte:${a}`)];
const telas = [{ width: 320, height: 640, celular: true }, { width: 390, height: 844, celular: true }, { width: 1280, height: 800 }];
const falhas = [];
const navegador = await chromium.launch();
for (const t of telas) {
  const ctx = await navegador.newContext({ viewport: { width: t.width, height: t.height }, isMobile: !!t.celular, hasTouch: !!t.celular });
  // o tutorial abre sozinho na primeira visita: aqui só a página '#tutorial' o mostra
  await ctx.addInitScript(() => { try { localStorage.setItem('monte-tutorial-v1', '1'); } catch { /* sem armazenamento */ } });
  for (const pg of paginas) {
    const p = await ctx.newPage();
    const bloqueios = [];
    p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) bloqueios.push(m.text().slice(0, 120)); });
    const aba = pg.startsWith('monte:') ? pg.slice(6) : null;
    await p.goto(`${base}/${aba ? 'monte-seu-projeto.html' : pg}`, { waitUntil: 'networkidle' }).catch(() => {});
    if (pg.endsWith('#medidas') && await p.isVisible('[data-continuar]')) {
      await p.click('[data-continuar]');
      await p.waitForTimeout(800); // a página desliza até o formulário
      const y = await p.evaluate(() => document.querySelector('.mt-vazio [type="submit"]').getBoundingClientRect().bottom - innerHeight);
      if (t.height >= 800 && y > 0) falhas.push(`${pg} em ${t.width}px: botão Começar fora da tela`);
    }
    if (pg.endsWith('#aberturas') && await p.isVisible('[data-continuar]')) {
      await p.click('[data-continuar]');
      await p.click('.mt-vazio [type="submit"]');
      await p.click('.mt-parede-2');
      await p.waitForTimeout(800);
      const y = await p.evaluate(() => document.querySelector('[data-comecar]').getBoundingClientRect().bottom - innerHeight);
      if (t.height >= 800 && y > 0) falhas.push(`${pg} em ${t.width}px: botão Começar fora da tela`);
    }
    if (pg.endsWith('#tutorial')) {
      await p.click('[data-ver-tutorial]');
      const cabe = await p.evaluate(() => { const b = document.querySelector('[data-tutorial] .btn').getBoundingClientRect(); return b.bottom <= innerHeight && document.querySelector('[data-video]').getBoundingClientRect().height > 200; });
      if (!cabe) falhas.push(`${pg} em ${t.width}px: o tutorial não cabe na tela`);
    }
    if (aba) {
      // o projeto fica salvo entre as páginas do mesmo aparelho: só escolhe o modelo na primeira vez
      if (await p.isVisible('[data-modelo="lavanderia"]')) { await p.click('[data-modelo="lavanderia"]'); await p.click('[data-comecar]'); }
      await p.waitForSelector('.mt-editor:not([hidden])');
      if (secoes.includes(aba)) {
        await p.evaluate(() => { const c = window.monte.obter().projeto.comodos[0]; window.monte.atualizar((s) => ({ ...s, sel: c.moveis[0].id, aba: 'editar' })); });
        await p.click(`[data-secao="${aba === 'peca' ? 'frentes' : aba}"]`);
        if (aba === 'peca') await p.click('.mt-convite');
      } else if (aba === 'item' || aba === 'apoio') {
        await p.click('[data-aba="moveis"]');
        await p.click('[data-acao="ver-tudo"][aria-pressed="false"]');
        await p.click('[data-tipo="cooktop_gas"]');
        if (aba === 'apoio') await p.click('[data-secao="posicao"]');
      } else if (aba === 'busca' || aba === 'meus') {
        await p.click('[data-aba="moveis"]');
        if (aba === 'meus') await p.click('[data-lista="meus"]'); else await p.fill('[data-busca]', 'pia');
      } else {
        await p.click(`[data-aba="${aba}"]`);
      }
      // o resultado de uma mudança de medida tem de aparecer sem rolar o painel
      if (aba === 'medidas' || aba === 'peca') {
        const cabe = await p.evaluate(() => document.querySelector('.mt-regua').getBoundingClientRect().bottom <= document.querySelector('.mt-abas:not([hidden])').getBoundingClientRect().top || innerHeight < 660 || innerWidth >= 1000);
        if (!cabe) falhas.push(`${pg} em ${t.width}px: controle de medida escondido atrás das abas`);
      }
    }
    // espera o que aparece aos poucos terminar: no meio do caminho o contraste medido é falso
    await p.evaluate(() => Promise.all(document.getAnimations().filter((x) => x.effect.getTiming().iterations !== Infinity).map((x) => x.finished.catch(() => {}))));
    const r = await p.evaluate(async (fonte) => {
      (0, eval)(fonte);
      const vis = (e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && !e.closest('[inert]'); };
      // .mt-peca segue o tamanho da porta ou gaveta de verdade; os botões de parte anterior e próxima fazem o mesmo com 44 px
      const pequenos = [...document.querySelectorAll('a, button')].filter((e) => vis(e) && !e.closest('p') && !e.matches('.mt-peca')).filter((e) => { const b = e.getBoundingClientRect(); return b.width < 44 || b.height < 44; }).map((e) => e.outerHTML.slice(0, 80));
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
console.log(falhas.join('\n') || 'Tudo certo no celular e no computador.');
process.exit(falhas.length ? 1 : 0);
