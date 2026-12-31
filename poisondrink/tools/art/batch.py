"""Make several pictures without reloading the model each time (generate.py loads it once per picture).

    ~/.venvs/snack-art/bin/python tools/art/batch.py                         # every drink that's missing
    ~/.venvs/snack-art/bin/python tools/art/batch.py drinks/boba drinks/donut:7   # these, the second with seed 7

Each try is also kept as tools/art/raw/<key>-<seed>.webp, so several seeds of one drink can be compared.
"""
import json
import shutil
import sys

from mflux.models.common.config.model_config import ModelConfig
from mflux.models.flux.variants.txt2img.flux import Flux1

import generate as G


def main():
    specs = json.loads((G.HERE / "prompts.json").read_text())
    styles = specs.pop("_style")
    jobs = [a.split(":") for a in sys.argv[1:]] or [
        [k] for k in specs if k.startswith("drinks/") and not (G.ROOT / f"art/{k}.webp").exists()]
    flux = Flux1(model_path=G.MODEL[1], model_config=ModelConfig.schnell())

    def generate(key, spec, styles, seed):
        raw = G.HERE / "raw" / f"{key}.png"
        raw.parent.mkdir(parents=True, exist_ok=True)
        prompt = styles[spec["style"]].format(subject=spec["subject"])
        image = flux.generate_image(seed=seed, prompt=prompt, num_inference_steps=4, width=spec["w"], height=spec["h"])
        image.save(path=raw, overwrite=True)
        return raw

    G.generate = generate
    for key, *seed in jobs:
        try:
            n = int(seed[0]) if seed else specs[key]["seed"]
            G.make(key, specs[key], styles, n)
            shutil.copy(G.saved_at(key, specs[key]), G.HERE / f"raw/{key}-{n}.webp")  # to compare seeds
        except SystemExit as err:  # one bad cutout shouldn't stop the rest
            print(err, flush=True)


if __name__ == "__main__":
    main()
