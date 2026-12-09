# Monte seu projeto — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A page where a visitor builds rooms to their own measurements, places and edits cabinetry modules in 3D, saves photos/PDF for themselves, and sends the full package to the marcenaria via a project link + WhatsApp.

**Architecture:** Pure, DOM-free ES modules hold the data model, limits, validation and the 2D floor plan (unit-tested with `node --test`). A Three.js layer turns the model into meshes using the Explorar 3D naming contract. UI and export modules drive the page. Two Vercel Functions (`api/`) store/read packages in a **private** Vercel Blob store; a static `projeto.html` shows a sent project.

**Tech Stack:** Vanilla JS (ES modules, no bundler), Three.js r187 (already in `assets/vendor/three/`), jsPDF 2.5.x UMD (vendored), Vercel Functions (Node, Web `Request`/`Response` handlers), `@vercel/blob` (private store), Python `scripts/build.py` page generator, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-09-monte-seu-projeto-design.md`

## Global Constraints

- CSP stays `script-src 'self'` — no inline scripts, no CDNs, no `eval`. Inline `style` attributes are allowed. Everything third-party lives in `assets/vendor/`.
- Pages are generated: never hand-edit root `*.html`; edit `src/partials/*.html` / `scripts/build.py`, then run `python scripts/build.py`; CI runs `python scripts/build.py --check`.
- `npx --yes html-validate@9 *.html` must pass.
- Units: meters in the model; walls numbered 0 fundo, 1 direita, 2 frente, 3 esquerda; heights bottom→top.
- Blob store `moveistubarao-projetos` is **private** (deviation from spec's "public", decided for privacy): files are only reachable through `/api/projetos/<id>/…`; so `img-src`/`connect-src` stay `'self'` — no Blob domain in CSP.
- Blob key prefix: `producao/` when `process.env.VERCEL_ENV === 'production'`, otherwise `homo/`. Path: `<prefix>projetos/<id>/<arquivo>`.
- Upload limits: ≤ 6 cômodos, ≤ 40 móveis per cômodo, per cômodo ≤ 3 JPEG views + 1 PNG planta, plus `projeto.pdf` ≤ 2.5 MB; whole request ≤ 4 MB; JPEG/PNG/PDF verified by magic bytes.
- Abuse: honeypot field `site` must be empty; `tempoMontagem` ≥ 20 s; ≤ 5 envios/hour per IP (in-memory, best effort).
- Room limits: side 1.00–15.00 m, pé-direito 2.20–4.00 m. Module defaults/limits exactly as the spec table (copied into `src/modulos.json`, Task 1).
- Copy is Brazilian Portuguese, sentence case, specific button labels ("Enviar para a marcenaria", "Baixar meu projeto (PDF)", "Tirar foto").
- Mobile first: every edit possible with fields/buttons ≥ 44 px; drag is a shortcut only. Test at 390×844 and 1366×850.
- Git: commit on `homo`; final PR `homo → main`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Room much larger than modules (10 × 10 m) or tiny (1 × 1 m): camera framing, plan scale and module clamping must still behave; a module wider than its wall is clamped to the wall and flagged.
2. Old/garbled localStorage (other `versao`, partial objects): loading must fall back to the empty model with a notice, never a blank page (Task 1 test `desserializar_invalido`).
3. Upload failure or offline: user sees the reason, can still open WhatsApp with the text summary and download the PDF (Task 6 test/QA).
4. Unknown/malicious payload to `/api/projetos` (wrong types, huge numbers, non-JPEG bytes, path tricks in names, ids not matching `^[A-Za-z0-9]{22}$`): rejected with 400/404, nothing written (Task 4 tests).
5. Changing a module's width/number of columns after editing fronts: fronts are redistributed, none exceed front limits, door opening sides stay valid (Task 1 test `redistribui_frentes`).

---

### Task 1: Data model, catalog and limits (pure)

**Files:**
- Create: `src/modulos.json`, `src/modelos-monte/vazio.json`, `cozinha.json`, `quarto.json`, `lavanderia.json`
- Create: `assets/js/monte/modelo.js`, `assets/js/monte/validar.js`
- Create: `tests/monte/modelo.test.mjs`
- Modify: `scripts/build.py` (copy `src/modulos.json` → `assets/data/modulos.json`, `src/modelos-monte/*.json` → `assets/data/modelos-monte/*.json`, like `acabamentos.json`)

**Interfaces:**
- Produces (`modelo.js`, all pure, no DOM):
  - `VERSAO = 1`
  - `criarProjeto(): Projeto` → `{ versao:1, nome:'', cidade:'', observacoes:'', comodos:[] }`
  - `criarComodo({ nome, largura, profundidade, altura }): Comodo` (id `c_<random>`; clamps to room limits)
  - `criarMovel(tipo, catalogo, { parede=0, posicao=0 }={}): Movel` — defaults from `catalogo.modulos[tipo]`, default fronts per spec table; id `m_<random>`; `mdf`/`puxador` = `catalogo.padrao.mdf/puxador`
  - `limitarMovel(movel, catalogo, comodo): { movel, avisos: string[] }` — clamps every dimension/elevation to the type range, clamps position so it stays inside its wall (or room for `parede:null`), clamps fronts; avisos in PT-BR
  - `definirColunas(movel, n, catalogo): Movel` — redistributes fronts so each door width stays within 0.25–0.60 (returns new object)
  - `trocarFrente(movel, col, idx, novoTipo): Movel`, `moverFrente(movel, col, idx, delta): Movel`, `definirAbertura(movel, col, idx, abre): Movel`
  - `sobreposicoes(comodo): Array<[idA, idB]>` (AABB in plan + height ranges; obstacles included as `o_<i>`)
  - `serializar(projeto): string`, `desserializar(txt): { projeto, aviso|null }` (invalid → `criarProjeto()` + aviso)
  - `resumoTexto(projeto, catalogo): string` — WhatsApp text: per cômodo "Cozinha 3,20 × 2,60 m (pé-direito 2,70): 5 móveis", then totals
  - `tabelaMoveis(comodo, catalogo): Array<{ nome, medidas:'0,80 × 0,87 × 0,58', frentes:'2 portas (esq./dir.)', mdf, puxador, posicao }>`
- Produces (`validar.js`, shared by browser and API): `validarProjeto(obj, catalogo): { ok:boolean, erros:string[] }` — schema + ranges + counts (≤6 cômodos, ≤40 móveis).
- Types: `Movel = { id, tipo, parede:0|1|2|3|null, posicao:number, x?:number, z?:number, rotacao:0|90|180|270, largura, altura, profundidade, elevacao, mdf, puxador, tampo:boolean, colunas:[{ largura:number(fraction), frentes:[{ tipo:'porta'|'gaveta'|'basculante'|'nicho', altura:number(fraction), abre:'esquerda'|'direita'|'cima'|'baixo' }] }] }`; `Comodo = { id, nome, largura, profundidade, altura, obstaculos:[{ tipo:'coluna'|'janela'|'porta'|'viga', parede, x, y, largura, profundidade, altura, elevacao }], moveis:Movel[] }`.
- `catalogo` = parsed `src/modulos.json`: `{ modulos: { <tipo>: { nome, largura:[pad,min,max], altura:[…], profundidade:[…], elevacao:[…], frentes:<default spec> } }, frentes:{ porta:{larguraMin:.25,larguraMax:.60,alturaMax:2.40}, gaveta:{alturaMin:.10,alturaMax:.35,larguraMax:1.00}, basculante:{larguraMax:1.00,alturaMax:.45} }, comodo:{ ladoMin:1, ladoMax:15, peDireitoMin:2.2, peDireitoMax:4 }, padrao:{ mdf:'carvalho-nordico', puxador:'gola' } }`.

- [ ] **Step 1: Write failing tests** in `tests/monte/modelo.test.mjs` (load catalog with `JSON.parse(fs.readFileSync('src/modulos.json'))`):
  - `criarMovel_balcao_padrao`: largura .80, altura .87, profundidade .58, elevacao 0, 2 colunas each 1 porta, abre esquerda/direita.
  - `limita_medidas`: balcão largura 5 → 1.20 with aviso; aéreo elevacao .2 → 1.30.
  - `limita_na_parede`: comodo 2.0 m, balcão largura 1.2 at posicao 1.5 → posicao .8.
  - `redistribui_frentes`: guarda-roupa largura 3.0, `definirColunas(…, 2)` → bumped to ≥ 5 columns (3.0/5=.60) and every door width ∈ [.25,.60].
  - `gaveta_limites`: `trocarFrente` porta→gaveta on a 2.40 m column produces gaveta height ≤ .35 m and the remainder stays as other fronts.
  - `sobreposicao_detectada`: two balcões overlapping on parede 0 → one pair.
  - `desserializar_invalido`: `'{"versao":99}'`, `'lixo'` → empty project + non-null aviso.
  - `comodo_limites`: criarComodo(0.5, 30, 5) → 1, 15, 4.
  - `validar_rejeita`: 7 cômodos → ok false; largura `'abc'` → ok false; valid template files under `src/modelos-monte/` → ok true.
  - `resumo_texto`: contains "3,20 × 2,60 m" (comma decimals, `×`).
- [ ] **Step 2:** `node --test tests/monte/` → FAIL (module not found).
- [ ] **Step 3:** Write `src/modulos.json` (spec table values verbatim), the 4 templates (cozinha: 3.2×2.6×2.7 with balcões+aéreos+torre; quarto: 3.5×3.0 with guarda-roupa 2.4 m + painel cabeceira; lavanderia: 2.0×1.6 with balcão+aéreo+torre; vazio: 3.0×3.0×2.7 no moveis), implement `modelo.js`/`validar.js`.
- [ ] **Step 4:** `node --test tests/monte/` → PASS. Add build copy; `python scripts/build.py && python scripts/build.py --check`.
- [ ] **Step 5:** Commit `feat(monte): modelo de dados, catálogo e limites`.

### Task 2: 2D floor plan (pure SVG)

**Files:** Create `assets/js/monte/planta.js`, `tests/monte/planta.test.mjs`

**Interfaces:**
- Consumes: `Comodo`, `catalogo` (Task 1).
- Produces: `plantaSVG(comodo, catalogo, { largura=800, destaque=null }={}): string` — standalone `<svg xmlns=… viewBox=…>` with: walls (thick), obstacles (hatched; janela/porta as gaps with labels), module rectangles (labelled with short name + width in cm), overall dimensions on the 4 sides, per-wall module dimension chain on the wall side, wall numbers ("Parede 1 — fundo"), scale-independent text size, `destaque` id highlighted. No external fonts/refs (so it rasterizes in canvas).

- [ ] **Step 1: Failing tests:** `planta_cotas` (comodo 3.2×2.6 → SVG contains "320" and "260"); `planta_movel` (balcão 80 cm → text "80"); `planta_escala` (15×15 room and 1×1 room both produce viewBox with finite numbers and font-size > 0); `planta_sem_dependencias` (no `href=`/`url(` in output); `planta_escapa_nome` (cômodo nome `<b>` escaped).
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS.
- [ ] **Step 5:** Commit `feat(monte): planta 2D com cotas`.

### Task 3: 3D geometry from the model

**Files:** Create `assets/js/monte/geometria.js`, `tests/monte/geometria.test.mjs`

**Interfaces:**
- Consumes: `Movel`, `Comodo`, `catalogo`; `THREE` passed in (no import inside, so tests can import `assets/vendor/three/three.module.min.js` in Node).
- Produces:
  - `criarMateriais(THREE): { MDF, MDF_Interno, Puxador, Bancada, Parede, Piso, LED, Obstaculo }` (MDF map applied later by the scene via existing wood-texture function moved to `assets/js/monte/textura.js` — `texturaMadeira(THREE, base, veio, semente)` copied from `explorar3d.js`)
  - `construirMovel(THREE, movel, materiais, catalogo): THREE.Group` — group name `movel_<id>`, `userData.movelId`; carcass (laterais, base, topo, fundo, prateleira per porta column), plinth 0.10 for floor types, fronts named `porta_<n>` (pivot at hinge; `userData.abre`, `userData.angulo` 100 or 80 for cima/baixo) / `gaveta_<n>` (`userData.curso` = profundidade·.75, with inner box) / basculante as porta with `abre:'cima'`; nicho = open; handles `puxador_<n>` children; `tampo` adds bancada slab
  - `construirComodo(THREE, comodo, materiais): THREE.Group` — floor, 4 walls (wall 2 "frente" rendered low/transparent so camera sees in), obstacles
  - `posicionarMovel(group, movel, comodo)` — places/rotates by `parede`/`posicao` (wall-attached: back against wall) or `x`,`z`,`rotacao`
- Coordinates: Three.js Y up; room spans x∈[0,largura], z∈[0,profundidade] with wall 0 at z=0.

- [ ] **Step 1: Failing tests** (Node, import three from vendor path): `balcao_tem_portas` (balcão default → 2 `porta_*` with `userData.abre` esquerda/direita); `gaveteiro_tem_gavetas` (3 `gaveta_*` each `userData.curso` ≈ .375); `dimensoes_bbox` (Box3 of balcão ≈ .80×.87×.58 ±.005); `parede_1_rotaciona` (movel on parede 1 has back against x=largura); `comodo_paredes` (group has 4 walls + floor).
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(monte): geometria 3D paramétrica`.

### Task 4: API — store and read packages (private Blob)

**Files:**
- Create: `package.json` (`"type":"module"`, dependency `@vercel/blob`, `"engines":{"node":">=22"}`, no build script), `api/projetos.js`, `api/projetos/[id].js`, `api/_lib/pacote.js`
- Create: `tests/api/pacote.test.mjs`
- Modify: `.vercelignore` (keep `api/`, `package.json`; still ignore `scripts/`, `src/`, `docs/`, `tests/`), `vercel.json` (rewrite `/projeto/:id` → `/projeto.html`; headers for `/api/(.*)`: `Cache-Control: no-store`)

**Interfaces:**
- Consumes: `validarProjeto` (Task 1, imported via relative path `../assets/js/monte/validar.js`), `src/modulos.json` read at module init via `fs` relative to `import.meta.url`.
- Produces:
  - `api/_lib/pacote.js`: `novoId(): string` (22 chars base62 from `crypto.getRandomValues`); `tipoArquivo(bytes: Uint8Array): 'jpeg'|'png'|'pdf'|null`; `nomeValido(nome): boolean` (`^(c[0-5]-(frente|cima|perspectiva)\.jpg|c[0-5]-planta\.png|projeto\.pdf)$`); `prefixo(env)`; `async processarEnvio(formData, { ip, agora, armazenar }): { status, corpo }` — validations in Global Constraints; `armazenar(caminho, bytes, contentType)` injected (real one = `put(caminho, bytes, { access:'private', contentType, addRandomSuffix:false })`); writes files then `projeto.json` last (includes `criadoEm`, list of files).
  - `POST /api/projetos` (multipart: `projeto` JSON string, `site` honeypot, `tempoMontagem` seconds, files) → 201 `{ id, url: '/projeto/<id>' }`; 400 `{ erro }`; 413; 429.
  - `GET /api/projetos/<id>` → 200 `projeto.json`; `GET /api/projetos/<id>?arquivo=<nome>` → streams the file with its content-type, `Cache-Control: private, max-age=86400`; 404 for unknown/invalid id or name.
- Handler style: `export async function POST(request)` / `export async function GET(request)` returning Web `Response`.

- [ ] **Step 1: Failing tests** (`processarEnvio` with fake `armazenar` capturing calls): `aceita_pacote_valido` (201, writes N files + projeto.json last, paths under `homo/projetos/<id>/`); `rejeita_honeypot`; `rejeita_rapido` (tempoMontagem 5); `rejeita_bytes_falsos` (name `c0-frente.jpg` with PNG bytes → 400); `rejeita_nome` (`../x.jpg` → 400); `rejeita_grande` (4.1 MB → 413); `limite_ip` (6th call same IP within an hour → 429); `id_formato` (`novoId()` matches `^[A-Za-z0-9]{22}$`).
- [ ] **Step 2:** `node --test tests/api/` → FAIL. **Step 3:** implement + `npm install` (commit `package-lock.json`). **Step 4:** PASS.
- [ ] **Step 5:** Local end-to-end with the real store: `vercel dev` (uses `.env.local`), `curl -F …` a tiny valid package → 201; `curl /api/projetos/<id>` → JSON; `?arquivo=c0-frente.jpg` → `image/jpeg`. Delete the test blob afterwards (`vercel blob del` or a script with `del`).
- [ ] **Step 6:** Commit `feat(api): envio e leitura de projetos no Blob privado`.

### Task 5: Editor page (scene + UI)

**Files:**
- Create: `src/partials/monte.html`, `assets/css/monte.css`, `assets/js/monte.js` (entry, `type="module"`), `assets/js/monte/cena.js`, `assets/js/monte/ui.js`, `assets/js/monte/textura.js`
- Modify: `scripts/build.py` (page `monte-seu-projeto.html`, `MODULOS_ES` += `monte`, sitemap), `src/partials/explorar3d.html` (tab/link "Criar do meu jeito" → `monte-seu-projeto.html`), `assets/css/explorar3d.css` if needed

**Interfaces:**
- Consumes: Tasks 1–3; `assets/data/acabamentos.json`, `assets/data/modulos.json`, `assets/data/modelos-monte/*.json`.
- Produces:
  - `cena.js`: `criarCena(canvas, THREE, libs, { aoSelecionar(movelId|null), aoMover(movelId, {parede,posicao}|{x,z}) }) → { desenhar(projeto, comodoId), selecionar(id), vista('frente'|'cima'|'perspectiva'), alternarPortas(id?), renderizarPara(largura, altura, vista, { portasFechadas:true }): Promise<Blob(jpeg)>, fotoAtual(): Promise<Blob(png)>, destruir() }` — render on demand; drag on floor slides the selected module along its wall (snap to wall ends and neighbours, 1 cm), ilha/free modules drag in x/z; tap selects; tap on front toggles open (like Explorar 3D)
  - `ui.js`: `iniciarUI(raiz, { estado, catalogo, acabamentos, cena })` — store with `obter()`, `atualizar(fn)` (immutable update → re-render + autosave `localStorage['monte-projeto-v1']`, debounced 400 ms); views: start screen (templates + "Cômodo vazio" form: nome, largura, profundidade, pé-direito), room tabs (+ add room, max 6), obstacles editor, module catalog (add), selected-module panel (dimensions with −/+ 1 cm and number inputs, parede/posição, colunas count, per-column fronts list: tipo select, altura, abre, ↑/↓, remover; MDF swatches, puxador chips, tampo toggle, duplicar, excluir), plan tab (inserts `plantaSVG`), avisos from `limitarMovel`/`sobreposicoes` shown inline
- Layout: desktop = canvas left + panel right (380 px); mobile = canvas top (55 dvh) + bottom sheet with tabs (Cômodo · Móveis · Editar · Planta · Enviar), all targets ≥ 44 px.
- Three.js loaded only after the user picks a template/room (start screen is plain HTML).

- [ ] **Step 1:** Build page + modules; `python scripts/build.py`; `npx --yes html-validate@9 *.html`.
- [ ] **Step 2: Browser QA script** (browser-automation skill, server with production headers, HTTP/1.1) at 390 and 1366: start "Cômodo vazio" 10×10×2.7 → add balcão, aéreo, guarda-roupa; change balcão largura to 1.00; set 3 colunas on guarda-roupa; swap a porta for gaveta and move it up; set abertura "direita"; tap a door → opens; plan tab shows "1000" and "100"; reload page → project restored; no console errors; no horizontal overflow; screenshots reviewed.
- [ ] **Step 3:** Commit `feat(monte): editor 3D de cômodos e móveis`.

### Task 6: Export, send and project page

**Files:**
- Create: `assets/js/monte/exportar.js`, `assets/vendor/jspdf/jspdf.umd.min.js` (+ LICENSE, from npm `jspdf@2.5.2` `dist/`), `src/partials/projeto.html`, `assets/js/projeto.js`, `assets/css/projeto.css`
- Modify: `scripts/build.py` (page `projeto.html`, `noindex`), `assets/js/monte/ui.js` (Enviar tab wiring)

**Interfaces:**
- Consumes: `cena.renderizarPara`, `cena.fotoAtual`, `plantaSVG`, `tabelaMoveis`, `resumoTexto`, `validarProjeto`.
- Produces:
  - `carregarJsPDF(): Promise<jsPDF ctor>` (injects `<script src="assets/vendor/jspdf/jspdf.umd.min.js">` once)
  - `svgParaPNG(svg, largura): Promise<Blob>`
  - `gerarPacote(projeto, cena, catalogo, { aoProgresso }): Promise<{ arquivos: Map<nome, Blob>, pdf: Blob }>` — per cômodo `c<i>-frente.jpg`, `c<i>-cima.jpg`, `c<i>-perspectiva.jpg` (1600×1000, q .82), `c<i>-planta.png`; PDF A4: capa (título, nome/cidade, data, resumo), per cômodo page(s) with planta, 3 views, móveis table (from `tabelaMoveis`), footer with site/telefone
  - `baixarPDF(projeto, cena, catalogo)`, `tirarFoto(cena)` (downloads `meu-projeto-<data>.pdf` / `foto-<data>.png`)
  - `enviar(projeto, pacote, { tempoMontagem, numeroWhatsApp }): Promise<{ url }>` → POST, then `location.href = 'https://wa.me/<n>?text=' + encodeURIComponent(resumoTexto(...) + '\n\nVeja o projeto completo: ' + origin + url)`; on failure throws with PT-BR message; UI then offers "Enviar só o texto pelo WhatsApp" + "Baixar meu projeto (PDF)"
  - `projeto.html` + `projeto.js`: reads id from `location.pathname` (`/projeto/<id>`), fetches `/api/projetos/<id>`, renders summary, per cômodo planta + 3 images (`/api/projetos/<id>?arquivo=…`), móveis table, "Baixar PDF" link; friendly not-found state.
- Send form fields: nome (opcional), cidade (opcional), observações (opcional), hidden honeypot `site` (visually hidden, `tabindex=-1`, `autocomplete=off`).

- [ ] **Step 1:** Implement; build; validate HTML.
- [ ] **Step 2: QA** with `vercel dev` (real Blob, `homo/` prefix): build a 2-room project at 390 px → "Baixar meu projeto (PDF)" downloads a PDF (check it has ≥ 3 pages via `pdf` skill/pypdf); "Tirar foto" downloads PNG; "Enviar para a marcenaria" → intercept navigation to `wa.me` (assert text contains both rooms and `/projeto/`), open the project link → page shows plans, 6 images loaded (naturalWidth > 0), table rows = móveis count. Simulate API failure (route abort) → fallback buttons visible. Clean up test blobs.
- [ ] **Step 3:** Commit `feat(monte): fotos, PDF, envio e página do projeto`.

### Task 7: Integration, CI and release

**Files:** Modify `.github/workflows/verificar.yml` (add `node --test tests/` job step with Node 22; html-validate unchanged), `README.md` (how the editor and API work, how to change `src/modulos.json`, where packages are stored, how to delete old ones), `lighthouserc.json` unchanged.

- [ ] **Step 1:** Full local run: `node --test tests/`, `python scripts/build.py --check`, html-validate.
- [ ] **Step 2:** Push `homo`, open PR `homo → main`; wait for checks; QA on the Vercel preview (real function + Blob `homo/`): one full send at 390 px; Lighthouse mobile on `monte-seu-projeto.html` (performance ≥ 85 for the start screen, a11y 100).
- [ ] **Step 3:** After user approval, merge; verify production send writes under `producao/` and delete that test package.
