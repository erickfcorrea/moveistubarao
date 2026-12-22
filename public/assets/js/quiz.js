/* Quiz "Qual é o seu estilo?" — 4 perguntas, resultado com fotos reais do catálogo. */
(function () {
  'use strict';
  var raiz = document.getElementById('quiz');
  if (!raiz) return;
  var palco = raiz.querySelector('[data-quiz-palco]');
  var progresso = raiz.querySelector('[data-quiz-progresso]');
  var regua = raiz.querySelector('.quiz-regua-fill');
  var numero = (raiz.getAttribute('data-whatsapp') || '').replace(/\D/g, '');
  var calmo = window.matchMedia('(prefers-reduced-motion: reduce)');

  var fotos = null;      // catálogo (array) ou [] se falhar
  var carregando = null;
  var passo = 0;
  var resp = {};
  var ocupado = false;

  function carregar() {
    if (!carregando) {
      carregando = fetch('assets/data/fotos.json', { credentials: 'same-origin' })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (d) { fotos = Array.isArray(d) ? d : []; })
        .catch(function () { fotos = []; });
    }
    return carregando;
  }

  function porId(id) {
    if (!fotos) return null;
    for (var i = 0; i < fotos.length; i++) if (fotos[i].id === id) return fotos[i];
    return null;
  }

  /* Visuais dos cartões: foto real quando o catálogo carregou, senão amostra em SVG. */
  function svgTom(cores, veio) {
    var s = '<svg viewBox="0 0 120 80" aria-hidden="true" focusable="false" preserveAspectRatio="none">' +
      '<rect width="120" height="80" fill="' + cores[0] + '"/>' +
      '<rect x="0" y="52" width="120" height="28" fill="' + cores[1] + '"/>' +
      '<rect x="60" y="0" width="60" height="52" fill="' + cores[2] + '"/>';
    if (veio) {
      s += '<path d="M0 12 C30 6 50 20 120 10 M0 26 C40 20 70 34 120 24 M0 40 C25 36 80 46 120 38 M0 62 C40 58 70 70 120 62 M0 72 C30 70 80 78 120 74" ' +
        'fill="none" stroke="#5e3d1f" stroke-opacity=".35" stroke-width="1.4"/>';
    }
    return s + '</svg>';
  }

  var PERGUNTAS = [
    { chave: 'ambiente', titulo: 'Qual ambiente você quer transformar?', opcoes: [] },
    { chave: 'clima', titulo: 'Que clima você quer sentir ao entrar?', opcoes: [
      { v: 'moderno', rot: 'Moderno', sub: 'Linhas retas, nada sobrando', foto: 'cozinhas/21' },
      { v: 'aconchegante', rot: 'Aconchegante', sub: 'Madeira, calor, vontade de ficar', foto: 'salas/17' },
      { v: 'classico', rot: 'Clássico', sub: 'Molduras e detalhes que não envelhecem', foto: 'quartos/29' }
    ] },
    { chave: 'tom', titulo: 'Quais tons você prefere?', opcoes: [
      { v: 'claro', rot: 'Claros', sub: 'Off-white, areia, cinza suave', svg: svgTom(['#ece7df', '#d9d2c7', '#f6f3ee']) },
      { v: 'madeirado', rot: 'Madeirados', sub: 'Freijó, nogueira, carvalho', svg: svgTom(['#a8733f', '#8a5a2e', '#c08a55'], true) },
      { v: 'escuro', rot: 'Escuros', sub: 'Grafite, preto, chumbo', svg: svgTom(['#2b2f33', '#1c1f22', '#42474c']) }
    ] },
    { chave: 'extra', titulo: 'O que não pode faltar?', opcoes: [
      { v: 'iluminacao', rot: 'Iluminação embutida', sub: 'LED em nichos e painéis', foto: 'salas/9' },
      { v: 'espelho', rot: 'Espelhos', sub: 'Amplitude e luz natural', foto: 'quartos/21' },
      { v: 'vidro', rot: 'Vidro', sub: 'Cristaleiras e portas leves', foto: 'cozinhas/2' },
      { v: 'essencial', rot: 'Só o essencial', sub: 'Funcional e bem acabado', foto: 'cozinhas/11' }
    ] }
  ];

  var AMBIENTES_PADRAO = [
    ['cozinhas', 'Cozinhas'], ['quartos', 'Quartos'], ['salas', 'Salas'],
    ['banheiros', 'Banheiros'], ['escritorios', 'Escritórios'], ['comerciais', 'Comerciais']
  ];

  function opcoesAmbiente() {
    var lista = [], vistos = {};
    (fotos || []).forEach(function (f) {
      if (!vistos[f.ambiente]) { vistos[f.ambiente] = 1; lista.push({ v: f.ambiente, rot: f.nome_ambiente, foto: f.id }); }
    });
    if (!lista.length) lista = AMBIENTES_PADRAO.map(function (a) { return { v: a[0], rot: a[1] }; });
    // foto de capa mais bonita por ambiente
    var capa = { cozinhas: 'cozinhas/21', quartos: 'quartos/23', salas: 'salas/17', banheiros: 'banheiros/3', escritorios: 'escritorios/3', comerciais: 'comerciais/5' };
    lista.forEach(function (o) { if (capa[o.v] && porId(capa[o.v])) o.foto = capa[o.v]; });
    lista.push({ v: '', rot: 'Ainda não sei', sub: 'Quero ver de tudo', svg: svgTom(['#f3efe8', '#e2dbd0', '#c9a27a'], true) });
    return lista;
  }

  function esc(t) {
    return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  function visual(o) {
    var f = o.foto && porId(o.foto);
    if (f) return '<img src="' + esc(f.src800) + '" alt="" loading="lazy" decoding="async" width="400" height="300" style="background:' + esc(f.cor || '#ddd') + '">';
    return o.svg || svgTom(['#e9e3da', '#d6cdbf', '#f4f0ea']);
  }

  function atualizarRegua(n) {
    var frac = n / PERGUNTAS.length;
    regua.style.transform = 'scaleX(' + frac + ')';
  }

  function trocar(html, focoSel) {
    var aplicar = function () {
      palco.innerHTML = html;
      var tela = palco.firstElementChild;
      if (!calmo.matches) {
        tela.classList.add('quiz-entra');
        requestAnimationFrame(function () { requestAnimationFrame(function () { tela.classList.remove('quiz-entra'); }); });
      }
      var alvo = palco.querySelector(focoSel);
      if (alvo) alvo.focus({ preventScroll: true });
      // se a pergunta não cabe inteira na tela, sobe até ela: todas as respostas ficam à vista
      var r = raiz.querySelector('.quiz-card').getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) {
        raiz.querySelector('.quiz-card').scrollIntoView({ behavior: calmo.matches ? 'auto' : 'smooth', block: 'start' });
      }
    };
    var atual = palco.firstElementChild;
    if (atual && !calmo.matches) {
      atual.classList.add('quiz-sai');
      setTimeout(aplicar, 180);
    } else aplicar();
  }

  function mostrarPergunta() {
    var p = PERGUNTAS[passo];
    var opcoes = p.chave === 'ambiente' ? opcoesAmbiente() : p.opcoes;
    progresso.textContent = 'Pergunta ' + (passo + 1) + ' de ' + PERGUNTAS.length;
    atualizarRegua(passo);
    var html = '<div class="quiz-tela"><h3 class="quiz-pergunta" tabindex="-1">' + esc(p.titulo) + '</h3>' +
      '<div class="quiz-opcoes quiz-opcoes--' + opcoes.length + '" role="group" aria-label="' + esc(p.titulo) + '">';
    opcoes.forEach(function (o) {
      var marcado = resp[p.chave] === o.v;
      html += '<button type="button" class="quiz-opcao' + (marcado ? ' is-marcada' : '') + '" data-v="' + esc(o.v) + '" data-rot="' + esc(o.rot) + '" aria-pressed="' + marcado + '">' +
        '<span class="quiz-opcao-visual">' + visual(o) + '</span>' +
        '<span class="quiz-opcao-texto"><strong>' + esc(o.rot) + '</strong>' + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</span></button>';
    });
    html += '</div><div class="quiz-acoes">' +
      (passo > 0 ? '<button type="button" class="btn btn-outline quiz-voltar" data-quiz-voltar>Voltar</button>' : '') +
      '</div></div>';
    trocar(html, '.quiz-pergunta');
  }

  /* ---- Resultado ---- */
  var NOMES = {
    moderno: { claro: 'Moderno leve', madeirado: 'Moderno natural', escuro: 'Moderno marcante' },
    aconchegante: { claro: 'Aconchego leve', madeirado: 'Refúgio em madeira', escuro: 'Aconchego intimista' },
    classico: { claro: 'Clássico atemporal', madeirado: 'Clássico de família', escuro: 'Clássico sofisticado' }
  };
  var DESC_BASE = {
    moderno: 'Portas lisas, puxadores discretos e tudo no lugar: um ambiente que respira.',
    aconchegante: 'Texturas, calor e cantos que convidam a ficar mais um pouco.',
    classico: 'Molduras, proporções cuidadas e acabamentos que atravessam os anos sem cansar.'
  };
  var DESC_TOM = {
    claro: 'Tons claros ampliam o espaço e deixam a luz trabalhar a seu favor.',
    madeirado: 'O veio da madeira dá personalidade e aquece cada detalhe.',
    escuro: 'Tons escuros criam profundidade e um ar de projeto de revista.'
  };
  var SUFIXO = { iluminacao: ' iluminado', espelho: ' com espelhos', vidro: ' com vidro', essencial: '' };
  var DESC_EXTRA = {
    iluminacao: ' E o LED embutido nos nichos faz tudo brilhar à noite.',
    espelho: ' Os espelhos dobram a sensação de espaço.',
    vidro: ' Vidro e cristaleiras deixam o conjunto mais leve.',
    essencial: ' Sem exagero: só o que você vai usar todo dia.'
  };

  function pontuar() {
    var base = (fotos || []).filter(function (f) { return !resp.ambiente || f.ambiente === resp.ambiente; });
    var lista = base.map(function (f, i) {
      var t = f.estilos || [], s = 0;
      if (t.indexOf(resp.clima) > -1) s += 3;
      if (t.indexOf(resp.tom) > -1) s += 3;
      if (resp.extra === 'essencial') { if (t.length <= 2) s += 1; }
      else if (t.indexOf(resp.extra) > -1) s += 2;
      return { f: f, s: s + ((i * 7) % 10) / 100 };   // desempate estável que mistura ambientes
    }).filter(function (x) { return x.s >= 3; });
    lista.sort(function (a, b) { return b.s - a.s; });
    return lista.slice(0, 6).map(function (x) { return x.f; });
  }

  function mostrarResultado() {
    progresso.textContent = 'Seu estilo é';
    atualizarRegua(PERGUNTAS.length);
    var nome = NOMES[resp.clima][resp.tom] + SUFIXO[resp.extra];
    var desc = DESC_BASE[resp.clima] + ' ' + DESC_TOM[resp.tom] + DESC_EXTRA[resp.extra];
    var achadas = pontuar();
    var html = '<div class="quiz-tela quiz-resultado">' +
      '<h3 class="quiz-pergunta quiz-nome" tabindex="-1">' + esc(nome) + '</h3>' +
      '<p class="quiz-desc">' + esc(desc) + '</p>';
    if (achadas.length) {
      html += '<ul class="quiz-fotos" aria-label="Projetos reais nesse estilo">';
      achadas.forEach(function (f, i) {
        html += '<li style="--i:' + i + '"><a href="' + esc(f.pagina) + '#foto-' + esc(f.id.split('/').pop()) + '"><img src="' + esc(f.src800) + '" alt="' + esc(f.alt) + '" loading="lazy" decoding="async" width="400" height="300" style="background:' + esc(f.cor || '#ddd') + '">' +
          (resp.ambiente ? '' : '<span>' + esc(f.nome_ambiente) + '</span>') + '</a></li>';
      });
      html += '</ul>';
    } else {
      html += '<p class="quiz-desc">Não conseguimos carregar as fotos agora, mas você pode ver todos os <a href="#projetos">projetos em destaque</a>.</p>';
    }
    html += '<div class="quiz-acoes quiz-acoes--fim">' +
      '<button type="button" class="btn btn-primary" data-quiz-whats>Quero um projeto assim</button>' +
      '<button type="button" class="btn btn-outline" data-quiz-refazer>Refazer</button></div></div>';
    resp.nome = nome;
    trocar(html, '.quiz-nome');
  }

  function abrirWhats() {
    var amb = resp.ambienteRot && resp.ambiente ? resp.ambienteRot : 'ainda estou decidindo o ambiente';
    var txt = 'Olá! Fiz o teste de estilo no site e meu resultado foi "' + resp.nome + '".\n' +
      '- Ambiente: ' + amb + '\n- Clima: ' + resp.climaRot + '\n- Tons: ' + resp.tomRot + '\n- Não pode faltar: ' + resp.extraRot +
      '\nGostaria de um orçamento para um projeto assim.';
    var url = 'https://wa.me/' + numero + '?text=' + encodeURIComponent(txt);
    var w = window.open(url, '_blank', 'noopener,noreferrer');
    if (w) w.opener = null;
  }

  function iniciar() {
    passo = 0; resp = {};
    progresso.textContent = 'Carregando…';
    carregar().then(mostrarPergunta);
  }

  palco.addEventListener('click', function (e) {
    var alvo = e.target.closest('button, a');
    if (!alvo) return;
    if (alvo.hasAttribute('data-quiz-iniciar')) { e.preventDefault(); iniciar(); return; }
    if (alvo.hasAttribute('data-quiz-voltar')) { passo = Math.max(0, passo - 1); mostrarPergunta(); return; }
    if (alvo.hasAttribute('data-quiz-refazer')) { iniciar(); return; }
    if (alvo.hasAttribute('data-quiz-whats')) { abrirWhats(); return; }
    if (alvo.classList.contains('quiz-opcao')) {
      if (ocupado) return;
      ocupado = true;
      var chave = PERGUNTAS[passo].chave;
      resp[chave] = alvo.getAttribute('data-v');
      resp[chave + 'Rot'] = alvo.getAttribute('data-rot');
      palco.querySelectorAll('.quiz-opcao').forEach(function (b) {
        b.classList.toggle('is-marcada', b === alvo);
        b.setAttribute('aria-pressed', b === alvo ? 'true' : 'false');
      });
      setTimeout(function () {
        ocupado = false;
        passo++;
        if (passo < PERGUNTAS.length) mostrarPergunta(); else mostrarResultado();
      }, calmo.matches ? 0 : 260);
    }
  });

  // pré-carrega o catálogo quando o quiz se aproxima da tela
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (en) {
      if (en[0].isIntersecting) { carregar(); io.disconnect(); }
    }, { rootMargin: '400px' });
    io.observe(raiz);
  }
})();
