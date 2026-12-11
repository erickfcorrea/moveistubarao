// Decide antes da primeira pintura se a cena da home terá 3D; sem isso a troca de modo empurraria o texto (CLS).
(function () {
  var sem3d = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!sem3d) {
    try { var c = document.createElement('canvas'); sem3d = !(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { sem3d = true; }
  }
  if (sem3d) document.documentElement.classList.add('sem-3d');
})();
