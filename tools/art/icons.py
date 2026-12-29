"""Menu icons, small effects, weather particles, menu frames and the app icon."""
import os

import numpy as np
from PIL import Image, ImageDraw

from atlas import OUT, Atlas, grade
from kit import FALU, GLASS, STONE, TILE, WHT, Cv, bay, pantile, planks, tone
from sprites import BLK, BRN, CREAM, GOLD, OR, PINK, SKIN, TAN, WHITE, WOOD, H, Sp, ramp

PLUM = "#3b2636"
RED = ramp("#5a1a2a", "#8c2a30", "#b83f36", "#d96a50", "#f2a988")
GREEN = ramp("#24483a", "#357345", "#55994a", "#86bd54", "#c3dc7c")
BLUE = ramp("#1f3a55", "#34597f", "#5486ab", "#8ab7cc", "#cfe6ea")
STEEL = ramp("#4a4c60", "#6e7488", "#979fae", "#c3c9cf", "#eef0ea")
SAND = ramp("#8a6a52", "#b8926a", "#dcc199", "#f1e0bd", "#fffaea")  # paper and cloth
EGG = ramp("#7a4230", "#a5653f", "#c98a5a", "#e3b07c", "#f6d6ac")
SOIL = ramp("#3f2a2a", "#5b3d32", "#74503c", "#8d6849", "#a5805c")
CARROT = ramp("#8c3f26", "#b95a2a", "#e07f35", "#f4a452", "#ffd08c")
ROSE = ramp("#93405c", "#c0607c", "#e58aa4", "#f7b8c6", "#ffe3e4")
ICE = ramp("#3c6690", "#5f93bd", "#92c1de", "#c6e2f0", "#f4fbfc")


class Ic(Cv):
    """An icon canvas. The outline adds one pixel all round: 22 becomes 24."""

    def __init__(self, w=22, h=22):
        super().__init__(w, h)

    def im(self, line=PLUM):
        """Accepts a ramp colour as outline too; None draws no outline."""
        return super().im(line if line is None or isinstance(line, str) else "#%02x%02x%02x" % tuple(int(v) for v in line))

    # -- shapes: lit on the upper left edge, dark on the lower right edge --
    def fill(self, m, R, rim=True):
        p = np.pad(m, 1)
        t = np.full(m.shape, 2)
        if rim:
            t[m & ~(p[:-2, 1:-1] & p[1:-1, :-2])] = 3
            t[m & ~(p[2:, 1:-1] & p[1:-1, 2:])] = 1
        self.a[m, :3], self.a[m, 3] = np.asarray(R)[t][m], 255
        return self

    def mask(self, draw):
        im = Image.new("1", (self.w, self.h))
        draw(ImageDraw.Draw(im))
        return np.array(im)

    def poly(self, points, R, rim=True):
        return self.fill(self.mask(lambda d: d.polygon(points, fill=1)), R, rim)

    def oval(self, x0, y0, x1, y1, R, rim=True):
        y, x = np.mgrid[0:self.h, 0:self.w]
        a, b = (x1 - x0 + 1) / 2, (y1 - y0 + 1) / 2
        return self.fill(((x - (x0 + x1) / 2) / a) ** 2 + ((y - (y0 + y1) / 2) / b) ** 2 <= 1, R, rim)

    def box(self, x, y, w, h, R):
        m = np.zeros((self.h, self.w), bool)
        m[y:y + h, x:x + w] = True
        return self.fill(m, R)

    def art(self, x, y, rows, key):
        """Hand-placed pixels: one letter per pixel, looked up in key."""
        for j, row in enumerate(rows):
            for i, letter in enumerate(row):
                if letter in key:
                    self.r(x + i, y + j, 1, 1, key[letter])
        return self

    # -- layers --
    def stamp(self, im, x=0, y=0):
        """Lay an outlined picture on top; its outline separates it from what is behind."""
        a = np.asarray(im).astype(np.float32)
        self.t(x - 1, y - 1, a, a[..., 3] > 0)
        return self

    def ball(self, sp, x=0, y=0, inner=2.2):
        """Lay a shaded-ellipsoid sprite on top without its own outline."""
        a, solid = np.asarray(sp.out(inner=inner)), np.asarray(sp.out(line=False))[..., 3] > 0
        self.t(x - 1, y - 1, a.astype(np.float32), solid)
        return self


# ---- parts used in several icons ----
def ear(c, x, y, grains=4, R=GOLD):
    """An upright wheat ear, 4 wide, hanging down from (x, y). Its grains stick out."""
    c.r(x + 1, y, 1, 1, R[4]).r(x + 2, y, 1, 1, R[3])
    for q in range(grains):
        c.r(x, y + 1 + q * 2, 2, 1, R[4]).r(x + 2, y + 1 + q * 2, 2, 1, R[3])
        c.r(x + 1, y + 2 + q * 2, 1, 1, R[3]).r(x + 2, y + 2 + q * 2, 1, 1, R[1])
    return c


def printed_ear(c, x, y, a, b, rows=3):
    """A flat ear, 6 wide, as stamped on coins and bags."""
    c.r(x + 2, y, 2, 2, a).r(x + 3, y + 3, 1, rows * 3 + 2, b)
    for q in range(rows):
        k = y + 2 + q * 3
        c.r(x, k, 2, 2, a).r(x + 1, k + 1, 2, 2, b).r(x + 4, k, 2, 2, a).r(x + 3, k + 1, 2, 2, b)
    return c


def carrot_shape(c, x, y, long=11, wide=8):
    """A carrot pointing down with its leaves on top; (x, y) is the crown's left end."""
    m = x + wide // 2
    for dx, top in ((-4, 4), (3, 4), (-1, 6)):
        c.l(m, y - 1, m + dx, y - top, GREEN[2], 2, 2).r(m + dx, y - top, 2, 1, GREEN[4])
    c.poly([(x + 1, y), (x + wide - 2, y), (x + wide - 1, y + 2), (m, y + long), (m - 1, y + long), (x, y + 2)], CARROT)
    c.r(x + 2, y + 1, 2, 1, CARROT[4])
    for k in (3, 6):
        if k < long - 2:
            c.r(m + (1 if k == 3 else -2), y + k, 2, 1, CARROT[1])
    return c


def bloom(c, x, y, colour, middle="#f6c944"):
    """A 5x5 flower head."""
    q = H(colour)
    c.r(x + 1, y, 3, 5, q).r(x, y + 1, 5, 3, q)
    c.r(x + 1, y, 2, 1, np.minimum(255, q * 1.18)).r(x, y + 1, 1, 2, np.minimum(255, q * 1.18))
    c.r(x + 4, y + 2, 1, 2, q * 0.78).r(x + 2, y + 4, 2, 1, q * 0.78)
    return c.r(x + 2, y + 2, 1, 1, middle)


def pane(c, x, y, w, h):
    """A white window with blue glass."""
    return c.r(x, y, w, h, WHT[3]).r(x + 1, y + 1, w - 2, h - 2, GLASS[1]).r(x + 1, y + 1, 1, h - 2, GLASS[3])


def egg(R, w=6.6, h=8.4):
    s = Sp(22, 22)
    s.e(11, 12, 0, w, h - 1, 6, R, g=1)
    return s.e(11, 10.6, 0, w * 0.84, h, 6, R, g=1)


def golden_egg():
    """The extra egg of a hen with five hearts: golden brown, with a gleam."""
    c = Ic().ball(egg(ramp("#7d4218", "#a9611f", "#d0862f", "#e9aa46", "#fcd680")))
    c.r(7, 8, 2, 3, "#fff3c4").r(8, 7, 2, 1, "#fff3c4")
    return c.r(17, 2, 1, 5, "#fff3c4").r(15, 4, 5, 1, "#fff3c4")


def heart(w, h, R):
    c = Ic(w, h)
    y, x = np.mgrid[0:h, 0:w]
    u, v = (x + 0.5 - w / 2) / (w / 2) * 1.16, 1.2 - (y + 0.5) / h * 2.22
    return c.fill((u * u + v * v - 1) ** 3 - u * u * v ** 3 <= 0, R)


# ---- crops and food ----
def wheat():
    c = Ic()
    for x0, x1 in ((3, 9), (6, 10), (9, 11), (12, 11), (15, 12), (18, 13)):  # cut stalks
        c.l(x1, 14, x0, 21, GOLD[1 if x0 % 2 else 2], 1).l(x1 - 1, 14, x0 - 1, 21, GOLD[3], 1)
    for x0, x1 in ((2, 8), (6, 9), (10, 10), (14, 12), (18, 13)):  # upper stalks
        c.l(x0, 9, x1, 14, GOLD[3], 2).l(x0 + 1, 9, x1 + 1, 14, GOLD[1])
    for x, y in ((4, 2), (13, 2), (0, 5), (18, 5), (9, 0)):
        c.stamp(ear(Ic(4, 9), 0, 0).im(), x, y)
    return c.box(7, 14, 8, 2, RED).r(14, 16, 2, 3, RED[2]).r(12, 16, 1, 2, RED[1])


