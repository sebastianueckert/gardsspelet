"""Collects drawn frames into one PNG plus a JSON description the game reads.

JSON: {"frames": {name: {x, y, w, h, ax, ay}}, "anims": {name: {frames, ms, loop}},
       "spots": {name: [[x, y], ...]}}
(ax, ay) is the anchor inside the frame: the point on the ground for standing
things, the top left corner for ground tiles and icons.
"""
import json
import os

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "art") if "ART_OUT" not in os.environ else os.environ["ART_OUT"]
SEASONS = ("spring", "summer", "autumn", "winter")
SHADOW = (12, 22, 52, 104)


def grade(rgb, season="summer"):
    """The warm evening tint of the approved picture. Snow keeps its cool white."""
    if season == "winter":
        return rgb
    return rgb * np.array([1.04, 1.0, 0.93]) + np.array([5, 2, 0])


def cast_shadow(im, ax, ay, slant=0.5, rise=0.27):
    """The low evening-sun shadow of a standing sprite: (image, ax, ay)."""
    solid = np.asarray(im)[..., 3] > 0
    ys, xs = np.nonzero(solid)
    height = np.maximum(0, ay - ys)
    sx = np.rint(xs - ax + height * slant).astype(int)
    sy = np.rint(-1 - height * rise).astype(int)
    x0, y0 = sx.min(), sy.min()
    out = np.zeros((sy.max() - y0 + 1, sx.max() - x0 + 2, 4), np.uint8)
    out[sy - y0, sx - x0] = SHADOW
    out[sy - y0, sx - x0 + 1] = SHADOW
    return Image.fromarray(out), -int(x0), -int(y0)


def ground_shadow(width, depth=5):
    """A soft oval under small moving things."""
    y, x = np.mgrid[0:depth, 0:width] + 0.5
    out = np.zeros((depth, width, 4), np.uint8)
    out[((x - width / 2) / (width / 2)) ** 2 + ((y - depth / 2) / (depth / 2)) ** 2 <= 1] = SHADOW
    return Image.fromarray(out), width // 2, depth // 2


class Atlas:
    def __init__(self, name, width=1024):
        self.name, self.width = name, width
        self.frames, self.anims, self.spots = {}, {}, {}

    def add(self, name, im, ax=None, ay=None, shadow=False, trim=True):
        """Add a frame. The default anchor is the bottom centre."""
        assert name not in self.frames, name
        im = im.convert("RGBA")
        ax = im.width // 2 if ax is None else ax
        ay = im.height - 1 if ay is None else ay
        if not name.endswith(".shadow"):
            a = np.array(im)
            a[..., :3] = np.clip(grade(a[..., :3].astype(np.float32), name.rsplit(".", 1)[-1]), 0, 255)
            im = Image.fromarray(a)
        if shadow:
            self.add(name + ".shadow", *cast_shadow(im, ax, ay))
        if trim and (box := im.getbbox()):
            im, ax, ay = im.crop(box), ax - box[0], ay - box[1]
        self.frames[name] = (im, int(ax), int(ay))

    def tile(self, name, im):
        self.add(name, im, 0, 0, trim=False)

    def anim(self, name, frames, ms=140, loop=True):
        missing = [f for f in frames if f not in self.frames]
        assert not missing, missing
        self.anims[name] = {"frames": list(frames), "ms": ms, "loop": loop}

    def save(self):
        """Pack in rows, tallest first, with a 1 pixel gap."""
        x = y = row = 0
        spots = {}
        for name, (im, _, _) in sorted(self.frames.items(), key=lambda f: (-f[1][0].height, f[0])):
            if x + im.width > self.width:
                x, y, row = 0, y + row + 1, 0
            spots[name] = (x, y)
            x, row = x + im.width + 1, max(row, im.height)
        sheet = Image.new("RGBA", (self.width, y + row))
        data = {}
        for name, (im, ax, ay) in self.frames.items():
            sheet.paste(im, spots[name])
            data[name] = dict(x=spots[name][0], y=spots[name][1], w=im.width, h=im.height, ax=ax, ay=ay)
        os.makedirs(OUT, exist_ok=True)
        sheet.save(os.path.join(OUT, self.name + ".png"), optimize=True)
        with open(os.path.join(OUT, self.name + ".json"), "w") as f:
            json.dump({"frames": data, "anims": self.anims, "spots": self.spots}, f, separators=(",", ":"))
        print(f"{self.name}: {len(data)} frames, {len(self.anims)} animations, {sheet.width}x{sheet.height}")


class Sheet:
    """Reads a saved atlas back, for preview scenes."""

    def __init__(self, name):
        self.png = Image.open(os.path.join(OUT, name + ".png")).convert("RGBA")
        with open(os.path.join(OUT, name + ".json")) as f:
            self.data = json.load(f)

    def draw(self, onto, name, x, y):
        f = self.data["frames"][name]
        im = self.png.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
        onto.alpha_composite(im.crop((max(0, f["ax"] - x), max(0, f["ay"] - y), im.width, im.height)),
                             (max(0, x - f["ax"]), max(0, y - f["ay"])))
