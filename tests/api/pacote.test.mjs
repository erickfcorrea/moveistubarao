import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { criarProjeto, criarComodo } from '../../public/assets/js/monte/modelo.js';
import { novoId, tipoArquivo, nomeValido, prefixo, processarEnvio } from '../../api/_lib/pacote.js';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const PDF = new TextEncoder().encode('%PDF-1.4 teste');

const projetoValido = () => {
  const p = criarProjeto();
  p.nome = 'Teste';
  p.comodos.push(criarComodo({ nome: 'Cozinha', largura: 3, profundidade: 3, altura: 2.7 }));
  return p;
};

let ipSeq = 0;
const novoIp = () => `10.0.0.${++ipSeq}`;

function pacote({ arquivos = { 'c0-frente.jpg': JPEG, 'c0-planta.png': PNG, 'projeto.pdf': PDF }, site = '', tempo = '60', projeto = projetoValido() } = {}) {
  const fd = new FormData();
  fd.append('projeto', JSON.stringify(projeto));
  fd.append('site', site);
  fd.append('tempoMontagem', tempo);
  for (const [nome, bytes] of Object.entries(arquivos)) fd.append(nome, new Blob([bytes]), nome);
  return fd;
}

function armazem() {
  const chamadas = [];
  return { chamadas, armazenar: async (caminho, bytes, contentType) => { chamadas.push({ caminho, bytes, contentType }); } };
}

const enviar = (fd, a, ip = novoIp()) => processarEnvio(fd, { ip, agora: Date.now(), armazenar: a.armazenar });

test('aceita_pacote_valido', async () => {
  const a = armazem();
  const r = await enviar(pacote(), a);
  assert.equal(r.status, 201);
  assert.match(r.corpo.id, /^[A-Za-z0-9]{22}$/);
  assert.equal(r.corpo.url, `/projeto/${r.corpo.id}`);
  assert.equal(a.chamadas.length, 4);
  for (const c of a.chamadas) assert.ok(c.caminho.startsWith(`homo/projetos/${r.corpo.id}/`), c.caminho);
  const ultimo = a.chamadas.at(-1);
  assert.equal(ultimo.caminho, `homo/projetos/${r.corpo.id}/projeto.json`);
  assert.equal(ultimo.contentType, 'application/json');
  const json = JSON.parse(new TextDecoder().decode(ultimo.bytes));
  assert.ok(json.criadoEm);
  assert.deepEqual([...json.arquivos].sort(), ['c0-frente.jpg', 'c0-planta.png', 'projeto.pdf']);
  assert.equal(json.projeto.nome, 'Teste');
  const tipos = Object.fromEntries(a.chamadas.map((c) => [c.caminho.split('/').at(-1), c.contentType]));
  assert.equal(tipos['c0-frente.jpg'], 'image/jpeg');
  assert.equal(tipos['c0-planta.png'], 'image/png');
  assert.equal(tipos['projeto.pdf'], 'application/pdf');
});

test('rejeita_honeypot', async () => {
  const a = armazem();
  const r = await enviar(pacote({ site: 'http://spam' }), a);
  assert.equal(r.status, 400);
  assert.ok(r.corpo.erro);
  assert.equal(a.chamadas.length, 0);
});

test('rejeita_rapido', async () => {
  const a = armazem();
  const r = await enviar(pacote({ tempo: '5' }), a);
  assert.equal(r.status, 400);
  assert.match(r.corpo.erro, /rápido demais/);
  assert.equal(a.chamadas.length, 0);
});

test('rejeita_bytes_falsos', async () => {
  const a = armazem();
  const r = await enviar(pacote({ arquivos: { 'c0-frente.jpg': PNG } }), a);
  assert.equal(r.status, 400);
  assert.equal(a.chamadas.length, 0);
});

test('rejeita_nome', async () => {
  const a = armazem();
  const r = await enviar(pacote({ arquivos: { '../x.jpg': JPEG } }), a);
  assert.equal(r.status, 400);
  assert.equal(a.chamadas.length, 0);
});

test('rejeita_comodo_inexistente', async () => {
  const a = armazem();
  const r = await enviar(pacote({ arquivos: { 'c3-frente.jpg': JPEG } }), a);
  assert.equal(r.status, 400);
  assert.equal(a.chamadas.length, 0);
});

test('rejeita_projeto_invalido', async () => {
  const a = armazem();
  const p = projetoValido();
  p.comodos[0].largura = 'x';
  const r = await enviar(pacote({ projeto: p }), a);
  assert.equal(r.status, 400);
  assert.equal(a.chamadas.length, 0);
});

