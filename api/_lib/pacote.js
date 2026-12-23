// Validação e gravação dos pacotes de projeto enviados pelo "Monte seu projeto".
// O armazenamento é injetado (`armazenar`) para que a lógica seja testável sem o Blob.
import fs from 'node:fs';
import { validarProjeto } from '../../public/assets/js/monte/validar.js';

const catalogo = JSON.parse(fs.readFileSync(new URL('../../src/dados/modulos.json', import.meta.url), 'utf8'));

const MB = 1024 * 1024;
const LIMITE_TOTAL = 4 * MB;
const LIMITE_PDF = 2.5 * MB;
const TEMPO_MINIMO = 20; // segundos
const ENVIOS_POR_HORA = 5;
const HORA = 60 * 60 * 1000;
const CAMPOS_TEXTO = ['projeto', 'site', 'tempoMontagem', 'copia'];
// Link para continuar em outro aparelho: só o projeto, sem arquivos, com cota separada da dos envios.
const COPIAS_POR_HORA = 20;
const LIMITE_COPIA = 400 * 1024;
const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const NOME = /^(c[0-5]-(frente|cima|perspectiva)\.jpg|c[0-5]-planta\.png|foto-[1-4]\.jpg|projeto\.pdf)$/;
const ID = /^[A-Za-z0-9]{22}$/;
const TIPO_ESPERADO = { jpg: 'jpeg', png: 'png', pdf: 'pdf' };
const CONTENT_TYPE = { jpeg: 'image/jpeg', png: 'image/png', pdf: 'application/pdf' };

// Envios recentes por IP (memória da instância: melhor esforço).
const enviosPorIp = new Map();

export function novoId() {
  // 248 é múltiplo de 62: descartar bytes >= 248 evita viés.
  let id = '';
  while (id.length < 22) {
    for (const b of crypto.getRandomValues(new Uint8Array(32))) {
      if (b < 248 && id.length < 22) id += BASE62[b % 62];
    }
  }
  return id;
}

export const idValido = (id) => typeof id === 'string' && ID.test(id);

export function tipoArquivo(bytes) {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return 'png';
  if (b.length >= 5 && String.fromCharCode(...b.subarray(0, 5)) === '%PDF-') return 'pdf';
  return null;
}

// Fotos da casa do cliente: não ficam guardadas em cache nenhum (ver api/projetos/[id].js).
export const ehFoto = (nome) => /^foto-/.test(nome ?? '');
export const nomeValido = (nome) => typeof nome === 'string' && NOME.test(nome);

export const prefixo = (env) => (env?.VERCEL_ENV === 'production' ? 'producao/' : 'homo/');

export const contentTypeDe = (nome) => (nome.endsWith('.json') ? 'application/json' : CONTENT_TYPE[TIPO_ESPERADO[nome.split('.').pop()]]);

const erro = (status, mensagem) => ({ status, corpo: { erro: mensagem } });

function excedeLimiteIp(ip, agora, maximo = ENVIOS_POR_HORA) {
  const chave = ip || 'desconhecido';
  const recentes = (enviosPorIp.get(chave) || []).filter((t) => agora - t < HORA);
  if (recentes.length >= maximo) {
    enviosPorIp.set(chave, recentes);
    return true;
  }
  enviosPorIp.set(chave, recentes);
  // Limpeza simples para a memória não crescer sem limite.
  if (enviosPorIp.size > 5000) {
    for (const [k, v] of enviosPorIp) if (!v.some((t) => agora - t < HORA)) enviosPorIp.delete(k);
  }
  return false;
}

// Só envios gravados com sucesso contam para o limite: uma falha (400, 500) não gasta a cota de quem tenta de novo.
function registrarEnvio(ip, agora) {
  const chave = ip || 'desconhecido';
  enviosPorIp.set(chave, [...(enviosPorIp.get(chave) || []), agora]);
}

