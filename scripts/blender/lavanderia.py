"""Lavanderia 3D do site (Blender headless).

Uso (na raiz do projeto):
    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P scripts/blender/lavanderia.py -- [--sem-render]
Saídas: scripts/blender/lavanderia.blend, assets/3d/lavanderia.glb, assets/img/3d/lavanderia-render.png
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comum import *  # noqa: E402,F403

LARG, PROF, PE_DIREITO = 3.1, 3.0, 2.6
BASE_H, RODAPE, BASE_P = .88, .10, .58
C_AMB, C_MOV, C_ELE, C_AUX, M = iniciar()
ambiente(LARG, PROF, PE_DIREITO)
mat("Tanque", "#f3f2ef", rug=.25)
mat("Plastico_Branco", "#f1f1ef", rug=.3)

# ---- armário de vassouras (alto, esquerda): vão livre embaixo + prateleiras em cima
AX0, AX1, AZ1 = 0.0, .60, 2.30
ay = -BASE_P
caixa("vassoureiro_rodape", (AX0, ay + .05, 0), (AX1, -.02, RODAPE), M["Rodape"], C_MOV)
caixa_modulo("vassoureiro", AX0, AX1, RODAPE, AZ1, ay + ESP, 0, prateleiras=0, laterais_mdf=(True, True))
for k, z in enumerate((1.45, 1.80, 2.05)):
    caixa(f"vassoureiro_prat_{k + 1}", (AX0 + ESP, ay + .05, z), (AX1 - ESP, -.006, z + ESP), M["MDF_Interno"], C_MOV)
caixa("vassoureiro_cabide", (AX0 + .05, -.04, 1.25), (AX1 - .05, -.02, 1.27), M["Inox"], C_MOV)
caixa("vassoura_cabo", (AX0 + .15, -.10, .12), (AX0 + .175, -.075, 1.30), M["Borracha"], C_MOV)
caixa("rodo_cabo", (AX0 + .32, -.10, .12), (AX0 + .345, -.075, 1.30), M["Borracha"], C_MOV)
caixa("rodo_base", (AX0 + .22, -.12, .10), (AX0 + .45, -.06, .16), M["Borracha"], C_MOV)
porta(AX0, (AX0 + AX1) / 2, RODAPE, AZ1, ay, "esquerda")
porta((AX0 + AX1) / 2, AX1, RODAPE, AZ1, ay, "direita")

# ---- bancada: nicho da lava e seca + gabinete do tanque + gaveteiro
NX0, NX1 = .60, 1.30
MODS = [(1.30, 2.20, "tanque"), (2.20, 3.10, "gavetas")]
for i, (x0, x1, tipo) in enumerate(MODS):
    caixa(f"rodape_{i}", (x0, ay + .05, 0), (x1, -.02, RODAPE), M["Rodape"], C_MOV)
    caixa_modulo(f"balcao_{i}", x0, x1, RODAPE, BASE_H, ay, 0, prateleiras=0 if tipo == "gavetas" else 1,
                 laterais_mdf=(True, False))
    if tipo == "tanque":
        porta(x0, (x0 + x1) / 2, RODAPE, BASE_H, ay, "esquerda")
        porta((x0 + x1) / 2, x1, RODAPE, BASE_H, ay, "direita")
    else:
        h = (BASE_H - RODAPE) / 3
        for k in range(3):
            gaveta(x0, x1, RODAPE + k * h, RODAPE + (k + 1) * h, ay, BASE_P)
bpy.data.objects.remove(bpy.data.objects["balcao_0_topo"])  # o tanque ocupa o topo
TZ = BASE_H + .03
caixa("tampo_nicho", (NX0, -.62, BASE_H), (NX1, 0, TZ), M["Bancada"], C_MOV)
caixa("tampo_direita", (2.20, -.62, BASE_H), (LARG, 0, TZ), M["Bancada"], C_MOV)
# tanque de embutir (borda + paredes internas)
caixa("tanque_fundo", (1.36, -.55, TZ - .26), (2.14, -.05, TZ - .24), M["Tanque"], C_MOV)
caixa("tanque_frente", (1.30, -.62, BASE_H - .26), (2.20, -.55, TZ), M["Tanque"], C_MOV)
caixa("tanque_tras", (1.30, -.05, BASE_H - .26), (2.20, 0, TZ), M["Tanque"], C_MOV)
caixa("tanque_lat_e", (1.30, -.55, BASE_H - .26), (1.36, -.05, TZ), M["Tanque"], C_MOV)
caixa("tanque_lat_d", (2.14, -.55, BASE_H - .26), (2.20, -.05, TZ), M["Tanque"], C_MOV)
caixa("tanque_esfregador", (1.80, -.50, TZ - .08), (2.12, -.10, TZ - .06), M["Tanque"], C_MOV)
caixa("torneira_base", (1.56, -.04, TZ + .25), (1.60, -.008, TZ + .29), M["Inox"], C_MOV)
caixa("torneira_bico", (1.56, -.25, TZ + .25), (1.60, -.04, TZ + .28), M["Inox"], C_MOV)
caixa("azulejo", (.60, -.008, TZ), (LARG, 0, 1.50), M["Azulejo"], C_AMB)

# ---- aéreos com LED
UZ0, UZ1, UP = 1.55, 2.30, .35
uy = -UP
for i, (x0, x1) in enumerate(((.60, 1.30), (1.30, 2.20), (2.20, 3.10))):
    caixa_modulo(f"aereo_{i}", x0, x1, UZ0, UZ1, uy, 0, prateleiras=1, laterais_mdf=(False, i == 2))
    if i == 0:
        porta(x0, x1, UZ0, UZ1, uy, "cima")
    else:
        porta(x0, (x0 + x1) / 2, UZ0, UZ1, uy, "esquerda")
        porta((x0 + x1) / 2, x1, UZ0, UZ1, uy, "direita")
    caixa(f"led_{i + 1}", (x0 + .03, uy + .04, UZ0 - .006), (x1 - .03, uy + .05, UZ0), M["LED"], C_MOV)

# ---- lava e seca no nicho
g = grupo("eletro_lavadora", "Lava e seca")
caixa("lavadora_corpo", (NX0 + .05, -.62, 0), (NX1 - .05, -.04, .85), M["Plastico_Branco"], C_ELE, pai=g)
caixa("lavadora_painel", (NX0 + .07, -.625, .74), (NX1 - .07, -.62, .82), M["Vidro_Preto"], C_ELE, pai=g)
caixa("lavadora_porta", (NX0 + .17, -.635, .28), (NX1 - .17, -.62, .64), M["Vidro_Preto"], C_ELE, pai=g)
caixa("lavadora_aro", (NX0 + .15, -.628, .26), (NX1 - .15, -.622, .66), M["Inox"], C_ELE, pai=g)

# ---- varal de teto (opcional)
g = grupo("eletro_varal", "Varal")
for k in range(5):
    y = -1.0 - k * .12
    caixa(f"varal_barra_{k}", (.9, y, 2.45), (2.6, y + .015, 2.465), M["Inox"], C_ELE, pai=g)
caixa("varal_suporte_e", (.88, -1.52, 2.465), (.92, -.98, PE_DIREITO), M["Inox"], C_ELE, pai=g)
caixa("varal_suporte_d", (2.58, -1.52, 2.465), (2.62, -.98, PE_DIREITO), M["Inox"], C_ELE, pai=g)

finalizar(
    "lavanderia",
    cam_render=(2.85, -2.85, 1.7), alvo=(1.4, -.35, 1.15), lente=22,
    cam_frente=(1.55, -2.9, 1.6), cam_cima=(1.55, -1.2, 4.5), cam_dentro=(1.6, -1.7, 1.6),
    luzes=[
        ("luz_teto", (1.55, -1.0, PE_DIREITO - .05), (0, 0, 0), 1.6, 90),
        ("luz_janela", (.15, -1.6, 1.6), (0, math.radians(90), 0), 1.2, 50, (1, .95, .88)),
        ("luz_preenchimento", (1.55, -3.0, 1.8), (math.radians(80), 0, 0), 2.0, 40, (.92, .95, 1)),
    ],
)
