// Móveis Planejados Tubarão — comportamento compartilhado
// Fila do Vercel Analytics (o script /_vercel/insights carrega logo depois, também com defer)
window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };

(function () {
  'use strict';

  // Menu mobile
  const toggle = document.querySelector('.mobile-menu-toggle');
  const links = document.querySelector('.nav-links');
  if (toggle && links) {
    const setOpen = (open) => {
      links.classList.toggle('active', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    };
    toggle.addEventListener('click', () => setOpen(!links.classList.contains('active')));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && links.classList.contains('active')) { setOpen(false); toggle.focus(); }
    });
    document.addEventListener('click', (e) => {
      if (links.classList.contains('active') && !links.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
  }

  // Link da página atual
  const current = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach((a) => {
    if (a.getAttribute('href') === current) a.setAttribute('aria-current', 'page');
  });

  // Sombra da barra ao rolar
  const navbar = document.querySelector('.navbar');
  if (navbar) {
    const onScroll = () => navbar.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  // Ano no rodapé
  document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  // Formulário de orçamento -> WhatsApp
  const form = document.querySelector('.quote-form');
  if (form) {
    const nome = form.elements.nome;
    const erro = document.getElementById('f-nome-erro');
    nome.setAttribute('aria-describedby', 'f-nome-erro');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const valor = nome.value.trim();
      nome.setAttribute('aria-invalid', String(!valor));
      erro.hidden = Boolean(valor);
      if (!valor) { nome.focus(); return; }
      const f = form.elements;
      const linhas = [
        `Olá! Meu nome é ${valor} e gostaria de um orçamento.`,
        `Ambiente: ${f.ambiente.value}`,
        f.cidade.value.trim() && `Local: ${f.cidade.value.trim()}`,
        f.mensagem.value.trim() && `Detalhes: ${f.mensagem.value.trim()}`,
      ].filter(Boolean);
      if (window.va) window.va('event', { name: 'orcamento_whatsapp' });
      window.open(`https://wa.me/${form.dataset.whatsapp}?text=${encodeURIComponent(linhas.join('\n'))}`, '_blank', 'noopener');
    });
    nome.addEventListener('input', () => {
      if (nome.value.trim()) { nome.removeAttribute('aria-invalid'); erro.hidden = true; }
    });
  }

  // Visualizador de fotos
  const items = Array.from(document.querySelectorAll('.gallery-item'));
  if (!items.length) return;

  const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const box = document.createElement('div');
  box.className = 'lightbox';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Foto ampliada');
  box.innerHTML = `
    <button class="lightbox-close" type="button" aria-label="Fechar">${icon('M6 6l12 12M18 6L6 18')}</button>
    <button class="lightbox-prev" type="button" aria-label="Foto anterior">${icon('M15 5l-7 7 7 7')}</button>
    <figure><img alt=""><figcaption></figcaption></figure>
    <button class="lightbox-next" type="button" aria-label="Próxima foto">${icon('M9 5l7 7-7 7')}</button>
    <p class="lightbox-count" aria-live="polite"></p>`;
  document.body.appendChild(box);

  const img = box.querySelector('img');
  const count = box.querySelector('.lightbox-count');
  const caption = box.querySelector('figcaption');
  // Conteúdo atrás do visualizador fica inacessível ao teclado/leitor de tela enquanto ele está aberto
  const fundo = Array.from(document.body.children).filter((el) => el !== box && el.tagName !== 'SCRIPT');
  const preload = (i) => { const el = items[(i + items.length) % items.length].querySelector('img'); const im = new Image(); im.src = el.currentSrc || el.src; };
  let index = 0;
  let lastFocus = null;

  const show = (i) => {
    index = (i + items.length) % items.length;
    const src = items[index].querySelector('img');
    img.src = src.currentSrc || src.src;
    img.alt = src.alt;
    caption.textContent = src.alt;
    preload(index + 1);
    preload(index - 1);
    count.textContent = `${index + 1} de ${items.length}`;
  };
  const open = (i) => {
    lastFocus = document.activeElement;
    show(i);
    box.classList.add('is-open');
    fundo.forEach((el) => { el.inert = true; });
    document.body.style.overflow = 'hidden';
    box.querySelector('.lightbox-close').focus();
  };
  const close = () => {
    box.classList.remove('is-open');
    fundo.forEach((el) => { el.inert = false; });
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
  };

  items.forEach((item, i) => item.addEventListener('click', () => open(i)));
  box.querySelector('.lightbox-close').addEventListener('click', close);
  box.querySelector('.lightbox-prev').addEventListener('click', () => show(index - 1));
  box.querySelector('.lightbox-next').addEventListener('click', () => show(index + 1));
  box.addEventListener('click', (e) => { if (e.target === box || e.target.tagName === 'FIGURE') close(); });

  document.addEventListener('keydown', (e) => {
    if (!box.classList.contains('is-open')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(index - 1);
    else if (e.key === 'ArrowRight') show(index + 1);
    else if (e.key === 'Tab') {
      const btns = Array.from(box.querySelectorAll('button'));
      const at = btns.indexOf(document.activeElement);
      e.preventDefault();
      btns[(at + (e.shiftKey ? -1 : 1) + btns.length) % btns.length].focus();
    }
  });

  // Deslizar no celular
  let startX = null;
  box.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', (e) => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) show(index + (dx < 0 ? 1 : -1));
    startX = null;
  });
})();
