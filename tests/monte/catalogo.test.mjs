import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../../public/assets/vendor/three/three.module.min.js';
import { criarComodo, criarMovel, limitarMovel, sobreposicoes, tabelaMoveis, resumoTexto } from '../../public/assets/js/monte/modelo.js';
import { criarMateriais, construirMovel } from '../../public/assets/js/monte/geometria.js';
import { validarProjeto } from '../../public/assets/js/monte/validar.js';
import { acrescentar, aplicarMudanca, apoiadosEm, furosDe, itensDoComodo, retirar, suporteDe, tipoDoComodo } from '../../public/assets/js/monte/encaixe.js';
import { textoAcabamento, mapaAcabamentos } from '../../public/assets/js/monte/apoio.js';
import { plantaSVG } from '../../public/assets/js/monte/planta.js';

const cat = JSON.parse(fs.readFileSync('src/dados/modulos.json', 'utf8'));
const mats = criarMateriais(THREE);
const tipos = Object.keys(cat.modulos);
const comodo = (nome, largura = 4, profundidade = 4) => criarComodo({ nome, largura, profundidade, altura: 2.7 }, cat);
// acrescenta na ordem e confere que nada bateu em nada
function montar(c, lista) {
  const novos = lista.map((t) => { const r = acrescentar(c, t, cat); c.moveis = r.moveis; return r; });
  assert.deepEqual(sobreposicoes(c, cat), [], `${lista}`);
  assert.deepEqual(validarProjeto({ versao: 1, comodos: [c] }, cat).erros, []);
  return novos;
}
const mudar = (c, m) => { c.moveis = aplicarMudanca(c, limitarMovel(m, cat, c).movel, cat); };
const doTipo = (c, t) => c.moveis.find((m) => m.tipo === t);

test('cada_item_cabe_na_propria_caixa', () => {
  for (const tipo of tipos) {
    const def = cat.modulos[tipo];
    for (const k of [0, 1, 2]) {
      const m = { ...criarMovel(tipo, cat), largura: def.largura[k], altura: def.altura[k], profundidade: def.profundidade[k] };
      const g = construirMovel(THREE, m, mats, cat);
      g.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(g, true);
      const t = 0.006;
      const onde = `${tipo} (${['padrão', 'mínimo', 'máximo'][k]}): ${JSON.stringify([b.min, b.max, [m.largura, m.altura, m.profundidade]])}`;
      assert.ok(b.min.x >= -t && b.min.y >= -t && b.min.z >= -t, onde);
      assert.ok(b.max.x <= m.largura + t && b.max.y <= m.altura + t && b.max.z <= m.profundidade + t, onde);
      // e preenche a caixa, para a medida mostrada ser a de verdade
      assert.ok(b.max.x - b.min.x > m.largura * 0.8 && b.max.y - b.min.y > m.altura * 0.85 && b.max.z - b.min.z > m.profundidade * 0.8, onde);
    }
  }
});

test('catalogo_consistente', () => {
  for (const [tipo, d] of Object.entries(cat.modulos)) {
    assert.ok(cat.grupos[d.grupo], tipo);
    assert.ok(d.ambientes.length && d.ambientes.every((a) => cat.ambientes[a]), tipo);
    (d.cor ?? []).forEach((c) => assert.ok(c === 'madeira' || cat.cores[c], tipo));
    const refs = [...(d.apoia?.em ?? []), ...(d.pendura ?? []), ...(d.sobre ?? []), ...(d.junto ?? []), ...(Array.isArray(d.passa) ? d.passa : [])];
    refs.forEach((t) => assert.ok(cat.modulos[t], `${tipo} -> ${t}`));
    for (const f of ['largura', 'altura', 'profundidade', 'elevacao']) assert.ok(d[f][1] <= d[f][0] && d[f][0] <= d[f][2], `${tipo} ${f}`);
    assert.ok(fs.existsSync(`public/assets/img/monte/${tipo}.webp`), `sem imagem: ${tipo}`);
  }
});

