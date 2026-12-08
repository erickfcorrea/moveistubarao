# Móveis Planejados Tubarão

Site de portfólio da marcenaria Móveis Planejados Tubarão (Tubarão - SC).

**No ar:** https://moveistubarao.vercel.app

## Como o projeto é organizado

```
src/site.json            dados do site: contatos, ambientes e lista de fotos
scripts/build.py         gera os .html da raiz a partir de src/site.json
scripts/otimizar_fotos.py converte fotos novas para WebP (1600px e 800px)
assets/css/site.css      estilos de todas as páginas
assets/js/site.js        menu mobile, visualizador de fotos
assets/img/<ambiente>/   fotos otimizadas
*.html, sitemap.xml, robots.txt   gerados — não edite à mão
vercel.json              redirecionamentos e cabeçalhos de cache
```

## Tarefas comuns

Requer Python 3 e Pillow (`pip install pillow`).

**Adicionar fotos a um ambiente**

```bash
python scripts/otimizar_fotos.py "C:/caminho/das/fotos" cozinhas
# acrescente os nomes (sem extensão) em "fotos" do ambiente, em src/site.json
python scripts/build.py
```

**Mudar telefone, e-mail ou endereço:** edite `src/site.json` e rode `python scripts/build.py`.

**Ver localmente:** abra `index.html` no navegador.

## Publicação

O projeto está ligado ao Vercel: cada push na `main` publica o site automaticamente.
O GitHub Actions confere se as páginas foram geradas e se nenhum link ou imagem está quebrado.
