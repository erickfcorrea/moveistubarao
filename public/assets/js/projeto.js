// Página do projeto enviado (/projeto/<id>): a marcenaria abre o link que chegou pelo WhatsApp.
// Lê o pacote em /api/projetos/<id> e mostra resumo, planta, as 3 vistas e a tabela de cada cômodo.
import { tabelaMoveis, contarItens } from './monte/modelo.js';
import { nomesAcabamento, textoAcabamento } from './monte/apoio.js';

const raiz = document.querySelector('.pj');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
const VISTAS = [['perspectiva', 'Perspectiva 3/4'], ['frente', 'Frente'], ['cima', 'De cima']];

// 'vazio': o projeto não existe; 'falha': não deu para carregar agora (sem internet, servidor fora)
function semProjeto(motivo) {
  raiz.querySelector('[data-meta]').textContent = '';
  raiz.querySelector(`[data-${motivo}]`).hidden = false;
  raiz.querySelector('[data-acoes]').hidden = true;
  raiz.querySelector('[data-resumo]').hidden = true;
  raiz.querySelector('[data-comodos]').innerHTML = '';
  raiz.querySelector('#pj-h1').textContent = motivo === 'vazio' ? 'Projeto não encontrado' : 'O projeto não abriu';
  raiz.removeAttribute('data-carregando');
}

function htmlComodo(c, i, arquivos, base, catalogo, nomes) {
  const arq = (nome) => `${base}?arquivo=${encodeURIComponent(nome)}`;
  const tem = (nome) => arquivos.includes(nome);
  const planta = tem(`c${i}-planta.png`)
    ? `<figure class="pj-planta"><img src="${arq(`c${i}-planta.png`)}" alt="Planta de ${esc(c.nome)} com as medidas" loading="lazy"><figcaption>Planta (medidas em centímetros)</figcaption></figure>`
    : '';
  const vistas = VISTAS.filter(([v]) => tem(`c${i}-${v}.jpg`))
    .map(([v, rot]) => `<figure><img src="${arq(`c${i}-${v}.jpg`)}" alt="${esc(c.nome)}: vista ${rot.toLowerCase()}" width="1600" height="1000" loading="lazy"><figcaption>${rot}</figcaption></figure>`)
    .join('');
  // Catálogo mudou depois do envio: mostra a lista pelo tipo em vez de esconder o projeto inteiro.
  let lista;
  try { lista = tabelaMoveis(c, catalogo); } catch { lista = (c.moveis || []).map((m) => ({ nome: String(m.tipo), medidas: [m.largura, m.altura, m.profundidade].map((v) => Number(v).toFixed(2).replace('.', ',')).join(' × '), frentes: '', mdf: m.mdf, puxador: m.puxador, posicao: '' })); }
  // no celular a tabela vira fichas: o nome da coluna vai junto e as células sem informação somem
  const cel = (nome, v) => `<td data-r="${nome}"${!v || v === '—' ? ' class="pj-nada"' : ''}>${esc(v)}</td>`;
  const linhas = lista.map((m) => `<tr><th scope="row">${esc(m.nome)}</th>${cel('Medidas', m.medidas)}${cel('Frentes', m.frentes)}${cel('Acabamento', textoAcabamento(nomes, m))}${cel('Posição', m.posicao)}</tr>`).join('');
  const tabela = linhas
    ? `<div class="pj-tabela"><table><caption>Móveis de ${esc(c.nome)}</caption><thead><tr><th scope="col">Móvel</th><th scope="col">Medidas</th><th scope="col">Frentes</th><th scope="col">Acabamento</th><th scope="col">Posição</th></tr></thead><tbody>${linhas}</tbody></table></div>`
    : '<p>Nenhum móvel neste cômodo.</p>';
  return `<section class="pj-comodo" aria-labelledby="pj-c${i}">
      <h2 id="pj-c${i}">${esc(c.nome)}</h2>
      <p class="pj-medidas">${fmt(c.largura)} × ${fmt(c.profundidade)} m, pé-direito ${fmt(c.altura)} m</p>
      ${planta}
      ${vistas ? `<div class="pj-vistas">${vistas}</div>` : ''}
      ${tabela}
    </section>`;
}

