# Móveis Planejados Tubarão

Site de portfólio da marcenaria Móveis Planejados Tubarão (Tubarão - SC).

**No ar:** https://moveistubarao.vercel.app

## Como o projeto é organizado

```
src/site.json            dados do site: contatos, ambientes e lista de fotos
scripts/build.py         gera os .html da raiz a partir de src/site.json
scripts/otimizar_fotos.py converte fotos novas para WebP (1600px e 800px)
assets/css/site.css      estilos de todas as páginas
assets/js/site.js        menu mobile, visualizador de fotos, formulário de orçamento
assets/fonts/            fontes Bona Nova SC e Itim (servidas pelo próprio site)
assets/img/<ambiente>/   fotos otimizadas
*.html, sitemap.xml, robots.txt, site.webmanifest   gerados — não edite à mão
vercel.json              redirecionamentos, cache e cabeçalhos de segurança (CSP)
```

## Tarefas comuns

Requer Python 3 e Pillow (`pip install pillow`).

**Adicionar fotos a um ambiente**

```bash
python scripts/otimizar_fotos.py "C:/caminho/das/fotos" cozinhas
# acrescente os nomes (sem extensão) em "fotos" do ambiente, em src/site.json
python scripts/build.py
```

**Trocar padrões de MDF ou puxadores do simulador:** edite `src/acabamentos.json` (nome, marca, cores aproximadas) e rode `python scripts/build.py`.

**Mudar telefone, e-mail ou endereço:** edite `src/site.json` e rode `python scripts/build.py`.

**Ver localmente:** abra `index.html` no navegador.

## Publicação

O projeto está ligado ao Vercel: cada push na `main` publica o site automaticamente.
O GitHub Actions confere se as páginas foram geradas, se o HTML é válido, se nenhum link ou imagem está quebrado
e roda o Lighthouse (desempenho, acessibilidade, SEO).

CSS e JS são versionados pelo conteúdo (`site.css?v=<hash>`) e ficam em cache por 1 ano:
sempre rode `python scripts/build.py` depois de editá-los, para o endereço mudar.

A capa de cada ambiente na home é a primeira foto da lista, ou o campo `capa` em `src/site.json`.
