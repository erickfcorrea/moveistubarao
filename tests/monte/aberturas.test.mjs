import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { criarProjeto, criarComodo, paredeDoObstaculo } from '../../public/assets/js/monte/modelo.js';
import { comAberturas } from '../../public/assets/js/monte/aberturas.js';
import { pendencias } from '../../public/assets/js/monte/conferir.js';
import { validarProjeto } from '../../public/assets/js/monte/validar.js';

const ler = (nome) => JSON.parse(fs.readFileSync(new URL(`../../src/dados/${nome}.json`, import.meta.url), 'utf8'));
const catalogo = ler('modulos');
const acabamentos = ler('acabamentos');
const projetoCom = (c) => ({ ...criarProjeto(), comodos: [c] });

test('porta_e_janela_encostam_na_parede_escolhida_e_cabem', () => {
  for (const [largura, profundidade] of [[3.2, 2.6], [1, 1], [15, 1.05]]) {
    const vazio = criarComodo({ nome: 'Cozinha', largura, profundidade, altura: 2.2 }, catalogo);
    for (const parede of [0, 1, 2, 3]) {
      for (const onde of ['inicio', 'meio', 'fim']) {
        const c = comAberturas(vazio, { porta: { parede, onde }, janela: { parede: (parede + 1) % 4, onde } });
        assert.deepEqual(c.obstaculos.map((o) => paredeDoObstaculo(o, c)), [parede, (parede + 1) % 4]);
        for (const o of c.obstaculos) {
          assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.largura <= largura + 1e-9 && o.y + o.profundidade <= profundidade + 1e-9, JSON.stringify(o));
          assert.ok(o.elevacao >= 0 && o.elevacao + o.altura <= c.altura + 1e-9);
        }
        assert.deepEqual(validarProjeto(projetoCom(c), catalogo).erros, []);
      }
    }
    assert.equal(vazio.obstaculos.length, 0);
  }
});

test('quem_disse_que_nao_tem_janela_nao_recebe_o_aviso', () => {
  const vazio = criarComodo({ nome: 'Quarto' }, catalogo);
  const textos = (escolhas) => pendencias(projetoCom(comAberturas(vazio, escolhas)), catalogo).map((x) => x.texto).join(' ');
  assert.match(textos({}), /porta.*janela/);
  assert.doesNotMatch(textos({ porta: { parede: 2, onde: 'fim' }, janela: 'nao' }), /porta|janela/);
});

test('cores_do_comodo_sao_validadas', () => {
  const c = criarComodo({ nome: 'Sala' }, catalogo);
  const erros = (x) => validarProjeto(projetoCom({ ...c, ...x }), catalogo).erros.length;
  assert.equal(erros({ corParede: acabamentos.paredes[1].id, piso: acabamentos.pisos[3].id }), 0);
  assert.equal(erros({ corParede: '<b>' }), 1);
  assert.equal(erros({ piso: 3 }), 1);
});
