// GET /api/projetos/<id>               → projeto.json
// GET /api/projetos/<id>?arquivo=<nome> → imagem/PDF do pacote
import { get } from '@vercel/blob';
import { ehFoto, idValido, nomeValido, prefixo, contentTypeDe } from '../_lib/pacote.js';

const naoEncontrado = () =>
  Response.json({ erro: 'Projeto não encontrado.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });

export async function GET(request) {
  const url = new URL(request.url);
  // Sem decodificar: ids válidos são base62, e um '%' malformado apenas falha no idValido (404).
  const id = url.pathname.split('/').filter(Boolean).pop() || '';
  const arquivo = url.searchParams.get('arquivo');
  if (!idValido(id) || (arquivo !== null && !nomeValido(arquivo))) return naoEncontrado();

  const nome = arquivo ?? 'projeto.json';
  let resultado;
  try {
    resultado = await get(`${prefixo(process.env)}projetos/${id}/${nome}`, { access: 'private' });
  } catch (e) {
    console.error('Falha ao ler projeto', e);
    return Response.json({ erro: 'Não foi possível abrir o projeto agora.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!resultado || resultado.statusCode !== 200) return naoEncontrado();

  return new Response(resultado.stream, {
    status: 200,
    headers: {
      'Content-Type': contentTypeDe(nome),
      'Cache-Control': arquivo && !ehFoto(arquivo) ? 'private, max-age=86400' : 'no-store',
      'X-Robots-Tag': 'noindex, noimageindex',
      // PDF enviado pelo visitante: baixa em vez de abrir no domínio do site.
      ...(nome.endsWith('.pdf') ? { 'Content-Disposition': 'attachment; filename="projeto.pdf"' } : {}),
    },
  });
}
