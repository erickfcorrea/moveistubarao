// Porta e janela perguntadas no começo, antes de pôr os móveis. Módulo puro (sem DOM).
// Uma escolha é { parede, onde }: parede 0..3 e onde 'inicio' | 'meio' | 'fim' (do canto de menor x ou
// menor z até o outro, como em modelo.js). Na janela, a escolha também pode ser 'nao' (o cômodo não tem).
const FOLGA = 0.1; // distância do canto da parede
const TAMANHO = {
  porta: { vao: 0.8, altura: 2.1, elevacao: 0 },
  janela: { vao: 1.2, altura: 1.2, elevacao: 1 },
};
const ESPESSURA = 0.1;
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const arred = (v) => Math.round(v * 1000) / 1000;

/** Obstáculo da porta ou da janela, encostado na parede escolhida. */
export function abertura(tipo, comodo, { parede, onde }) {
  const t = TAMANHO[tipo];
  const deitada = parede % 2 === 0;
  const comp = deitada ? comodo.largura : comodo.profundidade;
  const vao = Math.min(t.vao, comp);
  const folga = Math.min(FOLGA, (comp - vao) / 2);
  const pos = arred(limitar({ inicio: folga, meio: (comp - vao) / 2, fim: comp - vao - folga }[onde] ?? folga, 0, comp - vao));
  const altura = Math.min(t.altura, comodo.altura);
  const fundo = arred((deitada ? comodo.profundidade : comodo.largura) - ESPESSURA);
  const encostada = parede === 1 || parede === 2 ? fundo : 0;
  return {
    tipo,
    parede,
    ...(deitada ? { x: pos, y: encostada, largura: vao, profundidade: ESPESSURA } : { x: encostada, y: pos, largura: ESPESSURA, profundidade: vao }),
    altura,
    elevacao: arred(Math.min(t.elevacao, comodo.altura - altura)),
  };
}

/** Cômodo com a porta e a janela escolhidas (null: ainda não respondeu). Não muda o cômodo recebido. */
export function comAberturas(comodo, { porta = null, janela = null } = {}) {
  const novas = [['porta', porta], ['janela', janela]].filter(([, e]) => e && e !== 'nao').map(([tipo, e]) => abertura(tipo, comodo, e));
  return {
    ...comodo,
    ...(janela === 'nao' ? { semJanela: true } : {}),
    obstaculos: [...comodo.obstaculos, ...novas],
  };
}
