"""Buildings, trees, fences and decorations in four seasons.

The anchor is the bottom centre of the footprint. A plain name is summer; the
other seasons end in ".spring", ".autumn" and ".winter".
"""
import numpy as np
from PIL import Image

import kit
import trees
from atlas import SEASONS, SHADOW, Atlas
from ground import GRASS
from kit import FALU, GLASS, GOLD, GREYL, RNG, STONE, TILE, TILE2, WHT, Cv, bay, pantile, planks, tone, vn
from sprites import GRN2, WOOD, H, Sp, ramp
from trees import SNOW, snow_cap

T = 24  # one farm square
PAD = 10  # room around a building for snow, flowers and pots
LEAF = ["#d8703a", "#e8a83c", "#b8482e", "#f0c858", "#96582c"]
TULIP = ["#e8485a", "#f6c944", "#f08aa4", "#fff2e0", "#f29a4a"]
MEADOW = ["#f4f0ea", "#e8566a", "#f6c944", "#8fa4ee"]
LIGHT = ["#ffe08e", "#e8566a", "#7fc0f0", "#fff4c8", "#f0a03c"]
CREAM, INK, RED, BLUE, YELLOW = "#f7f4ea", "#2a1c26", "#c83a40", "#2f6cb0", "#f7cd3f"
METAL = ramp("#4a5868", "#74879a", "#a3b4bf", "#cfdadb", "#f0f5f0")
WICKER = ramp("#6b4426", "#94652f", "#bd8a44", "#dcb068", "#f2d596")
PUMPKIN = ramp("#8a3a1e", "#bd5a24", "#e27f2e", "#f4a24a", "#ffc97c")


def end(season):
    return "" if season == "summer" else "." + season


# ---- helpers ----
def paste(c, im, x, y):
    """Put a finished picture on a canvas, top left corner at (x, y)."""
    a = np.asarray(im)
    return c.t(int(x), int(y), a[..., :3].astype(np.float32), a[..., 3] > 0)


def grown(c, left=0, top=0, right=0, bottom=0):
    """A bigger canvas with the old one inside."""
    big = Cv(c.w + left + right, c.h + top + bottom)
    big.a[top:top + c.h, left:left + c.w] = c.a
    return big


def disc(c, cx, cy, rx, ry, R, light=0.0):
    """A small shaded ball."""
    for y in range(int(cy - ry), int(cy + ry) + 1):
        for x in range(int(cx - rx), int(cx + rx) + 1):
            u, v = (x - cx) / (rx + 0.3), (y - cy) / (ry + 0.3)
            if u * u + v * v <= 1:
                c.r(x, y, 1, 1, R[int(np.clip(round(2.4 - u * 1.1 - v * 1.5 + light), 0, len(R) - 1))])
    return c


