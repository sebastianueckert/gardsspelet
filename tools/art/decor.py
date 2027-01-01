"""Decorations from the catalogue that are not among the older things in things.py.

The anchor is the bottom centre of the footprint. A plain name is summer, as in things.py.
"""
import numpy as np
from PIL import Image

import kit
import trees
from atlas import SEASONS, Atlas
from ground import GRASS
from kit import RNG, STONE, Cv
from sprites import WOOD, ramp, tree
from things import METAL, MEADOW, T, TULIP, bare_apple_tree, end, flower, in_wind, paste, soft_line, speckled, wheel
from trees import SNOW, snow_cap

SOIL = ramp("#3c2620", "#553628", "#6f4934", "#8d6346", "#a98060")
ASTER = ["#a06cc8", "#d8703a", "#f0c858", "#c8485a"]
ZINC = ramp("#2f5550", "#457670", "#5d958e", "#7fb0a8", "#a8d0c6")


# ---- apple trees: smaller and rounder than the two old ones ----
ORCHARD = ((46, 7), (42, 12))


def orchard_tree(h, season, seed, picked=False):
    if season == "winter":
        return bare_apple_tree(h, 1 if seed == 7 else 3, apples=False)
    im = tree(h, trees.APPLE[season], 24 if season == "autumn" and not picked else 0, seed)
    return im if season == "summer" else speckled(im, trees.APPLE[season], 340, seed)


