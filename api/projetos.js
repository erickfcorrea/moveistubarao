// POST /api/projetos — recebe o pacote (multipart) e grava no Blob privado.
import { put, del } from '@vercel/blob';
import { processarEnvio } from './_lib/pacote.js';

// 4 MB de arquivos + folga do multipart; a Vercel também corta corpos acima de ~4,5 MB na plataforma.
const LIMITE_CORPO = 4.5 * 1024 * 1024;

const json = (status, corpo) => Response.json(corpo, { status, headers: { 'Cache-Control': 'no-store' } });

const armazenar = (caminho, bytes, contentType) =>
  put(caminho, Buffer.from(bytes), { access: 'private', contentType, addRandomSuffix: false });

const remover = (caminhos) => del(caminhos);

// O editor chama ao abrir a aba Enviar, para a função já estar ligada quando a pessoa tocar no botão.
export const GET = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request) {
  // Sem content-length (corpo chunked) o formData() leria tudo antes de qualquer checagem: recusa.
  const tamanho = request.headers.get('content-length');
  if (tamanho === null || !/^\d+$/.test(tamanho.trim())) return json(411, { erro: 'Tamanho do envio não informado.' });
  if (Number(tamanho) > LIMITE_CORPO) return json(413, { erro: 'O envio passou de 4 MB.' });
  let formData;
  try {
    formData = await request.formData();
  } catch {
    return json(400, { erro: 'Envio ilegível.' });
  }
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || request.headers.get('x-real-ip') || '';
  try {
    const { status, corpo } = await processarEnvio(formData, { ip, agora: Date.now(), armazenar, remover });
    return json(status, corpo);
  } catch (e) {
    console.error('Falha ao gravar projeto', e);
    return json(500, { erro: 'Não foi possível salvar o projeto agora.' });
  }
}
