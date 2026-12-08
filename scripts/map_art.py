#!/usr/bin/env python3
"""Generate and process the world-map mode's art with limn.

Same pixel recipe as Lorekeeper's quest_art.py and SwipeVerse: juggernautXL
plus the pixel-art-xl LoRA, style front-loaded, a strong anti-photo negative
and fixed seeds so runs can be repeated. RetroVerse keeps its own palette
(phosphor green and violet on near-black) so it does not look like Lorekeeper.

  python3 scripts/map_art.py generate                 # every job, 3 candidates each
  python3 scripts/map_art.py generate --name world --candidates 6
  python3 scripts/map_art.py pick world 2             # choose candidate 2
  python3 scripts/map_art.py process                  # picks -> assets/images/map/*.webp

Candidates and picks live in art/ (gitignored). Only processed WebP ships.
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DROPS = ROOT / "art" / "drops"
CANDIDATES = ROOT / "art" / "candidates"
OUT = ROOT / "assets" / "images" / "map"

MODEL = "juggernautXL_v9"
LORA = "<lora:pixel-art-xl:1> "
SCENE_SIZE = "1216x832"
PORTRAIT_SIZE = "1024x1024"
NEGATIVE = (
    "photo, photorealistic, 3d render, bokeh, depth of field, film grain, "
    "cinematic lighting, blurry, soft focus, text, letters, words, labels, "
    "watermark, signature, border, frame, UI elements, cartoon, anime"
)
PALETTE = "dusk light, deep indigo and near-black shadows, glowing phosphor green and soft violet lights"
WORLD = (
    "16-bit pixel art RPG overworld map, chunky pixels, limited color palette, "
    "a whole island seen from very high above, straight top-down, tiny distant landmarks far apart "
    "with wide open land between them: {desc}, " + PALETTE + ", game art, no text"
)
SCENE = (
    "16-bit pixel art game scene, chunky pixels, limited color palette: "
    "{desc}, " + PALETTE + ", game art"
)
PORTRAIT = (
    "16-bit pixel art RPG dialogue portrait, chunky pixels, limited color "
    "palette: head and shoulders of {desc}, facing the viewer, plain dark "
    "indigo background, " + PALETTE + ", game art"
)

JOBS = {
    "world": (WORLD, "one large island in a dark sea at dusk; a tiny harbour with piers in the "
              "south west corner, a sandy western coast with a shipwreck, a tiny market village in the south, "
              "a round lake with two small islands in the centre, a dark forest with a tiny stone library "
              "in the north, a small hill with an observatory dome in the south east, a tiny town with "
              "glowing windows in the east, misty grey mountains in the north east, thin dirt roads "
              "winding between every place", SCENE_SIZE),
    "harbour": (SCENE, "a small night harbour with wooden piers, moored boats, crates and a lighthouse "
                "with a green lamp, a lantern-lit road leading inland", SCENE_SIZE),
    "harbourmaster": (PORTRAIT, "a friendly weathered harbour-master with a grey beard, a peaked cap "
                      "and a woollen sweater, holding a small glowing lantern", PORTRAIT_SIZE),
    # One scene and one guide per place on the map.
    "workbench": (SCENE, "one single wide view, seen from the street, of a tinkerer's open-fronted wooden workshop at night, a glowing forge inside, a big workbench in front covered in circuit boards and game cartridges, a lantern over the door", SCENE_SIZE),
    "tinker": (PORTRAIT, "a cheerful young tinkerer with brass goggles pushed up on the forehead, a leather apron, holding a game cartridge and a small screwdriver", PORTRAIT_SIZE),
    "row": (SCENE, "a cozy village street of small shops at night, shop windows full of stacked retro game cartridges and glowing old CRT televisions, hanging lanterns", SCENE_SIZE),
    "shopkeeper": (PORTRAIT, "a friendly plump shopkeeper with a moustache and a striped waistcoat, holding up a retro game cartridge", PORTRAIT_SIZE),
    "library": (SCENE, "a quiet stone library hall hidden in a dark forest at night, tall bookshelves, a reading desk with a candle and an open book, glowing windows", SCENE_SIZE),
    "librarian": (PORTRAIT, "a kind elderly librarian woman with grey hair in a bun, round spectacles and a knitted shawl, holding a stack of books", PORTRAIT_SIZE),
    "coast": (SCENE, "a seaside boardwalk arcade at night, glowing arcade cabinets under a wooden awning, waves and a sandy beach, string lights", SCENE_SIZE),
    "attendant": (PORTRAIT, "a cheerful young arcade attendant with short spiky hair, a token apron and a cap worn backwards, holding a game token", PORTRAIT_SIZE),
    "frontier": (SCENE, "a misty mountain pass at the edge of the known world at night, an unfinished dirt road, survey stakes, a lone signpost and a campfire", SCENE_SIZE),
    "scout": (PORTRAIT, "a weathered frontier scout in a wide-brimmed hat and long coat, holding a brass telescope", PORTRAIT_SIZE),
    "stones": (SCENE, "an ancient circle of standing stones beside a lake at night under a starry sky, a brass telescope on a tripod in the middle", SCENE_SIZE),
    "stargazer": (PORTRAIT, "a calm stargazer in a deep blue hooded robe embroidered with stars, holding a rolled star chart", PORTRAIT_SIZE),
    "market": (SCENE, "a village market square at night, wooden stalls with awnings selling tools, gadgets, microphones and bowling pins, lanterns strung overhead", SCENE_SIZE),
    "trader": (PORTRAIT, "a jolly market trader with rolled-up sleeves and a flat cap, a pencil behind one ear, holding a small wooden crate", PORTRAIT_SIZE),
    "isles": (SCENE, "small islands in a calm lagoon at night joined by a ferry, each island with a little glowing laboratory hut, a rowing boat with a lantern", SCENE_SIZE),
    "ferrywoman": (PORTRAIT, "a steady middle-aged ferrywoman in an oilskin coat and a knitted beanie, holding a lantern on a pole", PORTRAIT_SIZE),
}
SCENES = ["harbour", "workbench", "row", "library", "coast", "frontier", "stones", "market", "isles"]
WIDTHS = {"world": 1600, **{name: 1216 for name in SCENES}}
# Pull the daylight renders toward dusk when processing.
BRIGHTNESS = {"world": 0.85}
BASE_SEED = 2600


def run_limn(prompt: str, size: str, seed: int, out: Path) -> bool:
    lora = LORA
    cmd = [
        "limn", "generate", lora + prompt,
        "-m", MODEL, "-s", size, "--seed", str(seed),
        "--negative", NEGATIVE, "-o", str(out),
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
    except subprocess.TimeoutExpired:
        print("    FAILED: timed out")
        return False
    if result.returncode != 0 or not out.exists():
        print(f"    FAILED: {result.stderr.strip() or result.stdout.strip()}")
        return False
    return True


def cmd_generate(args: argparse.Namespace) -> int:
    names = [args.name] if args.name else list(JOBS)
    failures = 0
    for index, name in enumerate(names):
        template, desc, size = JOBS[name]
        prompt = template.format(desc=desc) if desc else template
        seed_base = BASE_SEED + list(JOBS).index(name) * 10
        for k in range(1, args.candidates + 1):
            out = CANDIDATES / f"{name}-{k}.png"
            out.parent.mkdir(parents=True, exist_ok=True)
            if out.exists() and not args.force:
                print(f"  {name}-{k} exists, skipped")
                continue
            print(f"  {name}-{k} seed={seed_base + k} ...", flush=True)
            if not run_limn(prompt, size, seed_base + k, out):
                failures += 1
    return 1 if failures else 0


def cmd_pick(args: argparse.Namespace) -> int:
    src = CANDIDATES / f"{args.name}-{args.candidate}.png"
    if not src.exists():
        sys.exit(f"missing candidate: {src}")
    DROPS.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, DROPS / f"{args.name}.png")
    print(f"picked {src.name}")
    return 0


def cmd_process(args: argparse.Namespace) -> int:
    from PIL import Image

    OUT.mkdir(parents=True, exist_ok=True)
    count = 0
    for name in JOBS:
        src = DROPS / f"{name}.png"
        if not src.exists():
            print(f"  {name}: not picked yet")
            continue
        image = Image.open(src).convert("RGB")
        if name in BRIGHTNESS:
            from PIL import ImageEnhance
            image = ImageEnhance.Brightness(image).enhance(BRIGHTNESS[name])
        width = WIDTHS.get(name, 384)
        if image.width > width:
            height = round(image.height * width / image.width)
            image = image.resize((width, height), Image.LANCZOS)
        dest = OUT / f"{name}.webp"
        image.save(dest, "WEBP", quality=args.quality, method=6)
        count += 1
        print(f"  {dest.relative_to(ROOT)}  {dest.stat().st_size // 1024} KB")
    print(f"{count} image(s) processed")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    gen = sub.add_parser("generate")
    gen.add_argument("--name", choices=list(JOBS))
    gen.add_argument("--candidates", type=int, default=3)
    gen.add_argument("--force", action="store_true")
    gen.set_defaults(func=cmd_generate)
    pick = sub.add_parser("pick")
    pick.add_argument("name", choices=list(JOBS))
    pick.add_argument("candidate", type=int)
    pick.set_defaults(func=cmd_pick)
    process = sub.add_parser("process")
    process.add_argument("--quality", type=int, default=82)
    process.set_defaults(func=cmd_process)
    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
