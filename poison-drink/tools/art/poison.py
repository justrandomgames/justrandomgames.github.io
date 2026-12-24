"""Make the poisoned drinks: lay the generated purple fizz (tools/art/fizz.webp) over each safe
drink's rim, so the glass at the reveal is exactly the glass the players saw.

    python3 tools/art/poison.py            # every drink
    python3 tools/art/poison.py lime       # one

Each drink's rim is in prompts.json as "rim": [centre x, rim y, rim width], in the 360 px art.
Redo a drink's rim numbers whenever you regenerate that drink. (Image-to-image with FLUX.1-schnell
was tried first: it keeps the drink's colour from the first step, so the poison never showed.)
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
KEEP = 0.5  # the top share of the fizz picture that is used
ANCHOR = 0.42  # the share of that part that sits above the rim
SPREAD = 1.3  # the fizz is this much wider than the rim, so it spills over the sides


def poison(drink_id, rim):
    cx, y, w = rim
    drink = Image.open(ROOT / f"art/drinks/{drink_id}.webp").convert("RGBA")
    fizz = Image.open(HERE / "fizz.webp").convert("RGBA")
    fizz = fizz.crop(fizz.getchannel("A").getbbox())
    # Only the frothy crown and the start of the drips; the drips fade out down the glass.
    fizz = fizz.crop((0, 0, fizz.width, round(fizz.height * KEEP)))
    alpha = fizz.getchannel("A")
    fade_from = round(fizz.height * 0.6)
    for yy in range(fade_from, fizz.height):
        k = 1 - (yy - fade_from) / (fizz.height - fade_from)
        alpha.paste(alpha.crop((0, yy, fizz.width, yy + 1)).point(lambda a, k=k: int(a * k)), (0, yy))
    fizz.putalpha(alpha)
    width = round(w * SPREAD)
    fizz = fizz.resize((width, round(fizz.height * width / fizz.width)), Image.LANCZOS)
    left, top = round(cx - width / 2), round(y - fizz.height * ANCHOR)

    out = drink.copy()
    # A soft purple glow behind the fizz, so it looks lit from inside like everything else.
    glow = Image.new("RGBA", out.size, (0, 0, 0, 0))
    halo = Image.new("RGBA", fizz.size, (190, 110, 255, 0))
    halo.putalpha(fizz.getchannel("A").point(lambda a: int(a * 0.55)))
    composite(glow, halo, left, top)
    out.alpha_composite(glow.filter(ImageFilter.GaussianBlur(10)))
    composite(out, fizz, left, top)
    out.save(ROOT / f"art/drinks/{drink_id}-poison.webp", "WEBP", quality=80, method=6, exact=False)
    print(f"drinks/{drink_id}-poison: rim {rim}")


def composite(base, img, left, top):
    """alpha_composite refuses negative offsets; crop the part that falls outside."""
    crop = img.crop((max(0, -left), max(0, -top), img.width, img.height))
    base.alpha_composite(crop, (max(0, left), max(0, top)))


def main():
    specs = json.loads((HERE / "prompts.json").read_text())
    ids = sys.argv[1:] or [k.split("/")[1] for k in specs if k.startswith("drinks/") and not k.endswith("-empty")]
    for drink_id in ids:
        poison(drink_id, specs[f"drinks/{drink_id}"]["rim"])


if __name__ == "__main__":
    main()
