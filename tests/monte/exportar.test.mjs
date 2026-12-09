import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { criarProjeto, criarComodo } from '../../assets/js/monte/modelo.js';
import {
  gerarDentroDoLimite, tamanhoTotal, mensagemWhatsApp, linkWhatsApp, latin1, dataArquivo, ETAPAS, LIMITE_ENVIO,
} from '../../assets/js/monte/exportar.js';

const cat = JSON.parse(fs.readFileSync('src/modulos.json', 'utf8'));

test('etapas_comecam_em_1600x1000_q82_e_so_diminuem', () => {
  assert.deepEqual(ETAPAS[0], { largura: 1600, altura: 1000, qualidade: 0.82 });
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
