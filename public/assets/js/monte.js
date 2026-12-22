// Monte seu projeto: carrega catálogos, recupera o projeto salvo e liga a interface.
// O Three.js só é baixado quando a pessoa entra num cômodo (a tela inicial é HTML puro).
import { criarProjeto, desserializar } from './monte/modelo.js';
import { validarProjeto } from './monte/validar.js';
import { iniciarUI, CHAVE_SALVO } from './monte/ui.js';
import { criarCena } from './monte/cena.js';
import { iniciarTutorial } from './monte/tutorial.js';

const ACABAMENTOS_RESERVA = {
  mdf: [{ id: 'carvalho-nordico', nome: 'Carvalho Nórdico', marca: 'Guararapes', tipo: 'madeirado', base: '#d2b994', veio: '#a88a62' }],
  puxadores: [{ id: 'gola', nome: 'Perfil gola em alumínio' }, { id: 'push', nome: 'Sem puxador (toque)' }],
};

async function json(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

function recuperar(catalogo) {
  let txt = null;
  try { txt = localStorage.getItem(CHAVE_SALVO); } catch { /* sem armazenamento */ }
  if (!txt) return { projeto: criarProjeto(), aviso: null };
  const { projeto, aviso } = desserializar(txt);
  if (aviso) return { projeto, aviso };
  if (!validarProjeto(projeto, catalogo).ok) {
    return { projeto: criarProjeto(), aviso: 'O projeto salvo neste aparelho tem dados que o editor não aceita. Começando um projeto novo.' };
  }
  return { projeto, aviso: null };
}

async function iniciar(raiz) {
  let catalogo;
  try {
    catalogo = await json('assets/data/modulos.json');
  } catch (e) {
    console.warn('[monte]', e);
    const erro = raiz.querySelector('[data-aviso]');
    erro.textContent = 'Não foi possível carregar o editor. Confira a conexão e recarregue a página.';
    erro.hidden = false;
    return;
  }
  const acabamentos = await json('assets/data/acabamentos.json').catch(() => ACABAMENTOS_RESERVA);
  const canvas = raiz.querySelector('.mt-canvas');
  let libs = null;
  let cenaAtual = null;
  addEventListener('pagehide', (e) => { if (!e.persisted && cenaAtual) cenaAtual.destruir(); });
  const carregarCena = async (callbacks) => {
    if (!libs) {
      // em sequência: menos conexões simultâneas em servidores simples
      const THREE = await import('../vendor/three/three.module.min.js');
      const { OrbitControls } = await import('../vendor/three/addons/controls/OrbitControls.js');
      const { RoomEnvironment } = await import('../vendor/three/addons/environments/RoomEnvironment.js');
      libs = { THREE, OrbitControls, RoomEnvironment };
    }
    cenaAtual = criarCena(canvas, libs.THREE, { ...libs, catalogo, acabamentos }, callbacks);
    return cenaAtual;
  };
  raiz.classList.add('pronto');
  const estado = recuperar(catalogo);
  window.monte = iniciarUI(raiz, { estado, catalogo, acabamentos, cena: carregarCena });
  iniciarTutorial(raiz, { abrirSozinho: !estado.projeto.comodos.length });
}

const raiz = document.querySelector('.mt');
if (raiz) iniciar(raiz);
