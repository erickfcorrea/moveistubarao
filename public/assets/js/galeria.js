/* Galeria: mosaico, filtros com reordenação animada e visualizador de fotos. */
(() => {
  const containers = Array.from(document.querySelectorAll('.gallery-container'));
  if (!containers.length) return;

  const reduz = matchMedia('(prefers-reduced-motion: reduce)');
  const NOMES = {
    cozinhas: 'Cozinhas', quartos: 'Quartos', salas: 'Salas', banheiros: 'Banheiros',
    escritorios: 'Escritórios', comerciais: 'Comerciais',
  };
  const nomeDe = (amb) => NOMES[amb] || (amb ? amb[0].toUpperCase() + amb.slice(1) : 'Projetos');
  const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const visiveis = (c) => Array.from(c.querySelectorAll('.gallery-item')).filter((el) => !el.hidden);

  // Menor versão do srcset que cobre a largura pedida (ou a maior que existir)
  const fonte = (img, largura) => {
    const versoes = (img.getAttribute('srcset') || '').split(',').map((v) => v.trim().split(/\s+/)).map(([url, w]) => ({ url, w: parseInt(w, 10) || 0 }))
      .filter((v) => v.url).sort((x, y) => x.w - y.w);
    return (versoes.find((v) => v.w >= largura) || versoes.at(-1) || { url: img.src }).url;
  };

  /* ---------- Mosaico ---------- */
  // Cada foto ocupa [colunas, linhas] conforme a proporção dela; as últimas se ajustam para o mosaico fechar reto, sem buracos.
  const TROCAS = { // alternativas para fechar o fim: [colunas, linhas, quanto a troca custa]
    retrato: [[1, 2, 0], [1, 1, 2]],
    paisagem: [[1, 1, 0], [2, 2, 1], [2, 1, 3]],
    larga: [[2, 1, 0], [1, 1, 2], [2, 2, 2]],
  };
  const encaixar = (ocupado, cols, [w, h]) => {
    for (let n = 0; ; n++) {
      const x = n % cols, y = Math.floor(n / cols);
      if (x + w > cols) continue;
      const casas = [];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) casas.push((y + j) * cols + x + i);
      if (casas.some((k) => ocupado.has(k))) continue;
      casas.forEach((k) => ocupado.add(k));
      return;
    }
  };
  const buracos = (ocupado, cols) => Math.ceil((Math.max(...ocupado) + 1) / cols) * cols - ocupado.size;
  const colunas = (c) => parseInt(getComputedStyle(c).getPropertyValue('--cols'), 10) || 2;
  const formatar = (c) => {
    const cols = colunas(c);
    c.dataset.cols = cols;
    const itens = visiveis(c);
    if (!itens.length) return;
    let paisagens = 0;
    const fotos = itens.map((item, i) => {
      const img = item.querySelector('img');
      const r = (+img.getAttribute('width') || 4) / (+img.getAttribute('height') || 3);
      if (r < .9) return { tipo: 'retrato', vao: [1, 2] };
      if (r > 1.75) return { tipo: 'larga', vao: [2, 1] };
      // uma foto grande de vez em quando dá ritmo
      const grande = cols === 2 ? i % 5 === 0 : paisagens % 3 === 0;
      paisagens += 1;
      return { tipo: 'paisagem', vao: grande ? [2, 2] : [1, 1] };
    });
    const fim = Math.max(0, fotos.length - 6);
    const base = new Set();
    fotos.slice(0, fim).forEach((f) => encaixar(base, cols, f.vao));
    let melhor = null;
    const tentar = (i, ocupado, custo, vaos) => {
      if (melhor && melhor.falta === 0 && custo >= melhor.custo) return;
      if (i === fotos.length) {
        const falta = buracos(ocupado, cols);
        if (!melhor || falta < melhor.falta || (falta === melhor.falta && custo < melhor.custo)) melhor = { falta, custo, vaos };
        return;
      }
      const { tipo, vao } = fotos[i];
      TROCAS[tipo].forEach(([w, h, preco]) => {
        const novo = new Set(ocupado);
        encaixar(novo, cols, [w, h]);
        tentar(i + 1, novo, custo + (w === vao[0] && h === vao[1] ? 0 : preco || 1), [...vaos, [w, h]]);
      });
    };
    tentar(fim, base, 0, []);
    itens.forEach((item, i) => {
      const [w, h] = i < fim ? fotos[i].vao : melhor.vaos[i - fim];
      item.style.gridArea = `span ${h} / span ${w}`;
      if (cols === 2 && w === 2) item.querySelector('img').sizes = '100vw';
    });
  };
  const ajustarLinha = (c) => {
    const cols = colunas(c);
    if (+c.dataset.cols !== cols) formatar(c);
    const gap = parseFloat(getComputedStyle(c).columnGap) || 0;
    const col = (c.clientWidth - gap * (cols - 1)) / cols;
    c.style.setProperty('--row', `${Math.round(col * .75)}px`);
  };
  const ro = new ResizeObserver((entradas) => entradas.forEach((e) => ajustarLinha(e.target)));
  containers.forEach((c) => { ajustarLinha(c); ro.observe(c); });

  // Celular: a aba do ambiente atual já aparece na tela, sem precisar arrastar
  const aba = document.querySelector('.amb-abas [aria-current]');
  if (aba) { const barra = aba.parentElement; barra.scrollLeft = aba.offsetLeft - (barra.clientWidth - aba.offsetWidth) / 2; }

  /* ---------- Filtros ---------- */
  const filtravel = document.querySelector('[data-filtravel]');
  const chips = Array.from(document.querySelectorAll('.filter-chip[data-filtro]'));
  if (filtravel && chips.length) {
    const status = document.createElement('p');
    status.className = 'galeria-status';
    status.setAttribute('aria-live', 'polite');
    filtravel.before(status);
    const todos = Array.from(filtravel.querySelectorAll('.gallery-item'));
    // "Todos" começa com 1 foto de cada ambiente no celular e 2 no computador (a home fica curta); "Ver mais" abre o resto.
    const pequeno = window.matchMedia('(max-width: 600px)');
    const ordem = {};
    todos.forEach((el) => { el.dataset.ordem = ordem[el.dataset.ambiente] = (ordem[el.dataset.ambiente] ?? -1) + 1; });
    let expandido = false;
    let atual = 'todos';
    const mais = document.createElement('button');
    mais.type = 'button';
    mais.className = 'btn btn-ghost galeria-mais';
    const pagina = document.createElement('a');
    pagina.className = 'btn btn-ghost galeria-mais';
    pagina.href = '#ambientes'; // nasce com endereço (SEO); o filtro troca pela página do ambiente
    filtravel.after(mais, pagina);
    mais.addEventListener('click', () => { expandido = true; aplicar(atual); });

    const aplicar = (filtro, animar = true) => {
      const antes = new Map(todos.filter((el) => !el.hidden).map((el) => [el, el.getBoundingClientRect()]));
      atual = filtro;
      const limite = filtro === 'todos' && !expandido ? (pequeno.matches ? 1 : 2) : Infinity;
      todos.forEach((el) => {
        el.hidden = (filtro !== 'todos' && el.dataset.ambiente !== filtro) || el.dataset.ordem >= limite;
      });
      const ocultas = filtro === 'todos' ? todos.filter((el) => el.hidden).length : 0;
      mais.hidden = !ocultas;
      mais.textContent = `Ver mais ${ocultas} fotos`;
      const chip = chips.find((c) => c.dataset.filtro === filtro);
      pagina.hidden = !chip.dataset.pagina;
      if (chip.dataset.pagina) {
        pagina.href = chip.dataset.pagina;
        pagina.textContent = `Ver as ${chip.dataset.total} fotos de ${nomeDe(filtro).toLowerCase()}`;
      }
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

  /* ---------- Visualizador (celular e computador) ---------- */
  // A pessoa passa as fotos no ritmo dela: setas, teclado ou arrastar. Pinça ou toque duplo dá zoom; arrastar para baixo fecha.
  const numero = document.querySelector('[data-whatsapp]')?.dataset.whatsapp;
  const visor = document.createElement('div');
  visor.className = 'visor';
  visor.setAttribute('role', 'dialog');
  visor.setAttribute('aria-modal', 'true');
  visor.setAttribute('aria-label', 'Fotos dos projetos');
  visor.innerHTML = `
    <div class="visor-palco"><img alt="" draggable="false"></div>
    <div class="visor-topo">
      <p class="visor-titulo"><strong></strong> <span aria-live="polite"></span></p>
      <button class="visor-bt visor-fechar" type="button" aria-label="Fechar">${icon('M6 6l12 12M18 6L6 18')}</button>
    </div>
    <div class="visor-base">
      <p class="visor-legenda"></p>
      <div class="visor-acoes">
        <button class="visor-bt visor-ant" type="button" aria-label="Foto anterior">${icon('M15 5l-7 7 7 7')}</button>
        <a class="btn btn-primary visor-cta" href="https://wa.me/${numero}" target="_blank" rel="noopener">Quero um assim</a>
        <button class="visor-bt visor-prox" type="button" aria-label="Próxima foto">${icon('M9 5l7 7-7 7')}</button>
      </div>
    </div>`;
  document.body.append(visor);
  const palco = visor.querySelector('.visor-palco');
  const foto = palco.querySelector('img');

  let lista = [];
  let index = 0;
  let aberto = false;
  let zoom = { s: 1, x: 0, y: 0 };

  const nomeFoto = (item) => item.dataset.foto.split('/').pop();
  // só as páginas de ambiente têm endereço por foto; na home a mesma foto aparece no endereço da página do ambiente
  const naPagina = (item) => location.pathname.split('/').pop() === item.dataset.pagina;
  const enderecoFoto = (item) => `${naPagina(item) ? location.pathname : ''}#foto-${nomeFoto(item)}`;
  const fundo = () => Array.from(document.body.children).filter((el) => el !== visor && el.tagName !== 'SCRIPT');

  const carregarGrande = (item, largura) => {
    const url = fonte(item.querySelector('img'), largura);
    const im = new Image();
    im.src = url;
    return im.decode().then(() => { if (aberto && lista[index] === item) foto.src = url; }).catch(() => {});
  };
  const larguraTela = () => innerWidth * Math.min(devicePixelRatio || 1, 2);

  const aplicarZoom = (anima) => {
    foto.style.transition = anima ? '' : 'none';
    foto.style.transform = zoom.s === 1 ? '' : `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.s})`;
    visor.classList.toggle('is-zoom', zoom.s > 1);
  };

  const mostrar = (i, sentido = 0) => {
    index = (i + lista.length) % lista.length;
    const item = lista[index];
    const mini = item.querySelector('img');
    zoom = { s: 1, x: 0, y: 0 };
    aplicarZoom(false);
    foto.src = mini.currentSrc || mini.src; // já está na tela: aparece na hora, e a versão grande entra por cima
    foto.alt = mini.alt;
    foto.width = mini.width; foto.height = mini.height;
    palco.style.setProperty('--ph', getComputedStyle(item).getPropertyValue('--ph') || '#10161c');
    if (sentido && !reduz.matches) {
      foto.animate([{ opacity: .2, transform: `translateX(${sentido * 48}px)` }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2, .7, .2, 1)' });
    }
    carregarGrande(item, larguraTela());
    visor.querySelector('.visor-titulo strong').textContent = nomeDe(item.dataset.ambiente);
    visor.querySelector('.visor-titulo span').textContent = `${index + 1} de ${lista.length}`;
    visor.querySelector('.visor-legenda').textContent = mini.alt;
    const link = new URL(`${item.dataset.pagina}#foto-${nomeFoto(item)}`, document.baseURI).href;
    visor.querySelector('.visor-cta').href = `https://wa.me/${numero}?text=${encodeURIComponent(`Olá! Quero um orçamento para algo parecido com esta foto do site:\n${mini.alt}\n${link}`)}`;
    if (naPagina(item)) history.replaceState({ galeria: true }, '', enderecoFoto(item));
    // deixa as vizinhas prontas
    [1, -1].forEach((d) => { const v = lista[(index + d + lista.length) % lista.length]; new Image().src = fonte(v.querySelector('img'), larguraTela()); });
  };

  const abrir = (item) => {
    lista = visiveis(item.closest('.gallery-container'));
    aberto = true;
    // o "voltar" do celular fecha a foto em vez de sair da página
    history.pushState({ galeria: true }, '');
    mostrar(lista.indexOf(item));
    visor.classList.add('is-open');
    fundo().forEach((el) => { el.inert = true; });
    document.documentElement.style.overflow = 'hidden';
    visor.querySelector('.visor-fechar').focus();
  };
  const fechar = () => { if (aberto) history.back(); };
  window.addEventListener('popstate', () => {
    if (!aberto) return;
    aberto = false;
    visor.classList.remove('is-open', 'is-zoom');
    fundo().forEach((el) => { el.inert = false; });
    document.documentElement.style.overflow = '';
    // volta para a última foto vista, não para a primeira que foi aberta
    const item = lista[index];
    requestAnimationFrame(() => { item.focus({ preventScroll: true }); item.scrollIntoView({ block: 'nearest', behavior: 'instant' }); });
  });

  containers.forEach((c) => c.addEventListener('click', (e) => {
    const item = e.target.closest('.gallery-item');
    if (item) abrir(item);
  }));
  visor.querySelector('.visor-fechar').addEventListener('click', fechar);
  visor.querySelector('.visor-ant').addEventListener('click', () => mostrar(index - 1, -1));
  visor.querySelector('.visor-prox').addEventListener('click', () => mostrar(index + 1, 1));
  document.addEventListener('keydown', (e) => {
    if (!aberto) return;
    if (e.key === 'Escape') fechar();
    else if (e.key === 'ArrowLeft') mostrar(index - 1, -1);
    else if (e.key === 'ArrowRight') mostrar(index + 1, 1);
    else if (e.key === 'Tab') {
      const alvos = Array.from(visor.querySelectorAll('button, a[href]'));
      const at = alvos.indexOf(document.activeElement);
      e.preventDefault();
      alvos[(at + (e.shiftKey ? -1 : 1) + alvos.length) % alvos.length].focus();
    }
  });

  // Gestos
  const dedos = new Map();
  let gesto = null; // { tipo: 'arrastar' | 'mover' | 'pinca', ... }
  let ultimoToque = 0;
  const limitar = () => {
    const mx = (palco.clientWidth * (zoom.s - 1)) / 2, my = (palco.clientHeight * (zoom.s - 1)) / 2;
    zoom.x = Math.max(-mx, Math.min(mx, zoom.x));
    zoom.y = Math.max(-my, Math.min(my, zoom.y));
  };
  const zoomEm = (cx, cy, s) => {
    const r = foto.parentElement.getBoundingClientRect();
    const ox = cx - (r.left + r.width / 2), oy = cy - (r.top + r.height / 2);
    // mantém o ponto tocado sob o dedo
    zoom = { s, x: (zoom.x - ox) * (s / zoom.s) + ox, y: (zoom.y - oy) * (s / zoom.s) + oy };
    if (s <= 1.02) zoom = { s: 1, x: 0, y: 0 };
    else carregarGrande(lista[index], Infinity);
    limitar();
  };
  const par = () => {
    const [a, b] = [...dedos.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const moverFoto = (p) => ({ tipo: 'mover', x0: p.x - zoom.x, y0: p.y - zoom.y, x: p.x, y: p.y, t: performance.now() });

  palco.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const p = { x: e.clientX, y: e.clientY };
    dedos.set(e.pointerId, p);
    palco.setPointerCapture(e.pointerId);
    if (dedos.size === 2) { gesto = { tipo: 'pinca', d0: par().d, s0: zoom.s }; aplicarZoom(false); }
    else if (zoom.s > 1) gesto = moverFoto(p);
    else gesto = { tipo: 'arrastar', ...p, t: performance.now() };
  });
  palco.addEventListener('pointermove', (e) => {
    if (!dedos.has(e.pointerId) || !gesto) return;
    const p = { x: e.clientX, y: e.clientY };
    dedos.set(e.pointerId, p);
    if (gesto.tipo === 'pinca' && dedos.size === 2) {
      const m = par();
      zoomEm(m.x, m.y, Math.max(1, Math.min(4, gesto.s0 * m.d / gesto.d0)));
      aplicarZoom(false);
    } else if (gesto.tipo === 'mover') {
      zoom.x = p.x - gesto.x0; zoom.y = p.y - gesto.y0;
      limitar(); aplicarZoom(false);
    } else if (gesto.tipo === 'arrastar') {
      const dx = p.x - gesto.x, dy = p.y - gesto.y;
      if (!gesto.eixo && Math.hypot(dx, dy) > 8) gesto.eixo = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      foto.style.transition = 'none';
      if (gesto.eixo === 'x') foto.style.transform = `translateX(${dx}px)`;
      if (gesto.eixo === 'y' && dy > 0) { foto.style.transform = `translateY(${dy}px)`; visor.style.opacity = String(1 - Math.min(dy / 700, .5)); }
    }
  }, { passive: true });
  const soltar = (e) => {
    if (!dedos.delete(e.pointerId)) return;
    const g = gesto;
    if (dedos.size) { // sobrou um dedo depois da pinça: continua movendo a foto
      gesto = zoom.s > 1 ? moverFoto([...dedos.values()][0]) : null;
      return;
    }
    gesto = null;
    visor.style.opacity = '';
    aplicarZoom(true);
    if (!g || e.type === 'pointercancel' || g.tipo === 'pinca') return;
    const agora = performance.now();
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (agora - g.t < 300 && Math.hypot(dx, dy) < 12) {
      if (agora - ultimoToque > 300) { ultimoToque = agora; return; }
      ultimoToque = 0;
      // toque duplo: aproxima no ponto tocado ou volta ao normal
      if (zoom.s > 1) zoom = { s: 1, x: 0, y: 0 }; else zoomEm(e.clientX, e.clientY, 2.5);
      aplicarZoom(true);
    } else if (g.eixo === 'y' && dy > 90) fechar();
    else if (g.eixo === 'x' && Math.abs(dx) > 45) { const s = dx < 0 ? 1 : -1; mostrar(index + s, s); }
  };
  palco.addEventListener('pointerup', soltar);
  palco.addEventListener('pointercancel', soltar);

  // Endereço com #foto-21 (o que vai na mensagem do WhatsApp) abre direto naquela foto
  const pedida = /^#foto-(\w+)$/.exec(location.hash);
  if (pedida) {
    const item = Array.from(document.querySelectorAll('.gallery-item')).find((el) => naPagina(el) && nomeFoto(el) === pedida[1]);
    history.replaceState(null, '', location.pathname + location.search);
    if (item) abrir(item);
  }
})();
