/* Simulador de acabamentos: monta a ilustração em SVG e aplica as escolhas ao vivo */
(function () {
  'use strict';
  var raiz = document.getElementById('simulador');
  if (!raiz) return;
  var form = raiz.querySelector('.sim-controls');
  var cena = raiz.querySelector('.sim-scene');
  var resumo = raiz.querySelector('.sim-resumo');
  var cta = raiz.querySelector('.sim-cta');
  var NS = 'http://www.w3.org/2000/svg';
  var CHAVE = 'simulador-escolha';
  var calmo = window.matchMedia('(prefers-reduced-motion: reduce)');

  var NOMES = {
    madeira: {},
    puxador: {},
    ambiente: { cozinha: 'Uma cozinha', quarto: 'Um quarto' }
  };

  // nomes do catálogo (gerados de src/acabamentos.json) ficam no data-nome de cada opção
  ['madeira', 'puxador'].forEach(function (grupo) {
    raiz.querySelectorAll('input[name="sim-' + grupo + '"]').forEach(function (i) { NOMES[grupo][i.value] = i.dataset.nome; });
  });

  function el(tag, attrs, pai) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (pai) pai.appendChild(n);
    return n;
  }

  /* porta: x, y, largura, altura, lado da dobradiça ('l', 'r' ou 'g' de gaveta), onde fica o puxador ('top' | 'bottom' | 'mid') */
  function porta(g, x, y, w, h, lado, pos) {
    var d = el('g', { 'class': 'sim-door', 'data-lado': lado }, g);
    el('rect', { x: x, y: y, width: w, height: h, rx: 1.5 }, d);
    el('rect', { x: x, y: y, width: w, height: h, rx: 1.5, fill: 'url(#sim-shade)', stroke: 'rgba(30,20,10,.35)', 'stroke-width': .8 }, d);
    var p = el('g', { 'class': 'sim-handle' }, d);
    var cx = lado === 'l' ? x + w - 10 : lado === 'r' ? x + 10 : x + w / 2;
    var cy = pos === 'top' ? y + 14 : pos === 'bottom' ? y + h - 14 : y + h / 2;
    var vertical = lado !== 'g';
    // cava: um rasgo escuro na borda
    var cava = pos === 'top' ? { x: x + 4, y: y + 1, width: w - 8, height: 4 } : pos === 'bottom' ? { x: x + 4, y: y + h - 5, width: w - 8, height: 4 } :
      { x: lado === 'l' ? x + w - 5 : x + 1, y: y + 6, width: 4, height: h - 12 };
    if (lado === 'g') cava = { x: x + 4, y: y + 1, width: w - 8, height: 4 };
    el('rect', Object.assign({ 'class': 'sim-h-cava', fill: 'rgba(20,14,8,.55)', rx: 1 }, cava), p);
    var len = vertical ? Math.min(46, h * .4) : Math.min(60, w * .45);
    var bar = vertical ? { x: cx - 1.6, y: cy - len / 2, width: 3.2, height: len } : { x: cx - len / 2, y: cy - 1.6, width: len, height: 3.2 };
    el('rect', Object.assign({ 'class': 'sim-h-bar', rx: 1.6 }, bar), p);
    return d;
  }

  function cozinha(g) {
    el('rect', { width: 600, height: 400, fill: 'url(#sim-wall)' }, g);
    el('rect', { x: 0, y: 336, width: 600, height: 64, fill: '#c9c2b6' }, g);
    el('rect', { x: 0, y: 336, width: 600, height: 2, fill: 'rgba(0,0,0,.12)' }, g);
    // revestimento entre bancada e aéreo
    for (var i = 0; i < 14; i++) el('rect', { x: 40 + i * 37, y: 150, width: 36, height: 70, fill: '#e3e0da', stroke: '#d3cfc7', 'stroke-width': .6 }, g);
    var frentes = el('g', { 'class': 'sim-fronts' }, g);
    // aéreos
    [[40, 'r'], [128, 'l'], [216, 'r'], [304, 'l']].forEach(function (a) { porta(frentes, a[0], 40, 88, 110, a[1], 'bottom'); });
    porta(frentes, 392, 40, 168, 52, 'g', 'bottom');
    porta(frentes, 392, 92, 168, 58, 'g', 'bottom');
    // inferiores
    porta(frentes, 40, 232, 92, 104, 'r', 'top');
    porta(frentes, 132, 232, 92, 104, 'l', 'top');
    [232, 266, 300].forEach(function (y) { porta(frentes, 224, y, 120, 34, 'g', 'top'); });
    porta(frentes, 344, 232, 108, 104, 'r', 'top');
    porta(frentes, 452, 232, 108, 104, 'l', 'top');
    // sombra sob o aéreo
    el('rect', { x: 40, y: 150, width: 520, height: 5, fill: 'rgba(0,0,0,.12)' }, g);
    // bancada, cuba e torneira
    el('rect', { x: 34, y: 220, width: 532, height: 12, fill: '#e9e7e2', stroke: 'rgba(0,0,0,.18)', 'stroke-width': .8 }, g);
    el('path', { d: 'M150 220 v-30 q0 -10 10 -10 h14 v6', fill: 'none', stroke: '#8f9497', 'stroke-width': 3.5, 'stroke-linecap': 'round' }, g);
    el('rect', { x: 470, y: 196, width: 40, height: 24, rx: 3, fill: '#5b6166' }, g);
    el('rect', { x: 476, y: 200, width: 28, height: 6, rx: 1, fill: '#7d8489' }, g);
    var led = el('g', { 'class': 'sim-led' }, g);
    el('rect', { x: 40, y: 150, width: 520, height: 72, fill: 'url(#sim-led-down)' }, led);
    el('rect', { x: 44, y: 149, width: 512, height: 2, rx: 1, fill: '#fff3d6' }, led);
  }

  function quarto(g) {
    el('rect', { width: 600, height: 400, fill: 'url(#sim-wall)' }, g);
    el('rect', { x: 0, y: 336, width: 600, height: 64, fill: '#c9c2b6' }, g);
    el('rect', { x: 0, y: 336, width: 600, height: 2, fill: 'rgba(0,0,0,.12)' }, g);
    var frentes = el('g', { 'class': 'sim-fronts' }, g);
    // guarda-roupa: maleiro + três portas
    [[30, 'r'], [100, 'l'], [170, 'r']].forEach(function (a) { porta(frentes, a[0], 30, 70, 44, a[1], 'bottom'); });
    porta(frentes, 30, 74, 70, 262, 'r', 'mid');
    porta(frentes, 100, 74, 70, 262, 'l', 'mid');
    porta(frentes, 170, 74, 70, 262, 'r', 'mid');
    // painel da cabeceira (ripado sutil)
    el('rect', { x: 290, y: 96, width: 290, height: 240 }, frentes);
    var rip = el('g', { opacity: .9 }, g);
    for (var i = 1; i < 14; i++) el('rect', { x: 290 + i * 20.7, y: 96, width: 1.2, height: 240, fill: 'rgba(20,12,6,.28)' }, rip);
    el('rect', { x: 290, y: 96, width: 290, height: 240, fill: 'url(#sim-shade)', stroke: 'rgba(30,20,10,.35)', 'stroke-width': .8 }, g);
    // nicho superior
    el('rect', { x: 290, y: 86, width: 290, height: 10, fill: 'rgba(0,0,0,.22)' }, g);
    // criados-mudos
    porta(frentes, 296, 262, 58, 32, 'g', 'top');
    porta(frentes, 516, 262, 58, 32, 'g', 'top');
    el('rect', { x: 296, y: 294, width: 58, height: 4, fill: 'rgba(0,0,0,.15)' }, g);
    el('rect', { x: 516, y: 294, width: 58, height: 4, fill: 'rgba(0,0,0,.15)' }, g);
    // cama
    el('rect', { x: 362, y: 238, width: 146, height: 98, rx: 4, fill: '#ece9e3', stroke: 'rgba(0,0,0,.15)', 'stroke-width': .8 }, g);
    el('rect', { x: 372, y: 222, width: 58, height: 26, rx: 10, fill: '#f6f4ef', stroke: 'rgba(0,0,0,.12)', 'stroke-width': .8 }, g);
    el('rect', { x: 440, y: 222, width: 58, height: 26, rx: 10, fill: '#f6f4ef', stroke: 'rgba(0,0,0,.12)', 'stroke-width': .8 }, g);
    el('rect', { x: 362, y: 270, width: 146, height: 66, rx: 4, fill: '#b9c1c6' }, g);
    el('rect', { x: 362, y: 270, width: 146, height: 4, fill: 'rgba(255,255,255,.35)' }, g);
    // luminária e livro
    el('rect', { x: 316, y: 248, width: 18, height: 14, rx: 2, fill: '#d8d2c6' }, g);
    el('rect', { x: 530, y: 256, width: 30, height: 6, fill: '#7a8a96' }, g);
    var led = el('g', { 'class': 'sim-led' }, g);
    el('rect', { x: 290, y: 96, width: 290, height: 90, fill: 'url(#sim-led-down)' }, led);
    el('rect', { x: 294, y: 95, width: 282, height: 2, rx: 1, fill: '#fff3d6' }, led);
  }

  function ler() {
    var v = function (n) { var r = form.querySelector('input[name="sim-' + n + '"]:checked'); return r ? r.value : null; };
    return { ambiente: v('ambiente'), madeira: v('madeira'), puxador: v('puxador'), led: v('led') };
  }

  function frase(e) {
    return NOMES.ambiente[e.ambiente] + ' em ' + NOMES.madeira[e.madeira] + ', com ' + NOMES.puxador[e.puxador] +
      (e.led === 'sim' ? ' e fita de LED.' : ', sem LED.');
  }

  var atual = null;
  function aplicar(origem) {
    var e = ler();
    var anim = !calmo.matches && atual;
    if (!atual || e.ambiente !== atual.ambiente) {
      cena.textContent = '';
      (e.ambiente === 'quarto' ? quarto : cozinha)(cena);
      if (anim) { cena.classList.remove('sim-entra'); void cena.getBBox(); cena.classList.add('sim-entra'); }
    } else if (anim && e.madeira !== atual.madeira) {
      var velho = cena.querySelector('.sim-fronts');
      var fantasma = velho.cloneNode(true);
      fantasma.classList.add('sim-ghost');
      velho.parentNode.insertBefore(fantasma, velho.nextSibling);
      fantasma.addEventListener('animationend', function () { fantasma.remove(); });
    }
    var f = cena.querySelector('.sim-fronts');
    f.setAttribute('fill', 'url(#sim-m-' + e.madeira + ')');
    raiz.setAttribute('data-puxador', e.puxador);
    raiz.setAttribute('data-led', e.led);
    if (anim && origem === 'sim-puxador') {
      var portas = cena.querySelectorAll('.sim-fronts .sim-door:not([data-lado="g"])');
      var p = portas[Math.min(1, portas.length - 1)];
      if (p) { p.classList.remove('sim-peek'); void p.getBBox(); p.classList.add('sim-peek'); }
    }
    raiz.querySelector('.sim-escolhida').textContent = NOMES.madeira[e.madeira].replace(/ \(.*/, '');
    resumo.textContent = frase(e);
    var msg = 'Olá! Montei no simulador do site: ' + frase(e).charAt(0).toLowerCase() + frase(e).slice(1) + ' Gostaria de um orçamento para algo assim.';
    cta.href = 'https://wa.me/' + cta.getAttribute('data-numero') + '?text=' + encodeURIComponent(msg);
    atual = e;
    try { localStorage.setItem(CHAVE, JSON.stringify(e)); } catch (x) { /* sem armazenamento */ }
  }

  try {
    var salvo = JSON.parse(localStorage.getItem(CHAVE) || 'null');
    if (salvo) Object.keys(salvo).forEach(function (k) {
      var r = form.querySelector('input[name="sim-' + k + '"][value="' + String(salvo[k]).replace(/[^a-z-]/g, '') + '"]');
      if (r) r.checked = true;
    });
  } catch (x) { /* ignora escolha inválida */ }

  form.addEventListener('change', function (ev) { aplicar(ev.target.name); });
  cta.addEventListener('click', function (ev) {
    ev.preventDefault();
    window.open(cta.href, '_blank', 'noopener');
  });
  aplicar();
})();
