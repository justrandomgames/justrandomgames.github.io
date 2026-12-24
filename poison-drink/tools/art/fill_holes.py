"""Fill holes that the Vision cutout punched through a solid object (the canopy), so the
background doesn't show through it. Not for the drinks: their clear glass should stay see-through.

Usage: python3 tools/art/fill_holes.py art/canopy.webp

A hole is a see-through patch fully surrounded by the object. It's filled by repeatedly averaging
the colour of its opaque neighbours, working inward from its edge.
"""
import sys

import numpy as np
from PIL import Image
from scipy import ndimage


def fill_holes(img: Image.Image) -> Image.Image:
    rgba = np.asarray(img.convert("RGBA")).astype(np.float32)
    solid = rgba[..., 3] > 128
    holes = ndimage.binary_fill_holes(solid) & ~solid
    todo = holes.copy()
    rgb = rgba[..., :3]
    known = ~todo
    while todo.any():
        # Average of known 8-neighbours for every unknown pixel that has at least one.
        acc = np.zeros_like(rgb)
        cnt = np.zeros(todo.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == dx == 0:
                    continue
                k = np.roll(np.roll(known, dy, 0), dx, 1)
                acc += np.roll(np.roll(rgb, dy, 0), dx, 1) * k[..., None]
                cnt += k
        edge = todo & (cnt > 0)
        rgb[edge] = acc[edge] / cnt[edge][:, None]
        known |= edge
        todo &= ~edge
    rgba[..., :3] = rgb
    rgba[holes, 3] = 255
    print(f"filled {int(holes.sum())} pixels")
    return Image.fromarray(rgba.astype(np.uint8))


if __name__ == "__main__":
    path = sys.argv[1]
    fill_holes(Image.open(path)).save(path, "WEBP", quality=80, method=6, exact=False)
