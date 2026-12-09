# Explorar em 3D — cozinha interativa

## Intenção
O cliente quer que o visitante "entre" numa cozinha em 3D: gire a câmera, olhe de cima ou de baixo, ande pelo ambiente, abra portas e gavetas, veja as prateleiras por dentro e ligue ou desligue os eletrodomésticos. Pediu realismo usando o **Blender** (caminho B) junto com a interação no navegador (caminho A). A visualização de arquivos do Promob ou do SketchUp fica fora deste escopo por enquanto.

## Arquitetura
- **Blender 5.3** (`scripts/blender/cozinha.py`, rodado em modo headless) gera:
  - `assets/3d/cozinha.glb`: o modelo com materiais PBR e as peças nomeadas conforme o contrato abaixo;
  - `assets/img/3d/cozinha-render.webp` (+ `-800`): um render foto-realista em Cycles, usado como capa da seção e como pôster enquanto o 3D carrega;
  - `scripts/blender/cozinha.blend`: o arquivo-fonte, que o cliente abre no Blender para ver e editar.
- **Three.js r187** fica no próprio site (`assets/vendor/three/`), sem CDN, com os imports reescritos para caminhos relativos porque o CSP proíbe o importmap inline.
- A página `explorar-3d.html` (no menu: "Explorar 3D") é gerada pelo `build.py` a partir de `src/partials/explorar3d.html`, com o módulo `assets/js/explorar3d.js` e `assets/css/explorar3d.css`. A home ganha um teaser com o render.

## Contrato do GLB (unidades em metros, Y para cima no glTF)
| Nó | Significado |
|---|---|
| `porta_<n>` | porta de armário; a origem fica na dobradiça. extras: `abre` = `esquerda`/`direita` (gira no eixo Y) ou `cima` (basculante, gira no eixo X); `angulo` em graus |
| `gaveta_<n>` | gaveta; a origem fica na frente. extras: `curso` = metros que desliza para fora (+Z do glTF) |
| `puxador_<n>` | filho da porta ou gaveta, com material `Puxador` |
| Material `MDF` | todas as frentes e caixas aparentes (cor trocável) |
| Material `MDF_Interno` | interior das caixas e prateleiras (branco) |
| `eletro_geladeira`, `eletro_cooktop`, `eletro_forno`, `eletro_coifa` | eletrodomésticos que podem ser ligados e desligados (visible) |
| `led_*` | fitas de LED, com material `LED` emissivo |
| `cam_frente`, `cam_cima`, `cam_dentro` | Empties com a posição sugerida para cada câmera; o alvo é `cam_alvo` |

## Interações
Girar, zoom e pan (OrbitControls), com limites para não atravessar o piso. Modo "Andar" com WASD/setas no desktop e direcional na tela no celular, na altura dos olhos (1,6 m). Toque ou clique em uma porta ou gaveta abre e fecha com animação. Opções para trocar o MDF (`src/acabamentos.json`), o puxador (cor do material `Puxador`), o LED e os eletrodomésticos, e câmeras prontas. O 3D só carrega quando o visitante toca em "Entrar na cozinha", para não pesar no carregamento da página.
