// POST /api/projetos — recebe o pacote (multipart) e grava no Blob privado.
import { put } from '@vercel/blob';
import { processarEnvio } from './_lib/pacote.js';

const LIMITE_CORPO = 4.5 * 1024 * 1024; // 4 MB de arquivos + folga do multipart

const json = (status, corpo) => Response.json(corpo, { status, headers: { 'Cache-Control': 'no-store' } });

const armazenar = (caminho, bytes, contentType) =>
  put(caminho, Buffer.from(bytes), { access: 'private', contentType, addRandomSuffix: false });

export async function POST(request) {
  if (Number(request.headers.get('content-length') || 0) > LIMITE_CORPO) return json(413, { erro: 'O envio passou de 4 MB.' });
  let formData;
  try {
    formData = await request.formData();
  } catch {
    return json(400, { erro: 'Envio ilegível.' });
  }
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || request.headers.get('x-real-ip') || '';
  try {
    const { status, corpo } = await processarEnvio(formData, { ip, agora: Date.now(), armazenar });
    return json(status, corpo);
  } catch (e) {
    console.error('Falha ao gravar projeto', e);
    return json(500, { erro: 'Não foi possível salvar o projeto agora.' });
  }
}
