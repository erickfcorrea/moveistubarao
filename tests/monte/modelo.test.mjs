import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  criarProjeto, criarComodo, criarMovel, limitarMovel, definirColunas, trocarFrente, moverFrente,
  definirAbertura, sobreposicoes, serializar, desserializar, resumoTexto, tabelaMoveis,
} from '../../public/assets/js/monte/modelo.js';
import { validarProjeto } from '../../public/assets/js/monte/validar.js';

const cat = JSON.parse(fs.readFileSync('src/dados/modulos.json', 'utf8'));
const tol = 1e-9;

test('criarMovel_balcao_padrao', () => {
  const m = criarMovel('balcao', cat);
  assert.equal(m.largura, 0.8);
  assert.equal(m.altura, 0.87);
  assert.equal(m.profundidade, 0.58);
  assert.equal(m.elevacao, 0);
  assert.equal(m.mdf, 'carvalho-nordico');
  assert.equal(m.puxador, 'gola');
  assert.equal(m.colunas.length, 2);
  assert.deepEqual(m.colunas.map((c) => c.frentes.length), [1, 1]);
  assert.deepEqual(m.colunas.map((c) => c.frentes[0].tipo), ['porta', 'porta']);
  assert.deepEqual(m.colunas.map((c) => c.frentes[0].abre), ['esquerda', 'direita']);
});

test('criarMovel_frentes_padrao_por_tipo', () => {
  assert.deepEqual(criarMovel('painel', cat).colunas, []);
  assert.deepEqual(criarMovel('bancada', cat).colunas, []);
  assert.deepEqual(criarMovel('gaveteiro', cat).colunas[0].frentes.map((f) => f.tipo), ['gaveta', 'gaveta', 'gaveta']);
  assert.deepEqual(criarMovel('torre', cat).colunas[0].frentes.map((f) => f.tipo), ['porta', 'nicho', 'porta']);
  assert.deepEqual(criarMovel('nicho', cat).colunas[0].frentes.map((f) => f.tipo), ['nicho']);
  const gr = criarMovel('guarda_roupa', cat);
  assert.equal(gr.colunas.length, 3);
  assert.ok(gr.colunas.every((c) => c.largura * gr.largura <= 0.6 + tol && c.largura * gr.largura >= 0.45));
  const ilha = criarMovel('ilha', cat, { parede: null, x: 1, z: 1 });
  assert.ok(ilha.colunas.flat().length && ilha.colunas.every((c) => c.frentes.every((f) => f.tipo === 'gaveta')));
  assert.equal(ilha.parede, null);
});

test('limita_medidas', () => {
  const b = { ...criarMovel('balcao', cat), largura: 5 };
  const r = limitarMovel(b, cat, criarComodo({ largura: 8, profundidade: 4, altura: 2.7 }));
  assert.equal(r.movel.largura, 1.2);
  assert.ok(r.avisos.length > 0 && r.avisos.some((a) => /largura/i.test(a)));
  const a = { ...criarMovel('aereo', cat), elevacao: 0.2 };
  assert.equal(limitarMovel(a, cat, criarComodo({ altura: 2.7 })).movel.elevacao, 1.3);
});

test('limita_reduz_colunas_quando_porta_ficaria_estreita', () => {
  const b = { ...criarMovel('balcao', cat), largura: 0.3 };
  const { movel } = limitarMovel(b, cat, criarComodo({}));
  assert.equal(movel.colunas.length, 1);
});

test('limita_na_parede', () => {
  const comodo = criarComodo({ largura: 2, profundidade: 3, altura: 2.7 });
  const b = { ...criarMovel('balcao', cat), largura: 1.2, posicao: 1.5 };
  const r = limitarMovel(b, cat, comodo);
  assert.equal(r.movel.posicao, 0.8);
  assert.ok(r.avisos.length > 0);
});

test('limita_movel_livre_dentro_do_comodo', () => {
  const comodo = criarComodo({ largura: 4, profundidade: 4, altura: 2.7 });
  const ilha = criarMovel('ilha', cat, { parede: null, x: 9, z: -2 });
  const { movel } = limitarMovel(ilha, cat, comodo);
  assert.equal(movel.x, 4 - 1.6);
  assert.equal(movel.z, 0);
});

