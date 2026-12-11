/* Banner "Do projeto ao móvel": o desenho técnico se traça e a rolagem o transforma na foto. */
(function () {
  'use strict';
  var hero = document.querySelector('.hero-projeto');
  if (!hero) return;
  hero.classList.add('hp-js');
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  hero.classList.add('hp-anima');
  var pendente = false;
  var ultimo = -1;

  function medir() {
    pendente = false;
    var r = hero.getBoundingClientRect();
    var percurso = r.height - window.innerHeight;
    var p = percurso > 0 ? Math.min(1, Math.max(0, -r.top / percurso)) : 1;
    p = Math.round(p * 1000) / 1000;
    if (p !== ultimo) {
      ultimo = p;
      hero.style.setProperty('--p', p);
    }
  }
  function pedir() {
    if (!pendente) { pendente = true; requestAnimationFrame(medir); }
  }

  var ativo = false;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) {
      ativo = e[0].isIntersecting;
      if (ativo) pedir();
    }).observe(hero);
  } else {
    ativo = true;
  }
  window.addEventListener('scroll', function () { if (ativo) pedir(); }, { passive: true });
  window.addEventListener('resize', pedir, { passive: true });
  medir();
})();
