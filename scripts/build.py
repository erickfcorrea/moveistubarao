"""Gera as páginas HTML do site a partir de src/site.json.

Uso:
    python scripts/build.py          # gera os arquivos
    python scripts/build.py --check  # só confere se estão atualizados (usado no CI)

Menu, rodapé e cabeçalho ficam aqui uma única vez; as fotos e os contatos
ficam em src/site.json. Não edite os .html da raiz à mão: edite os dados e rode o script.
"""
import hashlib
import json
import sys
from html import escape
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
IMG = "assets/img"
DADOS = json.loads((RAIZ / "src" / "site.json").read_text(encoding="utf-8"))
C = DADOS["contato"]


def versao(caminho: str) -> str:
    """Endereço com hash do conteúdo: o arquivo muda -> o endereço muda -> o navegador baixa de novo."""
    # normaliza CRLF -> LF: o hash precisa ser igual no Windows e no Linux (CI)
    h = hashlib.sha256((RAIZ / caminho).read_bytes().replace(b"\r\n", b"\n")).hexdigest()[:10]
    return f"{caminho}?v={h}"


# ---------- ícones (SVG inline) ----------
def _svg(corpo: str, preenchido: bool = False) -> str:
    estilo = ('fill="currentColor"' if preenchido else
              'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"')
    return f'<svg viewBox="0 0 24 24" {estilo} aria-hidden="true">{corpo}</svg>'


