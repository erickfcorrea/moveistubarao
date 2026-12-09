# Monte seu projeto — editor 3D de ambientes com envio para a marcenaria

## Intenção e porquê
O cliente da Móveis Planejados Tubarão quer que o visitante do site **monte o próprio ambiente com as medidas da casa dele** e mande isso para a marcenaria, para pedir orçamento. Hoje o site só tem ambientes prontos (Explorar 3D, modelados no Blender). O editor é o próximo passo: a pessoa informa as medidas do cômodo (por exemplo 10 × 10 m, pé-direito 2,70 m, com uma coluna num canto), recebe o cômodo vazio em 3D e vai colocando móveis de marcenaria. Em cada móvel ela muda medidas, número de portas, para onde a porta abre, troca porta por gaveta, muda a gaveta de lugar, e escolhe MDF e puxador.

Quando termina, ela pode **guardar para si** (tirar fotos e baixar um PDF do projeto) e **enviar para a marcenaria** com um clique. O envio é sempre o pacote completo, sem a pessoa escolher o que vai: imagens de frente, de cima e em perspectiva de cada cômodo, a planta com medidas e a lista de móveis com todos os detalhes (medidas, portas, gavetas, aberturas, MDF, puxador).

Abrir o projeto num programa da marcenaria (Promob/SketchUp) fica para depois.

## Objetivos
- Criar um ou mais cômodos com largura, profundidade, pé-direito e obstáculos: coluna, janela, porta e viga. Modelos de partida (decisão minha): cômodo vazio, cozinha linear, quarto com guarda-roupa e lavanderia, escritos à mão em JSON paramétrico (`src/modelos-monte/*.json`). Os ambientes do Explorar 3D são malhas do Blender e não viram projetos editáveis.
- Adicionar móveis de um catálogo de módulos de marcenaria e posicioná-los encostados nas paredes ou soltos (ilha).
- Editar cada móvel: largura, altura, profundidade, altura do chão, número de colunas, e em cada coluna a pilha de frentes (porta, gaveta, basculante, nicho aberto) com altura e sentido de abertura. Também MDF e puxador.
- Abrir e fechar portas e gavetas no 3D, como no Explorar 3D.
- Ver a planta 2D com as cotas.
- Para o cliente: "Tirar foto" (PNG da vista atual) e "Baixar meu projeto" (PDF com planta, imagens e lista).
- Para a marcenaria: "Enviar para a marcenaria". O site sobe o pacote, cria a página `/projeto/<id>` e abre o WhatsApp com a mensagem pronta e o link. Na página do link, a marcenaria vê planta, imagens e lista e pode baixar o PDF.
- O projeto fica salvo sozinho no navegador (localStorage), para a pessoa continuar depois.
- Funciona no celular e no computador.

## Não-objetivos
- Desenho livre estilo SketchUp (puxar faces e extrudar). Só módulos.
- Exportar para Promob ou SketchUp.
- Calcular preço ou plano de corte.
- Contas de usuário e login.
- Envio automático sem a pessoa tocar em "enviar" no WhatsApp. Exigiria a API paga do WhatsApp Business.
- E-mail automático. Fica para quando houver domínio próprio.

## Anti-objetivos (seria fracasso mesmo funcionando)
- Permitir montar móveis que a marcenaria não fabrica: medidas absurdas, gaveta de 2 m, porta de 1,5 m de largura. O editor impõe limites de fabricação.
- Ser difícil no celular, como arrastar com precisão de pixel. Toda edição tem que ser possível por campos e botões grandes, e o arraste é só um atalho.
- O envio falhar em silêncio. Se o upload falhar, a pessoa vê o motivo e ainda consegue mandar só o texto pelo WhatsApp e baixar o PDF.
- Pesar no carregamento do site. O editor carrega só nessa página e o Three.js só sob demanda.

## Restrições
- O site é estático (HTML/CSS/JS gerados por `scripts/build.py`) e está no Vercel (projeto `moveistubarao`).
- CSP rígida: `script-src 'self'`, sem scripts inline e sem CDN. Bibliotecas ficam em `assets/vendor/`.
- Three.js r187 já está em `assets/vendor/three/`.
- O fluxo git é `homo` → PR para `main`.
- Orçamento zero: plano gratuito do Vercel (Functions + Blob).
- Funções do Vercel aceitam no máximo 4,5 MB por requisição.

