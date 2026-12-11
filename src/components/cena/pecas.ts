// Peças da cozinha: onde ficam na chapa (capítulo 1) e no ambiente montado (capítulos 3 e 4). Medidas em metros.
export type Tipo = 'caixa' | 'porta' | 'tampo';
export interface Peca { tipo: Tipo; final: [number, number, number]; tam: [number, number, number]; chapa: [number, number, number]; tamChapa: [number, number, number] }

const CHAPA = { w: 2.75, h: 1.85, y: 1.05 };
const brutas: Omit<Peca, 'chapa' | 'tamChapa'>[] = [];
for (let i = 0; i < 6; i++) {
  const x = -1.5 + i * 0.6;
  brutas.push({ tipo: 'caixa', final: [x, 0.4, 0], tam: [0.58, 0.7, 0.55] });
  brutas.push({ tipo: 'porta', final: [x, 0.4, 0.285], tam: [0.57, 0.68, 0.018] });
}
for (let i = 0; i < 4; i++) {
  const x = -1.2 + i * 0.6;
  brutas.push({ tipo: 'caixa', final: [x, 1.8, -0.1], tam: [0.58, 0.7, 0.35] });
  brutas.push({ tipo: 'porta', final: [x, 1.8, 0.085], tam: [0.57, 0.68, 0.018] });
}
brutas.push({ tipo: 'tampo', final: [0, 0.77, 0.02], tam: [3.66, 0.03, 0.6] });
brutas.push({ tipo: 'caixa', final: [2.12, 1.1, 0], tam: [0.6, 2.2, 0.58] });
// torre com duas portas: fecha 24 peças, a grade 6 × 4 da chapa
brutas.push({ tipo: 'porta', final: [2.12, 1.66, 0.3], tam: [0.58, 1.06, 0.018] });
brutas.push({ tipo: 'porta', final: [2.12, 0.55, 0.3], tam: [0.58, 1.06, 0.018] });

// Na chapa, as peças formam uma grade sem folga: juntas parecem uma chapa inteira.
const colunas = 6, linhas = Math.ceil(brutas.length / colunas);
const cw = CHAPA.w / colunas, ch = CHAPA.h / linhas;
export const pecas: Peca[] = brutas.map((p, i) => {
  const c = i % colunas, l = Math.floor(i / colunas);
  return { ...p, chapa: [-CHAPA.w / 2 + cw * (c + 0.5), CHAPA.y + CHAPA.h / 2 - ch * (l + 0.5), 0], tamChapa: [cw, ch, 0.018] };
});
