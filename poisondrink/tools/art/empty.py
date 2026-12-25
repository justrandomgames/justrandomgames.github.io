"""Make the sipped glasses out of the full ones, so a glass never changes shape when it's emptied.

    python3 tools/art/empty.py            # every drink
    python3 tools/art/empty.py lime       # one

Each empty starts as the full picture. Only the drink itself is painted over with clear glass, so the
outline, stem, handle and garnish are the very same pixels. What to paint is in empty.json, in the
360 px art's coordinates. Redo a drink's entry whenever you regenerate that drink.

    liquid   shapes the drink fills. They may spill past the outline; the picture's own edge clips them.
    keep     shapes in front of the drink that stay as they are (fruit, straws, umbrellas).
    clear    shapes to erase completely (ice cream, whipped cream: anything above the rim that gets eaten).
    rim      [cx, cy, rx, ry]: draw the glass's rim, where the drink hid it.
    straws   [x1, y1, x2, y2, width]: carry a straw on from (x1, y1), where it met the drink, to (x2, y2).
             A sixth number is how often the pattern repeats: 26 px suits stripes, 3 a plain straw.
    move     [{"shape", "to", "tilt", "scale"}]: things that floated in the drink, put down with their middle at
             "to". Nothing may hang in the air or end where the drink used to cut it off, so take only a part that
             looks whole: a half slice, a cherry's stem. "inside" trims the shape.
    mirror   {"shape", "about"}: the part of a slice the drink hid, copied from its other side.
    stick    [x1, y1, x2, y2, width]: what's left of a popsicle.
    pearls   [[x, y, radius]]: what's left of the tapioca.
    leaves   shapes where everything green goes.
    calm     shapes where a trace of something that's gone still shows in the glass.
    glaze    shapes where the glass keeps its relief but loses the drink's colour.
    ribs     shapes where the glass itself is cut or ribbed: the full picture's relief is kept there.
    wash     shapes that turn half clear, for painted glass.
    fill     shapes to make solid, where the cutout left holes in the glass.
    pale     shapes that lose the blue cast of the water around them.
    reach    how far to stretch the drink sideways to the glass's outline, in px. 9 unless it's set.
    tone     the inside's colour, if it isn't clear glass.   rimtone: the rim's.   light: false for no shine.
    depth    how much lighter the bottom of the area is than the top. Below 0 for looking down into a mug.

A shape is ["poly", x, y, x, y, ...], ["oval", cx, cy, rx, ry, degrees] or ["line", width, x, y, x, y, ...].
"""
import json
import math
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
SIZE, FINE = 360, 4  # shapes are drawn 4x larger, then shrunk, for smooth edges
GLASS = (163, 203, 198)  # the same pale glass as the stems and handles
YY, XX = np.mgrid[0:SIZE, 0:SIZE].astype(float)


def mask(shapes, soft=0.6, grow=0):
    img = Image.new("L", (SIZE * FINE, SIZE * FINE), 0)
    d = ImageDraw.Draw(img)
    for kind, *n in shapes or []:
        if kind == "line":
            w, *n = n
            pts = [(n[i] * FINE, n[i + 1] * FINE) for i in range(0, len(n), 2)]
            d.line(pts, fill=255, width=round(w * FINE), joint="curve")
        else:
            if kind == "oval":
                cx, cy, rx, ry, deg = (n + [0])[:5]
                c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
                t = [i * math.tau / 90 for i in range(90)]
                n = [v for a in t for v in (cx + rx * math.cos(a) * c - ry * math.sin(a) * s,
                                            cy + rx * math.cos(a) * s + ry * math.sin(a) * c)]
            pts = [(n[i] * FINE, n[i + 1] * FINE) for i in range(0, len(n), 2)]
            d.polygon(pts, fill=255)
            if grow:
                d.line(pts + pts[:2], fill=255, width=2 * grow * FINE, joint="curve")
    img = img.resize((SIZE, SIZE), Image.BOX).filter(ImageFilter.GaussianBlur(soft))
    return np.asarray(img, float) / 255


