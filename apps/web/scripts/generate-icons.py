"""
Génère les icônes de l'appli installable (écran d'accueil iPhone / Android) dans public/icons/.

Usage, depuis apps/web :  python scripts/generate-icons.py
Prérequis : Python 3 et Pillow (pip install pillow).

Logo personnalisé : déposer un PNG carré (1024 x 1024 conseillé, fond plein, sans transparence
sur les bords) sous apps/web/scripts/logo.png, puis relancer ce script. Sans ce fichier, le logo
par défaut (égaliseur coloré de l'accueil sur fond sombre) est dessiné.
"""
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "public" / "icons"
CUSTOM = HERE / "logo.png"
BG = (10, 10, 11)  # --color-bg du thème sombre
BARS = [  # mêmes couleurs que l'égaliseur de l'accueil
    ((124, 92, 255), 0.62),
    ((217, 70, 239), 0.88),
    ((255, 122, 69), 0.50),
    ((34, 211, 238), 0.76),
    ((250, 204, 21), 0.62),
]
SS = 4  # suréchantillonnage pour des bords lisses


def draw_logo(size: int, safe: float) -> Image.Image:
    """Logo sur fond plein. `safe` : part du côté occupée par le dessin (zone sûre)."""
    big = size * SS
    img = Image.new("RGB", (big, big), BG)
    if CUSTOM.exists():
        logo = Image.open(CUSTOM).convert("RGBA")
        inner = round(big * safe)
        logo = logo.resize((inner, inner), Image.LANCZOS)
        img.paste(logo, ((big - inner) // 2, (big - inner) // 2), logo)
        return img.resize((size, size), Image.LANCZOS)
    d = ImageDraw.Draw(img)
    box = big * safe
    n = len(BARS)
    gap = box * 0.07
    w = (box - gap * (n - 1)) / n
    left = (big - box) / 2
    bottom = (big + box * 0.8) / 2
    for i, (color, h) in enumerate(BARS):
        x0 = left + i * (w + gap)
        y0 = bottom - box * 0.8 * h
        d.rounded_rectangle([x0, y0, x0 + w, bottom], radius=w / 2, fill=color)
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    # « any » : l'appareil affiche l'image telle quelle (Android arrondit les coins lui-même).
    for s in (192, 512):
        draw_logo(s, 0.62).save(OUT / f"icon-{s}.png", optimize=True)
    # « maskable » : Android peut découper en cercle ou en goutte, dessin dans les 80 % centraux.
    for s in (192, 512):
        draw_logo(s, 0.50).save(OUT / f"icon-maskable-{s}.png", optimize=True)
    # iPhone : fond plein obligatoire (iOS arrondit lui-même les coins).
    draw_logo(180, 0.62).save(OUT / "apple-touch-icon.png", optimize=True)
    # Onglet du navigateur.
    draw_logo(32, 0.80).save(OUT / "favicon-32.png", optimize=True)
    print(f"Icônes écrites dans {OUT}")


if __name__ == "__main__":
    main()
