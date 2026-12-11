"""Converte fotos para WebP em dois tamanhos (1600px e 800px).

Uso:
    python scripts/otimizar_fotos.py <pasta-de-origem> <ambiente>

Exemplo (fotos novas de cozinha):
    python scripts/otimizar_fotos.py "C:/Fotos/novas" cozinhas

Gera public/assets/img/<ambiente>/<nome>.webp e <nome>-800.webp.
Depois, adicione os nomes em src/dados/site.json e rode npm run imagens.
"""
import sys
from pathlib import Path
from PIL import Image, ImageOps

RAIZ = Path(__file__).resolve().parent.parent
TAMANHOS = {"": 1600, "-800": 800}


def otimizar(origem: Path, destino: Path) -> None:
    destino.mkdir(parents=True, exist_ok=True)
    for foto in sorted(origem.iterdir()):
        if foto.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
            continue
        img = ImageOps.exif_transpose(Image.open(foto)).convert("RGB")
        for sufixo, lado in TAMANHOS.items():
            copia = img.copy()
            copia.thumbnail((lado, lado), Image.LANCZOS)
            copia.save(destino / f"{foto.stem}{sufixo}.webp", "WEBP", quality=78, method=6)
        print("ok", foto.name)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    otimizar(Path(sys.argv[1]), RAIZ / "public" / "assets" / "img" / sys.argv[2])
