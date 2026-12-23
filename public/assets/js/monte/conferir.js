// O que conferir antes de enviar o projeto para a marcenaria. Módulo puro (sem DOM): só avisa,
// nunca impede o envio.
import { sobreposicoes } from './modelo.js';

const NOMES_OBST = { coluna: 'coluna', janela: 'janela', porta: 'porta', viga: 'viga' };

/** Lista de { comodo, aba, texto, acao, movel? } na ordem em que vale a pena resolver. */
export function pendencias(projeto, catalogo) {
  const lista = [];
  for (const c of projeto.comodos) {
    const nome = c.nome || 'Cômodo';
    const nomeDe = (id) => (id.startsWith('o_') ? NOMES_OBST[c.obstaculos[Number(id.slice(2))]?.tipo] : catalogo.modulos[c.moveis.find((m) => m.id === id)?.tipo]?.nome) ?? 'item';
    if (!c.moveis.length) lista.push({ comodo: c.id, aba: 'moveis', texto: `${nome}: ainda não tem nenhum móvel.`, acao: 'Adicionar' });
    for (const [a, b] of sobreposicoes(c, catalogo).slice(0, 3)) {
      lista.push({ comodo: c.id, aba: 'editar', movel: [a, b].find((id) => !id.startsWith('o_')), texto: `${nome}: ${nomeDe(a)} e ${nomeDe(b)} estão no mesmo lugar.`, acao: 'Arrumar' });
    }
    const alto = c.moveis.find((m) => m.elevacao + m.altura > c.altura + 0.001);
    if (alto) lista.push({ comodo: c.id, aba: 'editar', movel: alto.id, texto: `${nome}: ${catalogo.modulos[alto.tipo].nome} passa da altura do cômodo.`, acao: 'Arrumar' });
    const tem = (tipo) => c.obstaculos.some((o) => o.tipo === tipo);
    if (!tem('porta')) lista.push({ comodo: c.id, aba: 'comodo', texto: `${nome}: você não marcou onde fica a porta.`, acao: 'Marcar' });
    if (!tem('janela') && !c.semJanela) lista.push({ comodo: c.id, aba: 'comodo', texto: `${nome}: se tiver janela, marque também.`, acao: 'Marcar' });
  }
  return lista;
}
