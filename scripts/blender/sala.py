"""Sala de estar 3D do site (Blender headless).

Uso (na raiz do projeto):
    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P scripts/blender/sala.py -- [--sem-render]
Saídas: scripts/blender/sala.blend, assets/3d/sala.glb, assets/img/3d/sala-render.png
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comum import *  # noqa: E402,F403

LARG, PROF, PE_DIREITO = 5.0, 4.6, 2.7
C_AMB, C_MOV, C_ELE, C_AUX, M = iniciar()
ambiente(LARG, PROF, PE_DIREITO)
mat("Tecido", "#8d877d", rug=.95)
mat("Tecido_Almofada", "#4f5d57", rug=.95)
mat("Tapete", "#8f8576", rug=1)
mat("Tela", "#09090b", rug=.1)
mat("Pe_Metal", "#1d1d1d", rug=.4, metal=.8)

# ---- painel ripado (fundo em MDF + ripas verticais)
PX0, PX1 = 1.0, 3.8
caixa("painel_fundo", (PX0, -ESP, 0.12), (PX1, 0, PE_DIREITO - .12), M["MDF"], C_MOV)
RIPA, VAO = .04, .025
n_ripas = int((PX1 - PX0 + VAO) / (RIPA + VAO))
sobra = (PX1 - PX0) - (n_ripas * RIPA + (n_ripas - 1) * VAO)
for i in range(n_ripas):
    x = PX0 + sobra / 2 + i * (RIPA + VAO)
    caixa(f"ripa_{i + 1}", (x, -ESP - .02, 0.12), (x + RIPA, -ESP, PE_DIREITO - .12), M["MDF"], C_MOV)
Y_PAINEL = -ESP - .02
caixa("led_painel", (PX0 + .02, Y_PAINEL - .01, PE_DIREITO - .13), (PX1 - .02, Y_PAINEL, PE_DIREITO - .12), M["LED"], C_MOV)

# ---- rack suspenso: gavetas nas pontas, basculantes no meio
RX0, RZ0, RZ1, RP = 1.2, .30, .72, .45
yf = Y_PAINEL - RP
MODS = [(.60, "gavetas"), (.60, "basc"), (.60, "basc"), (.60, "gavetas")]
x = RX0
for i, (w, tipo) in enumerate(MODS):
    x0, x1 = x, x + w
    caixa_modulo(f"rack_{i}", x0, x1, RZ0, RZ1, yf, Y_PAINEL, prateleiras=0 if tipo == "gavetas" else 1,
                 laterais_mdf=(i == 0, i == len(MODS) - 1))
    if tipo == "gavetas":
        h = (RZ1 - RZ0) / 2
        gaveta(x0, x1, RZ0 + h, RZ1, yf, RP)
        gaveta(x0, x1, RZ0, RZ0 + h, yf, RP)
    else:
        porta(x0, x1, RZ0, RZ1, yf, "cima")
    x = x1
caixa("rack_tampo", (RX0 - .02, yf - .02, RZ1), (x + .02, Y_PAINEL, RZ1 + .03), M["MDF"], C_MOV)
caixa("led_rack", (RX0 + .05, yf + .05, RZ0 - .006), (x - .05, yf + .06, RZ0), M["LED"], C_MOV)

# ---- TV 65"
g = grupo("eletro_tv", "TV")
TX0, TX1, TZ0, TZ1 = 1.83, 2.97, 1.10, 1.75
caixa("tv_corpo", (TX0, Y_PAINEL - .045, TZ0), (TX1, Y_PAINEL - .01, TZ1), M["Pe_Metal"], C_ELE, pai=g)
caixa("tv_tela", (TX0 + .01, Y_PAINEL - .047, TZ0 + .01), (TX1 - .01, Y_PAINEL - .045, TZ1 - .01), M["Tela"], C_ELE, pai=g)
caixa("soundbar", (2.05, yf + .08, RZ1 + .03), (2.75, yf + .18, RZ1 + .09), M["Pe_Metal"], C_ELE, pai=g)

# ---- estante com nichos e LED (lado direito)
EX0, EX1, EP, EH = 4.0, 4.95, .38, 2.45
ey = -EP
caixa_modulo("estante", EX0, EX1, 0.10, EH, ey, 0, prateleiras=0, laterais_mdf=(True, True))
caixa("estante_rodape", (EX0 + .03, ey + .04, 0), (EX1 - .03, -.02, .10), M["Rodape"], C_MOV)
caixa("estante_fundo_mdf", (EX0 + ESP, -.012, .10 + ESP), (EX1 - ESP, -.006, EH - ESP), M["MDF"], C_MOV)
porta(EX0, (EX0 + EX1) / 2, .10, .80, ey, "esquerda")
porta((EX0 + EX1) / 2, EX1, .10, .80, ey, "direita")
for k, z in enumerate((.80, 1.20, 1.62, 2.04)):
    caixa(f"estante_prat_{k + 1}", (EX0 + ESP, ey, z), (EX1 - ESP, -.012, z + .025), M["MDF"], C_MOV)
for k, z in enumerate((1.20, 1.62, 2.04, EH - ESP)):
    caixa(f"led_estante_{k + 1}", (EX0 + .04, ey + .03, z - .006), (EX1 - .04, ey + .04, z), M["LED"], C_MOV)
mat("Ceramica", "#e8e4dc", rug=.35)
mat("Livro_A", "#6f4b3a", rug=.8)
mat("Livro_B", "#2f4552", rug=.8)
caixa("vaso_deco", (4.15, -.25, .825), (4.30, -.10, 1.05), M["Ceramica"], C_AMB)
for k, (xa, cor) in enumerate(((4.55, "Livro_A"), (4.59, "Livro_B"), (4.63, "Livro_A"), (4.67, "Ceramica"))):
    caixa(f"livro_{k}", (xa, -.30, 1.225), (xa + .035, -.08, 1.47 - k * .02), M[cor], C_AMB)
caixa("caixa_deco", (4.2, -.28, 1.645), (4.45, -.08, 1.75), M["Livro_B"], C_AMB)

# ---- tapete + sofá
caixa("tapete", (1.0, -3.55, 0), (3.8, -1.1, .012), M["Tapete"], C_AMB)
g = grupo("eletro_sofa", "Sofá")
SX0, SX1, SY0, SY1 = 1.25, 3.55, -4.45, -3.50
caixa("sofa_base", (SX0, SY0, .10), (SX1, SY1, .42), M["Tecido"], C_ELE, pai=g)
caixa("sofa_encosto", (SX0, SY0, .42), (SX1, SY0 + .22, .86), M["Tecido"], C_ELE, pai=g)
caixa("sofa_braco_e", (SX0, SY0, .42), (SX0 + .18, SY1, .64), M["Tecido"], C_ELE, pai=g)
caixa("sofa_braco_d", (SX1 - .18, SY0, .42), (SX1, SY1, .64), M["Tecido"], C_ELE, pai=g)
meio = (SX0 + SX1) / 2
for k, (a, b) in enumerate(((SX0 + .19, meio - .005), (meio + .005, SX1 - .19))):
    caixa(f"sofa_assento_{k}", (a, SY0 + .22, .42), (b, SY1 - .01, .52), M["Tecido"], C_ELE, pai=g)
caixa("almofada_1", (SX0 + .30, SY0 + .20, .52), (SX0 + .72, SY0 + .34, .90), M["Tecido_Almofada"], C_ELE, pai=g)
caixa("almofada_2", (SX1 - .72, SY0 + .20, .52), (SX1 - .30, SY0 + .34, .90), M["Tecido_Almofada"], C_ELE, pai=g)
for px in (SX0 + .06, SX1 - .10):
    for py in (SY0 + .06, SY1 - .10):
        caixa("sofa_pe", (px, py, 0), (px + .04, py + .04, .10), M["Pe_Metal"], C_ELE, pai=g)
# mesa de centro
caixa("mesa_centro", (2.0, -3.05, .30), (2.9, -2.5, .34), M["MDF"], C_MOV)
caixa("mesa_centro_base", (2.08, -2.97, .012), (2.82, -2.58, .30), M["MDF_Interno"], C_MOV)

finalizar(
    "sala",
    cam_render=(0.45, -4.35, 1.55), alvo=(2.7, -0.9, 1.05),
    cam_frente=(2.5, -4.3, 1.7), cam_cima=(2.5, -2.3, 5.0), cam_dentro=(2.5, -3.0, 1.6),
    luzes=[
        ("luz_teto", (2.5, -2.0, PE_DIREITO - .05), (0, 0, 0), 2.6, 150),
        ("luz_janela", (.15, -2.2, 1.6), (0, math.radians(90), 0), 1.8, 220, (1, .95, .88)),
        ("luz_preenchimento", (2.5, -4.5, 1.9), (math.radians(80), 0, 0), 3.0, 60, (.92, .95, 1)),
    ],
)
