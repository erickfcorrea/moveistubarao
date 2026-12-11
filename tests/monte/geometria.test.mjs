import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../../public/assets/vendor/three/three.module.min.js';
import { criarComodo, criarMovel } from '../../public/assets/js/monte/modelo.js';
import { criarMateriais, construirMovel, construirComodo, posicionarMovel } from '../../public/assets/js/monte/geometria.js';

const cat = JSON.parse(fs.readFileSync('src/dados/modulos.json', 'utf8'));
const mats = criarMateriais(THREE);

const nomes = (g, re) => {
  const lista = [];
  g.traverse((o) => { if (re.test(o.name)) lista.push(o); });
  return lista;
};

test('balcao_tem_portas', () => {
  const g = construirMovel(THREE, criarMovel('balcao', cat), mats, cat);
  const portas = nomes(g, /^porta_\d+$/);
  assert.equal(portas.length, 2);
  assert.deepEqual(portas.map((p) => p.userData.abre).sort(), ['direita', 'esquerda']);
  portas.forEach((p) => assert.equal(p.userData.angulo, 100));
  assert.equal(nomes(g, /^puxador_/).length, 2);
});

test('gaveteiro_tem_gavetas', () => {
  const g = construirMovel(THREE, criarMovel('gaveteiro', cat), mats, cat);
  const gavetas = nomes(g, /^gaveta_\d+$/);
  assert.equal(gavetas.length, 3);
  gavetas.forEach((gv) => assert.ok(Math.abs(gv.userData.curso - 0.375) < 1e-6));
});

test('dimensoes_bbox', () => {
  const m = criarMovel('balcao', cat);
  const g = construirMovel(THREE, m, mats, cat);
  const t = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
  assert.ok(Math.abs(t.x - 0.8) <= 0.005, `x ${t.x}`);
  assert.ok(Math.abs(t.y - 0.87) <= 0.005, `y ${t.y}`);
  assert.ok(Math.abs(t.z - 0.58) <= 0.005, `z ${t.z}`);
  assert.equal(g.name, `movel_${m.id}`);
  assert.equal(g.userData.movelId, m.id);
});

test('parede_1_rotaciona', () => {
  const c = criarComodo({ largura: 3, profundidade: 4 }, cat);
  const m = criarMovel('balcao', cat, { parede: 1, posicao: 1 });
  const g = construirMovel(THREE, m, mats, cat);
  posicionarMovel(g, m, c);
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g);
  assert.ok(Math.abs(b.max.x - 3) < 0.005, `max.x ${b.max.x}`);
  assert.ok(Math.abs(b.min.x - (3 - 0.58)) < 0.005, `min.x ${b.min.x}`);
  assert.ok(Math.abs(b.min.z - 1) < 0.005 && Math.abs(b.max.z - 1.8) < 0.005);
  // a frente aponta para dentro do cômodo (-x): a porta fica junto de min.x
  const p = nomes(g, /^porta_\d+$/)[0].getWorldPosition(new THREE.Vector3());
  assert.ok(p.x < 3 - 0.5, `porta em x ${p.x}`);
});

test('comodo_paredes', () => {
  const g = construirComodo(THREE, criarComodo({}, cat), mats);
  assert.equal(nomes(g, /^parede_[0-3]$/).length, 4);
  assert.equal(nomes(g, /^piso$/).length, 1);
});
