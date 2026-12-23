// Apoio compartilhado entre o editor (exportação) e a página do projeto enviado.

// Nomes legíveis do MDF e do puxador (o projeto guarda só os ids).
export function mapaAcabamentos(acabamentos) {
  const mapa = (lista) => new Map((lista ?? []).map((x) => [x.id, x.nome]));
  return { mdf: mapa(acabamentos?.mdf), puxador: mapa(acabamentos?.puxadores), parede: mapa(acabamentos?.paredes), piso: mapa(acabamentos?.pisos) };
}

let carregando = null;
/** Lê /assets/data/acabamentos.json uma vez; sem rede, devolve mapas vazios (mostra os ids). */
export async function nomesAcabamento() {
  if (!carregando) carregando = fetch('/assets/data/acabamentos.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return mapaAcabamentos(await carregando);
}

// Planejados: MDF e puxador. Os demais (eletros, camas, louças) mostram a cor e a madeira, quando têm.
export function textoAcabamento(nomes, linha) {
  const mdf = `MDF ${nomes.mdf.get(linha.mdf) ?? linha.mdf}`;
  if (linha.planejado === false) return [linha.cor, linha.madeira && mdf].filter(Boolean).join('; ') || '—';
  return `${mdf}; puxador ${nomes.puxador.get(linha.puxador) ?? linha.puxador}`;
}

/** "Parede Verde-sálvia; piso Porcelanato branco", só com o que a pessoa escolheu ('' se nada). */
export function textoDoComodo(nomes, c) {
  return [c.corParede && `Parede ${nomes.parede.get(c.corParede) ?? c.corParede}`, c.piso && `piso ${nomes.piso.get(c.piso) ?? c.piso}`]
    .filter(Boolean).join('; ').replace(/^p/, 'P');
}

/** Contato da marcenaria, gravado pelo build em data-* da seção do editor. */
export function contatoDaPagina() {
  const d = document.querySelector('.mt')?.dataset ?? {};
  return { site: d.site ?? location.origin, telefone: d.telefone ?? '', empresa: d.empresa ?? '' };
}