ICONE = {
    "email": _svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
    "telefone": _svg('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
    "local": _svg('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    "instagram": _svg('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/>'),
    "facebook": _svg('<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8.5a.5.5 0 0 1 .5-.5z"/>'),
    "whatsapp": _svg('<path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.98L2 22l5.17-1.5A9.95 9.95 0 1 0 12.04 2zm0 18.13a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3.07.9.92-2.99-.2-.31a8.2 8.2 0 1 1 6.85 3.73zm4.5-6.14c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.55.12-.17.25-.64.8-.78.97-.14.16-.29.18-.53.06a6.7 6.7 0 0 1-3.34-2.92c-.25-.43.25-.4.72-1.34.08-.16.04-.3-.02-.42-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47a.9.9 0 0 0-.65.3 2.74 2.74 0 0 0-.86 2.04 4.76 4.76 0 0 0 1 2.53 10.9 10.9 0 0 0 4.17 3.68c1.55.67 2.16.73 2.93.61.47-.07 1.46-.6 1.66-1.17.2-.58.2-1.07.15-1.17-.06-.1-.22-.16-.47-.28z"/>', True),
}


# ---------- partes ----------
def miniatura(caminho: str) -> str:
    """Versão de 480px para as miniaturas no celular (mosaico em 2 colunas). Devolve o trecho do srcset."""
    origem = RAIZ / IMG / f"{caminho}-800.webp"
    alvo = RAIZ / IMG / f"{caminho}-480.webp"
    if not origem.exists() or Image.open(RAIZ / IMG / f"{caminho}.webp").size[0] <= 600:
        alvo.unlink(missing_ok=True)
        return ""
    if not alvo.exists() or alvo.stat().st_mtime < origem.stat().st_mtime:
        im = Image.open(origem).convert("RGB")
        im.thumbnail((480, 480 * 4), Image.LANCZOS)
        im.save(alvo, "WEBP", quality=78, method=6)
    return f"{IMG}/{caminho}-480.webp {Image.open(alvo).size[0]}w, "


def recorte_retrato(caminho: str) -> str:
    """Recorte central 3:5 da foto (o mesmo miolo que o object-fit: cover mostra no celular).
    Fica muito menor que a versão de 1600px e mantém o desenho do hero alinhado à foto."""
    origem = RAIZ / IMG / f"{caminho}.webp"
    alvo = RAIZ / IMG / f"{caminho}-retrato.webp"
    if not alvo.exists() or alvo.stat().st_mtime < origem.stat().st_mtime:
        im = Image.open(origem).convert("RGB")
        w, h = im.size
        rw = round(h * 3 / 5)
        x0 = (w - rw) // 2
        im.crop((x0, 0, x0 + rw, h)).save(alvo, "WEBP", quality=80, method=6)
    return f"{IMG}/{caminho}-retrato.webp"


def foto(caminho: str, alt: str, i: int, classe: str = "", prioridade: bool = False) -> str:
    """<img> responsivo com srcset 800/1600 e dimensões reais (evita a página 'pular')."""
    grande = f"{IMG}/{caminho}.webp"
    w, h = Image.open(RAIZ / grande).size
    carregar = 'fetchpriority="high"' if prioridade else ('loading="eager"' if i < 3 else 'loading="lazy"')
    # banner: no celular a foto é recortada (cover) e ampliada, então pede a versão grande
    sizes = "100vw" if prioridade else "(max-width: 1000px) 50vw, 33vw"
    cls = f' class="{classe}"' if classe else ""
    w8 = Image.open(RAIZ / IMG / f"{caminho}-800.webp").size[0]
    medio = f"{IMG}/{caminho}-800.webp {w8}w, " if w8 < w else ""
    img = (f'<img{cls} src="{grande}" srcset="{miniatura(caminho)}{medio}{grande} {w}w" sizes="{sizes}" '
           f'width="{w}" height="{h}" alt="{escape(alt)}" {carregar} decoding="async">')
    if not prioridade:
        return img
    # banner: no celular usa o recorte em retrato (bem mais leve que a versão grande)
    return f'<picture><source media="(max-width: 760px)" srcset="{recorte_retrato(caminho)}">{img}</picture>'


# ---------- módulos (cada recurso tem seu parcial HTML, CSS e JS) ----------
PARCIAIS = RAIZ / "src" / "partials"


def parcial(nome: str, **campos: str) -> str:
    """Lê src/partials/<nome>.html e troca os marcadores {{CHAVE}} pelos valores dados."""
    arq = PARCIAIS / f"{nome}.html"
    if not arq.exists():
        return ""
    texto = arq.read_text(encoding="utf-8")
    for chave, valor in {**MARCADORES_GLOBAIS(), **campos}.items():
        texto = texto.replace("{{" + chave + "}}", valor)
    return texto


def MARCADORES_GLOBAIS() -> dict[str, str]:
    return {"WHATSAPP_NUMERO": C["telefone_link"].lstrip("+"), "WHATSAPP_URL": C["whatsapp"],
            "INSTAGRAM_URL": C["instagram"], "TELEFONE": C["telefone"],
            "SITE_URL": DADOS["url"], "SITE_NOME": escape(DADOS["nome"])}


MODULOS_ES = {"explorar3d", "monte", "projeto"}  # JS carregado como <script type="module"> (usa imports do Three.js)


def recursos(*modulos: str) -> str:
    """<link>/<script> versionados para os módulos que existirem em assets/css|js/<nome>."""
    tags = []
    for m in modulos:
        if (RAIZ / f"assets/css/{m}.css").exists():
            tags.append(f'    <link rel="stylesheet" href="{versao(f"assets/css/{m}.css")}">')
        if (RAIZ / f"assets/js/{m}.js").exists():
            tipo = ' type="module"' if m in MODULOS_ES else " defer"
            tags.append(f'    <script{tipo} src="{versao(f"assets/js/{m}.js")}"></script>')
    return "\n".join(tags) + ("\n" if tags else "")


DESCRICOES = json.loads((RAIZ / "src" / "descricoes.json").read_text(encoding="utf-8"))


def descricao_foto(a: dict, i: int, nome: str) -> str:
    """Texto alternativo da foto: a descrição escrita para ela, ou o nome do ambiente com o número."""
    return DESCRICOES.get(f'{a["pasta"]}/{nome}', f'{a["alt"]} {i + 1}')


def dados_fotos() -> str:
    """assets/data/fotos.json: catálogo de fotos para o quiz e a galeria (estilos vêm de src/estilos.json)."""
    estilos_arq = RAIZ / "src" / "estilos.json"
    estilos = json.loads(estilos_arq.read_text(encoding="utf-8")) if estilos_arq.exists() else {}
    fotos = []
    for a in DADOS["ambientes"]:
        for i, n in enumerate(a["fotos"]):
            c = f'{a["pasta"]}/{n}'
            fotos.append({"id": c, "ambiente": a["pasta"], "nome_ambiente": a["menu"], "pagina": a["arquivo"],
                          "src": f"{IMG}/{c}.webp", "src800": f"{IMG}/{c}-800.webp",
                          "alt": descricao_foto(a, i, n), "cor": cor_media(c), "estilos": estilos.get(c, [])})
    return json.dumps(fotos, ensure_ascii=False, indent=1) + "\n"


def simulador_campos() -> dict[str, str]:
    """Padrões SVG e opções do simulador gerados de src/acabamentos.json (catálogo real Guararapes/Duratex)."""
    ac = json.loads((RAIZ / "src" / "acabamentos.json").read_text(encoding="utf-8"))
    ind = " " * 28
    padroes, mdf, pux = [], [], []
    for i, m in enumerate(ac["mdf"]):
        if m["tipo"] == "madeirado":
            corpo = (f'<rect width="600" height="400" fill="{m["base"]}"/>'
                     f'<rect width="600" height="400" fill="{m["veio"]}" filter="url(#sim-grain)"/>'
                     f'<rect width="600" height="400" fill="{m["veio"]}" filter="url(#sim-grain-fine)" opacity=".35"/>')
        else:
            corpo = (f'<rect width="600" height="400" fill="{m["base"]}"/>'
                     f'<rect width="600" height="400" fill="#000" filter="url(#sim-grain-fine)" opacity=".06"/>')
        padroes.append(f'{ind}<pattern id="sim-m-{m["id"]}" patternUnits="userSpaceOnUse" width="600" height="400">{corpo}</pattern>')
        marcado = " checked" if i == 0 else ""
        nome = escape(m["nome"])
        mdf.append(f'{ind}<label class="sim-chip sim-swatch"><input type="radio" name="sim-madeira" value="{m["id"]}" '
                   f'data-nome="{nome} ({escape(m["marca"])})"{marcado}><svg viewBox="0 0 40 40" aria-hidden="true">'
                   f'<rect width="40" height="40" fill="url(#sim-m-{m["id"]})"/></svg><span>{nome}<small>{escape(m["marca"])}</small></span></label>')
    for i, x in enumerate(ac["puxadores"]):
        marcado = " checked" if i == 0 else ""
        pux.append(f'{ind}<label class="sim-chip sim-chip-text"><input type="radio" name="sim-puxador" value="{x["id"]}" '
                   f'data-nome="{escape(x["frase"])}"{marcado}><span>{escape(x["nome"])}</span></label>')
    return {"SIM_PADROES": "\n".join(padroes), "SIM_MDF": "\n".join(mdf), "SIM_PUXADORES": "\n".join(pux)}


def converter_render_3d() -> None:
    """assets/img/3d/cozinha-render.png (gerado pelo Blender) -> .webp e -800.webp, se o PNG for mais novo."""
    for png in sorted((RAIZ / IMG / "3d").glob("*-render.png")):
        alvo = png.with_suffix(".webp")
        if alvo.exists() and alvo.stat().st_mtime >= png.stat().st_mtime:
            continue
        im = Image.open(png).convert("RGB")
        im.save(alvo, "WEBP", quality=82, method=6)
        pequena = im.copy()
        pequena.thumbnail((800, 800), Image.LANCZOS)
        pequena.save(png.with_name(png.stem + "-800.webp"), "WEBP", quality=80, method=6)


def teaser_3d() -> str:
    if not (RAIZ / IMG / "3d" / "cozinha-render.webp").exists():
        return ""
    return f'''
        <section class="teaser-3d" aria-labelledby="teaser-3d-titulo">
            <a class="teaser-3d-link" href="explorar-3d.html">
                {foto("3d/cozinha-render", "Cozinha planejada renderizada em 3D", 9)}
                <span class="teaser-3d-texto">
                    <span class="teaser-3d-titulo" id="teaser-3d-titulo">Entre na cozinha em 3D</span>
                    <span class="teaser-3d-sub">Gire, ande pelo ambiente, abra portas e gavetas e troque o MDF.</span>
                    <span class="btn btn-primary">Explorar em 3D</span>
                </span>
            </a>
            <a class="teaser-criar" href="monte-seu-projeto.html">
                <span><strong>Ou monte o seu, com as medidas da sua casa.</strong> Coloque os móveis, escolha portas, gavetas e cores e envie para orçar.</span>
                <span class="btn btn-primary">Criar do meu jeito</span>
            </a>
        </section>
'''


ORDEM_3D = ["cozinha", "sala", "quarto", "banheiro", "lavanderia", "area_gourmet"]


def pagina_explorar3d() -> str:
    descricao = f'Explore em 3D uma cozinha planejada da {DADOS["nome"]}: abra portas e gavetas e troque os acabamentos.'
    extra = recursos("explorar3d")
    return cabeca(f'Explorar em 3D - {DADOS["nome"]}', descricao, "explorar-3d.html", extra, og="3d/cozinha-render") + menu() + f'''

    <main id="conteudo" class="pagina-3d">
{parcial("explorar3d", AMBIENTES_3D=",".join(a for a in ORDEM_3D if (RAIZ / "assets/3d" / f"{a}.glb").exists()))}
    </main>

''' + rodape()


def pagina_projeto3d() -> str:
    descricao = f'Veja ambientes planejados em 3D ou monte o seu com as medidas da sua casa, e envie para a {DADOS["nome"]} orçar.'
    return cabeca(f'Seu projeto em 3D - {DADOS["nome"]}', descricao, "projeto-3d.html", og="3d/cozinha-render") + menu() + f'''

    <main id="conteudo" class="hub-3d">
        <header class="hub-3d-topo">
            <h1>Seu projeto em 3D</h1>
            <p>Escolha como quer começar.</p>
        </header>
        <div class="hub-3d-opcoes">
            <a class="hub-3d-card" href="explorar-3d.html">
                {foto("3d/cozinha-render", "", 0, prioridade=True)}
                <span class="hub-3d-texto">
                    <strong>Explorar ambientes prontos</strong>
                    <span>Entre em cozinha, sala, quarto, banheiro, lavanderia e área gourmet. Abra portas e gavetas e troque o MDF.</span>
                    <span class="btn btn-primary">Explorar</span>
                </span>
            </a>
            <a class="hub-3d-card" href="monte-seu-projeto.html">
                {foto("3d/quarto-render", "", 1)}
                <span class="hub-3d-texto">
                    <strong>Criar do meu jeito</strong>
                    <span>Coloque as medidas da sua casa, monte os móveis, escolha portas, gavetas e cores e envie para orçar.</span>
                    <span class="btn btn-primary">Começar</span>
                </span>
            </a>
        </div>
    </main>

''' + rodape()


def pagina_monte() -> str:
    descricao = f'Monte o seu ambiente com as medidas da sua casa: cômodos, móveis planejados, portas, gavetas e acabamentos, e envie para a {DADOS["nome"]} orçar.'
    extra = f'    <link rel="stylesheet" href="{versao("assets/css/explorar3d.css")}">\n' + recursos("monte")
    return cabeca(f'Monte seu projeto - {DADOS["nome"]}', descricao, "monte-seu-projeto.html", extra, og="3d/cozinha-render") + menu() + f'''

    <main id="conteudo" class="pagina-3d">
{parcial("monte")}
    </main>

''' + rodape()


def pagina_projeto() -> str:
    """Página do projeto enviado: /projeto/<id> é reescrito para cá (vercel.json); não entra no sitemap."""
    descricao = f'Projeto montado no site da {DADOS["nome"]}.'
    return cabeca(f'Projeto - {DADOS["nome"]}', descricao, "projeto.html", recursos("projeto")).replace(
        "<head>", '<head>\n    <base href="/">\n    <meta name="robots" content="noindex">', 1) + menu() + f'''

    <main id="conteudo">
{parcial("projeto")}
    </main>

''' + rodape()


def cor_media(caminho: str) -> str:
    """Cor média da foto, usada como fundo enquanto a imagem carrega."""
    r, g, b = Image.open(RAIZ / f"{IMG}/{caminho}-800.webp").convert("RGB").resize((1, 1), Image.BOX).getpixel((0, 0))
    return f"#{r:02x}{g:02x}{b:02x}"


def json_ld(dados: dict) -> str:
    return json.dumps(dados, ensure_ascii=False).replace("</", "<\\/")


def trilha(a: dict) -> str:
    """BreadcrumbList: Início > Ambiente (aparece assim nos resultados do Google)."""
    return json_ld({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Início", "item": DADOS["url"] + "/"},
            {"@type": "ListItem", "position": 2, "name": a["menu"], "item": f'{DADOS["url"]}/{a["arquivo"]}'},
        ],
    })


def dados_estruturados() -> str:
    """Schema.org de empresa local: ajuda o site a aparecer em buscas como 'móveis planejados Tubarão'."""
    e = DADOS["empresa"]
    dados = {
        "@context": "https://schema.org",
        "@type": "FurnitureStore",
        "name": DADOS["nome"],
        "description": DADOS["descricao"],
        "url": DADOS["url"] + "/",
        "image": f'{DADOS["url"]}/{IMG}/marca/og.jpg',
        "logo": f'{DADOS["url"]}/{IMG}/marca/logo.png',
        "telephone": C["telefone_link"],
        "email": C["email"],
        "address": {"@type": "PostalAddress", **e["endereco"], "addressCountry": "BR"},
        "geo": {"@type": "GeoCoordinates", **e["geo"]},
        "areaServed": e["area_atendida"],
        "hasMap": C["mapa"],
        "sameAs": [C["instagram"], C["facebook"]],
    }
    return json_ld(dados)


def chamada_contato(titulo: str, texto: str) -> str:
    """Faixa no fim das galerias: orçamento + Instagram."""
    return f'''
    <section class="cta" aria-labelledby="cta-titulo">
        <div class="cta-inner">
            <div>
                <h2 id="cta-titulo">{escape(titulo)}</h2>
                <p>{escape(texto)}</p>
            </div>
            <div class="cta-actions">
                <a class="btn btn-primary" href="index.html#orcamento">Pedir orçamento</a>
                <a class="btn btn-outline" href="{C["instagram"]}" target="_blank" rel="noopener">{ICONE["instagram"]}Mais projetos no Instagram</a>
            </div>
        </div>
    </section>
'''


def formulario_orcamento() -> str:
    """Formulário que envia o pedido por e-mail (api/orcamento) e oferece o WhatsApp como alternativa."""
    opcoes = "\n".join(f'                        <option>{escape(a["menu"])}</option>' for a in DADOS["ambientes"])
    return f'''
    <section class="quote" id="orcamento" aria-labelledby="orcamento-titulo">
        <div class="quote-inner">
            <div class="quote-intro">
                <h2 id="orcamento-titulo">Peça seu orçamento</h2>
                <p>Conte o que você precisa. O pedido chega direto para a nossa equipe e respondemos pelo WhatsApp ou por e-mail.</p>
                <p class="quote-alt">Prefere ligar? <a href="tel:{C["telefone_link"]}">{C["telefone"]}</a></p>
            </div>
            <form class="quote-form" action="/api/orcamento" method="post" data-whatsapp="{C["telefone_link"].lstrip("+")}" novalidate>
                <div class="field">
                    <label for="f-nome">Seu nome</label>
                    <input id="f-nome" type="text" name="nome" autocomplete="name" maxlength="80" required aria-describedby="f-nome-erro">
                    <p class="field-error" id="f-nome-erro" role="alert" hidden>Informe seu nome.</p>
                </div>
                <div class="field">
                    <label for="f-telefone">WhatsApp ou telefone</label>
                    <input id="f-telefone" type="tel" name="telefone" autocomplete="tel" inputmode="tel" maxlength="30" placeholder="(48) 99999-9999" required aria-describedby="f-telefone-erro">
                    <p class="field-error" id="f-telefone-erro" role="alert" hidden>Informe um número com DDD.</p>
                </div>
                <div class="field">
                    <label for="f-email">E-mail <span class="optional">(opcional)</span></label>
                    <input id="f-email" type="email" name="email" autocomplete="email" maxlength="120" aria-describedby="f-email-erro">
                    <p class="field-error" id="f-email-erro" role="alert" hidden>Confira o e-mail.</p>
                </div>
                <div class="field">
                    <label for="f-ambiente">Ambiente</label>
                    <select id="f-ambiente" name="ambiente">
{opcoes}
                        <option>Outro / mais de um</option>
                    </select>
                </div>
                <div class="field field-wide">
                    <label for="f-cidade">Cidade e bairro <span class="optional">(opcional)</span></label>
                    <input id="f-cidade" type="text" name="cidade" autocomplete="address-level2" maxlength="80">
                </div>
                <div class="field field-wide">
                    <label for="f-mensagem">O que você imagina? <span class="optional">(opcional)</span></label>
                    <textarea id="f-mensagem" name="mensagem" rows="4" maxlength="2000" placeholder="Medidas aproximadas, cores, prazo…"></textarea>
                </div>
                <div class="field-oculto" aria-hidden="true"><label for="f-site">Não preencha</label><input id="f-site" type="text" name="site" tabindex="-1" autocomplete="off"></div>
                <div class="quote-acoes field-wide">
                    <button class="btn btn-primary" type="submit">{ICONE["email"]}Enviar pedido</button>
                    <button class="quote-whats" type="button">{ICONE["whatsapp"]}Prefiro pelo WhatsApp</button>
                </div>
                <p class="quote-status field-wide" role="status" aria-live="polite" hidden></p>
            </form>
        </div>
    </section>
'''


def imagem_og(caminho: str | None) -> str:
    """Imagem 1200x630 (JPG, que o WhatsApp e o Facebook leem bem) recortada de uma foto do site."""
    if not caminho:
        return f"{IMG}/marca/og.jpg"
    origem = RAIZ / IMG / f"{caminho}.webp"
    alvo = RAIZ / IMG / "og" / f"{caminho.replace('/', '-')}.jpg"
    if not alvo.exists() or alvo.stat().st_mtime < origem.stat().st_mtime:
        alvo.parent.mkdir(exist_ok=True)
        im = Image.open(origem).convert("RGB")
        w, h = im.size
        if w / h > 1200 / 630:
            nw = round(h * 1200 / 630); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
        else:
            nh = round(w * 630 / 1200); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
        im.resize((1200, 630), Image.LANCZOS).save(alvo, "JPEG", quality=82, optimize=True, progressive=True)
    return f"{IMG}/og/{caminho.replace('/', '-')}.jpg"


def cabeca(titulo: str, descricao: str, arquivo: str, extra: str = "", og: str | None = None) -> str:
    url = f'{DADOS["url"]}/{"" if arquivo == "index.html" else arquivo}'
    return f'''<!DOCTYPE html>
<html lang="pt-br">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{escape(titulo)}</title>
    <meta name="description" content="{escape(descricao)}">
    <link rel="canonical" href="{url}">
    <meta name="theme-color" content="#1f2d3a">
    <meta property="og:type" content="website">
    <meta property="og:locale" content="pt_BR">
    <meta property="og:site_name" content="{escape(DADOS["nome"])}">
    <meta property="og:title" content="{escape(titulo)}">
    <meta property="og:description" content="{escape(descricao)}">
    <meta property="og:url" content="{url}">
    <meta property="og:image" content="{DADOS["url"]}/{imagem_og(og)}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="icon" type="image/png" sizes="192x192" href="{IMG}/marca/icone-192.png">
    <link rel="apple-touch-icon" href="{IMG}/marca/icone-180.png">
    <link rel="manifest" href="site.webmanifest">
    <link rel="preload" href="assets/fonts/bona-nova-sc-400.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="assets/fonts/bona-nova-sc-700.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="{versao("assets/css/site.css")}">
{recursos("galeria")}{extra}    <script type="application/ld+json">{dados_estruturados()}</script>
</head>
<body>
'''


def menu() -> str:
    seta = '<svg class="nav-seta" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    ambientes = "\n".join(f'                        <a href="{a["arquivo"]}">{a["menu"]}</a>' for a in DADOS["ambientes"])
    return f'''    <a class="skip-link" href="#conteudo">Pular para o conteúdo</a>
    <nav class="navbar" aria-label="Principal">
        <div class="nav-container">
            <a href="index.html" class="logo-link" aria-label="{DADOS["nome"]}, página inicial">
                <img src="{IMG}/marca/logo-nav.webp" alt="{DADOS["nome"]}" class="nav-logo" width="396" height="200">
            </a>
            <button class="mobile-menu-toggle" type="button" aria-label="Abrir menu" aria-expanded="false" aria-controls="menu"><span></span><span></span><span></span></button>
            <div class="nav-links" id="menu">
                <a href="index.html">Início</a>
                <div class="nav-grupo">
                    <span class="nav-grupo-rotulo" aria-hidden="true">Projetos</span>
                    <button class="nav-grupo-btn" type="button" aria-expanded="false" aria-controls="menu-projetos">Projetos {seta}</button>
                    <div class="nav-sub" id="menu-projetos">
{ambientes}
                    </div>
                </div>
                <a href="projeto-3d.html" data-tambem="explorar-3d.html monte-seu-projeto.html">Projeto 3D</a>
                <a class="nav-cta" href="index.html#orcamento">{ICONE["whatsapp"]}Orçamento</a>
            </div>
        </div>
    </nav>'''


def rodape() -> str:
    externo = 'target="_blank" rel="noopener"'
    ambientes = "\n".join(f'                    <li><a href="{a["arquivo"]}">{a["menu"]}</a></li>' for a in DADOS["ambientes"])
    return f'''    <footer class="footer">
        <div class="footer-container">
            <div class="footer-marca">
                <a href="index.html" class="footer-logo" aria-label="{DADOS["nome"]}, página inicial">
                    <img src="{IMG}/marca/logo-nav.webp" alt="{DADOS["nome"]}" width="396" height="200" loading="lazy">
                </a>
                <p class="footer-sobre">Móveis planejados sob medida em Tubarão e região: do projeto à montagem.</p>
                <a class="btn btn-primary footer-cta" href="{C["whatsapp"]}" {externo}>{ICONE["whatsapp"]}Pedir orçamento</a>
            </div>

            <nav class="footer-col" aria-label="Projetos">
                <h2 class="footer-titulo">Projetos</h2>
                <ul>
{ambientes}
                    <li><a href="projeto-3d.html">Projeto 3D</a></li>
                </ul>
            </nav>

            <div class="footer-col">
                <h2 class="footer-titulo">Contato</h2>
                <address class="footer-contact">
                    <div class="contact-item">{ICONE["telefone"]}<a href="tel:{C["telefone_link"]}">{C["telefone"]}</a></div>
                    <div class="contact-item">{ICONE["email"]}<a href="mailto:{C["email"]}">{C["email"]}</a></div>
                    <div class="contact-item">{ICONE["local"]}<a href="{escape(C["mapa"])}" {externo}>{C["endereco"]}</a></div>
                </address>
                <div class="footer-social">
                    <a href="{C["instagram"]}" {externo} aria-label="Instagram">{ICONE["instagram"]}</a>
                    <a href="{C["facebook"]}" {externo} aria-label="Facebook">{ICONE["facebook"]}</a>
                    <a href="{C["whatsapp"]}" {externo} aria-label="WhatsApp">{ICONE["whatsapp"]}</a>
                </div>
            </div>
{mapa_rodape()}        </div>

        <div class="footer-bottom">
            <p>&copy; <span data-year>2025</span> {DADOS["nome"]}. Todos os direitos reservados.</p>
            <p>Desenvolvido por {DADOS["desenvolvedor"]}</p>
        </div>
        <a class="whatsapp-float" href="{C["whatsapp"]}" {externo} aria-label="Conversar no WhatsApp">{ICONE["whatsapp"]}</a>
    </footer>

    <script src="{versao("assets/js/site.js")}" defer></script>
    <script defer src="/_vercel/insights/script.js"></script>
</body>
</html>
'''


def galeria(fotos: list[tuple[str, str]]) -> str:
    itens = []
    for i, (caminho, alt) in enumerate(fotos):
        amb = caminho.split("/")[0]
        itens.append(f'''            <button class="gallery-item" type="button" data-ambiente="{amb}" style="--ph:{cor_media(caminho)}" aria-label="Ampliar foto {i + 1}: {escape(alt)}">
                {foto(caminho, alt, i)}
            </button>''')
    return "\n".join(itens)


def cartao_ambiente(a: dict, i: int) -> str:
    capa = a.get("capa", a["fotos"][0])
    caminho = f'{a["pasta"]}/{capa}'
    n = len(a["fotos"])
    return f'''                <li>
                    <a class="room-card" href="{a["arquivo"]}" style="--ph:{cor_media(caminho)}">
                        {foto(caminho, "", i)}
                        <span class="room-card-text"><span class="room-card-name">{escape(a["menu"])}</span><span class="room-card-count">{n} {"foto" if n == 1 else "fotos"}</span></span>
                    </a>
                </li>'''


def navegacao_ambientes(a: dict) -> str:
    """Links para o ambiente anterior e o próximo no fim de cada galeria."""
    amb = DADOS["ambientes"]
    i = amb.index(a)
    ant, prox = amb[i - 1], amb[(i + 1) % len(amb)]
    return f'''
    <nav class="room-nav" aria-label="Outros ambientes">
        <a class="room-nav-link" href="{ant["arquivo"]}" rel="prev"><span class="room-nav-dir">Anterior</span><span class="room-nav-name">{escape(ant["menu"])}</span></a>
        <a class="room-nav-link room-nav-next" href="{prox["arquivo"]}" rel="next"><span class="room-nav-dir">Próximo</span><span class="room-nav-name">{escape(prox["menu"])}</span></a>
    </nav>
'''


# ---------- páginas ----------
def mapa_rodape() -> str:
    from urllib.parse import quote
    embed = "https://www.google.com/maps?q=" + quote(C["endereco"]) + "&t=k&z=17&output=embed"
    return f'''            <div class="footer-col footer-mapa">
                <h2 class="footer-titulo">Onde estamos</h2>
                <div class="mapa-quadro" data-mapa="{escape(embed)}">
                    <img src="{IMG}/marca/mapa-640.webp" alt="Mapa com a localização da marcenaria em São Martinho, Tubarão - SC" width="640" height="341" loading="lazy" decoding="async">
                    <small class="mapa-credito">© OpenStreetMap</small>
                </div>
                <a class="footer-rota" href="{escape(C["mapa"])}" target="_blank" rel="noopener">Como chegar →</a>
            </div>
'''


def pagina_inicial() -> str:
    h = DADOS["home"]
    cartoes = "\n".join(cartao_ambiente(a, i) for i, a in enumerate(DADOS["ambientes"]))
    fotos = [(f["foto"], f["alt"]) for f in h["fotos"]]
    b = f'{IMG}/{h["banner"]}'
    preload = (f'    <link rel="preload" as="image" href="{recorte_retrato(h["banner"])}" media="(max-width: 760px)" fetchpriority="high">\n'
               f'    <link rel="preload" as="image" href="{b}.webp" imagesrcset="{b}-800.webp 800w, {b}.webp 1600w" '
               f'imagesizes="100vw" media="(min-width: 761px)" fetchpriority="high">\n') + recursos("hero", "simulador", "quiz")
    # destaques: 3 fotos de cada ambiente, para o mosaico com filtros
    destaques = [(f'{a["pasta"]}/{n}', f'{a["alt"]} {i + 1}') for a in DADOS["ambientes"] for i, n in enumerate(a["fotos"][:3])]
    filtros = "\n".join(
        ['                <button type="button" class="filter-chip" data-filtro="todos" aria-pressed="true">Todos</button>'] +
        [f'                <button type="button" class="filter-chip" data-filtro="{a["pasta"]}" aria-pressed="false">{escape(a["menu"])}</button>'
         for a in DADOS["ambientes"]])
    hero = parcial("hero", FOTO_BANNER=foto(h["banner"], "Cozinha planejada pronta", 0, prioridade=True),
                   TITULO=DADOS["nome"], SLOGAN=DADOS["slogan"], PRIMEIRO_AMBIENTE=DADOS["ambientes"][0]["arquivo"])
    return cabeca(DADOS["nome"], DADOS["descricao"], "index.html", preload) + menu() + (hero or f'''

    <header class="hero-banner">
        {foto(h["banner"], "", 0, prioridade=True)}
        <div class="hero-content">
            <h1 class="hero-title">{DADOS["nome"]}</h1>
            <p class="hero-subtitle">{DADOS["slogan"]}</p>
            <div class="hero-actions">
                <a class="btn btn-primary" href="#orcamento">Pedir orçamento</a>
                <a class="btn btn-ghost" href="{DADOS["ambientes"][0]["arquivo"]}">Ver projetos</a>
            </div>
        </div>
    </header>''') + f'''

    <main id="conteudo">
        <section class="rooms" aria-labelledby="ambientes-titulo">
            <header class="section-head">
                <h2 id="ambientes-titulo">Ambientes</h2>
                <p>Escolha um ambiente para ver os projetos que já entregamos.</p>
            </header>
            <ul class="room-cards">
{cartoes}
            </ul>
        </section>

{parcial("simulador", **simulador_campos())}{teaser_3d()}
        <section class="gallery-section" id="projetos" aria-labelledby="destaques-titulo">
            <header class="section-head">
                <h2 id="destaques-titulo">Projetos em destaque</h2>
            </header>
            <div class="filter-bar" role="group" aria-label="Filtrar por ambiente">
{filtros}
            </div>
            <div class="gallery-container gallery-mosaic" data-filtravel>
{galeria(destaques)}
            </div>
        </section>
{parcial("quiz")}
    </main>
{formulario_orcamento()}
''' + rodape()


def pagina_ambiente(a: dict) -> str:
    fotos = [(f'{a["pasta"]}/{n}', descricao_foto(a, i, n)) for i, n in enumerate(a["fotos"])]
    descricao = f'{a["menu"]} planejados sob medida pela {DADOS["nome"]}, em Tubarão - SC.'
    extra = f'    <script type="application/ld+json">{trilha(a)}</script>\n'
    return cabeca(f'{a["menu"]} - {DADOS["nome"]}', descricao, a["arquivo"], extra, og=f'{a["pasta"]}/{a["fotos"][0]}') + menu() + f'''

    <main class="gallery-section" id="conteudo">
        <header class="page-head">
            <nav class="breadcrumb" aria-label="Você está em"><a href="index.html">Início</a><span aria-hidden="true">/</span><span aria-current="page">{escape(a["menu"])}</span></nav>
            <h1>{a["titulo"]}</h1>
            <p>{len(a["fotos"])} fotos de projetos entregues</p>
        </header>
        <div class="gallery-container">
{galeria(fotos)}
        </div>
    </main>
{chamada_contato("Gostou destes projetos?", "Fazemos o seu sob medida. Peça um orçamento sem compromisso.")}{navegacao_ambientes(a)}
''' + rodape()


def pagina_404() -> str:
    links = "\n".join(f'            <li><a href="{a["arquivo"]}">{a["menu"]}</a></li>' for a in DADOS["ambientes"])
    return cabeca(f'Página não encontrada - {DADOS["nome"]}', DADOS["descricao"], "404.html").replace(
        "<head>", '<head>\n    <base href="/">\n    <meta name="robots" content="noindex">', 1) + menu() + f'''

    <main class="gallery-section not-found" id="conteudo">
        <header class="page-head">
            <h1>Página não encontrada</h1>
            <p>O endereço pode ter mudado. Escolha um ambiente para ver nossos projetos.</p>
            <p class="not-found-acoes"><a class="btn btn-primary" href="index.html#orcamento">Pedir orçamento</a> <a class="btn btn-outline" href="{C["whatsapp"]}" target="_blank" rel="noopener">Falar no WhatsApp</a> <a class="btn btn-outline" href="projeto-3d.html">Ver em 3D</a></p>
        </header>
        <nav aria-label="Ambientes">
            <ul class="rooms-list">
{links}
            </ul>
        </nav>
    </main>

''' + rodape()


def redirecionamento(destino: str) -> str:
    return f'''<!DOCTYPE html>
<html lang="pt-br">
<head>
    <meta charset="UTF-8">
    <title>Redirecionando…</title>
    <meta name="robots" content="noindex">
    <link rel="canonical" href="{DADOS["url"]}/{destino}">
    <meta http-equiv="refresh" content="0; url={destino}">
</head>
<body>
    <p>Esta página mudou de endereço: <a href="{destino}">{destino}</a>.</p>
</body>
</html>
'''


def sitemap() -> str:
    paginas = [""] + [a["arquivo"] for a in DADOS["ambientes"]] + ["projeto-3d.html", "explorar-3d.html", "monte-seu-projeto.html"]
    urls = "\n".join(f'  <url><loc>{DADOS["url"]}/{p}</loc></url>' for p in paginas)
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}\n</urlset>\n'