def carrot():
    return carrot_shape(Ic(), 5, 7, 14, 12)


def apple():
    c = Ic().oval(2, 6, 14, 20, RED).oval(7, 6, 19, 20, RED).oval(4, 7, 17, 19, RED[[2, 2, 2, 2, 2]], False)
    c.r(14, 9, 4, 8, RED[1]).r(12, 17, 5, 2, RED[1]).r(4, 9, 3, 5, RED[3]).r(5, 9, 2, 2, RED[4])
    c.r(9, 6, 4, 1, RED[0]).l(11, 6, 12, 1, SOIL[2], 1)
    return c.poly([(13, 4), (16, 1), (20, 1), (18, 4), (15, 5)], GREEN)


def flower():
    c = Ic()
    for x in (6, 10, 14):
        c.l(x, 9, 11, 16, GREEN[1], 2)
    c.poly([(2, 10), (19, 10), (12, 17), (9, 17)], GREEN)
    c.poly([(4, 13), (17, 13), (12, 21), (9, 21)], SAND)
    c.l(6, 14, 10, 20, SAND[1]).l(16, 14, 13, 18, SAND[1]).r(8, 17, 6, 1, RED[2])
    for x, y, colour, mid in ((0, 5, "#5f7fe6", "#f4f0ea"), (16, 5, "#f6c944", "#a05a2c"), (4, 0, "#fffaf0", "#f6c23c"),
                              (12, 0, "#e8566a", "#ffe9a0"), (8, 5, "#ef8fb0", "#f6c944")):
        c.stamp(bloom(Ic(5, 5), 0, 0, colour, mid).im(), x + 1 if x == 0 else x, y)
    return c


def coin_face(c, x0, y0, x1, y1):
    c.oval(x0, y0, x1, y1, GOLD)
    return c.oval(x0 + 2, y0 + 2, x1 - 2, y1 - 2, GOLD[[4, 3, 3, 1, 1]])


def coin():
    c = coin_face(Ic(), 1, 1, 20, 20)
    return printed_ear(c, 8, 4, GOLD[1], GOLD[0]).r(4, 5, 1, 3, GOLD[4]).r(5, 4, 2, 1, GOLD[4])


def flat_coin():
    c = Ic(11, 7)
    c.oval(0, 2, 10, 6, GOLD[[0, 1, 1, 2, 3]]).r(0, 3, 11, 2, GOLD[1])
    c.oval(0, 0, 10, 4, GOLD).r(3, 2, 5, 1, GOLD[1])
    for x in (2, 5, 8):
        c.r(x, 5, 1, 1, GOLD[3])
    return c.im()


def coins():
    c = Ic()
    for x, y in ((0, 15), (11, 15), (0, 11), (11, 12), (0, 7), (6, 14), (11, 9), (0, 3)):
        c.stamp(flat_coin(), x, y)
    return c


def plot():
    c = Ic()
    y, x = np.mgrid[0:22, 0:22]
    c.t(0, 0, tone(SOIL, np.array([3, 2, 2, 1, 1, 0, 2])[y % 7] + bay(22, 22) * 0.7))
    c.r(0, 0, 22, 1, GREEN[3]).r(0, 0, 1, 22, GREEN[3]).r(21, 0, 1, 22, GREEN[2]).r(0, 21, 22, 1, GREEN[2])
    for row in range(3):
        for i in range(3):
            c.art(2 + i * 6 + (row % 2), 2 + row * 6, ("44.44", "34443", ".333.", "..2.."),
                  {"4": GREEN[4], "3": GREEN[3], "2": GREEN[1]})
    return c


def milk():
    c = Ic()
    MILK = WHITE[[1, 2, 3, 4, 4]]
    c.box(7, 0, 8, 3, BLUE).box(8, 4, 6, 3, ICE[[1, 2, 3, 4, 4]])
    c.poly([(8, 6), (13, 6), (17, 11), (17, 21), (4, 21), (4, 11)], ICE[[0, 1, 3, 4, 4]])
    c.poly([(7, 10), (14, 10), (15, 12), (15, 20), (6, 20), (6, 12)], MILK)
    return c.r(6, 12, 2, 7, "#ffffff").r(5, 9, 1, 11, ICE[4]).r(14, 12, 1, 8, ICE[3])


def flour():
    """A tied sack with a wheat ear on it and some flour spilled in front."""
    c = Ic()
    c.poly([(5, 0), (16, 0), (13, 5), (8, 5)], SAND).l(9, 1, 10, 4, SAND[1]).l(13, 1, 12, 4, SAND[1])
    c.poly([(8, 6), (13, 6), (18, 9), (20, 14), (19, 21), (2, 21), (1, 14), (3, 9)], SAND)
    c.box(7, 4, 8, 2, RED)
    printed_ear(c, 8, 8, GOLD[1], GOLD[0], 2).r(5, 10, 1, 5, SAND[4]).r(4, 12, 1, 4, SAND[4])
    q = Ic(14, 6).oval(0, 2, 13, 9, WHITE[[1, 2, 3, 4, 4]]).oval(4, 0, 10, 6, WHITE[[2, 3, 4, 4, 4]], False)
    return c.stamp(q.im(), 9, 16)


def bread():
    s = Sp(22, 22)
    R = ramp("#6e3a22", "#9c5a2c", "#c98440", "#e6ae62", "#f7d596")
    s.e(11, 12.4, 0, 10.8, 7.6, 7, R)
    c = Ic().ball(s)
    for x in (5, 10, 15):
        c.l(x + 1, 7, x - 1, 13, R[4], 2).l(x + 3, 7, x + 1, 13, R[1])
    return c


def cake(side, top, low):
    """A round cake on a blue plate, with one slice cut out."""
    c = Ic()
    c.oval(0, 14, 21, 21, BLUE[[1, 2, 3, 4, 4]]).oval(3, 14, 18, 19, BLUE[[1, 2, 2, 3, 3]], False)
    c.oval(2, 10, 19, 18, side).r(2, 9, 18, 5, side[2]).r(2, 9, 3, 5, side[3]).r(16, 9, 4, 5, side[1])
    c.r(2, 11, 18, 1, low)
    c.oval(2, 4, 19, 13, top)
    return c


def carrotcake():
    c = cake(ramp("#6e3a22", "#94502a", "#b96e38", "#d28d52", "#e8b27a"), WHITE[[2, 3, 4, 4, 4]], "#fff0d8")
    for x, y in ((5, 8), (10, 6), (15, 8), (10, 10)):  # small carrots of marzipan
        c.r(x - 1, y, 3, 2, CARROT[2]).r(x - 1, y, 2, 1, CARROT[3]).r(x + 2, y - 1, 1, 1, "#5a994d")
    return c


def applecake():
    c = cake(ramp("#7a4422", "#a4682e", "#cf9446", "#e8b868", "#f6d796"), GOLD[[1, 2, 3, 3, 4]], "#e8b868")
    for x, y in ((4, 8), (8, 6), (12, 6), (15, 8), (6, 10), (11, 10)):  # slices of apple
        c.r(x, y, 3, 2, "#fbe8b0").r(x, y, 3, 1, RED[2])
    return c


def cinnamonbun():
    """A bun with cinnamon going round and round, and pearl sugar."""
    c, D = Ic(), ramp("#7a4422", "#a4682e", "#cf9446", "#e8b868", "#f6d796")
    c.oval(0, 3, 21, 21, D)
    for i in range(150):
        a, r = i * 0.105, 8.2 - i * 0.052
        c.r(round(10 + np.cos(a) * r), round(11.4 + np.sin(a) * r * 0.86), 1 if i % 3 else 2, 1, "#6f3a22")
    for x, y in ((5, 6), (10, 4), (15, 7), (17, 12), (13, 10), (8, 9), (4, 13), (9, 14), (14, 16), (8, 18)):
        c.r(x, y, 2, 1, "#ffffff").r(x, y + 1, 1, 1, "#f1e4d0")
    return c


def pail():
    c = Ic()
    c.oval(3, 0, 18, 17, ICE[[0, 0, 1, 1, 2]])
    c.a[Ic().oval(5, 2, 16, 17, ICE).a[..., 3] > 0] = 0
    c.poly([(1, 9), (20, 9), (17, 21), (4, 21)], STEEL).r(4, 17, 13, 1, STEEL[1])
    return c.oval(1, 6, 20, 12, STEEL[[1, 2, 3, 4, 4]]).oval(3, 7, 18, 11, WHITE[[2, 3, 4, 4, 4]], False)


