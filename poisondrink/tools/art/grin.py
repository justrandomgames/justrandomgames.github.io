"""Make the laughing sea monster (art/sea-monster-grin.webp) from art/sea-monster.webp, by swinging its
lower jaw open. Everything else stays the same, so the two pictures can be swapped without a jump.

    ~/.venvs/snack-art/bin/python tools/art/grin.py

The points below are measured on the picture mirrored to face left. Remeasure them after a reseed.
"""
from math import cos, radians, sin
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageOps

ART = Path(__file__).resolve().parents[2] / "art"
UP = 4  # work this much bigger, for smooth edges
OPEN = 21  # degrees
HINGE = (178, 146)
JAW = [(100, 153), (109, 161), (118, 162.5), (126, 160.5), (136, 156.5), (145, 152), (154, 148.5), (166, 146),
       (178, 145), (187, 151), (172, 155), (144, 161), (126, 168), (114, 168.5), (104, 163)]
LIP = JAW[:9]  # the jaw's top edge, front to back
GONE = LIP + [(190, 153), (172, 158), (144, 165), (126, 172), (112, 172), (99, 165)]  # the old jaw, with its edge
CORNER = (124, 172)  # how far back the open front of the mouth goes
TONGUE = [(122, 175), (134, 164), (150, 157), (164, 153), (160, 162), (146, 170), (130, 180)]


def big(points):
    return [(x * UP, y * UP) for x, y in points]


def turned(points):
    c, s = cos(radians(OPEN)), sin(radians(OPEN))
    return [(HINGE[0] + (x - HINGE[0]) * c + (y - HINGE[1]) * s, HINGE[1] - (x - HINGE[0]) * s + (y - HINGE[1]) * c)
            for x, y in points]


def shape(size, points, blur=UP * 0.6):
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).polygon(big(points), fill=255)
    return mask.filter(ImageFilter.GaussianBlur(blur))


def main():
    small = ImageOps.mirror(Image.open(ART / "sea-monster.webp").convert("RGBA"))
    img = small.resize((small.width * UP, small.height * UP), Image.LANCZOS)
    clear = Image.new("RGBA", img.size, (0, 0, 0, 0))
    jaw_mask = shape(img.size, JAW)
    jaw = Image.composite(img, clear, jaw_mask)
    jaw = jaw.rotate(OPEN, Image.BICUBIC, center=big([HINGE])[0])
    out = Image.composite(clear, img, shape(img.size, GONE))

    # The mouth runs from just under the upper lip to the lowered jaw.
    mouth = clear.copy()
    mouth.paste((92, 14, 26, 255), mask=shape(img.size, [(x, y - 4) for x, y in LIP[1:]] + turned(LIP)[:0:-1] + [CORNER]))
    mouth.paste((226, 84, 96, 255), mask=shape(img.size, TONGUE, UP * 1.2))
    under = Image.alpha_composite(mouth, jaw)
    out = Image.alpha_composite(under, out)
    ImageOps.mirror(out.resize(small.size, Image.LANCZOS)).save(ART / "sea-monster-grin.webp", "WEBP", quality=80, method=6, exact=False)


if __name__ == "__main__":
    main()
