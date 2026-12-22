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
    // link para uma parte da própria página: sem isto o menu ficaria aberto por cima dela
    links.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && links.classList.contains('active')) { setOpen(false); toggle.focus(); }
    });
    document.addEventListener('click', (e) => {
      if (links.classList.contains('active') && !links.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
  }

  // Em páginas com <base href="/"> (projeto e 404) o link "#conteudo" sairia da página: leva o foco por aqui
  document.querySelectorAll('.skip-link').forEach((a) => a.addEventListener('click', (e) => {
    const alvo = document.getElementById('conteudo');
    if (!alvo) return;
    e.preventDefault();
    alvo.tabIndex = -1;
    alvo.focus();
  }));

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
  const comContato = document.querySelectorAll('#simulador, #quiz, #orcamento, #explorar');
  if (flutuante && comContato.length && 'IntersectionObserver' in window) {
    const visiveis = new Set();
    const obs = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => (e.isIntersecting ? visiveis.add(e.target) : visiveis.delete(e.target)));
      flutuante.classList.toggle('is-hidden', visiveis.size > 0);
    }, { rootMargin: '-15% 0px' });
    comContato.forEach((el) => obs.observe(el));
  }

  // Ano no rodapé
  document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  // Formulário de orçamento: envia por e-mail (servidor); WhatsApp como alternativa
  const form = document.querySelector('.quote-form');
  if (form) {
    const f = form.elements;
    const status = form.querySelector('.quote-status');
    const enviar = form.querySelector('[type="submit"]');
    const regras = {
      nome: (v) => v.length >= 2,
      telefone: (v) => { const d = v.replace(/\D/g, ''); return d.length >= 10 && d.length <= 13; },
      ambiente: (v) => !!v,
      email: (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    };
    const marcar = (campo, ok) => {
      const el = f[campo];
      const msg = document.getElementById(`f-${campo}-erro`);
      if (ok) el.removeAttribute('aria-invalid'); else el.setAttribute('aria-invalid', 'true');
      if (msg) msg.hidden = ok;
      return ok;
    };
    const validar = (campos) => {
      let primeiro = null;
      campos.forEach((c) => { if (!marcar(c, regras[c](f[c].value.trim())) && !primeiro) primeiro = f[c]; });
      if (primeiro) {
        const grupo = primeiro.closest('details');
        if (grupo) grupo.open = true;
        primeiro.focus();
      }
      return !primeiro;
    };
    const dados = () => ({
      nome: f.nome.value.trim(), telefone: f.telefone.value.trim(), email: f.email.value.trim(),
      ambiente: f.ambiente.value, cidade: f.cidade.value.trim(), mensagem: f.mensagem.value.trim(), site: f.site.value,
    });
    const mostrar = (texto, tipo) => { status.textContent = texto; status.dataset.tipo = tipo; status.hidden = false; };
    const abrirWhats = () => {
      const d = dados();
      const linhas = [
        `Olá! Meu nome é ${d.nome} e gostaria de um orçamento.`,
        d.telefone && `Telefone: ${d.telefone}`,
        d.email && `E-mail: ${d.email}`,
        d.ambiente && `Ambiente: ${d.ambiente}`,
        d.cidade && `Local: ${d.cidade}`,
        d.mensagem && `Detalhes: ${d.mensagem}`,
      ].filter(Boolean);
      if (window.va) window.va('event', { name: 'orcamento_whatsapp' });
      const url = `https://wa.me/${form.dataset.whatsapp}?text=${encodeURIComponent(linhas.join('\n'))}`;
      window.open(url, '_blank', 'noopener');
      mostrar('Sua mensagem está pronta no WhatsApp, falta só tocar em enviar. Não abriu? ', 'ok');
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'Abrir o WhatsApp';
      status.append(link);
    };

    // sem action: o envio por e-mail ainda não está ligado no servidor, então o botão abre o WhatsApp
    const porEmail = form.hasAttribute('action');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!porEmail) { if (validar(['nome'])) abrirWhats(); return; }
      if (!validar(['nome', 'ambiente', 'telefone', 'email'])) return;
      enviar.disabled = true;
      mostrar('Enviando…', 'info');
      try {
        const r = await fetch(form.action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados()), signal: AbortSignal.timeout(15000) });
        const corpo = await r.json().catch(() => ({}));
        if (r.ok) {
          if (window.va) window.va('event', { name: 'orcamento_email' });
          form.reset();
          mostrar(`Pedido enviado! Obrigado, logo entramos em contato.`, 'ok');
        } else {
          if (corpo.campos) Object.keys(corpo.campos).forEach((c) => f[c] && marcar(c, false));
          mostrar(`${corpo.erro || 'Não conseguimos enviar agora.'} Se preferir, use o botão do WhatsApp.`, 'erro');
        }
      } catch (erro) {
        if (erro.name === 'TimeoutError') { mostrar('O envio está demorando mais que o normal. Tente de novo ou use o botão do WhatsApp.', 'erro'); return; }
        mostrar('Sem conexão agora. Tente de novo ou use o botão do WhatsApp.', 'erro');
      } finally {
        enviar.disabled = false;
      }
    });
    form.querySelector('.quote-whats')?.addEventListener('click', () => { if (validar(['nome'])) abrirWhats(); });
    ['nome', 'ambiente', 'telefone', 'email'].forEach((c) => f[c].addEventListener('input', () => {
      if (f[c].getAttribute('aria-invalid') && regras[c](f[c].value.trim())) marcar(c, true);
    }));
  }
})();
