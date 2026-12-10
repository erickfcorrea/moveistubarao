// Textura de madeira procedural (veio vertical que se repete), copiada de explorar3d.js.
// Precisa de DOM (canvas): usada só pela cena no navegador.
export function texturaMadeira(THREE, base, veio, semente) {
  const w = 256, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  let s = semente || 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = veio;
  for (let i = 0; i < 70; i++) {
    const x0 = rnd() * w;
    const amp = 2 + rnd() * 7;
    const freq = 0.5 + rnd() * 1.5;
    const fase = rnd() * Math.PI * 2;
    g.globalAlpha = 0.08 + rnd() * 0.3;
    g.lineWidth = 0.6 + rnd() * 2.6;
    g.beginPath();
    for (let y = 0; y <= h; y += 8) {
      // período múltiplo da altura para emendar sem costura
      const x = x0 + Math.sin((y / h) * Math.PI * 2 * Math.round(freq * 2) + fase) * amp;
      if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
    // cópia deslocada para emendar na horizontal
    if (x0 < 12 || x0 > w - 12) {
      g.save(); g.translate(x0 < 12 ? w : -w, 0); g.stroke(); g.restore();
    }
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
