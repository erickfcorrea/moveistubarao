import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { criarComodo, criarMovel, criarProjeto } from '../../public/assets/js/monte/modelo.js';
import { pendencias } from '../../public/assets/js/monte/conferir.js';

const cat = JSON.parse(fs.readFileSync('src/dados/modulos.json', 'utf8'));
const obst = (tipo, x) => ({ tipo, parede: 2, x, y: 2.9, largura: 0.8, profundidade: 0.1, altura: 1, elevacao: 0 });

test('conferencia_aponta_o_que_falta', () => {
  const p = criarProjeto();
  const c = criarComodo({ nome: 'Cozinha' }, cat);
  p.comodos.push(c);
  assert.deepEqual(pendencias(p, cat).map((x) => x.acao), ['Adicionar', 'Marcar', 'Marcar']);
  c.moveis.push(criarMovel('balcao', cat), criarMovel('balcao', cat));
  const [mesmo] = pendencias(p, cat);
  assert.match(mesmo.texto, /Balcão e Balcão estão no mesmo lugar/);
  assert.equal(mesmo.movel, c.moveis[0].id);
  c.moveis.pop();
  c.obstaculos.push(obst('porta', 0), obst('janela', 1));
  assert.deepEqual(pendencias(p, cat), []);
});