test('limita_nao_muta_a_entrada', () => {
  const b = { ...criarMovel('balcao', cat), largura: 5 };
  limitarMovel(b, cat, criarComodo({}));
  assert.equal(b.largura, 5);
});

test('redistribui_frentes', () => {
  const gr = { ...criarMovel('guarda_roupa', cat), largura: 3.0 };
  const r = definirColunas(gr, 2, cat);
  assert.ok(r.colunas.length >= 5);
  for (const c of r.colunas) {
    const w = c.largura * 3.0;
    assert.ok(w >= 0.25 - tol && w <= 0.6 + tol, `largura ${w}`);
  }
  assert.equal(gr.colunas.length, 3);
});

test('redistribui_respeita_minimo_de_porta', () => {
  const b = criarMovel('balcao', cat);
  assert.equal(definirColunas(b, 10, cat).colunas.length, 3);
  assert.equal(definirColunas(b, 3, cat).colunas.length, 3);
  assert.equal(definirColunas(b, 1, cat).colunas.length, 2);
});

test('gaveta_limites', () => {
  const gr = { ...criarMovel('guarda_roupa', cat), altura: 2.4 };
  const r = trocarFrente(gr, 0, 0, 'gaveta', cat);
  const frentes = r.colunas[0].frentes;
  assert.equal(frentes[0].tipo, 'gaveta');
  assert.ok(frentes[0].altura * r.altura <= 0.35 + tol);
  assert.ok(frentes.length > 1);
  assert.ok(frentes.slice(1).every((f) => f.tipo === 'porta'));
  assert.ok(Math.abs(frentes.reduce((s, f) => s + f.altura, 0) - 1) < tol);
  assert.equal(gr.colunas[0].frentes.length, 1);
});

test('trocar_frente_resto_pequeno_nao_cria_gaveta_fina', () => {
  const b = { ...criarMovel('balcao', cat), altura: 0.7, colunas: [{ largura: 1, frentes: [{ tipo: 'porta', altura: 1, abre: 'esquerda' }] }], largura: 0.5 };
  const r = trocarFrente(b, 0, 0, 'gaveta', cat);
  const g = r.colunas[0].frentes;
  assert.ok(g.every((f) => f.tipo !== 'gaveta' || f.altura * 0.7 <= 0.35 + tol));
  assert.ok(g.every((f) => f.tipo !== 'porta' || f.altura * 0.7 >= 0.1 - tol));
});

test('trocar_nicho_largo_em_porta_refaz_colunas', () => {
  const n = { ...criarMovel('nicho', cat), largura: 2.0 };
  const r = trocarFrente(n, 0, 0, 'porta', cat);
  assert.ok(r.colunas.length >= 4);
  assert.ok(r.colunas.every((c) => c.largura * 2.0 <= 0.6 + tol));
});

test('mover_e_abrir_frente', () => {
  const t = criarMovel('torre', cat);
  const r = moverFrente(t, 0, 1, 1);
  assert.deepEqual(r.colunas[0].frentes.map((f) => f.tipo), ['porta', 'porta', 'nicho']);
  assert.deepEqual(moverFrente(t, 0, 2, 1), t);
  const b = criarMovel('balcao', cat);
  assert.equal(definirAbertura(b, 0, 0, 'direita').colunas[0].frentes[0].abre, 'direita');
  assert.equal(definirAbertura(b, 0, 0, 'cima').colunas[0].frentes[0].abre, 'esquerda');
});

test('sobreposicao_detectada', () => {
  const comodo = criarComodo({ largura: 4, profundidade: 3, altura: 2.7 });
  const a = { ...criarMovel('balcao', cat), posicao: 0 };
  const b = { ...criarMovel('balcao', cat), posicao: 0.5 };
  comodo.moveis = [a, b];
  assert.deepEqual(sobreposicoes(comodo), [[a.id, b.id]]);
});

test('sem_sobreposicao_quando_encostado_ou_em_alturas_diferentes', () => {
  const comodo = criarComodo({ largura: 4, profundidade: 3, altura: 2.7 });
  const a = { ...criarMovel('balcao', cat), posicao: 0 };
  const b = { ...criarMovel('balcao', cat), posicao: 0.8 };
  const aereo = { ...criarMovel('aereo', cat), posicao: 0 };
  comodo.moveis = [a, b, aereo];
  assert.deepEqual(sobreposicoes(comodo), []);
});

