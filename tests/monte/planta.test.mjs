import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { criarComodo, criarMovel, limitarMovel } from '../../public/assets/js/monte/modelo.js';
import { plantaSVG } from '../../public/assets/js/monte/planta.js';

const cat = JSON.parse(fs.readFileSync('src/dados/modulos.json', 'utf8'));

function textos(svg) {
  return [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
}

test('planta_cotas', () => {
  const svg = plantaSVG(criarComodo({ largura: 3.2, profundidade: 2.6 }, cat), cat);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.ok(textos(svg).includes('320'));
  assert.ok(textos(svg).includes('260'));
  assert.ok(textos(svg).includes('Parede 1 — fundo'));
});

test('planta_movel', () => {
  const c = criarComodo({ largura: 3.2, profundidade: 2.6 }, cat);
  const { movel } = limitarMovel(criarMovel('balcao', cat, { parede: 0, posicao: 0.5 }), cat, c);
  c.moveis.push(movel);
  const svg = plantaSVG(c, cat, { destaque: movel.id });
  assert.ok(textos(svg).includes('80'));
  assert.ok(textos(svg).includes('Balcão'));
  assert.ok(svg.includes('#d9731a'));
});

test('planta_obstaculos', () => {
  const c = criarComodo({ largura: 3, profundidade: 3 }, cat);
  c.obstaculos.push({ tipo: 'janela', parede: 1, x: 2.9, y: 1, largura: 0.1, profundidade: 1, altura: 1, elevacao: 1 });
  c.obstaculos.push({ tipo: 'coluna', parede: null, x: 1, y: 1, largura: 0.3, profundidade: 0.3, altura: 2.7, elevacao: 0 });
  const t = textos(plantaSVG(c, cat));
  assert.ok(t.includes('Janela') && t.includes('Coluna'));
});

test('planta_escala', () => {
  for (const lado of [15, 1]) {
    const svg = plantaSVG(criarComodo({ largura: lado, profundidade: lado }, cat), cat);
    const vb = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    assert.equal(vb.length, 4);
    assert.ok(vb.every(Number.isFinite));
    const tamanhos = [...svg.matchAll(/font-size="([^"]+)"/g)].map((m) => Number(m[1]));
    assert.ok(tamanhos.length > 0 && tamanhos.every((n) => n > 0));
    assert.ok(!svg.includes('NaN'));
  }
});

test('planta_sem_dependencias', () => {
  const c = criarComodo({}, cat);
  c.moveis.push(criarMovel('balcao', cat));
  c.obstaculos.push({ tipo: 'viga', parede: null, x: 0, y: 0, largura: 1, profundidade: 0.3, altura: 0.3, elevacao: 2.4 });
  const svg = plantaSVG(c, cat);
  assert.ok(!/href=|url\(|@import/.test(svg));
});

test('planta_escapa_nome', () => {
  const svg = plantaSVG(criarComodo({ nome: '<b>' }, cat), cat);
  assert.ok(!svg.includes('<b>'));
  assert.ok(svg.includes('&lt;b&gt;'));
});

test('planta_modulo_fino_sem_rotulo_na_caixa', () => {
  const c = criarComodo({ largura: 4, profundidade: 4 }, cat);
  const a = { ...criarMovel('painel', cat, { parede: 3, posicao: 0.5 }), largura: 1.8, profundidade: 0.02 };
  const b = { ...criarMovel('painel', cat, { parede: 1, posicao: 0.5 }), largura: 1.3, profundidade: 0.02 };
  c.moveis.push(a, b);
  const t = textos(plantaSVG(c, cat));
  // Só a cadeia de cotas mostra a largura; o rótulo da caixa é omitido.
  assert.equal(t.filter((x) => x === '180').length, 1);
  assert.equal(t.filter((x) => x === '130').length, 1);
  assert.ok(!t.includes('Painel'));
});
