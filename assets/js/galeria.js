/* Galeria: mosaico, filtros com reordenação animada e visualizador
   (lightbox no desktop, "stories" no celular). */
(() => {
  const containers = Array.from(document.querySelectorAll('.gallery-container'));
  if (!containers.length) return;

  const reduz = matchMedia('(prefers-reduced-motion: reduce)');
  const celular = matchMedia('(max-width: 760px)');
  const NOMES = {
    cozinhas: 'Cozinhas', quartos: 'Quartos', salas: 'Salas', banheiros: 'Banheiros',
    escritorios: 'Escritórios', comerciais: 'Comerciais',
  };
  const nomeDe = (amb) => NOMES[amb] || (amb ? amb[0].toUpperCase() + amb.slice(1) : 'Projetos');
  const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const visiveis = (c) => Array.from(c.querySelectorAll('.gallery-item')).filter((el) => !el.hidden);

  // Maior imagem disponível no srcset
  const fonte = (img) => {
    let melhor = img.currentSrc || img.src;
    let maior = 0;
    (img.getAttribute('srcset') || '').split(',').forEach((parte) => {
      const [url, w] = parte.trim().split(/\s+/);
      const n = parseInt(w, 10) || 0;
      if (url && n > maior) { maior = n; melhor = url; }
    });
    return melhor;
  };

  /* ---------- Mosaico ---------- */
  const formatar = (c) => {
    let paisagens = 0;
    visiveis(c).forEach((item) => {
      const img = item.querySelector('img');
      const r = (+img.getAttribute('width') || 4) / (+img.getAttribute('height') || 3);
      item.classList.remove('is-portrait', 'is-landscape', 'is-wide', 'is-feature');
      if (r < .9) item.classList.add('is-portrait');
      else if (r > 1.75) item.classList.add('is-wide');
      else {
        item.classList.add('is-landscape');
        if (paisagens % 3 === 0) item.classList.add('is-feature');
        paisagens += 1;
      }
    });
  };
  const ajustarLinha = (c) => {
    const cols = parseInt(getComputedStyle(c).getPropertyValue('--cols'), 10) || 2;
    const gap = parseFloat(getComputedStyle(c).columnGap) || 0;
    const col = (c.clientWidth - gap * (cols - 1)) / cols;
    c.style.setProperty('--row', `${Math.round(col * .75)}px`);
  };
  const ro = new ResizeObserver((entradas) => entradas.forEach((e) => ajustarLinha(e.target)));
  containers.forEach((c) => { formatar(c); ajustarLinha(c); ro.observe(c); });

  /* ---------- Filtros ---------- */
  const filtravel = document.querySelector('[data-filtravel]');
  const chips = Array.from(document.querySelectorAll('.filter-chip[data-filtro]'));
  if (filtravel && chips.length) {
    const status = document.createElement('p');
    status.className = 'galeria-status';
    status.setAttribute('aria-live', 'polite');
    filtravel.before(status);
    const todos = Array.from(filtravel.querySelectorAll('.gallery-item'));
    // No celular, "Todos" mostra só a 1ª foto de cada ambiente (a home fica curta); "Ver mais" abre o resto.
    const pequeno = window.matchMedia('(max-width: 600px)');
    const ordem = {};
    todos.forEach((el) => { el.dataset.ordem = ordem[el.dataset.ambiente] = (ordem[el.dataset.ambiente] ?? -1) + 1; });
    let expandido = false;
    let atual = 'todos';
    const mais = document.createElement('button');
    mais.type = 'button';
    mais.className = 'btn btn-ghost galeria-mais';
    filtravel.after(mais);
    mais.addEventListener('click', () => { expandido = true; aplicar(atual); });

    const aplicar = (filtro, animar = true) => {
      const antes = new Map(todos.filter((el) => !el.hidden).map((el) => [el, el.getBoundingClientRect()]));
      atual = filtro;
      const limitar = filtro === 'todos' && pequeno.matches && !expandido;
      todos.forEach((el) => {
        el.hidden = (filtro !== 'todos' && el.dataset.ambiente !== filtro) || (limitar && el.dataset.ordem !== '0');
      });
      const ocultas = limitar ? todos.filter((el) => el.hidden).length : 0;
      mais.hidden = !ocultas;
      mais.textContent = `Ver mais ${ocultas} fotos`;
      formatar(filtravel);
      const n = visiveis(filtravel).length;
      status.textContent = `${n} ${n === 1 ? 'foto' : 'fotos'} de ${filtro === 'todos' ? 'todos os ambientes' : nomeDe(filtro)}`;
      if (reduz.matches || !animar) return;
      // FLIP: cada foto sai da posição antiga e desliza até a nova
      visiveis(filtravel).forEach((el, i) => {
        const novo = el.getBoundingClientRect();
        const velho = antes.get(el);
        if (velho) {
          const dx = velho.left - novo.left;
          const dy = velho.top - novo.top;
          const s = velho.width / novo.width;
          if (!dx && !dy && s === 1) return;
          el.animate([
            { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${s}, ${velho.height / novo.height})` },
            { transformOrigin: '0 0', transform: 'none' },
          ], { duration: 550, easing: 'cubic-bezier(.2, .8, .2, 1)' });
        } else {
          el.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }],
            { duration: 450, delay: 60 + i * 35, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' });
        }
      });
    };

    aplicar('todos', false);
    pequeno.addEventListener('change', () => aplicar(atual, false));

    chips.forEach((chip) => chip.addEventListener('click', () => {
      if (chip.getAttribute('aria-pressed') === 'true') return;
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      aplicar(chip.dataset.filtro);
    }));
  }

  /* ---------- Visualizador ---------- */
  let lista = [];
  let index = 0;
  let lastFocus = null;
  let modo = null; // 'lightbox' | 'stories'
  const preload = (i) => { const el = lista[(i + lista.length) % lista.length]; if (el) { const im = new Image(); im.src = fonte(el.querySelector('img')); } };
  const fundoDe = (box) => Array.from(document.body.children).filter((el) => el !== box && el.tagName !== 'SCRIPT');
  const trocar = (imgEl, src, alt) => {
    imgEl.classList.add('is-entering');
    const ok = () => requestAnimationFrame(() => imgEl.classList.remove('is-entering'));
    imgEl.onload = ok; imgEl.onerror = ok;
    imgEl.src = src; imgEl.alt = alt;
    if (imgEl.complete) ok();
  };
  const prender = (box, e) => {
    const alvos = Array.from(box.querySelectorAll('button, a[href]'));
    const at = alvos.indexOf(document.activeElement);
    e.preventDefault();
    alvos[(at + (e.shiftKey ? -1 : 1) + alvos.length) % alvos.length].focus();
  };

  // Lightbox (desktop)
  const lb = document.createElement('div');
  lb.className = 'lightbox';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.setAttribute('aria-label', 'Foto ampliada');
  lb.innerHTML = `
    <button class="lightbox-close" type="button" aria-label="Fechar">${icon('M6 6l12 12M18 6L6 18')}</button>
    <button class="lightbox-prev" type="button" aria-label="Foto anterior">${icon('M15 5l-7 7 7 7')}</button>
    <figure><img alt=""><figcaption></figcaption></figure>
    <button class="lightbox-next" type="button" aria-label="Próxima foto">${icon('M9 5l7 7-7 7')}</button>
    <p class="lightbox-count" aria-live="polite"></p>`;

  // Stories (celular)
  const st = document.createElement('div');
  st.className = 'stories';
  st.setAttribute('role', 'dialog');
  st.setAttribute('aria-modal', 'true');
  st.setAttribute('aria-label', 'Fotos do projeto');
  st.innerHTML = `
    <div class="stories-stage"><img alt="" draggable="false"></div>
    <div class="stories-top">
      <ol class="stories-bars" aria-hidden="true"></ol>
      <div class="stories-head">
        <p class="stories-title"></p>
        <button class="stories-close" type="button" aria-label="Fechar">${icon('M6 6l12 12M18 6L6 18')}</button>
      </div>
    </div>
    <div class="stories-bottom">
      <p class="stories-caption" aria-live="polite"></p>
      <a class="btn btn-primary stories-cta" href="index.html#orcamento">Quero um assim</a>
    </div>`;
  document.body.append(lb, st);

  const lbImg = lb.querySelector('img');
  const stImg = st.querySelector('img');
  const stStage = st.querySelector('.stories-stage');
  const bars = st.querySelector('.stories-bars');
  const DURACAO = 5000;

  const mostrar = (i) => {
    index = (i + lista.length) % lista.length;
    const item = lista[index];
    const src = item.querySelector('img');
    if (modo === 'lightbox') {
      trocar(lbImg, fonte(src), src.alt);
      lb.querySelector('figcaption').textContent = src.alt;
      lb.querySelector('.lightbox-count').innerHTML = `<b>${index + 1}</b> / ${lista.length}`;
    } else {
      trocar(stImg, fonte(src), src.alt);
      zoomReset();
      stStage.style.setProperty('--ph', getComputedStyle(item).getPropertyValue('--ph') || '#10161c');
      stStage.style.setProperty('--bg', `url("${src.currentSrc || src.src}")`);
      st.querySelector('.stories-caption').textContent = `Foto ${index + 1} de ${lista.length}`;
      st.querySelector('.stories-title').innerHTML = `${nomeDe(item.dataset.ambiente)}<small>Feito sob medida em Tubarão</small>`;
      Array.from(bars.children).forEach((li, k) => {
        li.className = k < index ? 'is-done' : '';
        const nova = li.firstElementChild.cloneNode(); // reinicia a animação
        li.replaceChild(nova, li.firstElementChild);
        if (k === index) li.className = 'is-active';
      });
      if (reduz.matches) {
        const ativa = bars.children[index];
        if (ativa) ativa.className = 'is-done';
      }
    }
    preload(index + 1);
    preload(index - 1);
  };

  const proximo = () => {
    if (index >= lista.length - 1 && modo === 'stories') { fechar(); return; }
    mostrar(index + 1);
  };

  const abrir = (item) => {
    const c = item.closest('.gallery-container');
    lista = visiveis(c);
    lastFocus = document.activeElement;
    modo = celular.matches ? 'stories' : 'lightbox';
    const box = modo === 'stories' ? st : lb;
    if (modo === 'stories') {
      bars.innerHTML = lista.map(() => '<li><i></i></li>').join('');
      bars.style.setProperty('--dur', `${DURACAO}ms`);
      st.classList.remove('is-paused');
    }
    mostrar(lista.indexOf(item));
    box.classList.add('is-open');
    fundoDe(box).forEach((el) => { el.inert = true; });
    document.body.style.overflow = 'hidden';
    box.querySelector(modo === 'stories' ? '.stories-close' : '.lightbox-close').focus();
    // botão "voltar" do celular fecha a galeria em vez de sair da página
    if (!(history.state && history.state.galeria)) history.pushState({ galeria: true }, '');
  };
  const fechar = (porVoltar) => {
    const box = modo === 'stories' ? st : lb;
    if (!modo) return;
    if (porVoltar !== true && history.state && history.state.galeria) { history.back(); return; }
    box.classList.remove('is-open');
    fundoDe(box).forEach((el) => { el.inert = false; });
    document.body.style.overflow = '';
    stStage.style.transform = '';
    stStage.style.opacity = '';
    modo = null;
    if (lastFocus) lastFocus.focus();
  };

  window.addEventListener('popstate', () => { if (modo) fechar(true); });

  containers.forEach((c) => c.addEventListener('click', (e) => {
    const item = e.target.closest('.gallery-item');
    if (item) abrir(item);
  }));

  lb.querySelector('.lightbox-close').addEventListener('click', fechar);
  lb.querySelector('.lightbox-prev').addEventListener('click', () => mostrar(index - 1));
  lb.querySelector('.lightbox-next').addEventListener('click', () => mostrar(index + 1));
  lb.addEventListener('click', (e) => { if (e.target === lb || e.target.tagName === 'FIGURE') fechar(); });
  st.querySelector('.stories-close').addEventListener('click', fechar);

  // Fim da barra ativa = próxima foto
  bars.addEventListener('animationend', () => { if (modo === 'stories') proximo(); });

  document.addEventListener('keydown', (e) => {
    if (!modo) return;
    const box = modo === 'stories' ? st : lb;
    if (e.key === 'Escape') fechar();
    else if (e.key === 'ArrowLeft') mostrar(index - 1);
    else if (e.key === 'ArrowRight') proximo();
    else if (e.key === 'Tab') prender(box, e);
  });

  document.addEventListener('visibilitychange', () => {
    if (modo === 'stories') st.classList.toggle('is-paused', document.hidden);
  });

  // Lightbox: deslizar para os lados
  let lx = null;
  lb.addEventListener('touchstart', (e) => { lx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', (e) => {
    if (lx === null) return;
    const dx = e.changedTouches[0].clientX - lx;
    if (Math.abs(dx) > 50) mostrar(index + (dx < 0 ? 1 : -1));
    lx = null;
  }, { passive: true });

  // Stories: toque nas metades navega, segurar pausa, deslizar para os lados troca,
  // deslizar para baixo fecha; pinça ou toque duplo dá zoom e, com zoom, arrastar move a foto.
  const pts = new Map();
  let z = { s: 1, x: 0, y: 0 };
  let gesto = null;      // { tipo: 'nav' | 'pan' | 'pinca', ... }
  let ultimoToque = 0;
  let toqueTimer = 0;
  const aplicarZoom = (anima) => {
    stImg.style.transition = anima ? 'transform .25s var(--ease, ease)' : 'none';
    stImg.style.transform = z.s === 1 ? '' : `translate(${z.x}px, ${z.y}px) scale(${z.s})`;
    st.classList.toggle('is-zoom', z.s > 1);
    st.classList.toggle('is-paused', z.s > 1 || pts.size > 0);
  };
  const limitar = () => {
    const r = stStage.getBoundingClientRect();
    const mx = (r.width * (z.s - 1)) / 2, my = (r.height * (z.s - 1)) / 2;
    z.x = Math.max(-mx, Math.min(mx, z.x));
    z.y = Math.max(-my, Math.min(my, z.y));
  };
  function zoomReset() { z = { s: 1, x: 0, y: 0 }; aplicarZoom(false); }
  const zoomEm = (cx, cy, s) => {
    const r = stStage.getBoundingClientRect();
    const ox = cx - (r.left + r.width / 2), oy = cy - (r.top + r.height / 2);
    // mantém o ponto tocado sob o dedo
    z.x = (z.x - ox) * (s / z.s) + ox;
    z.y = (z.y - oy) * (s / z.s) + oy;
    z.s = s;
    if (z.s <= 1.02) z = { s: 1, x: 0, y: 0 };
    limitar();
  };
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const meio = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };

  stStage.addEventListener('pointerdown', (e) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stStage.setPointerCapture(e.pointerId);
    clearTimeout(toqueTimer);
    if (pts.size === 2) {
      gesto = { tipo: 'pinca', d0: dist(), s0: z.s };
    } else if (z.s > 1) {
      gesto = { tipo: 'pan', x0: e.clientX - z.x, y0: e.clientY - z.y, px: e.clientX, py: e.clientY, t: performance.now() };
    } else {
      gesto = { tipo: 'nav', x: e.clientX, y: e.clientY, t: performance.now() };
    }
    aplicarZoom(false);
  });
  stStage.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !gesto) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesto.tipo === 'pinca' && pts.size === 2) {
      const m = meio();
      zoomEm(m.x, m.y, Math.max(1, Math.min(4, gesto.s0 * dist() / gesto.d0)));
      aplicarZoom(false);
    } else if (gesto.tipo === 'pan') {
      z.x = e.clientX - gesto.x0; z.y = e.clientY - gesto.y0; limitar(); aplicarZoom(false);
    } else if (gesto.tipo === 'nav') {
      const dy = Math.max(0, e.clientY - gesto.y);
      stStage.style.transition = 'none';
      stStage.style.transform = `translateY(${dy}px) scale(${1 - Math.min(dy / 2000, .1)})`;
      stStage.style.opacity = String(1 - Math.min(dy / 600, .5));
    }
  }, { passive: true });
  const soltar = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    const g = gesto;
    if (pts.size === 1 && g && g.tipo === 'pinca') {
      // sobrou um dedo depois da pinça: continua movendo a foto
      const [p] = [...pts.values()];
      gesto = z.s > 1 ? { tipo: 'pan', x0: p.x - z.x, y0: p.y - z.y, px: p.x, py: p.y, t: performance.now() } : null;
      return;
    }
    if (pts.size) return;
    gesto = null;
    stStage.style.transition = '';
    stStage.style.transform = '';
    stStage.style.opacity = '';
    if (!g || e.type === 'pointercancel') { aplicarZoom(false); return; }
    const agora = performance.now();
    const toque = (x, y, t) => agora - t < 300 && Math.hypot(e.clientX - x, e.clientY - y) < 12;
    const ehToque = g.tipo === 'nav' ? toque(g.x, g.y, g.t) : g.tipo === 'pan' ? toque(g.px, g.py, g.t) : false;
    if (ehToque && agora - ultimoToque < 300) {
      // toque duplo: aproxima no ponto tocado ou volta ao normal
      ultimoToque = 0;
      if (z.s > 1) z = { s: 1, x: 0, y: 0 }; else zoomEm(e.clientX, e.clientY, 2.5);
      aplicarZoom(true);
      return;
    }
    if (g.tipo !== 'nav') { aplicarZoom(false); ultimoToque = ehToque ? agora : 0; return; }
    aplicarZoom(false);
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (dy > 90 && dy > Math.abs(dx)) { fechar(); return; }
    if (Math.abs(dx) > 50 && Math.abs(dx) > dy) { if (dx < 0) proximo(); else mostrar(index - 1); return; }
    if (ehToque) {
      // espera um instante para ver se é toque duplo antes de trocar de foto
      ultimoToque = agora;
      const r = stStage.getBoundingClientRect();
      const frente = e.clientX - r.left > r.width / 2;
      toqueTimer = setTimeout(() => { ultimoToque = 0; if (frente) proximo(); else mostrar(index - 1); }, 280);
    }
  };
  stStage.addEventListener('pointerup', soltar);
  stStage.addEventListener('pointercancel', soltar);
  stStage.addEventListener('contextmenu', (e) => e.preventDefault());
})();