# ---- a flower bed as wide as its square, so that several grow into a long one ----
def flower_bed(season, seed):
    c, r = Cv(T, 26), RNG(seed)
    top, base = 12, 24
    for y in range(top, base):
        for x in range(T):
            c.r(x, y, 1, 1, SOIL[int(np.clip(round(2 - (y - top) / 7 + r.normal(0, 0.6)), 0, 4))])
    for x in range(0, T, 6):  # the edge of round stones, the same in every piece
        c.r(x, base - 2, 6, 4, STONE[3]).r(x, base - 2, 5, 1, STONE[4]).r(x + 5, base - 2, 1, 4, STONE[0]).r(x, base + 1, 6, 1, STONE[1])
    if season == "winter":
        for x in range(T):
            deep = int(r.integers(0, 2))
            c.r(x, top - 1, 1, base - top, SNOW[4]).r(x, base - 4, 1, 2, SNOW[3]).r(x, base - 2, 1, 1 + deep, SNOW[4])
        for x, y in ((4, 19), (11, 16), (18, 20)):  # dry stems that stick out of the snow
            c.r(x, y - 8, 1, 8, WOOD[2]).r(x - 1, y - 9, 3, 2, WOOD[1]).r(x - 1, y - 10, 3, 1, SNOW[4]).r(x, y, 2, 1, SNOW[1])
        return c.im(None)
    G = GRASS[season]
    for row, y in enumerate((15, 18, 21)):
        for x in range(1 + row % 2 * 2, T - 1, 4):
            c.r(x - 1, y - 1, 3, 2, G[1]).r(x, y - 2, 2, 1, G[3])
            h = int(r.integers(4, 7)) + (2 if row == 0 else 0)
            if season == "spring":
                flower(c, x, y, h, TULIP[(seed + x // 4 + row) % 5], G, "daffodil" if (x // 4 + row) % 3 == 0 else "tulip")
            elif season == "summer":
                flower(c, x, y, h, MEADOW[(seed + x // 4 + row * 2) % 4], G)
            elif row == 2:
                flower(c, x, y, h - 1, "", G, "heather")
            else:
                flower(c, x, y, h, ASTER[(seed + x // 4 + row) % 4], G)
    return c.im(None)


# ---- the wheelbarrow, full of flowers ----
def wheelbarrow(season):
    c, r = Cv(36, 28), RNG(4)
    tub = 13
    G = GRASS["spring" if season == "winter" else season]
    if season != "winter":
        for i in range(120):
            x = int(r.integers(7, 27))
            c.r(x, int(r.integers(int(6 + abs(x - 17) * 0.35), tub + 2)), 2, 1, G[int(r.integers(1, 4))])
        for i, x in enumerate((8, 11, 14, 17, 20, 23, 26)):
            h = 7 - abs(x - 17) // 4 + i % 2 * 2
            if season == "spring":
                flower(c, x, tub, h, TULIP[i % 5], G, "daffodil" if i % 3 == 1 else "tulip")
            elif season == "summer":
                flower(c, x, tub, h, ["#e8566a", "#f6c944", "#f08aa4", "#f4f0ea"][i % 4], G)
            else:
                flower(c, x, tub, h, ASTER[i % 4], G, "heather" if i % 3 == 0 else "daisy")
        if season == "summer":  # some hang over the edge
            for x, y in ((9, 15), (15, 16), (22, 15)):
                c.r(x, y - 1, 1, 2, G[2]).r(x - 1, y + 1, 3, 2, "#8f9cf0").r(x, y + 1, 1, 1, "#dfe4ff")
    for y in range(9):
        q = ZINC[max(0, 3 - y // 3)]
        for x in range(7 + y // 2, 28 - y // 2):
            if not (c.a[tub + y, x, 3] and y < 5):
                c.r(x, tub + y, 1, 1, q)
    c.r(7, tub, 1, 2, ZINC[4]).r(27, tub, 1, 2, ZINC[1])
    c.l(23, 20, 35, 14, WOOD[4], 1, 2).l(23, 22, 27, 27, WOOD[2], 2, 1)
    wheel(c, 7, 22, 4, 0.4)
    if season == "winter":
        for x in range(7, 28):
            high = 2 + int(2.5 * np.sin((x - 7) / 20 * np.pi)) + int(r.integers(0, 2))
            c.r(x, tub - high, 1, high + 1, SNOW[4]).r(x, tub + 1, 1, 1, SNOW[1])
        c.r(29, 16, 5, 1, SNOW[4])
        return soft_line(c.im())
    return c.im()


# ---- the swing ----
SWING_W, SWING_H = 48, 56  # the frame; the bar is 50 pixels above the ground
ROPE, SEAT_UP = 36, 13  # the length of the ropes, and how high the seat hangs
SWING_STEPS = 9  # pictures from the farthest back to the nearest


def swing_at(k):
    """Where the seat is in step k: (pixels down the screen, half the width of the seat)."""
    a = (k / (SWING_STEPS - 1) * 2 - 1) * 0.5
    # towards us is down the screen, and higher is up the screen
    return round(np.sin(a) * ROPE * 0.5 - (1 - np.cos(a)) * ROPE), 9 + (a > 0.25) - (a < -0.25)


def swing_frame(snow):
    c, m, bar = Cv(SWING_W, SWING_H), SWING_W // 2, 5
    foot = SWING_H - 3
    for k in (-1, 1):  # the legs behind, then those in front
        c.l(m + k * 19, bar + 2, m + k * 17, foot - 8, WOOD[1], 3)
    for k in (-1, 1):
        for w, q in ((4, WOOD[3]), (1, WOOD[4])):
            c.l(m + k * 19 - 2, bar + 2, m + k * 21 - 2, foot, q, w)
        c.l(m + k * 19 + 1, bar + 2, m + k * 21 + 1, foot, WOOD[2], 1)
    c.r(1, bar, SWING_W - 2, 4, WOOD[3]).r(1, bar, SWING_W - 2, 1, WOOD[4]).r(1, bar + 3, SWING_W - 2, 1, WOOD[1])
    for x in (m - 9, m + 8):  # iron rings
        c.r(x - 1, bar + 3, 3, 2, METAL[2])
    if snow:
        r = RNG(3)
        for x in range(1, SWING_W - 1):
            c.r(x, bar - 2, 1, 2 + int(r.integers(1, 3)), SNOW[4])
        for k in (-1, 1):
            c.r(m + k * 21 - 3, foot - 1, 6, 2, SNOW[4])
    return soft_line(c.im()) if snow else c.im()


def swing_seat(k):
    """The ropes and the seat, on a canvas with the anchor of the frame: (image, ax, ay)."""
    c = Cv(SWING_W, SWING_H + 16)
    m, (dy, half) = SWING_W // 2, swing_at(k)
    y = SWING_H - 1 - SEAT_UP + dy
    for side in (-1, 1):
        c.l(m + side * 9 - (side > 0), 10, m + side * half - (side > 0), y, "#e2cf9e")
    c.r(m - half - 2, y, 2 * half + 4, 3, "#c8483c").r(m - half - 2, y, 2 * half + 4, 1, "#ec7a62").r(m - half - 2, y + 2, 2 * half + 4, 1, "#8c2a2c")
    return c.im("#4a3028"), m + 1, SWING_H


def add_swing(at):
    for season in ("summer", "winter"):
        im, e = swing_frame(season == "winter"), end(season)
        ax, ay = im.width // 2, im.height - 2
        at.add("swing.frame" + e, im, ax, ay, shadow=season == "summer")
        seat, sx, sy = swing_seat(SWING_STEPS // 2)
        whole = paste(Cv(im.width, im.height + 16), im, 0, 0)
        paste(whole, seat, ax - sx, ay - sy)
        at.add("swing" + e, whole.im(None), ax + 1, ay + 1)
    for k in range(SWING_STEPS):
        at.add(f"swing.seat.{k}", *swing_seat(k))
    # where a girl sits, from the anchor
    at.spots["swing.seat"] = [[0, swing_at(k)[0] - SEAT_UP] for k in range(SWING_STEPS)]


def build():
    at = Atlas("decor", width=512)
    for season in SEASONS:
        e = end(season)
        for v, (h, seed) in enumerate(ORCHARD):
            name, im = f"orchard.{v}", orchard_tree(h, season, seed)
            at.add(name + e, im, im.width // 2, im.height - 2, shadow=season in ("summer", "winter"))
            if season == "autumn":
                im = orchard_tree(h, season, seed, picked=True)
                at.add(f"{name}.picked{e}", im, im.width // 2, im.height - 2)
            if season == "summer":
                wide = Image.new("RGBA", (im.width + 4, im.height))
                wide.paste(im, (2, 0))
                for f in range(4):
                    at.add(f"{name}.wind.{f}", in_wind(wide, f, int(h * 0.7)), im.width // 2 + 2, im.height - 2)
                at.anim(f"{name}.wind", [f"{name}.wind.{f}" for f in range(4)], 420)
        for v in range(3):
            im = flower_bed(season, 11 + v)
            at.add(f"flowerbed.{v}{e}", im, im.width // 2, im.height - 2, shadow=False)
        im = wheelbarrow(season)
        at.add("flowerbarrow" + e, im, im.width // 2, im.height - 1, shadow=season == "summer")
    add_swing(at)
    at.save()


if __name__ == "__main__":
    build()
