"""Ground: the meadow in four seasons, field plots, crops and small meadow plants."""
import os

import numpy as np
from PIL import Image

import trees
from atlas import OUT, SEASONS, Atlas, grade
from kit import GOLD, STONE, Cv, Scene, bay, tone
from sprites import GRN, GRN2, H, OR, Sp, ramp

T = 48  # a field plot

GRASS = {
    "spring": ramp("#47784a", "#5f9a4c", "#7fb653", "#a3cd62", "#cbe383"),
    "summer": ramp("#3a6b45", "#4f8a48", "#6ba64e", "#8fc05a", "#b9d873"),
    "autumn": ramp("#56683c", "#728046", "#929c50", "#b4b35c", "#d6cb78"),
    "winter": ramp("#9db0cc", "#bccbdf", "#d8e2ec", "#ecf1f4", "#fbfcfa"),
}
STRAW = ramp("#6d5a48", "#8c7354", "#ab9066", "#c8ae80", "#e2cfa6")
PATH = {
    "spring": ramp("#7f6852", "#a68763", "#c4a477", "#dabd8f", "#ead6ae"),
    "summer": ramp("#8d7358", "#b8986f", "#d3b586", "#e6cda0", "#f3e2be"),
    "autumn": ramp("#74604c", "#97795a", "#b3926a", "#caab80", "#dfc69c"),
    "winter": ramp("#8790a4", "#aab1c0", "#c6cad2", "#dadce0", "#ebebea"),
}
WATER = {
    "spring": ramp("#2a5570", "#3a7490", "#5094ac", "#7ab6c2", "#b4dcd8"),
    "summer": ramp("#1f4a66", "#2c6484", "#3f82a0", "#66a8b8", "#a5d3d2"),
    "autumn": ramp("#24405a", "#345a74", "#4a768c", "#7499a4", "#b0c8c6"),
    "winter": ramp("#8fabc2", "#a6c0d2", "#bdd3df", "#d3e3ea", "#eaf3f5"),
}
SOIL = ramp("#3f2a2a", "#5b3d32", "#74503c", "#8d6849", "#a5805c")
WET = ramp("#2c1d22", "#412b2a", "#553931", "#69493a", "#7f5b47")


def rgba(rgb, mask=None):
    a = np.zeros(rgb.shape[:2] + (4,), np.uint8)
    a[..., :3] = np.clip(rgb, 0, 255)
    a[..., 3] = 255 if mask is None else mask * 255
    return Image.fromarray(a)


# ---- the whole meadow, one picture per season ----
WIDE, HIGH = 960, 624  # 40 x 26 squares
DAISY, CORN = ("d", "#fffdf4", "#f6c23c"), ("d", "#5f7fe6", "#3a4fa8")
BUTTER, CLOVER = ("b", "#f7d53e", "#ffee90"), ("b", "#e58ab0", "#f7c0d4")
LUPIN, LUPINK = ("s", "#7a62c8", "#b59aec"), ("s", "#d8609a", "#f4a8c8")
COWSLIP, ANEMONE = ("s", "#f2c83c", "#fff0a0"), ("d", "#ffffff", "#e6e070")
HEATHER, DRY = ("s", "#a0508c", "#d890c0"), ("b", "#c8a04c", "#e8cc7c")
BLUEBELL = ("b", "#7f8fe6", "#b9c4f6")
# (x0, y0, x1, y1, flowers, density, threshold: higher leaves more bare grass)
FLOWERS = {
    "spring": [(0, 40, 960, 624, [ANEMONE, BLUEBELL, ANEMONE, COWSLIP], 0.02, 0.12),
               (0, 40, 200, 624, [ANEMONE, ANEMONE, COWSLIP], 0.05, -0.1),
               (560, 380, 960, 600, [COWSLIP, BLUEBELL, ANEMONE], 0.04, 0.0)],
    "summer": [(0, 40, 960, 624, [DAISY, BUTTER, CLOVER, DAISY, CORN], 0.018, 0.12),
               (0, 330, 330, 624, [DAISY, DAISY, BUTTER, CORN, DAISY, CLOVER], 0.05, -0.05),
               (500, 400, 960, 600, [DAISY, BUTTER, CLOVER, DAISY, CORN], 0.04, 0.02),
               (0, 60, 90, 340, [LUPIN, LUPINK, LUPIN], 0.05, -0.1),
               (560, 0, 960, 75, [LUPIN, LUPINK, LUPIN, LUPIN, LUPINK], 0.05, -0.2)],
    "autumn": [(0, 40, 960, 624, [DRY, HEATHER, DRY], 0.012, 0.15),
               (0, 330, 260, 624, [HEATHER, DRY, HEATHER], 0.035, 0.05),
               (600, 420, 960, 600, [DRY, HEATHER], 0.03, 0.05)],
    "winter": [],
}
# (kind, x, y of the foot, height, seed): only in the outer two squares
FOREST = [("spruce", x, y, h, i) for i, (x, y, h) in enumerate((
    (14, 40, 78), (52, 34, 92), (96, 44, 74), (150, 30, 84), (188, 42, 66), (250, 28, 80), (300, 38, 72),
    (470, 34, 88), (508, 44, 72), (548, 30, 80), (640, 36, 90), (682, 44, 76), (760, 30, 84), (800, 42, 94),
    (842, 36, 72), (884, 46, 86), (934, 40, 92), (8, 300, 80), (944, 250, 88), (952, 300, 70)))]
