/* Fotos favoritas: o cliente marca as que gostou e manda todas juntas pelo WhatsApp. Ficam guardadas só no aparelho dele. */
(() => {
  const numero = document.querySelector('[data-whatsapp]')?.dataset.whatsapp;
  const itens = Array.from(document.querySelectorAll('.gallery-item'));
  if (!numero || !itens.length) return;

  const CHAVE = 'fotos-favoritas-v1';
  const LIMITE = 20; // acima disso a mensagem fica grande demais para o WhatsApp
  const CORACAO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5S3.5 15.6 3.5 9.4A4.7 4.7 0 0 1 12 6.7a4.7 4.7 0 0 1 8.5 2.7c0 6.2-8.5 11.1-8.5 11.1z"/></svg>';
  const valida = (f) => f && /^[a-z]+\/\w+$/.test(f.foto) && /^[a-z]+\.html$/.test(f.pagina) && /^assets\/img\/[\w/-]+\.webp$/.test(f.mini) && typeof f.texto === 'string';
  const ler = () => {
    try { const v = JSON.parse(localStorage.getItem(CHAVE)); return Array.isArray(v) ? v.filter(valida).slice(0, LIMITE) : []; } catch { return []; }
  };
  let lista = ler();
  const gravar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(lista)); } catch { /* sem armazenamento: vale até fechar a página */ } };
  const tem = (foto) => lista.some((f) => f.foto === foto);
  const quantas = (n) => `${n} ${n === 1 ? 'foto favorita' : 'fotos favoritas'}`;

  const dados = (item) => {
    const img = item.querySelector('img');
    return { foto: item.dataset.foto, pagina: item.dataset.pagina, texto: img.alt, mini: (img.getAttribute('srcset') || img.getAttribute('src')).split(/[\s,]/)[0] };
  };
  const mudar = (nova) => { lista = nova; gravar(); mostrar(); };
  let relogio = 0;
  const alternar = (item) => {
    const { foto } = item.dataset;
    if (tem(foto)) mudar(lista.filter((f) => f.foto !== foto));
    else if (lista.length >= LIMITE) {
      aviso.textContent = `Dá para guardar até ${LIMITE} fotos. Tire uma para incluir outra.`;
      clearTimeout(relogio);
      relogio = setTimeout(() => { aviso.textContent = ''; }, 5000);
    }
    else mudar([...lista, dados(item)]);
  };
  const pintar = (bt, foto) => bt.setAttribute('aria-pressed', String(tem(foto)));

  /* ---------- Barra e lista ---------- */
  const barra = document.createElement('div');
  barra.className = 'fav-barra';
  barra.hidden = true;
  barra.innerHTML = `<button type="button" class="fav-abrir" aria-haspopup="dialog">${CORACAO}<span></span></button>`;
  const aviso = document.createElement('p');
  aviso.className = 'fav-aviso';
  aviso.setAttribute('role', 'status');
  const janela = document.createElement('dialog');
  janela.className = 'fav-janela';
  janela.setAttribute('aria-labelledby', 'fav-titulo');
  janela.innerHTML = `
    <div class="fav-topo"><h2 id="fav-titulo" tabindex="-1"></h2><button type="button" class="fav-fechar" aria-label="Fechar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <ul class="fav-lista"></ul>
    <div class="fav-acoes"><a class="btn btn-primary" target="_blank" rel="noopener">Enviar no WhatsApp</a><button type="button" class="fav-limpar">Limpar tudo</button></div>`;
  document.body.append(barra, aviso, janela);
  const titulo = janela.querySelector('h2');

  const mensagem = () => {
    const linhas = lista.map((f, i) => `${i + 1}. ${f.texto}\n${new URL(`${f.pagina}#foto-${f.foto.split('/')[1]}`, document.baseURI).href}`);
    return `Olá! Gostei ${lista.length === 1 ? 'desta foto' : 'destas fotos'} do site e quero um orçamento:\n\n${linhas.join('\n\n')}`;
  };
  const mostrar = () => {
    aviso.textContent = '';
    barra.hidden = !lista.length;
    barra.querySelector('span').textContent = quantas(lista.length);
    titulo.textContent = quantas(lista.length);
    janela.querySelector('.fav-lista').replaceChildren(...lista.map((f) => {
      const li = document.createElement('li');
      const img = document.createElement('img');
      img.src = f.mini; img.alt = f.texto; img.loading = 'lazy';
      const tirar = document.createElement('button');
      tirar.type = 'button';
      tirar.textContent = 'Tirar';
      tirar.setAttribute('aria-label', `Tirar: ${f.texto}`);
      tirar.addEventListener('click', () => { mudar(lista.filter((o) => o.foto !== f.foto)); if (janela.open) titulo.focus(); });
      li.append(img, tirar);
      return li;
    }));
    janela.querySelector('.fav-acoes a').href = `https://wa.me/${numero}?text=${encodeURIComponent(mensagem())}`;
    if (!lista.length && janela.open) janela.close();
    itens.forEach((item) => pintar(item.querySelector('.fav-bt'), item.dataset.foto));
    document.dispatchEvent(new CustomEvent('favoritas'));
  };

  itens.forEach((item) => {
    const bt = document.createElement('button');
    bt.type = 'button';
    bt.className = 'fav-bt';
    bt.innerHTML = CORACAO;
    bt.setAttribute('aria-label', `Favoritar: ${item.querySelector('img').alt}`);
    bt.addEventListener('click', () => alternar(item));
    item.append(bt);
  });
  barra.querySelector('button').addEventListener('click', () => { janela.showModal(); titulo.focus(); });
  janela.querySelector('.fav-fechar').addEventListener('click', () => janela.close());
  janela.addEventListener('click', (e) => { if (e.target === janela) janela.close(); });
  janela.querySelector('.fav-limpar').addEventListener('click', () => mudar([]));
  // outra aba aberta ou volta pelo histórico: mostra a lista atual
  const recarregar = () => { lista = ler(); mostrar(); };
  window.addEventListener('storage', (e) => { if (e.key === CHAVE) recarregar(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) recarregar(); });

  window.favoritas = { alternar, pintar, CORACAO }; // o visualizador (galeria.js) usa o mesmo coração
  mostrar();
})();
