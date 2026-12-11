// Pedido de orçamento do formulário do site: valida, guarda no Blob privado e envia por e-mail (Resend).
import { novoId, prefixo } from './pacote.js';

const HORA = 60 * 60 * 1000;
const ENVIOS_POR_HORA = 5;
const enviosPorIp = new Map();

const AMBIENTES = ['Cozinhas', 'Quartos', 'Salas', 'Banheiros', 'Escritórios', 'Comerciais', 'Outro / mais de um'];
const EMAIL = /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[^\s@<>()",;]+$/;

const erro = (status, mensagem, extra = {}) => ({ status, corpo: { erro: mensagem, ...extra } });
const texto = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+\n/g, '\n').slice(0, max) : '');
const escapar = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function validarOrcamento(dados) {
  if (!dados || typeof dados !== 'object') return { erro: 'Envio ilegível.' };
  const nome = texto(dados.nome, 80);
  const telefone = texto(dados.telefone, 30);
  const email = texto(dados.email, 120);
  const ambiente = texto(dados.ambiente, 40);
  const cidade = texto(dados.cidade, 80);
  const mensagem = texto(dados.mensagem, 2000);
  const campos = {};
  if (nome.length < 2) campos.nome = 'Informe seu nome.';
  const digitos = telefone.replace(/\D/g, '');
  if (digitos.length < 10 || digitos.length > 13) campos.telefone = 'Informe um WhatsApp ou telefone com DDD.';
  if (email && !EMAIL.test(email)) campos.email = 'Confira o e-mail.';
  if (!AMBIENTES.includes(ambiente)) campos.ambiente = 'Escolha o ambiente.';
  if (Object.keys(campos).length) return { erro: 'Confira os campos.', campos };
  return { pedido: { nome, telefone, email, ambiente, cidade, mensagem } };
}

export function montarEmail(p, id) {
  const linhas = [
    ['Nome', p.nome],
    ['WhatsApp / telefone', p.telefone],
    ['E-mail', p.email || '(não informado)'],
    ['Ambiente', p.ambiente],
    ['Cidade e bairro', p.cidade || '(não informado)'],
    ['O que imagina', p.mensagem || '(não informado)'],
  ];
  const wa = 'https://wa.me/55' + p.telefone.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1f2a36">
<h2 style="margin:0 0 12px">Novo pedido de orçamento pelo site</h2>
<table cellpadding="6" style="border-collapse:collapse">${linhas
    .map(([k, v]) => `<tr><td style="color:#666;vertical-align:top"><b>${k}</b></td><td style="white-space:pre-wrap">${escapar(v)}</td></tr>`)
    .join('')}</table>
<p style="margin-top:16px"><a href="${wa}" style="background:#25d366;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Responder no WhatsApp</a></p>
<p style="color:#999;font-size:12px">Pedido ${id}</p></div>`;
  const text = linhas.map(([k, v]) => `${k}: ${v}`).join('\n') + `\n\nResponder no WhatsApp: ${wa}\nPedido ${id}`;
  return { subject: `Orçamento: ${p.ambiente} — ${p.nome}`, html, text };
}

function excedeLimite(ip, agora) {
  const chave = ip || 'desconhecido';
  const recentes = (enviosPorIp.get(chave) || []).filter((t) => agora - t < HORA);
  enviosPorIp.set(chave, recentes);
  if (enviosPorIp.size > 5000) for (const [k, v] of enviosPorIp) if (!v.some((t) => agora - t < HORA)) enviosPorIp.delete(k);
  return recentes.length >= ENVIOS_POR_HORA;
}

export function _zerarLimite() {
  enviosPorIp.clear();
}

export async function processarOrcamento(dados, { ip, agora = Date.now(), armazenar, enviarEmail, env = process.env }) {
  // Campo escondido que só robôs preenchem: responde "ok" sem fazer nada.
  if (dados && typeof dados.site === 'string' && dados.site.trim()) return { status: 201, corpo: { ok: true } };
  if (excedeLimite(ip, agora)) return erro(429, 'Muitos envios. Tente novamente em uma hora ou fale pelo WhatsApp.');
  const { pedido, erro: msg, campos } = validarOrcamento(dados);
  if (!pedido) return erro(400, msg, campos ? { campos } : {});

  const id = novoId();
  const registro = { id, criadoEm: new Date(agora).toISOString(), ...pedido };
  await armazenar(`${prefixo(env)}orcamentos/${id}.json`, JSON.stringify(registro, null, 2));

  try {
    await enviarEmail({ ...montarEmail(pedido, id), replyTo: pedido.email || undefined });
  } catch (e) {
    console.error('Falha ao enviar e-mail do orçamento', id, e);
    return erro(502, 'Não conseguimos enviar agora. Tente pelo WhatsApp.', { id });
  }
  enviosPorIp.set(ip || 'desconhecido', [...(enviosPorIp.get(ip || 'desconhecido') || []), agora]);
  return { status: 201, corpo: { ok: true, id } };
}