test('cada_comodo_mostra_so_o_que_combina', () => {
  const de = (t) => itensDoComodo(cat, t).flatMap((g) => g.itens.map(([id]) => id));
  assert.ok(de('cozinha').includes('fogao') && de('cozinha').includes('geladeira') && !de('cozinha').includes('cama_casal'));
  assert.ok(de('quarto').includes('cama_casal') && !de('quarto').includes('fogao') && !de('quarto').includes('geladeira'));
  assert.ok(de('lavanderia').includes('lavadora') && de('banheiro').includes('vaso') && !de('sala').includes('vaso'));
  assert.equal(de(null).length, tipos.length);
  assert.equal(tipoDoComodo({ nome: 'Quarto do bebê' }), 'quarto');
  assert.equal(tipoDoComodo({ nome: 'Área de serviço' }), 'lavanderia');
  assert.equal(tipoDoComodo({ nome: 'Quarto', tipo: 'escritorio' }), 'escritorio');
  assert.equal(tipoDoComodo({ nome: 'Cômodo 2' }), null);
});

test('tudo_de_cada_comodo_entra_sem_bater', () => {
  for (const amb of Object.keys(cat.ambientes)) {
    const ids = itensDoComodo(cat, amb).flatMap((g) => g.itens.map(([id]) => id));
    montar(comodo(cat.ambientes[amb], 12, 12), ids);
  }
});

test('cooktop_cria_balcao_e_anda_com_ele', () => {
  const c = comodo('Cozinha');
  const [r] = montar(c, ['cooktop_gas']);
  assert.match(r.recado, /balcão/);
  let b = doTipo(c, 'balcao');
  assert.equal(suporteDe(doTipo(c, 'cooktop_gas'), c, cat).id, b.id);
  assert.ok(Math.abs(doTipo(c, 'cooktop_gas').elevacao - 0.87) < 1e-6);
  for (const parede of [1, 2, 3]) {
    mudar(c, { ...b, parede, posicao: 1.1, altura: 0.9 });
    b = doTipo(c, 'balcao');
    const k = doTipo(c, 'cooktop_gas');
    assert.equal(suporteDe(k, c, cat)?.id, b.id, `parede ${parede}`);
    assert.ok(Math.abs(k.posicao + k.largura / 2 - (b.posicao + b.largura / 2)) < 0.002);
    assert.ok(Math.abs(k.elevacao - 0.9) < 1e-6);
  }
  mudar(c, { ...b, parede: null, x: 1, z: 1 });
  assert.ok(suporteDe(doTipo(c, 'cooktop_gas'), c, cat));
  assert.deepEqual(sobreposicoes(c, cat), []);
  const f = retirar(c, b.id, cat);
  assert.deepEqual([f.moveis.length, f.levou], [0, 1]);
});

test('cuba_recorta_o_tampo', () => {
  const c = comodo('Cozinha');
  montar(c, ['balcao', 'cuba_cozinha', 'cooktop_inducao']);
  const b = suporteDe(doTipo(c, 'cuba_cozinha'), c, cat);
  const furos = furosDe(b, c, cat);
  assert.equal(furos.length, 1);
  assert.ok(furos[0].x0 > 0 && furos[0].x1 < b.largura && furos[0].z0 > 0 && furos[0].z1 < b.profundidade);
  const tampo = construirMovel(THREE, b, mats, cat, furos).getObjectByName('tampo');
  const raio = new THREE.Raycaster(new THREE.Vector3(b.largura / 2, 2, b.profundidade / 2), new THREE.Vector3(0, -1, 0));
  tampo.updateMatrixWorld(true);
  assert.equal(raio.intersectObject(tampo).length, 0);
  // a segunda peça não coube em cima da cuba: ganhou outro balcão
  assert.equal(c.moveis.filter((m) => m.tipo === 'balcao').length, 2);
});

test('forno_e_micro_ondas_entram_na_torre', () => {
  const c = comodo('Cozinha');
  montar(c, ['forno', 'micro_ondas_embutir']);
  const torre = doTipo(c, 'torre');
  assert.equal(c.moveis.filter((m) => m.tipo === 'torre').length, 1);
  assert.equal(apoiadosEm(torre, c, cat).length, 2);
  mudar(c, { ...torre, posicao: 2, profundidade: 0.6 });
  assert.equal(apoiadosEm(doTipo(c, 'torre'), c, cat).length, 2);
  mudar(c, { ...doTipo(c, 'forno'), altura: 0.46 });
  assert.equal(apoiadosEm(doTipo(c, 'torre'), c, cat).length, 2);
  assert.deepEqual(validarProjeto({ versao: 1, comodos: [c] }, cat).erros, []);
});

