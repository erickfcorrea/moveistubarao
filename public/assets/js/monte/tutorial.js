// Tutorial do "Monte seu projeto": janela com um vídeo curto do próprio editor e os passos escritos.
// Abre sozinho só na primeira visita, antes de a pessoa começar; depois fica no botão "Ver como funciona".
// O vídeo e os tempos vêm de scripts/gravar-tutorial.mjs: grave de novo quando as telas mudarem.
import { PASSOS } from './tutorial-passos.js';

const CHAVE_VISTO = 'monte-tutorial-v1';

export function iniciarTutorial(raiz, { abrirSozinho = false } = {}) {
  const janela = raiz.querySelector('[data-tutorial]');
  if (!janela?.showModal) return;
  const video = janela.querySelector('[data-video]');
  const lista = janela.querySelector('[data-passos]');
  const tocar = janela.querySelector('[data-tocar]');
  const parado = matchMedia('(prefers-reduced-motion: reduce)');
  lista.innerHTML = PASSOS.map((p, i) => `<li><button type="button" data-ir="${i}"><strong>${p.titulo}</strong><span>${p.texto}</span></button></li>`).join('');
  const botoes = [...lista.querySelectorAll('button')];

  let atual = -1;
  function marcar() {
    const n = Math.max(0, PASSOS.findLastIndex((p) => video.currentTime >= p.em - 0.05));
    if (n === atual) return;
    atual = n;
    botoes.forEach((b, i) => { if (i === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    // no celular os passos ficam numa linha que desliza de lado
    lista.scrollTo({ left: botoes[n].parentElement.offsetLeft - lista.offsetLeft, top: botoes[n].parentElement.offsetTop - lista.offsetTop - 40, behavior: parado.matches ? 'auto' : 'smooth' });
  }
  function rotular() {
    tocar.setAttribute('aria-label', video.paused ? 'Tocar vídeo' : 'Pausar vídeo');
    tocar.classList.toggle('mt-pausado', video.paused);
  }
  const reproduzir = () => video.play().catch(rotular);
  video.addEventListener('timeupdate', marcar);
  for (const ev of ['play', 'pause', 'ended']) video.addEventListener(ev, rotular);
  tocar.addEventListener('click', () => { if (video.paused) reproduzir(); else video.pause(); });
  lista.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ir]');
    if (!b) return;
    video.currentTime = PASSOS[b.dataset.ir].em;
    marcar();
    if (!parado.matches) reproduzir();
  });

  function abrir() {
    if (!video.src) video.src = video.dataset.video; // endereço com hash: vídeo regravado nunca sai da cópia guardada no celular
    janela.showModal();
    video.currentTime = 0;
    atual = -1;
    marcar();
    rotular();
    if (!parado.matches) reproduzir();
  }
  janela.addEventListener('close', () => {
    video.pause();
    try { localStorage.setItem(CHAVE_VISTO, '1'); } catch { /* sem armazenamento */ }
  });
  janela.addEventListener('click', (e) => { if (e.target === janela || e.target.closest('[data-fechar-tutorial]')) janela.close(); });
  raiz.querySelector('[data-ver-tutorial]').addEventListener('click', abrir);

  let visto = true;
  try { visto = Boolean(localStorage.getItem(CHAVE_VISTO)); } catch { /* sem armazenamento: não insiste */ }
  if (abrirSozinho && !visto) abrir();
}