def butter():
    c = Ic()
    Y = ramp("#a8762c", "#d9a93e", "#f6d566", "#fce994", "#fff8cc")
    c.oval(0, 14, 21, 20, BLUE[[1, 2, 3, 4, 4]]).oval(3, 14, 18, 18, BLUE[[1, 2, 2, 3, 3]], False)
    c.poly([(3, 9), (7, 5), (18, 5), (14, 9)], Y[[2, 3, 3, 4, 4]])
    c.box(3, 9, 12, 7, Y).poly([(15, 9), (18, 6), (18, 13), (15, 15)], Y[[0, 1, 1, 1, 1]])
    c.stamp(Ic(4, 8).poly([(0, 1), (3, 0), (3, 6), (0, 7)], Y[[1, 2, 3, 4, 4]]).im(), 0, 9)
    return c


def pancakes():
    c = Ic()
    c.oval(0, 15, 21, 21, STEEL[[1, 2, 4, 4, 4]])
    for y in (13, 10, 7):
        c.oval(2, y, 19, y + 6, OR[[0, 0, 1, 2, 2]]).oval(2, y - 1, 19, y + 4, GOLD[[2, 2, 3, 4, 4]])
    c.oval(5, 6, 16, 10, RED).r(14, 10, 2, 3, RED[2]).r(6, 9, 2, 3, RED[2]).r(14, 12, 1, 2, RED[2])  # jam
    c.oval(7, 2, 14, 8, WHITE[[1, 2, 3, 4, 4]]).oval(8, 0, 12, 4, WHITE[[2, 3, 4, 4, 4]], False).r(9, 1, 2, 1, "#ffffff").r(11, 5, 3, 1, WHITE[2])  # cream
    return c


# ---- animals ----
def hen_icon():
    s = Sp(22, 22)
    W = ramp("#8a5a4a", "#c98a5a", "#e8b57c", "#f8d8a6", "#fff0cc")
    s.e(4, 8, 0, 3, 6, 2, BRN, rot=-28).e(10, 12.6, 0, 8.2, 6, 5, OR, g=1)
    s.cap([(14, 11, 1, 3.6), (15.6, 5.8, 1, 2.9)], OR, g=1).e(8.8, 12, 5, 4.6, 3.2, 2, W)
    c = Ic()
    for x in (9, 13):
        c.r(x, 18, 1, 3, CARROT[2]).r(x, 20, 3, 1, CARROT[2])
    c.ball(s)
    c.r(13, 1, 2, 3, RED[2]).r(15, 0, 2, 3, RED[3]).r(17, 1, 1, 2, RED[2])
    c.r(19, 5, 3, 1, GOLD[3]).r(19, 6, 2, 1, GOLD[2]).r(18, 7, 2, 4, RED[2]).r(16, 5, 2, 2, PLUM).r(16, 5, 1, 1, "#ffffff")
    return c


def cow():
    s = Sp(22, 22)
    for k in (-1, 1):
        s.e(11 + k * 8, 7.6, 0, 3.6, 2.2, 2, BRN, rot=k * 22)
    s.e(11, 8.6, 1, 6.6, 7.4, 5, BRN, g=1).e(11, 12, 1.4, 5.6, 6, 5, BRN, g=1)
    s.e(11, 7, 5, 2.4, 7, 2.4, WHITE, g=1).e(11, 16.6, 3, 6.6, 4.6, 5, PINK, g=2, lift=0.08)
    c = Ic()
    for x, k in ((5, 1), (15, -1)):
        c.r(x, 0, 1 if k > 0 else 2, 2, TAN[4]).r(x + (k < 0) * -1, 2, 3, 1, TAN[3]).r(x, 3, 2, 1, TAN[2])
    c.ball(s, inner=3)
    c.r(6, 8, 2, 3, PLUM).r(14, 8, 2, 3, PLUM).r(6, 8, 1, 1, "#ffffff").r(14, 8, 1, 1, "#ffffff")
    return c.r(8, 16, 1, 2, PINK[0]).r(13, 16, 1, 2, PINK[0])


# ---- buildings ----
def cottage_wall(c, x, y, w, h):
    c.t(x, y, planks(w, h, FALU, 4, 1, 2))
    for q in (x, x + w - 2):
        c.r(q, y, 2, h, WHT[3]).r(q + 1, y, 1, h, WHT[2])
    return c


def tiles(c, x, y, w, h, seed=0):
    c.t(x, y, pantile(w, h, TILE, seed, 4, 4))
    c.r(x, y, w, 1, TILE[5]).r(x, y, 1, h, WHT[3]).r(x + w - 1, y, 1, h, WHT[2])
    return c.r(x, y + h - 1, w, 1, WHT[3]).r(x, y + h, w, 1, PLUM)


def house():
    c = Ic()
    c.box(4, 1, 4, 6, RED[[0, 0, 1, 2, 3]]).r(3, 0, 6, 1, STONE[2])
    tiles(c, 0, 4, 22, 8)
    cottage_wall(c, 1, 13, 20, 8).r(1, 21, 20, 1, STONE[3])
    c.r(9, 14, 5, 7, WHT[3]).r(10, 15, 3, 6, BLUE[1]).r(10, 15, 1, 6, BLUE[2])
    pane(c, 4, 14, 4, 5)
    return pane(c, 15, 14, 4, 5)


def henhouse():
    c = Ic()
    for x in (3, 17):
        c.box(x, 17, 2, 5, WOOD)
    c.poly([(3, 7), (11, 1), (18, 7), (18, 17), (3, 17)], FALU[1:])  # gable
    for x in (6, 10, 14):
        c.r(x, 6, 1, 11, FALU[1])
    c.r(3, 9, 1, 9, WHT[3]).r(18, 9, 1, 9, WHT[2])
    for k in (0, 1):
        c.l(10, k, 0, 8 + k, TILE[4 - k]).l(11, k, 21, 8 + k, TILE[3 - k])
    c.l(10, 2, 2, 8, WHT[4]).l(11, 2, 19, 8, WHT[3])
    c.oval(7, 7, 14, 14, WHT[[1, 2, 3, 3, 4]]).r(7, 11, 8, 6, WHT[3])  # the hatch
    c.oval(8, 8, 13, 13, BLK, False).r(8, 11, 6, 6, BLK[2])
    c.art(9, 10, ("..rr.", ".www.", ".wpwo", "wwwr.", "wwww.", "wwww."), {"r": RED[3], "w": WHITE[3], "p": PLUM, "o": GOLD[2]})
    c.r(8, 15, 6, 2, GOLD[3]).r(9, 16, 2, 1, GOLD[2])
    c.poly([(8, 17), (13, 17), (16, 21), (9, 21)], TAN)  # ladder
    return c.r(9, 18, 5, 1, WOOD[1]).r(10, 20, 6, 1, WOOD[1])


def barn():
    c = Ic()
    c.poly([(2, 8), (5, 3), (11, 0), (16, 3), (19, 8), (19, 21), (2, 21)], FALU[1:])
    for x in range(5, 19, 4):
        c.r(x, 4, 1, 17, FALU[1])
    for k in (0, 1):  # brown roof edge above a white board
        for (x0, y0), (x1, y1) in (((0, 9), (4, 3)), ((4, 3), (10, 0))):
            for left in (True, False):
                a, b = (x0, x1) if left else (21 - x0, 21 - x1)
                c.l(a, y0 + k * 2, b, y1 + k * 2, WHT[3] if k else H("#8c6e60"), 1, 1 if k else 2)
    c.r(9, 5, 4, 4, WHT[3]).r(10, 6, 2, 2, GOLD[3])
    c.r(2, 11, 1, 10, WHT[3]).r(19, 11, 1, 10, WHT[2])
    c.r(5, 11, 12, 10, WHT[3])
    for x in (6, 11):  # doors with a white cross
        c.r(x, 12, 5, 9, FALU[2])
        c.l(x, 12, x + 4, 20, WHT[3]).l(x + 4, 12, x, 20, WHT[3])
    return c.r(11, 11, 1, 10, WHT[3]).r(10, 11, 1, 10, WHT[2])


def awning(c, x, y, w):
    """A striped cloth roof with a scalloped edge."""
    for i in range(w):
        red = i // 3 % 2 == 0
        R = RED if red else SAND
        c.r(x + i, y + 1, 1, 6, R[2 if red else 3]).r(x + i, y, 1, 1, R[4]).r(x + i, y + 5, 1, 1, R[1 if red else 2])
        if i % 3 == 1:
            c.r(x + i, y + 7, 1, 1, R[1 if red else 2])
    return c