test('sobreposicao_com_obstaculo', () => {
  const comodo = criarComodo({ largura: 4, profundidade: 3, altura: 2.7 });
  const a = criarMovel('balcao', cat);
  comodo.moveis = [a];
  comodo.obstaculos = [{ tipo: 'coluna', parede: null, x: 0.5, y: 0.2, largura: 0.3, profundidade: 0.3, altura: 2.7, elevacao: 0 }];
  assert.deepEqual(sobreposicoes(comodo), [[a.id, 'o_0']]);
});

test('desserializar_invalido', () => {
  for (const txt of ['{"versao":99}', 'lixo', 'null', '[]', '{"versao":1}']) {
    const r = desserializar(txt);
    assert.deepEqual(r.projeto, criarProjeto(), txt);
    assert.ok(r.aviso, txt);
  }
});

test('serializa_e_desserializa', () => {
  const p = criarProjeto();
  p.nome = 'Casa';
  p.comodos.push(criarComodo({ nome: 'Cozinha', largura: 3.2, profundidade: 2.6, altura: 2.7 }));
  const r = desserializar(serializar(p));
  assert.equal(r.aviso, null);
  assert.deepEqual(r.projeto, p);
});

test('comodo_limites', () => {
  const c = criarComodo({ nome: 'X', largura: 0.5, profundidade: 30, altura: 5 });
  assert.deepEqual([c.largura, c.profundidade, c.altura], [1, 15, 4]);
  assert.match(c.id, /^c_/);
  assert.match(criarMovel('balcao', cat).id, /^m_/);
});

test('validar_rejeita', () => {
  const p = criarProjeto();
  for (let i = 0; i < 7; i += 1) p.comodos.push(criarComodo({}));
  assert.equal(validarProjeto(p, cat).ok, false);

  const q = criarProjeto();
  q.comodos.push(criarComodo({}));
  q.comodos[0].largura = 'abc';
  const r = validarProjeto(q, cat);
  assert.equal(r.ok, false);
  assert.ok(r.erros.length > 0);

  const s = criarProjeto();
  s.comodos.push(criarComodo({}));
  for (let i = 0; i < 41; i += 1) s.comodos[0].moveis.push({ ...criarMovel('nicho', cat), id: `m_${i}` });
  assert.equal(validarProjeto(s, cat).ok, false);

  assert.equal(validarProjeto(null, cat).ok, false);
  assert.equal(validarProjeto({ versao: 1, comodos: 'x' }, cat).ok, false);
});

test('validar_rejeita_movel_fora_dos_limites', () => {
  const p = criarProjeto();
  const c = criarComodo({});
  c.moveis.push({ ...criarMovel('balcao', cat), largura: 5 });
  c.moveis.push({ ...criarMovel('balcao', cat), tipo: 'sofa' });
  c.moveis.push({ ...criarMovel('balcao', cat), puxador: '../x' });
  p.comodos.push(c);
  const r = validarProjeto(p, cat);
  assert.equal(r.ok, false);
  assert.ok(r.erros.length >= 3);
});

test('validar_aceita_projeto_criado_e_limitado', () => {
  const p = criarProjeto();
  const tipos = Object.keys(cat.modulos);
  // 40 móveis por cômodo é o limite: o catálogo inteiro ocupa mais de um
  for (let i = 0; i < tipos.length; i += 40) {
    const c = criarComodo({ nome: 'Teste', largura: 3, profundidade: 3, altura: 2.7 });
    c.moveis = tipos.slice(i, i + 40).map((t) => limitarMovel(criarMovel(t, cat, { posicao: 0 }), cat, c).movel);
    p.comodos.push(c);
  }
  const r = validarProjeto(p, cat);
  assert.deepEqual(r.erros, []);
});

test('modelos_validos', () => {
  const arquivos = fs.readdirSync('src/dados/modelos-monte').filter((f) => f.endsWith('.json'));
  assert.deepEqual(arquivos.sort(), ['banheiro.json', 'cozinha.json', 'escritorio.json', 'lavanderia.json', 'quarto.json', 'sala.json', 'vazio.json']);
  for (const f of arquivos) {
    const p = JSON.parse(fs.readFileSync(`src/dados/modelos-monte/${f}`, 'utf8'));
    const r = validarProjeto(p, cat);
    assert.deepEqual(r.erros, [], f);
    assert.ok(r.ok, f);
    for (const c of p.comodos) {
      assert.deepEqual(sobreposicoes(c, cat), [], `${f}: sobreposição`);
      for (const m of c.moveis) assert.deepEqual(limitarMovel(m, cat, c).avisos, [], `${f}: ${m.id}`);
    }
  }
});