## Abordagens consideradas
- **A) Montagem por módulos de marcenaria + página do projeto no Vercel Blob** — **escolhida pelo cliente**. Móveis reais com edição paramétrica. O envio cria um link com tudo. Exige uma função serverless pequena e armazenamento Blob.
- B) Desenho livre (caixas, extrusão): é flexível, mas difícil no celular e gera móveis que não existem na prática. Descartada.
- C) Ferramenta pronta de terceiros: é paga, tem a marca de outra empresa e não permite editar porta e gaveta como pedido. Descartada.
- Para o envio, também foram considerados o compartilhamento de arquivos pelo celular (Web Share), que exige escolher o contato e não funciona bem no computador, e o e-mail automático, que precisa de domínio. A escolha foi o link do projeto, e o PDF ficou como cópia do cliente.

## Decisões de como construir (do cliente)
- Página nova, acessada a partir do Explorar 3D pela aba "Criar do meu jeito".
- Envio = link do projeto + WhatsApp com mensagem pronta; o conteúdo é sempre o pacote completo.
- O cliente também pode tirar foto e baixar o PDF.

## Arquitetura (proposta; os detalhes ficam com o construtor)
- `monte-seu-projeto.html`: gerada pelo build a partir de `src/partials/monte.html`. Módulo ES `assets/js/monte/*.js` com estado, geometria, planta, UI e exportação, e `assets/css/monte.css`. No menu entra como aba dentro do Explorar 3D, não como item novo do menu principal.
- **Modelo de dados** (JSON versionado, `versao: 1`):
  ```
  projeto { versao, nome?, cidade?, observacoes?, comodos: [comodo] }
  comodo  { id, nome, largura, profundidade, altura,
            obstaculos: [{ tipo: coluna|janela|porta|viga, parede: 0..3 | null, x, y, largura, profundidade, altura, elevacao }],
            moveis: [movel] }
  movel   { id, tipo: balcao|aereo|torre|guarda_roupa|gaveteiro|nicho|bancada|painel|ilha,
            parede: 0..3 | null, posicao (m, ao longo da parede ou x,z), rotacao,
            largura, altura, profundidade, elevacao, mdf, puxador, tampo?: bool,
            colunas: [{ largura (fração), frentes: [{ tipo: porta|gaveta|basculante|nicho, altura (fração), abre: esquerda|direita|cima|baixo }] }] }
  ```
  Medidas em metros, de baixo para cima. As paredes são numeradas 0 fundo, 1 direita, 2 frente, 3 esquerda.
- **Catálogo de módulos** (`src/modulos.json`; valores são decisão minha, a marcenaria revisa depois). Medidas em metros, padrão [mín–máx]:

  | Módulo | Largura | Altura | Profundidade | Elevação | Frentes padrão |
  |---|---|---|---|---|---|
  | balcão | 0,80 [0,30–1,20] | 0,87 [0,70–0,95] | 0,58 [0,45–0,65] | 0 (rodapé 0,10) | 2 portas |
  | aéreo | 0,80 [0,30–1,20] | 0,70 [0,30–0,90] | 0,35 [0,25–0,45] | 1,50 [1,30–1,90] | 2 portas |
  | torre | 0,60 [0,40–0,90] | 2,20 [1,80–2,60] | 0,58 [0,45–0,65] | 0 | portas + nicho |
  | guarda-roupa | 1,80 [0,60–3,60] | 2,40 [1,80–2,70] | 0,60 [0,50–0,65] | 0 | 1 coluna a cada 0,45–0,60 |
  | gaveteiro | 0,50 [0,30–0,90] | 0,75 [0,40–1,20] | 0,50 [0,35–0,60] | 0 | 3 gavetas |
  | nicho/prateleira | 0,60 [0,20–2,00] | 0,30 [0,15–1,00] | 0,25 [0,15–0,40] | 1,40 [0–2,40] | aberto |
  | painel | 1,80 [0,40–4,00] | 1,20 [0,40–2,70] | 0,02 [0,015–0,04] | 0,50 [0–2,00] | — |
  | ilha | 1,60 [0,80–3,00] | 0,90 [0,75–1,10] | 0,90 [0,60–1,20] | 0 | gavetas |
  | bancada/tampo | 1,20 [0,40–4,00] | 0,03 [0,02–0,06] | 0,60 [0,30–1,00] | 0,87 [0,70–1,10] | — |

  Frentes: porta 0,25–0,60 de largura e até 2,40 de altura; gaveta 0,10–0,35 de altura e até 1,00 de largura; basculante até 1,00 × 0,45. Cômodo: 1,00–15,00 por lado, pé-direito 2,20–4,00.

  Limites (ajustáveis num JSON `src/modulos.json`): porta com largura de 0,25 a 0,60 m; gaveta com altura de 0,10 a 0,35 m e largura até 1,00 m; profundidade e altura dentro da faixa de cada tipo. Os valores-limite são decisão minha: o construtor usa esses e a marcenaria revisa depois.