def manifesto() -> str:
    return json.dumps({
        "name": DADOS["nome"],
        "short_name": "Móveis Tubarão",
        "description": DADOS["descricao"],
        "lang": "pt-BR",
        "start_url": "/",
        "display": "standalone",
        "background_color": "#f5f6f7",
        "theme_color": "#1f2d3a",
        "icons": [
            {"src": f"/{IMG}/marca/icone-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": f"/{IMG}/marca/icone-512.png", "sizes": "512x512", "type": "image/png"},
            {"src": f"/{IMG}/marca/icone-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        ],
    }, ensure_ascii=False, indent=2) + "\n"


def arquivos() -> dict[str, str]:
    converter_render_3d()
    saida = {"assets/data/fotos.json": dados_fotos(),
             "assets/data/acabamentos.json": (RAIZ / "src" / "acabamentos.json").read_text(encoding="utf-8"),
             "assets/data/modulos.json": (RAIZ / "src" / "modulos.json").read_text(encoding="utf-8"),
             "projeto-3d.html": pagina_projeto3d(), "explorar-3d.html": pagina_explorar3d(), "monte-seu-projeto.html": pagina_monte(), "projeto.html": pagina_projeto(), "site.webmanifest": manifesto(), "index.html": pagina_inicial(), "404.html": pagina_404(), "sitemap.xml": sitemap(),
             "robots.txt": f'User-agent: *\nAllow: /\n\nSitemap: {DADOS["url"]}/sitemap.xml\n'}
    for modelo in sorted((RAIZ / "src" / "modelos-monte").glob("*.json")):
        saida[f"assets/data/modelos-monte/{modelo.name}"] = modelo.read_text(encoding="utf-8")
    for a in DADOS["ambientes"]:
        saida[a["arquivo"]] = pagina_ambiente(a)
    for antigo, novo in DADOS["redirecionamentos"].items():
        saida[antigo] = redirecionamento(novo)
    return saida


def main() -> None:
    conferir = "--check" in sys.argv
    desatualizados = []
    for nome, conteudo in arquivos().items():
        caminho = RAIZ / nome
        atual = caminho.read_text(encoding="utf-8") if caminho.exists() else None
        if atual != conteudo:
            desatualizados.append(nome)
            if not conferir:
                caminho.parent.mkdir(parents=True, exist_ok=True)
                caminho.write_text(conteudo, encoding="utf-8", newline="\n")
    if conferir and desatualizados:
        sys.exit("Desatualizados (rode python scripts/build.py): " + ", ".join(desatualizados))
    print("Atualizados:" if desatualizados else "Nada mudou.", ", ".join(desatualizados))


if __name__ == "__main__":
    main()
