/* Mosaico das galerias: quanto cada foto ocupa. Usado no build (src/lib/site.mjs) e no navegador (galeria.js, ao filtrar). */
(() => {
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

  /** proporcoes: largura/altura de cada foto, na ordem. Devolve [colunas, linhas] de cada uma. */
  globalThis.mosaico = (proporcoes, cols) => {
    let paisagens = 0;
    const fotos = proporcoes.map((r, i) => {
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
    return [...fotos.slice(0, fim).map((f) => f.vao), ...melhor.vaos];
  };
})();
