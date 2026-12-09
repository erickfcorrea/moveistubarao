"""Cozinha 3D do site (Blender headless).

Uso (na raiz do projeto):
    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P scripts/blender/cozinha.py -- [--sem-render]
Saídas: scripts/blender/cozinha.blend, assets/3d/cozinha.glb, assets/img/3d/cozinha-render.png
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comum import *  # noqa: E402,F403

LARG, PROF, PE_DIREITO = 4.6, 4.2, 2.7
BASE_H, RODAPE, BASE_P = 0.87, 0.10, 0.58
TAMPO_E, TAMPO_P = 0.03, 0.62
AEREO_Z, AEREO_H, AEREO_P = 1.50, 0.72, 0.35

C_AMB, C_MOV, C_ELE, C_AUX, M = iniciar()
ambiente(LARG, PROF, PE_DIREITO)

# ---- módulos ao longo da parede do fundo (x: início, largura, tipo)
MODULOS = [
    (0.00, .60, "gavetas3"),
    (0.60, .80, "pia"),
    (1.40, .60, "forno"),
    (2.00, .80, "portas2"),
    (2.80, .70, "gavetas2"),
]
GELADEIRA_X = 3.50
AEREOS = [
    (0.00, .60, "porta1d"),
    (0.60, .80, "portas2"),
    # 1.40–2.00: coifa
    (2.00, .80, "basculante"),
    (2.80, .70, "porta1e"),
    (3.50, .80, "basculante_alto"),  # sobre a geladeira
]





# ---- balcões (inferiores)
y_frente_base = -BASE_P
for i, (x, w, tipo) in enumerate(MODULOS):
    x0, x1 = x, x + w
    z0, z1 = RODAPE, BASE_H
    caixa(f"rodape_{i}", (x0, y_frente_base + .05, 0), (x1, -.02, RODAPE), M["Rodape"], C_MOV)
    lat = (i == 0, False)
    if tipo == "forno":
        caixa_modulo(f"balcao_{i}", x0, x1, z0, z1, y_frente_base, 0, prateleiras=0, laterais_mdf=lat)
        continue
    caixa_modulo(f"balcao_{i}", x0, x1, z0, z1, y_frente_base, 0, prateleiras=0 if tipo.startswith("gavetas") else 1, laterais_mdf=lat)
    if tipo == "gavetas3":
        h = (z1 - z0) / 3
        for k in range(3):
            gaveta(x0, x1, z0 + k * h, z0 + (k + 1) * h, y_frente_base, BASE_P)
    elif tipo == "gavetas2":
        h = (z1 - z0) / 2
        for k in range(2):
            gaveta(x0, x1, z0 + k * h, z0 + (k + 1) * h, y_frente_base, BASE_P)
    elif tipo in ("pia", "portas2"):
        porta(x0, (x0 + x1) / 2, z0, z1, y_frente_base, "esquerda")
        porta((x0 + x1) / 2, x1, z0, z1, y_frente_base, "direita")

# ---- tampo + cuba + azulejo
caixa("tampo", (0, -TAMPO_P, BASE_H), (GELADEIRA_X, 0, BASE_H + TAMPO_E), M["Bancada"], C_MOV)
caixa("cuba", (.75, -.48, BASE_H + TAMPO_E - .001), (1.25, -.12, BASE_H + TAMPO_E + .001), M["Inox"], C_MOV)
caixa("torneira_base", (.98, -.07, BASE_H + TAMPO_E), (1.02, -.03, BASE_H + .33), M["Inox"], C_MOV)
caixa("torneira_bico", (.98, -.24, BASE_H + .29), (1.02, -.03, BASE_H + .33), M["Inox"], C_MOV)
caixa("azulejo", (0, -.008, BASE_H + TAMPO_E), (GELADEIRA_X, 0, AEREO_Z), M["Azulejo"], C_AMB)

# ---- aéreos
y_frente_aereo = -AEREO_P
for i, (x, w, tipo) in enumerate(AEREOS):
    x0, x1 = x, x + w
    if tipo == "basculante_alto":
        z0, z1 = 1.90, AEREO_Z + AEREO_H + .20
    else:
        z0, z1 = AEREO_Z, AEREO_Z + AEREO_H
    caixa_modulo(f"aereo_{i}", x0, x1, z0, z1, y_frente_aereo, 0, prateleiras=0 if "basculante" in tipo else 1,
                 laterais_mdf=(i == 0, True))
    if tipo == "porta1d":
        porta(x0, x1, z0, z1, y_frente_aereo, "esquerda")
    elif tipo == "porta1e":
        porta(x0, x1, z0, z1, y_frente_aereo, "direita")
    elif tipo == "portas2":
        porta(x0, (x0 + x1) / 2, z0, z1, y_frente_aereo, "esquerda")
        porta((x0 + x1) / 2, x1, z0, z1, y_frente_aereo, "direita")
    elif "basculante" in tipo:
        porta(x0, x1, z0, z1, y_frente_aereo, "cima")
    if "alto" not in tipo:
        caixa(f"led_{i + 1}", (x0 + .03, y_frente_aereo + .04, z0 - .006), (x1 - .03, y_frente_aereo + .05, z0), M["LED"], C_MOV)

# ---- ilha com gavetas e tampo com balanço (lado da sala)
IX0, IX1, IY0, IY1 = 1.10, 3.10, -2.55, -1.65
caixa_modulo("ilha", IX0, IX1, RODAPE, BASE_H, IY0, IY1, prateleiras=0, laterais_mdf=(True, True))
caixa("ilha_rodape", (IX0 + .05, IY0 + .05, 0), (IX1 - .05, IY1 - .05, RODAPE), M["Rodape"], C_MOV)
caixa("ilha_costas", (IX0, IY1 - ESP, RODAPE), (IX1, IY1, BASE_H), M["MDF"], C_MOV)
for k in range(3):
    xa = IX0 + k * (IX1 - IX0) / 3
    xb = IX0 + (k + 1) * (IX1 - IX0) / 3
    h = (BASE_H - RODAPE) / 2
    gaveta(xa, xb, RODAPE + h, BASE_H, IY0, IY1 - IY0 - .05)
    gaveta(xa, xb, RODAPE, RODAPE + h, IY0, IY1 - IY0 - .05)
caixa("ilha_tampo", (IX0 - .05, IY0 - .03, BASE_H), (IX1 + .05, IY1 + .30, BASE_H + .04), M["Bancada"], C_MOV)

# ---- eletrodomésticos (cada um é um nó pai: eletro_*)


g = grupo("eletro_cooktop", "Cooktop")
caixa("cooktop_vidro", (1.45, -.55, BASE_H + TAMPO_E), (1.95, -.07, BASE_H + TAMPO_E + .006), M["Vidro_Preto"], C_ELE, pai=g)
for cx, cy in ((1.57, -.42), (1.83, -.42), (1.57, -.2), (1.83, -.2)):
    caixa("cooktop_trempe", (cx - .08, cy - .08, BASE_H + TAMPO_E + .006), (cx + .08, cy + .08, BASE_H + TAMPO_E + .02), M["Borracha"], C_ELE, pai=g)

g = grupo("eletro_forno", "Forno")
caixa("forno_corpo", (1.42, -.56, .14), (1.98, -.02, .74), M["Inox"], C_ELE, pai=g)
caixa("forno_vidro", (1.47, -.565, .22), (1.93, -.56, .62), M["Vidro_Preto"], C_ELE, pai=g)
caixa("forno_alca", (1.5, -.61, .66), (1.9, -.59, .68), M["Inox"], C_ELE, pai=g)
caixa("forno_gaveta_baixo", (1.42, -.58, RODAPE), (1.98, -.56, .14), M["MDF"], C_MOV)

g = grupo("eletro_coifa", "Coifa")
caixa("coifa_corpo", (1.40, -.50, 1.72), (2.00, 0, 1.82), M["Inox"], C_ELE, pai=g)
caixa("coifa_chamine", (1.58, -.28, 1.82), (1.82, -.02, PE_DIREITO), M["Inox"], C_ELE, pai=g)

g = grupo("eletro_geladeira", "Geladeira")
caixa("geladeira_corpo", (GELADEIRA_X + .05, -.68, 0), (GELADEIRA_X + .75, -.03, 1.85), M["Inox"], C_ELE, pai=g)
caixa("geladeira_divisao", (GELADEIRA_X + .05, -.685, 1.2), (GELADEIRA_X + .75, -.68, 1.205), M["Borracha"], C_ELE, pai=g)
caixa("geladeira_alca", (GELADEIRA_X + .1, -.73, .7), (GELADEIRA_X + .12, -.69, 1.6), M["Inox"], C_ELE, pai=g)
# torre ao lado da geladeira (laterais em MDF)
caixa("torre_lat", (GELADEIRA_X + .78, -.62, 0), (GELADEIRA_X + .80, 0, AEREO_Z + AEREO_H + .2), M["MDF"], C_MOV)



finalizar(
    "cozinha",
    cam_render=(3.75, -3.95, 1.45), alvo=(2.1, -1.0, 1.0),
    cam_frente=(2.2, -4.0, 1.65), cam_cima=(2.2, -2.2, 4.6), cam_dentro=(0.4, -2.0, 1.6),
    luzes=[
        ("luz_teto", (2.3, -1.6, PE_DIREITO - .05), (0, 0, 0), 2.4, 160),
        ("luz_janela", (LARG - .1, -1.8, 1.6), (0, math.radians(-90), 0), 1.6, 260, (1, .95, .88)),
        ("luz_preenchimento", (2.3, -4.2, 1.8), (math.radians(80), 0, 0), 3.0, 60, (.92, .95, 1)),
    ],
)
