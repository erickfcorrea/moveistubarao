import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { criarComodo, criarMovel, limitarMovel } from '../../public/assets/js/monte/modelo.js';
import { encaixarNaParede } from '../../public/assets/js/monte/cena.js';
import { lugarParaNovo, alturaDaFrente, renovarIds, lerMedida, paraCm } from '../../public/assets/js/monte/ui.js';
import { validarProjeto } from '../../public/assets/js/monte/validar.js';

const cat = JSON.parse(fs.readFileSync('src/dados/modulos.json', 'utf8'));

test('encaixe_pontas_e_vizinhos', () => {
  assert.equal(encaixarNaParede(0.03, 0.8, 3), 0);
  assert.equal(encaixarNaParede(2.17, 0.8, 3), 2.2);
  assert.equal(encaixarNaParede(0.84, 0.6, 3, [{ posicao: 0, largura: 0.8 }]), 0.8);
  assert.equal(encaixarNaParede(1.234, 0.6, 3), 1.23);
  assert.equal(encaixarNaParede(-1, 0.6, 3), 0);
  assert.equal(encaixarNaParede(9, 0.6, 3), 2.4);
});

test('lugar_para_novo_usa_o_vao_livre', () => {
  const c = criarComodo({ largura: 2 }, cat);
  const b1 = limitarMovel(criarMovel('balcao', cat, lugarParaNovo(c, criarMovel('balcao', cat))), cat, c).movel;
  c.moveis.push(b1);
  assert.deepEqual([b1.parede, b1.posicao], [0, 0]);
  const p2 = lugarParaNovo(c, criarMovel('balcao', cat));
  assert.deepEqual(p2, { parede: 0, posicao: 0.8 });
  // aéreo não briga com balcão (outra faixa de altura)
  assert.deepEqual(lugarParaNovo(c, criarMovel('aereo', cat)), { parede: 0, posicao: 0 });
  c.moveis.push({ ...b1, id: 'm_x', posicao: 0.8 });
  assert.equal(lugarParaNovo(c, criarMovel('balcao', cat)).parede, 3);
  assert.equal(lugarParaNovo(c, criarMovel('ilha', cat)).parede, null);
});

test('altura_da_frente_redistribui', () => {
  const m = criarMovel('gaveteiro', cat);
  const n = alturaDaFrente(m, 0, 0, 0.35, cat);
  const soma = n.colunas[0].frentes.reduce((s, f) => s + f.altura, 0);
  assert.ok(Math.abs(soma - 1) < 1e-9);
  assert.ok(Math.abs(n.colunas[0].frentes[0].altura * m.altura - 0.35) < 1e-9);
  // gaveta não fica abaixo do mínimo
  const p = alturaDaFrente(m, 0, 1, 0.02, cat);
  assert.ok(p.colunas[0].frentes[1].altura * m.altura >= cat.frentes.gaveta.alturaMin - 1e-9);
});

test('renovar_ids_de_modelo', () => {
  const dados = JSON.parse(fs.readFileSync('src/dados/modelos-monte/cozinha.json', 'utf8'));
  const c = renovarIds(dados.comodos[0]);
  assert.notEqual(c.id, dados.comodos[0].id);
  assert.equal(new Set(c.moveis.map((m) => m.id)).size, c.moveis.length);
  assert.ok(validarProjeto({ ...dados, comodos: [c, renovarIds(dados.comodos[0])] }, cat).ok);
});

test('medida_digitada_em_centimetros_ou_metros', () => {
  assert.equal(lerMedida('80', 0.3, 1.2), 0.8);
  assert.equal(lerMedida('87,5', 0.7, 0.95), 0.875);
  // hábito de digitar em metros: só vale quando em centímetros não faria sentido
  assert.equal(lerMedida('0,8', 0.3, 1.2), 0.8);
  assert.equal(lerMedida('3', 1, 15), 3);
  assert.equal(lerMedida('300', 1, 15), 3);
  assert.equal(lerMedida('5', 0, 2), 0.05); // distância do canto: 5 cm
  assert.equal(lerMedida('abc', 0, 2), null);
  assert.equal(paraCm(0.875), '87,5');
  assert.equal(paraCm(3), '300');
});