async function iniciar() {
  const m = /^\/projeto\/([A-Za-z0-9]{22})\/?$/.exec(location.pathname);
  if (!m) { semProjeto('vazio'); return; }
  const base = `/api/projetos/${m[1]}`;
  let registro;
  let catalogo;
  try {
    const [r, rc] = await Promise.all([fetch(base, { cache: 'no-store' }), fetch('/assets/data/modulos.json', { cache: 'no-cache' })]);
    if (r.status === 404 || r.status === 400) { semProjeto('vazio'); return; }
    if (!r.ok || !rc.ok) throw new Error(`${r.status}/${rc.status}`);
    [registro, catalogo] = await Promise.all([r.json(), rc.json()]);
  } catch (e) {
    console.warn('[projeto]', e);
    semProjeto('falha');
    return;
  }
  try {
    await mostrar(registro, catalogo, base);
  } catch (e) {
    // pacote com dados fora do esperado: melhor a mensagem amigável que uma página pela metade
    console.warn('[projeto]', e);
    semProjeto('falha');
  }
}

async function mostrar(registro, catalogo, base) {
  const p = registro.projeto;
  const nomes = await nomesAcabamento();
  const arquivos = registro.arquivos ?? [];
  const data = registro.criadoEm ? new Date(registro.criadoEm).toLocaleDateString('pt-BR') : '';
  const titulo = p.nome ? `Projeto de ${p.nome}` : 'Projeto enviado';
  document.title = `${titulo} - ${document.title.split(' - ').pop()}`;
  raiz.querySelector('#pj-h1').textContent = titulo;
  raiz.querySelector('[data-meta]').textContent = [p.cidade, data && `enviado em ${data}`].filter(Boolean).join(' · ');

  const resumo = raiz.querySelector('[data-resumo]');
  resumo.innerHTML = `<p><strong>${p.comodos.length} ${p.comodos.length === 1 ? 'cômodo' : 'cômodos'}, ${contarItens(p.comodos.flatMap((c) => c.moveis), catalogo)}.</strong></p>`
    + (p.observacoes ? `<p class="pj-obs"><strong>Observações:</strong> ${esc(p.observacoes)}</p>` : '');
  resumo.hidden = false;

  if (arquivos.includes('projeto.pdf')) {
    const pdf = raiz.querySelector('[data-pdf]');
    pdf.href = `${base}?arquivo=projeto.pdf`;
    pdf.download = 'projeto.pdf';
    pdf.hidden = false;
  }
  const editar = raiz.querySelector('[data-editar]');
  editar.href = `/monte-seu-projeto.html?projeto=${base.split('/').pop()}`;
  editar.hidden = false;
  raiz.querySelector('[data-acoes]').hidden = false;
  const fotos = arquivos.filter((n) => /^foto-[1-4]\.jpg$/.test(n));
  const htmlFotos = fotos.length ? `<section class="pj-comodo" aria-labelledby="pj-fotos"><h2 id="pj-fotos">Fotos do lugar</h2>
      <p class="pj-medidas">Enviadas pelo cliente para o orçamento. Não repasse sem autorização.</p>
      <div class="pj-fotos">${fotos.map((n, i) => `<a href="${base}?arquivo=${n}" target="_blank" rel="noopener"><img src="${base}?arquivo=${n}" alt="Foto ${i + 1} do lugar" loading="lazy"></a>`).join('')}</div></section>` : '';
  raiz.querySelector('[data-comodos]').innerHTML = htmlFotos + p.comodos.map((c, i) => htmlComodo(c, i, arquivos, base, catalogo, nomes)).join('');
  raiz.removeAttribute('data-carregando');
}

if (raiz) {
  raiz.querySelector('[data-tentar]').addEventListener('click', () => location.reload());
  iniciar();
}
