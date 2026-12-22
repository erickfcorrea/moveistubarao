# Móveis Planejados Tubarão

Site de portfólio da marcenaria Móveis Planejados Tubarão (Tubarão - SC).

**No ar:** https://moveistubarao.vercel.app

## Como o projeto é organizado

O site é gerado pelo [Astro](https://astro.build) no build do Vercel (`npm run build` → `dist/`). Nenhum HTML gerado fica no git.

```
src/dados/site.json        contatos, ambientes e lista de fotos
src/dados/descricoes.json  descrição de cada foto (leitor de tela e Google Imagens)
src/dados/*.json           acabamentos do simulador, catálogo do editor, estilos do quiz
src/pages/                 páginas (cada ambiente sai de [ambiente].astro)
src/components/, layouts/  menu, rodapé, galeria, formulário, cabeça da página
src/partials/              blocos de HTML do hero, simulador, quiz, 3D e editor
src/lib/                   dados compartilhados e versões derivadas das fotos
public/assets/             CSS, JS, fontes, imagens e modelos 3D (servidos como estão)
api/                       funções do Vercel (orçamento por e-mail, projetos do editor)
vercel.json                build, redirecionamentos, cache e cabeçalhos de segurança
```

## Tarefas comuns

Requer Node 22 (`npm install` uma vez).

**Ver localmente:** `npm run dev` (ou `npm run build` e `python scripts/servir.py dist 8000`, que usa a mesma CSP do Vercel).

**Adicionar fotos a um ambiente**

```bash
python scripts/otimizar_fotos.py "C:/caminho/das/fotos" cozinhas   # requer Python 3 + Pillow
# acrescente os nomes (sem extensão) em "fotos" do ambiente, em src/dados/site.json
npm run imagens   # gera miniaturas de 480 px e a imagem de compartilhamento
```

**Trocar padrões de MDF ou puxadores do simulador:** edite `src/dados/acabamentos.json`.

**Mudar telefone, e-mail ou endereço:** edite `src/dados/site.json`.

## Monte seu projeto (editor 3D)

Página `monte-seu-projeto.html`. O visitante cria cômodos com as medidas dele, coloca móveis, edita portas e gavetas, baixa foto/PDF e envia para a marcenaria.

- **Catálogo de móveis e limites de medidas:** `src/dados/modulos.json` (padrão, mínimo e máximo de cada tipo). 
- **Modelos prontos:** `src/dados/modelos-monte/*.json`.
- **Código:** `public/assets/js/monte/` (modelo, planta, geometria 3D, cena, interface, exportação).
- **Envio:** `api/projetos.js` guarda o pacote (imagens, planta e PDF) no Vercel Blob **privado** `moveistubarao-projetos`, em `producao/projetos/<id>/` (site oficial) ou `homo/projetos/<id>/` (prévias). O cliente manda pelo WhatsApp o link `/projeto/<id>`, que mostra planta, imagens, lista de móveis e o PDF.
- **Apagar projetos antigos:** os envios não expiram sozinhos; de tempos em tempos apague os antigos (principalmente `homo/`, que são testes): no painel do Vercel → Storage → `moveistubarao-projetos`, ou `vercel blob list` / `vercel blob del <url>`.
- **Testes:** `npm test` (rodam também no GitHub a cada envio).

## Publicação

O projeto está ligado ao Vercel: cada push na `main` publica o site automaticamente.
O GitHub Actions roda os testes, gera o site, confere HTML, links e imagens, testa celular (320/390 px),
alvos de toque, acessibilidade (axe) e a CSP, e roda o Lighthouse.

CSS e JS são versionados pelo conteúdo (`site.css?v=<hash>`) e ficam em cache por 1 ano:
o hash é calculado no build, então o endereço muda sozinho quando o arquivo muda.

A capa de cada ambiente na home é a primeira foto da lista, ou o campo `capa` em `src/dados/site.json`. As fotos em destaque da home são as três seguintes de cada ambiente.

Cada foto tem endereço próprio (`cozinhas.html#foto-21`): é o link que vai na mensagem do WhatsApp quando o cliente toca em "Quero um assim".