def stall():
    c = Ic()
    c.r(2, 7, 18, 7, H("#6b4a45")).r(1, 6, 2, 16, WOOD[3]).r(19, 6, 2, 16, WOOD[2])
    awning(c, 0, 0, 21).r(21, 1, 1, 6, RED[1])
    for x, R in ((3, CARROT), (8, RED), (13, GREEN)):  # produce
        c.oval(x, 10, x + 4, 14, R).oval(x + 2, 9, x + 5, 13, R)
    c.box(0, 14, 22, 2, WOOD[[0, 2, 3, 4, 4]]).r(1, 16, 20, 1, WOOD[0])
    c.box(1, 17, 20, 5, WOOD[[0, 1, 2, 3, 4]])
    for x in (6, 11, 16):
        c.r(x, 17, 1, 5, WOOD[0])
    return c


def market():
    """The stall's roof with a big coin: here you sell."""
    c = Ic()
    c.r(2, 7, 18, 9, H("#6b4a45")).r(1, 6, 2, 16, WOOD[3]).r(19, 6, 2, 16, WOOD[2])
    c.box(1, 16, 20, 6, WOOD[[0, 1, 2, 3, 4]])
    awning(c, 0, 0, 21).r(21, 1, 1, 6, RED[1])
    q = coin_face(Ic(13, 13), 0, 0, 12, 12).r(6, 3, 1, 7, GOLD[0])
    for y in (4, 6, 8):
        q.r(4, y, 2, 1, GOLD[1]).r(7, y, 2, 1, GOLD[1])
    return c.stamp(q.im(), 5, 8)


def mill():
    c = Ic()
    c.poly([(8, 8), (13, 8), (16, 20), (5, 20)], FALU[1:]).r(4, 20, 14, 2, STONE[3]).r(4, 21, 14, 1, STONE[1])
    c.poly([(7, 8), (11, 3), (14, 8)], WOOD[[0, 1, 2, 3, 4]])
    c.r(9, 16, 4, 4, WHT[3]).r(10, 17, 2, 3, WOOD[0])
    for dx, dy in ((1, -1), (1, 1), (-1, 1), (-1, -1)):  # sails: a pole with a cloth on one side
        s = Ic()
        for q in range(2, 11):
            x, y = 10 + dx * q + (dx > 0), 8 + dy * q
            if q > 3:
                s.r(x - dy, y + dx, 1, 1, SAND[3])
                s.r(x - dy * 2, y + dx * 1, 1, 1, SAND[4]).r(x - dy, y + dx * 2, 1, 1, SAND[2])
            s.r(x, y, 1, 1, WOOD[1]).r(x + dx, y, 1, 1, WOOD[3])
        c.t(0, 0, s.a, s.a[..., 3] > 0)
    return c.oval(9, 7, 12, 10, GOLD)


def wool():
    """A ball of yarn-to-be: a fat fleece with a loose end."""
    s, W = Sp(22, 22), ramp("#8c7f8e", "#b7aaa8", "#dccfbd", "#f3ead6", "#fffaf0")
    s.e(11, 11.5, 0, 9, 7.6, 7, W, g=1)
    for i in range(15):
        a, q = i * 2.4, np.sqrt((i + 0.5) / 15)
        s.e(11 + np.cos(a) * q * 7.4, 11 + np.sin(a) * q * 6, 5 * (1 - q * q), 3.4, 3.2, 3, W, g=10 + i)
    return Ic().ball(s)


def shears():
    """Old sheep shears: two blades and a bow of steel."""
    c = Ic()
    c.oval(0, 11, 10, 21, STEEL)
    c.a[Ic().oval(3, 14, 7, 18, STEEL).a[..., 3] > 0] = 0
    c.a[(np.mgrid[0:22, 0:22][0] < 15) & (np.mgrid[0:22, 0:22][1] > 5)] = 0
    c.poly([(1, 13), (4, 12), (14, 0), (17, 1), (16, 4), (5, 15)], STEEL)
    c.poly([(7, 20), (8, 17), (19, 5), (21, 8), (20, 10), (10, 21)], STEEL)
    return c.l(2, 14, 6, 10, RED[2], 2, 2).l(8, 19, 12, 15, RED[2], 2, 2)


def sheep():
    s, W = Sp(22, 22), ramp("#8c7f8e", "#b7aaa8", "#dccfbd", "#f3ead6", "#fffaf0")
    for i in range(12):
        a = i * 6.283 / 12
        s.e(11 + np.cos(a) * 7, 10 + np.sin(a) * 6.4, 0, 3.6, 3.4, 3, W, g=1 + i)
    for k in (-1, 1):
        s.e(11 + k * 6.4, 10, 5, 3, 1.5, 1.4, BLK, rot=k * 20)
    s.e(11, 12.4, 5, 4.6, 6.8, 4, BLK, g=50).e(8.6, 5.6, 7, 2.8, 2.2, 2.4, W, g=60).e(12.8, 5.2, 7, 3, 2.4, 2.4, W, g=61)
    c = Ic().ball(s, inner=3)
    for x in (8, 13):
        c.r(x, 10, 2, 2, GOLD[4]).r(x, 11, 1, 1, PLUM)
    return c.r(9, 16, 1, 1, PINK[1]).r(12, 16, 1, 1, PINK[1])


# ---- tools and things ----
def seed_bag(top, draw):
    c = Ic()
    c.box(3, 4, 16, 18, SAND)
    c.box(3, 0, 16, 5, top).r(3, 4, 16, 1, top[0])
    for x in range(4, 18, 3):  # stitched fold
        c.r(x, 2, 2, 1, top[4])
    return c.stamp(draw.im(None), 5, 6)


def seeds_wheat():
    q = Ic(12, 15)
    q.l(6, 14, 1, 9, GOLD[1], 1, 2).l(6, 14, 11, 9, GOLD[1], 1, 2)  # leaves
    return seed_bag(GOLD[[0, 1, 2, 3, 4]], printed_ear(q, 3, 0, GOLD[2], GOLD[1]))


def seeds_carrot():
    return seed_bag(CARROT, carrot_shape(Ic(12, 15), 2, 6, 8, 8))


def seeds_flower():
    q = Ic(12, 15)
    q.r(5, 8, 2, 7, GREEN[1]).oval(1, 10, 4, 12, GREEN).oval(7, 9, 10, 11, GREEN)
    for x, y in ((3, 0), (3, 5), (0, 1), (6, 1), (0, 4), (6, 4)):
        q.oval(x, y, x + 4, y + 4, ROSE)
    return seed_bag(ROSE, q.oval(4, 3, 7, 6, GOLD))


