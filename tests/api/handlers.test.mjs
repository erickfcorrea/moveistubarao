import test from 'node:test';
import assert from 'node:assert/strict';
import { POST, GET as acordar } from '../../api/projetos.js';
import { GET } from '../../api/projetos/[id].js';

test('post_sem_content_length', async () => {
  const corpo = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('x')); c.close(); } });
  const r = await POST(new Request('http://localhost/api/projetos', { method: 'POST', body: corpo, duplex: 'half' }));
  assert.equal(r.headers.get('content-length'), null);
  assert.equal(r.status, 411);
});

test('post_content_length_grande', async () => {
  const r = await POST(new Request('http://localhost/api/projetos', {
    method: 'POST', body: 'x', headers: { 'content-length': String(5 * 1024 * 1024) },
  }));
  assert.equal(r.status, 413);
});

test('get_projetos_so_acorda', async () => {
  const r = await acordar();
  assert.equal(r.status, 204);
});

test('get_percent_malformado', async () => {
  const r = await GET(new Request('http://localhost/api/projetos/%E0%A4%A'));
  assert.equal(r.status, 404);
});
