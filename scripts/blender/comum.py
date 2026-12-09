"""Biblioteca comum dos ambientes 3D (rodar dentro do Blender).

Cada ambiente (cozinha.py, sala.py, ...) faz:
    C_AMB, C_MOV, C_ELE, C_AUX, M = iniciar()
    ... monta peças com caixa/porta/gaveta/caixa_modulo/grupo ...
    finalizar("sala", cam_loc=(x, y, z), alvo=(x, y, z), ...)

Convenções (contrato com assets/js/explorar3d.js): docs/superpowers/specs/2026-12-08-explorar-3d-design.md
Blender usa Z para cima e a frente dos móveis olha para -Y (no glTF: Y para cima, frente = +Z).
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np

RAIZ = Path(__file__).resolve().parents[2]
SEM_RENDER = "--sem-render" in sys.argv
FOLGA = 0.003  # fresta entre portas
ESP = 0.018    # espessura do MDF

C_AMB = C_MOV = C_ELE = C_AUX = None
M = {}
cont = {"porta": 0, "gaveta": 0, "pux": 0}


# ---------------------------------------------------------------- utilidades
def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def colecao(nome):
    c = bpy.data.collections.new(nome)
    bpy.context.scene.collection.children.link(c)
    return c


def caixa(nome, minimo, maximo, mat, col, origem=(0, 0, 0), pai=None):
    """Caixa entre os cantos `minimo` e `maximo` (coords do mundo), com a origem do objeto em `origem`."""
    me = bpy.data.meshes.new(nome)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    (x0, y0, z0), (x1, y1, z1) = minimo, maximo
    for v in bm.verts:
        v.co.x = (x0 if v.co.x < 0 else x1) - origem[0]
        v.co.y = (y0 if v.co.y < 0 else y1) - origem[1]
        v.co.z = (z0 if v.co.z < 0 else z1) - origem[2]
    # UV em metros (box mapping simples) para texturas não esticarem
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        for l in f.loops:
            co = l.vert.co
            if abs(n.z) > .5:
                l[uv].uv = (co.x, co.y)
            elif abs(n.x) > .5:
                l[uv].uv = (co.y, co.z)
            else:
                l[uv].uv = (co.x, co.z)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(nome, me)
    ob.location = origem
    ob.data.materials.append(mat)
    col.objects.link(ob)
    if pai is not None:
        bpy.context.view_layer.update()  # garante matrix_world atual do pai
        ob.parent = pai
        ob.matrix_parent_inverse = pai.matrix_world.inverted()
    return ob


def vazio(nome, loc, col, pai=None):
    ob = bpy.data.objects.new(nome, None)
    ob.location = loc
    ob.empty_display_size = .1
    col.objects.link(ob)
    if pai is not None:
        ob.parent = pai
    return ob


# ---------------------------------------------------------------- materiais
def material(nome, cor, rug=.5, metal=0.0, emissao=None, forca=0.0, imagem=None, escala_uv=1.0):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    n = m.node_tree.nodes
    b = n["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*cor, 1)
    b.inputs["Roughness"].default_value = rug
    b.inputs["Metallic"].default_value = metal
    if emissao:
        b.inputs["Emission Color"].default_value = (*emissao, 1)
        b.inputs["Emission Strength"].default_value = forca
    if imagem is not None:
        tex = n.new("ShaderNodeTexImage")
        tex.image = imagem
        m.node_tree.links.new(tex.outputs["Color"], b.inputs["Base Color"])
        if escala_uv != 1.0:
            mp = n.new("ShaderNodeMapping")
            mp.inputs["Scale"].default_value = (escala_uv, escala_uv, 1)
            co = n.new("ShaderNodeTexCoord")
            m.node_tree.links.new(co.outputs["UV"], mp.inputs["Vector"])
            m.node_tree.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
    return m


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + .055) / 1.055) ** 2.4 if x > .04045 else x / 12.92 for x in c)


def imagem(nome, rgb_array):
    """Cria imagem empacotada a partir de array (h, w, 3) em 0..1 (sRGB)."""
    h, w, _ = rgb_array.shape
    img = bpy.data.images.new(nome, w, h, alpha=False)
    px = np.ones((h, w, 4), dtype=np.float32)
    px[..., :3] = rgb_array[::-1]  # Blender guarda de baixo para cima
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


def textura_madeira(nome, base_hex, veio_hex, s=1024, semente=1):
    """Veio vertical (ao longo da altura da porta), repetível a cada 1 m."""
    rng = np.random.default_rng(semente)
    y, x = np.mgrid[0:s, 0:s] / s
    base = np.array([int(base_hex[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    veio = np.array([int(veio_hex[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    ondula = np.sin(y * 2 * math.pi * 2 + rng.uniform(0, 6)) * .015 + np.sin(y * 2 * math.pi * 5) * .006
    fx = (x + ondula) * 60
    linhas = (np.sin(fx * 2 * math.pi) * .5 + .5) ** 6
    finas = (np.sin(fx * 2 * math.pi * 3.7 + 1.3) * .5 + .5) ** 10 * .5
    mancha = np.sin(x * 2 * math.pi * 3 + 1) * .5 + .5
    t = np.clip(linhas * .55 + finas + mancha * .15 + rng.normal(0, .025, (s, s)), 0, 1)[..., None]
    return imagem(nome, np.clip(base * (1 - t) + veio * t, 0, 1))


def textura_piso():
    """Tábuas de madeira clara (1 m x 1 m de textura, réguas de 0,20 m)."""
    rng = np.random.default_rng(4)
    s = 1024
    y, x = np.mgrid[0:s, 0:s] / s
    regua = np.floor(x * 5)
    tom = rng.uniform(.85, 1.05, 5)[regua.astype(int)]
    veio = (np.sin(((x * 5) % 1 * 70 + np.sin(y * 6 + regua) * 2) * math.pi) * .5 + .5) ** 4
    ruido = rng.normal(0, .02, (s, s))
    base = np.array([.72, .58, .43])
    cor = base[None, None, :] * (tom * (.9 + .1 * veio) + ruido)[..., None]
    junta = (np.abs((x * 5) % 1) < .006)
    cor[junta] *= .55
    return imagem("piso_madeira", np.clip(cor, 0, 1))


def textura_azulejo():
    """Metrô branco 7,5 x 15 cm com rejunte (1 m de textura)."""
    s = 1024
    y, x = np.mgrid[0:s, 0:s] / s
    linha = np.floor(y / .075)
    xd = (x + (linha % 2) * .075) % .15
    yd = y % .075
    rejunte = (xd < .004) | (yd < .004)
    cor = np.full((s, s, 3), .93)
    cor[rejunte] = .78
    cor += np.random.default_rng(2).normal(0, .008, (s, s))[..., None]
    return imagem("azulejo_metro", np.clip(cor, 0, 1))




def iniciar(mdf=("mdf_carvalho_hanover", "#b89470", "#7f5e40")):
    """Cena vazia + coleções + materiais padrão. Devolve (C_AMB, C_MOV, C_ELE, C_AUX, M)."""
    global C_AMB, C_MOV, C_ELE, C_AUX, M
    limpar()
    C_AMB, C_MOV, C_ELE, C_AUX = colecao("Ambiente"), colecao("Moveis"), colecao("Eletros"), colecao("Cameras")
    cont.update(porta=0, gaveta=0, pux=0)
    M = {
        "MDF": material("MDF", (1, 1, 1), rug=.5, imagem=textura_madeira(*mdf)),
        "MDF_Interno": material("MDF_Interno", srgb("#f1efea"), rug=.7),
        "Puxador": material("Puxador", srgb("#1b1b1b"), rug=.35, metal=.6),
        "Bancada": material("Bancada", srgb("#d8d4cd"), rug=.22),
        "Parede": material("Parede", srgb("#dcd7cf"), rug=.9),
        "Piso": material("Piso", (1, 1, 1), rug=.55, imagem=textura_piso()),
        "Azulejo": material("Azulejo", (1, 1, 1), rug=.15, imagem=textura_azulejo()),
        "Inox": material("Inox", srgb("#c9ccd0"), rug=.25, metal=1),
        "Vidro_Preto": material("Vidro_Preto", srgb("#0e0f11"), rug=.08),
        "Borracha": material("Borracha", srgb("#202020"), rug=.8),
        "LED": material("LED", srgb("#ffd59a"), rug=.5, emissao=srgb("#ffcf8a"), forca=8),
        "Rodape": material("Rodape", srgb("#d9d5cd"), rug=.6),
    }
    return C_AMB, C_MOV, C_ELE, C_AUX, M


def mat(nome, cor_hex, rug=.5, metal=0.0, emissao=None, forca=0.0):
    """Material extra (tecido, vidro, porcelana...) registrado em M."""
    M[nome] = material(nome, srgb(cor_hex), rug=rug, metal=metal,
                       emissao=srgb(emissao) if emissao else None, forca=forca)
    return M[nome]


def ambiente(larg, prof, pe_direito=2.7, paredes=("fundo", "esquerda", "direita")):
    """Piso + paredes (sem teto, para a vista de cima). Fundo em y=0, sala para -y."""
    caixa("piso", (-.1, -prof, -.02), (larg + .1, .1, 0), M["Piso"], C_AMB)
    if "fundo" in paredes:
        caixa("parede_fundo", (-.1, 0, 0), (larg + .1, .12, pe_direito), M["Parede"], C_AMB)
    if "esquerda" in paredes:
        caixa("parede_esquerda", (-.12, -prof, 0), (0, .12, pe_direito), M["Parede"], C_AMB)
    if "direita" in paredes:
        caixa("parede_direita", (larg, -prof, 0), (larg + .12, .12, pe_direito), M["Parede"], C_AMB)


def proximo(tipo):
    cont[tipo] += 1
    return cont[tipo]


def puxador(pai, x0, x1, z0, z1, y_frente, vertical, pos):
    """Barra de puxador filha da porta/gaveta."""
    n = proximo("pux")
    if vertical:
        cx = pos
        caixa(f"puxador_{n}", (cx - .006, y_frente - .028, (z0 + z1) / 2 - .09), (cx + .006, y_frente - .006, (z0 + z1) / 2 + .09),
              M["Puxador"], C_MOV, pai=pai)
    else:
        cz = pos
        caixa(f"puxador_{n}", ((x0 + x1) / 2 - .12, y_frente - .028, cz - .006), ((x0 + x1) / 2 + .12, y_frente - .006, cz + .006),
              M["Puxador"], C_MOV, pai=pai)


def porta(x0, x1, z0, z1, y_frente, abre):
    """Porta de 18 mm; origem na dobradiça. abre: esquerda|direita (gira em Z no Blender) ou cima (gira em X)."""
    n = proximo("porta")
    if abre == "esquerda":
        origem = (x0, y_frente, (z0 + z1) / 2)
    elif abre == "direita":
        origem = (x1, y_frente, (z0 + z1) / 2)
    else:
        origem = ((x0 + x1) / 2, y_frente, z1)
    p = caixa(f"porta_{n}", (x0 + FOLGA, y_frente - ESP, z0 + FOLGA), (x1 - FOLGA, y_frente, z1 - FOLGA), M["MDF"], C_MOV, origem=origem)
    p["abre"] = abre
    p["angulo"] = 100 if abre != "cima" else 80
    if abre == "esquerda":
        puxador(p, x0, x1, z0, z1, y_frente - ESP, True, x1 - .04)
    elif abre == "direita":
        puxador(p, x0, x1, z0, z1, y_frente - ESP, True, x0 + .04)
    else:
        puxador(p, x0, x1, z0, z1, y_frente - ESP, False, z0 + .04)
    return p


def gaveta(x0, x1, z0, z1, y_frente, profundidade):
    """Gaveta: frente + caixa interna (vê-se o fundo e as laterais ao abrir)."""
    n = proximo("gaveta")
    g = caixa(f"gaveta_{n}", (x0 + FOLGA, y_frente - ESP, z0 + FOLGA), (x1 - FOLGA, y_frente, z1 - FOLGA), M["MDF"], C_MOV,
              origem=((x0 + x1) / 2, y_frente, (z0 + z1) / 2))
    g["curso"] = round(profundidade * .75, 3)
    ix0, ix1, iz0, iz1 = x0 + .04, x1 - .04, z0 + .03, z1 - .04
    y_ini, y_fim = y_frente, y_frente + profundidade - .06
    caixa(f"gaveta_{n}_fundo", (ix0, y_ini, iz0), (ix1, y_fim, iz0 + .012), M["MDF_Interno"], C_MOV, pai=g)
    caixa(f"gaveta_{n}_lat_e", (ix0, y_ini, iz0), (ix0 + .012, y_fim, iz1), M["MDF_Interno"], C_MOV, pai=g)
    caixa(f"gaveta_{n}_lat_d", (ix1 - .012, y_ini, iz0), (ix1, y_fim, iz1), M["MDF_Interno"], C_MOV, pai=g)
    caixa(f"gaveta_{n}_traseira", (ix0, y_fim - .012, iz0), (ix1, y_fim, iz1), M["MDF_Interno"], C_MOV, pai=g)
    puxador(g, x0, x1, z0, z1, y_frente - ESP, False, z1 - .045)
    return g


def caixa_modulo(nome, x0, x1, z0, z1, y0, y1, prateleiras=1, laterais_mdf=(False, False)):
    """Carcaça aberta: laterais, base, topo, fundo e prateleiras (interior branco)."""
    me, md = (M["MDF"] if laterais_mdf[0] else M["MDF_Interno"]), (M["MDF"] if laterais_mdf[1] else M["MDF_Interno"])
    caixa(f"{nome}_lat_e", (x0, y0, z0), (x0 + ESP, y1, z1), me, C_MOV)
    caixa(f"{nome}_lat_d", (x1 - ESP, y0, z0), (x1, y1, z1), md, C_MOV)
    caixa(f"{nome}_base", (x0 + ESP, y0, z0), (x1 - ESP, y1, z0 + ESP), M["MDF_Interno"], C_MOV)
    caixa(f"{nome}_topo", (x0 + ESP, y0, z1 - ESP), (x1 - ESP, y1, z1), M["MDF_Interno"], C_MOV)
    caixa(f"{nome}_fundo", (x0 + ESP, y1 - .006, z0 + ESP), (x1 - ESP, y1, z1 - ESP), M["MDF_Interno"], C_MOV)
    for i in range(prateleiras):
        z = z0 + (z1 - z0) * (i + 1) / (prateleiras + 1)
        caixa(f"{nome}_prat_{i + 1}", (x0 + ESP, y0 + .03, z), (x1 - ESP, y1 - .006, z + ESP), M["MDF_Interno"], C_MOV)



def grupo(nome, rotulo=None):
    """Nó pai de um item que pode ser ligado/desligado no site (eletro_*). `rotulo` = nome exibido no botão."""
    ob = vazio(nome, (0, 0, 0), C_ELE)
    if rotulo:
        ob["rotulo"] = rotulo
    return ob


def luz_area(nome, loc, rot, tam, forca, cor=(1, .96, .9)):
    d = bpy.data.lights.new(nome, "AREA")
    d.size, d.energy, d.color = tam, forca, cor
    ob = bpy.data.objects.new(nome, d)
    ob.location, ob.rotation_euler = loc, rot
    C_AUX.objects.link(ob)
    return ob


def finalizar(nome, cam_render, alvo, cam_frente, cam_cima, cam_dentro, luzes, lente=26, fundo_forca=.18):
    """Câmeras sugeridas, luzes, render Cycles (salvo como PNG), .blend e GLB."""
    cena = bpy.context.scene
    vazio("cam_alvo", alvo, C_AUX)
    vazio("cam_frente", cam_frente, C_AUX)
    vazio("cam_cima", cam_cima, C_AUX)
    vazio("cam_dentro", cam_dentro, C_AUX)

    mundo = bpy.data.worlds.new("Mundo")
    cena.world = mundo
    mundo.use_nodes = True
    mundo.node_tree.nodes["Background"].inputs["Color"].default_value = (.85, .88, .92, 1)
    mundo.node_tree.nodes["Background"].inputs["Strength"].default_value = fundo_forca
    for args in luzes:
        luz_area(*args)

    cam_d = bpy.data.cameras.new("Camera")
    cam_d.lens = lente
    cam = bpy.data.objects.new("Camera_Render", cam_d)
    cam.location = cam_render
    C_AUX.objects.link(cam)
    tr = cam.constraints.new("TRACK_TO")
    tr.target = bpy.data.objects["cam_alvo"]
    cena.camera = cam

    cena.render.engine = "CYCLES"
    cena.cycles.samples = 96
    cena.cycles.use_denoising = True
    cena.render.resolution_x, cena.render.resolution_y = 1600, 1000
    cena.view_settings.view_transform = "AgX"
    cena.view_settings.look = "AgX - Medium High Contrast"

    bpy.ops.wm.save_as_mainfile(filepath=str(RAIZ / f"scripts/blender/{nome}.blend"))
    if not SEM_RENDER:
        (RAIZ / "assets/img/3d").mkdir(parents=True, exist_ok=True)
        cena.render.filepath = str(RAIZ / f"assets/img/3d/{nome}-render.png")
        bpy.ops.render.render(write_still=True)

    (RAIZ / "assets/3d").mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    for ob in C_AUX.objects:
        if ob.type in {"LIGHT", "CAMERA"}:
            ob.select_set(False)
    bpy.ops.export_scene.gltf(
        filepath=str(RAIZ / f"assets/3d/{nome}.glb"),
        export_format="GLB", use_selection=True, export_extras=True, export_yup=True,
        export_apply=True, export_cameras=False, export_lights=False, export_image_format="WEBP",
    )
    print(f"OK {nome} gerada")
