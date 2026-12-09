"""Quarto 3D do site (Blender headless).

Uso (na raiz do projeto):
    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P scripts/blender/quarto.py -- [--sem-render]
Saídas: scripts/blender/quarto.blend, assets/3d/quarto.glb, assets/img/3d/quarto-render.png
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comum import *  # noqa: E402,F403

LARG, PROF, PE_DIREITO = 5.2, 4.2, 2.7
C_AMB, C_MOV, C_ELE, C_AUX, M = iniciar()
ambiente(LARG, PROF, PE_DIREITO)
mat("Cabideiro", "#b9bcc0", rug=.25, metal=1)
mat("Lencol", "#eeebe5", rug=.95)
mat("Manta", "#5d6b78", rug=.95)
mat("Colchao", "#f4f2ee", rug=.9)
mat("Base_Cama", "#6b655d", rug=.9)

# ---- guarda-roupa 2,50 m com 4 portas de abrir
GX0, GX1, GZ0, GZ1, GP = 0.0, 2.2, .10, 2.50, .60
yf = -GP
caixa("gr_rodape", (GX0, yf + .05, 0), (GX1, -.02, GZ0), M["Rodape"], C_MOV)
meio = (GX0 + GX1) / 2
# módulo A (cabideiro + gaveteiro interno)
caixa_modulo("gr_a", GX0, meio, GZ0, GZ1, yf + ESP, 0, prateleiras=0, laterais_mdf=(True, False))
caixa("gr_a_prat", (GX0 + ESP, yf + .05, 2.12), (meio - ESP, -.006, 2.12 + ESP), M["MDF_Interno"], C_MOV)
caixa("cabideiro_a", (GX0 + ESP, -.32, 2.02), (meio - ESP, -.30, 2.04), M["Cabideiro"], C_MOV)
caixa("gr_a_gav_tampo", (GX0 + ESP, yf + .05, .70), (meio - ESP, -.006, .70 + ESP), M["MDF_Interno"], C_MOV)
for k in range(3):
    z0 = GZ0 + ESP + k * .19
    gaveta(GX0 + ESP, meio - ESP, z0, z0 + .19, yf + .06, .50)
# módulo B (prateleiras + gaveteiro)
caixa_modulo("gr_b", meio, GX1, GZ0, GZ1, yf + ESP, 0, prateleiras=0, laterais_mdf=(False, True))
for k, z in enumerate((.70, 1.15, 1.55, 1.95)):
    caixa(f"gr_b_prat_{k + 1}", (meio + ESP, yf + .05, z), (GX1 - ESP, -.006, z + ESP), M["MDF_Interno"], C_MOV)
caixa("cabideiro_b", (meio + ESP, -.32, 1.48), (GX1 - ESP, -.30, 1.50), M["Cabideiro"], C_MOV)
for k in range(3):
    z0 = GZ0 + ESP + k * .19
    gaveta(meio + ESP, GX1 - ESP, z0, z0 + .19, yf + .06, .50)
q = (GX1 - GX0) / 4
for k in range(4):
    porta(GX0 + k * q, GX0 + (k + 1) * q, GZ0, GZ1, yf, "esquerda" if k % 2 == 0 else "direita")
caixa("gr_maleiro_topo", (GX0, yf, GZ1), (GX1, 0, PE_DIREITO), M["MDF"], C_MOV)
caixa("led_guarda_roupa", (GX0 + .05, -.33, 2.12 - .006), (GX1 - .05, -.32, 2.12), M["LED"], C_MOV)

# ---- cabeceira (painel + LED) e criados suspensos
CX0, CX1 = 2.45, 5.2
caixa("cabeceira_painel", (CX0, -.025, .0), (CX1, 0, 1.30), M["MDF"], C_MOV)
caixa("cabeceira_estofado", (3.08, -.07, .55), (4.62, -.025, 1.20), M["Manta"], C_MOV)
caixa("led_cabeceira", (CX0 + .03, -.035, 1.30), (CX1 - .03, -.025, 1.31), M["LED"], C_MOV)
caixa("cabeceira_topo", (CX0, -.06, 1.30), (CX1, -.025, 1.32), M["MDF"], C_MOV)
for i, (a, b) in enumerate(((2.50, 3.02), (4.68, 5.20))):
    cy = -.42
    caixa_modulo(f"criado_{i}", a, b, .30, .62, cy, -.025, prateleiras=0, laterais_mdf=(True, True))
    gaveta(a, b, .46, .62, cy, .38)
    gaveta(a, b, .30, .46, cy, .38)
    caixa(f"led_criado_{i}", (a + .03, cy + .04, .294), (b - .03, cy + .05, .30), M["LED"], C_MOV)
mat("Abajur", "#f2e6cf", rug=.8, emissao="#ffd9a0", forca=2)
for i, cx in enumerate((2.76, 4.94)):
    caixa(f"abajur_base_{i}", (cx - .05, -.25, .62), (cx + .05, -.15, .80), M["Puxador"], C_AMB)
    caixa(f"abajur_cupula_{i}", (cx - .10, -.30, .80), (cx + .10, -.10, .98), M["Abajur"], C_AMB)

# ---- cama queen (grupo)
g = grupo("eletro_cama", "Cama")
BX0, BX1, BY0, BY1 = 3.06, 4.64, -2.06, -.07
caixa("cama_base", (BX0, BY0, .08), (BX1, BY1, .38), M["Base_Cama"], C_ELE, pai=g)
caixa("cama_colchao", (BX0 + .01, BY0 + .01, .38), (BX1 - .01, BY1 - .01, .62), M["Colchao"], C_ELE, pai=g)
caixa("cama_lencol", (BX0 - .01, BY0 - .01, .45), (BX1 + .01, BY1 - .30, .64), M["Lencol"], C_ELE, pai=g)
caixa("cama_manta", (BX0 - .03, BY0 - .03, .40), (BX1 + .03, BY0 + .55, .655), M["Manta"], C_ELE, pai=g)
for k, (a, b) in enumerate(((BX0 + .08, BX0 + .74), (BX1 - .74, BX1 - .08))):
    caixa(f"travesseiro_{k}", (a, -.55, .62), (b, -.12, .76), M["Lencol"], C_ELE, pai=g)
mat("Tapete", "#a59a8a", rug=1)
caixa("tapete", (2.7, -2.6, 0), (5.0, -.9, .012), M["Tapete"], C_AMB)

finalizar(
    "quarto",
    cam_render=(0.9, -4.05, 1.75), alvo=(2.9, -.8, 1.0),
    cam_frente=(2.6, -4.0, 1.7), cam_cima=(2.6, -2.1, 5.0), cam_dentro=(1.6, -2.9, 1.6),
    luzes=[
        ("luz_teto", (2.6, -1.7, PE_DIREITO - .05), (0, 0, 0), 2.6, 150),
        ("luz_janela", (LARG - .1, -2.6, 1.6), (0, math.radians(-90), 0), 1.8, 130, (1, .95, .88)),
        ("luz_preenchimento", (2.6, -4.3, 1.9), (math.radians(80), 0, 0), 3.0, 60, (.92, .95, 1)),
    ],
)
