"""Raster favicons + logo from the brand mark (packages/ui/mark.ts): the paper-white arrow „a“ on an ink tile.

Run: python3 scripts/brand-icons.py  (Pillow). Writes:
  app/icon.svg, app/favicon.ico (16/32/48), app/apple-icon.png (180), app/icon1.png (96), app/icon2.png (192),
  public/icon-512.png + public/icon-maskable-512.png (web manifest), public/logo.png (512, schema.org logo),
  public/apple-touch-icon.png (180, for clients that ask for the root path).
The PNGs are full-bleed squares (Google and phones round the corners themselves).
"""
import re
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
mark = (ROOT / 'packages/ui/mark.ts').read_text()
POINTS = [(float(x), float(y)) for x, y in re.findall(r'\[([\d.]+), ([\d.]+)\]', re.search(r'MARK_POINTS = \[(.+)\] as const', mark).group(1))]
PATH = re.search(r"MARK_PATH = '([^']+)'", mark).group(1)
INK = re.search(r"MARK_INK = '(#\w+)'", mark).group(1)
PAPER = re.search(r"MARK_PAPER = '(#\w+)'", mark).group(1)
X0, X1 = min(p[0] for p in POINTS), max(p[0] for p in POINTS)
Y0, Y1 = min(p[1] for p in POINTS), max(p[1] for p in POINTS)
SS = 16  # supersampling


def tile(size: int, share: float) -> Image.Image:
    """The arrow centred on a full square; `share` = its height as a share of the side."""
    n = size * SS
    k = n * share / (Y1 - Y0)
    ox, oy = (n - (X1 - X0) * k) / 2, (n - (Y1 - Y0) * k) / 2
    im = Image.new('RGB', (n, n), INK)
    ImageDraw.Draw(im).polygon([(ox + (x - X0) * k, oy + (y - Y0) * k) for x, y in POINTS], fill=PAPER)
    return im.resize((size, size), Image.BOX).convert('RGBA')   # Next.js reads the .ico only as RGBA


def main() -> None:
    assert len(POINTS) == 10, POINTS
    app, pub = ROOT / 'app', ROOT / 'public'
    (app / 'icon.svg').write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 0 64 64"><rect x="-4" width="64" height="64" rx="14" fill="{INK}"/>'
        f'<path d="{PATH}" fill="{PAPER}"/></svg>\n')
    ico = [tile(16, 0.72), tile(32, 0.66), tile(48, 0.6)]   # tabs don't crop: a bigger arrow at 16/32
    ico[-1].save(app / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)], append_images=ico[:-1])
    tile(180, 0.54).save(app / 'apple-icon.png')
    tile(180, 0.54).save(pub / 'apple-touch-icon.png')
    tile(96, 0.56).save(app / 'icon1.png')
    tile(192, 0.56).save(app / 'icon2.png')
    tile(512, 0.54).save(pub / 'icon-512.png')
    tile(512, 0.42).save(pub / 'icon-maskable-512.png')   # Android masks to a circle: keep it in the safe zone
    tile(512, 0.54).save(pub / 'logo.png')


if __name__ == '__main__':
    main()
