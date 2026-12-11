// Textos e cor do MDF de cada capítulo da cena "Da chapa ao ambiente".
export interface Capitulo { titulo: string; texto: string; mdf: string }
export const MDF = { carvalho: '#b58a5a', grafite: '#3d4044', marinho: '#1f3350' } as const;
export const capitulos: Capitulo[] = [
  { titulo: 'Do projeto ao móvel', texto: '', mdf: MDF.carvalho },
  { titulo: 'Cada chapa vira peça', texto: 'Cortamos o MDF na medida exata do seu espaço: caixas, portas e gavetas, sem improviso.', mdf: MDF.carvalho },
  { titulo: 'Montado no lugar certo', texto: 'Nossa equipe encaixa cada peça na sua casa, do rodapé ao último puxador.', mdf: MDF.carvalho },
  { titulo: 'Na cor que combina com você', texto: 'Carvalho, grafite, azul-marinho e dezenas de padrões das principais marcas de MDF.', mdf: MDF.marinho },
];