test('resumo_texto', () => {
  const p = criarProjeto();
  const c = criarComodo({ nome: 'Cozinha', largura: 3.2, profundidade: 2.6, altura: 2.7 });
  c.moveis.push(criarMovel('balcao', cat));
  p.comodos.push(c);
  const t = resumoTexto(p, cat);
  assert.ok(t.includes('Cozinha 3,20 × 2,60 m (pé-direito 2,70): 1 móvel'), t);
  assert.ok(t.includes('Total: 1 cômodo, 1 móvel.'), t);
});

test('tabela_moveis', () => {
  const c = criarComodo({ largura: 3, profundidade: 3, altura: 2.7 });
  c.moveis.push(criarMovel('balcao', cat), criarMovel('gaveteiro', cat, { parede: 1, posicao: 0.5 }));
  const [a, g] = tabelaMoveis(c, cat);
  assert.equal(a.nome, 'Balcão');
  assert.equal(a.medidas, '0,80 × 0,87 × 0,58');
  assert.equal(a.frentes, '2 portas (esq./dir.) de 40 × 74 cm');
  assert.equal(a.mdf, 'carvalho-nordico');
  assert.match(g.frentes, /^3 gavetas de 50 × [\d,]+ cm$/);
  assert.match(g.posicao, /direita.*0,50 m/);
});

test('porta_e_janela_seguem_a_parede', async () => {
  const { paredeDoObstaculo, porNaParede } = await import('../../public/assets/js/monte/modelo.js');
  const c = { largura: 3, profundidade: 4, altura: 2.7 };
  const janela = { tipo: 'janela', parede: 0, x: 1, y: 0, largura: 1.2, profundidade: 0.1, altura: 1.2, elevacao: 1 };
  assert.equal(paredeDoObstaculo(janela, c), 0);
  const dir = porNaParede(janela, c, 1);
  assert.deepEqual([dir.x, dir.y, dir.largura, dir.profundidade, dir.parede], [2.9, 1, 0.1, 1.2, 1]);
  assert.equal(paredeDoObstaculo(dir, c), 1);
  const volta = porNaParede(dir, c, 0);
  assert.deepEqual([volta.x, volta.y, volta.largura], [1, 0, 1.2]);
  // solta no meio do cômodo (projetos antigos): continua com as medidas livres
  assert.equal(paredeDoObstaculo({ ...janela, x: 1, y: 2 }, c), null);
  assert.equal(paredeDoObstaculo({ ...janela, tipo: 'coluna' }, c), null);
});

test('vizinhos_acompanham_a_mudanca_de_largura', async () => {
  const { acomodarVizinhos } = await import('../../public/assets/js/monte/modelo.js');
  const m = (id, posicao, largura, elevacao = 0, parede = 0) => ({ id, parede, posicao, largura, elevacao, altura: 0.8 });
  const c = { largura: 3, profundidade: 3, altura: 2.7, moveis: [m('a', 0, 0.6), m('b', 0.6, 0.8), m('c', 1.4, 0.8), m('d', 0.6, 0.8, 1.5), m('e', 0.6, 0.8, 0, 1)] };
  const pos = (lista) => lista.map((x) => x.posicao);
  const a = c.moveis[0];
  // cresce: b e c andam; o aéreo e o móvel da outra parede ficam
  assert.deepEqual(pos(acomodarVizinhos(c, a, { ...a, largura: 0.8 })), [0, 0.8, 1.6, 0.6, 0.6]);
  // encolhe: os encostados voltam juntos
  assert.deepEqual(pos(acomodarVizinhos(c, a, { ...a, largura: 0.4 })), [0, 0.4, 1.2, 0.6, 0.6]);
  // não cabe: ninguém sai do lugar
  assert.deepEqual(pos(acomodarVizinhos({ ...c, largura: 2.3 }, a, { ...a, largura: 0.9 })), pos(c.moveis));
});
