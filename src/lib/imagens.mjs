// Versões derivadas das fotos (mesmas regras do antigo scripts/build.py).
// `raiz` é a pasta do projeto; `caminho` é relativo a public/assets/img, sem extensão (ex.: "cozinhas/21").
import { existsSync, statSync, unlinkSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import sharp from 'sharp';

const IMG = 'public/assets/img';
const arq = (raiz, rel) => join(raiz, IMG, rel);
const desatualizado = (alvo, origem) => !existsSync(alvo) || statSync(alvo).mtimeMs < statSync(origem).mtimeMs;

/** Miniatura de 480 px (mosaico do celular), só quando a original passa de 600 px. */
export async function gerarDerivadas(raiz, caminho) {
  const origem = arq(raiz, `${caminho}-800.webp`);
  const alvo = arq(raiz, `${caminho}-480.webp`);
  const { width } = await sharp(arq(raiz, `${caminho}.webp`)).metadata();
  if (!existsSync(origem) || width <= 600) {
    if (existsSync(alvo)) unlinkSync(alvo);
    return;
  }
  if (desatualizado(alvo, origem)) {
    await sharp(origem).resize({ width: 480, height: 480 * 4, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78, effort: 6 }).toFile(alvo);
  }
}

/** { w, h, w800, w480 } com w480 = null quando não há miniatura. */
export async function medidas(raiz, caminho) {
  const { width: w, height: h } = await sharp(arq(raiz, `${caminho}.webp`)).metadata();
  const { width: w800 } = await sharp(arq(raiz, `${caminho}-800.webp`)).metadata();
  const p480 = arq(raiz, `${caminho}-480.webp`);
  const w480 = existsSync(p480) ? (await sharp(p480).metadata()).width : null;
  return { w, h, w800, w480 };
}

/** Recorte central 3:5 usado no banner do celular. Devolve o caminho público. */
export async function recorteRetrato(raiz, caminho) {
  const origem = arq(raiz, `${caminho}.webp`);
  const alvo = arq(raiz, `${caminho}-retrato.webp`);
  if (desatualizado(alvo, origem)) {
    const { width: w, height: h } = await sharp(origem).metadata();
    const rw = Math.round((h * 3) / 5);
    await sharp(origem).extract({ left: Math.floor((w - rw) / 2), top: 0, width: rw, height: h }).webp({ quality: 80, effort: 6 }).toFile(alvo);
  }
  return `assets/img/${caminho}-retrato.webp`;
}

/** Imagem 1200x630 (JPEG) para compartilhar o link; sem foto, a imagem padrão da marca. */
export async function imagemOg(raiz, caminho) {
  if (!caminho) return 'assets/img/marca/og.jpg';
  const nome = `og/${caminho.replace('/', '-')}.jpg`;
  const origem = arq(raiz, `${caminho}.webp`);
  const alvo = arq(raiz, nome);
  if (desatualizado(alvo, origem)) {
    mkdirSync(dirname(alvo), { recursive: true });
    const { width: w, height: h } = await sharp(origem).metadata();
    const recorte = w / h > 1200 / 630
      ? { left: Math.floor((w - Math.round((h * 1200) / 630)) / 2), top: 0, width: Math.round((h * 1200) / 630), height: h }
      : { left: 0, top: Math.floor((h - Math.round((w * 630) / 1200)) / 2), width: w, height: Math.round((w * 630) / 1200) };
    await sharp(origem).extract(recorte).resize(1200, 630).jpeg({ quality: 82, progressive: true, mozjpeg: true }).toFile(alvo);
  }
  return `assets/img/${nome}`;
}

/** Cor média da versão de 800 px, usada de fundo enquanto a foto carrega. */
export async function corMedia(raiz, caminho) {
  const { channels } = await sharp(arq(raiz, `${caminho}-800.webp`)).removeAlpha().stats();
  return '#' + channels.slice(0, 3).map((c) => Math.floor(c.mean).toString(16).padStart(2, '0')).join('');
}