- **3D**: a geometria é gerada em JS a partir do modelo, com caixa, frentes e puxadores. As convenções de nomes são as mesmas do Explorar 3D, para reaproveitar a animação de porta e gaveta, a textura procedural de MDF e os puxadores. Usa OrbitControls e câmeras Frente, Cima e Perspectiva.
- **Edição**: tocar num móvel o seleciona (contorno) e abre o painel (lateral no desktop, folha inferior no celular), com campos numéricos, botões +/−, lista de colunas e frentes, e botões "trocar porta↔gaveta", "subir/descer" e "abrir para...". O arraste no chão desliza o móvel ao longo da parede, com encaixe nas paredes e nos vizinhos. Ao sobrepor outro móvel ou um obstáculo, aparece um aviso visual sem bloquear.
- **Planta 2D**: um SVG gerado do modelo, com paredes, obstáculos, retângulos dos móveis e cotas do cômodo e de cada móvel. É mostrada numa aba da tela e entra no PDF e no envio.
- **Exportação**:
  - Imagens por cômodo, renderizadas fora da tela em 1600×1000 JPEG, com as portas fechadas: frente (perspectiva a partir da parede 2), cima (ortográfica) e perspectiva 3/4.
  - Planta em SVG convertida para PNG.
  - PDF montado no navegador com jsPDF (vendorizado, carregado sob demanda): capa com o resumo e, por cômodo, a planta, as 3 imagens e a tabela de móveis.
  - "Tirar foto" baixa um PNG da vista atual.
- **Envio**:
  - `POST /api/projetos`: função Node em `api/projetos.js` com `@vercel/blob`. Recebe multipart com `projeto.json` e as imagens JPEG. Valida o esquema, os limites (até 6 cômodos, 40 móveis por cômodo, até 3 imagens por cômodo + planta, total ≤ 4 MB) e o tipo real dos arquivos (bytes iniciais). Grava em `projetos/<id>/...` no Blob e devolve `{ id, url }`. O `id` é aleatório de 128 bits (base62).
  - `GET /projeto/<id>` é reescrito para `projeto.html`, que busca `projetos/<id>/projeto.json` e mostra resumo, planta, imagens e tabela, com o botão Baixar PDF.
  - O WhatsApp abre com `wa.me/<número>?text=` + resumo + link.
- **Armazenamento** (decisão minha): um Blob público no projeto `moveistubarao`, criado por mim pela CLI; o token fica nas variáveis do Vercel. Prefixo por ambiente: `producao/` na `main` e `homo/` nas prévias.
- **Privacidade**: só se pede nome (opcional), cidade (opcional) e observações. Telefone não, porque já chega pelo WhatsApp. O conteúdo fica num Blob **público mas não listável**, e o acesso exige saber o id aleatório. Decisão minha: a apagar depois de 180 dias, com uma limpeza programada numa fase seguinte (fora deste escopo).
- **Abuso** (decisão minha): validação estrita e limite de tamanho; campo-isca (honeypot) e tempo mínimo de montagem de 20 s; limite por IP na própria função (5 envios por hora, contador em memória, melhor esforço) e regra de rate limit do Firewall do Vercel se o plano permitir. Isso basta para ir para a `main`.
- **Leitura do projeto e CSP** (decisão minha): o PDF é gerado no navegador do cliente antes do envio e sobe junto (`projeto.pdf`), então a página do projeto só mostra e linka o PDF. O JSON é lido por `GET /api/projetos/<id>` no mesmo domínio. As imagens vêm direto do Blob, então `img-src` ganha `https://*.public.blob.vercel-storage.com`. O limite de 4 MB por envio inclui o PDF.

## O que fica com o construtor
- A interação fina de arraste e encaixe, a aparência dos painéis e o layout mobile.
- A estrutura interna dos arquivos JS.
- Como montar o PDF (layout), desde que contenha tudo o que está listado acima.
- Os testes: unidades puras (modelo, limites, validação da função) com `node --test`, e QA no navegador nos tamanhos 1366 e 390.
