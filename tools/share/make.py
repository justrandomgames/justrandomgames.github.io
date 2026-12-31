"""Make the pictures shown when a link to the site is shared: python3 tools/share/make.py

Photographs each card in cards.html with Chrome, offline, and saves it to assets/share/.
Needs Chrome or Chromium (set CHROME if it isn't in the usual place) and Pillow.
Apps keep these pictures for a long time, so give a changed one a new file name.
"""
import os
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / "assets" / "share"
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
CARDS = {"home": "home", "snack": "snack-picker", "poison": "poison-drink-3", "meal": "meal-survivor",
         "feed": "feed-luncher-3", "spray": "word-sprayer"}


def make(card, name):
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        png = Path(tmp) / "card.png"
        subprocess.run(
            [CHROME, "--headless", f"--user-data-dir={tmp}/profile", "--window-size=1200,630", "--hide-scrollbars",
             "--force-device-scale-factor=1", "--virtual-time-budget=4000", f"--screenshot={png}",
             f"{(HERE / 'cards.html').as_uri()}#{card}"],
            check=True, timeout=40, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        picture = Image.open(png).convert("RGB")
    assert picture.size == (1200, 630), picture.size
    path = OUT / f"{name}.jpg"
    picture.save(path, quality=88, optimize=True, progressive=True)
    return f"{path.name} {path.stat().st_size // 1024} KB"


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(2) as pool:
        names = sys.argv[1:] or list(CARDS)  # python3 tools/share/make.py feed makes just that one
        for line in pool.map(make, names, [CARDS[n] for n in names]):
            print(line)
