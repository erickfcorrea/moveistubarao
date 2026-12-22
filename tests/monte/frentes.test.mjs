import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { criarMovel, limitarMovel } from '../../public/assets/js/monte/modelo.js';
import { validarProjeto } from '../../public/assets/js/monte/validar.js';
import {
  pecasDe, enquadrarFrente, faixaDaAltura, faixaDaLargura, mudarAltura, mudarLargura, mudarTipo, pilhaDe, mudarPilha,
  trocarTipo, podeJuntar, juntar, gavetaEmCima, podeGavetaEmCima, dividir, podeDividir, tirar, modelosDeFrente,
} from '../../public/assets/js/monte/frentes.js';

const cat = JSON.parse(fs.readFileSync('src/dados/modulos.json', 'utf8'));
const perto = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg ?? ''} ${a} != ${b}`);
const altura = (m, c, i) => pecasDe(m, cat).find((p) => p.c === c && p.i === i).altura;
const tipos = (m, c = 0) => m.colunas[c].frentes.map((f) => f.tipo);

// O móvel tem de passar inteiro pela validação e não pode ser remexido pelos limites do modelo.
function conferir(m, msg) {
  const projeto = { versao: 1, comodos: [{ id: 'c', nome: 'x', largura: 6, profundidade: 6, altura: 4, obstaculos: [], moveis: [m] }] };
  assert.deepEqual(validarProjeto(projeto, cat).erros, [], msg);
  assert.equal(JSON.stringify(limitarMovel(m, cat).movel.colunas), JSON.stringify(m.colunas), `${msg}: remexido pelos limites`);
}

test('pecas_ocupam_a_frente_entre_rodape_e_tampo', () => {
  const m = criarMovel('balcao', cat);
  const p = pecasDe(m, cat);
  assert.equal(p.length, 2);
  perto(p[0].y, 0.1);
  perto(p[0].altura, 0.87 - 0.03 - 0.1);
  perto(p[1].x, 0.4);
  // leitura de cima para baixo
  const g = pecasDe(criarMovel('gaveteiro', cat), cat);
  assert.deepEqual(g.map((x) => x.i), [2, 1, 0]);
});

test('enquadramento_cabe_na_tela', () => {
  for (const tipo of ['balcao', 'torre', 'guarda_roupa', 'nicho']) {
    const m = criarMovel(tipo, cat);
    const e = enquadrarFrente(m, 360, 300);
    assert.ok(e.x >= 15.9 && e.y >= 13.9, tipo);
    assert.ok(e.y + m.altura * e.escala <= 300 - 89.9, tipo);
  }
});

test('modelos_prontos_validos_em_todos_os_tamanhos', () => {
  for (const [tipo, def] of Object.entries(cat.modulos)) {
    if (!def.frentes.colunas.length) continue;
    for (const largura of def.largura) {
      for (const alt of def.altura) {
        const m = { ...criarMovel(tipo, cat), largura, altura: alt };
        const lista = modelosDeFrente(m, cat);
        assert.ok(lista.length >= 1);
        for (const mod of lista) conferir({ ...m, colunas: mod.colunas }, `${tipo} ${largura}x${alt} ${mod.id}`);
      }
    }
  }
});

test('ajustar_uma_gaveta_nao_desfaz_a_que_ja_foi_ajustada', () => {
  let m = criarMovel('gaveteiro', cat);
  m = mudarAltura(m, 0, 2, 0.15, cat, []);
  perto(altura(m, 0, 2), 0.15);
  m = mudarAltura(m, 0, 1, 0.2, cat, [2]);
  perto(altura(m, 0, 1), 0.2);
  perto(altura(m, 0, 2), 0.15, 'a de cima ficou');
  conferir(m, 'gaveteiro');
});

test('altura_respeita_a_faixa_e_a_soma', () => {
  const m = criarMovel('gaveteiro', cat);
  for (const alvo of [0, 0.01, 0.2, 5]) {
    const n = mudarAltura(m, 0, 1, alvo, cat);
    const { min, max } = faixaDaAltura(m, 0, 1, cat);
    assert.ok(altura(n, 0, 1) >= min - 1e-9 && altura(n, 0, 1) <= max + 1e-9);
    perto(n.colunas[0].frentes.reduce((s, f) => s + f.altura, 0), 1);
    conferir(n, `alvo ${alvo}`);
  }
});

test('largura_da_coluna', () => {
  const m = criarMovel('balcao', cat);
  const f = faixaDaLargura(m, 0, cat);
  perto(f.min, 0.25);
  perto(f.max, 0.55);
  const n = mudarLargura(m, 0, 0.3, cat);
  perto(n.colunas[1].largura * n.largura, 0.5);
  conferir(n, 'colunas diferentes');
});

test('trocar_tipo_preenche_o_mesmo_espaco', () => {
  const m = criarMovel('balcao', cat);
  const n = mudarTipo(m, 0, 0, 'gaveta', cat);
  assert.deepEqual(tipos(n), ['gaveta', 'gaveta', 'gaveta']);
  assert.deepEqual(tipos(n, 1), ['porta']);
  conferir(n, 'porta para gavetas');
  // gavetão de 90 cm não vira uma porta só: as colunas são refeitas
  const largo = { ...criarMovel('gaveteiro', cat), largura: 0.9 };
  conferir(mudarTipo(largo, 0, 0, 'porta', cat), 'gaveta larga para porta');
});

test('quantidade_de_gavetas_empilhadas', () => {
  const m = criarMovel('gaveteiro', cat);
  const p = pilhaDe(m, 0, 1, cat);
  assert.deepEqual([p.n, p.min, p.max], [3, 3, 6]);
  const n = mudarPilha(m, 0, 1, 5, cat);
  assert.equal(n.colunas[0].frentes.length, 5);
  conferir(n, '5 gavetas');
  assert.equal(mudarPilha(m, 0, 1, 99, cat).colunas[0].frentes.length, 6);
});

test('gaveta_em_cima_dividir_e_tirar', () => {
  const m = criarMovel('balcao', cat);
  assert.ok(podeGavetaEmCima(m, 0, 0, cat));
  const g = gavetaEmCima(m, 0, 0, cat);
  assert.deepEqual(tipos(g), ['porta', 'gaveta']);
  perto(altura(g, 0, 1), 0.16);
  conferir(g, 'gaveta em cima');
  assert.ok(podeDividir(m, 0, 0, cat));
  conferir(dividir(m, 0, 0, cat), 'dividir');
  const t = tirar(g, 0, 1, cat);
  assert.equal(t.ficouAberto, false);
  assert.deepEqual(tipos(t.movel), ['porta']);
  conferir(t.movel, 'tirar');
  // as outras duas gavetas não podem crescer tanto: o lugar fica aberto em vez de nascer outra gaveta
  const a = tirar({ ...criarMovel('gaveteiro', cat), altura: 0.9 }, 0, 1, cat);
  assert.equal(a.ficouAberto, true);
  assert.deepEqual(tipos(a.movel), ['gaveta', 'nicho', 'gaveta']);
  conferir(a.movel, 'tirar e deixar aberto');
});

test('trocar_o_tipo_de_volta_devolve_a_porta_inteira', () => {
  const m = criarMovel('aereo', cat);
  for (const tipo of ['gaveta', 'basculante', 'nicho']) {
    const a = trocarTipo(m, { c: 1, i: 0 }, tipo, cat);
    conferir(a.movel, tipo);
    // qualquer uma das partes serve para voltar, inclusive passando por outro tipo
    for (let i = 0; i < a.movel.colunas[1].frentes.length; i += 1) {
      assert.deepEqual(trocarTipo(a.movel, { c: 1, i }, 'porta', cat, a.origem).movel.colunas, m.colunas, tipo);
    }
    const outro = tipo === 'gaveta' ? 'basculante' : 'gaveta';
    const b = trocarTipo(a.movel, a.peca, outro, cat, a.origem);
    assert.deepEqual(trocarTipo(b.movel, b.peca, 'porta', cat, b.origem).movel.colunas, m.colunas, `${tipo} e ${outro}`);
  }
  // móvel largo, em que as colunas são refeitas
  const largo = { ...criarMovel('gaveteiro', cat), largura: 0.9 };
  const p = trocarTipo(largo, { c: 0, i: 0 }, 'porta', cat);
  assert.ok(p.movel.colunas.length > 1);
  assert.deepEqual(trocarTipo(p.movel, p.peca, 'gaveta', cat, p.origem).movel.colunas, largo.colunas);
});

test('juntar_portas_vizinhas', () => {
  const m = criarMovel('aereo', cat);
  const d = dividir(m, 1, 0, cat);
  assert.ok(!podeJuntar(m, 1, 0, cat));
  for (const i of [0, 1]) {
    assert.ok(podeJuntar(d, 1, i, cat));
    assert.deepEqual(juntar(d, 1, i, cat).movel.colunas, m.colunas);
  }
  // dois basculantes de 35 cm passariam do limite de 45 cm
  const b = trocarTipo(m, { c: 0, i: 0 }, 'basculante', cat).movel;
  assert.ok(!podeJuntar(b, 0, 0, cat));
});
