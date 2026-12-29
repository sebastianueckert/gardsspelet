"""Puts sprites from every sheet on the meadow, to check that they belong together.

    python3 tools/art/scene.py summer out.png [scale]
"""
import sys

from PIL import Image

from atlas import OUT, Sheet

SQ = 24
SHEETS = [Sheet(n) for n in ("ground", "things", "people", "animals", "horse")]


def scene(season):
    im = Image.open(f"{OUT}/ground.{season}.png").convert("RGBA")

    def put(name, x, y):
        for full in (f"{name}.{season}", name):
            for s in SHEETS:
                if full in s.data["frames"]:
                    return s.draw(im, full, round(x), round(y))
        raise KeyError(name)

    girl = ".winter" if season == "winter" else ""
    hens = [("white", "peck", 170, 262), ("brown", "walk", 200, 250), ("black", "idle", 228, 266), ("white", "sit", 262, 246)]
    items = [  # name, x and y of the ground point
        ("house", 14 * SQ, 7 * SQ), ("henhouse", 8.5 * SQ, 9 * SQ), ("barn", 22.5 * SQ, 8 * SQ),
        ("stall", 28.5 * SQ, 18 * SQ), ("cart.full", 20 * SQ, 19 * SQ), ("horse.graze.4.0", 13.5 * SQ, 19 * SQ), ("flagpole", 18.7 * SQ, 7.2 * SQ),
        ("appletree", 9.3 * SQ, 6 * SQ), ("laundry", 14.5 * SQ, 15 * SQ), ("beehive", 29.5 * SQ, 12 * SQ),
        ("bench", 10.6 * SQ, 8.4 * SQ), ("bales", 26 * SQ, 8.3 * SQ), ("well", 13 * SQ, 10.6 * SQ),
        ("birch.0", 30 * SQ, 8 * SQ), ("bush.rose", 10.2 * SQ, 7.4 * SQ), ("nest.2", 7 * SQ, 9.6 * SQ),
        ("trough.full", 9 * SQ, 12 * SQ), ("maypole" if season == "summer" else "snowman" if season == "winter" else "wheelbarrow", 11 * SQ, 18 * SQ)]
    items += [(f"fence.h", (5.5 + i) * SQ, 13 * SQ) for i in range(6)]
    items += [(f"hen.{c}.{a}.1", x, y) for c, a, x, y in hens]
    items += [(f"farmer.a.walk.down{girl}.1", 368, 262), (f"farmer.b.harvest{girl}.2", 440, 310), ("cat.sleep.0", 292, 176)]
    for x, y in [(i[1], i[2]) for i in items if i[0].startswith("farmer")]:
        put("farmer.shadow", x, y)
    for _, _, x, y in hens:
        put("hen.shadow", x, y)
    for j, kind in enumerate(("wheat", "carrot", "flower")):
        for i, stage in enumerate((4, 3, 2)):
            x, y = (19 + 2 * i) * SQ, (10 + 2 * j) * SQ
            put("soil.wet" if i == 1 else "soil.dry", x, y)
            items.append((f"crop.{kind}.{stage}", x + SQ, y + 2 * SQ - 1))
    for name, x, y in items:
        if any(name + ".shadow" in s.data["frames"] for s in SHEETS):
            put(name + ".shadow", x, y)
    for name, x, y in sorted(items, key=lambda i: i[2]):
        put(name, x, y)
    return im


if __name__ == "__main__":
    out, scale = scene(sys.argv[1]), int(sys.argv[3]) if len(sys.argv) > 3 else 1
    out.resize((out.width * scale, out.height * scale), Image.NEAREST).convert("RGB").save(sys.argv[2])
