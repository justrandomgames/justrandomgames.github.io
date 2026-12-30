"""Make Poison Drink's photo-realistic art on this Mac. Nothing is uploaded.

    python3 tools/art/generate.py                   # every image that's missing
    python3 tools/art/generate.py drinks/lime       # redo one image with its seed from prompts.json
    python3 tools/art/generate.py drinks/lime 7     # try seed 7 (keep trying until it looks right, then
                                                    # record the seed in prompts.json)

1. Generate with FLUX.1-schnell (Apache-2.0) through mflux, 4-bit, 4 steps.
   (Poisoned drinks aren't generated here: tools/art/poison.py lays a generated fizz over the safe drink.
    Nor are sipped ones: tools/art/empty.py takes the drink out of the full picture.)
2. Cut out with Apple Vision (tools/art/cutout, compiled from cutout.swift), unless "cut" is false.
3. Trim, fit and save WebP with transparency. "retouch" boxes (in the output picture) are blurred, for
   marks that look like lettering or a logo. Remeasure them after a reseed. "fill_holes" fills holes the cutout punched through a
   solid object (the canopy); never use it on the drinks, whose clear glass should stay see-through.
   "darken" (above 1) deepens the colours but keeps white eyes and teeth white.

Needs macOS 14+, Pillow, and mflux in ~/.venvs/snack-art (shared with Snack Picker):
    uv venv ~/.venvs/snack-art --python 3.11 && VIRTUAL_ENV=~/.venvs/snack-art uv pip install mflux
Raw generations go to tools/art/raw/ (not committed). Prompts live in prompts.json.
After redrawing a picture the game already uses, save it under a new name (rename its key here and
update the references), and bump VERSION in sw.js so phones drop their cached copies.
"""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
MFLUX = os.environ.get("MFLUX", str(Path.home() / ".venvs/snack-art/bin/mflux-generate"))
MODEL = ["--model", "dhairyashil/FLUX.1-schnell-mflux-4bit", "--base-model", "schnell", "--steps", "4"]
CUTOUT = HERE / "cutout"


def generate(key, spec, styles, seed):
    raw = HERE / "raw" / f"{key}.png"
    raw.parent.mkdir(parents=True, exist_ok=True)
    raw.unlink(missing_ok=True)  # mflux won't overwrite: it would write name_1.png instead
    prompt = styles[spec["style"]].format(subject=spec["subject"])
    cmd = [MFLUX, *MODEL, "--seed", str(seed), "--prompt", prompt, "--output", str(raw),
           "--width", str(spec["w"]), "--height", str(spec["h"])]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0 or not raw.exists():
        sys.exit(f"{key}: mflux failed\n{res.stderr[-2000:]}")
    return raw


def cut(raw):
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "cut.png"
        res = subprocess.run([str(CUTOUT), str(raw), str(out)], capture_output=True, text=True)
        if res.returncode != 0 or not out.exists():
            sys.exit(f"cutout failed for {raw}: {res.stdout.strip()} {res.stderr.strip()}")
        return Image.open(out).convert("RGBA")


def fit(img, spec):
    W, H = spec["out"]
    if spec.get("cut", True):
        bbox = img.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
        if bbox:
            img = img.crop(bbox)
    if H == 0:  # fixed width, natural height (canopy, bar)
        scale = W / img.width
        return img.resize((W, round(img.height * scale)), Image.LANCZOS)
    if not spec.get("cut", True):  # full-frame texture: cover-crop
        scale = max(W / img.width, H / img.height)
        img = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
        x, y = (img.width - W) // 2, (img.height - H) // 2
        return img.crop((x, y, x + W, y + H))
    fill = spec.get("fill", 0.9)
    scale = min(W * fill / img.width, H * fill / img.height)
    img = img.resize((max(1, round(img.width * scale)), max(1, round(img.height * scale))), Image.LANCZOS)
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # Centred, sitting at the bottom of the margin so things look like they rest on the bar.
    canvas.alpha_composite(img, ((W - img.width) // 2, H - img.height - round(H * (1 - fill) / 2)))
    return canvas


def retouch(img, box, pad=10, radius=7):
    """Blur one box ([left, top, right, bottom] in the output picture) into its surroundings,
    with a feathered edge so no rectangle shows."""
    x0, y0, x1, y1 = box
    area = (max(0, x0 - pad), max(0, y0 - pad), min(img.width, x1 + pad), min(img.height, y1 + pad))
    patch = img.crop(area)
    blurred = patch.filter(ImageFilter.GaussianBlur(radius))
    mask = Image.new("L", patch.size, 0)
    mask.paste(255, (x0 - area[0], y0 - area[1], x1 - area[0], y1 - area[1]))
    mask = mask.filter(ImageFilter.GaussianBlur(pad / 2))
    patch.paste(blurred, (0, 0), mask)
    img.paste(patch, area[:2])
    return img


def make(key, spec, styles, seed):
    raw = generate(key, spec, styles, seed)
    img = cut(raw) if spec.get("cut", True) else Image.open(raw).convert("RGB")
    img = fit(img, spec)
    if spec.get("flip"):  # mirrored
        img = ImageOps.mirror(img)
    if spec.get("darken"):  # deepens the colours but keeps white eyes and teeth white
        curve = [round(255 * (v / 255) ** spec["darken"]) for v in range(256)]
        img = img.point(curve * 3 + list(range(256)))
    if spec.get("fill_holes"):  # solid objects only; the drinks' clear glass should stay see-through
        from fill_holes import fill_holes  # needs scipy, which only this step uses
        img = fill_holes(img)
    for box in spec.get("retouch", []):  # blur away marks that look like lettering or a logo
        img = retouch(img, box)
    # Source pieces that the game doesn't load directly (the fizz overlay) stay in tools/art/.
    dst = (ROOT / "art" if spec.get("art", True) else HERE) / f"{key}.webp"
    dst.parent.mkdir(parents=True, exist_ok=True)
    img.save(dst, "WEBP", quality=80 if spec.get("cut", True) else 72, method=6, exact=False)
    print(f"{key}: seed {seed}, {img.width}x{img.height}, {dst.stat().st_size // 1024} KB", flush=True)


def main():
    if not CUTOUT.exists():
        subprocess.run(["swiftc", "-O", str(HERE / "cutout.swift"), "-o", str(CUTOUT)], check=True)
    specs = json.loads((HERE / "prompts.json").read_text())
    styles = specs.pop("_style")
    if len(sys.argv) > 1:
        key = sys.argv[1]
        seed = int(sys.argv[2]) if len(sys.argv) > 2 else specs[key]["seed"]
        make(key, specs[key], styles, seed)
        return
    for key, spec in specs.items():
        if not ((ROOT / "art" if spec.get("art", True) else HERE) / f"{key}.webp").exists():
            make(key, spec, styles, spec["seed"])


if __name__ == "__main__":
    main()
