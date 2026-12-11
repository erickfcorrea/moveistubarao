import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { processarOrcamento, validarOrcamento, montarEmail, _zerarLimite } from '../../api/_lib/orcamento.js';

const valido = { nome: 'Ana Souza', telefone: '(48) 99999-1234', email: 'ana@exemplo.com', ambiente: 'Cozinhas', cidade: 'Tubarão', mensagem: 'Cozinha em L' };

function deps() {
  const salvos = [];
  const emails = [];
  return {
    salvos,
    emails,
    ip: '1.2.3.4',
    env: { VERCEL_ENV: 'production' },
    armazenar: async (caminho, conteudo) => salvos.push({ caminho, conteudo }),
    enviarEmail: async (m) => emails.push(m),
  };
}

beforeEach(() => _zerarLimite());

test('pedido válido é guardado e enviado por e-mail', async () => {
  const d = deps();
  const r = await processarOrcamento(valido, d);
  assert.equal(r.status, 201);
  assert.equal(d.salvos.length, 1);
  assert.match(d.salvos[0].caminho, /^producao\/orcamentos\/[A-Za-z0-9_-]+\.json$/);
  assert.equal(d.emails.length, 1);
  assert.equal(d.emails[0].replyTo, 'ana@exemplo.com');
  assert.match(d.emails[0].subject, /Cozinhas — Ana Souza/);
});

test('nome e telefone são obrigatórios; e-mail é opcional mas validado', () => {
  assert.deepEqual(Object.keys(validarOrcamento({ ...valido, nome: '', telefone: '123' }).campos).sort(), ['nome', 'telefone']);
  assert.ok(validarOrcamento({ ...valido, email: '' }).pedido);
  assert.equal(validarOrcamento({ ...valido, email: 'nao-e-email' }).campos.email, 'Confira o e-mail.');
  assert.ok(validarOrcamento({ ...valido, ambiente: 'Hackeado' }).campos.ambiente);
});

test('campo escondido preenchido (robô) não guarda nem envia', async () => {
  const d = deps();
  const r = await processarOrcamento({ ...valido, site: 'http://spam' }, d);
  assert.equal(r.status, 201);
  assert.equal(d.salvos.length + d.emails.length, 0);
});

test('falha no e-mail devolve 502, mas o pedido fica guardado', async () => {
  const d = deps();
  d.enviarEmail = async () => { throw new Error('fora do ar'); };
  const r = await processarOrcamento(valido, d);
  assert.equal(r.status, 502);
  assert.equal(d.salvos.length, 1);
});

test('limite de 5 envios por hora por IP; falhas não contam', async () => {
  const d = deps();
  await processarOrcamento({ ...valido, nome: '' }, d);
  for (let i = 0; i < 5; i++) assert.equal((await processarOrcamento(valido, d)).status, 201);
  assert.equal((await processarOrcamento(valido, d)).status, 429);
});

test('o e-mail escapa HTML do cliente', () => {
  const { html } = montarEmail({ ...valido, mensagem: '<script>x</script>' }, 'abc');
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});
