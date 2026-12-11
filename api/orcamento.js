// POST /api/orcamento — recebe o pedido de orçamento (JSON), guarda no Blob privado e envia por e-mail.
import { put } from '@vercel/blob';
import { processarOrcamento } from './_lib/orcamento.js';

const LIMITE_CORPO = 16 * 1024;
const json = (status, corpo) => Response.json(corpo, { status, headers: { 'Cache-Control': 'no-store' } });

const armazenar = (caminho, conteudo) =>
  put(caminho, conteudo, { access: 'private', contentType: 'application/json', addRandomSuffix: false });

async function enviarEmail({ subject, html, text, replyTo }) {
  const chave = process.env.RESEND_API_KEY;
  if (!chave) throw new Error('RESEND_API_KEY não configurada');
  const resposta = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.ORCAMENTO_DE || 'Site Móveis Tubarão <onboarding@resend.dev>',
      to: [process.env.ORCAMENTO_PARA || 'tubarao_moveis@hotmail.com'],
      subject,
      html,
      text,
      ...(replyTo ? { reply_to: [replyTo] } : {}),
    }),
  });
  if (!resposta.ok) throw new Error(`Resend ${resposta.status}: ${(await resposta.text()).slice(0, 300)}`);
}

export async function POST(request) {
  const tamanho = request.headers.get('content-length');
  if (tamanho === null || !/^\d+$/.test(tamanho.trim())) return json(411, { erro: 'Tamanho do envio não informado.' });
  if (Number(tamanho) > LIMITE_CORPO) return json(413, { erro: 'Mensagem muito longa.' });
  let dados;
  try {
    dados = await request.json();
  } catch {
    return json(400, { erro: 'Envio ilegível.' });
  }
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || request.headers.get('x-real-ip') || '';
  try {
    const { status, corpo } = await processarOrcamento(dados, { ip, agora: Date.now(), armazenar, enviarEmail });
    return json(status, corpo);
  } catch (e) {
    console.error('Falha ao registrar orçamento', e);
    return json(500, { erro: 'Não conseguimos enviar agora. Tente pelo WhatsApp.' });
  }
}
