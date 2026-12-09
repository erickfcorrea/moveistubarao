"""Banheiro 3D do site (Blender headless).

Uso (na raiz do projeto):
    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P scripts/blender/banheiro.py -- [--sem-render]
Saídas: scripts/blender/banheiro.blend, assets/3d/banheiro.glb, assets/img/3d/banheiro-render.png
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comum import *  # noqa: E402,F403

LARG, PROF, PE_DIREITO = 3.4, 2.6, 2.6
C_AMB, C_MOV, C_ELE, C_AUX, M = iniciar()
ambiente(LARG, PROF, PE_DIREITO)
mat("Porcelana", "#f6f5f2", rug=.15)
mat("Espelho", "#c8d0d4", rug=.02, metal=1)
mat("Vidro_Box", "#dfe9ec", rug=.03)
M["Vidro_Box"].node_tree.nodes["Principled BSDF"].inputs["Transmission Weight"].default_value = 1
mat("Toalha", "#cfc6b8", rug=1)

# ---- revestimento: azulejo no fundo (até 1,20 m e inteiro na área do box) e na parede direita
caixa("azulejo_fundo", (0, -.008, 0), (LARG, 0, 1.20), M["Azulejo"], C_AMB)
caixa("azulejo_box_fundo", (2.6, -.008, 1.20), (LARG, 0, PE_DIREITO), M["Azulejo"], C_AMB)
caixa("azulejo_direita", (LARG - .008, -PROF, 0), (LARG, 0, PE_DIREITO), M["Azulejo"], C_AMB)

# ---- torre de toalhas (esquerda)
TX0, TX1, TP, TZ0, TZ1 = 0.0, .45, .35, .10, 2.20
ty = -TP
caixa("torre_rodape", (TX0, ty + .04, 0), (TX1, -.02, TZ0), M["Rodape"], C_MOV)
caixa_modulo("torre", TX0, TX1, TZ0, TZ1, ty + ESP, 0, prateleiras=4, laterais_mdf=(True, True))
porta(TX0, TX1, 1.0, TZ1, ty, "esquerda")
gaveta(TX0, TX1, .55, 1.0, ty, TP - ESP)
gaveta(TX0, TX1, TZ0, .55, ty, TP - ESP)
caixa("torre_topo", (TX0, ty, TZ1), (TX1, 0, TZ1 + ESP), M["MDF"], C_MOV)

# ---- gabinete suspenso com 4 gavetas + bancada + cuba de apoio
VX0, VX1, VZ0, VZ1, VP = .60, 1.80, .40, .80, .48
vy = -VP
for i, (a, b) in enumerate(((VX0, (VX0 + VX1) / 2), ((VX0 + VX1) / 2, VX1))):
    caixa_modulo(f"gabinete_{i}", a, b, VZ0, VZ1, vy, 0, prateleiras=0, laterais_mdf=(i == 0, i == 1))
    gaveta(a, b, (VZ0 + VZ1) / 2, VZ1, vy, VP - .06)
    gaveta(a, b, VZ0, (VZ0 + VZ1) / 2, vy, VP - .06)
caixa("led_gabinete", (VX0 + .04, vy + .04, VZ0 - .006), (VX1 - .04, vy + .05, VZ0), M["LED"], C_MOV)
caixa("bancada", (VX0 - .02, vy - .02, VZ1), (VX1 + .02, 0, VZ1 + .03), M["Bancada"], C_MOV)
BZ = VZ1 + .03
caixa("cuba_base", (1.02, -.37, BZ), (1.38, -.09, BZ + .02), M["Porcelana"], C_MOV)
caixa("cuba_parede_f", (1.00, -.39, BZ + .02), (1.40, -.37, BZ + .14), M["Porcelana"], C_MOV)
caixa("cuba_parede_t", (1.00, -.09, BZ + .02), (1.40, -.07, BZ + .14), M["Porcelana"], C_MOV)
caixa("cuba_parede_e", (1.00, -.37, BZ + .02), (1.02, -.09, BZ + .14), M["Porcelana"], C_MOV)
caixa("cuba_parede_d", (1.38, -.37, BZ + .02), (1.40, -.09, BZ + .14), M["Porcelana"], C_MOV)
caixa("torneira_base", (1.185, -.04, BZ + .22), (1.215, -.008, BZ + .25), M["Inox"], C_MOV)
caixa("torneira_bico", (1.185, -.20, BZ + .22), (1.215, -.04, BZ + .245), M["Inox"], C_MOV)

# ---- espelheira com 2 portas espelhadas + LED
EX0, EX1, EZ0, EZ1, EP = .65, 1.75, 1.20, 1.90, .15
ey = -EP
caixa_modulo("espelheira", EX0, EX1, EZ0, EZ1, ey + ESP, 0, prateleiras=1, laterais_mdf=(True, True))
for lado, (a, b) in (("esquerda", (EX0, (EX0 + EX1) / 2)), ("direita", ((EX0 + EX1) / 2, EX1))):
    p = porta(a, b, EZ0, EZ1, ey, lado)
    caixa(f"espelho_{p.name}", (a + .02, ey - ESP - .003, EZ0 + .02), (b - .02, ey - ESP, EZ1 - .02), M["Espelho"], C_MOV, pai=p)
caixa("led_espelheira", (EX0 + .03, ey + .03, EZ0 - .006), (EX1 - .03, ey + .04, EZ0), M["LED"], C_MOV)
caixa("led_espelheira_topo", (EX0 + .03, ey + .03, EZ1), (EX1 - .03, ey + .04, EZ1 + .006), M["LED"], C_MOV)

# ---- vaso sanitário (grupo)
g = grupo("eletro_vaso", "Vaso")
VC = 2.18
caixa("vaso_pe", (VC - .16, -.62, 0), (VC + .16, -.18, .36), M["Porcelana"], C_ELE, pai=g)
caixa("vaso_assento", (VC - .19, -.68, .36), (VC + .19, -.16, .41), M["Porcelana"], C_ELE, pai=g)
caixa("vaso_caixa", (VC - .19, -.18, .36), (VC + .19, -.02, .78), M["Porcelana"], C_ELE, pai=g)
caixa("vaso_botao", (VC - .03, -.12, .78), (VC + .03, -.06, .79), M["Inox"], C_ELE, pai=g)
caixa("papeleira", (1.92, -.50, .62), (1.95, -.40, .66), M["Inox"], C_AMB)

# ---- box de vidro (grupo) + chuveiro
SX0 = 2.60
caixa("piso_box", (SX0, -1.2, 0), (LARG, 0, .005), M["Azulejo"], C_AMB)
caixa("chuveiro_cano", (3.0, -.04, 1.85), (3.03, -.008, 2.15), M["Inox"], C_AMB)
caixa("chuveiro_braco", (3.0, -.30, 2.12), (3.03, -.04, 2.15), M["Inox"], C_AMB)
caixa("chuveiro_ducha", (2.89, -.42, 2.09), (3.14, -.17, 2.11), M["Inox"], C_AMB)
g = grupo("eletro_box", "Box")
caixa("box_vidro_lateral", (SX0, -1.2, .005), (SX0 + .008, -.0, 2.0), M["Vidro_Box"], C_ELE, pai=g)
caixa("box_vidro_frente_fixo", (SX0, -1.208, .005), (SX0 + .40, -1.2, 2.0), M["Vidro_Box"], C_ELE, pai=g)
caixa("box_vidro_frente_correr", (SX0 + .36, -1.226, .005), (LARG - .01, -1.218, 2.0), M["Vidro_Box"], C_ELE, pai=g)
caixa("box_trilho", (SX0, -1.235, 2.0), (LARG, -1.195, 2.03), M["Inox"], C_ELE, pai=g)
caixa("box_puxador", (SX0 + .40, -1.25, .9), (SX0 + .42, -1.226, 1.3), M["Inox"], C_ELE, pai=g)

caixa("toalheiro", (TX1 + .02, -.36, 1.55), (TX1 + .06, -.06, 1.57), M["Inox"], C_AMB)
caixa("toalha", (TX1 + .03, -.34, 1.10), (TX1 + .05, -.08, 1.55), M["Toalha"], C_AMB)
caixa("tapete", (.85, -1.05, 0), (1.55, -.55, .01), M["Toalha"], C_AMB)

finalizar(
    "banheiro",
    cam_render=(2.3, -2.45, 1.55), alvo=(1.4, -.4, 1.05), lente=22,
    cam_frente=(1.7, -2.5, 1.6), cam_cima=(1.7, -1.3, 4.6), cam_dentro=(1.6, -1.9, 1.6),
    luzes=[
        ("luz_teto", (1.5, -1.0, PE_DIREITO - .05), (0, 0, 0), 1.6, 90),
        ("luz_box", (3.0, -.6, PE_DIREITO - .05), (0, 0, 0), .8, 30),
        ("luz_preenchimento", (1.7, -2.5, 1.8), (math.radians(80), 0, 0), 2.0, 40, (.92, .95, 1)),
    ],
)