FOREST += [("birch", x, y, h, i) for i, (x, y, h) in enumerate((
    (124, 46, 92), (222, 46, 86), (590, 47, 96), (722, 46, 90), (14, 128, 104), (30, 196, 92), (12, 392, 100),
    (26, 470, 90), (10, 560, 104), (940, 140, 100), (928, 206, 92), (946, 380, 104), (930, 446, 88)))]
BUSHES = [(38, 240, 28, 18), (24, 334, 32, 20), (36, 510, 26, 17), (922, 90, 30, 19), (926, 330, 30, 20), (386, 42, 30, 18)]
ROAD = [(348, 160), (352, 210), (378, 262), (392, 320), (380, 380), (398, 440), (424, 492), (428, 560), (420, 640)]


def lake(x, y):
    return np.hypot((x - 965) * 0.68, (y - 640) * 1.12) - 148


def meadow(season):
    s = Scene(GRASS[season], 5, WIDE, HIGH)
    s.tufts(4000 if season == "winter" else 13000)
    s.water(lake, WATER[season], seed=2, lily=34 if season == "summer" else 0, shore=season != "winter")
    if season == "winter":
        s.f[s.kind == 6] = WATER[season][4]
    s.path(ROAD, 12, PATH[season], seed=1)
    for i, (x0, y0, x1, y1, kinds, density, bare) in enumerate(FLOWERS[season]):
        s.meadow(x0, y0, x1, y1, kinds, density, bare, i * 3 + 3)
    r = np.random.default_rng(8)
    for _ in range(150 if season == "winter" else 60):  # taller tufts of grass
        x, y = r.integers(20, WIDE - 20), r.integers(60, HIGH)
        if s.kind[y, x] == 0:
            s.add(tuft(STRAW if season == "winter" else GRASS[season], r.integers(4)), x, y, sh=0)
    for _ in range(16):  # half-buried stones
        x, y = r.integers(60, WIDE - 60), r.integers(80, HIGH - 10)
        if s.kind[y, x] == 0:
            q = Sp(12, 8).e(5, 5, 0, r.uniform(2.5, 4.5), r.uniform(2, 3), 2.5, STONE).out()
            s.add(trees.snow_cap(q, 1) if season == "winter" else q, x, y)
    for kind, x, y, h, seed in FOREST:
        s.add(getattr(trees, kind)(h, season, seed), x, y)
    for i, (x, y, w, h) in enumerate(BUSHES):
        blossom = ("#f6a8bc", "#fff0f0", "#ea7a98") if i % 2 else ("#c79be8", "#e6c8f6", "#a878d4")
        s.add(trees.bush(w, h, season, blossom, i), x, y)
    if season == "autumn":  # fallen leaves under the birches
        for kind, x, y, h, seed in FOREST:
            for v in range(5 if kind == "birch" else 0):
                s.add(leaves(seed * 5 + v), x + r.integers(-30, 34), y + r.integers(-8, 14), sh=0, z=-60)
    s.render()
    return Image.fromarray(np.clip(grade(s.f, season), 0, 255).astype(np.uint8)), s


