// Monte seu projeto: carrega catálogos, recupera o projeto salvo e liga a interface.
// O Three.js só é baixado quando a pessoa entra num cômodo (a tela inicial é HTML puro).
import { criarProjeto, desserializar, serializar } from './monte/modelo.js';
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

// Projeto que veio por link (?projeto=<id>): devolve o projeto, ou { aviso } se não deu para abrir.
async function doLink(catalogo) {
  const id = new URLSearchParams(location.search).get('projeto');
  if (!id) return null;
  // sai do endereço: recarregar a página não pode trazer a cópia antiga por cima das mudanças
  history.replaceState(history.state, '', location.pathname);
  if (!/^[A-Za-z0-9]{22}$/.test(id)) return { aviso: 'O link do projeto está incompleto. Peça para mandarem de novo.' };
  try {
    const r = await fetch(`/api/projetos/${id}`, { cache: 'no-store' });
    if (r.status === 404) return { aviso: 'Não encontramos o projeto desse link.' };
    if (!r.ok) throw new Error(String(r.status));
    const { projeto, aviso } = desserializar(JSON.stringify((await r.json()).projeto));
    if (aviso || !projeto.comodos.length || !validarProjeto(projeto, catalogo).ok) return { aviso: 'O projeto desse link não pode ser aberto no editor.' };
    return { projeto };
  } catch (e) {
    console.warn('[monte]', e);
    return { aviso: 'Não foi possível abrir o projeto do link agora. Confira a internet e abra o link de novo.' };
  }
}

// Com outro projeto guardado no aparelho, a pessoa decide qual fica.
function escolherProjeto(raiz) {
  const janela = raiz.querySelector('[data-escolha]');
  if (!janela.showModal) return Promise.resolve(confirm('Abrir o projeto do link no lugar do que está guardado neste aparelho?'));
  return new Promise((ok) => {
    let abrir = false;
    janela.querySelector('[data-abrir-link]').addEventListener('click', () => { abrir = true; janela.close(); });
    janela.querySelector('[data-ficar]').addEventListener('click', () => janela.close());
    janela.addEventListener('close', () => ok(abrir), { once: true });
    janela.showModal();
  });
}

async function comLink(raiz, catalogo, local) {
  const link = await doLink(catalogo);
  if (!link) return local;
  if (link.aviso) return { ...local, aviso: link.aviso };
  const texto = serializar(link.projeto);
  if (local.projeto.comodos.length && serializar(local.projeto) !== texto && !await escolherProjeto(raiz)) return local;
  try { localStorage.setItem(CHAVE_SALVO, texto); } catch { /* sem armazenamento */ }
  return { projeto: link.projeto, aviso: 'Projeto aberto. O que você mudar fica guardado neste aparelho.' };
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
  const estado = await comLink(raiz, catalogo, recuperar(catalogo));
  window.monte = iniciarUI(raiz, { estado, catalogo, acabamentos, cena: carregarCena });
  iniciarTutorial(raiz, { abrirSozinho: !estado.projeto.comodos.length });
}

const raiz = document.querySelector('.mt');
if (raiz) iniciar(raiz);