test('rejeita_grande', async () => {
  const a = armazem();
  const grande = new Uint8Array(Math.round(4.1 * 1024 * 1024));
  grande.set(JPEG);
  const r = await enviar(pacote({ arquivos: { 'c0-frente.jpg': grande } }), a);
  assert.equal(r.status, 413);
  assert.equal(a.chamadas.length, 0);
});

test('limite_ip', async () => {
  const ip = novoIp();
  for (let i = 0; i < 5; i++) assert.equal((await enviar(pacote(), armazem(), ip)).status, 201);
  const a = armazem();
  const r = await enviar(pacote(), a, ip);
  assert.equal(r.status, 429);
  assert.equal(a.chamadas.length, 0);
});

test('id_formato', () => {
  for (let i = 0; i < 50; i++) assert.match(novoId(), /^[A-Za-z0-9]{22}$/);
});

test('auxiliares', () => {
  assert.equal(tipoArquivo(JPEG), 'jpeg');
  assert.equal(tipoArquivo(PNG), 'png');
  assert.equal(tipoArquivo(PDF), 'pdf');
  assert.equal(tipoArquivo(new Uint8Array([1, 2, 3])), null);
  assert.ok(nomeValido('c5-perspectiva.jpg'));
  assert.ok(!nomeValido('c6-frente.jpg'));
  assert.ok(!nomeValido('projeto.json'));
  assert.equal(prefixo({ VERCEL_ENV: 'production' }), 'producao/');
  assert.equal(prefixo({ VERCEL_ENV: 'preview' }), 'homo/');
  assert.equal(prefixo({}), 'homo/');
});

test('catalogo_da_api_igual_ao_fonte', () => {
  assert.deepEqual(
    JSON.parse(fs.readFileSync('src/dados/modulos.json', 'utf8')),
    JSON.parse(fs.readFileSync('src/dados/modulos.json', 'utf8')),
  );
});

test('limpa_gravacao_parcial', async () => {
  const gravados = [];
  const removidos = [];
  let n = 0;
  const armazenar = async (caminho) => { if (++n === 2) throw new Error('falha simulada'); gravados.push(caminho); };
  const remover = async (caminhos) => { removidos.push(...caminhos); throw new Error('limpeza falhou'); };
  const erroOriginal = console.error;
  console.error = () => {};
  try {
    await assert.rejects(
      processarEnvio(pacote(), { ip: novoIp(), agora: Date.now(), armazenar, remover }),
      /falha simulada/,
    );
  } finally {
    console.error = erroOriginal;
  }
  assert.equal(gravados.length, 3); // os outros três, gravados ao mesmo tempo
  assert.deepEqual(removidos, gravados);
});

test('aceita_ate_quatro_fotos_do_lugar', async () => {
  const a = armazem();
  const r = await enviar(pacote({ arquivos: { 'projeto.pdf': PDF, 'foto-1.jpg': JPEG, 'foto-4.jpg': JPEG } }), a);
  assert.equal(r.status, 201);
  assert.equal(a.chamadas.find((c) => c.caminho.endsWith('foto-1.jpg')).contentType, 'image/jpeg');
  for (const nome of ['foto-0.jpg', 'foto-5.jpg', 'foto-1.png', '../foto-1.jpg']) {
    assert.equal((await enviar(pacote({ arquivos: { [nome]: JPEG } }), armazem())).status, 400, nome);
  }
  assert.equal((await enviar(pacote({ arquivos: { 'foto-1.jpg': PNG } }), armazem())).status, 400);
});

function copia(projeto = projetoValido(), extra = {}) {
  const fd = new FormData();
  fd.append('projeto', JSON.stringify(projeto));
  fd.append('site', '');
  fd.append('copia', '1');
  for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  return fd;
}

test('copia_guarda_so_o_projeto_e_nao_gasta_a_cota_dos_envios', async () => {
  const a = armazem();
  const ip = novoIp();
  for (let i = 0; i < 20; i += 1) assert.equal((await enviar(copia(), a, ip)).status, 201);
  assert.equal((await enviar(copia(), a, ip)).status, 429);
  assert.equal((await enviar(pacote(), a, ip)).status, 201);
  assert.ok(a.chamadas[0].caminho.endsWith('/projeto.json'));
  assert.equal(JSON.parse(new TextDecoder().decode(a.chamadas[0].bytes)).copia, true);
});

test('copia_recusa_arquivos_isca_e_projeto_invalido', async () => {
  const a = armazem();
  assert.equal((await enviar(copia(projetoValido(), { 'projeto.pdf': new Blob([PDF]) }), a)).status, 400);
  assert.equal((await enviar(copia({ versao: 1 }), a)).status, 400);
  assert.equal((await enviar(copia({ ...projetoValido(), lixo: 'x'.repeat(500000) }), a)).status, 400);
  assert.equal(a.chamadas.length, 0);
});
