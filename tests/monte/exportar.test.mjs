import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { criarProjeto, criarComodo } from '../../public/assets/js/monte/modelo.js';
import {
  gerarDentroDoLimite, tamanhoTotal, mensagemWhatsApp, linkWhatsApp, latin1, dataArquivo, ETAPAS, LIMITE_ENVIO,
  LIMITE_PDF, montarArquivos, totalDoPacote, tempoDeMontagem,
} from '../../public/assets/js/monte/exportar.js';

const cat = JSON.parse(fs.readFileSync('src/dados/modulos.json', 'utf8'));

test('etapas_comecam_em_1600x1000_q82_e_so_diminuem', () => {
  assert.deepEqual(ETAPAS[0], { largura: 1600, altura: 1000, qualidade: 0.82, planta: 1200 });
  for (let i = 1; i < ETAPAS.length; i++) {
    const a = ETAPAS[i - 1];
    const b = ETAPAS[i];
    assert.ok(b.largura * b.altura * b.qualidade < a.largura * a.altura * a.qualidade);
  }
  assert.ok(LIMITE_ENVIO < 4 * 1024 * 1024);
});

test('gerar_dentro_do_limite_desce_ate_caber', async () => {
  const tentadas = [];
  const r = await gerarDentroDoLimite(async (e) => { tentadas.push(e.q); return { total: e.q * 10 }; }, [{ q: 9 }, { q: 5 }, { q: 2 }], 60);
  assert.deepEqual(tentadas, [9, 5]);
  assert.equal(r.etapa.q, 5);
  assert.equal(r.total, 50);
});

test('gerar_dentro_do_limite_devolve_null_se_nada_cabe', async () => {
  assert.equal(await gerarDentroDoLimite(async () => ({ total: 100 }), [{}, {}], 10), null);
});

test('tamanho_total_soma_os_blobs', () => {
  assert.equal(tamanhoTotal(new Map([['a', new Blob(['123'])], ['b', new Blob(['45'])]])), 5);
});

test('mensagem_whatsapp_tem_comodos_e_link', () => {
  const p = { ...criarProjeto(), nome: 'Ana', comodos: [criarComodo({ nome: 'Cozinha' }, cat), criarComodo({ nome: 'Quarto' }, cat)] };
  const txt = mensagemWhatsApp(p, cat, 'https://x.app/projeto/AAAAAAAAAAAAAAAAAAAAAA');
  assert.match(txt, /Cozinha/);
  assert.match(txt, /Quarto/);
  assert.match(txt, /\n\nVeja o projeto completo: https:\/\/x\.app\/projeto\/AAAAAAAAAAAAAAAAAAAAAA$/);
  assert.doesNotMatch(mensagemWhatsApp(p, cat), /Veja o projeto/);
});

test('link_whatsapp_codifica_o_texto', () => {
  const u = linkWhatsApp('5548984430815', 'Olá & até\nlogo');
  assert.equal(u, 'https://wa.me/5548984430815?text=Ol%C3%A1%20%26%20at%C3%A9%0Alogo');
  assert.equal(decodeURIComponent(new URL(u).searchParams.get('text')), 'Olá & até\nlogo');
});

test('latin1_troca_o_que_a_fonte_do_pdf_nao_tem', () => {
  assert.equal(latin1('Sala — 3,00 × 2,50 m… ação'), 'Sala - 3,00 × 2,50 m... ação');
  assert.equal(latin1('a😀b'), 'ab');
});

test('data_do_arquivo', () => {
  assert.equal(dataArquivo(new Date(2026, 0, 5)), '2026-01-05');
});

test('tempo_de_montagem_usa_o_maior_inicio', () => {
  assert.equal(tempoDeMontagem(100000, 40000, 90000), 60);
  assert.equal(tempoDeMontagem(100000, NaN, 90000), 10);
  assert.equal(tempoDeMontagem(100000, 99000, 70000), 30);
});

test('pacote_de_6_comodos_pesados_cabe_em_alguma_etapa', async () => {
  // JPEG pesado: ~0,15 byte por pixel×qualidade; planta PNG ~ 80 bytes por px de largura; PDF leva as mesmas imagens.
  const blob = (n) => ({ size: Math.round(n) });
  const json = 40 * 1024;
  const usadas = [];
  const r = await gerarDentroDoLimite(async (e) => {
    usadas.push(e);
    const jpg = e.largura * e.altura * e.qualidade * 0.15;
    const vistas = Array.from({ length: 6 }, () => ({ frente: blob(jpg), cima: blob(jpg), perspectiva: blob(jpg) }));
    const plantas = Array.from({ length: 6 }, () => blob(e.planta * 80));
    const arquivos = montarArquivos(vistas, plantas);
    assert.equal(arquivos.size, 24);
    const pdf = blob(tamanhoTotal(arquivos) + 30000);
    return { arquivos, pdf, total: totalDoPacote(arquivos, pdf, json) };
  }, ETAPAS, LIMITE_ENVIO);
  assert.ok(r, 'nenhuma etapa coube');
  assert.ok(usadas.length > 1, 'o caso pesado deve precisar baixar a qualidade');
  assert.ok(r.total <= LIMITE_ENVIO && r.total + 64 * 1024 <= 4 * 1024 * 1024);
  assert.ok(r.pdf.size <= LIMITE_PDF);
});

test('pdf_acima_do_limite_proprio_nao_cabe', () => {
  assert.equal(totalDoPacote(new Map(), { size: LIMITE_PDF + 1 }, 0), Infinity);
});

test('planta_de_frente_conta_portas_e_gavetas', async () => {
  const { resumoDasFrentes } = await import('../../public/assets/js/monte/exportar.js');
  const p = (...tipos) => tipos.map((tipo) => ({ tipo }));
  assert.equal(resumoDasFrentes(p('porta', 'gaveta', 'porta', 'nicho')), '1 gaveta, 2 portas e 1 vão aberto');
  assert.equal(resumoDasFrentes(p('gaveta', 'gaveta', 'gaveta')), '3 gavetas');
});
