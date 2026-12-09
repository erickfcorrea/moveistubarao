"""Área gourmet / churrasqueira 3D do site (Blender headless).

Uso (na raiz do projeto):
    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P scripts/blender/area_gourmet.py -- [--sem-render]
Saídas: scripts/blender/area_gourmet.blend, assets/3d/area_gourmet.glb, assets/img/3d/area_gourmet-render.png
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comum import *  # noqa: E402,F403

LARG, PROF, PE_DIREITO = 5.6, 4.6, 2.8
BASE_H, RODAPE, BASE_P = .90, .10, .60
C_AMB, C_MOV, C_ELE, C_AUX, M = iniciar(mdf=("mdf_freijo", "#9a6f4b", "#5e3f27"))
ambiente(LARG, PROF, PE_DIREITO, paredes=("fundo", "esquerda"))  # lado direito aberto para o jardim
mat("Tijolo", "#9a5a3f", rug=.9)
mat("Concreto", "#8d8b87", rug=.85)
mat("Grelha", "#2a2a2a", rug=.5, metal=.8)
mat("Brasa", "#2b130a", rug=.9, emissao="#ff5a1e", forca=3)
mat("Madeira_Mesa", "#7a5236", rug=.6)
mat("Assento", "#3f3a35", rug=.9)

# ---- churrasqueira de alvenaria (grupo)
g = grupo("eletro_churrasqueira", "Churrasqueira")
CX0, CX1, CP = 0.0, 1.05, .65
caixa("churras_base", (CX0, -CP, 0), (CX1, 0, .90), M["Tijolo"], C_ELE, pai=g)
caixa("churras_bancada", (CX0, -CP - .03, .90), (CX1, 0, .95), M["Concreto"], C_ELE, pai=g)
caixa("churras_lat_e", (CX0, -CP, .95), (CX0 + .10, 0, 1.75), M["Tijolo"], C_ELE, pai=g)
caixa("churras_lat_d", (CX1 - .10, -CP, .95), (CX1, 0, 1.75), M["Tijolo"], C_ELE, pai=g)
caixa("churras_fundo", (CX0 + .10, -.08, .95), (CX1 - .10, 0, 1.75), M["Tijolo"], C_ELE, pai=g)
caixa("churras_brasa", (CX0 + .12, -CP + .08, .95), (CX1 - .12, -.10, .99), M["Brasa"], C_ELE, pai=g)
caixa("churras_grelha", (CX0 + .12, -CP + .06, 1.18), (CX1 - .12, -.10, 1.20), M["Grelha"], C_ELE, pai=g)
caixa("churras_coifa", (CX0, -CP - .05, 1.75), (CX1, 0, 2.05), M["Concreto"], C_ELE, pai=g)
caixa("churras_chamine", (CX0 + .20, -.45, 2.05), (CX1 - .20, 0, PE_DIREITO), M["Concreto"], C_ELE, pai=g)
caixa("churras_boca_lenha", (CX0 + .25, -CP - .002, .15), (CX1 - .25, -CP, .55), M["Vidro_Preto"], C_ELE, pai=g)

# ---- bancada com gabinetes (portas, gavetas, nicho da cervejeira)
MODS = [(1.05, 1.65, "cervejeira"), (1.65, 2.45, "portas2"), (2.45, 3.05, "gavetas3"), (3.05, 3.85, "portas2")]
by = -BASE_P
for i, (x0, x1, tipo) in enumerate(MODS):
    if tipo == "cervejeira":
        continue
    caixa(f"rodape_{i}", (x0, by + .05, 0), (x1, -.02, RODAPE), M["Rodape"], C_MOV)
    caixa_modulo(f"balcao_{i}", x0, x1, RODAPE, BASE_H, by, 0, prateleiras=0 if tipo.startswith("gav") else 1,
                 laterais_mdf=(i == 1, i == len(MODS) - 1))
    if tipo == "portas2":
        porta(x0, (x0 + x1) / 2, RODAPE, BASE_H, by, "esquerda")
        porta((x0 + x1) / 2, x1, RODAPE, BASE_H, by, "direita")
    else:
        h = (BASE_H - RODAPE) / 3
        for k in range(3):
            gaveta(x0, x1, RODAPE + k * h, RODAPE + (k + 1) * h, by, BASE_P)
TZ = BASE_H + .03
caixa("tampo", (1.05, -.64, BASE_H), (3.85, 0, TZ), M["Bancada"], C_MOV)
caixa("cuba", (3.20, -.50, TZ - .001), (3.65, -.14, TZ + .001), M["Inox"], C_MOV)
caixa("torneira_base", (3.41, -.07, TZ), (3.45, -.03, TZ + .32), M["Inox"], C_MOV)
caixa("torneira_bico", (3.41, -.24, TZ + .28), (3.45, -.03, TZ + .32), M["Inox"], C_MOV)
caixa("revestimento", (1.05, -.008, TZ), (3.85, 0, 1.55), M["Concreto"], C_AMB)

g = grupo("eletro_cooktop", "Cooktop")
caixa("cooktop_vidro", (1.80, -.52, TZ), (2.30, -.08, TZ + .006), M["Vidro_Preto"], C_ELE, pai=g)
for cx, cy in ((1.92, -.40), (2.18, -.40), (1.92, -.20), (2.18, -.20)):
    caixa("cooktop_trempe", (cx - .07, cy - .07, TZ + .006), (cx + .07, cy + .07, TZ + .018), M["Borracha"], C_ELE, pai=g)

g = grupo("eletro_cervejeira", "Cervejeira")
caixa("cervejeira_corpo", (1.08, -.60, 0), (1.62, -.03, .85), M["Inox"], C_ELE, pai=g)
caixa("cervejeira_vidro", (1.12, -.605, .08), (1.58, -.60, .80), M["Vidro_Preto"], C_ELE, pai=g)
caixa("cervejeira_alca", (1.54, -.64, .25), (1.56, -.61, .65), M["Inox"], C_ELE, pai=g)

# ---- aéreos com LED
UZ0, UZ1, UP = 1.55, 2.25, .35
uy = -UP
for i, (x0, x1) in enumerate(((1.25, 2.05), (2.05, 2.85), (2.85, 3.85))):
    caixa_modulo(f"aereo_{i}", x0, x1, UZ0, UZ1, uy, 0, prateleiras=1, laterais_mdf=(i == 0, i == 2))
    if i == 1:
        porta(x0, x1, UZ0, UZ1, uy, "cima")
    else:
        porta(x0, (x0 + x1) / 2, UZ0, UZ1, uy, "esquerda")
        porta((x0 + x1) / 2, x1, UZ0, UZ1, uy, "direita")
    caixa(f"led_{i + 1}", (x0 + .03, uy + .04, UZ0 - .006), (x1 - .03, uy + .05, UZ0), M["LED"], C_MOV)

# ---- mesa com bancos (grupo)
g = grupo("eletro_mesa", "Mesa")
MX0, MX1, MY0, MY1 = 1.6, 3.6, -3.05, -2.15
caixa("mesa_tampo", (MX0, MY0, .72), (MX1, MY1, .76), M["Madeira_Mesa"], C_ELE, pai=g)
for px in (MX0 + .08, MX1 - .14):
    caixa("mesa_pe", (px, MY0 + .10, 0), (px + .06, MY1 - .10, .72), M["Grelha"], C_ELE, pai=g)
for k, (ya, yb) in enumerate(((MY0 - .42, MY0 - .07), (MY1 + .07, MY1 + .42))):
    caixa(f"banco_{k}_assento", (MX0 + .15, ya, .42), (MX1 - .15, yb, .46), M["Madeira_Mesa"], C_ELE, pai=g)
    caixa(f"banco_{k}_almofada", (MX0 + .18, ya + .03, .46), (MX1 - .18, yb - .03, .49), M["Assento"], C_ELE, pai=g)
    for px in (MX0 + .2, MX1 - .25):
        caixa(f"banco_{k}_pe", (px, ya + .05, 0), (px + .05, yb - .05, .42), M["Grelha"], C_ELE, pai=g)

# ---- deck externo no lado aberto
mat("Grama", "#4d6b3a", rug=1)
caixa("grama", (LARG + .1, -PROF - 1.5, -.03), (LARG + 4, 1.5, -.01), M["Grama"], C_AMB)

finalizar(
    "area_gourmet",
    cam_render=(5.3, -4.3, 1.75), alvo=(2.0, -.9, 1.05),
    cam_frente=(2.4, -4.4, 1.7), cam_cima=(2.8, -2.3, 5.4), cam_dentro=(4.6, -1.6, 1.6),
    luzes=[
        ("luz_teto", (2.4, -1.4, PE_DIREITO - .05), (0, 0, 0), 2.6, 150),
        ("luz_jardim", (LARG + 1.5, -2.0, 2.2), (0, math.radians(-80), 0), 3.0, 300, (1, .95, .88)),
        ("luz_preenchimento", (2.6, -4.8, 1.9), (math.radians(80), 0, 0), 3.0, 60, (.92, .95, 1)),
    ],
    fundo_forca=.35,
)
