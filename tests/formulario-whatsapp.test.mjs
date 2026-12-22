import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const codigo = fs.readFileSync('public/assets/js/site.js', 'utf8');
const CAMPOS = ['nome', 'telefone', 'email', 'ambiente', 'cidade', 'mensagem', 'site'];

// Roda o site.js com um formulário mínimo, envia e devolve o texto que iria para o WhatsApp
function textoEnviado(valores) {
  const ouvintes = {};
  const elements = Object.fromEntries(CAMPOS.map((c) => [c, {
    value: valores[c] ?? '', addEventListener() {}, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, focus() {},
  }]));
  const status = { dataset: {}, hidden: true, links: [], append(el) { this.links.push(el); } };
  const form = {
    elements,
    dataset: { whatsapp: '5548000000000' },
    querySelector: (s) => (s === '.quote-status' ? status : null),
    hasAttribute: () => false,
    addEventListener: (tipo, fn) => { ouvintes[tipo] = fn; },
  };
  const abertos = [];
  const window = { addEventListener() {}, open: (url) => abertos.push(url) };
  const document = {
    querySelector: (s) => (s === '.quote-form' ? form : null),
    querySelectorAll: () => [],
    getElementById: () => null,
    addEventListener() {},
    createElement: () => ({}),
  };
  vm.runInNewContext(codigo, { window, document, location: { pathname: '/' } });
  ouvintes.submit({ preventDefault() {} });
  assert.equal(abertos.length, 1);
  // se o WhatsApp não abrir sozinho, o aviso traz um link com a mesma mensagem
  assert.equal(status.hidden, false);
  assert.deepEqual(status.links.map((l) => l.href), abertos);
  return new URL(abertos[0]).searchParams.get('text');
}

test('whatsapp_leva_todos_os_dados_preenchidos', () => {
  assert.equal(textoEnviado({
    nome: 'Ana & Zé', telefone: '(48) 99999-1234', email: 'ana+casa@teste.com', ambiente: 'Cozinhas', cidade: 'Tubarão, Centro', mensagem: 'Armário de 2 m\nbranco',
  }), [
    'Olá! Meu nome é Ana & Zé e gostaria de um orçamento.',
    'Telefone: (48) 99999-1234',
    'E-mail: ana+casa@teste.com',
    'Ambiente: Cozinhas',
    'Local: Tubarão, Centro',
    'Detalhes: Armário de 2 m\nbranco',
  ].join('\n'));
});

test('whatsapp_omite_telefone_e_email_vazios', () => {
  const base = { nome: 'Ana', ambiente: 'Quartos' };
  assert.doesNotMatch(textoEnviado({ ...base, telefone: '  ' }), /Telefone:|E-mail:/);
  const soTelefone = textoEnviado({ ...base, telefone: '48999991234' });
  assert.match(soTelefone, /^Telefone: 48999991234$/m);
  assert.doesNotMatch(soTelefone, /E-mail:/);
  const soEmail = textoEnviado({ ...base, email: 'a@b.com' });
  assert.match(soEmail, /^E-mail: a@b\.com$/m);
  assert.doesNotMatch(soEmail, /Telefone:/);
});

test('whatsapp_sem_ambiente_escolhido_nao_inventa_um', () => {
  assert.equal(textoEnviado({ nome: 'Ana' }), 'Olá! Meu nome é Ana e gostaria de um orçamento.');
});