def blur(a, r):
    k = np.exp(-0.5 * (np.arange(-3 * r, 3 * r + 1) / r) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        a = sum(w * np.roll(a, i - 3 * r, axis) for i, w in enumerate(k))
    return a


def bump(x, mid, width):
    return np.exp(-(((x - mid) / width) ** 2))


def over(base, top, a):
    return base + (top - base) * np.asarray(a)[..., None]


def to_the_edge(liquid, alpha, reach):
    """Stretch the drink sideways to the glass's outline, so no sliver of colour is left there."""
    out = liquid.copy()
    for y in range(SIZE):
        xs = np.where(liquid[y] > 0.5)[0]
        if not len(xs):
            continue
        for start, step in ((xs[0], -1), (xs[-1], 1)):
            x = start
            while 0 <= x < SIZE and alpha[y, x] > 0:
                x += step
            if abs(x - start) <= reach:
                out[y, min(x, start):max(x, start) + 1] = 1
    return out


def glass(area, spec, drink):
    """Clear glass filling `area`: darker towards the sides, a bright edge, and a soft shine."""
    inside = area > 0.5
    rows = np.where(inside.any(1))[0]
    left, right = np.zeros(SIZE), np.ones(SIZE)
    for y in rows:
        xs = np.where(inside[y])[0]
        left[y], right[y] = xs[0], xs[-1]
    top, bottom = rows[0], rows[-1]
    for side in (left, right):  # smooth over the steps where a handle or a garnish meets the glass
        side[rows] = np.convolve(np.pad(side[rows], 7, "edge"), np.ones(15) / 15, "valid")
    l, r = left[:, None], right[:, None]
    u = (XX - l) / np.maximum(r - l, 1)
    v = (YY - top) / max(bottom - top, 1)
    side = np.minimum(XX - l, r - XX)
    shade = spec.get("depth", 10) * (v - 0.5)
    if spec.get("light", True):
        shade += 20 * bump(side, 0, 1.6) - 20 * bump(side, 4, 5)
        fade = np.clip((v - 0.16) / 0.1, 0, 1) * np.clip((0.72 - v) / 0.3, 0, 1)
        shade += 46 * bump(u, 0.2 + 0.05 * v, 0.045) * fade + 24 * bump(u, 0.84, 0.03) * fade
        shade += -16 * bump(u, 0.62, 0.22) * np.clip(v * 3, 0, 1) + 14 * bump(v, 0.93, 0.1)
    out = np.array(spec.get("tone", GLASS), float) + shade[..., None]
    # The last drops: a little of the drink's own colour at the very bottom.
    return over(out, drink, 0.4 * np.clip((v - 0.9) / 0.1, 0, 1) * spec.get("drops", 1))


def put_down(src, alpha, m):
    """A piece of the full picture, turned, resized and moved: its colours and how solid it is."""
    shape = mask(m["shape"]) * alpha
    if "inside" in m:
        shape *= mask(m["inside"])
    ys, xs = np.where(shape > 0.5)
    cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
    a, k, (tx, ty) = math.radians(m.get("tilt", 0)), 1 / m.get("scale", 1), m["to"]
    c, s = math.cos(a) * k, math.sin(a) * k
    layer = Image.fromarray(np.dstack([src, 255 * shape]).clip(0, 255).astype("uint8"))
    # Colours and edge apart, so nothing from around the piece bleeds into it.
    back = (c, -s, cx - c * tx + s * ty, s, c, cy - s * tx - c * ty)
    layer = np.asarray(layer.transform((SIZE, SIZE), Image.AFFINE, back, Image.BICUBIC), float)
    return layer[..., :3], layer[..., 3] / 255


def draw_stick(line):
    x1, y1, x2, y2, w = line
    length = math.hypot(x2 - x1, y2 - y1)
    dx, dy = (x2 - x1) / length, (y2 - y1) / length
    t = np.clip((XX - x1) * dx + (YY - y1) * dy, 0, length)
    dist = np.hypot(XX - x1 - t * dx, YY - y1 - t * dy)
    s = -(XX - x1) * dy + (YY - y1) * dx
    along = (XX - x1) * dx + (YY - y1) * dy
    shade = 9 * np.sin(s * 1.7 + 0.8 * np.sin(along / 11)) - 60 * np.clip(dist - w / 2 + 2, 0, 1)
    pink = np.clip(1 - along / (0.5 * length), 0, 1)  # stained where the popsicle was
    wood = over(np.full((SIZE, SIZE, 3), (226, 192, 146.0)), np.array([222, 120, 118.0]), 0.55 * pink)
    return wood + shade[..., None], np.clip(w / 2 - dist + 0.5, 0, 1)


def draw_pearls(pearls):
    rgb, a = np.zeros((SIZE, SIZE, 3)), np.zeros((SIZE, SIZE))
    for x, y, r in pearls:
        d = np.hypot(XX - x, YY - y)
        glow = np.exp(-(((XX - x + r * 0.35) ** 2 + (YY - y + r * 0.4) ** 2) / (0.09 * r * r)))
        ball = np.array([46, 27, 20.0]) + (34 * np.clip(d / r, 0, 1) ** 3 + 120 * glow)[..., None]
        one = np.clip(r - d + 0.5, 0, 1)
        rgb, a = over(rgb, ball, one), np.maximum(a, one)
    return rgb, a


def carry_on(rgb, src, straw):
    """Repeat the last stretch of a straw below where it used to meet the drink."""
    x1, y1, x2, y2, w, period = (straw + [26])[:6]
    # The straw's direction above the drink is the same as below it.
    length = math.hypot(x2 - x1, y2 - y1)
    dx, dy = (x2 - x1) / length, (y2 - y1) / length
    t = (XX - x1) * dx + (YY - y1) * dy
    s = -(XX - x1) * dy + (YY - y1) * dx
    back = t - np.ceil(np.maximum(t, 0.01) / period) * period - (2 if period > 9 else 12)
    across = np.clip(s, 2.5 - w / 2, w / 2 - 2.5)  # stay off the straw's own edge, which is ragged
    px = np.clip(np.rint(x1 + back * dx - across * dy), 0, SIZE - 1).astype(int)
    py = np.clip(np.rint(y1 + back * dy + across * dx), 0, SIZE - 1).astype(int)
    a = np.clip(w / 2 - np.abs(s) + 0.5, 0, 1) * np.clip(t + 3, 0, 1) * np.clip(length - t, 0, 1)
    colour = src[py, px]
    if period < 9:  # a plain straw: the same all the way down
        steps = np.arange(4, 16)
        offsets = np.linspace(2.5 - w / 2, w / 2 - 2.5, 12)
        sx = np.rint(x1 - steps[:, None] * dx - offsets * dy).astype(int)
        sy = np.rint(y1 - steps[:, None] * dy + offsets * dx).astype(int)
        line = np.median(src[sy, sx], axis=0)
        colour = np.dstack([np.interp(across, offsets, line[:, c]) for c in range(3)])
    return over(rgb, colour, a * 0.85), a


def empty(name, spec):
    full = np.asarray(Image.open(ROOT / f"art/drinks/{name}.webp").convert("RGBA"), float)
    src, alpha = full[..., :3], np.maximum(full[..., 3] / 255, mask(spec.get("fill")))
    light = src @ np.array([0.3, 0.59, 0.11])
    pale = mask(spec.get("pale"), 1.5)
    src = np.dstack([np.maximum(src[..., 0], pale * 0.84 * src[..., 1:].min(2)), src[..., 1:]])
    keep = mask(spec.get("keep"))
    green = mask(spec.get("leaves")) * np.clip((src[..., 1] - src[..., 2] - 2) / 10, 0, 1)
    green = np.asarray(Image.fromarray((green * 255).astype("uint8")).filter(ImageFilter.MaxFilter(3)), float) / 255
    green = green * (1 - keep)
    gone = np.maximum(mask(spec.get("clear"), grow=3) * (1 - keep), green)
    liquid = to_the_edge(mask(spec["liquid"]), np.where(gone > 0.5, 0, alpha), spec.get("reach", 9))
    area = liquid * (alpha > 0.1)
    paint = liquid * (1 - keep)

    weight = np.clip(paint, 1e-3, 1) * alpha
    drink = np.median(src[(paint > 0.9) & (alpha > 0.9)], axis=0) if paint.max() > 0.9 else np.array(GLASS, float)
    new = glass(area, spec, drink)
    # Fine relief from the full picture: cut patterns, ribs, the rim.
    relief = np.clip(light - blur(light * weight, 5) / np.maximum(blur(weight, 5), 1e-3), -45, 60)
    amount = np.maximum(0.8 * mask(spec.get("ribs"), 4), spec.get("detail", 0.1))
    ring = None
    if "rim" in spec:
        cx, cy, rx, ry = spec["rim"]
        rad = np.sqrt(((XX - cx) / rx) ** 2 + ((YY - cy) / ry) ** 2)
        steep = np.hypot((XX - cx) / rx**2, (YY - cy) / ry**2) / np.maximum(rad, 1e-3)
        ring = (rad - 1) / np.maximum(steep, 1e-4)  # pixels outside (+) or inside (-) the rim
        amount = np.maximum(amount, 0.6 * bump(ring, 0, 5))
    traces = spec.get("clear", []) + spec.get("calm", []) + [t for m in spec.get("move", []) for t in m["shape"]]
    new += (relief * amount * (1 - np.maximum(mask(traces, 2, grow=5), green)))[..., None]

    if ring is not None:  # looking in over the rim: darker, most of all down behind the front of the glass
        new -= (np.clip(-ring / 2, 0, 1) * (14 + 12 * np.clip((YY - cy) / ry, -1, 1)))[..., None]
    moved = np.zeros((SIZE, SIZE))
    for straw in spec.get("straws", []):
        new, shown = carry_on(new, src, straw)
        moved = np.maximum(moved, shown * gone)
    left = [put_down(src, alpha, m) for m in spec.get("move", [])]
    if "stick" in spec:
        left.append(draw_stick(spec["stick"]))
    if "pearls" in spec:
        left.append(draw_pearls(spec["pearls"]))
    for colour, a in left:
        a = a * area  # nothing pokes out through the side
        new -= (22 * blur(a, 4) * (1 - a))[..., None]  # a soft shadow on the glass around it
        new = over(new, colour, a * 0.93)
    if ring is not None:
        front = 0.5 + 0.5 * np.clip((YY - cy) / ry, -1, 1)
        w = spec.get("rimwidth", 1.3)
        new = over(new, np.array(spec.get("rimtone", (214, 234, 228)), float), bump(ring, 0, w) * (0.55 + 0.4 * front))
        new = over(new, np.array([112, 146, 144.0]), bump(ring, w + 1.3, 1.0) * 0.45 * front)

    wash = mask(spec.get("wash"), 2) * (1 - keep)
    src = over(src, over(np.repeat(light[..., None], 3, 2), np.array(GLASS, float), 0.6), wash * 0.6)
    glaze = mask(spec.get("glaze")) * (1 - keep)
    calm = np.array(GLASS, float) + 22 + np.clip(light - blur(light, 6), -40, 40)[..., None] * 0.4
    src = over(src, calm, glaze)
    rgb = over(src, new, np.maximum(np.maximum(paint, gone), moved * (1 - keep)))
    if "mirror" in spec:
        cx, cy = spec["mirror"]["about"]
        px = np.clip(np.rint(2 * cx - XX), 0, SIZE - 1).astype(int)
        py = np.clip(np.rint(2 * cy - YY), 0, SIZE - 1).astype(int)
        hidden = mask(spec["mirror"]["shape"]) * (1 - keep)
        rgb = over(rgb, full[py, px, :3], hidden * 0.85)  # seen through the glass
    out_a = alpha * (1 - gone)
    # Glass that the drink's topping used to hide is part of the glass now.
    if "clear" in spec or "leaves" in spec:
        out_a = np.maximum(out_a, liquid * (gone > 0) * alpha)
    out_a = np.maximum(out_a, moved)
    out = np.dstack([rgb, out_a * 255]).clip(0, 255).round().astype("uint8")
    Image.fromarray(out).save(ROOT / f"art/drinks/{name}-drained.webp", "WEBP", quality=84, method=6)


def main():
    specs = json.loads((HERE / "empty.json").read_text())
    names = sys.argv[1:] or list(specs)
    with Pool(4) as pool:
        pool.starmap(empty, [(name, specs[name]) for name in names])
    print(f"{len(names)} glasses emptied")


if __name__ == "__main__":
    main()