def flower(c, x, y, h, head, G, kind="daisy"):
    """One flower with its foot at (x, y)."""
    c.r(x, y - h + 1, 1, h, G[1])
    c.r(x + (1 if h % 2 else -1), y - h // 2 + 1, 1, 1, G[3])
    top = y - h
    if kind == "tulip":
        c.r(x - 1, top - 2, 3, 3, head).r(x, top - 2, 1, 1, H(head) * 0.8).r(x - 1, top - 1, 1, 1, np.minimum(255, H(head) * 1.18))
    elif kind == "daffodil":
        c.r(x - 1, top - 1, 3, 1, "#ffe45e").r(x, top - 2, 1, 3, "#ffe45e").r(x, top - 1, 1, 1, "#ee8a2a")
    elif kind == "heather":
        for j in range(5):
            c.r(x + j % 2, top - 2 + j, 1, 1, ["#e6a4cc", "#c46aa8", "#a0508c"][j % 3])
    else:
        c.r(x - 1, top, 3, 1, head).r(x, top - 1, 1, 3, head).r(x, top, 1, 1, "#ffe9a0")


def soft_line(im):
    """Where snow meets the air it gets a blue outline instead of a black one."""
    a = np.pad(np.array(im), ((1, 1), (1, 1), (0, 0)))
    q, solid = a[..., :3].astype(int), a[..., 3] > 0
    white = solid & (q.min(-1) > 165) & (q[..., 2] >= q[..., 0])
    near, rim = np.zeros_like(white), np.zeros_like(white)
    for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
        near |= np.roll(white, step, axis)
        rim |= np.roll(~solid, step, axis)
    a[solid & near & rim & (q.sum(-1) < 230), :3] = (98, 118, 158)
    return Image.fromarray(a[1:-1, 1:-1])


# ---- what the seasons do to a building ----
def snow_on_roof(c, top, hr, seed, keep=()):
    """Thick snow on a long roof. `keep` is the chimneys, which stay warm and bare."""
    old = c.a.copy()
    y, x = np.mgrid[0:c.h, 0:c.w]
    wave = vn(c.w, 1, 17, seed)[0] * 6 + vn(c.w, 1, 6, seed + 1)[0] * 2
    low = np.clip(np.rint(top + hr - 5 + wave), top + hr - 14, top + hr + 1)
    side = np.minimum(x, c.w - 1 - x)
    high = top - 4 + np.clip(3 - side, 0, 3)
    m = (y >= high) & (y <= low)
    t = 3.0 + vn(c.w, c.h, 22, seed + 2) * 0.9 + bay(c.h, c.w) * 0.8 - (y - top) / hr * 0.9
    t -= ((y - top + np.rint(vn(c.w, c.h, 30, seed + 5) * 3)) % 9 == 0) * 0.8  # the tiles show faintly through
    t += (y < high + 2) * 1.0 - (low - y < 2) * 1.6 - (low - y < 1) * 0.6
    c.t(0, 0, tone(SNOW, t), m)
    c.r(0, top - 1, 1, 1, SNOW[2])
    for cx in keep:
        box = (slice(top - 14, top + 12), slice(cx - 1, cx + 13))
        c.a[box] = old[box]
        c.r(cx - 1, top - 16, 14, 3, SNOW[4]).r(cx, top - 17, 11, 1, SNOW[4]).r(cx - 1, top - 14, 14, 1, SNOW[1])
    return low


def leaves_on_roof(c, x0, x1, y0, y1, n, seed):
    r = RNG(seed)
    for _ in range(n):
        x, y = int(r.integers(x0, x1)), int(y1 - (y1 - y0) * r.random() ** 1.5)
        if 0 < y < c.h and 0 < x < c.w - 1 and c.a[y, x, 3]:
            q = H(LEAF[r.integers(5)])
            c.r(x, y, 2, 1, q).r(x + r.integers(0, 2), y + 1, 1, 1, q * 0.72)


def icicles(c, x0, x1, y, seed, gap=4):
    r, x = RNG(seed), x0
    while x < x1:
        n = int(r.integers(2, 7))
        for j in range(n):
            c.r(x, y + j, 2 if j < n // 2 - 1 else 1, 1, "#f4fbff" if j < 2 else "#c4dff2" if j < n - 1 else "#a4c6e6")
        x += int(r.integers(gap - 1, gap * 2 + 3))


def window_box(c, x, y, w, season, seed):
    """A flower box under a window. (x, y) is the top left corner of the wood."""
    r = RNG(seed)
    c.r(x, y, w, 4, "#6d4836").r(x, y, w, 1, "#94684a").r(x, y + 3, w, 1, "#4e3228")
    if season == "summer":
        for i in range(w):
            for j in range(r.integers(2, 5)):
                c.r(x + i, y - j, 1, 1, ["#4e8a48", "#d8434a", "#f0707a", "#3a6a42", "#e65058"][r.integers(5)])
    elif season == "spring":
        for i in range(w):
            c.r(x + i, y - r.integers(0, 3), 1, 3, GRASS["spring"][1 + i % 3])
        for i in range(1, w - 1, 3):
            if i % 2:
                flower(c, x + i, y, r.integers(2, 4), TULIP[r.integers(4)], GRASS["spring"], "tulip")
            else:
                flower(c, x + i, y, r.integers(2, 4), "", GRASS["spring"], "daffodil")
    elif season == "autumn":
        for i in range(w):
            for j in range(r.integers(2, 5)):
                c.r(x + i, y - j, 1, 1, ["#a0508c", "#c46aa8", "#e6a4cc", "#5a6a3c", "#7a8a48"][r.integers(5)])
        k = x + int(r.integers(3, w - 7))
        disc(c, k + 2, y - 1, 2.6, 2, PUMPKIN).r(k + 2, y - 4, 1, 2, "#5a6a3c")
    else:
        for i in range(w):
            c.r(x + i, y - r.integers(1, 5), 1, 4, ["#1d4242", "#2c5b4a", "#447a52"][r.integers(3)])
            if r.random() < 0.3:
                c.r(x + i, y - 2, 1, 1, "#e0403c")
        for i in range(w):
            c.r(x + i, y - (0 < i < w - 1) - (2 < i % 9 < 7), 1, 2, SNOW[4]).r(x + i, y + 1, 1, 1, SNOW[2])


def star(c, x, y, col="#e8503c"):
    """A paper advent star, centre at (x, y)."""
    for j, q in enumerate((0, 0, 3, 2, 1, 2, 3)):
        c.r(x - q, y - 3 + j, 2 * q + 1, 1, col)
    c.r(x, y - 1, 1, 2, "#fff4c8").r(x - 1, y, 3, 1, "#ffd878").r(x, y + 3, 1, 1, "#ffe08e")


def candle_arch(c, x, y):
    """Adventsljusstake with seven lights. (x, y) is the middle of its foot."""
    c.r(x - 6, y, 13, 1, "#6a3420")
    for k in range(-3, 4):
        top = y - 6 + abs(k)
        c.r(x + k * 2, top + 2, 1, y - top - 2, "#7a3e24").r(x + k * 2, top, 1, 1, "#ffffff").r(x + k * 2, top + 1, 1, 1, "#fff0a8")


def wreath(c, x, y, bow=RED):
    for j in range(-4, 5):
        for i in range(-4, 5):
            if 5 < i * i + j * j < 19:
                c.r(x + i, y + j, 1, 1, ["#1f4a3c", "#4f9454", "#76b45c", "#2f6a48"][(i * 3 + j * 5) % 4])
    c.r(x - 1, y + 3, 3, 2, bow).r(x - 2, y + 4, 1, 3, bow).r(x + 2, y + 4, 1, 3, bow)
    c.r(x - 3, y - 1, 1, 1, "#f05a50").r(x + 2, y - 2, 1, 1, "#f05a50")


def pane(c, x, y, w, h, season, rows=2):
    """A window, lit from inside in winter."""
    kit.window(c, x, y, w, h, warm=season == "winter", rows=rows)
    if season == "winter":  # snow on the ledge
        for i in range(w + 2):
            c.r(x - 1 + i, y + h - 1 - (1 < i < w * 0.7), 1, 2, SNOW[4])
        c.r(x - 1, y + h + 1, w + 2, 1, SNOW[1])


def wall_foot(c, x0, x1, base, season, seed, skip=()):
    """Grass and flowers, fallen leaves or snow drifts where the wall meets the ground."""
    r, G = RNG(seed), GRASS[season]
    inside = lambda x: not any(a <= x < b for a, b in skip)
    if season == "winter":
        n = vn(x1 - x0 + 8, 1, 13, seed)[0]
        for i in range(x1 - x0 + 8):
            x, h = x0 - 4 + i, 2 + n[i] * 4 + (i < 14) * (2 - abs(i - 7) / 4) + (i > x1 - x0 - 6) * (2 - abs(i - x1 + x0 + 1) / 4)
            h = int(np.clip(round(h), 1, 7)) if inside(x) else 1
            c.r(x, base - h, 1, h + 1, SNOW[3]).r(x, base - h, 1, 1 + (h > 3), SNOW[4]).r(x, base, 1, 1, SNOW[2])
            c.r(x, base + 1, 1, 1, SNOW[3 - r.integers(0, 2)])
        return
    for x in range(x0, x1):
        if r.random() < 0.5 and inside(x):
            h = int(r.integers(2, 6))
            c.r(x, base + 1 - h, 1, h, G[1 + r.integers(3)])
            if r.random() < 0.18 and season != "autumn":
                c.r(x - 1, base - h, 2, 2, (MEADOW if season == "summer" else ["#ffffff", "#f6d944", "#8f9cf0"])[r.integers(3)])
        if season == "autumn" and r.random() < 0.42 and inside(x):
            c.r(x, base - r.integers(-2, 2), 2, 1, LEAF[r.integers(5)])


def flower_bed(c, x0, x1, base, season, seed):
    r = RNG(seed)
    for x in range(x0, x1, 3):
        h = int(r.integers(3, 7))
        if season == "spring":
            flower(c, x, base, h, TULIP[r.integers(5)], GRASS["spring"], "daffodil" if r.random() < 0.4 else "tulip")
        elif season == "summer":
            flower(c, x, base, h, MEADOW[r.integers(4)], GRASS["summer"])
        else:
            flower(c, x, base, h - 1, "", GRASS["autumn"], "heather")


def hollyhock(c, x, base, h, col, seed):
    """Stockros: tall against a sunny wall."""
    r = RNG(seed)
    c.r(x, base - h, 1, h, "#4d8a48")
    for j in range(0, h, 3):
        q = 3 if j > 4 else 2
        side = -1 if (j // 3) % 2 else 0
        c.r(x + side * (q - 1), base - h + j, q, q, col).r(x + side * (q - 1) + q // 2, base - h + j + 1, 1, 1, "#ffe9a0")
        if j > h * 0.4:
            c.r(x + (2 if side else -3), base - h + j + 1, 3, 2, ["#4d8a48", "#76b054"][r.integers(2)])


def shadow_of_building(W, high, depth, over=0):
    """The box shadow to the right of a house: (image, ax, ay)."""
    q = int(min(60, high + 14) * 0.55)
    a = np.zeros((depth + 3, W + q + 1, 4), np.uint8)
    base = depth
    for j in range(depth):
        a[base - j, 4:W + int(q * min(1, (j + 2) / 9))] = SHADOW
    a[base:base + 2, 0:W] = SHADOW
    return Image.fromarray(a), W // 2, base


# ---- small things, also used beside the buildings ----
def flowerpot(col, season="summer", seed=0):
    if season == "summer":
        return kit.pot(col, seed)
    c, r = Cv(14, 21), RNG(seed)
    c.r(3, 14, 8, 2, "#d98a5c").r(4, 16, 6, 5, "#b9643f").r(4, 16, 1, 5, "#e0a070")
    if season == "spring":  # birch twigs with feathers and eggs, "påskris"
        for k in range(-3, 4):
            c.l(7, 14, 7 + k * 1.9, 3 + abs(k), "#7a5a48")
            for j in range(3):
                c.r(int(7 + k * (0.8 + j * 0.5)), int(10 - j * 2.6 + abs(k) * 0.4), 1, 1, "#a8d85c")
        for x, y, q in ((1, 4, "#f6c944"), (5, 1, "#e8566a"), (10, 2, "#7fb4f0"), (12, 5, "#f08aa4"), (7, 6, "#f29a4a")):
            c.r(x, y, 2, 3, q).r(x, y, 1, 1, np.minimum(255, H(q) * 1.2))
    elif season == "autumn":
        for x in range(2, 13):
            for y in range(int(6 + abs(x - 7) * 0.7), 15):
                c.r(x, y, 1, 1, ["#e6a4cc", "#c46aa8", "#a0508c", "#6a7a40"][r.integers(4)])
    else:  # a little spruce with snow
        for y in range(12):
            q = int(1 + y * 0.42 + (y % 4) * 0.4)
            for x in range(-q, q + 1):
                c.r(7 + x, 2 + y, 1, 1, SNOW[4 - (x > 0)] if y % 4 < 2 and r.random() < 0.8 else ["#1d4242", "#2c5b4a"][r.integers(2)])
        c.r(6, 9, 1, 1, "#e8403c").r(9, 12, 1, 1, "#e8403c").r(7, 1, 1, 1, "#ffe08e")
    return c.im("#3a2a30")


def pumpkin(w=11):
    c = Cv(w, int(w * 0.8) + 2)
    y, x = np.mgrid[0:c.h, 0:w]
    cy, ry = c.h / 2 + 0.6, c.h / 2 - 1.3
    u, v = (x + 0.5 - w / 2) / (w / 2), (y + 0.5 - cy) / ry
    rib = np.abs(np.sin(np.arcsin(np.clip(u, -1, 1)) * 2.6))
    c.t(0, 0, tone(PUMPKIN, 2.3 - u * 1.0 - v * 1.3 + rib * 0.9 - 0.4), u * u + v * v <= 1)
    c.r(w // 2, 0, 1, 3, "#5a6a3c").r(w // 2 + 1, 0, 1, 1, "#7f9a4c")
    return c.im()


def lantern(season="summer"):
    c = Cv(9, 15)
    c.r(3, 0, 3, 1, "#3a3440").r(2, 1, 1, 2, "#3a3440").r(6, 1, 1, 2, "#3a3440").r(1, 3, 7, 2, "#4a4450").r(2, 3, 5, 1, "#6a6470")
    c.r(1, 5, 7, 8, "#ffd878").r(2, 6, 5, 6, "#ffe9a8").r(4, 9, 1, 4, "#fffdf4").r(4, 7, 1, 2, "#f0923a")
    c.r(1, 5, 1, 8, "#4a4450").r(7, 5, 1, 8, "#3a3440").r(0, 13, 9, 2, "#4a4450").r(0, 13, 9, 1, "#6a6470")
    return c.im()


def sheaf(birds=False):
    """A bundle of oats. In winter it is hung out for the birds."""
    c, r = Cv(19, 24), RNG(5)
    for y in range(14, 24):  # straw, tied in the middle
        q = 3 + abs(y - 15) * 0.38
        for x in range(int(9 - q), int(10 + q)):
            c.r(x, y, 1, 1, GOLD[int(np.clip(2.6 - (x - 9) / 6 - (x % 3 == 0) * 1.4 - (y < 16) * 0.5, 0, 4))])
    for y in range(5, 15):  # a darker heart, so that the ears stand out
        q = min(7, 3 + (15 - y) * 0.75)
        c.r(int(9 - q), y, int(2 * q + 1), 1, GOLD[1])
    for x, y, lean in ((9, 0, 0), (5, 1, -1), (13, 1, 1), (2, 4, -1), (16, 4, 1), (7, 4, 0), (11, 4, 0), (4, 8, -1), (14, 8, 1), (9, 8, 0), (7, 11, 0), (11, 11, 0)):
        for j in range(6):
            side = 1 if j % 2 else -1
            light = 4 if x < 10 else 3
            c.r(x, y + j, 1, 1, GOLD[light]).r(x + side, y + j, 1, 1, GOLD[light - 1 if side < 0 else 2])
        c.r(x + lean, y - 1, 1, 1, GOLD[4])
    c.r(6, 15, 7, 2, RED).r(6, 15, 7, 1, "#e8605a").r(9, 17, 1, 4, RED).r(11, 17, 1, 3, RED)
    if birds:
        paste(c, bullfinch(), 0, 3)
        paste(c, bullfinch().transpose(0), 10, 8)
    return c.im("#4a2c20")


def bullfinch():
    """Domherre."""
    c = Cv(7, 6)
    c.r(1, 1, 4, 4, "#e0584a").r(1, 0, 3, 1, "#231d28").r(0, 1, 2, 1, "#231d28").r(4, 1, 2, 3, "#8b93a4").r(5, 3, 2, 2, "#2c2834").r(2, 1, 1, 1, "#fff4e8").r(2, 4, 2, 1, "#f08a70")
    return c.im(None)


def kicksled():
    """Sparkstötting, leaning ready by the wall."""
    c, wood = Cv(28, 25), "#e6c078"
    c.l(0, 23, 23, 23, METAL[3]).l(0, 24, 23, 24, METAL[1]).l(23, 23, 27, 19, METAL[3])  # long runners
    c.l(11, 22, 7, 1, wood, 2).l(13, 22, 9, 4, "#a87c48", 1).l(21, 13, 22, 22, wood, 2)
    c.r(3, 0, 8, 2, "#8a5a34").r(3, 0, 8, 1, "#c89058")  # handle
    c.r(9, 12, 15, 2, "#f4d898").r(9, 14, 15, 1, "#a87c48")  # seat
    for y in (4, 7):
        c.r(9 + y // 4, y, 2, 2, wood)
    c.r(12, 10, 9, 3, RED).r(12, 10, 9, 1, "#e8605a").r(14, 13, 5, 3, RED).r(14, 15, 5, 1, CREAM)  # blanket
    return c.im(None)


def dala_horse(c, x, y):
    """Seven pixels wide, on a window sill."""
    q = "#d8432f"
    c.r(x, y + 2, 5, 2, q).r(x + 4, y, 2, 3, q).r(x + 6, y + 1, 1, 1, q).r(x, y + 4, 1, 2, q).r(x + 4, y + 4, 1, 2, q)
    c.r(x + 2, y + 2, 1, 2, "#f7cd3f").r(x + 4, y + 1, 1, 1, "#fff4e0")


def window_cat(c, x, y):
    """A ginger cat that looks out."""
    q = "#e08a3c"
    c.r(x, y, 1, 2, q).r(x + 4, y, 1, 2, q).r(x, y + 1, 5, 3, q).r(x + 1, y + 4, 4, 3, q).r(x + 1, y + 2, 1, 1, INK).r(x + 3, y + 2, 1, 1, INK)
    c.r(x + 2, y + 3, 1, 1, "#fff0e0").r(x + 2, y + 4, 2, 2, "#fff0e0")


# ---- buildings ----
def house(season):
    c = kit.wallroof(132, 42, 46, lambda w, h: planks(w, h, seed=1), lambda w, h: pantile(w, h, seed=2), seed=1, ridge=TILE, chim=[34, 98])
    ov, yw, top, winter = c.ov, c.yw, 14, season == "winter"
    if winter:
        snow_on_roof(c, top, 46, 4, (34, 98))
    if season == "autumn":
        leaves_on_roof(c, 5, c.w - 5, top + 2, yw - 2, 85, 3)
    for i, x in enumerate((12, 35, 84, 107)):
        x, y = ov + x, yw + 11
        pane(c, x, y, 16, 18, season)
        if winter:
            candle_arch(c, x + 8, y + 15) if i in (0, 3) else star(c, x + 8, y + 7)
        elif i == 1:
            dala_horse(c, x + 9, y + 10)
        elif i == 3:
            window_cat(c, x + 3, y + 9)
        window_box(c, x - 1, y + 19, 18, season, i * 7 + 3)
    # porch with carpenter's lace
    px = ov + 53
    kit.door(c, px + 6, yw + 12, 15, 27, "#4f7f8a")
    for i in range(15):
        c.r(px + 13 - i * 1.12, yw - 14 + i, int(i * 2.24) + 2, 1, FALU[3 if i % 2 else 2])
    for k in (-1, 1):
        c.l(px + 13, yw - 16, px + 13 + k * 18, yw, WHT[3], 2, 2)
        c.l(px + 13, yw - 14, px + 13 + k * 16, yw, WHT[1], 1, 1)
    c.r(px + 10, yw - 7, 7, 5, WHT[3]).r(px + 12, yw - 6, 3, 3, "#ffe08e" if winter else GLASS[2])
    kit.lace(c, px - 4, yw + 1, 36)
    for x in (px - 4, px + 29):
        c.r(x, yw + 4, 3, 38, WHT[3]).r(x + 2, yw + 4, 1, 38, WHT[1])
        for j in (1, 2):  # curved brackets
            c.r(x + 3 if x < px else x - j, yw + 4, j, 4 - j, WHT[2])
    for x in (px - 1, px + 1, px + 24, px + 26):
        c.r(x, yw + 28, 1, 10, WHT[3])
    for x in (px - 1, px + 23):
        c.r(x, yw + 28, 6, 1, WHT[4])
    # lamp by the door
    c.r(px + 24, yw + 12, 1, 2, INK).r(px + 23, yw + 14, 3, 4, "#ffe08e" if winter else "#e9d9a0").r(px + 23, yw + 13, 3, 1, INK).r(px + 23, yw + 18, 3, 1, INK)
    if winter:
        wreath(c, px + 13, yw + 20)
        for k in (-1, 1):
            for j in range(18):
                n = 3 if j > 1 else 4
                c.r(px + 13 + k * j + (k > 0), yw - 19 + round(j * 0.9), 1, n, SNOW[4 if k < 0 or j < 5 else 3]).r(px + 13 + k * j + (k > 0), yw - 19 + round(j * 0.9) + n, 1, 1, SNOW[1])
    elif season == "autumn":
        leaves_on_roof(c, px - 6, px + 32, yw - 12, yw - 1, 26, 8)
        wreath(c, px + 13, yw + 20, "#e2802e")
    elif season == "spring":
        wreath(c, px + 13, yw + 20, "#f6c944")
    # in front of the wall
    f = paste(Cv(c.w + 2 + 2 * PAD, c.h + 2 + 2 * PAD), soft_line(c.im()) if season == "winter" else c.im(), PAD, PAD)
    X, base = PAD + 1, PAD + 1 + c.h
    left, right, door = X + ov, X + ov + 132, X + px
    if winter:
        icicles(f, X + 3, X + c.w - 4, PAD + 1 + yw + 3, 7, 4)
    wall_foot(f, left, right, base, season, 3, [(door - 1, door + 28)])
    if winter:
        f.r(door, base, 27, 1, SNOW[2]).r(door + 4, base - 1, 19, 1, SNOW[4])
        paste(f, kicksled(), right - 32, base - 25)
        paste(f, lantern(), door - 12, base - 14)
        paste(f, flowerpot("", "winter"), door + 27, base - 20)
    else:
        flower_bed(f, left + 6, left + 34, base, season, 5)
        flower_bed(f, right - 32, right - 4, base, season, 6)
        if season == "summer":
            for x, h, q in ((left + 1, 30, "#f08aa4"), (left - 3, 23, "#c84a6a"), (right - 1, 28, "#fff0f0"), (right + 3, 21, "#f08aa4")):
                hollyhock(f, x, base + 1, h, q, x)
        pots = {"summer": ("#e8566a", "#f0b23c"), "spring": ("", ""), "autumn": ("", "")}[season]
        for x, q, s in ((door - 14, pots[0], 188), (door + 27, pots[1], 238)):
            im = flowerpot(q, season, s)
            paste(f, im, x, base + 4 - im.height)
    if season == "autumn":
        for x, w, dy in ((right - 16, 12, 3), (right - 24, 8, 4), (door + 40, 9, 4)):
            im = pumpkin(w)
            paste(f, im, x, base + dy - im.height)
    return f.im(None), X + ov + 66 + 1, base + 1


def open_door():
    """Laid over the house while somebody walks in or out."""
    c = Cv(19, 29)
    c.r(0, 0, 19, 29, WHT[3]).r(2, 2, 15, 27, "#3a2228").r(4, 5, 11, 24, "#6a3c2c").r(6, 9, 8, 20, "#a8643a").r(8, 13, 5, 16, "#e0a050")
    c.r(2, 2, 4, 27, "#4f7f8a").r(2, 2, 1, 27, "#6f9fa6").r(5, 2, 1, 27, "#2f5560").r(3, 5, 2, 6, GLASS[3]).r(2, 28, 15, 1, "#b08a5e")
    return c.im(None)


RAW = ramp("#8a5c34", "#b5834c", "#d6a868", "#ebc888", "#f8e2ae")  # wood without paint


def raw_planks(w, h, seed=0, p=6):
    return planks(w, h, RAW, p, seed)


def rafters(w, h):
    """A roof that waits for its tiles."""
    y, x = np.mgrid[0:h, 0:w]
    out = tone(RAW, 1.0 - (x % 3 == 0) * 0.8 + bay(h, w) * 0.5)
    lath, rafter = y % 7 < 2, x % 13 < 3
    out[lath] = tone(RAW, 3.2 - (y % 7) * 1.0)[lath]
    out[rafter & ~lath] = tone(RAW, 3.0 - (x % 13) * 0.7)[rafter & ~lath]
    return out


def scaffold(f, x0, x1, base, high):
    """Poles, boards and a ladder in front of a house that is being built."""
    poles = np.linspace(x0, x1 - 2, max(3, round((x1 - x0) / 34) + 1)).astype(int)
    for y in range(base - 20, base - high, -20):
        f.r(x0 - 4, y, x1 - x0 + 8, 3, "#cfa56e").r(x0 - 4, y, x1 - x0 + 8, 1, "#f0d8a8").r(x0 - 4, y + 3, x1 - x0 + 8, 1, WOOD[0])
    for x in poles:
        f.r(x, base - high, 2, high + 1, WOOD[3]).r(x + 1, base - high, 1, high + 1, WOOD[1])
    x, top = poles[1] + 7, base - min(high, 44)
    f.l(x, base, x + 5, top, "#f0d8a8", 2).l(x + 9, base, x + 14, top, "#cfa56e", 2)
    for j in range(4, base - top, 5):
        f.r(x + 2 + int(5 * j / (base - top)), base - j, 8, 1, "#f0d8a8")
    im = building_site()
    paste(f, im, x1 - im.width - 4, base + 3 - im.height)


def turret(c, x, foot, season, raw=False):
    """A little tower on the ridge with room for a weather cock. (x, foot) is the middle of its foot on the roof."""
    w, h, winter = 22, 20, season == "winter"
    top = foot - h
    c.t(x - w // 2, top, raw_planks(w, h, 3, 5) if raw else planks(w, h, seed=22, p=5))
    c.a[top:top + 3, x - w // 2:x + w // 2, :3] *= 0.6
    for k in (0, w - 3):
        c.r(x - w // 2 + k, top, 3, h, WHT[3]).r(x - w // 2 + k + 2, top, 1, h, WHT[1])
    c.r(x - 4, top + 5, 8, 9, WHT[3]).r(x - 3, top + 6, 6, 8, "#22131a").r(x - 5, top + 14, 10, 2, WHT[4]).r(x - 5, top + 16, 10, 1, WHT[1])
    if not raw:  # a dove looks out
        c.r(x - 1, top + 10, 4, 4, "#e8ecf2").r(x, top + 8, 3, 3, "#f8faff").r(x + 1, top + 9, 1, 1, INK).r(x + 3, top + 9, 1, 1, "#f0a040")
    roof = (rafters if raw else lambda a, b: pantile(a, b, seed=31))(w + 8, 17)
    for j in range(17):  # four-sided roof with a point
        q = max(1, round((w / 2 + 4) * (j + 1) / 17))
        c.t(x - q, top - 15 + j, roof[j:j + 1, w // 2 + 4 - q:w // 2 + 4 + q] * np.where(np.arange(2 * q) < q, 1.1, 0.8)[None, :, None])
        if winter and not raw and j < 13:
            for i in range(-q, q):
                if j < 10 or (i * 7 + j) % 5 > 1:
                    c.r(x + i, top - 16 + j, 1, 1, SNOW[4 if i < 0 else 3 if i < q * 0.7 else 2])
    c.r(x - w // 2 - 4, top + 2, w + 8, 1, WHT[3]).r(x - w // 2 - 4, top + 3, w + 8, 1, "#3a2a28")


def weather_cock(f, wx, wy):
    """(wx, wy) is the foot of its pole."""
    q = "#2e2834"
    f.r(wx, wy - 9, 1, 10, q).r(wx - 4, wy - 3, 9, 1, q).r(wx + 4, wy - 4, 1, 3, q)
    f.r(wx - 2, wy - 9, 5, 3, q).r(wx - 1, wy - 6, 3, 1, q).r(wx - 4, wy - 12, 2, 4, q).r(wx - 2, wy - 10, 1, 1, q).r(wx + 2, wy - 12, 2, 4, q)
    f.r(wx + 4, wy - 11, 1, 1, "#e0a83c").r(wx + 2, wy - 13, 2, 1, RED).r(wx - 1, wy - 8, 2, 1, "#6a6078")


def hen_run(f, x0, x1, base, season, seed):
    """A yard with netting beside the henhouse. The grass shows through the mesh."""
    winter, back = season == "winter", base - 21
    wood, light = WOOD[2], WOOD[4]
    # perches and a grain dish
    f.l(x0 + 6, base - 4, x0 + 11, base - 17, wood, 2).l(x0 + 20, base - 4, x0 + 25, base - 17, wood, 2)
    for j in (0, 1, 2):
        f.r(x0 + 5 + j * 2, base - 7 - j * 4, 19, 2, light).r(x0 + 5 + j * 2, base - 6 - j * 4, 19, 1, WOOD[1])
    r = RNG(seed)
    for _ in range(14):
        f.r(x0 + r.integers(3, x1 - x0 - 4), base - r.integers(2, 17), 2, 1, GOLD[2 + r.integers(3)])
    for y0, high in ((back, 13), (base, 18)):
        for y in range(y0 - high + 2, y0):
            for x in range(x0, x1):
                if (x + y) % 6 == 0 or (x - y) % 6 == 0:
                    f.r(x, y, 1, 1, "#c4ccd0" if y0 == base else "#93a08e")
        f.r(x0, y0 - high, x1 - x0, 2, light).r(x0, y0 - high + 2, x1 - x0, 1, WOOD[1])
        if winter:
            f.r(x0, y0 - high - 1, x1 - x0, 2, SNOW[4])
    for j in range(back - base, 1):  # the side facing away
        f.r(x1 - 1, base + j - 14 + (j < -10), 1, 2, light)
    for x, y in ((x1 - 2, back), (x0 + (x1 - x0) // 2, base), (x1 - 2, base)):
        f.r(x - 1, y - 20, 4, 21, wood).r(x - 1, y - 20, 1, 21, light).r(x + 2, y - 20, 1, 21, WOOD[0]).r(x - 1, y - 21, 4, 1, SNOW[4] if winter else light)
    wall_foot(f, x0 + 2, x1 - 2, base, season, seed)


# wall width, wall height, roof height, windows as (x, width), width of the hen run
HENHOUSE = {1: (60, 30, 29, ((38, 15),), 0), 2: (74, 31, 33, ((37, 13), (55, 13)), 36), 3: (98, 33, 37, ((39, 15), (59, 13), (78, 13)), 36)}


def henhouse(season, asleep=False, step=1, raw=False):
    """Steps 2 and 3 are the improved houses, `raw` is one that is being built."""
    W, hw, hr, windows, run = HENHOUSE[step]
    c = kit.wallroof(W, hw, hr, lambda w, h: raw_planks(w, h, 15, 5) if raw else planks(w, h, seed=15, p=5), lambda w, h: rafters(w, h) if raw else pantile(w, h, seed=16), seed=3, ridge=RAW if raw else TILE)
    ov, yw, winter = c.ov, c.yw, season == "winter"
    if winter:
        snow_on_roof(c, 14, hr, 21)
    if season == "autumn":
        leaves_on_roof(c, 4, c.w - 4, 16, yw - 2, 34, 12)
    kit.door(c, ov + 8, yw + 8, 11, 19, "#e2b94e", top=0)
    c.r(ov + 12, yw + 13, 1, 1, "#7a4a22").r(ov + 14, yw + 13, 1, 1, "#7a4a22").r(ov + 12, yw + 14, 3, 1, "#7a4a22").r(ov + 13, yw + 15, 1, 1, "#7a4a22")  # heart
    for x, w in windows:
        pane(c, ov + x, yw + 7, w, 12, "winter" if asleep else season, rows=1)
        if step > 1 and not raw:
            window_box(c, ov + x - 1, yw + 20, w + 2, season, x)
    if asleep and not winter:
        c.r(ov + 37, yw + 19, 17, 1, WHT[4]).r(ov + 37, yw + 20, 17, 1, WHT[1])
    # the hens' own little hatch
    hx, hy = ov + 25, yw + 12
    c.r(hx - 1, hy - 1, 10, 12, WHT[3]).r(hx, hy, 8, 11, "#22131a")
    if asleep:
        c.t(hx, hy, planks(8, 11, ramp("#8a5a2c", "#b07c38", "#cf9c48", "#e6bc62", "#f2d68a"), 4, 3, 1)).r(hx, hy + 4, 8, 1, "#8a5a2c").r(hx + 5, hy + 5, 2, 1, INK)
    else:
        c.r(hx, hy + 8, 8, 3, GOLD[2]).r(hx + 1, hy + 7, 5, 1, GOLD[3]).r(hx + 2, hy + 9, 4, 1, GOLD[4])
        c.r(hx - 1, hy - 4, 10, 3, "#e2b94e").r(hx - 1, hy - 4, 10, 1, "#f6d880").r(hx + 3, hy - 5, 2, 1, INK)  # raised hatch
    # painted hen over the hatch
    c.r(hx + 1, yw + 3, 5, 3, CREAM).r(hx, yw + 2, 2, 2, CREAM).r(hx + 5, yw + 1, 2, 3, CREAM).r(hx + 5, yw, 2, 1, "#e0503c").r(hx + 7, yw + 2, 1, 1, "#f0b040")
    if step == 3:
        up = 40
        c = grown(c, top=up)
        yw += up
        hy += up
        turret(c, ov + W // 2, up + 24, season, raw)
    f = paste(Cv(c.w + 2 + 2 * PAD + run, c.h + 2 + 2 * PAD), soft_line(c.im()) if season == "winter" else c.im(), PAD, PAD)
    X, base = PAD + 1, PAD + 1 + c.h
    middle = X + ov + (W + run) // 2
    if raw:
        scaffold(f, X + ov, X + ov + W + run, base, hw + 24)
        return f.im(None), middle + 1, base + 1
    if step == 3:
        weather_cock(f, X + ov + W // 2, X + 29 - winter)
    if run:
        hen_run(f, X + ov + W, X + ov + W + run, base, season, 12)
    wall_foot(f, X + ov, X + ov + W, base, season, 31, [(X + ov + 5, X + ov + 38)])
    # the ramp with its cleats
    rx, ry = X + hx, PAD + 1 + hy + 11
    for j in range(12):
        k = j // 2
        f.r(rx - 1 + k, ry + j, 9, 1, WOOD[4] if j % 3 else WOOD[1]).r(rx - 1 + k, ry + j, 1, 1, WOOD[1]).r(rx + 7 + k, ry + j, 1, 1, WOOD[1])
        if winter and j % 3 == 1:
            f.r(rx + k, ry + j, 5, 1, SNOW[4])
    f.r(rx + 5, ry + 12, 9, 1, INK)
    if winter:
        icicles(f, X + 3, X + c.w - 4, PAD + 1 + yw + 3, 9, 4)
        paste(f, sheaf(True), X + c.w - 13 + run, base - 24)
    else:
        flower_bed(f, X + ov + 41, X + ov + W - 1, base, season, 8)
        r = RNG(3)
        for _ in range(16):  # spilled straw and grain
            f.r(rx + r.integers(-7, 17), ry + r.integers(11, 15), 2, 1, GOLD[2 + r.integers(3)])
        if season == "autumn":
            paste(f, pumpkin(9), X + c.w - 9, base - 6)
    return f.im(None), middle + 1, base + 1


def snow_on_gable(c, D, slope, seed):
    """Thick snow on a roof that runs away from the viewer."""
    y, x = np.mgrid[0:c.h, 0:c.w]
    d = np.abs(x + 0.5 - c.w / 2)
    front = D + d * slope  # the white edge of the roof
    gap = np.clip(5 + vn(c.w, 1, 15, seed)[0] * 5, 3, 9)
    m = (y >= front - D - 3 + (d > c.w / 2 - 3) * 2) & (y < front - gap + 1) & (y >= 0)
    t = 3.3 + vn(c.w, c.h, 20, seed + 1) * 0.9 + bay(c.h, c.w) * 0.8 - (x > c.w / 2) * 1.0
    t += (y < front - D - 1) * 0.8 - (y > front - gap - 1.5) * 1.5 + (d < 2) * 0.8
    t -= ((y - front + np.rint(vn(c.w, c.h, 30, seed + 5) * 3)) % 9 < 1) * 0.8
    c.t(0, 0, tone(SNOW, t), m)
    edge = (y >= front - 5) & (y < front - 1) & (vn(c.w, 1, 9, seed + 3)[0] > -0.35)
    c.t(0, 0, tone(SNOW, 4 - (y >= front - 2) * 2 - (x > c.w / 2) * 0.7), edge)


def lean_to(season, inside, D=52, raw=False):
    """An open shed against the right wall of the barn: (image, x of the barn wall, y of the ground)."""
    W, over, slope, winter = 26, 3, 0.36, season == "winter"
    tall = 42
    c = Cv(W + over, tall + D + 2)
    base = c.h
    y, x = np.mgrid[0:c.h, 0:c.w]
    front = base - tall + x * slope  # the edge of the roof towards the viewer
    # the back wall in shade, then what is kept there
    c.t(0, 0, (raw_planks if raw else planks)(c.w, c.h, seed=9) * 0.42, (y >= front) & (x < W))
    c.r(0, base - 3, W, 3, "#6a4a38")
    if not raw:
        if inside == "hay":
            r = RNG(7)
            for row, xs in ((0, (0, 12)), (1, (4,))):
                for k in xs:
                    top = base - 11 - row * 10
                    c.t(k, top, tone(GOLD, 2.4 + r.normal(0, 0.8, (10, 12)) - np.mgrid[0:10, 0:12][0] * 0.12))
                    c.r(k, top + 9, 12, 1, GOLD[0]).r(k + 11, top, 1, 10, GOLD[0]).r(k + 3, top, 1, 10, "#a8482e").r(k + 8, top, 1, 10, "#a8482e")
        else:
            for row in range(4):
                for k in range(5):
                    disc(c, 2 + k * 4 + row % 2 * 2, base - 3 - row * 4, 1.7, 1.7, ramp("#7a4a2c", "#a8703f", "#d0985c", "#e8bc80", "#f8dcaa"))
            im = lantern(season)
            c.r(16, base - 30, 1, 4, INK)
            paste(c, im, 12, base - 28)
    # posts and roof
    c.r(W - 4, 0, 4, 0, WHT[3])
    for k in (W - 4,):
        t = int(base - tall + k * slope)
        c.r(k, t, 4, base - t, WHT[3]).r(k, t, 1, base - t, WHT[4]).r(k + 3, t, 1, base - t, WHT[1])
        for j in range(7):
            c.r(k - 1 - j, t + 9 - j, 1, 3, WHT[2])
    roof = rafters(c.h + c.w, c.w) if raw else pantile(c.h + c.w, c.w, TILE2, seed=12)
    m = (y >= front - D) & (y < front + 1)
    down = np.clip((y - front + D).astype(int), 0, c.h + c.w - 1)
    c.t(0, 0, roof[x, down] * 0.84, m)
    if winter:
        gap = np.clip(4 + vn(c.w, 1, 9, 3)[0] * 4, 2, 7)
        t = 3.0 + vn(c.w, c.h, 14, 6) * 0.9 + bay(c.h, c.w) * 0.8
        c.t(0, 0, tone(SNOW, t), (y >= front - D - 2) & (y < front - gap))
    elif season == "autumn":
        r = RNG(16)
        for _ in range(16):
            k = int(r.integers(4, c.w - 3))
            c.r(k, base - tall + k * slope - 3 - r.random() * (D - 8), 2, 1, LEAF[r.integers(5)])
    c.t(0, 0, tone(WHT, np.full((c.h, c.w), 3.0)), (y >= front - 2) & (y < front + 1))
    c.t(0, 0, tone(WHT, np.full((c.h, c.w), 1.0)), (y >= front + 1) & (y < front + 2))
    return c


def cupola(c, x, foot, season):
    """The airing hood on the ridge of the big barn."""
    c.r(x - 7, foot - 13, 14, 13, WHT[3]).r(x - 7, foot - 13, 2, 13, WHT[4]).r(x + 5, foot - 13, 2, 13, WHT[1])
    c.r(x - 4, foot - 10, 8, 8, "#3a2028")
    for y in range(-9, -2, 2):
        c.r(x - 4, foot + y, 8, 1, WHT[2])
    for j in range(8):
        q = 2 + j
        c.r(x - q, foot - 21 + j, q, 1, SNOW[4] if season == "winter" else TILE2[3]).r(x, foot - 21 + j, q, 1, SNOW[2] if season == "winter" else TILE2[1])
    c.r(x - 10, foot - 13, 20, 1, WHT[3])


# sheds to the left and right of the barn
BARN = {1: ("", ""), 2: ("", "hay"), 3: ("wood", "hay")}
SHED = 26


def barn(season, step=1, raw=False):
    """Steps 2 and 3 are the improved barns, `raw` is one that is being built."""
    W, hw, hg, D, up = 114, 44, 38, 52, 14
    winter = season == "winter"
    c = kit.gable(W, hw, hg, D, lambda w, h: planks(w, h, seed=5), lambda w, h: pantile(w, h, TILE2, seed=6))
    ov, slope = c.ov, hg / (W / 2)
    c = grown(c, top=up)
    if winter:
        snow_on_gable(c, D + up, slope, 5)
    cx, yb, yw, loft = ov + W // 2, c.h, up + D + hg, up + D
    if season == "autumn":
        r = RNG(6)
        for _ in range(100):
            x = int(r.integers(4, c.w - 5))
            y = int(up + abs(x - cx) * slope + r.random() ** 0.6 * (D - 5))
            q = H(LEAF[r.integers(5)])
            c.r(x, y, 2, 1, q).r(x + r.integers(0, 2), y + 1, 1, 1, q * 0.72)
    # doors
    c.r(cx - 24, yb - 42, 48, 39, WHT[3]).r(cx - 24, yb - 42, 48, 1, WHT[4])
    for k in (0, 1):
        x = cx - 22 + k * 23
        c.t(x, yb - 40, planks(21, 37, seed=8 + k, shade=2))
        for y in (40, 23, 5):
            c.r(x, yb - y, 21, 2, WHT[3]).r(x, yb - y + 2, 21, 1, FALU[1])
        for y in (-38, -21):
            c.l(x + 20 * k, yb + y, x + 20 * (1 - k), yb + y + 15, WHT[3], 2, 1)
    c.r(cx - 3, yb - 26, 1, 5, INK).r(cx + 2, yb - 26, 1, 5, INK)
    # hay loft with a barn owl
    c.r(cx - 10, loft + 14, 20, 17, WHT[3]).r(cx - 10, loft + 14, 20, 1, WHT[4]).r(cx - 8, loft + 16, 16, 13, "#2c161c")
    r = RNG(4)
    for x in range(cx - 8, cx + 8):
        h = int(5 + 2.5 * np.sin((x - cx + 8) / 16 * 3.14) + r.integers(0, 2))
        for j in range(h):
            c.r(x, loft + 28 - j, 1, 1, GOLD[int(np.clip(2 + j / 3 + r.normal(0, 0.7), 1, 4))])
    for x, n in ((-7, 3), (-3, 5), (1, 3), (5, 4)):
        c.r(cx + x, loft + 29, 1, n, GOLD[3]).r(cx + x + 1, loft + 30, 1, n - 1, GOLD[2])
    c.r(cx + 2, loft + 17, 5, 5, "#fbf0dc").r(cx + 2, loft + 17, 5, 1, "#c89858").r(cx + 3, loft + 19, 1, 1, INK).r(cx + 5, loft + 19, 1, 1, INK).r(cx + 4, loft + 20, 1, 1, "#e0a050")
    c.r(cx - 1, loft + 6, 2, 6, WOOD[1]).r(cx, loft + 12, 1, 2, "#d8c49a")  # hoist
    for x in (9, 91):
        pane(c, ov + x, yw + 12, 14, 15, season)
        if winter:
            star(c, ov + x + 7, yw + 18)
        window_box(c, ov + x - 1, yw + 28, 16, season, x)
    # horseshoe and lamp
    c.r(cx - 2, yb - 48, 1, 4, "#cfd6da").r(cx + 1, yb - 48, 1, 4, "#a3b4bf").r(cx - 1, yb - 45, 2, 1, "#cfd6da")
    if winter:
        for k in (-13, 12):
            wreath(c, cx + k, yb - 31)
        for x in range(cx - 25, cx + 25):
            c.r(x, yb - 44 + (x % 9 == 0), 1, 2, SNOW[4])
        for x in range(cx - 10, cx - 1):
            c.r(x, loft + 28, 1, 2, SNOW[4])
    lside, rside = BARN[step]
    pl, pr = SHED if lside else 0, SHED if rside else 0
    if step == 3:
        cupola(c, cx, up + 26, season)
    if step > 1:  # the sheds stand behind the edge of the big roof
        body, c = c, grown(c, left=pl, right=pr)
        c.a[:] = 0
        for inside, flip in ((rside, False), (lside, True)):
            if inside:
                shed = lean_to(season, inside, D, raw)
                if flip:
                    shed.a = shed.a[:, ::-1]
                m = shed.a[..., 3] > 0
                c.t(pl + ov + W if not flip else pl + ov - shed.w, c.h - shed.h, shed.a[..., :3], m)
        c.t(pl, 0, body.a[..., :3], body.a[..., 3] > 0)
        cx += pl
    f = paste(Cv(c.w + 2 + 2 * PAD, c.h + 2 + 2 * PAD), soft_line(c.im()) if season == "winter" else c.im(), PAD, PAD)
    X, base = PAD + 1, PAD + 1 + c.h
    left, right = X + pl + ov, X + pl + ov + W
    middle = (left - pl + right + pr) // 2
    # weather cock at the far end of the ridge
    weather_cock(f, X + cx, X + up - (4 if winter else 1))
    if winter:
        for k in range(8, 58, 6):
            for s in (-1, 1):
                icicles(f, X + cx + s * k, X + cx + s * k + 1, int(PAD + 3 + loft + k * slope), k + s + 9)
    if raw:
        for q, a, b in ((pr, right, right + pr), (pl, left - pl, left)):
            if q:
                scaffold(f, a - 24, b + 2, base, 60)
        return f.im(None), middle + 1, base + 1
    wall_foot(f, left - pl, right + pr, base, season, 9, [(X + cx - 25, X + cx + 25)])
    r = RNG(2)
    if not winter:
        flower_bed(f, left + 3, left + 30, base, season, 14)
        flower_bed(f, right - 29, right - 3, base, season, 15)
        for _ in range(26):
            f.r(X + cx + r.integers(-20, 19), base + r.integers(-1, 3), 2, 1, GOLD[2 + r.integers(3)])
    # pitchfork by the door
    x = X + cx + 27
    f.l(x, base - 1, x + 2, base - 27, WOOD[4]).l(x + 1, base - 1, x + 3, base - 27, WOOD[1]).r(x, base - 29, 6, 1, METAL[1])
    for k in (0, 2, 5):
        f.r(x + k, base - 35, 1, 6, METAL[2])
    if winter:
        paste(f, sheaf(True), left - pl - 9, base - 23)
        wall_foot(f, x - 2, x + 6, base, season, 9)
    elif season == "autumn":
        for dx, w in ((2, 13), (14, 9), (-6, 9)):
            im = pumpkin(w)
            paste(f, im, right + pr - 14 + dx, base + 4 - im.height)
        paste(f, sheaf(), left - pl - 9, base - 22)
    return f.im(None), middle + 1, base + 1


# ---- market stall ----
def basket(fill=None):
    c = Cv(16, 14)
    y, x = np.mgrid[0:8, 0:14]
    c.t(1, 6, tone(WICKER, 2.0 + ((x // 2 + y // 2) % 2) * 1.2 - x / 14 * 1.2 - (y > 6)), (x >= y // 3) & (x < 14 - y // 3))
    for a in np.arange(0.1, 3.1, 0.06):
        if fill != "none":
            c.r(round(7.5 + np.cos(a) * 6.5), round(6 - np.sin(a) * 5.6), 1, 1, WICKER[1 + (a > 1.5)])
    if fill == "eggs":
        for i, (ex, ey) in enumerate(((2, 4), (6, 3), (10, 4), (4, 5), (8, 5), (12, 5))):
            egg(c, ex, ey, i)
    elif fill == "apples":
        for ex, ey in ((3, 4), (7, 3), (10, 4), (5, 5), (9, 5), (12, 5)):
            c.r(ex, ey, 3, 3, RED).r(ex, ey, 1, 1, "#f59a7a").r(ex + 1, ey - 1, 1, 1, "#4d8a48")
    c.r(1, 6, 14, 2, WICKER[3]).r(1, 7, 14, 1, WICKER[1])
    for i in range(1, 15, 2):
        c.r(i, 6, 1, 1, WICKER[4])
    return c.im()


def egg(c, x, y, i=0):
    a, b, d = (("#fffaf0", "#e8d8c4", "#c8b09c"), ("#e8b888", "#cc9464", "#a87048"), ("#fff4dc", "#ecd2ac", "#cba982"))[i % 3]
    c.r(x, y + 1, 3, 2, b).r(x, y + 1, 2, 1, a).r(x + 1, y, 1, 1, a).r(x + 2, y + 2, 1, 1, d)


def carrots(c, x, y):
    """A bunch lying on the counter, leaves to the right."""
    for k in range(4):
        yy = y + k * 2
        c.r(x + k % 2, yy, 7, 2, "#ee8434").r(x + k % 2, yy, 5, 1, "#ffb062").r(x - 1 + k % 2, yy + 1, 1, 1, "#c8602a").r(x + 3, yy + 1, 1, 1, "#c8602a")
    for k in range(9):
        c.l(x + 8, y + 1 + k * 0.6, x + 13, y - 2 + k * 1.2, GRN2[2 + k % 3])


def jug(c, x, y, season, seed=0):
    """A jug with cut flowers, foot at y."""
    r = RNG(seed)
    G = GRASS["summer"]
    for k in range(-3, 4):
        kind = {"spring": "tulip", "autumn": "heather"}.get(season, "daisy")
        flower(c, x + 3 + k, y - 6, int(5 + r.integers(0, 4) - abs(k) * 0.7), (TULIP if season == "spring" else MEADOW)[r.integers(4)], G, kind)
    c.r(x, y - 7, 7, 7, "#8fb0c4").r(x, y - 7, 2, 7, "#dce8ee").r(x + 6, y - 7, 1, 7, "#5f86a4").r(x, y - 8, 7, 1, "#eef4f6").r(x + 2, y - 4, 3, 1, BLUE)


def stall(season="summer", stocked=True):
    c, winter = Cv(74, 70), season == "winter"
    top, counter, base = 6, 43, 69
    # back wall and shelf in the shade
    c.t(4, top + 14, planks(66, counter - top - 12, WOOD[:4], 6, 12, 14) * 0.82)
    c.r(8, 33, 58, 2, WOOD[3]).r(8, 35, 58, 1, WOOD[0])
    if stocked:
        for i, x in enumerate(range(10, 62, 7)):
            q = [("#d8565a", "#fbe8c8"), ("#8ab0d0", "#f0f6fa"), ("#e8b04a", "#fff0c0")][i % 3]
            c.r(x, 28, 4, 5, q[0]).r(x, 28, 1, 5, q[1]).r(x, 27, 4, 1, CREAM)  # jars of jam and honey
    # counter
    c.t(2, counter + 5, planks(70, base - counter - 5, WOOD[1:], 7, 4, 5))
    c.r(0, counter, 74, 5, WOOD[4]).r(0, counter, 74, 1, "#d0ab78").r(0, counter + 4, 74, 1, WOOD[1])
    for x in range(9, 74, 13):
        c.r(x, counter + 1, 3, 1, WOOD[3])
    c.r(2, base - 2, 70, 2, WOOD[1])
    # painted flower garland on the front
    c.r(24, counter + 8, 26, 12, "#f1e4c8").r(24, counter + 8, 26, 1, "#fffaf0").r(24, counter + 19, 26, 1, "#b09a78")
    for x in (28, 37, 46):
        big = x == 37
        c.r(x - 1 - big, counter + 13, 3 + 2 * big, 2, "#c83a40").r(x, counter + 12 - big, 1, 4 + 2 * big, "#c83a40").r(x, counter + 13, 1, 1, "#ffe08e")
    for x in (31, 34, 40, 43):
        c.r(x, counter + 14, 2, 1, "#4d8a48").r(x + x % 2, counter + 13 + (x % 2) * 2, 1, 1, "#4d8a48")
    # posts
    for x in (1, 70):
        c.r(x, top + 10, 3, base - top - 10, WHT[3]).r(x + 2, top + 10, 1, base - top - 10, WHT[1])
    if stocked:
        paste(c, sheaf(), 5, counter - 23)
        paste(c, basket("apples" if winter or season == "autumn" else "eggs"), 22, counter - 12)
        jug(c, 60, counter + 1, "autumn" if winter else season, 3)
        if season == "autumn":
            paste(c, pumpkin(14), 40, counter - 12)
        else:
            carrots(c, 41, counter - 5)
        if winter:  # straw stars and gingerbread hearts on a string
            for x in range(13, 62, 8):
                c.r(x + 1, 21, 1, 3, CREAM).r(x, 24, 1, 2, "#a8602e").r(x + 2, 24, 1, 2, "#a8602e").r(x + 1, 25, 1, 3, "#a8602e").r(x, 25, 3, 1, "#fff0e0")
    # striped awning, a little rounded
    for y in range(18):
        inset = max(0, 3 - y // 2)
        for x in range(inset, 74 - inset):
            s = (x + 1) // 8 % 2
            shade = 1.06 - y * 0.012 - (y > 13) * 0.05 - ((x + 1) % 8 == 7) * 0.09
            c.r(x, top + y, 1, 1, np.minimum(255, H("#fbf3e4" if s else "#cf3f42") * shade))
    c.r(3, top, 68, 1, "#e8d8c0").r(0, top + 13, 74, 1, "#8e2c34")
    for k in range(10):  # scalloped edge
        x = k * 8 - 1
        q = H("#fbf3e4" if k % 2 else "#cf3f42")
        c.r(x, top + 18, 8, 2, q * 0.97).r(x + 1, top + 20, 6, 1, q * 0.94).r(x + 2, top + 21, 4, 1, q * 0.86)
    if not winter and stocked:  # bunting
        for i, x in enumerate(range(7, 67, 6)):
            q = BLUE if i % 2 else YELLOW
            c.r(x, 29 - 2 + (i in (3, 4, 5, 6)), 4, 1, q).r(x + 1, 30 - 2 + (i in (3, 4, 5, 6)), 2, 1, q)
    if winter:
        y, x = np.mgrid[0:16, 0:74]
        low = 9 + vn(74, 1, 12, 6)[0] * 5
        m = (y <= low) & (np.minimum(x, 73 - x) >= np.clip(3 - y, 0, 3))
        c.t(0, top - 4, tone(SNOW, 3.5 + vn(74, 16, 14, 2) + bay(16, 74) * 0.7 - (low - y < 2) * 1.6), m)
        for i, x in enumerate(range(3, 72, 5)):
            c.r(x, top + 22 + (i % 3 == 1), 2, 2, LIGHT[i % 5]).r(x, top + 22 + (i % 3 == 1), 1, 1, "#ffffff")
    if season == "autumn":
        leaves_on_roof(c, 4, 70, top + 1, top + 16, 16, 3)
    f = paste(Cv(80, 80), soft_line(c.im()) if winter else c.im(), 2, 2)
    base += 3
    wall_foot(f, 5, 74, base, season, 17, [(5, 20), (55, 72)] if not winter else [(55, 72)])
    if stocked:
        paste(f, basket("apples" if season == "autumn" else None) if not winter else lantern(), 56, base - 12)
        if season == "autumn":
            paste(f, pumpkin(13), 6, base - 10)
        elif not winter:
            crate(f, 6, base - 10)
    if winter:
        icicles(f, 5, 76, top + 25, 3, 7)
    return f.im(None), 41, base + 1


# ---- the bigger stalls ----
def goods_sign(c, x, y, w=30):
    """A painted sign with an egg, a carrot and a flower. (x, y) is its top left corner."""
    c.r(x, y, w, 13, "#f1e4c8").r(x, y, w, 1, "#fffaf0").r(x, y + 12, w, 1, "#b09a78").r(x, y, 1, 13, "#2f6cb0").r(x + w - 1, y, 1, 13, "#2f6cb0")
    c.r(x + 5, y + 3, 3, 7, "#cc9464").r(x + 4, y + 5, 5, 4, "#cc9464").r(x + 5, y + 4, 2, 4, "#efc79c")
    m = x + w // 2 - 3
    c.r(m, y + 5, 6, 3, "#ee8434").r(m, y + 5, 5, 1, "#ffb062").r(m - 1, y + 6, 1, 1, "#c8602a").r(m + 6, y + 4, 2, 2, "#4d8a48").r(m + 6, y + 7, 2, 1, "#7bae4e")
    f = x + w - 7
    c.r(f, y + 7, 1, 4, "#4d8a48").r(f - 2, y + 4, 5, 1, RED).r(f, y + 2, 1, 5, RED).r(f - 1, y + 3, 3, 3, "#e8566a").r(f, y + 4, 1, 1, "#ffe08e")


def awning(c, x0, x1, y, high=9, winter=False):
    """A striped cloth over a hatch or a window."""
    for j in range(high):
        for x in range(x0 + max(0, 2 - j), x1 - max(0, 2 - j)):
            c.r(x, y + j, 1, 1, np.minimum(255, H("#fbf3e4" if (x - x0) // 6 % 2 else "#cf3f42") * (1.06 - j * 0.022)))
    for k in range(0, x1 - x0, 6):
        w = min(6, x1 - x0 - k)
        q = H("#fbf3e4" if k // 6 % 2 else "#cf3f42")
        c.r(x0 + k, y + high, w, 1, q * 0.9).r(x0 + k + 1, y + high + 1, max(1, w - 2), 1, q * 0.8)
    if winter:
        n = vn(x1 - x0, 1, 9, x0)[0]
        for i in range(2, x1 - x0 - 2):
            h = int(np.clip(3 + n[i] * 3, 1, 5))
            c.r(x0 + i, y - 1, 1, h, SNOW[4]).r(x0 + i, y - 1 + h, 1, 1, SNOW[2])


def table(c, x0, x1, y, base):
    """A counter of planks, its top at y."""
    c.t(x0 + 2, y + 4, planks(x1 - x0 - 4, base - y - 4, WOOD[1:], 7, x0, 4))
    c.r(x0, y, x1 - x0, 4, WOOD[4]).r(x0, y, x1 - x0, 1, "#d0ab78").r(x0, y + 3, x1 - x0, 1, WOOD[1])


def garland(c, x0, x1, y):
    """Lights along the eaves in winter."""
    for i, x in enumerate(range(x0, x1, 5)):
        c.r(x, y + (i % 3 == 1), 2, 2, LIGHT[i % 5]).r(x, y + (i % 3 == 1), 1, 1, "#ffffff")


def shed(season, raw=False):
    """Step 2: a red shed with a wide hatch. The goods lie on the counter, see WARES."""
    W, hw, hr, winter = 84, 42, 27, season == "winter"
    c = kit.wallroof(W, hw, hr, lambda w, h: raw_planks(w, h, 15, 5) if raw else planks(w, h, seed=35, p=5), lambda w, h: rafters(w, h) if raw else pantile(w, h, seed=36), seed=5, ridge=RAW if raw else TILE)
    ov, yw = c.ov, c.yw
    if winter:
        snow_on_roof(c, 14, hr, 23)
    if season == "autumn":
        leaves_on_roof(c, 4, c.w - 4, 16, yw - 2, 34, 14)
    x0, x1, counter = ov + 8, ov + W - 8, yw + 27
    c.r(x0 - 2, yw + 6, x1 - x0 + 4, 22, WHT[3]).r(x0, yw + 8, x1 - x0, 20, "#3a2228").t(x0, yw + 10, planks(x1 - x0, 18, WOOD[:4], 6, 12, 14) * 0.72)
    if not raw:
        c.r(x0 + 1, yw + 17, x1 - x0 - 2, 1, WOOD[3])
        for i, x in enumerate(range(x0 + 4, x1 - 5, 7)):  # jars
            q = [("#d8565a", "#fbe8c8"), ("#8ab0d0", "#f0f6fa"), ("#e8b04a", "#fff0c0")][i % 3]
            c.r(x, yw + 13, 4, 4, q[0]).r(x, yw + 13, 1, 4, q[1]).r(x, yw + 12, 4, 1, CREAM)
        awning(c, x0 - 4, x1 + 4, yw + 1, 8, winter)
        table(c, x0 - 4, x1 + 4, counter, yw + hw - 1)
        goods_sign(c, ov + W // 2 - 18, top := yw - 19, 36)
        if winter:
            garland(c, 4, c.w - 4, yw + 1)
            c.r(ov + W // 2 - 18, top - 1, 36, 2, SNOW[4])
    f = paste(Cv(c.w + 2 + 2 * PAD, c.h + 2 + 2 * PAD), soft_line(c.im()) if winter else c.im(), PAD, PAD)
    X, base = PAD + 1, PAD + 1 + c.h
    if raw:
        scaffold(f, X + ov, X + ov + W, base, hw + 20)
        return f.im(None), X + ov + W // 2 + 1, base + 1
    wall_foot(f, X + ov, X + ov + W, base, season, 41)
    if winter:
        icicles(f, X + 3, X + c.w - 4, PAD + 1 + yw + 3, 9, 6)
        paste(f, lantern(), X + ov - 7, base - 14)
    else:
        crate(f, X + ov - 6, base - 10)
        if season == "autumn":
            paste(f, pumpkin(13), X + ov + W - 8, base - 9)
        else:
            paste(f, flowerpot("#e8566a", season, 7), X + ov + W - 8, base - 19)
    return f.im(None), X + ov + W // 2 + 1, base + 1


SHOP_W = 132


def farm_shop(season, raw=False):
    """Step 3: a shop with a door to walk in by, two big windows and tables with goods outside."""
    W, hw, hr, winter = SHOP_W, 48, 36, season == "winter"
    c = kit.wallroof(W, hw, hr, lambda w, h: raw_planks(w, h, 15, 5) if raw else planks(w, h, seed=45, p=5), lambda w, h: rafters(w, h) if raw else pantile(w, h, seed=46), seed=7, ridge=RAW if raw else TILE)
    ov, yw = c.ov, c.yw
    if winter:
        snow_on_roof(c, 14, hr, 25)
    if season == "autumn":
        leaves_on_roof(c, 4, c.w - 4, 16, yw - 2, 50, 16)
    m = ov + W // 2
    if raw:
        c.r(m - 9, yw + 12, 18, hw - 12, "#3a2228")
        for x in (ov + 9, m + 15):
            c.r(x, yw + 10, 42, 18, "#3a2228")
    else:
        kit.door(c, m - 8, yw + 14, 17, 31, "#3f6b62")
        wreath(c, m, yw + 23) if winter else None
        for x in (ov + 9, m + 15):  # shop windows with shelves of jars and bread
            pane(c, x, yw + 9, 42, 20, season, rows=1)
            for i in range(5):
                q = ["#d8565a", "#e8b04a", "#c98a4a", "#8ab0d0", "#b8743a"][(i + x) % 5]
                c.r(x + 4 + i * 7, yw + 21, 5, 5, q).r(x + 4 + i * 7, yw + 21, 1, 5, np.minimum(255, H(q) * 1.3)).r(x + 4 + i * 7, yw + 20, 5, 1, CREAM)
            awning(c, x - 4, x + 46, yw + 3, 7, winter)
        goods_sign(c, m - 20, yw - 9, 40)
        c.r(m - 14, yw - 11, 1, 2, INK).r(m + 13, yw - 11, 1, 2, INK)
        if winter:
            garland(c, 4, m - 21, yw + 1)
            garland(c, m + 22, c.w - 4, yw + 1)
            c.r(m - 20, yw - 10, 40, 2, SNOW[4])
    f = paste(Cv(c.w + 2 + 2 * PAD, c.h + 2 + 2 * PAD + 8), soft_line(c.im()) if winter else c.im(), PAD, PAD)
    X, base = PAD + 1, PAD + 1 + c.h
    if raw:
        scaffold(f, X + ov, X + ov + W, base, hw + 26)
        return f.im(None), X + m + 1, base + 1
    wall_foot(f, X + ov, X + ov + W, base, season, 43, [(X + m - 14, X + m + 14)])
    f.r(X + m - 13, base - 1, 27, 6, STONE[3]).r(X + m - 13, base - 1, 27, 1, STONE[5]).r(X + m - 13, base + 4, 27, 1, STONE[1])  # step
    for x0, x1 in ((X + ov + 2, X + m - 13), (X + m + 14, X + ov + W - 2)):
        t = Cv(x1 - x0, 29)  # a shelf at the back, and a table in front of it
        for x in (1, (x1 - x0) // 2 - 1, x1 - x0 - 4):
            t.r(x, 2, 3, 16, WOOD[2]).r(x, 2, 1, 16, WOOD[3])
        t.r(0, 0, x1 - x0, 3, WOOD[4]).r(0, 0, x1 - x0, 1, "#d0ab78").r(0, 2, x1 - x0, 1, WOOD[1])
        table(t, 0, x1 - x0, 17, 29)
        paste(f, t.im(), x0 - 1, base - 25)
    if winter:
        icicles(f, X + 3, X + c.w - 4, PAD + 1 + yw + 3, 9, 6)
        paste(f, lantern(), X + m - 24, base - 8)
        paste(f, lantern(), X + m + 16, base - 8)
    else:
        for x, q in ((X + ov - 9, "#e8566a"), (X + ov + W - 4, "#6f86e8")):
            paste(f, pumpkin(13) if season == "autumn" else flowerpot(q, season, 9), x, base - (8 if season == "autumn" else 18))
    return f.im(None), X + m + 1, base + 1


# Where the goods stand, from the anchor of the stall: the middle of their foot. The honesty box is the last one.
WARES = {
    1: [(-23, -27), (3, -27), (26, -27)],
    2: [(-28, -17), (-7, -17), (14, -17), (32, -17)],
    3: [(-56, -9), (-39, -9), (22, -9), (39, -9), (55, -9), (-48, -26), (-28, -26), (22, -26), (39, -26), (55, -26), (-47, 6), (47, 6), (-22, -9)],
}


def ware(good, n):
    """Goods on a counter, n is 1 (a little) to 3 (a lot)."""
    if good == "wheat":
        c = Cv(20, 20)
        small = sheaf().resize((13, 17), 0)
        for x in ((4,), (0, 7), (0, 7, 4))[n - 1]:
            paste(c, small, x, 3)
        return c.im(None)
    if good == "carrot":
        c = Cv(18, 18)
        for x, y in ((2, 9), (1, 4), (3, 0))[:n]:
            for k in range(4):
                c.r(x + k % 2, y + 1 + k * 2, 8, 2, "#ee8434").r(x + k % 2, y + 1 + k * 2, 6, 1, "#ffb062").r(x - 1 + k % 2, y + 2 + k * 2, 1, 1, "#c8602a")
            for k in range(7):
                c.l(x + 8, y + 2 + k * 0.8, x + 13, y + k * 1.3, GRN2[2 + k % 3])
        return c.im()
    if good == "flower":
        c, r = Cv(20, 24), RNG(4)
        heads = ((7, 8), (12, 9), (10, 5), (5, 5), (15, 6), (8, 2), (13, 2), (3, 9), (17, 10))[:(3, 6, 9)[n - 1]]
        for x, y in heads:
            c.l(x, y, 10, 15, GRN2[1 + r.integers(3)])
        for i, (x, y) in enumerate(heads):
            q = ["#e8566a", "#fff4e4", "#f6c944", "#8fa4ee", "#f08aa4"][i % 5]
            c.r(x - 1, y, 3, 1, q).r(x, y - 1, 1, 3, q).r(x, y, 1, 1, "#b0702a" if i % 5 == 2 else "#ffd860")
        c.r(6, 15, 8, 8, "#8fb0c4").r(6, 15, 2, 8, "#dce8ee").r(13, 15, 1, 8, "#5f86a4").r(6, 14, 8, 1, "#eef4f6").r(8, 18, 4, 1, BLUE)
        return c.im()
    if good == "flour":
        c = Cv(20, 22)
        small = sacks("flour", 1).crop((0, 6, 15, 23))
        for x, y in (((3, 5),), ((0, 5), (6, 5)), ((3, 0), (0, 5), (6, 5)))[n - 1]:
            paste(c, small, x, y)
        return c.im(None)
    if good == "wool":
        c = Cv(18, 18)
        for i, (x, y) in enumerate(((4, 13), (12, 13), (8, 7))[:n]):  # balls of white and grey wool
            R = WHT if i != 1 else ramp("#4a4a5c", "#6d6e80", "#9496a2", "#b8bac0", "#dcdcda")
            disc(c, x, y, 4, 4, R, 0.6)
            c.l(x - 2, y - 2, x + 1, y + 2, R[1]).l(x + 1, y - 2, x + 3, y + 1, R[1]).l(x - 3, y + 1, x - 1, y + 3, R[2])
        return c.im()
    if good == "bread":
        c = Cv(20, 17)
        for x, y in (((4, 10),), ((0, 10), (8, 10)), ((0, 10), (8, 10), (4, 4)))[n - 1]:
            c.r(x + 1, y, 9, 6, "#c98440").r(x, y + 1, 11, 4, "#c98440").r(x + 1, y, 8, 2, "#e6ae62").r(x + 1, y + 5, 9, 1, "#8f5228")
            for k in (2, 5, 8):
                c.r(x + k, y + 1, 1, 3, "#f7d596")
        return c.im()
    if good == "milk":
        c = Cv(20, 20)
        for x, y in ((8, 1), (3, 4), (13, 4))[:n]:  # bottles with blue caps
            c.r(x + 1, y, 3, 2, BLUE).r(x + 1, y + 2, 3, 2, "#dce8ee").r(x, y + 4, 5, 10, "#fffaf0").r(x, y + 4, 1, 10, "#ffffff").r(x + 4, y + 4, 1, 10, "#c3d3de").r(x, y + 5, 5, 1, "#dce8ee")
        c.r(1, 13, 18, 6, WOOD[3]).r(1, 13, 18, 1, "#d0ab78").r(1, 16, 18, 1, WOOD[1]).r(1, 13, 1, 6, WOOD[4]).r(18, 13, 1, 6, WOOD[1])
        return c.im()
    if good == "cinnamonbun":
        c = Cv(20, 16)
        c.r(0, 13, 20, 1, "#dce8ee").r(3, 14, 14, 1, "#a3b4bf")
        for x, y in (((7, 8),), ((3, 8), (10, 8)), ((3, 8), (10, 8), (6, 3)))[n - 1]:
            c.r(x + 1, y - 1, 5, 7, "#c98440").r(x, y, 7, 5, "#c98440").r(x + 1, y - 1, 4, 1, "#e6ae62").r(x, y, 1, 3, "#e6ae62").r(x + 1, y + 5, 5, 1, "#8f5228")
            c.r(x + 1, y + 1, 5, 1, "#6f3a22").r(x + 5, y + 1, 1, 3, "#6f3a22").r(x + 2, y + 3, 3, 1, "#6f3a22")  # the cinnamon goes round
            c.r(x + 2, y, 1, 1, "#ffffff").r(x + 4, y + 2, 1, 1, "#ffffff").r(x + 1, y + 4, 1, 1, "#ffffff")
        return c.im()
    if good in ("carrotcake", "applecake"):
        c, carrot = Cv(18, 19), good == "carrotcake"
        for y in (13, 7, 1)[:n]:
            side, top = ("#a85c2c", "#fff6e4") if carrot else ("#c98a44", "#f3c870")
            c.r(0, y + 4, 18, 1, "#dce8ee").r(3, y + 5, 12, 1, "#a3b4bf")
            c.r(2, y + 1, 14, 3, side).r(2, y, 14, 2, top).r(3, y - 1, 12, 1, top).r(13, y + 2, 3, 2, "#7a4226")
            for k in range(4):
                if carrot:
                    c.r(4 + k * 3, y - 1, 2, 1, "#ee8434").r(4 + k * 3, y - 1, 1, 1, "#5a994d")
                else:
                    c.r(4 + k * 3, y - 1, 2, 2, "#fbe8b0").r(5 + k * 3, y - 1, 1, 1, "#cf3f42")
        return c.im()
    c = Cv(16, 15)  # eggs and apples in a basket
    paste(c, basket("none"), 0, 1)
    spots = ((2, 5), (7, 5), (11, 5), (4, 3), (9, 3), (6, 1), (12, 3), (1, 3))[:(2, 5, 8)[n - 1]]
    for i, (x, y) in enumerate(sorted(spots, key=lambda q: q[1])):
        if good == "egg":
            egg(c, x, y + 1, i)
        else:
            c.r(x, y + 1, 4, 4, RED).r(x, y + 1, 2, 1, "#f59a7a").r(x + 2, y, 1, 1, "#4d8a48")
    c.r(2, 8, 14, 2, WICKER[3]).r(2, 9, 14, 1, WICKER[1])
    return c.im(None)


def honesty_box(n):
    """A blue box with a slot. n is how many coins there are, 0 to 3."""
    c = Cv(14, 16)
    for x, y in ((3, 4), (7, 3), (5, 1), (9, 4), (2, 2), (8, 0))[:n * 2]:
        c.r(x, y, 4, 4, "#c8912c").r(x, y, 3, 3, "#f3c95c").r(x, y, 2, 1, "#ffe99a")
    c.r(0, 6, 14, 10, BLUE).r(0, 6, 14, 1, "#6fa4dc").r(0, 15, 14, 1, "#1e4a80").r(3, 6, 8, 1, INK)
    c.r(5, 9, 4, 4, "#f3c95c").r(5, 9, 3, 1, "#ffe99a").r(6, 10, 2, 2, "#c8912c")
    return c.im()


def add_stalls(at):
    """The game puts the goods on the empty stalls. The plain names have goods and are used in the menus."""
    def filled(im, ax, ay, step):
        im = im.copy()
        *places, box = WARES[step]
        put = lambda q, x, y: im.alpha_composite(q, (ax + x - q.width // 2, ay + y - q.height + 1))
        for (x, y), good in sorted(zip(places, ("egg", "bread" if step > 2 else "carrot", "carrot" if step > 2 else "flower", "flower", "wheat", "apple", "flour", "carrotcake", "applecake", "wool", "milk", "cinnamonbun")), key=lambda q: q[0][1]):
            put(ware(good, 3), x, y)
        put(honesty_box(1), *box)
        return im, ax, ay

    for season in SEASONS:
        e = end(season)
        for step, name, picture in ((1, "stall", stall(season, False)), (2, "stall.2", shed(season)), (3, "stall.3", farm_shop(season))):
            at.add(f"{name}.empty{e}", *picture)
            at.add(f"{name}{e}", *filled(*picture, step))
    at.add("stall.2.build", *shed("summer", True))
    at.add("stall.3.build", *farm_shop("summer", True))
    for name, W, high, depth in (("stall", 70, 40, 26), ("stall.2", 84, 56, 34), ("stall.3", SHOP_W, 62, 58)):
        at.add(name + ".shadow", *shadow_of_building(W, high, depth))
    for step, places in WARES.items():
        at.spots["stall" + (f".{step}" if step > 1 else "") + ".wares"] = [list(p) for p in places]
    for good in ("wheat", "carrot", "flower", "egg", "apple", "flour", "bread", "carrotcake", "applecake", "wool", "milk", "cinnamonbun"):
        for n in (1, 2, 3):
            im = ware(good, n)
            at.add(f"ware.{good}.{n}", im, im.width // 2, im.height - 1)
    for n in range(4):
        im = honesty_box(n)
        at.add(f"honesty.{n}", im, im.width // 2, im.height - 1)


# ---- the sheepfold ----
# wall width, wall height, roof height, x of the wide door, windows as (x, width), width of the pen
SHEEPFOLD = {1: (62, 27, 27, 10, ((41, 13),), 32), 2: (84, 30, 32, 14, ((46, 14), (66, 13)), 32), 3: (106, 33, 38, 38, ((10, 15), (74, 13), (90, 12)), 36)}


def sheep_pen(f, x0, x1, base, season):
    """A pen of split poles beside the sheepfold. The manger stands in it, see MANGERS."""
    winter = season == "winter"
    r = RNG(21)
    for _ in range(26):
        f.r(x0 + r.integers(1, x1 - x0 - 3), base - r.integers(1, 15), 2, 1, GOLD[2 + r.integers(3)])
    rail = lambda x, y, w: f.r(x, y, w, 2, WOOD[3]).r(x, y, w, 1, SNOW[4] if winter else WOOD[4]).r(x, y + 2, w, 1, WOOD[0])
    for y in (-26, -21):
        rail(x0, base + y, x1 - x0)
    for j in range(17):  # the side facing away
        f.r(x1 - 2, base - 24 + j, 1, 5, WOOD[2 + (j % 5 == 0)])
    for x in (x0 + (x1 - x0) // 2, x1 - 3):
        f.r(x, base - 30, 3, 15, WOOD[2]).r(x, base - 30, 1, 15, WOOD[4]).r(x, base - 31, 3, 1, SNOW[4] if winter else WOOD[4])


def sheepfold(season, step=1, raw=False):
    """A low red house with a wide half door. Steps 2 and 3 are the improved ones, `raw` is one that is being built."""
    W, hw, hr, door, windows, run = SHEEPFOLD[step]
    seed, winter = 50 + step, season == "winter"
    tiles = (lambda w, h: rafters(w, h)) if raw else (lambda w, h: kit.turf(w, h, seed, GRASS["spring" if winter else season])) if step == 1 else (lambda w, h: pantile(w, h, TILE2 if step == 3 else TILE, seed=seed))
    c = kit.wallroof(W, hw, hr, lambda w, h: raw_planks(w, h, seed, 5) if raw else planks(w, h, seed=seed, p=5), tiles, seed=step, ridge=RAW if raw else (None if step == 1 else TILE2 if step == 3 else TILE))
    ov, yw = c.ov, c.yw
    if winter:
        snow_on_roof(c, 14, hr, 40 + step)
    if season == "autumn":
        leaves_on_roof(c, 4, c.w - 4, 16, yw - 2, 26 + 8 * step, 30 + step)
    # the door: dark inside, straw on the floor, the lower half closed
    x, w, top = ov + door, 22, yw + 5
    c.r(x - 2, top - 2, w + 4, hw - 3, WHT[3]).r(x - 2, top - 2, w + 4, 1, WHT[4]).r(x, top, w, hw - 5, "#2a161c")
    c.r(x, top + 5, w, 1, "#4a2c2a").r(x + 3, top, 1, 8, "#4a2c2a").r(x + w - 5, top, 1, 8, "#4a2c2a")
    half = hw - 5 - 11
    if raw:
        c.t(x, top + 11, raw_planks(w, half, 3, 5))
    else:
        c.t(x, top + 11, planks(w, half, seed=9, p=5, shade=2))
        c.r(x, top + 11, w, 2, WHT[4]).r(x, top + 9 + half, w, 2, WHT[3])
        c.l(x, top + 9 + half, x + w - 2, top + 12, WHT[3], 2, 1)
        c.r(x + 2, top + 9, w - 5, 2, GOLD[2]).r(x + 4, top + 8, 9, 1, GOLD[3])
        # a painted sheep over the door
        q = x + w // 2
        c.r(q - 4, yw - 1, 8, 4, CREAM).r(q - 3, yw - 2, 6, 1, CREAM).r(q + 3, yw - 2, 3, 3, INK).r(q - 3, yw + 3, 1, 2, INK).r(q + 2, yw + 3, 1, 2, INK)
    for k, (wx, ww) in enumerate(windows):
        pane(c, ov + wx, yw + 7, ww, 12, season, rows=1)
        if not raw and step > 1:
            window_box(c, ov + wx - 1, yw + 20, ww + 2, season, wx + 3)
    if step == 2 and not raw:  # hay looks out of the loft
        g = ov + 56
        c.r(g - 9, 14 + 9, 19, 17, WHT[3]).r(g - 7, 14 + 11, 15, 14, "#2c161c")
        r = RNG(8)
        for i in range(15):
            h = int(5 + 3 * np.sin(i / 14 * 3.14) + r.integers(0, 2))
            for j in range(h):
                c.r(g - 7 + i, 14 + 24 - j, 1, 1, GOLD[int(np.clip(2 + j / 3 + r.normal(0, 0.7), 1, 4))])
        for j in range(8):
            c.r(g - 1 - j - 1, 14 + 2 + j, 2 * j + 4, 1, (SNOW if winter else TILE)[3])
        c.r(g - 10, 14 + 9, 21, 1, WHT[4])
    if step == 3:
        up = 24
        c = grown(c, top=up)
        yw += up
        cupola(c, ov + W // 2, up + 17, season)
    f = paste(Cv(c.w + 2 + 2 * PAD + run, c.h + 2 + 2 * PAD), soft_line(c.im()) if winter else c.im(), PAD, PAD)
    X, base = PAD + 1, PAD + 1 + c.h
    left, right = X + ov, X + ov + W
    middle = left + (W + run) // 2
    if raw:
        scaffold(f, left, right + run, base, hw + 22)
        return f.im(None), middle + 1, base + 1
    sheep_pen(f, right, right + run, base, season)
    skip = [(X + x - 3, X + x + w + 3)]
    wall_foot(f, left, right, base, season, 50 + step, skip)
    r = RNG(5)
    for _ in range(18):
        f.r(X + x + r.integers(-3, w + 2), base + r.integers(-1, 3), 2, 1, GOLD[2 + r.integers(3)])
    if winter:
        icicles(f, X + 3, X + c.w - 4, PAD + 1 + yw + 3, 9, 5)
    elif step > 1:
        flower_bed(f, X + ov + (46 if step == 2 else 74), right - 2, base, season, 19)
    if season == "autumn":
        paste(f, pumpkin(11), right - 12, base - 7)
    return f.im(None), middle + 1, base + 1


# The middle of the foot of the manger in the pen, from the anchor of the sheepfold.
MANGERS = {step: [(W + run) // 2 - run // 2 - 1, -4] for step, (W, _, _, _, _, run) in SHEEPFOLD.items()}


def manger(meals, snow=False):
    """A rack with sheaves of wheat. `meals` is how much is left: 0 is empty, 3 is enough for the whole winter."""
    c = Cv(28, 24)
    c.r(2, 5, 2, 18, WOOD[1]).r(24, 5, 2, 18, WOOD[1])
    r = RNG(6)
    for i in range((0, 9, 16, 22)[meals]):  # ears above the rack and straw below
        x = 4 + (i * 7) % 20
        h = 8 + 2 * meals + r.integers(0, 3)
        c.l(x, 17, x + r.integers(-1, 2), 17 - h, GOLD[2 + r.integers(2)])
        c.r(x + r.integers(-1, 1), 17 - h, 2, 3, GOLD[3 + r.integers(2)]).r(x, 18 - h, 1, 1, GOLD[1])
    for x in range(3, 25, 4):  # slats
        c.r(x, 9, 1, 10, WOOD[4]).r(x + 1, 9, 1, 10, WOOD[1])
    for y in (8, 17):
        c.r(1, y, 26, 3, WOOD[3]).r(1, y, 26, 1, "#d0ab78").r(1, y + 2, 26, 1, WOOD[0])
    for x in (0, 25):
        c.r(x, 5, 3, 19, WOOD[2]).r(x, 5, 1, 19, WOOD[4]).r(x + 2, 5, 1, 19, WOOD[0])
    if snow:
        c.r(1, 7, 26, 1, "#f4f8fc").r(0, 4, 3, 1, "#f4f8fc").r(25, 4, 3, 1, "#f4f8fc")
    return c.im()


def add_sheepfold(at):
    """The game puts the manger in the pen. The plain names have a full one and are used in the menus."""
    for n in range(4):
        for e, snow in (("", False), (".winter", True)):
            im = manger(n, snow)
            at.add(f"manger.{n}{e}", im, im.width // 2, im.height - 1)
    for step, (W, hw, hr, _, _, run) in SHEEPFOLD.items():
        name = "sheepfold" + (f".{step}" if step > 1 else "")
        for season in SEASONS:
            im, ax, ay = sheepfold(season, step)
            at.add(f"{name}.body{end(season)}", im, ax, ay)
            im, q, (x, y) = im.copy(), manger(3, season == "winter"), MANGERS[step]
            im.alpha_composite(q, (ax + x - q.width // 2, ay + y - q.height + 1))
            at.add(name + end(season), im, ax, ay)
        at.add(name + ".build", *sheepfold("summer", step, True))
        im, _, ay = shadow_of_building(W, 12 + hw, 30 + 10 * (step == 3))
        at.add(name + ".shadow", im, (W + run) // 2, ay)
        at.spots[name + ".manger"] = [MANGERS[step]]


# ---- the cowshed ----
# wall width, wall height, roof height, x of the wide door, windows as (x, width), width of the pen
COWSHED = {1: (82, 34, 34, 12, ((46, 13), (64, 12)), 34), 2: (106, 36, 38, 14, ((54, 14), (74, 13), (90, 11)), 34), 3: (128, 38, 42, 53, ((9, 14), (30, 14), (86, 14), (107, 14)), 36)}


def cow_wall(w, h, seed, raw):
    """Red boards above a whitewashed wall."""
    if raw:
        return raw_planks(w, h, seed, 5)
    wall, low = np.array(planks(w, h, seed=seed, p=5)), h - 13
    wall[low:] = np.asarray(kit.plaster(w, 13, seed=seed))[..., :3]
    wall[low - 1] = WHT[4]
    wall[low] = WHT[1]
    return wall


def cowshed(season, step=1, raw=False):
    """A long cowshed with a wide door. Steps 2 and 3 are the improved ones, `raw` is one that is being built."""
    W, hw, hr, door, windows, run = COWSHED[step]
    seed, winter = 80 + step, season == "winter"
    R = TILE2 if step == 3 else TILE
    c = kit.wallroof(W, hw, hr, lambda w, h: cow_wall(w, h, seed, raw), lambda w, h: rafters(w, h) if raw else pantile(w, h, R, seed=seed), seed=step, ridge=RAW if raw else R)
    ov, yw = c.ov, c.yw
    if winter:
        snow_on_roof(c, 14, hr, 60 + step)
    if season == "autumn":
        leaves_on_roof(c, 4, c.w - 4, 16, yw - 2, 34 + 8 * step, 50 + step)
    # the door: high enough for a cow, with straw behind the closed lower half
    x, w, top = ov + door, 24, yw + 6
    c.r(x - 2, top - 2, w + 4, hw - 4, WHT[3]).r(x - 2, top - 2, w + 4, 1, WHT[4]).r(x, top, w, hw - 6, "#2a161c")
    c.r(x, top + 6, w, 1, "#4a2c2a").r(x + 4, top, 1, 11, "#4a2c2a").r(x + w - 6, top, 1, 11, "#4a2c2a")
    half = hw - 6 - 15
    if raw:
        c.t(x, top + 15, raw_planks(w, half, 3, 5))
    else:
        green = ramp("#1f3a3a", "#2c524e", "#3f6b62", "#5a8a7c", "#82ae9c", "#a8ccba")
        c.t(x, top + 15, planks(w, half, green, seed=9, p=5))
        c.r(x, top + 15, w, 2, WHT[4]).r(x, top + 13 + half, w, 2, WHT[3])
        c.l(x, top + 13 + half, x + w - 2, top + 16, WHT[3], 2, 1)
        c.r(x + 2, top + 13, w - 5, 2, GOLD[2]).r(x + 5, top + 12, 10, 1, GOLD[3])
        # a painted cow over the door
        q, y = x + w // 2, yw - 3
        c.r(q - 6, y, 11, 5, CREAM).r(q - 3, y, 4, 3, INK).r(q + 5, y - 2, 4, 4, INK).r(q + 8, y + 1, 2, 2, "#e09a92").r(q + 5, y - 3, 1, 1, CREAM)
        c.r(q - 6, y + 5, 2, 3, CREAM).r(q + 2, y + 5, 2, 3, CREAM).r(q - 7, y + 1, 1, 4, INK).r(q - 3, y + 5, 2, 1, "#e09a92")
    for k, (wx, ww) in enumerate(windows):
        pane(c, ov + wx, yw + 8, ww, 12, season, rows=1)
        if not raw and step > 1:
            window_box(c, ov + wx - 1, yw + 21, ww + 2, season, wx + 5)
    lofts = () if raw or step == 1 else (72,) if step == 2 else (30, 98)
    for n, at in enumerate(lofts):  # hay looks out of the loft
        g = ov + at
        c.r(g - 10, 26, 21, 18, WHT[3]).r(g - 8, 28, 17, 15, "#2c161c")
        r = RNG(18 + n)
        for i in range(17):
            h = int(5 + 4 * np.sin(i / 16 * 3.14) + r.integers(0, 2))
            for j in range(h):
                c.r(g - 8 + i, 42 - j, 1, 1, GOLD[int(np.clip(2 + j / 3 + r.normal(0, 0.7), 1, 4))])
        for j in range(9):
            c.r(g - 2 - j, 17 + j, 2 * j + 4, 1, (SNOW if winter else R)[3])
        c.r(g - 11, 26, 23, 1, WHT[4])
    if step == 3:
        up = 24
        c = grown(c, top=up)
        yw += up
        cupola(c, ov + W // 2, up + 17, season)
    f = paste(Cv(c.w + 2 + 2 * PAD + run, c.h + 2 + 2 * PAD), soft_line(c.im()) if winter else c.im(), PAD, PAD)
    X, base = PAD + 1, PAD + 1 + c.h
    left, right = X + ov, X + ov + W
    middle = left + (W + run) // 2
    if raw:
        scaffold(f, left, right + run, base, hw + 24)
        return f.im(None), middle + 1, base + 1
    sheep_pen(f, right, right + run, base, season)
    wall_foot(f, left, right, base, season, 70 + step, [(X + x - 3, X + x + w + 3)])
    r = RNG(7)
    for _ in range(22):
        f.r(X + x + r.integers(-3, w + 2), base + r.integers(-1, 3), 2, 1, GOLD[2 + r.integers(3)])
    if winter:
        icicles(f, X + 3, X + c.w - 4, PAD + 1 + yw + 3, 9, 7)
    elif step > 1:
        flower_bed(f, X + ov + (68 if step == 2 else 86), right - 2, base, season, 23)
    return f.im(None), middle + 1, base + 1


# The middle of the foot of the manger in the pen, and of the churns or the milk tank beside the door, from the anchor of the cowshed.
COW_MANGERS = {step: [(W + run) // 2 - run // 2 - 1, -4] for step, (W, _, _, _, _, run) in COWSHED.items()}
COW_TANKS = {step: [door + 24 + 15 - (W + run) // 2, 3] for step, (W, _, _, door, _, run) in COWSHED.items()}


def milk_tank():
    """The milking machine: a shining tank on legs with a pump, a dial and hoses."""
    c = Cv(28, 32)
    S = ramp("#4d5868", "#74839a", "#a3b1c0", "#cdd7de", "#eef3f4", "#ffffff")
    for x in (4, 20):
        c.r(x, 25, 3, 7, S[1]).r(x, 25, 1, 7, S[3])
    for y in range(17):  # the tank lies on its side
        q = abs(y - 8) / 8
        inset = int(round(3 * q ** 3))
        c.r(1 + inset, 10 + y, 25 - 2 * inset, 1, S[int(np.clip(4.6 - y * 0.27, 1, 5))])
    c.r(4, 13, 18, 1, S[5]).r(8, 10, 1, 17, S[2]).r(18, 10, 1, 17, S[2])
    c.r(10, 6, 7, 4, S[2]).r(10, 6, 7, 1, S[4]).r(11, 5, 5, 1, S[1])  # the lid
    c.r(11, 15, 6, 6, INK).r(12, 14, 4, 8, INK).r(12, 15, 4, 6, "#f7f4ea").r(13, 16, 1, 3, "#c8402c").r(13, 18, 2, 1, "#c8402c")  # the dial
    c.l(20, 9, 25, 4, "#33303a", 2, 2).l(25, 4, 27, 12, "#33303a", 1, 2)
    c.r(1, 22, 3, 2, BLUE).r(0, 24, 2, 4, S[3])  # the tap
    return c.im()


def add_cowshed(at):
    """The manger is the same as for the sheep. The game puts it in the pen, and churns or the milk tank beside the door."""
    im = milk_tank()
    at.add("milktank", im, im.width // 2, im.height - 1)
    for step, (W, hw, hr, _, _, run) in COWSHED.items():
        name = "cowshed" + (f".{step}" if step > 1 else "")
        for season in SEASONS:
            im, ax, ay = cowshed(season, step)
            at.add(f"{name}.body{end(season)}", im, ax, ay)
            im = im.copy()
            for q, (x, y) in ((manger(3, season == "winter"), COW_MANGERS[step]), (milk_churns(), COW_TANKS[step])):
                im.alpha_composite(q, (ax + x - q.width // 2, ay + y - q.height + 1))
            at.add(name + end(season), im, ax, ay)
        at.add(name + ".build", *cowshed("summer", step, True))
        im, _, ay = shadow_of_building(W, 16 + hw, 34 + 12 * (step == 3))
        at.add(name + ".shadow", im, (W + run) // 2, ay)
        at.spots[name + ".manger"] = [COW_MANGERS[step], COW_TANKS[step]]


# ---- the mill ----
MILL_FOOT, MILL_WALL, MILL_CAP, SAIL = 22, 62, 24, 45  # heights, and how long a sail is
MILL_HUB = MILL_FOOT + MILL_WALL + 6  # over the ground
MILL_TURNS = 12  # pictures for a quarter of a turn, then the next sail is where the first one was


def mill_sails(turn):
    """Four sails with cloth on a wooden frame. `turn` is a part of a quarter. The anchor is the middle."""
    n = SAIL + 3
    y, x = np.mgrid[-n:n + 1, -n:n + 1].astype(float)
    c = Cv(2 * n + 1, 2 * n + 1)
    for k in range(4):
        a = (k + turn) * np.pi / 2 - np.pi / 4
        q, o = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)  # along the sail and across it
        cloth = (q > 11) & (q <= SAIL) & (o > 0.5) & (o < 11.5)
        t = 3.4 - (o > 8) * 0.8 - (np.abs(q - 28) > 15) * 0.4 + bay(*x.shape) * 0.5
        c.t(0, 0, tone(WHT, t), cloth)
        c.t(0, 0, np.broadcast_to(H("#c83a40"), (*x.shape, 3)), cloth & (q > SAIL - 6))
        c.t(0, 0, np.broadcast_to(H("#b49a7a"), (*x.shape, 3)), cloth & (((q - 11) % 8 < 1) | (np.abs(o - 6) < 0.5)))
        c.t(0, 0, np.broadcast_to(WOOD[2], (*x.shape, 3)), cloth & (o > 10.5))
        c.t(0, 0, np.broadcast_to(WOOD[3], (*x.shape, 3)), (q > 0) & (q <= SAIL + 1) & (np.abs(o) <= 1.1))
        c.t(0, 0, np.broadcast_to(WOOD[1], (*x.shape, 3)), (q > 0) & (q <= SAIL + 1) & (o > 0.4) & (o <= 1.1))
    disc(c, n, n, 4, 4, WOOD)
    c.r(n - 1, n - 1, 2, 2, "#f3c95c")
    return c.im(), n + 1, n + 1


def mill(season):
    """A red windmill on a stone foot, without its sails: the game turns them."""
    W, winter = 60, season == "winter"
    h = MILL_FOOT + MILL_WALL + MILL_CAP
    c, m = Cv(W + 4, h), W // 2 + 2
    wall, top = MILL_FOOT + MILL_WALL, MILL_CAP
    boards = planks(W, MILL_WALL, seed=61, p=5)
    for j in range(MILL_WALL):  # eight sides, three of them can be seen
        half = 16 + j * 9 / MILL_WALL
        for i in range(-int(half), int(half)):
            u = i / half
            side = 0 if u < -0.5 else 1 if u < 0.5 else 2
            q = boards[j, int((u + 1) / 2 * (W - 1))] * (1.1, 1.0, 0.72)[side]
            c.r(m + i, top + j, 1, 1, np.minimum(255, q))
        for u in (-1, -0.5, 0.5, 1):  # white corners
            x = m + int(round(u * half)) - (u > 0) * 2
            c.r(x, top + j, 2, 1, WHT[3 if u < 0 else 2]).r(x + 1, top + j, 1, 1, WHT[2 if u < 0 else 1])
    r = RNG(5)
    for j in range(MILL_FOOT):  # field stones
        half = 27 + j // 8
        c.r(m - half, top + MILL_WALL + j, 2 * half, 1, STONE[1])
    for row in range(4):
        x = m - 27 - (row % 2) * 3
        while x < m + 28:
            w = int(r.integers(6, 10))
            a, b = max(x, m - 27), min(x + w - 1, m + 28)
            q = int(np.clip(3 + r.integers(-1, 2) - (x > m + 12), 1, 5))
            if b - a > 1:
                y = top + MILL_WALL + 1 + row * 5
                c.r(a, y, b - a, 4, STONE[q]).r(a, y, b - a, 1, STONE[min(5, q + 1)]).r(a, y + 3, b - a, 1, STONE[q - 1])
            x += w
    c.r(m - 29, top + MILL_WALL - 2, 58, 3, WOOD[3]).r(m - 29, top + MILL_WALL - 2, 58, 1, WOOD[4]).r(m - 29, top + MILL_WALL + 1, 58, 1, WOOD[0])
    for j in range(MILL_CAP):  # the cap, with shingles
        half = 20 * np.sqrt(max(0.0, 1 - ((MILL_CAP - 1 - j) / MILL_CAP) ** 2))
        for i in range(-int(half), int(half) + 1):
            t = 3.4 - (i / 20) * 1.6 - (j % 4 == 3) * 1.2 - ((i + (j // 4) * 2) % 5 == 0) * 0.7 + bay(4, 4)[j % 4, i % 4] * 0.5
            c.r(m + i, j, 1, 1, SNOW[int(np.clip(round(t + 0.6), 1, 4))] if winter and j < 15 + 2 * np.sin(i * 0.7) else TILE2[int(np.clip(round(t), 0, 5))])
    c.r(m - 21, MILL_CAP - 1, 42, 2, WHT[3]).r(m - 21, MILL_CAP + 1, 42, 1, WHT[1])
    kit.door(c, m - 7, h - 25, 14, 24, "#3f6b62", top=0)
    for y in (top + 38,):
        pane(c, m - 6, y, 11, 13, season, rows=2)
    if winter:
        c.r(m - 29, top + MILL_WALL - 4, 58, 2, SNOW[4]).r(m - 29, top + MILL_WALL - 2, 58, 1, SNOW[2])
    elif season == "summer":
        window_box(c, m - 7, top + 52, 14, season, 4)
    if season == "autumn":
        leaves_on_roof(c, m - 18, m + 18, 6, MILL_CAP - 2, 16, 7)
    f = paste(Cv(c.w + 2 + 2 * PAD, c.h + 2 + 2 * PAD), soft_line(c.im()) if winter else c.im(), PAD, PAD)
    X, base = PAD + 1 + m, PAD + 1 + c.h
    wall_foot(f, X - 29, X + 29, base, season, 52, [(X - 10, X + 10)])
    f.r(X - 10, base - 1, 20, 5, STONE[3]).r(X - 10, base - 1, 20, 1, STONE[5]).r(X - 10, base + 3, 20, 1, STONE[1])  # the old millstone is the step
    return f.im(None), X + 1, base + 1


def sacks(good, n):
    """One to three sacks: wheat in brown ones that stand open, flour in white ones that are tied."""
    c = Cv(26, 22)
    R = ramp("#6b4a30", "#94694a", "#b98a5e", "#d3a878", "#e8c89c") if good == "wheat" else ramp("#8f8a92", "#bdb6b2", "#ddd6ca", "#f2ecde", "#fffdf4")
    for x, y in ((1, 7), (13, 7), (7, 0))[:n] if n < 3 else ((7, 0), (1, 7), (13, 7)):
        for j in range(13):
            half = 5.5 if 3 < j < 11 else 4.6 if j > 2 else 3.4
            for i in range(12):
                if abs(i - 5.5) <= half:
                    c.r(x + i, y + 1 + j, 1, 1, R[int(np.clip(round(3.5 - i * 0.22 - (j > 10) * 0.9), 0, 4))])
        c.r(x, y + 13, 12, 1, "#3a2824")
        if good == "wheat":
            c.r(x + 2, y, 8, 3, GOLD[3]).r(x + 3, y - 1, 5, 1, GOLD[4]).r(x + 4, y + 1, 2, 1, GOLD[1]).r(x + 7, y, 1, 1, GOLD[1])
        else:
            c.r(x + 3, y + 3, 6, 1, RED).r(x + 2, y, 8, 2, R[3]).r(x + 5, y + 6, 1, 6, GOLD[1])
            for k in range(3):  # an ear of wheat
                c.r(x + 4, y + 5 + k * 2, 1, 1, GOLD[2]).r(x + 6, y + 5 + k * 2, 1, 1, GOLD[2])
            c.r(x + 5, y + 5, 1, 1, GOLD[2])
    return c.im()


# Where the sacks stand, from the anchor of the mill: the wheat on the left of the door and the flour on the right.
MILL_SACKS = [(-24, 5), (24, 5)]


def add_mill(at):
    """The game puts the sails and the sacks on `mill.body`. The plain names have them already and are used in the menus."""
    for f in range(MILL_TURNS):
        at.add(f"mill.sails.{f}", *mill_sails(f / MILL_TURNS))
    at.anim("mill.sails", [f"mill.sails.{f}" for f in range(MILL_TURNS)], 120)
    for good in ("wheat", "flour"):
        for n in (1, 2, 3):
            im = sacks(good, n)
            at.add(f"mill.{good}.{n}", im, im.width // 2, im.height - 1)
    for season in SEASONS:
        im, ax, ay = mill(season)
        at.add("mill.body" + end(season), im, ax, ay, shadow=season == "summer")
        sails, sx, sy = mill_sails(0.25)
        whole = Image.new("RGBA", (2 * sx + 40, ay + 60), (0, 0, 0, 0))
        X, Y = whole.width // 2, ay + 45
        whole.alpha_composite(im, (X - ax, Y - ay))
        whole.alpha_composite(sails, (X - sx, Y - MILL_HUB - sy))
        for (x, y), good in zip(MILL_SACKS, ("wheat", "flour")):
            q = sacks(good, 3)
            whole.alpha_composite(q, (X + x - q.width // 2, Y + y - q.height + 1))
        at.add("mill" + end(season), whole, X, Y)
    at.spots["mill.hub"] = [[0, -MILL_HUB]]
    at.spots["mill.sacks"] = [list(p) for p in MILL_SACKS]


# ---- the bakehouse ----
BAKERY_W, BAKERY_WALL, BAKERY_ROOF = 88, 40, 30
MOUTH = (53, 13, 24, 19)  # the opening of the oven, from the corner of the wall: x, y, width and height


def in_mouth(i, j, w, h, grow=0):
    """Is this point inside the arch?"""
    r = w / 2 + grow
    if not -grow <= j < h:
        return False
    return abs(i + 0.5 - w / 2) <= (r if j >= w / 2 else np.sqrt(max(0.0, r * r - (w / 2 - j - 0.5) ** 2)))


def bakery(season):
    """A whitewashed bakehouse with a brick oven in the wall and a table for what is ready. The fire is put in by the game."""
    W, hw, hr, winter = BAKERY_W, BAKERY_WALL, BAKERY_ROOF, season == "winter"
    c = kit.wallroof(W, hw, hr, lambda w, h: kit.plaster(w, h, seed=71), lambda w, h: pantile(w, h, seed=72), seed=9, ridge=TILE, trim=WHT, corner=0, chim=[72])
    ov, yw = c.ov, c.yw
    if winter:
        snow_on_roof(c, 14, hr, 29, [72])
        c.r(72, 0, 13, 2, SNOW[4])
    if season == "autumn":
        leaves_on_roof(c, 4, 68, 16, yw - 2, 26, 18)
    for x in (ov, ov + W - 4, ov + 45):  # dark timber
        c.r(x, yw + 2, 4, hw - 6, WOOD[2]).r(x, yw + 2, 1, hw - 6, WOOD[3]).r(x + 3, yw + 2, 1, hw - 6, WOOD[0])
    c.r(ov, yw + 2, W, 3, WOOD[2]).r(ov, yw + 2, W, 1, WOOD[1]).r(ov, yw + 4, W, 1, WOOD[0])
    kit.door(c, ov + 7, yw + 11, 14, 27, "#2f6cb0")
    pane(c, ov + 27, yw + 12, 15, 14, season, rows=2)
    if winter:
        wreath(c, ov + 14, yw + 18)
    else:
        window_box(c, ov + 26, yw + 26, 17, season, 6)
    mx, my, mw, mh = MOUTH
    brick = ramp("#6a2f2c", "#8a4438", "#a85642", "#c2705a", "#dc9478")
    for j in range(-5, mh + 1):
        for i in range(-5, mw + 5):
            if in_mouth(i, j, mw, mh):
                c.r(ov + mx + i, yw + my + j, 1, 1, "#241418" if j < mh - 3 else "#3c2422")
            elif in_mouth(i, j, mw, mh, 5):  # bricks round the arch
                a = np.arctan2(mw / 2 - min(j, mw / 2), i + 0.5 - mw / 2) * 5 if j < mw / 2 else j / 3
                q = 1 if a % 1 < 0.22 else 3 if int(a) % 2 else 2
                c.r(ov + mx + i, yw + my + j, 1, 1, brick[q])
    c.r(ov + mx - 6, yw + my + mh, mw + 12, 3, STONE[4]).r(ov + mx - 6, yw + my + mh, mw + 12, 1, STONE[5]).r(ov + mx - 6, yw + my + mh + 3, mw + 12, 1, STONE[1])
    f = paste(Cv(c.w + 2 + 2 * PAD, c.h + 2 + 2 * PAD), soft_line(c.im()) if winter else c.im(), PAD, PAD)
    X, base = PAD + 1, PAD + 1 + c.h
    wall_foot(f, X + ov, X + ov + W, base, season, 61, [(X + ov + 4, X + ov + 24)])
    f.r(X + ov + 5, base - 1, 18, 5, STONE[3]).r(X + ov + 5, base - 1, 18, 1, STONE[5]).r(X + ov + 5, base + 3, 18, 1, STONE[1])  # step
    t = Cv(36, 14)
    table(t, 0, 36, 0, 14)
    paste(f, t.im(), X + ov + mx - 7, base - 7)
    for i in range(6):  # firewood beside the wall
        x, y = X + ov + W - 1 + (i % 2) * 5 + (i // 2 % 2), base - 4 - i // 2 * 4
        disc(f, x + 2, y + 2, 2, 2, ramp("#6f4b2c", "#a87a48", "#d2a56c", "#ecca94", "#f8e2b8"))
    if winter:
        f.r(X + ov + W - 1, base - 14, 11, 2, SNOW[4])
        icicles(f, X + 3, X + c.w - 4, PAD + 1 + yw + 3, 9, 6)
    else:
        paste(f, pumpkin(13) if season == "autumn" else flowerpot("#6f86e8", season, 12), X + ov - 9, base - (8 if season == "autumn" else 18))
    return f.im(None), X + ov + W // 2, base + 1


BAKERY_ANCHOR = (-BAKERY_W // 2, -1 - BAKERY_WALL)  # the top left corner of the wall, from the anchor
BAKERY_WARES = [(-10, 5), (14, -4), (29, -4)]  # flour that waits to be baked, and what is ready on the table


def bakery_fire(f):
    """The glowing oven with loaves inside. It lies on the dark opening."""
    _, _, w, h = MOUTH
    c, r = Cv(w, h), RNG(80 + f)
    for i in range(w):
        flame = 8 + 3 * np.sin(i * 0.8 + f * 1.6) + 2 * np.sin(i * 0.37 - f * 2.4) + r.random() * 2
        for j in range(h):
            if in_mouth(i, j, w, h):
                up = h - 4 - j
                q = "#5a2420" if up > flame + 3 else "#8f3a22" if up > flame else "#e07a2e" if up > flame * 0.62 else "#ffbe58" if up > flame * 0.3 else "#ffe99a"
                c.r(i, j, 1, 1, q if j < h - 3 else "#a8562a")
    for x in (4, 10, 16):  # loaves in front of the fire
        c.r(x, h - 5, 5, 3, "#c98440").r(x + 1, h - 6, 3, 1, "#e6ae62").r(x, h - 5, 1, 1, "#e6ae62").r(x + 4, h - 3, 1, 1, "#9c5a2c")
    return c.im(None)


def add_bakery(at):
    """The game puts the fire, the flour and the goods on `bakery.body`. The plain names have them already and are used in the menus."""
    mouth = (BAKERY_ANCHOR[0] + MOUTH[0], BAKERY_ANCHOR[1] + MOUTH[1])
    for f in range(4):
        at.add(f"bakery.fire.{f}", bakery_fire(f), 0, 0, trim=False)
    at.anim("bakery.fire", [f"bakery.fire.{f}" for f in range(4)], 170)
    for season in SEASONS:
        im, ax, ay = bakery(season)
        at.add("bakery.body" + end(season), im, ax, ay)
        im = im.copy()
        im.alpha_composite(bakery_fire(0), (ax + mouth[0], ay + mouth[1]))
        for (x, y), q in zip(BAKERY_WARES, (sacks("flour", 3), ware("bread", 3), ware("carrotcake", 2))):
            im.alpha_composite(q, (ax + x - q.width // 2, ay + y - q.height + 1))
        at.add("bakery" + end(season), im, ax, ay)
    at.add("bakery.body.shadow", *shadow_of_building(BAKERY_W, 60, 40))
    at.spots["bakery.oven"] = [list(mouth)]
    at.spots["bakery.smoke"] = [[BAKERY_ANCHOR[0] - 5 + 78, BAKERY_ANCHOR[1] - BAKERY_ROOF - 16]]
    at.spots["bakery.wares"] = [list(p) for p in BAKERY_WARES]


def crate(c, x, y):
    """A box of potatoes and cabbages."""
    for i in range(3):
        disc(c, x + 3 + i * 5, y + 1, 2.6, 2.4, ramp("#2f5f58", "#4a8570", "#74ab86", "#a4cba0", "#d3e6bd"))
    c.r(x - 1, y + 3, 17, 9, INK)
    for j in range(3):
        c.r(x, y + 4 + j * 3, 15, 2, WOOD[4 if j == 0 else 3])
    c.r(x, y + 4, 2, 8, WOOD[2]).r(x + 13, y + 4, 2, 8, WOOD[2])


def wheel(c, cx, cy, q, turn):
    for a in np.arange(0, 6.29, 0.05):
        c.r(round(cx + np.cos(a) * q), round(cy + np.sin(a) * q), 1, 1, WOOD[0])
        c.r(round(cx + np.cos(a) * (q - 1)), round(cy + np.sin(a) * (q - 1)), 1, 1, WOOD[4])
    for k in range(6):
        a = k * 1.047 + turn
        c.l(cx, cy, cx + np.cos(a) * (q - 2), cy + np.sin(a) * (q - 2), WOOD[3])
    c.r(cx - 1, cy - 1, 3, 3, WOOD[1]).r(cx, cy, 1, 1, "#e0b050")


def seed_drill(turn=0.0):
    """A small seed drill that is pushed by hand to the right: a red box for the seed between two wheels."""
    c = Cv(40, 30)
    for d, q in ((0, WOOD[1]), (1, WOOD[4])):  # handles, up to the left
        c.l(17, 19 - d, 3, 6 - d, q)
    c.r(1, 4, 4, 2, WOOD[3]).r(1, 4, 4, 1, WOOD[4])
    c.r(12, 20, 19, 2, WOOD[2]).r(12, 20, 19, 1, WOOD[4])  # frame
    for y in range(11):  # the box is narrower at the bottom
        k = y // 3
        c.r(15 + k, 9 + y, 15 - 2 * k, 1, RED if y < 8 else "#8e2c34").r(15 + k, 9 + y, 2, 1, "#e8705a").r(28 - k, 9 + y, 2, 1, "#8e2c34")
    c.r(14, 7, 17, 2, CREAM).r(14, 8, 17, 1, "#cdb692")  # lid
    c.r(20, 12, 5, 1, YELLOW).r(22, 10, 1, 5, YELLOW).r(21, 11, 3, 3, YELLOW).r(22, 12, 1, 1, "#ffffff")  # painted flower
    c.r(20, 20, 3, 7, "#6e7488").r(20, 20, 1, 7, "#c3c9cf")  # the spout that lets the seed out
    wheel(c, 32, 23, 5, turn)
    wheel(c, 12, 24, 4, turn)
    return c.im()


def harvester(turn=0.0):
    """An old red combine harvester, seen from the side, that drives to the right: a reel in front, a seat under a sun roof and a grain tank."""
    c = Cv(68, 48)
    R = ramp("#5e1c26", "#8e2c34", "#b83a38", "#d2503f", "#e8705a")
    S = ramp("#4d5868", "#74839a", "#a3b1c0", "#cdd7de", "#eef3f4")
    # the straw comes out at the back
    for i, q in enumerate((GOLD[1], GOLD[3], GOLD[2], GOLD[4])):
        c.l(3, 27 + i, 0, 34 + 2 * i, q)
    # the body: a long box, higher behind the seat
    c.r(3, 18, 36, 17, R[2]).r(3, 18, 36, 2, R[4]).r(3, 32, 36, 3, R[1]).r(3, 18, 1, 17, R[1])
    for x in (13, 27):
        c.r(x, 21, 1, 11, R[1])
    c.r(5, 28, 32, 2, CREAM).r(5, 29, 32, 1, "#cdb692")
    for y in (22, 24, 26):  # air holes
        c.r(5, y, 6, 1, R[0])
    # the grain tank is full of wheat
    c.r(5, 10, 18, 8, R[3]).r(5, 10, 18, 1, R[4]).r(5, 10, 1, 8, R[4]).r(22, 10, 1, 8, R[1]).r(5, 17, 18, 1, R[1])
    for x in range(6, 22):
        h = 1 + int(2.6 * np.sin((x - 5) / 17 * np.pi) + (x % 3 == 0) * 0.6)
        c.r(x, 10 - h, 1, h, GOLD[3]).r(x, 10 - h, 1, 1, GOLD[4])
    c.r(11, 12, 5, 3, YELLOW).r(12, 11, 3, 5, YELLOW).r(13, 13, 1, 1, "#ffffff")  # a painted flower, as on the seed drill
    # the seat, the wheel and the sun roof
    c.r(25, 2, 18, 3, CREAM).r(25, 2, 18, 1, "#fffdf4").r(25, 4, 18, 1, "#cdb692")
    c.r(26, 5, 1, 13, S[1]).r(41, 5, 1, 14, S[1])
    c.r(28, 14, 7, 4, WOOD[2]).r(28, 14, 7, 1, WOOD[4]).r(28, 9, 2, 6, WOOD[3])
    c.l(39, 18, 37, 12, S[1]).l(35, 11, 39, 13, INK)
    c.r(23, 4, 2, 7, S[1]).r(23, 4, 1, 7, S[3])  # the exhaust pipe
    # the neck down to the cutter
    for i in range(14):
        c.r(38 + i, 20 + int(i * 0.75), 1, 9, R[2]).r(38 + i, 20 + int(i * 0.75), 1, 1, R[4]).r(38 + i, 28 + int(i * 0.75), 1, 1, R[1])
    c.r(49, 36, 17, 5, R[2]).r(49, 36, 17, 1, R[4]).r(49, 40, 17, 1, R[0]).r(47, 29, 4, 12, R[3]).r(47, 29, 1, 12, R[4])
    for x in range(52, 67, 3):  # its teeth
        c.r(x, 41, 2, 1, S[3])
    # the reel turns the stalks in
    cx, cy, q = 58, 31, 8
    for k in range(6):
        a = k * 1.047 + turn
        x, y = cx + np.cos(a) * q, cy + np.sin(a) * q
        c.l(cx, cy, x, y, WOOD[3])
        b = a + 1.047
        c.l(x, y, cx + np.cos(b) * q, cy + np.sin(b) * q, WOOD[4])
        c.r(round(x) - 1, round(y) - 1, 2, 3, YELLOW)
    c.r(cx - 1, cy - 1, 3, 3, S[1]).r(cx, cy, 1, 1, S[4])
    # rubber wheels with red rims, the large one in front
    for x, y, q in ((34, 37, 9), (10, 40, 6)):
        for r, col in ((q, "#2b2830"), (q - 1, "#45414c"), (q - 3, R[1]), (q - 4, R[3])):
            for yy in range(-r, r + 1):
                w = int(round(np.sqrt(max(0, r * r + r * 0.6 - yy * yy))))
                c.r(x - w, y + yy, 2 * w + 1, 1, col)
        for k in range(8):
            a = k * 0.785 - turn * 0.7
            c.r(round(x + np.cos(a) * (q - 0.6)), round(y + np.sin(a) * (q - 0.6)), 1, 1, "#6a6572")
        for k in range(4):
            a = k * 1.571 - turn * 0.7
            c.r(round(x + np.cos(a) * (q - 5)), round(y + np.sin(a) * (q - 5)), 1, 1, R[0])
        c.r(x - 1, y - 1, 2, 2, CREAM)
    return c.im()


# ---- flag, laundry, christmas ----
def flagpole(phase=0, h=104):
    c = Cv(42, h)
    c.r(4, 3, 2, h - 3, CREAM).r(6, 3, 1, h - 3, "#b3b4c0").r(3, 0, 4, 3, "#f0c448").r(3, 0, 2, 1, "#ffe9a0")
    c.r(2, h - 4, 7, 4, STONE[3]).r(2, h - 4, 7, 1, STONE[4]).r(8, h - 4, 1, 4, STONE[1])
    for x in range(30):
        free = min(1.0, 0.25 + x / 16)  # the cloth is held still at the pole
        a = phase * 6.283 - x * 0.36
        drop = int(round(2.1 * free * np.sin(a) + x * 0.06))
        light = 1 + 0.17 * np.cos(a) * free
        for y in range(19):
            q = H(YELLOW if 9 <= x < 13 or 8 <= y < 11 else BLUE)
            c.r(7 + x, 6 + y + drop, 1, 1, np.minimum(255, q * light))
    c.r(6, 5, 1, 1, "#8a8a98").r(6, 25, 1, 1, "#8a8a98")
    return c.im("#29344a")


def laundry(phase=0.0, w=66):
    c = Cv(w, 36)
    for x in (0, w - 3):
        c.r(x, 3, 3, 33, WOOD[3]).r(x, 3, 1, 33, WOOD[4]).r(x + 2, 3, 1, 33, WOOD[1]).r(x - 1, 3, 5, 2, WOOD[4])
    line = lambda x: 6 + int(3 * np.sin(x / w * 3.14))
    for x in range(3, w - 3):
        c.r(x, line(x), 1, 1, "#efe9dc")

    def cloth(x, ww, h, col, stripe=None, still=0.0):
        y, q = line(x + ww / 2) + 1, H(col)
        for j in range(h):
            dx = int(round(1.5 * (j / h) ** 1.3 * np.sin(phase * 6.283 + x * 0.13) * (1 - still)))
            for a in range(ww):
                if j == h - 1 and (a + x) % 4 == 3:
                    continue
                k = 1.02 - 0.11 * ((a + dx) % 4 == 3) - 0.08 * (j == 0)
                c.r(x + a + dx, y + j, 1, 1, np.minimum(255, (H(stripe) if stripe and j % 4 == 2 else q) * k))
        for a in (1, ww - 2):
            c.r(x + a, y - 2, 1, 3, "#c89a5c")

    cloth(6, 10, 15, CREAM)
    cloth(18, 4, 9, "#e8b04a", "#fff4dc")
    cloth(23, 4, 9, "#e8b04a", "#fff4dc")
    cloth(29, 12, 17, "#f3e3c0", "#8fb0d0")
    cloth(43, 8, 11, "#d8565a")
    cloth(53, 8, 14, "#5d8ec4")
    return c.im("#3a3440")


def christmas_tree(lit=0):
    im = snow_cap(trees.spruce(74, "summer", 3), 1, 2, 0.6)
    c = grown(Cv(im.width, im.height), 3, 6, 3)
    paste(c, im, 3, 6)
    solid, r, i = c.a[..., 3] > 0, RNG(2), 0
    for y in range(16, 68, 6):  # strings of lights that sag
        xs = np.nonzero(solid[y])[0]
        for k, x in enumerate(range(xs.min() + 2, xs.max() - 1, 5)):
            yy = y + int(2.5 * np.sin((x - xs.min()) / max(1, np.ptp(xs)) * 3.14))
            on = (i + lit) % 3
            i += 1
            q = H(["#ffd860", "#f05a4a", "#ffe9a0", "#6ab4f0"][int(r.integers(4))])
            c.r(x, yy, 2, 2, q if on else q * 0.72 + 40)
            c.r(x, yy, 1, 1, "#ffffff" if on else q)
    x = c.w // 2
    for j, q in enumerate((0, 0, 1, 4, 3, 2, 2, 3)):
        c.r(x - q, 1 + j, 2 * q + 1, 1, "#ffd850")
    c.r(x - 1, 7, 3, 2, "#2c5b4a").r(x, 3, 1, 3, "#fffbe0")
    f = paste(Cv(c.w + 12, c.h + 6), c.im(None), 5, 0)
    base = f.h - 3
    for x, w, h, q, b in ((5, 9, 8, "#c83a40", "#f7e08a"), (29, 10, 7, "#3f7fb8", CREAM), (37, 7, 9, "#f0e4c8", "#c83a40")):
        c2 = Cv(w, h + 2)
        c2.r(0, 2, w, h, q).r(0, 2, w, 2, np.minimum(255, H(q) * 1.15)).r(w // 2, 2, 1, h, b).r(0, 2 + h // 2, w, 1, b).r(w // 2 - 2, 0, 2, 2, b).r(w // 2 + 1, 0, 2, 2, b)
        paste(f, c2.im(), x, base - h - 2)
    return f.im(None), f.w // 2 + 1, base


def snowman():
    s = Sp(30, 40)
    R = ramp("#8fa4c4", "#b8c8de", "#dae4ee", "#f2f6f9", "#ffffff")
    s.e(14, 31, 0, 9.4, 8, 8, R).e(14, 20, 2, 7, 6.2, 6, R).e(14, 11, 4, 5.2, 5, 5, R)
    s.cap([(8, 19, 3, 0.8), (3, 14, 3, 0.7), (1.5, 11, 3, 0.6)], WOOD).cap([(20, 19, 3, 0.8), (25, 15, 3, 0.7), (27.5, 15.4, 3, 0.6)], WOOD)
    c = paste(Cv(32, 44), s.out(inner=3), 0, 2)
    c.r(8, 6, 14, 2, INK).r(10, 0, 10, 7, "#3a3440").r(10, 0, 2, 7, "#5a5462").r(10, 4, 10, 2, RED)
    c.r(12, 11, 2, 2, INK).r(17, 11, 2, 2, INK).r(15, 13, 5, 2, "#ee8434").r(19, 14, 1, 1, "#c8602a").r(15, 13, 3, 1, "#ffb062")
    for x, y in ((11, 15), (12, 16), (14, 17), (16, 17), (18, 16)):
        c.r(x, y, 1, 1, INK)
    c.r(9, 18, 12, 3, RED).r(9, 18, 12, 1, "#e8605a").r(18, 20, 3, 8, RED).r(18, 23, 3, 1, CREAM).r(18, 26, 3, 1, CREAM).r(12, 18, 1, 3, CREAM).r(16, 18, 1, 3, CREAM)
    for y in (23, 27, 32):
        c.r(14, y, 2, 2, INK)
    return c.im(None)


def straw_goat():
    """Julbock."""
    c = Cv(32, 32)
    for x in (7, 21):
        for k in (0, 4):
            c.r(x + k // 2, 18, 3, 13, GOLD[2 if k else 3]).r(x + k // 2, 18, 1, 13, GOLD[4]).r(x + k // 2, 27, 3, 1, RED)
    for y in range(9):
        c.r(5 + (y in (0, 8)), 11 + y, 21, 1, GOLD[[4, 4, 3, 3, 2, 3, 2, 2, 1][y]])
    c.r(3, 8, 3, 6, GOLD[3])
    for y in range(9):
        c.r(21 + y // 3, 14 - y, 5, 1, GOLD[3 if y % 2 else 4])
    c.r(23, 4, 6, 5, GOLD[4]).r(27, 6, 4, 3, GOLD[3]).r(28, 9, 1, 4, GOLD[2]).r(26, 5, 1, 1, INK)
    for a in np.arange(1.0, 4.6, 0.08):  # curled horns
        c.r(round(19 + np.cos(a - 1.2) * 5), round(5 - np.sin(a - 1.2) * 4), 2, 1, GOLD[2 + int(a * 5) % 2])
    for x in (8, 14, 20):
        c.r(x, 11, 2, 9, RED).r(x, 11, 1, 9, "#e8605a")
    c.r(22, 10, 5, 2, RED).r(26, 12, 2, 4, RED)
    return c.im()


# ---- trees ----
def in_wind(im, f, crown):
    """Lean the crown at most one pixel; the lean grows and fades softly from row to row."""
    a = np.array(im)
    out = np.zeros_like(a)
    for y in range(a.shape[0]):
        hold = np.clip((crown - y) / (crown * 0.35), 0, 1)
        dx = int(round(hold * 0.95 * np.sin(f / 4 * 6.283 + y * 0.075)))
        out[y] = np.roll(a[y], dx, 0)
    return Image.fromarray(out)


def leafy_bush(w, h, season, kind, seed=0):
    """A shrub of small leaves; lilac has blossom in cones, the rose has round heads and hips."""
    r = RNG(seed)
    c, cx = Cv(w, h), w / 2
    rim = lambda a: 1 + 0.07 * np.sin(a * 5 + seed) + 0.05 * np.sin(a * 8 + seed * 2)
    if season == "winter":  # bare stems with snow on them
        for i in range(13):
            q = (i - 6) / 6
            x, y, a = cx + q * w * 0.14, h - 1.0, np.pi / 2 - q * 0.95 + r.normal(0, 0.06)
            long = h * (1.02 - 0.32 * abs(q)) * r.uniform(0.8, 1.0)
            for j in range(int(long)):
                x, y, a = x + np.cos(a), y - np.sin(a), a + r.normal(0, 0.05) + q * 0.012
                c.r(round(x), round(y), 1, 1, WOOD[1 + (i % 2) + (j > long * 0.6)])
                if j > long * 0.35 and r.random() < 0.38:
                    side = 1 if r.random() < 0.5 else -1
                    c.l(x, y, x + side * 2, y - 2, WOOD[3])
                    c.r(round(x + side * 2), round(y - 3), 2, 1, SNOW[4])
                    if kind == "rose" and r.random() < 0.5:
                        c.r(round(x + side), round(y - 1), 2, 2, "#d8342c").r(round(x + side), round(y - 1), 1, 1, "#ff8a6a")
        return c.im(None)
    G = trees.BUSH[season]
    for i in range(w * h // 2):  # many small leaf dabs, from the back to the front
        q = i / (w * h // 2)
        a, u = r.uniform(0, 6.283), np.sqrt(r.random()) * (1 - q * 0.12)
        x, y = cx + np.cos(a) * u * (w / 2 - 2) * rim(a), h * 0.53 + np.sin(a) * u * h * 0.44 * rim(a)
        t = 1.9 - (x - cx) / w * 1.7 - (y - h * 0.5) / h * 2.6 + 0.55 * np.sin(x * 0.75 + seed) * np.cos(y * 0.8) + r.normal(0, 0.55)
        c.r(int(x), int(y), 2, 1, G[int(np.clip(round(t), 0, 4))]).r(int(x) + 1, int(y) + 1, 1, 1, G[int(np.clip(round(t - 1), 0, 4))])
    c.r(int(cx) - 3, h - 2, 2, 2, WOOD[1]).r(int(cx) + 2, h - 2, 2, 2, WOOD[1])
    heads = []
    for _ in range(300):  # flowers keep their distance from each other
        a, u = r.uniform(0, 6.283), np.sqrt(r.random()) * 0.86
        x, y = int(cx + np.cos(a) * u * (w / 2 - 2)), int(h * 0.46 + np.sin(a) * u * h * 0.38)
        if all(abs(x - p) + abs(y - q) > (6 if kind == "lilac" else 5) for p, q in heads):
            heads.append((x, y))
    for i, (x, y) in enumerate(heads):
        if kind == "lilac" and season in ("spring", "summer"):
            a, b, d = [("#e9d2f8", "#c49ae6", "#9a6ccc"), ("#dcbcf4", "#b284de", "#8a5cc0")][i % 2]
            if season == "summer":
                c.r(x, y - 3, 1, 1, a).r(x - 1, y - 2, 3, 2, b).r(x - 1, y - 2, 1, 2, a).r(x - 2, y, 5, 2, b).r(x - 1, y, 1, 1, a).r(x + 1, y - 1, 1, 1, d).r(x + 2, y + 1, 1, 1, d).r(x, y + 1, 1, 1, d)
            else:  # still in bud
                c.r(x, y - 2, 1, 3, b).r(x, y - 2, 1, 1, a).r(x + 1, y, 1, 1, d)
        elif kind == "rose" and season == "summer":
            a, b, d = [("#ffd0dc", "#f38ca8", "#c8587c"), ("#ffffff", "#fbe4e4", "#dca8b4")][i % 3 == 0]
            c.r(x - 1, y, 3, 1, b).r(x, y - 1, 1, 3, b).r(x - 1, y - 1, 1, 1, a).r(x, y - 1, 1, 1, a).r(x + 1, y + 1, 1, 1, d).r(x, y, 1, 1, "#ffe08e")
        elif kind == "rose" and season == "autumn":
            c.r(x, y, 2, 2, "#d8342c").r(x, y, 1, 1, "#ffb08a").r(x + 1, y + 1, 1, 1, "#8c1f28")
    return c.im({"spring": "#3c5f38", "summer": "#213f34", "autumn": "#56281f"}[season])


def bare_apple_tree(h=54, seed=1, apples=True):
    """The apple tree in winter: crooked branches with snow, and a few apples left for the birds."""
    r, w = RNG(seed), int(h * 0.95) + 4
    c, tips = Cv(w, h + 3), []

    def branch(x, y, a, long, q):
        for i in range(int(long)):
            x, y, a = x + np.cos(a), y - np.sin(a), a + r.normal(0, 0.07)
            n = max(1, int(round(q)))
            c.r(round(x - n / 2), round(y), n, 1, WOOD[1 if n < 3 else 2]).r(round(x - n / 2), round(y), 1, 1, WOOD[3 if n > 1 else 2])
            if n > 2:
                c.r(round(x - n / 2) + n - 1, round(y), 1, 1, WOOD[0])
            if n < 4 and abs(np.cos(a)) > 0.3 and i % 5:
                c.r(round(x - n / 2), round(y) - 1, n, 1, SNOW[4])
        if long > 3.4:
            for k in (-1, 1) if q > 3 or r.random() < 0.75 else (-1, 0, 1):
                branch(x, y, a + k * r.uniform(0.38, 0.72) + 0.06 * (1.57 - a), long * r.uniform(0.68, 0.8), q * 0.62)
        else:
            tips.append((int(x), int(y)))

    branch(w / 2, h + 3, np.pi / 2, h * 0.33, 5.5)
    im = snow_cap(c.im(None), 1, seed, 0.5)
    c = paste(Cv(im.width, im.height), im, 0, 0)
    for x, y in tips[1::max(1, len(tips) // 5)] if apples else []:
        c.r(x, y + 1, 3, 3, "#7a1c26").r(x, y + 1, 2, 2, RED).r(x, y + 1, 1, 1, "#ff9a7a").r(x, y, 2, 1, SNOW[4])
    return c.im(None)


def speckled(im, R, n, seed=0):
    """Single leaves and petals over a smooth crown, so that it does not look like a stone."""
    a, r = np.array(im), RNG(seed)
    h, w = a.shape[:2]
    for _ in range(n):
        x, y = int(r.integers(2, w - 3)), int(r.integers(2, int(h * 0.7)))
        near = np.abs(R - a[y, x, :3]).sum(-1)
        if a[y, x, 3] and a[y, x + 1, 3] and near.min() < 90:
            k = int(np.clip(near.argmin() + r.choice([-1, 1, 1]), 0, 4))
            a[y, x:x + 2, :3] = R[k]
            a[y + 1, x, :3] = R[max(0, k - 1)]
    return Image.fromarray(a)


def add_trees(at):
    def wind(name, im, ax, crown, ms):
        wide = Image.new("RGBA", (im.width + 4, im.height))
        wide.paste(im, (2, 0))
        for f in range(4):
            at.add(f"{name}.wind.{f}", in_wind(wide, f, crown), ax + 2, im.height - 1)
        at.anim(f"{name}.wind", [f"{name}.wind.{f}" for f in range(4)], ms)

    for season in SEASONS:
        e, bare = end(season), season == "winter"
        for v, (hb, sb, hs, ss) in enumerate(((100, 1, 80, 4), (90, 6, 68, 3))):
            im = trees.birch(hb, season, sb)
            ax = im.width // 2
            at.add(f"birch.{v}{e}", im, ax, im.height - 1, shadow=season in ("summer", "winter"))
            if season == "summer":
                wind(f"birch.{v}", im, ax, int(hb * 0.72), 380)
            if season in ("summer", "winter"):  # a spruce only changes with the snow
                im = trees.spruce(hs, season, ss)
                at.add(f"spruce.{v}{e}", im, im.width // 2, im.height - 2, shadow=season == "summer")
        im = trees.apple_tree(54, season, 1) if season != "winter" else bare_apple_tree()
        if season in ("spring", "autumn"):
            im = speckled(im, trees.APPLE[season], 420)
        at.add("appletree" + e, im, im.width // 2, im.height - 2, shadow=season in ("summer", "winter"))
        if season == "autumn":
            at.add("appletree.picked" + e, speckled(trees.apple_tree(54, season, 1, picked=True), trees.APPLE[season], 420), im.width // 2, im.height - 2)
        if season == "summer":
            wind("appletree", im, im.width // 2, 38, 420)
        for kind, w, h, seed in (("lilac", 34, 30, 1), ("rose", 28, 22, 2)):
            im = leafy_bush(w, h, season, kind, seed)
            at.add(f"bush.{kind}{e}", im, im.width // 2, im.height - 2, shadow=season == "summer")


# ---- fences: pieces that join on the grid ----
FOOT = 8  # fences stand in the middle of the square, this far above its lower edge


def pole_h(snow):
    """Gärdsgård along a square; four slanting rails for every square."""
    r = RNG(3)
    jit = r.integers(-1, 2, 8)
    c = Cv(T * 3, 22)
    for i, x in enumerate(range(-18, T * 3, 6)):
        k = i % 4
        c.l(x, 19, x + 18, 6 + jit[k], GREYL[1], 1, 3).l(x, 18, x + 18, 5 + jit[k], GREYL[3 + k % 2], 1, 2)
        if snow:
            for j in range(12, 19):
                c.r(x + j, round(17.5 + (5 + jit[k] - 18) * j / 18), 1, 1, SNOW[4])
    for i in range(3):
        for k in (0, 4):
            stake(c, i * T + 10 + k, 1 if k else 0, 21, snow)
        for y in (8, 14):
            c.r(i * T + 9, y, 8, 2, "#a07a4c").r(i * T + 9, y, 8, 1, "#c8a064")
    return c.im("#2a2530").crop((T + 1, 0, 2 * T + 1, 24))


def stake(c, x, top, bottom, snow=False):
    c.r(x, top, 2, bottom - top + 1, GREYL[2]).r(x, top, 1, bottom - top + 1, GREYL[5])
    if snow:
        c.r(x, top - (top > 0), 2, 2, SNOW[4])


def pole_v(snow):
    """The same fence seen from its end, running up the picture."""
    c = Cv(10, T * 4 + 16)
    for i, y in enumerate(range(0, T * 4, 4)):
        k = i % 6
        c.r(3 + k % 2, y + 4, 3, 10, GREYL[1]).r(3 + k % 2, y + 4, 2, 8, GREYL[4 - (k % 3 == 0)])
        c.r(3 + k % 2, y + 4, 2, 1 + snow, SNOW[4] if snow else GREYL[5])
    for i in range(4):
        y = i * T + 5
        stake(c, 1, y, y + 16, snow)
        stake(c, 7, y + 1, y + 17, snow)
        c.r(1, y + 7, 8, 2, "#a07a4c").r(1, y + 7, 8, 1, "#c8a064")
    im = c.im("#2a2530")
    return im.crop((0, T + 6, im.width, 2 * T + 6 + 14))


def pole_post(snow):
    c = Cv(10, 24)
    stake(c, 1, 1, 23, snow)
    stake(c, 7, 0, 22, snow)
    for y in (8, 15):
        c.r(0, y, 10, 2, "#a07a4c").r(0, y, 10, 1, "#c8a064").r(4, y - 1, 2, 4, "#8a6238")
    return c.im("#2a2530")


def pole_gate(snow, opened=False):
    """A light wooden gate between two posts, "grind"."""
    c = Cv(26, 26)
    if opened:
        c.l(3, 9, 8, 1, WOOD[4], 1, 2).l(3, 15, 8, 7, WOOD[3], 1, 2).l(3, 21, 8, 13, WOOD[4], 1, 2).r(8, 0, 2, 16, WOOD[3])
    else:
        for y in (8, 13, 18):
            c.r(2, y, 22, 2, WOOD[4]).r(2, y + 2, 22, 1, WOOD[1])
            if snow:
                c.r(4, y - 1, 18, 1, SNOW[4])
        c.l(4, 19, 21, 8, WOOD[3], 2, 1)
        c.r(12, 7, 2, 14, WOOD[4]).r(20, 11, 3, 2, "#4a4450")
    for x in (0, 23):
        c.r(x, 3, 3, 23, GREYL[2]).r(x, 3, 1, 23, GREYL[5]).r(x, 2, 3, 2, SNOW[4] if snow else GREYL[4])
    return c.im("#2a2530")


def field_stones(w, h, courses, snow, seed=0, repeat=1, step=(0, 0)):
    """Round, sun-bleached stones. A course is (y, height, x offset, widths)."""
    s, r = Sp(w, h), RNG(seed)
    lift = {}
    for n in range(repeat):
        for i, (y, high, x, widths) in enumerate(courses):
            for k, q in enumerate(widths):
                light = lift.setdefault((i, k), r.uniform(-0.06, 0.1))
                s.e(x + q / 2 + n * step[0], y + high / 2 + n * step[1], i + 1 + n * 8 * (step[1] > 0), q / 2 + 0.7, high / 2 + 0.9, 3, STONE, lift=light)
                x += q
    a = np.array(s.out(inner=99))
    for axis in (0, 1):  # dark joints between the stones
        joint = (s.id > 0) & (np.roll(s.id, -1, axis) != s.id) & (np.roll(s.id, -1, axis) > 0)
        a[1:-1, 1:-1][joint, :3] = STONE[0] * 1.12
    if not snow:
        r, period = RNG(seed + 1), step[0] or w
        moss = [(int(r.integers(1, 200)), int(r.integers(1, 200)), int(r.integers(2))) for _ in range(9)]
        for n in range(repeat):
            for x, y, k in moss:
                x, y = 1 + x % period + n * step[0], 1 + y % (step[1] or h) + n * step[1]
                if y < a.shape[0] and x < a.shape[1] and a[y, x, 3] and a[y, x, 0] > 120:
                    a[y, x, :3] = H(["#7d9a4c", "#5f7f45"][k])
    return Image.fromarray(a)


def snow_top(c, x0, x1, y, seed):
    r = RNG(seed)
    for x in range(x0, x1):
        k = int(r.integers(0, 2))
        c.r(x, y - 1, 1, 3 + k, SNOW[4]).r(x, y + 2 + k, 1, 1, SNOW[1])


def wall_h(snow):
    # the same widths in every square, so that all pieces fit each other
    im = field_stones(T * 4, 14, [(1, 5, -T - 2, (7, 9, 8)), (5, 5, -T - 5, (9, 7, 8)), (9, 5, -T, (8, 10, 6))], snow, 3, 6, (T, 0))
    c = paste(Cv(im.width, im.height), im, 0, 0)
    if snow:
        snow_top(c, 0, c.w, 2, 3)
        c.r(0, 0, c.w, 1, "#62769e")
    return c.im(None).crop((T + 2, 1, 2 * T + 2, im.height + 1))


def wall_v(snow):
    im = field_stones(14, T * 4, [(0, 6, 0, (8, 6)), (6, 6, 0, (6, 8)), (12, 6, 0, (9, 5)), (18, 6, 0, (5, 9))], snow, 5, 4, (0, T))
    c = paste(Cv(im.width, im.height), im, 0, 0)
    if snow:
        for i in range(4 * T // 6):
            c.r(3, i * 6 + 1, 9, 3, SNOW[4]).r(2 + i % 2, i * 6 + 2, 11, 1, SNOW[4]).r(3, i * 6 + 4, 9, 1, SNOW[2])
    return c.im(None).crop((1, T + 1, im.width + 1, 2 * T + 1 + 13))


def wall_end(snow):
    im = field_stones(18, 19, [(1, 6, 3, (12,)), (6, 6, 1, (9, 7)), (12, 5, 0, (7, 11))], snow, 8)
    c = paste(Cv(im.width, im.height), im, 0, 0)
    if snow:
        snow_top(c, 4, 15, 1, 4)
        for x in (1, 2, 16, 17):
            c.r(x, 7, 1, 2, SNOW[4])
    return soft_line(c.im(None))


def picket_h(snow):
    c = Cv(T * 3, 18)
    c.r(0, 6, T * 3, 2, WHT[2]).r(0, 8, T * 3, 1, WHT[0]).r(0, 13, T * 3, 2, WHT[2]).r(0, 15, T * 3, 1, WHT[0])
    for x in range(1, T * 3, 6):
        c.r(x, 2, 4, 16, WHT[3]).r(x + 1, 0, 2, 2, WHT[4]).r(x, 2, 1, 16, WHT[4]).r(x + 3, 2, 1, 16, WHT[1])
        if snow:
            c.r(x + 1, 0, 2, 1, "#ffffff").r(x, 1, 4, 2, "#ffffff").r(x + 4, 5, 2, 2, "#ffffff").r(x + 4, 12, 2, 2, "#ffffff")
    return c.im("#5f6276").crop((T + 1, 0, 2 * T + 1, 20))


def picket_v(snow):
    c = Cv(6, T * 4 + 16)
    for y in range(0, T * 4, 6):
        c.r(1, y + 3, 3, 14, WHT[3]).r(1, y + 3, 1, 14, WHT[4]).r(3, y + 3, 1, 14, WHT[1]).r(2, y + 1, 1, 2, "#ffffff").r(1, y + 6, 3, 1, WHT[1]).r(1, y + 3, 3, 1, "#ffffff")
        c.r(1, y + 2, 1, 1, "#5f6276").r(3, y + 2, 1, 1, "#5f6276")
    im = c.im("#5f6276")
    return im.crop((0, T + 2, im.width, 2 * T + 2 + 15))


def picket_post(snow):
    c = Cv(6, 21)
    c.r(0, 3, 6, 18, WHT[3]).r(0, 3, 1, 18, WHT[4]).r(5, 3, 1, 18, WHT[1]).r(1, 0, 4, 3, WHT[4]).r(0, 3, 6, 1, WHT[1])
    if snow:
        c.r(0, 1, 6, 2, "#ffffff").r(1, 0, 4, 1, "#ffffff")
    return c.im("#5f6276")


def add_fences(at):
    """<name>.h and .v fill a square, .post stands at corners and ends, and .e .w .n .s are half pieces."""
    for name, h, v, post, post_name in (("fence", pole_h, pole_v, pole_post, "post"), ("wall", wall_h, wall_v, wall_end, "end"), ("picket", picket_h, picket_v, picket_post, "post")):
        for season in ("summer", "winter"):
            e, snow, sh = end(season), season == "winter", season == "summer"
            im = h(snow)
            foot = im.height - 1 + FOOT
            at.add(f"{name}.h{e}", im, T // 2, foot, trim=False)
            at.add(f"{name}.w{e}", im.crop((0, 0, T // 2, im.height)), T // 2, foot, trim=False)
            at.add(f"{name}.e{e}", im.crop((T // 2, 0, T, im.height)), 0, foot, trim=False)
            im = v(snow)
            high, ax = im.height - T, im.width // 2
            at.add(f"{name}.v{e}", im, ax, im.height - 1, trim=False)
            mid = im.height - FOOT  # the row where the crossing fence has its foot
            at.add(f"{name}.n{e}", im.crop((0, 0, im.width, mid)), ax, im.height - 1, trim=False)
            at.add(f"{name}.s{e}", im.crop((0, mid - high, im.width, im.height)), ax, high + FOOT - 1, trim=False)
            im = post(snow)
            im = im.crop((0, 0, im.width, im.getbbox()[3]))
            at.add(f"{name}.{post_name}{e}", im, im.width // 2, im.height - 1 + FOOT)
            if sh:  # straight strips, so that neighbours' shadows never overlap
                band = np.zeros((6, T, 4), np.uint8)
                band[:] = SHADOW
                at.add(f"{name}.h.shadow", Image.fromarray(band), T // 2, 4 + FOOT, trim=False)
                band = np.zeros((T, 9, 4), np.uint8)
                band[:] = SHADOW
                at.add(f"{name}.v.shadow", Image.fromarray(band), 0, T - 1, trim=False)
    for season in ("summer", "winter"):
        for q in (False, True):
            im = pole_gate(season == "winter", q)
            at.add("fence.gate" + (".open" if q else "") + end(season), im, im.width // 2, im.height - 1 + FOOT)


# ---- decorations ----
def trough(rounds, snow=False):
    """`rounds` is how much food is left: 0 is empty, 4 is full. Snow lies on the wood only, never on the food."""
    c = Cv(42, 18)
    c.r(1, 3, 40, 5, WOOD[1]).r(1, 3, 40, 1, WOOD[3]).r(3, 6, 36, 1, WOOD[0])
    if rounds:  # it sinks below the edge behind it, and at last there is only a little heap in the middle
        r, half = RNG(3), {4: 20, 3: 19, 2: 19, 1: 8}[rounds]
        for x in range(21 - half, 21 + half):
            h = {4: 4.6 + 2 * np.sin((x - 1) / 39 * np.pi), 3: 3.6, 2: 2, 1: 3}[rounds]
            h = min(int(h), 1 + min(x - 21 + half, 20 + half - x)) + int(rounds > 1 and r.integers(0, 3) == 0)
            for j in range(h):
                c.r(x, 6 - j, 1, 1, GOLD[int(np.clip(1.5 + j * 0.6 + r.normal(0, 0.6), 1, 4))])
    c.t(1, 7, planks(40, 7, WOOD, 13, 4, 1)).r(0, 6, 42, 2, WOOD[4]).r(0, 6, 42, 1, "#d0ab78").r(1, 13, 40, 1, WOOD[0])
    for x in (4, 34):
        c.r(x, 5, 4, 13, WOOD[2]).r(x, 5, 1, 13, WOOD[4]).r(x + 3, 5, 1, 13, WOOD[0])
    if snow:
        for x, w in ((0, 13), (15, 9), (26, 16)):
            c.r(x, 7, w, 1, "#f4f8fc").r(x + 1, 8, w - 3, 1, "#c4d4e8")
        for x in (4, 34):
            c.r(x, 4, 4, 2, "#f4f8fc").r(x + 3, 5, 1, 1, "#c4d4e8")
    return c.im()


def feeder(rounds, snow=False):
    """The trough with a feeder behind it: a tin silo on wooden legs, with a spout over the middle of the trough."""
    up, c = 32, Cv(44, 52)
    S = ramp("#4d5868", "#74839a", "#a3b1c0", "#cdd7de", "#eef3f4", "#ffffff")
    for x in (10, 31):  # legs
        c.r(x, 20, 3, 23, WOOD[2]).r(x, 20, 1, 23, WOOD[4]).r(x + 2, 20, 1, 23, WOOD[0])
    c.l(12, 27, 31, 35, WOOD[1], 1, 2).l(31, 27, 12, 35, WOOD[3], 1, 2)
    for y in range(17):  # the silo
        for x in range(24):
            c.r(10 + x, 8 + y, 1, 1, S[int(np.clip(4.7 - abs(x - 7) * 0.26 - 0.7 * (x % 4 == 3), 0, 5))])
    c.r(10, 13, 24, 1, S[1]).r(10, 20, 24, 1, S[1]).r(10, 14, 24, 1, S[5]).r(10, 21, 24, 1, S[4])
    for y in range(8):  # its funnel
        w = 24 - 2 * int(y * 1.25)
        for x in range(w):
            c.r(22 - w // 2 + x, 25 + y, 1, 1, S[int(np.clip(3.7 - abs(x - w * 0.3) * 0.3, 0, 4))])
    c.r(20, 32, 4, 5, S[2]).r(20, 32, 1, 5, S[4]).r(19, 32, 6, 1, S[1])  # the spout
    for y in range(7):  # a red tin roof
        w = 6 + int(y * 3.6)
        c.r(22 - w // 2, 2 + y, w, 1, ["#e8705a", "#d2503f", "#d2503f", "#c04538", "#b83a38", "#b83a38", "#8e2c34"][y]).r(22 - w // 2, 2 + y, 2, 1, "#f0917a")
    c.r(21, 0, 2, 2, "#8e2c34")
    c.r(18, 15, 8, 5, CREAM).l(22, 16, 22, 19, GOLD[1]).r(20, 16, 1, 1, GOLD[2]).r(24, 16, 1, 1, GOLD[2]).r(21, 15, 1, 2, GOLD[2]).r(23, 15, 1, 2, GOLD[2]).r(21, 18, 1, 1, GOLD[2]).r(23, 18, 1, 1, GOLD[2])  # a label with an ear of wheat
    if snow:
        for y in range(4):
            w = 6 + int(y * 3.6)
            c.r(22 - w // 2, 1 + y, w, 1, "#f4f8fc")
        c.r(15, 5, 4, 1, "#c4d4e8").r(22, 5, 5, 1, "#c4d4e8")
    im = c.im()
    im.alpha_composite(front := trough(rounds, snow), ((im.width - front.width) // 2, im.height - front.height))
    return im


def nest(eggs):
    c, r = Cv(28, 17), RNG(4)
    S = ramp("#6a4220", "#8f6028", "#b88434", "#dcae50", "#f6dc88")
    disc(c, 13.5, 10, 13, 6, S)
    for _ in range(70):
        x, y = r.integers(0, 25), r.integers(3, 16)
        if c.a[y, x, 3]:
            c.l(x, y, x + r.integers(2, 5), y + r.integers(-1, 2), S[1 + r.integers(4)])
    disc(c, 13.5, 7, 9, 3.6, ramp("#3a2018", "#4a2c1c", "#5c3a22"))
    for i in range(eggs):
        x, y = ((11, 4), (5, 3), (17, 3))[i]
        a, b, d = (("#ffffff", "#f4e8da", "#bfa890"), ("#f6cba0", "#d89c6c", "#9c6844"), ("#fff8e8", "#f0d8b4", "#bf9c74"))[i]
        c.r(x, y + 1, 6, 5, b).r(x + 1, y, 4, 7, b).r(x + 1, y + 1, 2, 3, a).r(x + 5, y + 3, 1, 3, d).r(x + 1, y + 6, 4, 1, d)
    for x in range(3, 24):  # the front edge of straw
        c.r(x, 10 + (3 < x < 23) - (x % 3 == 0), 2, 2, S[2 + (x * 7) % 3])
    for x, y in ((0, 7), (25, 6), (2, 14), (23, 15)):
        c.r(x, y, 3, 1, S[3])
    return c.im()


def bales():
    return kit.bales(3)


def wheelbarrow():
    c = Cv(32, 22)
    r = RNG(2)
    for _ in range(90):
        x = r.integers(7, 24)
        c.r(x, r.integers(int(2 + abs(x - 15) * 0.4), 9), 2, 1, ["#4d8a48", "#76b054", "#a8cc6a", "#5a3c2c"][r.integers(4)])
    for x, q in ((9, "#e8566a"), (14, "#f6c944"), (19, "#f08aa4")):
        c.r(x, 2, 3, 3, q).r(x + 1, 3, 1, 1, "#fff4c8")
    for y in range(9):
        c.r(6 + y // 2, 8 + y, 20 - y, 1, [("#7fb0a8"), ("#5d958e"), ("#4f847e"), ("#4f847e"), ("#457670"), ("#457670"), ("#3a6660"), ("#3a6660"), ("#2f5550")][y])
    c.l(20, 15, 31, 9, WOOD[4], 1, 2).l(20, 17, 24, 21, WOOD[2], 2, 1)
    wheel(c, 6, 17, 4, 0.4)
    return c.im()


def milk_churns():
    c = Cv(25, 25)
    for x, y, w in ((2, 3, 10), (13, 6, 10)):
        for i in range(w):
            q = METAL[[1, 3, 4, 4, 3, 2, 2, 2, 1, 0][i]]
            c.r(x + i, y + 7, 1, 25 - y - 7, q)
            if 1 < i < w - 2:
                c.r(x + i, y + 3, 1, 4, q)
        c.r(x + 1, y + 6, w - 2, 1, METAL[1]).r(x + 1, y + 1, w - 2, 3, METAL[2]).r(x + 1, y + 1, w - 3, 1, METAL[4]).r(x + 3, y, w - 6, 1, METAL[3])
        c.r(x, y + 11, w, 1, METAL[1]).r(x, 23, w, 1, METAL[1]).r(x - 1, y + 8, 1, 4, METAL[1]).r(x + w, y + 8, 1, 4, METAL[0])
    return c.im()


def bench():
    c = Cv(42, 24)
    B = ramp("#2f5a62", "#4a7f86", "#6ba2a4", "#93c2be", "#c0e0d8")
    for x in (3, 36):
        c.r(x, 2, 3, 22, B[1]).r(x, 2, 1, 22, B[3])
    for y in (3, 8):
        c.r(1, y, 40, 3, B[2]).r(1, y, 40, 1, B[4]).r(1, y + 2, 40, 1, B[1])
    c.r(0, 14, 42, 4, B[3]).r(0, 14, 42, 1, B[4]).r(0, 17, 42, 1, B[0])
    c.r(16, 7, 9, 8, CREAM).r(17, 8, 7, 6, "#d8565a").r(19, 9, 3, 1, CREAM).r(18, 10, 5, 1, CREAM).r(19, 12, 3, 1, CREAM)  # cushion
    return c.im()


def letterbox():
    c = Cv(17, 28)
    c.r(7, 11, 3, 17, WOOD[3]).r(7, 11, 1, 17, WOOD[4]).r(9, 11, 1, 17, WOOD[1])
    c.r(1, 4, 15, 9, "#2f6cb0").r(2, 3, 13, 1, "#6aa0d8").r(1, 4, 15, 1, "#5a92d0").r(1, 12, 15, 1, "#1f4a80").r(3, 6, 10, 2, "#17304e")
    c.r(4, 5, 8, 2, CREAM).r(7, 9, 3, 2, YELLOW).r(8, 8, 1, 4, YELLOW).r(15, 0, 1, 6, RED).r(12, 0, 4, 3, RED)
    return c.im()


def scarecrow(snow=False):
    c = Cv(34, 46)
    c.r(16, 10, 2, 36, WOOD[2]).r(1, 19, 32, 2, WOOD[3])
    S = ramp("#8c2a30", "#b23c3c", "#c85048", "#e07a64")
    for y in range(17):
        w = 6 + y // 5
        for x in range(-w, w):
            k = (x // 3 + y // 3) % 2
            c.r(17 + x, 17 + y, 1, 1, S[k * 2 + (x < 0)])
    for k in (-1, 1):
        for i in range(8):
            c.r(17 + k * (7 + i) - (k < 0), 17, 1, 6, S[(i // 3) % 2 * 2 + 1])
        for j in range(5):
            c.l(17 + k * 15, 19, 17 + k * (16 + j % 2), 22 + j, GOLD[2 + j % 3])
    c.r(11, 33, 12, 2, "#3a2c28").r(16, 33, 2, 2, "#f0c860")
    c.r(10, 35, 14, 7, "#44689a").r(10, 35, 5, 7, "#6792bf").r(16, 38, 2, 5, "#2f456e").r(12, 37, 3, 3, "#f0b0b8")
    for x in range(10, 24, 2):
        c.r(x, 41 + x % 4 // 2, 1, 3, GOLD[3])
    disc(c, 16.5, 12, 5, 5, ramp("#9a7448", "#c39c64", "#e2c288", "#f2dcac", "#fbeec8"))
    c.r(14, 11, 1, 2, INK).r(18, 11, 1, 2, INK).r(16, 13, 1, 1, "#ee8434").r(14, 15, 5, 1, "#8a4a3a").r(12, 13, 2, 1, "#ee9a7a").r(19, 13, 2, 1, "#ee9a7a")
    c.r(8, 7, 18, 2, GOLD[2]).r(8, 7, 18, 1, GOLD[4]).r(12, 2, 10, 5, GOLD[3]).r(12, 2, 3, 5, GOLD[4]).r(12, 5, 10, 2, "#4d8a48").r(20, 3, 2, 3, "#e8566a")
    f = paste(Cv(36, 50), soft_line(snow_cap(c.im(), 2, 3)) if snow else c.im(), 0, 2)
    # a crow that is not afraid
    f.r(2, 15, 6, 4, "#2a2632").r(0, 14, 3, 3, "#2a2632").r(7, 17, 3, 2, "#2a2632").r(1, 15, 1, 1, "#fff4e0").r(-1, 15, 1, 1, "#d0a040").r(4, 15, 3, 1, "#4a4458").r(4, 19, 1, 2, "#8a6a3a")
    return f.im(None)


def rootcellar(season):
    s = Sp(70, 42)
    G = SNOW if season == "winter" else GRASS[season]
    for i in range(34):
        a, u = i * 2.4, np.sqrt((i + 0.5) / 34)
        s.e(35 + np.cos(a) * u * 27, 23 + np.sin(a) * u * 13, 9 * (1 - u * u), 9, 7, 4, G)
    c, r = Cv(72, 45), RNG(2)
    paste(c, s.out(inner=9), 0, 0)
    for _ in range(46):
        x, y = r.integers(4, 66), r.integers(5, 36)
        if c.a[y, x, 3] and season != "winter" and not (18 < x < 54 and y > 13):
            q = {"summer": MEADOW, "spring": ["#ffffff", "#f6d944", "#8f9cf0"], "autumn": LEAF}[season]
            c.r(x, y, 2, 1, q[r.integers(len(q))])
    for y in range(17, 43, 5):  # stone front
        for x in range(20 + (y // 5 % 2) * 3, 50, 7):
            k = STONE[r.integers(2, 5)]
            c.r(x, y, 6, 4, k).r(x, y, 6, 1, np.minimum(255, k * 1.12)).r(x, y + 4, 6, 1, STONE[0]).r(x + 6, y, 1, 5, STONE[0])
    c.r(28, 21, 16, 22, WHT[3]).r(28, 21, 16, 1, WHT[4])
    c.t(30, 23, planks(12, 20, p=4, shade=3)).r(30, 26, 8, 1, INK).r(30, 37, 8, 1, INK).r(39, 31, 1, 3, "#f0c860").r(35, 28, 2, 1, "#2a1218").r(34, 27, 1, 1, "#2a1218").r(37, 27, 1, 1, "#2a1218")
    c.r(26, 43, 20, 2, STONE[4]).r(26, 44, 20, 1, STONE[1])
    if season == "winter":
        snow_top(c, 20, 52, 16, 2)
        snow_top(c, 27, 45, 20, 5)
        c.r(26, 42, 20, 2, SNOW[4])
    im = c.im(None)
    f = paste(Cv(im.width, im.height + 2), im, 0, 0)
    wall_foot(f, 5, 67, im.height - 2, season, 4, [(26, 48)])
    return f.im(None), 37, im.height - 1


def sign():
    c = Cv(26, 25)
    c.r(11, 3, 3, 22, WOOD[3]).r(11, 3, 1, 22, WOOD[4]).r(13, 3, 1, 22, WOOD[1])
    c.r(1, 5, 20, 8, WOOD[4]).r(1, 5, 20, 1, "#d8b484").r(1, 12, 20, 1, WOOD[1])
    for i in range(4):
        c.r(21 + i, 5 + i, 1, 8 - 2 * i, WOOD[4])
    c.r(4, 8, 4, 1, WOOD[0]).r(10, 8, 3, 1, WOOD[0]).r(15, 8, 4, 1, WOOD[0]).r(5, 10, 9, 1, WOOD[2]).r(3, 6, 1, 1, WOOD[0]).r(3, 11, 1, 1, WOOD[0])
    c.r(8, 23, 2, 2, "#4d8a48").r(15, 22, 1, 3, "#76b054").r(9, 21, 1, 2, "#76b054").r(16, 21, 2, 2, "#e8566a")
    return c.im()


def woodpile():
    c, r = Cv(44, 24), RNG(6)
    for row in range(4):
        for i in range(7 - row % 2):
            x, y = 4 + i * 6 + (row % 2) * 3, 21 - row * 5
            q = H(["#e2c08a", "#d2a86c", "#ecd2a0"][r.integers(3)])
            c.r(x - 1, y - 3, 4, 6, WOOD[1]).r(x - 2, y - 2, 6, 4, WOOD[1])  # bark
            c.r(x - 1, y - 2, 4, 4, q).r(x - 1, y - 2, 3, 1, q * 1.08).r(x, y - 1, 2, 2, q * 0.86).r(x + 2, y + 1, 1, 1, q * 0.75)
    c.r(4, 4, 36, 1, WOOD[0]).r(0, 2, 2, 22, WOOD[3]).r(42, 2, 2, 22, WOOD[2])
    for y in range(3):
        c.r(-1 + y, 2 - y, 46 - 2 * y, 1, GREYL[4 - y % 2])
    return c.im()


def bucket():
    c = Cv(14, 15)
    for a in np.arange(0.1, 3.1, 0.07):
        c.r(round(6.5 + np.cos(a) * 5.6), round(6 - np.sin(a) * 5.5), 1, 1, METAL[1])
    for y in range(9):
        k = y // 4
        for x in range(1 + k, 13 - k):
            c.r(x, 6 + y, 1, 1, METAL[int(np.clip(4 - abs(x - 4) * 0.5, 1, 4))])
    c.r(1, 6, 12, 1, METAL[4]).r(2, 7, 10, 1, "#5fa8d0").r(4, 7, 4, 1, "#c8ecf4").r(2, 11, 10, 1, METAL[1])
    return c.im()


def watering_can():
    c = Cv(23, 17)
    B = ramp("#2f5a4a", "#43805f", "#5fa277", "#8cc49a", "#c4e6c6")
    for y in range(9):
        for x in range(6, 17):
            c.r(x, 7 + y, 1, 1, B[int(np.clip(3.6 - abs(x - 9) * 0.42, 0, 4))])
    c.l(17, 12, 21, 5, B[2], 2, 2).r(19, 3, 4, 3, B[3]).r(20, 3, 3, 1, B[4]).r(6, 7, 11, 1, B[4]).r(7, 8, 9, 1, B[0])
    for a in np.arange(0.3, 4.4, 0.08):
        c.r(round(5 + np.cos(a) * 4), round(8 - np.sin(a) * 4.6), 1, 1, B[1])
    c.r(10, 10, 3, 1, "#fff0f0").r(11, 9, 1, 3, "#fff0f0").r(11, 10, 1, 1, YELLOW)
    return c.im()


def birdhouse():
    c = Cv(16, 40)
    c.r(7, 15, 2, 25, WOOD[3]).r(7, 15, 1, 25, WOOD[4])
    c.t(2, 6, planks(12, 11, FALU, 4, 2, 2)).r(2, 6, 1, 11, WHT[3]).r(13, 6, 1, 11, WHT[2]).r(1, 17, 14, 1, WHT[3])
    for y in range(6):
        c.r(7 - y * 1.2, 1 + y, 2 + int(y * 2.4), 1, TILE[3 if y % 2 else 4])
    c.r(6, 9, 4, 4, INK).r(7, 8, 2, 1, WHT[3]).r(7, 14, 2, 1, WOOD[4])
    c.r(7, 10, 2, 2, "#5f8fd0").r(7, 11, 2, 1, "#f6d860").r(8, 10, 1, 1, "#ffffff")  # a blue tit looks out
    return c.im()


def lamp_post():
    c = Cv(14, 36)
    c.r(3, 6, 2, 30, WOOD[3]).r(3, 6, 1, 30, WOOD[4]).r(3, 6, 8, 2, WOOD[3]).r(3, 6, 8, 1, WOOD[4]).l(4, 12, 8, 8, WOOD[2])
    im = paste(Cv(18, 37), c.im(), 0, 0)
    paste(im, lantern(), 5, 7)
    return im.im(None)


def jetty(snow):
    c = Cv(72, 26)
    for x in range(3, 70, 21):
        c.r(x, 14, 4, 12, WOOD[1]).r(x, 14, 1, 12, WOOD[3])
    r = RNG(3)
    for i, x in enumerate(range(0, 72, 4)):
        c.r(x, 3, 4, 13, GREYL[3 + (i % 3 > 0)]).r(x + 3, 3, 1, 13, GREYL[1]).r(x, 3, 3, 1, GREYL[5]).r(x + 1, 6 + i % 5, 1, 4, GREYL[3])
        if snow:
            c.r(x, 3, 4, int(6 + r.integers(0, 5)), SNOW[4]).r(x, 3 + int(6 + i % 3), 4, 1, SNOW[2])
    c.r(0, 15, 72, 3, GREYL[2]).r(0, 15, 72, 1, GREYL[4]).r(0, 17, 72, 1, GREYL[0])
    for x in (1, 67):
        c.r(x, 0, 4, 12, WOOD[2]).r(x, 0, 2, 12, WOOD[4]).r(x, 0, 4, 1, SNOW[4] if snow else "#d8b484")
    return c.im()


def boat():
    c, R = Cv(46, 22), ramp("#5a3a30", "#8a5a40", "#b98058", "#dca878")
    for y in range(14):
        a = int(23 * np.sqrt(1 - ((y - 3) / 12) ** 2)) if y > 3 else 23 - (3 - y)
        c.r(23 - a, y + 5, 2 * a, 1, R[2 if y < 6 else 1] if y % 4 != 3 else R[1] * 0.8)
    for y in range(6):
        c.r(4 + y, y + 6, 38 - 2 * y, 1, R[0])
    for x in (11, 22, 33):
        c.r(x, 5, 4, 7, R[3]).r(x + 3, 5, 1, 7, R[1])
    c.r(0, 4, 46, 2, CREAM)
    c.l(18, 9, 45, 1, "#e6c890", 1, 1).r(42, 0, 4, 3, "#e6c890").r(37, 7, 3, 3, RED)
    return c.im()


def building_site():
    """Planks, stones and tools: something will be built here."""
    c = Cv(44, 26)
    for x in (6, 33):
        c.r(x, 21, 5, 4, WOOD[1])
    for row in range(3):
        y = 18 - row * 4
        for k in range(2):
            c.r(2 + row * 2 + (1 - k), y - k * 2 + 1, 38 - row * 3, 2, [WOOD[4], "#cfa56e", "#dcb884"][(row + k) % 3]).r(2 + row * 2 + (1 - k), y - k * 2 + 2, 38 - row * 3, 1, WOOD[2])
        c.r(2 + row * 2, y - 1, 2, 3, "#f0d8a8")
    c.r(7, 7, 14, 1, METAL[3]).r(7, 8, 14, 1, METAL[2])  # saw
    for i in range(7):
        c.r(7 + i * 2, 9, 1, 1, METAL[1])
    c.r(20, 5, 6, 5, WOOD[2]).r(22, 7, 2, 1, WOOD[0])
    c.l(31, 9, 36, 1, WOOD[4], 2, 1).r(33, 0, 8, 3, METAL[1]).r(33, 0, 8, 1, METAL[3])  # hammer
    c.r(37, 15, 7, 10, "#d98a4c").r(37, 15, 7, 1, "#6a3a24").r(38, 13, 1, 3, "#d8d0c0").r(41, 12, 2, 4, "#c8a064").r(37, 16, 1, 9, "#f0b070")  # box of nails
    return c.im()


def add_decorations(at):
    """Every plain picture, and a copy with snow for the things that stand outdoors."""
    outdoors = {
        "trough": trough(0), "trough.full": trough(4), **{f"trough.{i}": trough(i) for i in (1, 2, 3)}, "bales": bales(), "wheelbarrow": wheelbarrow(),
        "churns": milk_churns(), "bench": bench(), "well": kit.well(), "letterbox": letterbox(), "beehive": kit.hive(),
        "scarecrow": scarecrow(), "sign": sign(), "woodpile": woodpile(), "bucket": bucket(), "birdhouse": birdhouse(),
        "lantern": lamp_post(), "build.0": building_site(),
        "feeder": feeder(0), "feeder.full": feeder(4), **{f"feeder.{i}": feeder(i) for i in (1, 2, 3)},
    }
    for i, (name, im) in enumerate(outdoors.items()):
        at.add(name, im, im.width // 2, im.height - 1, shadow=True)
        white = soft_line(snow_cap(im, 3 if im.width > 30 else 2, i))
        if name.startswith(("trough", "feeder")):
            white = (trough if name[0] == "t" else feeder)(4 if name.endswith(".full") else int(name[-1]) if name[-1].isdigit() else 0, True)
        if name == "scarecrow":
            white = scarecrow(True)
        elif name == "well":  # only on the roof and the rim, not on the rope inside
            white = im.copy()
            for top, bottom in ((0, 13), (24, 34)):
                part = im.crop((0, top, im.width, bottom))
                if top:
                    snow_top(rim := paste(Cv(part.width, part.height), part, 0, 0), 4, 28, 1, 2)
                    part = rim.im(None).crop((1, 1, part.width + 1, part.height + 1))
                else:
                    part = snow_cap(part, 3, 4)
                white.paste(part, (0, top))
            white = soft_line(white)
        at.add(name + ".winter", white, im.width // 2, im.height - 1)
    for name, im in {"basket": basket(), "basket.eggs": basket("eggs"), "wateringcan": watering_can(), "maypole": kit.maypole(),
                     **{f"nest.{i}": nest(i) for i in range(4)}}.items():
        at.add(name, im, im.width // 2, im.height - 1, shadow=True)
    for i, (name, q) in enumerate((("red", "#e8566a"), ("yellow", "#f0b23c"), ("blue", "#6f86e8"))):
        im = flowerpot(q, "summer", 188 + i)
        at.add("pot." + name, im, im.width // 2, im.height - 1, shadow=True)
        im = flowerpot(q, "winter", 5 + i)
        at.add(f"pot.{name}.winter", im, im.width // 2, im.height - 1)
    im = pumpkin(15)
    at.add("pumpkin.autumn", im, im.width // 2, im.height - 1, shadow=True)
    for name, im in (("boat", boat()), ("boat.winter", soft_line(snow_cap(boat(), 3, 2))), ("jetty", jetty(False)), ("jetty.winter", soft_line(jetty(True)))):
        at.add(name, im, im.width // 2, im.height - 1)
    for season in SEASONS:
        im, ax, ay = rootcellar(season)
        at.add("rootcellar" + end(season), im, ax, ay, shadow=season == "summer")


def build():
    at = Atlas("things", width=2048)
    for season in SEASONS:
        e = end(season)
        at.add("house" + e, *house(season))
        at.add("barn" + e, *barn(season))
        at.add("henhouse" + e, *henhouse(season))
        at.add("henhouse.sleep" + e, *henhouse(season, True))
        for step in (2, 3):
            at.add(f"henhouse.{step}{e}", *henhouse(season, step=step))
            at.add(f"barn.{step}{e}", *barn(season, step))
    add_stalls(at)
    add_mill(at)
    add_sheepfold(at)
    add_cowshed(at)
    add_bakery(at)
    for name, W, high, depth in (("house", 132, 56, 46), ("barn", 114, 96, 60), ("henhouse", 60, 44, 34)):
        at.add(name + ".shadow", *shadow_of_building(W, high, depth))
    at.add("henhouse.build", *henhouse("summer", raw=True))
    for step in (2, 3):
        at.add(f"henhouse.{step}.build", *henhouse("summer", step=step, raw=True))
        at.add(f"barn.{step}.build", *barn("summer", step, True))
        W, hw, hr, _, run = HENHOUSE[step]
        im, _, ay = shadow_of_building(W, 14 + hw, 24 * step - 14)
        at.add(f"henhouse.{step}.shadow", im, (W + run) // 2, ay)
        sheds = [SHED * bool(q) for q in BARN[step]]
        im, _, ay = shadow_of_building(114 + sum(sheds), 70, 60)
        at.add(f"barn.{step}.shadow", im, (114 + sum(sheds)) // 2, ay)
    at.add("house.door", open_door(), 10, 32)
    at.spots["house.smoke"] = [[-31, -103], [33, -103]]  # chimney tops, from the anchor

    for f in range(6):
        im = flagpole(f / 6)
        at.add("flagpole" + (f".{f}" if f else ""), im, 6, im.height - 1, shadow=f == 0)
    at.anim("flag.wave", ["flagpole"] + [f"flagpole.{f}" for f in range(1, 6)], 150)
    for f in range(4):
        im = laundry(f / 4)
        at.add("laundry" + (f".{f}" if f else ""), im, im.width // 2, im.height - 1, shadow=f == 0)
    for f in range(4):
        im = seed_drill(f * 1.047 / 4)
        at.add("seeddrill" + (f".{f}" if f else ""), im, im.width // 2, im.height - 1)
    at.anim("seeddrill.roll", ["seeddrill"] + [f"seeddrill.{f}" for f in range(1, 4)], 90)
    for f in range(4):
        im = harvester(f * 1.047 / 4)
        at.add("harvester" + (f".{f}" if f else ""), im, 30, im.height - 1, shadow=f == 0)
    at.anim("harvester.drive", ["harvester"] + [f"harvester.{f}" for f in range(1, 4)], 100)
    at.anim("laundry.sway", ["laundry"] + [f"laundry.{f}" for f in range(1, 4)], 260)

    for f in range(3):
        at.add("julgran" + (f".{f}" if f else "") + ".winter", *christmas_tree(f), shadow=f == 0)
    at.anim("julgran.twinkle", ["julgran.winter", "julgran.1.winter", "julgran.2.winter"], 420)
    for name, im in (("snowman.winter", snowman()), ("julbock.winter", straw_goat())):
        at.add(name, im, im.width // 2, im.height - 1, shadow=True)

    add_trees(at)
    add_fences(at)
    add_decorations(at)
    at.save()


if __name__ == "__main__":
    build()