def glint(frame):
    c = Cv(12, 5)
    length = (3, 7, 9, 6, 2)[frame]
    c.r(6 - length // 2, 2, length, 1, "#a5d3d2")
    if frame in (1, 2):
        c.r(5, 2, 2, 1, "#f2fffb")
        c.r(2, 4, 4, 1, "#66a8b8")
    return c.im(None)


# ---- one field plot covers 2 x 2 squares ----
def soil(wet, season, seed=0):
    R = WET if wet else SOIL
    G = GRASS[season]
    r = np.random.default_rng(seed)
    y = np.arange(T - 2)[:, None]
    t = 2 + np.array([0.9, 0.5, -0.1, -0.8, -1.1, -0.2])[y % 6] * 0.8 + (r.random((T - 2, T - 2)) - 0.5) * 1.1
    t[0], t[-1] = 0.3, 3
    f = np.zeros((T, T, 3), np.float32)
    f[1:-1, 1:-1] = tone(R, t)
    solid = np.zeros((T, T), bool)
    solid[1:-1, 1:-1] = True
    if season == "winter":  # snow lies on the ridges
        snow = np.zeros((T, T), bool)
        snow[1:-1, 1:-1] = (y % 6 < 2) & (r.random((T - 2, T - 2)) < 0.72)
        f[snow] = G[3]
    for k in range(T):  # grass creeps in from the edge
        for px, py in ((0, k), (k, 0), (T - 1, k), (k, T - 1)):
            if r.random() < 0.5:
                f[py, px], solid[py, px] = G[1 + r.integers(3)], True
    return rgba(f, solid)


# ---- crops ----
class Plot(Cv):
    """A crop picture for one plot. Row bases are measured from the square's top."""

    TOP = 14

    def __init__(self):
        super().__init__(T, T + self.TOP)

    def dot(self, x, y, c, w=1, h=1):
        if 0 <= x < T:
            self.r(x, y + self.TOP, w, h, c)

    def stamp(self, im, x, y):
        a = np.asarray(im).astype(np.float32)
        self.t(int(x), int(y) + self.TOP, a, a[..., 3] > 0)


def seeds(p, r, colour):
    for row in range(7):
        for i in range(11):
            x, y = 2 + i * 4 + r.integers(0, 2), 5 + row * 6
            p.dot(x, y, "#3a2526", 2)
            p.dot(x, y - 1, colour)


def sprout(p, x, y, size, light="#a9d468", dark="#5f9a4c"):
    for h in range(size):
        p.dot(x, y - h, dark)
    p.dot(x - 1, y - size, light)
    p.dot(x + 1, y - size, light)
    if size > 2:
        p.dot(x - 2, y - size - 1, light)
        p.dot(x + 2, y - size + 1, dark)


def wheat(p, stage, r):
    if stage == 1:
        for row in range(8):
            for x in range(2, T - 1, 3):
                h = r.integers(2, 4)
                for q in range(h):
                    p.dot(x, 5 + row * 6 - q, "#5f9a4c" if q == 0 else "#a3cd62")
                p.dot(x + 1, 4 + row * 6 - h, "#cbe383")
        return
    R = {2: ramp("#3c7a40", "#5c9a46", "#84bc52", "#aad864", "#cfe884"),
         3: ramp("#5e7a3a", "#839846", "#aab552", "#cdca66", "#eae08c"), 4: GOLD}[stage]
    tall = {2: (7, 10), 3: (10, 13), 4: (11, 15)}[stage]
    for row in range(9):
        base = 6 + row * 5
        for a in range(1, T - 1, 2):
            lean, h = r.integers(-1, 2), r.integers(*tall)
            for q in range(h - (0 if stage == 2 else 4)):
                p.dot(a + (lean if q > h * 0.6 else 0), base - q, R[1 if q < 4 else 2 + (stage == 2 and q > h - 3)])
            if stage > 2:
                for q in range(5):
                    p.dot(a + lean, base + 1 - h + q, R[4 if q < 2 else 3])
                    p.dot(a + lean + (1 if q % 2 else -1), base + 1 - h + q, R[3 if q % 2 else 2])


def carrot(p, stage, r):
    for row in range(4):
        for i in range(6):
            x, y = 4 + i * 8, 13 + row * 11
            if stage == 1:
                sprout(p, x, y - 1, 2 + r.integers(0, 2))
                continue
            k = {2: 0.62, 3: 0.88, 4: 1.0}[stage]
            q = Sp(12, 12)
            for a in (-40, -15, 15, 40):
                q.e(6 + a * 0.06, 9.4 - 4.2 * k, abs(a) * -0.02, 1.3 * k + 0.15, 4.2 * k, 1, GRN2, rot=a)
            if stage == 4:
                q.e(6, 10, 3, 2, 1.7, 1.6, OR)
            p.stamp(q.out(inner=9), x - 7, y - 11)


PETALS = ("#e8566a", "#f6c944", "#f4f0ea", "#9a7fe0", "#f29a5a", "#f08ab0")


def flower(p, stage, r):
    for row in range(6):
        for i in range(8):
            x, y = 3 + i * 6 + r.integers(-1, 1), 10 + row * 7
            colour = PETALS[(i + row * 2 + r.integers(0, 2)) % 6]
            if stage == 1:
                sprout(p, x, y - 1, 2)
                continue
            h = {2: 5, 3: 7, 4: 8}[stage]
            for q in range(h):
                p.dot(x, y - q, "#4d8a48")
            p.dot(x - 1, y - 2, "#76b054")
            p.dot(x + 1, y - 3, "#76b054")
            p.dot(x - 2, y - 3, "#a8cc6a")
            if stage == 2:
                p.dot(x, y - h, "#a8cc6a")
            elif stage == 3:
                p.dot(x - 1, y - h - 1, "#76b054", 3)
                p.dot(x - 1, y - h - 2, colour, 3)
                p.dot(x, y - h - 3, np.minimum(255, H(colour) * 1.15))
            else:
                for a in range(-2, 3):
                    for b in range(-2, 3):
                        if a * a + b * b < 6:
                            lit = 1.14 if a + b < -1 else 0.86 if a + b > 1 else 1
                            p.dot(x + a, y - h + b, np.minimum(255, H(colour) * lit))
                p.dot(x, y - h, "#ffe9a0" if colour != "#f6c944" else "#a05a2c")


CROPS = {"wheat": (wheat, "#f3c95c"), "carrot": (carrot, "#e2c597"), "flower": (flower, "#f4f0ea")}


def droop(im, limp):
    """Thirsty plants: every row of them sinks together and leans over, and loses its green. limp is 1 for thirsty, 2 for withered."""
    a = np.asarray(im).astype(np.float32)
    h, w = a.shape[:2]
    out = np.zeros_like(a)
    pitch, low = 11, (0.72, 0.5)[limp - 1]
    # Bands from the back to the front, so that the front rows cover the ones behind.
    for top in range(-pitch + (h - 2) % pitch, h, pitch):
        base = top + pitch
        for q in range(pitch, -1, -1):  # height above the ground of this band
            y, to = base - q, base - int(round(q * low))
            if not (0 <= y < h and 0 <= to < h):
                continue
            lean = int(round((q / pitch) ** 2 * (2, 4)[limp - 1]))
            row = np.roll(a[y], lean, axis=0)
            row[:lean] = 0
            solid = row[:, 3] > 0
            out[to][solid] = row[solid]
    rgb, grey = out[..., :3], out[..., :3].mean(-1, keepdims=True)
    straw = np.array((206, 178, 104) if limp == 1 else (168, 128, 82), np.float32) * (0.35 + grey / 190)
    k = (0.35, 0.72)[limp - 1]
    out[..., :3] = np.clip(rgb * (1 - k) + straw * k, 0, 255)
    return Image.fromarray(out.astype(np.uint8))


def nibble(im):
    """Aphids have been here: holes in the leaves with a yellow edge."""
    a, r = np.array(im), np.random.default_rng(7)
    h, w = a.shape[:2]
    for _ in range(95):
        x, y = r.integers(1, w - 2), r.integers(2, h - 3)
        if not a[y, x, 3]:
            continue
        for dx, dy in ((-1, 0), (2, 0), (0, -1), (0, 1)):
            q = a[y + dy, min(w - 1, x + dx)]
            if q[3]:
                q[:3] = q[:3] * 0.4 + np.array((214, 196, 96)) * 0.6
        a[y, x:x + 2, 3] = 0
    return Image.fromarray(a)


def cracked(im):
    """Dry soil with cracks in it."""
    a, r = np.array(im).astype(np.float32), np.random.default_rng(12)
    a[..., :3] = np.clip(a[..., :3] * 1.1 + (12, 8, 2), 0, 255)
    for _ in range(15):
        x, y = r.integers(4, T - 5), r.integers(4, T - 5)
        for _ in range(r.integers(5, 12)):
            a[y, x, :3] *= 0.55
            x, y = int(np.clip(x + r.integers(-1, 2), 2, T - 3)), int(np.clip(y + r.integers(0, 2) * r.choice((1, 1, -1)), 2, T - 3))
    return Image.fromarray(a.astype(np.uint8))


def crop(kind, stage, seed):
    p, r = Plot(), np.random.default_rng(seed)
    draw, seed_colour = CROPS[kind]
    if stage == 0:
        seeds(p, r, seed_colour)
        return p.im(None)
    draw(p, stage, r)
    return p.im("#2c3a30" if stage > 1 and kind == "flower" else None)


def sway(im, frame, reach=1.0):
    """Wind: rows lean further the higher they are above their own ground."""
    a, out = np.asarray(im), np.zeros_like(np.asarray(im))
    h = a.shape[0]
    for y in range(h):
        row_height = (h - 2 - y) % 6 / 6 + (1 if y < h * 0.45 else 0)
        s = int(round(reach * np.sin(frame / 4 * 2 * np.pi + y * 0.35) * min(1, row_height + 0.25)))
        out[y] = np.roll(a[y], s, axis=0)
    return Image.fromarray(out)


# ---- small meadow plants, scattered by the game ----
MEADOW = {
    "daisy": ("d", "#fffdf4", "#f6c23c"), "cornflower": ("d", "#5f7fe6", "#3a4fa8"),
    "clover": ("b", "#e58ab0", "#f7c0d4"), "buttercup": ("b", "#f7d53e", "#ffee90"),
    "lupin": ("s", "#7a62c8", "#b59aec"), "lupinpink": ("s", "#d8609a", "#f4a8c8"),
    "bluebell": ("b", "#7f8fe6", "#b9c4f6"), "wildrose": ("d", "#f08aa4", "#fff0c0"),
    "cowslip": ("s", "#f2c83c", "#fff0a0"), "heather": ("s", "#a0508c", "#d890c0"),
    "anemone": ("d", "#ffffff", "#e6e070"),
}


def meadow_plant(shape, a, b, G, tall, seed):
    r = np.random.default_rng(seed)
    c, x = Cv(9, 14), 4
    h = tall
    for j in range(h):
        c.r(x, 13 - j, 1, 1, G[1 if j < h - 2 else 2])
    c.r(x - 1, 12, 1, 1, G[3]).r(x + 1, 13, 1, 1, G[1]).r(x + 2, 12, 1, 1, G[3])
    y = 13 - h
    if shape == "d":
        for dx, dy in ((0, -1), (-1, 0), (1, 0), (0, 1)):
            c.r(x + dx, y + dy, 1, 1, a)
        c.r(x, y, 1, 1, b)
    elif shape == "s":
        for q in range(5):
            c.r(x, y - q, 1, 1, a if q % 2 else b)
        c.r(x - 1, y, 1, 1, a).r(x + 1, y, 1, 1, b).r(x + 1, y - 2, 1, 1, a).r(x - 1, y - 1, 1, 1, b)
    else:
        c.r(x, y, 1, 1, a).r(x + 1, y, 1, 1, b).r(x, y - 1, 1, 1, a)
        if r.random() < 0.5:
            c.r(x - 1, y - 1, 1, 1, b)
    return c.im(None)


def tuft(G, seed):
    r, c = np.random.default_rng(seed), Cv(13, 11)
    for i in range(5 + seed % 3):
        lean = i - (4 + seed % 3) / 2
        h = int(r.integers(5, 9) - abs(lean) * 1.3)
        for q in range(max(2, h)):
            c.r(6 + round(lean * (0.7 + q * q * 0.045)), 10 - q, 1, 1, G[1 if q < 2 else 2 if q < h - 2 else 4])
    return c.im(None)


def leaves(seed):
    r, c = np.random.default_rng(seed), Cv(18, 10)
    for _ in range(11):
        x, y = r.integers(0, 16), r.integers(0, 9)
        q = ("#d8703a", "#e8a83c", "#b8482e", "#f0c858", "#96582c")[r.integers(5)]
        c.r(x, y, 2, 1, q).r(x + 1, y + 1, 1, 1, H(q) * 0.75)
    return c.im(None)


def build():
    at = Atlas("ground")
    os.makedirs(OUT, exist_ok=True)
    for season in SEASONS:
        im, scene = meadow(season)
        im.save(os.path.join(OUT, f"ground.{season}.png"), optimize=True)
        end = "" if season == "summer" else "." + season
        at.tile(f"soil.dry{end}", soil(False, season))
        at.tile(f"soil.wet{end}", soil(True, season))
        if season == "summer":
            at.tile("soil.cracked", cracked(soil(False, season)))
        for v in range(4):
            at.add(f"tuft.{v}{end}", tuft(STRAW if season == "winter" else GRASS[season], v))
        if season == "summer":  # places in the lake where the glint animation fits
            r = np.random.default_rng(4)
            ys, xs = np.nonzero(scene.wd < -14)
            at.spots["water"] = [[int(xs[i]), int(ys[i])] for i in r.integers(0, len(ys), 26)]
    for name, (shape, a, b) in MEADOW.items():
        for v in range(3):
            at.add(f"meadow.{name}.{v}", meadow_plant(shape, a, b, GRASS["summer"], (4 if shape == "s" else 2) + v, v))
    for v in range(4):
        at.add(f"leaves.{v}", leaves(v))
    for kind in CROPS:
        for stage in range(5):
            name = f"crop.{kind}.{stage}"
            im = crop(kind, stage, 3)
            foot = (im.width // 2, im.height - 2)
            at.add(name, im, *foot)
            if stage >= 1:
                if stage < 4:
                    at.add(name + ".thirsty", droop(im, 1), *foot)
                at.add(name + ".withered", droop(im, 2), *foot)
                at.add(name + ".nibbled", nibble(im), *foot)
            if stage >= 2:
                for f in range(1, 4):
                    at.add(f"{name}.sway.{f}", sway(im, f), *foot)
                at.anim(f"{name}.sway", [name] + [f"{name}.sway.{f}" for f in range(1, 4)], 260)
    for f in range(5):
        at.add(f"glint.{f}", glint(f))
    at.anim("glint", [f"glint.{f}" for f in range(5)], 180)
    at.save()


if __name__ == "__main__":
    build()