def basket():
    c = Ic()
    c.oval(3, 0, 18, 19, WOOD[[1, 2, 3, 4, 4]])
    hole = Ic().oval(5, 2, 16, 19, WOOD).a[..., 3] > 0
    c.a[hole] = 0
    for x, R in ((3, CREAM), (12, EGG)):
        c.stamp(Ic(7, 8).oval(0, 0, 6, 8, R[[1, 2, 3, 4, 4]]).im(), x, 6)
    m = c.mask(lambda d: d.polygon([(1, 12), (20, 12), (17, 21), (4, 21)], fill=1))
    y, x = np.mgrid[0:22, 0:22]
    weave = 2.4 + np.where((x // 3 + y // 2) % 2, 0.8, -0.7) - (x > 15) * 0.8 - (y % 2) * 0.4
    c.t(0, 0, tone(TAN, weave), m)
    return c.box(0, 11, 22, 2, TAN)


def water():
    c = Ic()
    c.l(6, 14, 1, 8, BLUE[2], 3, 3).l(6, 14, 2, 8, BLUE[3], 1, 1)  # spout
    c.poly([(0, 8), (4, 4), (5, 5), (1, 9)], BLUE)
    c.oval(8, 1, 20, 14, BLUE)  # handle
    c.a[Ic().oval(10, 3, 18, 14, BLUE).a[..., 3] > 0] = 0
    c.poly([(7, 10), (17, 10), (18, 20), (6, 20)], BLUE).oval(7, 8, 17, 11, BLUE[[0, 1, 1, 3, 3]])
    c.r(8, 12, 2, 6, BLUE[4]).r(6, 18, 13, 1, BLUE[1])
    for x, y in ((0, 12), (2, 15), (0, 18)):
        c.r(x, y, 1, 2, ICE[1])
    return c


def ladybird():
    c = Ic()
    c.oval(5, 1, 16, 9, BLK).l(6, 3, 3, 0, BLK[2], 1, 1).l(15, 3, 18, 0, BLK[2], 1, 1).r(7, 4, 2, 2, SAND[4]).r(13, 4, 2, 2, SAND[4])
    c.oval(2, 5, 19, 21, RED).r(10, 6, 2, 15, BLK[1])
    for x, y in ((5, 9), (14, 9), (4, 14), (15, 14), (7, 17), (12, 17)):
        c.r(x, y, 3, 3, BLK[1])
    return c.r(6, 7, 3, 1, RED[4])


def hammer():
    c = Ic()
    c.l(6, 20, 14, 7, WOOD[1], 3, 3).l(6, 19, 13, 7, WOOD[3], 2, 2)
    return c.poly([(5, 3), (9, 1), (19, 8), (17, 12), (13, 11), (8, 6), (4, 8)], STEEL)


def small_ladybird(f):
    c = Cv(9, 7)
    c.r(2, 2, 5, 4, RED[2]).r(3, 1, 3, 5, RED[2]).r(3, 2, 1, 1, BLK[1]).r(5, 4, 1, 1, BLK[1]).r(5, 2, 1, 1, RED[4]).r(7, 3, 1, 2, BLK[1])
    if f:  # the wings
        c.r(1, 0, 3, 2, ICE[4]).r(5, 0, 2, 1, ICE[3])
    return c.im()


def pests(f):
    """Aphids in small groups all over a field. The anchor is that of the crops."""
    c, r = Cv(48, 48), np.random.default_rng(5)
    for i in range(17):
        x, y = int(r.integers(3, 43)), int(r.integers(4, 44))
        for j, (dx, dy) in enumerate(((0, 0), (3, 1), (1, 3))):
            s = (f + i + j) % 2
            c.r(x + dx + s, y + dy, 2, 2, "#2f2436").r(x + dx + s, y + dy, 1, 1, "#d9f07c")
    return c.im(None)


def hole():
    """What the storm has done to a roof: dark inside, with broken battens and tiles round the edge."""
    c = Ic(28, 18)
    c.poly([(3, 3), (9, 1), (15, 3), (22, 1), (26, 6), (24, 12), (26, 15), (17, 17), (11, 15), (4, 16), (1, 10)], ramp("#120d16", "#1a131f", "#241a28", "#33242e", "#4a3338"))
    c.l(3, 7, 25, 6, WOOD[2], 2, 2).l(2, 13, 14, 12, WOOD[2], 2, 2).l(9, 1, 8, 16, WOOD[1], 2, 2).l(19, 2, 20, 9, WOOD[1], 2, 2)
    for x, y in ((0, 4), (5, 0), (17, 0), (23, 11), (2, 14), (19, 14)):
        c.r(x, y, 5, 3, CARROT[2]).r(x, y, 5, 1, CARROT[3]).r(x + 4, y + 1, 1, 2, CARROT[0])
    return c.im()


def fallen_tiles():
    c = Ic(30, 10)
    for x, y in ((0, 5), (7, 2), (15, 6), (23, 4)):
        c.r(x, y, 6, 3, CARROT[2]).r(x, y, 6, 1, CARROT[4]).r(x, y + 3, 6, 1, CARROT[0])
    return c.l(3, 8, 18, 4, WOOD[3], 1, 2).im()


def loose_board():
    """A dark gap at the foot of a wall. One board hangs by its nail, and there is a tuft of fox hair on it."""
    c = Ic(22, 16)
    c.r(3, 2, 14, 11, "#17111a").r(3, 2, 14, 1, "#3a1a1e").r(5, 4, 1, 9, "#2a1c26")
    c.poly([(9, 1), (14, 0), (21, 12), (17, 14)], ramp("#4a1620", "#8f2f29", "#a83e30", "#bf5640", "#d4775a"))
    c.r(11, 2, 1, 1, STEEL[4]).r(15, 11, 3, 1, "#f2a255").r(16, 12, 2, 1, "#e07f35")
    return c.im()


def medicine():
    """A brown bottle with a red heart on its label, and a spoon."""
    c = Ic()
    c.box(6, 0, 5, 3, SAND).box(6, 3, 5, 3, EGG).poly([(4, 6), (12, 6), (14, 9), (14, 21), (2, 21), (2, 9)], EGG)
    c.r(4, 9, 1, 3, EGG[4]).r(3, 11, 11, 8, SAND[4]).r(3, 18, 11, 1, SAND[2])
    c.t(5, 12, heart(7, 6, RED).a, heart(7, 6, RED).a[..., 3] > 0)
    return c.oval(16, 2, 20, 8, STEEL).r(18, 9, 1, 12, STEEL[3]).r(19, 9, 1, 12, STEEL[1])


def cabinet():
    """The medicine cabinet on the wall, with one door open."""
    c = Cv(34, 36)
    c.r(1, 2, 32, 33, WOOD[1]).r(2, 3, 30, 31, SAND[4]).r(0, 0, 34, 3, WOOD[3]).r(0, 2, 34, 1, WOOD[1])
    c.r(16, 5, 15, 27, WOOD[1]).r(17, 6, 13, 12, SAND[1]).r(17, 20, 13, 11, SAND[1]).r(16, 18, 15, 2, WOOD[3])
    for x, y, h, R in ((18, 11, 7, EGG), (23, 9, 9, GREEN), (18, 24, 7, BLUE), (24, 26, 5, ROSE)):
        c.r(x, y, 4, h, R[2]).r(x, y, 1, h, R[4]).r(x + 1, y - 2, 2, 2, SAND[3]).r(x, y + 3, 4, 2, SAND[4])
    c.r(3, 5, 12, 27, SAND[3]).r(4, 6, 10, 25, SAND[4]).r(13, 6, 1, 25, SAND[2]).r(12, 18, 2, 3, STEEL[1])
    q = heart(8, 8, RED).a
    c.t(4, 9, q, q[..., 3] > 0)
    return c


def sprinkler(f=0):
    """It stands on the field and turns."""
    c = Cv(16, 20)
    c.l(7, 10, 2, 19, STEEL[1], 1, 1).l(8, 10, 13, 19, STEEL[1], 1, 1).r(7, 6, 2, 13, STEEL[2]).r(7, 6, 1, 13, STEEL[4])
    n = (7, 4, 1, 4)[f]
    c.r(8 - n, 4, 2 * n, 2, RED[2]).r(8 - n, 4, 2 * n, 1, RED[4]).r(6, 3, 4, 4, GOLD[2]).r(6, 3, 2, 2, GOLD[4])
    return c


def sickle():
    c = Ic()
    c.oval(2, 0, 20, 17, STEEL[[1, 1, 3, 4, 4]])
    y, x = np.mgrid[0:22, 0:22]
    c.a[((x - 8.6) / 8.2) ** 2 + ((y - 8.2) / 6.6) ** 2 <= 1] = 0
    c.a[(x < 8) & (y > 7)] = 0
    c.a[(x < 5) & (y > 4)] = 0
    c.r(8, 16, 4, 2, STEEL[1])
    return c.poly([(7, 14), (10, 17), (4, 21), (1, 21), (0, 19)], WOOD[[0, 1, 3, 4, 4]]).r(6, 15, 3, 1, GOLD[2]).r(7, 16, 2, 2, GOLD[2])


def feed():
    c = Ic()
    c.oval(3, 0, 18, 16, STEEL)
    c.a[Ic().oval(4, 1, 17, 16, STEEL).a[..., 3] > 0] = 0
    c.oval(3, 4, 18, 13, GOLD, False)
    r = np.random.default_rng(3)
    for _ in range(26):  # grains
        x, y = r.integers(4, 17), r.integers(5, 11)
        if c.a[y, x, 3]:
            c.r(x, y, 2, 1, GOLD[4]).r(x, y + 1, 2, 1, GOLD[1])
    c.poly([(2, 11), (19, 11), (17, 21), (4, 21)], STEEL).box(1, 9, 20, 3, STEEL)
    return c.r(5, 13, 2, 7, STEEL[4]).r(4, 16, 14, 1, STEEL[1]).r(16, 13, 1, 7, STEEL[1])


def hand():
    """An open hand for stroking, with a little heart."""
    c = Ic()
    for x, y, h in ((5, 5, 9), (8, 3, 11), (11, 3, 11), (14, 5, 9)):  # fingers
        c.stamp(Ic(3, h).box(0, 0, 3, h, SKIN).im(SKIN[0]), x - 1, y)
    c.poly([(0, 10), (2, 9), (6, 13), (6, 17), (4, 17)], SKIN)
    c.poly([(4, 12), (16, 12), (16, 15), (13, 19), (6, 19), (4, 16)], SKIN, False)
    c.r(16, 12, 1, 4, SKIN[1]).r(7, 14, 6, 1, SKIN[1]).r(5, 17, 1, 1, SKIN[1])
    c.box(6, 19, 9, 3, BLUE)
    return c.stamp(Ic(7, 6).art(0, 0, (".33.22.", "3432222", "3322221", ".22221.", "..221..", "...1..."),
                                {k: RED[int(k)] for k in "1234"}).im(), 15, 0)


def storage():
    """A wooden crate filled with the harvest."""
    c = Ic()
    ear(c, 2, 1, 5).r(4, 11, 1, 2, GOLD[1])
    ear(c, 6, 0, 5)
    c.oval(10, 5, 16, 12, RED).r(13, 3, 1, 2, WOOD[1]).r(14, 3, 2, 1, GREEN[3]).r(11, 7, 2, 1, RED[4])
    c.stamp(Ic(6, 8).poly([(1, 2), (4, 2), (5, 4), (4, 7), (1, 7), (0, 4)], CARROT).r(2, 0, 1, 2, GREEN[3]).r(4, 0, 1, 2, GREEN[2]).im(), 16, 4)
    c.r(0, 10, 22, 12, WOOD[0])
    for y in (10, 14, 18):
        c.box(0, y, 22, 3 + (y == 18), WOOD[[0, 2, 3, 4, 4]])
    for x in (1, 18):
        c.box(x, 10, 3, 12, WOOD[[0, 1, 2, 3, 4]]).r(x + 1, 12, 1, 1, STEEL[3]).r(x + 1, 19, 1, 1, STEEL[3])
    return c


def cart():
    c = Ic()
    c.l(17, 13, 21, 17, WOOD[2], 1, 2)  # shaft
    for x, y, R in ((3, 2, RED), (8, 1, CARROT), (12, 2, GREEN), (6, 3, GOLD), (10, 4, RED)):
        c.oval(x, y, x + 5, y + 5, R)
    c.box(0, 6, 19, 8, WOOD[[0, 1, 2, 3, 4]]).r(0, 6, 19, 1, WOOD[4])
    for x in (4, 9, 14):
        c.r(x, 7, 1, 7, WOOD[0])
    for x in (1, 10):  # wheels
        w = Ic(8, 8).oval(0, 0, 7, 7, TAN[[0, 1, 2, 3, 3]]).oval(1, 1, 6, 6, WOOD[[0, 0, 0, 0, 0]], False)
        w.r(3, 1, 2, 6, TAN[2]).r(1, 3, 6, 2, TAN[2]).r(3, 3, 2, 2, GOLD[3])
        c.stamp(w.im(), x, 13)
    return c


def catalogue():
    c = Ic()
    c.box(3, 1, 17, 21, RED[[0, 0, 1, 1, 2]]).box(4, 17, 16, 4, SAND).r(5, 19, 15, 1, SAND[1])  # pages below
    c.box(2, 0, 18, 18, RED).r(2, 0, 3, 21, RED[1]).r(3, 1, 1, 18, RED[2])
    c.r(7, 3, 11, 12, SAND[3]).r(7, 3, 11, 1, SAND[4]).r(7, 14, 11, 1, SAND[1])
    c.poly([(8, 8), (12, 4), (13, 4), (17, 8)], TILE[1:], False).r(9, 9, 8, 5, FALU[3]).r(12, 10, 2, 4, WHT[4])  # a house on the cover
    return c


def lock():
    c = Ic()
    c.oval(5, 0, 16, 16, STEEL)
    c.a[Ic().oval(8, 3, 13, 16, STEEL).a[..., 3] > 0] = 0
    c.box(2, 9, 18, 13, GOLD).r(3, 10, 5, 1, GOLD[4]).r(3, 20, 16, 1, GOLD[1])
    return c.r(9, 12, 4, 4, PLUM).r(10, 15, 2, 4, PLUM)


# ---- signs ----
def check():
    return Ic().poly([(1, 11), (4, 8), (8, 12), (17, 2), (20, 5), (8, 18)], GREEN)


def cross(w=22, thick=3):
    c, e = Ic(w, w), w - 2
    m = c.mask(lambda d: (d.polygon([(1, thick + 1), (thick + 1, 1), (e, e - thick), (e - thick, e)], fill=1),
                          d.polygon([(e, thick + 1), (e - thick, 1), (1, e - thick), (thick + 1, e)], fill=1)))
    return c.fill(m, RED)


def arrow():
    return Ic().poly([(1, 7), (10, 7), (10, 1), (11, 1), (20, 10), (20, 11), (11, 20), (10, 20), (10, 14), (1, 14)], GOLD)


def move():
    c = Ic()

    def draw(d):
        d.rectangle((9, 2, 12, 19), fill=1)
        d.rectangle((2, 9, 19, 12), fill=1)
        for p in ([(10, 0), (11, 0), (14, 3), (7, 3)], [(10, 21), (11, 21), (14, 18), (7, 18)]):
            d.polygon(p, fill=1)
            d.polygon([(y, x) for x, y in p], fill=1)
    return c.fill(c.mask(draw), BLUE)


def plus():
    c = Ic()
    return c.fill(c.mask(lambda d: (d.rectangle((8, 2, 13, 19), fill=1), d.rectangle((2, 8, 19, 13), fill=1))), GREEN)


def settings():
    c = Ic()
    y, x = np.mgrid[0:22, 0:22] - 10.5
    d, a = np.hypot(x, y), np.arctan2(y, x)
    c.fill((d < 8.2) | ((d < 11) & (np.cos(a * 8) > 0.1)), STEEL)
    c.oval(5, 5, 16, 16, STEEL[[4, 3, 2, 1, 1]])
    c.a[d < 3.2] = 0
    return c


def speaker():
    c = Ic()
    c.box(0, 7, 6, 8, WOOD[[0, 1, 3, 4, 4]])
    return c.poly([(5, 7), (10, 2), (11, 2), (11, 19), (10, 19), (5, 14)], GOLD)


def sound():
    c = speaker()
    y, x = np.mgrid[0:22, 0:22]
    d, wedge = np.hypot(x - 9, y - 10.5), np.abs(y - 10.5) < (x - 8) * 1.0
    return c.fill(wedge & (((d > 5.2) & (d < 7.4)) | ((d > 9.8) & (d < 12.2))), BLUE, False)


def sound_off():
    x = Ic(8, 8)
    for k in range(7):
        x.r(k, k, 2, 1, RED[2]).r(6 - k, k, 2, 1, RED[2 + (k < 3)])
    return speaker().stamp(x.im(), 14, 7)


def star():
    c = Ic()
    a = np.arange(10) * np.pi / 5 - np.pi / 2
    r = np.where(np.arange(10) % 2, 5.2, 11.4)
    c.poly([(round(10.5 + np.cos(q) * k), round(11.4 + np.sin(q) * k)) for q, k in zip(a, r)], GOLD)
    return c.r(8, 9, 3, 1, GOLD[4]).r(8, 10, 1, 2, GOLD[4])


def spring():
    c = Ic()
    a = np.arange(5) * 2 * np.pi / 5 - np.pi / 2
    for q in a[[2, 3, 1, 4, 0]]:
        x, y = round(10.5 + np.cos(q) * 6.3 - 4), round(11 + np.sin(q) * 6.3 - 4)
        c.stamp(Ic(9, 9).oval(0, 0, 8, 8, ROSE[[0, 2, 3, 4, 4]]).im(ROSE[0]), x, y)
    c.oval(7, 7, 14, 14, ROSE[[1, 1, 2, 2, 2]], False).oval(8, 8, 13, 13, GOLD)
    im = Ic()
    im.t(0, 0, c.a, c.a[..., 3] > 0)
    return im


def summer():
    c = Ic()
    y, x = np.mgrid[0:22, 0:22] - 10.5
    d, a = np.hypot(x, y), np.arctan2(y, x)
    ray = np.abs((a / (np.pi / 4) + 0.5) % 1 - 0.5) * 2  # 0 at the tip of a ray, 1 between two rays
    c.fill(d < 11.6 - ray * 4.8, CARROT)
    return c.oval(5, 5, 16, 16, GOLD[[1, 2, 3, 4, 4]]).r(8, 7, 3, 1, "#fff8d8").r(7, 8, 1, 3, "#fff8d8")


def autumn():
    c = Ic()
    half = [(10, 0), (8, 4), (5, 2), (5, 7), (0, 6), (2, 10), (0, 12), (5, 15), (4, 17), (10, 17)]
    c.poly(half + [(21 - x, y) for x, y in half[::-1]], CARROT)
    c.r(10, 3, 1, 19, RED[1]).r(11, 17, 1, 5, WOOD[1])
    for k in (-1, 1):
        c.l(10, 14, 10 + k * 7, 8, RED[1]).l(10, 9, 10 + k * 4, 5, RED[1])
    return c


def winter():
    c = Ic()
    for k in range(6):
        a = k * np.pi / 3 - np.pi / 2
        px, py = lambda r, t: 10 + np.cos(t) * r, lambda r, t: 10 + np.sin(t) * r
        c.l(10, 10, px(10, a), py(10, a), ICE[3], 2, 2)
        for side in (-1, 1):  # twigs
            x, y = px(5.4, a), py(5.4, a)
            c.l(x, y, x + np.cos(a + side) * 4, y + np.sin(a + side) * 4, ICE[2], 1, 2)
    return c.oval(8, 8, 13, 13, ICE[[1, 2, 4, 4, 4]])





def centred(c):
    """Place a smaller canvas in the middle of a full icon."""
    out = Ic()
    out.t((22 - c.w) // 2, (22 - c.h) // 2, c.a, c.a[..., 3] > 0)
    return out


ICONS = {
    "wheat": wheat, "carrot": carrot, "flower": flower, "apple": apple,
    "egg": lambda: Ic().ball(egg(CREAM)), "egg.brown": lambda: Ic().ball(egg(EGG)), "egg.golden": golden_egg,
    "coin": coin, "coins": coins, "plot": plot,
    "heart": lambda: centred(heart(20, 18, RED).r(4, 4, 3, 1, RED[4]).r(3, 5, 2, 2, RED[4])),
    "heart.empty": lambda: centred(heart(20, 18, SAND[[1, 2, 3, 3, 4]])),
    "wool": wool, "shears": shears, "sheep": sheep,
    "hen": hen_icon, "cow": cow, "henhouse": henhouse, "barn": barn, "stall": stall, "cart": cart, "house": house, "mill": mill,
    "seeds.wheat": seeds_wheat, "seeds.carrot": seeds_carrot, "seeds.flower": seeds_flower,
    "basket": basket, "water": water, "medicine": medicine, "ladybird": ladybird, "hammer": hammer, "sickle": sickle, "feed": feed, "hand": hand,
    "storage": storage, "market": market, "catalogue": catalogue, "lock": lock,
    "check": check, "cross": cross, "arrow": arrow, "move": move, "plus": plus,
    "settings": settings, "sound": sound, "sound.off": sound_off, "star": star,
    "season.spring": spring, "season.summer": summer, "season.autumn": autumn, "season.winter": winter,
    "milk": milk, "flour": flour, "bread": bread, "carrotcake": carrotcake, "applecake": applecake, "cinnamonbun": cinnamonbun, "pail": pail, "butter": butter, "pancakes": pancakes,
}


# ---- effects ----
def faded(im, alpha):
    a = np.array(im)
    a[..., 3] = a[..., 3] * alpha
    return Image.fromarray(a)


def fx_sparkle(f):
    c, n = Ic(9, 9), (1, 3, 4, 2)[f]
    c.r(4 - n, 4, 2 * n + 1, 1, GOLD[3]).r(4, 4 - n, 1, 2 * n + 1, GOLD[3])
    c.r(3, 3, 3, 3, GOLD[4]).r(4, 4, 1, 1, "#ffffff")
    if f == 3:  # it breaks up into four dots
        c.a[3:6, 3:6] = 0
        for x, y in ((1, 1), (7, 1), (1, 7), (7, 7)):
            c.r(x, y, 1, 1, GOLD[4])
    return c.im(None)


def fx_heart(f):
    c = Ic(11, 22)
    w, h = ((5, 5), (9, 8), (9, 8), (7, 7))[f]
    c.stamp(heart(w, h, RED).r(1 + w // 6, h // 4, 1, 1, RED[4]).im(), (11 - w) // 2 + (0, 0, 1, 0)[f], (15, 10, 5, 1)[f])
    return faded(c.im(None), (1, 1, 0.8, 0.45)[f])


def fx_coin(f):
    w = (8, 6, 4, 2, 4, 6)[f]
    c, x = Ic(8, 8), (8 - w) // 2
    c.oval(x, 0, x + w - 1, 7, GOLD)
    if w > 4:
        c.r(3, 2, 2, 4, GOLD[1]).r(x + 1, 2, 1, 2, GOLD[4])
    return c.im()


def fx_drop(f):
    c = Ic(13, 12)
    if f == 0:
        c.r(6, 3, 1, 2, ICE[3]).r(5, 5, 3, 4, ICE[2]).r(5, 6, 1, 2, ICE[4]).r(7, 7, 1, 2, ICE[1])
    elif f == 1:
        c.r(3, 10, 7, 1, ICE[2]).r(4, 9, 5, 1, ICE[3])
        for x, y in ((3, 7), (6, 5), (9, 7)):
            c.r(x, y, 1, 2, ICE[4])
    else:
        c.r(1, 10, 3, 1, ICE[2]).r(9, 10, 3, 1, ICE[2]).r(4, 11, 5, 1, ICE[3])
        for x, y in ((1, 6), (11, 6), (4, 3), (8, 3)):
            c.r(x, y, 1, 1, ICE[3])
    return c.im(None)


DUST = ramp("#a68763", "#c4a477", "#dabd8f", "#ecdab4", "#f8eed2")


def fx_dust(f):
    c = Ic(18, 11)
    for x, y, r in (((8, 8, 2), (10, 8, 2)), ((6, 7, 3), (11, 7, 3), (9, 6, 2)), ((4, 6, 3), (13, 6, 3), (9, 5, 2)),
                    ((2, 5, 2), (15, 5, 2), (9, 3, 1)))[f]:
        c.oval(x - r, y - r, x + r, y + r, DUST)
    im = c.im(None)
    return faded(im, (1, 0.9, 0.7, 0.4)[f])


def fx_smoke(f):
    """One puff on its way up. It grows, drifts to the right and thins into a dither."""
    c, t = Ic(20, 30), f / 5
    r = 2.4 + t * 2.8
    x, y = 6 + t * 7, 26 - t * 20
    c.oval(x - r, y - r * 0.8, x + r, y + r * 0.8, WHT[[1, 2, 3, 4, 4]])
    if f:
        c.oval(x - r * 1.3, y + 0.5, x + 0.2, y + r * 1.1, WHT[[1, 2, 3, 4, 4]])
    yy, xx = np.mgrid[0:30, 0:20]
    if f >= 4:
        c.a[(xx + yy) % 2 == 0] = 0
    if f == 5:
        c.a[yy % 2 == 0] = 0
    return faded(c.im(None), (0.95, 0.95, 0.9, 0.8, 0.9, 0.9)[f])


def fx_ready(f):
    """A golden arrow that bounces above ripe crops."""
    c = Ic(9, 13)
    q = Ic(9, 9).poly([(3, 0), (5, 0), (5, 4), (8, 4), (4, 8), (0, 4), (3, 4)], GOLD).r(3, 0, 1, 4, GOLD[4])
    c.t(0, (3, 1, 0, 1)[f], q.a, q.a[..., 3] > 0)
    return c.im()


LEAF = (("..oo", ".oyo", "oyo.", "r..."), (".....", "ooyo.", "royor"), ("oo..", "oyo.", ".oyo", "...r"), (".o.", "oyo", "oy.", ".r."))
PETAL = ((".pp", "ppl", "pl."), ("pppl",), ("pp.", "ppl", ".pl"), ("p", "p", "l"))
SNOW = (("w",), (".w.", "www", ".w."), ("w.w.w", ".www.", "wwwww", ".www.", "w.w.w"))


def particle(rows, **key):
    return Ic(max(map(len, rows)), len(rows)).art(0, 0, rows, key).im(None)


# ---- menu frames ----
def panel(fill, light, dark):
    """24x24 nine-slice with 8 pixel corners, as in the approved picture."""
    c = Cv(22, 22)
    c.r(0, 0, 22, 22, PLUM).r(1, 1, 20, 20, fill).r(1, 1, 20, 2, light).r(1, 18, 20, 3, dark)
    a = np.array(c.im())
    a[[0, 0, 1, 1, 0, 0, 1, 1], [0, 1, 0, 1, 22, 23, 22, 23]] = 0  # stepped corners
    a[[22, 22, 23, 23, 22, 22, 23, 23], [0, 1, 0, 1, 22, 23, 22, 23]] = 0
    return a


def panel_wood():
    """A sign board. The middle strips stretch, so all detail lies in the corners and top."""
    a = panel(WOOD[3], WOOD[4], WOOD[1])
    for x, y in ((4, 5), (19, 5), (4, 17), (19, 17)):  # nails
        a[y, x, :3], a[y + 1, x, :3] = STEEL[4], WOOD[0]
    a[4, 2:22, :3] = a[19, 2:22, :3] * 0 + WOOD[2]
    return a


def ungraded(a):
    """Cancel the warm tint, so that a menu frame keeps the exact picture colours."""
    a = a.astype(np.float32)
    a[..., :3] = np.rint(np.clip((a[..., :3] - [5, 2, 0]) / [1.04, 1, 0.93], 0, 255))
    return Image.fromarray(a.astype(np.uint8))


# ---- the app icon ----
def app_icon():
    c, r = Ic(64, 64), np.random.default_rng(6)
    y, x = np.mgrid[0:64, 0:64]
    sky = ramp("#5f9fc4", "#7fb7d2", "#a3cfdd", "#cbe4e2", "#eef2dc")
    c.t(0, 0, tone(sky, y / 36 * 4 + bay(64, 64) * 0.9))
    for x0, y0, w in ((2, 10, 13), (47, 6, 15)):  # clouds
        c.oval(x0, y0, x0 + w, y0 + 5, WHT[[1, 3, 4, 4, 4]], False).oval(x0 + 3, y0 - 3, x0 + w - 4, y0 + 4, WHT[4:5].repeat(5, 0), False)
    wood = 29 + np.sin(x * 0.5) * 1.5 + np.sin(x * 1.3) * 1.5  # the forest edge
    c.t(0, 0, tone(GREEN, 0.6 + bay(64, 64)), y > wood)
    grass = ramp("#3a6b45", "#4f8a48", "#6ba64e", "#8fc05a", "#b9d873")
    c.t(0, 0, tone(grass, 3.4 - (y - 38) / 26 * 1.6 + bay(64, 64)), y > 37 + np.sin(x * 0.11) * 1.2)

    b = Ic(18, 46)  # birch to the left
    b.r(8, 10, 3, 36, WHT[4]).r(10, 10, 1, 36, WHT[2])
    for q in range(20, 45, 5):
        b.r(8 + q % 2, q, 2, 1, PLUM)
    for ox, oy, a in ((8, 7, 6), (4, 14, 4), (13, 13, 4), (8, 18, 6), (4, 21, 3), (13, 21, 4)):
        b.oval(ox - a, oy - a, ox + a, oy + a, GREEN)
    for _ in range(70):
        px, py = r.integers(1, 17), r.integers(1, 25)
        if b.a[py, px, 3]:
            b.r(px, py, 1, 2, GREEN[4 if px + py * 0.6 < 17 else 1])
    c.stamp(b.im(), 2, 5)

    h = Ic(42, 36)  # the red cottage
    h.box(27, 0, 6, 9, RED[[0, 0, 1, 2, 3]]).r(26, 0, 8, 2, WHT[4])
    h.t(0, 6, pantile(42, 14, TILE, 2, 5, 5)).r(0, 6, 42, 1, TILE[5])
    h.r(0, 6, 2, 15, WHT[4]).r(40, 6, 2, 15, WHT[2]).r(0, 19, 42, 2, WHT[3]).r(2, 21, 38, 1, PLUM)
    h.t(2, 22, planks(38, 13, FALU, 4, 2, 3)).r(2, 34, 38, 2, STONE[3]).r(2, 35, 38, 1, STONE[1])
    for q in (2, 37):
        h.r(q, 22, 3, 12, WHT[4]).r(q + 2, 22, 1, 12, WHT[2])
    for q in (7, 29):
        h.r(q, 23, 7, 9, WHT[4]).r(q + 1, 24, 5, 7, GLASS[1]).r(q + 1, 24, 2, 4, GLASS[3]).r(q + 3, 24, 1, 7, WHT[4]).r(q + 1, 27, 5, 1, WHT[4])
        h.r(q, 32, 7, 2, GREEN[2])
        for k in (0, 2, 5):
            h.r(q + k, 31 + k % 2, 2, 1, ROSE[2])
    h.stamp(Ic(12, 20).poly([(0, 6), (5, 0), (6, 0), (11, 6)], WHT[[1, 2, 3, 4, 4]]).poly([(3, 6), (5, 3), (6, 3), (8, 6)], FALU[1:], False)
            .r(1, 7, 10, 13, WHT[3]).r(3, 8, 6, 12, BLUE[1]).r(3, 8, 1, 12, BLUE[2]).r(5, 8, 1, 12, BLUE[0]).r(4, 9, 1, 4, GLASS[3])
            .r(7, 9, 1, 4, GLASS[3]).im(), 15, 15)
    c.stamp(h.im(), 13, 12)
    c.poly([(29, 49), (39, 49), (45, 63), (28, 63)], DUST[[1, 1, 2, 3, 3]])  # path

    for _ in range(230):  # flowers in the meadow
        px, py = r.integers(0, 63), r.integers(49, 63)
        if 27 < px < 46:
            continue
        colour = ("#fffdf4", "#f7d53e", "#ef8fb0", "#5f7fe6", "#fffdf4", GREEN[1], GREEN[1])[r.integers(7)]
        c.r(px, py, 1, 2 if colour is GREEN[1] else 1, colour)
    for px, py, colour, mid in ((2, 53, "#fffaf0", "#f6c23c"), (47, 53, "#ef8fb0", "#f6c944"), (56, 55, "#5f7fe6", "#f4f0ea"),
                                (50, 59, "#fffaf0", "#f6c23c"), (1, 60, "#f6c944", "#a05a2c"), (59, 60, "#e8566a", "#ffe9a0")):
        c.stamp(bloom(Ic(5, 5), 0, 0, colour, mid).im(GREEN[0]), px, py)
    c.stamp(hen_icon().im(), 8, 39)
    a = c.a[..., :3]
    return Image.fromarray(np.clip(grade(a), 0, 255).astype(np.uint8))


def build():
    at = Atlas("icons", 512)
    for name, draw in ICONS.items():
        at.tile("icon." + name, draw().im())
    for name, frames, ms, loop in (("sparkle", 4, 110, True), ("heart", 4, 200, False), ("coin", 6, 90, True), ("drop", 3, 110, False),
                                   ("dust", 4, 90, False), ("smoke", 6, 260, True), ("ready", 4, 170, True)):
        for f in range(frames):
            at.add(f"fx.{name}.{f}", globals()["fx_" + name](f))
        at.anim("fx." + name, [f"fx.{name}.{f}" for f in range(frames)], ms, loop)
    for name, n, draw, ms in (("pests", "crawl", pests, 380), ("ladybird", "fly", small_ladybird, 70)):
        for f in range(2):
            im = draw(f)
            at.add(f"{name}.{f}", im, 24 if name == "pests" else im.width // 2, 47 if name == "pests" else im.height // 2, trim=False)
        # The game spreads the pictures of a flying one over its whole flight.
        at.anim(f"{name}.{n}", [f"{name}.{f % 2}" for f in range(2 if name == "pests" else 16)], ms)
    for name, im in (("damage", hole()), ("damage.tiles", fallen_tiles()), ("damage.board", loose_board())):
        at.add(name, im, im.width // 2, im.height // 2 if name == "damage" else im.height - 1)
    im = cabinet().im()
    at.add("medicine", im, im.width // 2, im.height - 1)
    for f in range(4):
        im = sprinkler(f).im()
        at.add(f"sprinkler.{f}", im, im.width // 2, im.height - 1)
    at.add("sprinkler", sprinkler().im(), 9, 21)
    at.anim("sprinkler.turn", [f"sprinkler.{f}" for f in range(4)], 120)
    for f in range(4):
        at.add(f"fx.leaf.{f}", particle(LEAF[f], o=CARROT[2], y=GOLD[3], r=RED[1]))
        at.add(f"fx.petal.{f}", particle(PETAL[f], p=ROSE[4], l=ROSE[3]))
    at.anim("fx.leaf", [f"fx.leaf.{f}" for f in range(4)], 180)
    at.anim("fx.petal", [f"fx.petal.{f}" for f in range(4)], 180)
    for f in range(3):
        at.add(f"fx.snow.{f}", particle(SNOW[f], w="#ffffff"))
    at.add("fx.rain", faded(Ic(3, 9).l(2, 0, 0, 8, ICE[3]).im(None), 0.75))
    at.tile("panel.cream", ungraded(panel("#fbf0d8", "#fffaea", "#dcc199")))
    at.tile("panel.red", ungraded(panel("#a83e30", "#c07369", "#7b2e29")))
    at.tile("panel.green", ungraded(panel("#33714d", "#6a9a7c", "#24523a")))
    at.tile("panel.wood", ungraded(panel_wood()))
    at.save()
    icon = app_icon()
    for size, name in ((512, "app-icon.png"), (192, "app-icon-192.png")):
        icon.resize((size, size), Image.NEAREST).save(os.path.join(OUT, name), optimize=True)


if __name__ == "__main__":
    build()
