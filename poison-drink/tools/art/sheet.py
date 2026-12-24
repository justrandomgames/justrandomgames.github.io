"""Contact sheet for reviewing art: each image at full size on a dark and a light background, plus
phone size (100 px). Usage: python3 tools/art/sheet.py out.png art/drinks/lime.webp art/drinks/pink.webp ..."""
import sys
from PIL import Image

out, files = sys.argv[1], sys.argv[2:]
cell = 300
sheet = Image.new("RGB", (cell * 2 + 120, cell * len(files)), (14, 31, 39))
for i, f in enumerate(files):
    img = Image.open(f).convert("RGBA")
    img.thumbnail((cell - 10, cell - 10))
    for j, bg in enumerate([(14, 31, 39, 255), (245, 238, 242, 255)]):
        tile = Image.new("RGBA", (cell, cell), bg)
        tile.alpha_composite(img, ((cell - img.width) // 2, (cell - img.height) // 2))
        sheet.paste(tile.convert("RGB"), (j * cell, i * cell))
    small = img.copy()
    small.thumbnail((100, 100))
    tile = Image.new("RGBA", (120, cell), (245, 238, 242, 255))
    tile.alpha_composite(small, ((120 - small.width) // 2, (cell - small.height) // 2))
    sheet.paste(tile.convert("RGB"), (cell * 2, i * cell))
sheet.save(out)
