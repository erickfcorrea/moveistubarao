import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, statSync, existsSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { gerarDerivadas, recorteRetrato, imagemOg, medidas, corMedia } from '../src/lib/imagens.mjs';

const IMG = 'public/assets/img';

async function raizCom(w, h) {
  const raiz = mkdtempSync(join(tmpdir(), 'img-'));
  mkdirSync(join(raiz, IMG, 'cozinhas'), { recursive: true });
  const foto = sharp({ create: { width: w, height: h, channels: 3, background: '#9c6b3c' } });
  await foto.clone().webp().toFile(join(raiz, IMG, 'cozinhas/1.webp'));
  await foto.clone().resize(Math.round(w / 2)).webp().toFile(join(raiz, IMG, 'cozinhas/1-800.webp'));
  return raiz;
}

test('gera miniatura de 480 px a partir da versão de 800 quando a original passa de 600 px', async () => {
  const raiz = await raizCom(1200, 1600);
  await gerarDerivadas(raiz, 'cozinhas/1');
  const m = await sharp(join(raiz, IMG, 'cozinhas/1-480.webp')).metadata();
  assert.equal(m.width, 480);
});

test('não gera miniatura de 480 quando a original tem até 600 px', async () => {
  const raiz = await raizCom(600, 400);
  await gerarDerivadas(raiz, 'cozinhas/1');
  assert.equal(existsSync(join(raiz, IMG, 'cozinhas/1-480.webp')), false);
});

test('não regenera a miniatura se ela é mais nova que a de 800', async () => {
  const raiz = await raizCom(1200, 1600);
  await gerarDerivadas(raiz, 'cozinhas/1');
  const alvo = join(raiz, IMG, 'cozinhas/1-480.webp');
  const futuro = new Date(Date.now() + 60_000);
  utimesSync(alvo, futuro, futuro);
  await gerarDerivadas(raiz, 'cozinhas/1');
  // o sistema de arquivos do Linux guarda a data com precisão diferente (diferença < 1 ms)
  assert.ok(Math.abs(statSync(alvo).mtimeMs - futuro.getTime()) < 1);
});

test('medidas devolve largura, altura e larguras das versões menores', async () => {
  const raiz = await raizCom(1200, 1600);
  await gerarDerivadas(raiz, 'cozinhas/1');
  assert.deepEqual(await medidas(raiz, 'cozinhas/1'), { w: 1200, h: 1600, w800: 600, w480: 480 });
});

test('imagem de compartilhamento tem 1200x630 em JPEG', async () => {
  const raiz = await raizCom(1200, 1600);
  const caminho = await imagemOg(raiz, 'cozinhas/1');
  assert.equal(caminho, 'assets/img/og/cozinhas-1.jpg');
  const m = await sharp(join(raiz, 'public', caminho)).metadata();
  assert.deepEqual([m.width, m.height, m.format], [1200, 630, 'jpeg']);
});

test('sem foto, a imagem de compartilhamento é a padrão da marca', async () => {
  assert.equal(await imagemOg('/qualquer', undefined), 'assets/img/marca/og.jpg');
});

test('recorte em retrato é 3:5 central', async () => {
  const raiz = await raizCom(1600, 1000);
  const caminho = await recorteRetrato(raiz, 'cozinhas/1');
  assert.equal(caminho, 'assets/img/cozinhas/1-retrato.webp');
  const m = await sharp(join(raiz, 'public', caminho)).metadata();
  assert.deepEqual([m.width, m.height], [600, 1000]);
});

test('cor média vem da versão de 800 em hexadecimal (até 2 de diferença por canal, a foto é WebP com perdas)', async () => {
  const raiz = await raizCom(1200, 1600);
  const cor = await corMedia(raiz, 'cozinhas/1');
  assert.match(cor, /^#[0-9a-f]{6}$/);
  const canais = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  canais(cor).forEach((v, i) => assert.ok(Math.abs(v - canais('#9c6b3c')[i]) <= 2, cor));
});
