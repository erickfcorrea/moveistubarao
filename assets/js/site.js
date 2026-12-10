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
    const tambem = (a.dataset.tambem || '').split(' ');
    if (a.getAttribute('href') === current || tambem.includes(current)) a.setAttribute('aria-current', 'page');
  });

  // Submenu "Projetos": abre ao passar o mouse ou clicar, fecha ao sair, clicar fora ou com Esc
  document.querySelectorAll('.nav-grupo').forEach((grupo) => {
    const btn = grupo.querySelector('.nav-grupo-btn');
    if (grupo.querySelector('[aria-current="page"]')) btn.classList.add('atual');
    const abrir = (v) => { grupo.classList.toggle('aberto', v); btn.setAttribute('aria-expanded', String(v)); };
    btn.addEventListener('click', () => abrir(!grupo.classList.contains('aberto')));
    const hover = window.matchMedia('(hover: hover) and (min-width: 861px)');
    grupo.addEventListener('mouseenter', () => { if (hover.matches) abrir(true); });
    grupo.addEventListener('mouseleave', () => { if (hover.matches) abrir(false); });
    grupo.addEventListener('focusout', (e) => { if (!grupo.contains(e.relatedTarget)) abrir(false); });
    document.addEventListener('click', (e) => { if (!grupo.contains(e.target)) abrir(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && grupo.classList.contains('aberto')) { abrir(false); btn.focus(); } });
  });

  // Mapa do rodapé: imagem leve primeiro; o Google Maps (satélite, com zoom) só carrega quando o rodapé se aproxima da tela
  document.querySelectorAll('.mapa-quadro[data-mapa]').forEach((quadro) => {
    const carregar = () => {
      if (quadro.querySelector('iframe')) return;
      const f = document.createElement('iframe');
      f.src = quadro.dataset.mapa;
      f.title = 'Mapa em satélite com a localização da marcenaria';
      f.referrerPolicy = 'no-referrer-when-downgrade';
      f.setAttribute('allowfullscreen', '');
      f.addEventListener('load', () => quadro.classList.add('ativo'));
      quadro.appendChild(f);
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); carregar(); } }, { rootMargin: '400px 0px' });
      io.observe(quadro);
    } else carregar();
  });

  // Sombra da barra ao rolar
  const navbar = document.querySelector('.navbar');
  if (navbar) {
    const onScroll = () => navbar.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  // Botão flutuante do WhatsApp some quando uma seção com o próprio botão de contato está na tela
  const flutuante = document.querySelector('.whatsapp-float');
  const comContato = document.querySelectorAll('#simulador, #quiz, #orcamento, .cta');
  if (flutuante && comContato.length && 'IntersectionObserver' in window) {
    const visiveis = new Set();
    const obs = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => (e.isIntersecting ? visiveis.add(e.target) : visiveis.delete(e.target)));
      flutuante.classList.toggle('is-hidden', visiveis.size > 0);
    }, { threshold: 0.15 });
    comContato.forEach((el) => obs.observe(el));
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
})();