export async function processarEnvio(formData, { ip, agora = Date.now(), armazenar, remover, env = process.env }) {
  const copia = formData.get('copia') === '1';
  const quem = copia ? `copia ${ip}` : ip;
  if (excedeLimiteIp(quem, agora, copia ? COPIAS_POR_HORA : ENVIOS_POR_HORA)) return erro(429, `Muitos ${copia ? 'links' : 'envios'}. Tente novamente em uma hora.`);

  const textos = {};
  const arquivos = [];
  let total = 0;
  for (const [campo, valor] of formData.entries()) {
    if (typeof valor === 'string') {
      if (!CAMPOS_TEXTO.includes(campo) || campo in textos) return erro(400, 'Campo inválido no envio.');
      textos[campo] = valor;
      total += valor.length;
    } else {
      arquivos.push({ nome: campo, arquivo: valor });
      total += valor.size;
    }
  }
  if (total > LIMITE_TOTAL) return erro(413, 'O envio passou de 4 MB.');

  if (textos.site) return erro(400, 'Envio recusado.');
  if (copia && (arquivos.length || total > LIMITE_COPIA)) return erro(400, 'O link guarda só o projeto.');
  const tempo = Number(textos.tempoMontagem);
  if (!copia && (!Number.isFinite(tempo) || tempo < TEMPO_MINIMO)) return erro(400, 'Envio rápido demais. Aguarde alguns segundos e envie de novo.');

  let projeto;
  try {
    projeto = JSON.parse(textos.projeto ?? '');
  } catch {
    return erro(400, 'Projeto ilegível.');
  }
  const validacao = validarProjeto(projeto, catalogo);
  if (!validacao.ok) return erro(400, `Projeto inválido: ${validacao.erros.slice(0, 3).join('; ')}`);

  const vistos = new Set();
  const conteudos = [];
  for (const { nome, arquivo } of arquivos) {
    if (!nomeValido(nome) || vistos.has(nome)) return erro(400, 'Nome de arquivo inválido.');
    vistos.add(nome);
    const comodo = /^c(\d)-/.exec(nome);
    if (comodo && Number(comodo[1]) >= projeto.comodos.length) return erro(400, 'Arquivo de cômodo inexistente.');
    if (nome === 'projeto.pdf' && arquivo.size > LIMITE_PDF) return erro(413, 'O PDF passou de 2,5 MB.');
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    if (tipoArquivo(bytes) !== TIPO_ESPERADO[nome.split('.').pop()]) return erro(400, 'Conteúdo do arquivo não confere com o nome.');
    conteudos.push({ nome, bytes });
  }

  const id = novoId();
  const base = `${prefixo(env)}projetos/${id}/`;
  const gravados = [];
  try {
    const registro = {
      id,
      criadoEm: new Date(agora).toISOString(),
      ...(copia ? { copia: true } : {}),
      arquivos: conteudos.map((c) => c.nome),
      projeto,
    };
    // Grava tudo ao mesmo tempo: o cliente está esperando o WhatsApp abrir.
    const itens = [...conteudos, { nome: 'projeto.json', bytes: new TextEncoder().encode(JSON.stringify(registro)) }];
    const resultados = await Promise.allSettled(itens.map(async ({ nome, bytes }) => {
      await armazenar(base + nome, bytes, contentTypeDe(nome));
      gravados.push(base + nome);
    }));
    const falha = resultados.find((r) => r.status === 'rejected');
    if (falha) throw falha.reason;
  } catch (e) {
    // Melhor esforço: apaga o que já foi gravado deste id; falha na limpeza só é registrada.
    if (remover && gravados.length) {
      try {
        await remover(gravados);
      } catch (falhaLimpeza) {
        console.error('Falha ao limpar envio incompleto', falhaLimpeza);
      }
    }
    throw e;
  }
  registrarEnvio(quem, agora);
  return { status: 201, corpo: { id, url: `/projeto/${id}` } };
}