test('tv_no_painel_e_cadeiras_na_mesa', () => {
  const c = comodo('Sala', 5, 5);
  montar(c, ['painel', 'tv', 'sofa_3', 'mesa_jantar', 'cadeira', 'cadeira', 'cadeira', 'cadeira']);
  assert.ok(Math.abs(doTipo(c, 'tv').recuo - doTipo(c, 'painel').profundidade) < 1e-6);
  assert.equal(doTipo(c, 'sofa_3').parede, 2); // de frente para a TV
  const giros = c.moveis.filter((m) => m.tipo === 'cadeira').map((m) => m.rotacao);
  assert.ok(giros.includes(180) && giros.includes(0));
  const s = retirar(c, doTipo(c, 'painel').id, cat);
  const tv = s.moveis.find((m) => m.tipo === 'tv');
  assert.ok(tv && tv.recuo === undefined);
});

test('coifa_em_cima_do_fogao', () => {
  const c = comodo('Cozinha');
  montar(c, ['geladeira', 'fogao', 'coifa']);
  const [f, k] = [doTipo(c, 'fogao'), doTipo(c, 'coifa')];
  assert.equal(k.parede, f.parede);
  assert.ok(Math.abs(k.posicao + k.largura / 2 - f.posicao - f.largura / 2) < 0.02);
});

test('textos_separam_planejados_dos_outros', () => {
  const c = comodo('Cozinha');
  montar(c, ['balcao', 'fogao', 'mesa_jantar']);
  assert.match(resumoTexto({ comodos: [c] }, cat), /1 móvel planejado e 2 outros itens/);
  const nomes = mapaAcabamentos({ mdf: [{ id: cat.padrao.mdf, nome: 'Carvalho' }], puxadores: [{ id: 'gola', nome: 'Gola' }] });
  assert.deepEqual(tabelaMoveis(c, cat).map((l) => textoAcabamento(nomes, l)), ['MDF Carvalho; puxador Gola', 'Inox', 'MDF Carvalho']);
  assert.match(plantaSVG(c, cat), /Mesa de jantar/);
});

test('busca_entende_apelidos_e_acentos', async () => {
  const { buscarItens } = await import('../../public/assets/js/monte/encaixe.js');
  const ids = (t, tipo) => buscarItens(cat, t, tipo).map(([id]) => id);
  assert.equal(ids('forno', 'cozinha')[0], 'forno');
  assert.ok(ids('GELADEIRAS', 'cozinha').includes('geladeira'));
  assert.equal(ids('privada')[0], 'vaso');
  assert.equal(ids('pia', 'cozinha')[0], 'cuba_cozinha');
  assert.ok(ids('máquina de lavar roupa').includes('lavadora'));
  assert.ok(ids('cama', 'cozinha').includes('cama_casal')); // acha também o que é de outro cômodo
  assert.deepEqual(ids('   '), []);
  assert.deepEqual(ids('xyz'), []);
});

test('espaco_que_sobra_e_item_que_nao_cabe', async () => {
  const { espacoNasParedes, trechosLivres, cabeNoComodo, acrescentar } = await import('../../public/assets/js/monte/encaixe.js');
  const c = { id: 'c_a', nome: 'Cozinha', tipo: 'cozinha', largura: 3, profundidade: 3, altura: 2.7, obstaculos: [], moveis: [] };
  c.moveis = acrescentar(c, 'balcao', cat).moveis;
  assert.equal(espacoNasParedes(c, cat)[0], 2.2);
  const m = c.moveis[0];
  assert.deepEqual(trechosLivres(c, m, 0, cat).livres, [{ posicao: 0, largura: 3 }]); // o próprio móvel não conta
  // janela alta não atrapalha o balcão; porta atrapalha
  c.obstaculos = [{ tipo: 'porta', parede: 0, x: 2.2, y: 0, largura: 0.8, profundidade: 0.1, altura: 2.1, elevacao: 0 }];
  assert.equal(espacoNasParedes(c, cat)[0], 1.4);
  assert.equal(cabeNoComodo(c, 'geladeira', cat), true);
  // cômodo de 1 x 1 m: a geladeira ocupa quase tudo
  const p = { ...c, largura: 1, profundidade: 1, obstaculos: [], moveis: [] };
  p.moveis = acrescentar(p, 'geladeira', cat).moveis;
  assert.equal(cabeNoComodo(p, 'geladeira', cat), false);
  // com 50 cm livres, o balcão entra mais estreito em vez de ficar em cima do outro
  const e = { ...c, largura: 1.3, profundidade: 1, obstaculos: [], moveis: [{ ...m, posicao: 0 }] };
  const r = acrescentar(e, 'balcao', cat);
  assert.equal(r.movel.largura, 0.5);
  assert.match(r.recado, /50 cm/);
});
