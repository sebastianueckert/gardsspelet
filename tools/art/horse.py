"""The horse and the cart, modelled in three dimensions so that they can turn.

A model is built from balls and boards at (f, h, s): f forwards, h up, s to its
right. Model.draw() shows it from one of 16 headings, in the pixel style of
sprites.py. Heading 0 goes up the screen, 4 to the right and 8 down. Only 0-8 are
drawn: the game mirrors them for the way left. Shadows can not be mirrored, so all
16 of those are here.

The horse carries the shafts. They end in the hitch, HITCH behind the horse and
REACH in front of the middle of the cart, and that is where the outfit bends.
src/view/outfit.ts has the same numbers.
"""
import os
from math import cos, pi, sin

import numpy as np
from PIL import Image

from atlas import SHADOW, Atlas
from sprites import GOLD, GRN2, OR, RED, WOOD, H, Sp, ramp

TILT = 0.6  # a step down the screen is this much shorter than a step to the side
HITCH, REACH = 28, 21
STEPS = 8  # pictures of one stride
STRIDE = 55  # how far the horse gets in one stride
SPOKES, TURNS = 6, 4  # after TURNS pictures the wheel looks the same again
WHEEL = 7
W, HT, CX, GY = 110, 104, 55, 70  # the canvas, and the middle of the model on the ground

COAT = ramp("#3a1d1c", "#5f3024", "#87482e", "#a9683f", "#c98d5c")
MANE = ramp("#7a5638", "#a8845a", "#cfae7e", "#ead4a6", "#fbf0cc")
HOOF = ramp("#241c22", "#3a3036", "#54484c")
NOSE = ramp("#5a3a38", "#7f5a52", "#a88274", "#c8a694")
CABBAGE = ramp("#2f5f58", "#4a8570", "#74ab86", "#a4cba0", "#d3e6bd")
SNOW = ramp("#8fa6c8", "#b9cbe2", "#dbe6f2", "#f2f7fb", "#ffffff")
LEATHER, STRAP = ramp("#5a3426", "#8a5636", "#b57c4c", "#d6a46c"), "#3a2024"
LIGHT = np.array([-0.42, 0.68, 0.6])  # x, up, towards the viewer


def ball(sp, x, y, z, r, colours, g, lift):
    """sp.e() for a ball, looking only at the pixels round it."""
    part = Sp.__new__(Sp)
    part.k, part.n = 1, 0
    x0, y0 = max(0, int(x - r) - 1), max(0, int(y - r) - 1)
    near = np.s_[y0:int(y + r) + 2, x0:int(x + r) + 2]
    part.h, part.w = 99, 99
    part.z, part.c, part.d, part.id, part.X, part.Y = (a[near] for a in (sp.z, sp.c, sp.d, sp.id, sp.X, sp.Y))
    if part.z.size:
        part.e(x, y, z, r, r, r, colours, g=g, lift=lift)


class Model:
    def __init__(self):
        self.parts = []

    def ball(self, f, h, s, r, colours, g=None, lift=0.0):
        self.parts.append(("ball", (f, h, s), r, colours, g, lift))
        return self

    def limb(self, points, colours, g=None, lift=0.0):
        """Balls in a row: (f, h, s, radius) at every joint."""
        g = g or 5000 + len(self.parts)
        for a, b in zip(points, points[1:]):
            a, b = np.array(a, float), np.array(b, float)
            n = max(2, int(np.linalg.norm(b[:3] - a[:3]) / max(0.6, min(a[3], b[3]) * 0.35)))
            for t in np.linspace(0, 1, n + 1):
                p = a + (b - a) * t
                self.ball(*p[:3], p[3], colours, g, lift)
        return self

    def board(self, p, u, v, picture, g=None, out=None):
        """A flat piece from corner p along u and v. picture is an array of colours, v first.
        out points away from the outside, which is lighter than the inside."""
        self.parts.append(("board", np.array(p, float), np.array(u, float), np.array(v, float), np.asarray(picture, np.float32), g or 5000 + len(self.parts), out))
        return self

    def line(self, a, b, colour, w=1, near=0.0):
        """A thin line, one or more pixels wide. near lifts it off the surface it lies on."""
        self.parts.append(("line", np.array(a, float), np.array(b, float), H(colour) if isinstance(colour, str) else colour, w, near))
        return self

    def draw(self, heading):
        a = (heading * 22.5 - 90) * pi / 180
        c, si = cos(a), sin(a)
        sp = Sp(W, HT)

        def at(p):
            x, d, h = p[0] * c - p[2] * si, p[0] * si + p[2] * c, p[1]
            return CX + x, GY - h + TILT * d, d + TILT * h

        def dots(xs, ys, zs, colours, g):
            xi, yi = np.floor(xs).astype(int), np.floor(ys).astype(int)
            ok = (xi >= 0) & (yi >= 0) & (xi < sp.w) & (yi < sp.h)
            order = np.nonzero(ok)[0][np.argsort(zs[ok], kind="stable")]
            for i in order:
                x, y = xi[i], yi[i]
                if zs[i] >= sp.z[y, x]:
                    sp.z[y, x], sp.c[y, x], sp.d[y, x], sp.id[y, x] = zs[i], colours[i], colours[i] * 0.35, g

        for i, (kind, *q) in enumerate(self.parts):
            if kind == "ball":
                p, r, colours, g, lift = q
                ball(sp, *at(p), r, colours, g or 9000 + i, lift)
            elif kind == "board":
                p, u, v, pic, g, out = q
                nu, nv = int(np.linalg.norm(u) / 0.4) + 1, int(np.linalg.norm(v) / 0.4) + 1
                tu, tv = (m.ravel() for m in np.meshgrid((np.arange(nu) + 0.5) / nu, (np.arange(nv) + 0.5) / nv))
                pts = p[:, None] + u[:, None] * tu + v[:, None] * tv
                x, y, z = at(pts)
                col = pic[(tv * pic.shape[0]).astype(int), (tu * pic.shape[1]).astype(int)]
                shade = 1.0
                if out is not None:
                    n = np.array([out[0] * c - out[2] * si, out[1], out[0] * si + out[2] * c])
                    shade = 0.8 + 0.3 * max(0, n @ LIGHT) if n[2] + TILT * n[1] > -0.01 else 0.6
                dots(x, y, z, np.minimum(255, col * shade), g)
            else:
                p, e, colour, w, near = q
                n = int(np.linalg.norm(e - p) / 0.4) + 2
                x, y, z = at(p[:, None] + (e - p)[:, None] * np.linspace(0, 1, n))
                for k in range(w):
                    dots(x, y + k, z + near, np.tile(colour * (1 if k == 0 else 0.62), (n, 1)), 9000 + i)
        return sp.out(inner=2.6), CX + 1, GY + 1

    def shadow(self, heading):
        """The same model flat on the ground, in the low evening sun."""
        a = (heading * 22.5 - 90) * pi / 180
        c, si = cos(a), sin(a)
        w, h = W + 70, HT + 20
        out = np.zeros((h, w, 4), np.uint8)
        yy, xx = np.mgrid[0:h, 0:w]

        def at(p):
            x, d = p[0] * c - p[2] * si, p[0] * si + p[2] * c
            return CX + x + 0.5 * p[1], GY + TILT * d - 0.27 * p[1]

        for kind, *q in self.parts:
            if kind == "ball":
                x, y = at(q[0])
                out[((xx - x) / q[1]) ** 2 + ((yy - y) / (q[1] * 0.6)) ** 2 < 1] = SHADOW
                continue
            p, u, v = (q[0], q[1], q[2]) if kind == "board" else (q[0], q[1] - q[0], np.zeros(3))
            tu, tv = (m.ravel() for m in np.meshgrid(np.linspace(0, 1, 90), np.linspace(0, 1, 60 if v.any() else 1)))
            x, y = at(p[:, None] + u[:, None] * tu + v[:, None] * tv)
            out[np.clip(np.rint(y), 0, h - 1).astype(int), np.clip(np.rint(x), 0, w - 1).astype(int)] = SHADOW
        return Image.fromarray(out), CX, GY


# ---- the horse ----
def trot(phase):
    """How far ahead the hoof is and how high, for a hoof that stands still on the ground while it carries."""
    phase %= 1
    reach, down = 11, 0.4  # 2 * reach / down is one STRIDE
    if phase < down:
        return reach - 2 * reach * phase / down, 0
    t = (phase - down) / (1 - down)
    return -reach * cos(pi * t), 7.5 * sin(pi * t) ** 1.2


def horse(step=None, harness=False, graze=None):
    """A North Swedish horse. step 0-7 trots, None stands. graze 0-3 has the nose in the grass."""
    m = Model()
    t = None if step is None else step / STEPS
    up = 0 if t is None else 1.3 * sin(4 * pi * t + 0.6)
    # hind legs, then front legs; the pairs across move together
    for i, (f, s, phase, hind) in enumerate(((-13, -5, 0, True), (-13, 5, 0.5, True), (11.5, -4.6, 0.5, False), (11.5, 4.6, 0, False))):
        dx, lift = ((-1.5, 0), (2, 0), (1.2, 0), (-1, 0))[i] if t is None else trot(t + phase)
        if graze is not None and not hind:
            dx = (5, -4)[i - 2]
        foot = f + dx + (-1 if hind else 0.5)
        bend = (-1.8 if hind else 1.2) + lift * (0.25 if hind else 0.75)
        g = 100 + i * 10
        m.limb([(f, 27 + up, s, 5.6 if hind else 4.6), (f + dx * 0.5 + bend, 15.5 + lift * 0.55, s, 2.9), (foot - lift * 0.35, 6 + lift, s, 2.2)], COAT, g)
        m.limb([(foot - lift * 0.35, 6.4 + lift, s, 2.5), (foot - lift * 0.3, 3.8 + lift, s, 3)], MANE, g + 1)
        m.limb([(foot + 0.2, 1.9 + lift, s, 2.4), (foot + 1.2, 1.6 + lift, s, 2.3)], HOOF, g + 2)
    m.limb([(-13, 32 + up, 0, 9.6), (-4, 31.2 + up, 0, 9.7), (6, 31 + up, 0, 9.6), (12, 32 + up, 0, 9.2)], COAT, 1)
    swing = 0 if t is None else 1.5 * sin(2 * pi * t)
    if graze is not None:
        swing = (0, 2.5, 0, -2.5)[graze]
    m.limb([(-21, 36 + up, 0, 2.4), (-24, 31 + up, swing * 0.4, 3), (-24, 21, swing, 2.8), (-22.6, 14, swing * 1.3, 1.2)], MANE, 2)

    if graze is None:
        nod = 0 if t is None else 1.2 * sin(4 * pi * t + 2)
        neck = [(14, 36 + up, 8), (20, 42 + up, 6.6), (25.5, 46 + up + nod, 4.8)]
        poll, muzzle, ear = (27, 45.5 + up + nod), (35, 38 + up + nod), (-0.4, 1)
    else:
        chew = (0, 0.7, 0, 0.7)[graze]
        neck = [(14, 32, 8), (22, 24, 6.2), (28, 15.5, 4.8)]
        poll, muzzle, ear = (30, 13), (35 + chew, 4.2), (-0.9, 0.5)
    m.limb([(f, h, 0, r) for f, h, r in neck], COAT, 3)
    hf, hh = poll
    mf, mh = muzzle
    m.limb([(hf, hh, 0, 4.7), ((hf * 2 + mf) / 3, (hh * 2 + mh) / 3, 0, 4.1), (mf, mh, 0, 3.1)], COAT, 4)
    m.limb([((hf + mf * 5) / 6, (hh + mh * 5) / 6, 0, 3.15), (mf + 0.5, mh - 0.6, 0, 2.9)], NOSE, 5)
    ln = np.hypot(mf - hf, mh - hh)
    df, dh = (mf - hf) / ln, (mh - hh) / ln  # along the face
    nf, nh = -dh, df  # out of the forehead
    if nh < 0 and graze is None:
        nf, nh = -nf, -nh
    for s in (-2.6, 2.6):
        m.limb([(hf - df * 2, hh + 3.4 * ear[1], s, 1.6), (hf - df * 2 + ear[0] * 2, hh + 3.4 * ear[1] + 4 * ear[1] + 0.4, s * 1.15, 0.8)], COAT, 6 + int(s > 0))
        side = 1 if s > 0 else -1
        ef, eh = hf + df * 2.2 + nf * 1.2, hh + dh * 2.2 + nh * 1.2
        for q in (0, 0.8):
            m.line((ef, eh + q, side * 4.1), (ef + 0.5, eh + q, side * 4.1), "#1a1016", near=2)
        m.line((mf + df * 1.4 + nf, mh + dh * 1.4 + nh, side * 1.9), (mf + df * 1.4 + nf, mh + dh * 1.4 + nh, side * 1.9), "#4a2a28", near=2)
    # flaxen mane, falling to the right, and a forelock
    crest = [(neck[0][0] - 1, neck[0][1] + neck[0][2] - 1.5), (neck[1][0] - 2.6, neck[1][1] + neck[1][2] - 1.6), (hf - 2.6, hh + 3.6)] if graze is None else \
            [(15, 39.5), (26, 27.5), (31.5, 17.5)]
    for i in range(10):
        q = i / 9 * 2
        a, b = (crest[0], crest[1]) if q < 1 else (crest[1], crest[2])
        q = q if q < 1 else q - 1
        f, h = a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q
        m.limb([(f, h, 0, 1.9), (f - 0.6, h - 3, 3.6, 2), (f - 1.4, h - 7 + i % 2, 5.4 - (i > 6), 1.5)], MANE, 400 + i % 2, -0.06 * (i % 2))
    m.limb([(hf - df * 2, hh + 4, 0, 1.6), (hf + df * 1.4 + nf * 3.6, hh + dh * 1.4 + nh * 3.6, 0.6, 1.3)], MANE, 410)

    for q in (3, 4.5, 6):  # a white blaze
        m.ball(hf + df * q + nf * 2.6, hh + dh * q + nh * 2.6, 0, 1.5, MANE, 411)

    if harness:
        y = up
        for i in range(60):  # collar
            a = i / 60 * 2 * pi
            m.ball(13.4 + 2.6 * cos(a), 33.5 + y + 10 * cos(a), 8.9 * sin(a), 1.5, RED[:4], 500)
        for i in range(24):  # saddle strap round the belly
            a, b = i / 24 * 2 * pi, (i + 1) / 24 * 2 * pi
            m.line((-1, 31 + y + 10.2 * cos(a), 10 * sin(a)), (-1, 31 + y + 10.2 * cos(b), 10 * sin(b)), STRAP, near=0.8)
        m.limb([(-1, 41 + y, -4, 1.3), (-1, 42 + y, 0, 1.4), (-1, 41 + y, 4, 1.3)], RED, 501, 0.05)
        m.line((-1, 42.6 + y, 0), (12, 43 + y, 0), STRAP, near=1.5)
        for s in (-1, 1):
            m.line((12, 28 + y, s * 10), (-HITCH, 15, s * 7), WOOD[4], 2, near=0.6)  # shafts
            m.line((12.5, 28 + y, s * 10.4), (13, 28 + y, s * 10.4), "#f0c860", 2, near=2)
            # bridle
            m.line((hf + df * 5.4 - nf * 2.6, hh + dh * 5.4 - nh * 2.6, s * 3.6), (hf + df * 5.4 + nf * 3, hh + dh * 5.4 + nh * 3, s * 2.6), RED[2], near=1.6)
            m.line((hf - df * 1, hh + 1, s * 4.6), (hf + df * 5.4, hh + dh * 5.4, s * 4), RED[2], near=1.6)
        m.ball(23, 34 + y, 0, 1.7, GOLD, 502)  # the bell
    return m


# ---- the cart ----
def planks(w, h, step=5, seed=0):
    a = np.zeros((h, w, 3), np.float32)
    for x in range(w):
        i = x // step
        a[:, x] = WOOD[3 + (i + seed) % 2] if x % step != step - 1 else WOOD[1]
        if x % step == 1 + i % 3:
            a[h // 3:h * 2 // 3, x] = WOOD[2 + i % 2]
    a[0] = H("#d0ab78")
    a[1] = WOOD[2]
    a[-2:] = WOOD[1]
    return a


LOW, HIGH, LONG, WIDE = 10, 21, 18, 9


def cart(load=None, turn=0.0, shafts=False, snow=False):
    """The farm cart. load is "goods", "coins" or None; shafts=True lays them on the ground in front."""
    m = Model()
    tall = HIGH - LOW
    for s in (-1, 1):
        m.board((-LONG, HIGH, s * WIDE), (2 * LONG, 0, 0), (0, -tall, 0), planks(2 * LONG, tall, seed=s > 0), 10 + s, (0, 0, s))
        m.board((s * LONG, HIGH, -WIDE), (0, 0, 2 * WIDE), (0, -tall, 0), planks(2 * WIDE, tall, 6), 20 + s, (s, 0, 0))
    floor = np.repeat(WOOD[[1, 2, 2, 2]][None], 18, 0).repeat(9, 1)
    straw = np.random.default_rng(4)
    for _ in range(26):
        y, x = straw.integers(0, 18), straw.integers(0, 32)
        floor[y, x:x + 3] = GOLD[straw.integers(1, 4)]
    m.board((-LONG, LOW + 5, -WIDE), (2 * LONG, 0, 0), (0, 0, 2 * WIDE), floor, 30, (0, 1, 0))
    for f in (-LONG, 0, LONG):  # posts
        for s in (-1, 1):
            m.line((f, HIGH + 1, s * (WIDE + 0.4)), (f, LOW, s * (WIDE + 0.4)), WOOD[4], 1, 0.8)
            m.line((f + 0.9, HIGH + 1, s * (WIDE + 0.4)), (f + 0.9, LOW, s * (WIDE + 0.4)), WOOD[2], 1, 0.7)
    # the seat across the front, with a board for the feet
    m.board((9, HIGH + 1.5, -WIDE), (5.5, 0, 0), (0, 0, 2 * WIDE), np.tile(WOOD[[4, 4, 3, 4, 2]], (18, 1, 1)), 40, (0, 1, 0))
    m.board((9, HIGH + 1.5, -WIDE), (0, 0, 2 * WIDE), (0, -2, 0), np.tile(WOOD[2], (2, 18, 1)), 41, (-1, 0, 0))
    m.board((14.5, HIGH + 1.5, -WIDE), (0, 0, 2 * WIDE), (0, -2, 0), np.tile(WOOD[3], (2, 18, 1)), 42, (1, 0, 0))
    for f in (-11, 11):  # axles and wheels
        m.line((f, WHEEL, -10), (f, WHEEL, 10), WOOD[1], 2)
        for s in (-1, 1):
            side = s * (WIDE + 2)
            for w, r, colour in ((0.8, WHEEL, WOOD[0]), (0.8, WHEEL - 0.9, WOOD[4]), (-0.8, WHEEL, WOOD[0]), (0, WHEEL, WOOD[1])):
                p = [(f + r * cos(a), WHEEL + r * sin(a), side + s * w) for a in np.linspace(0, 2 * pi, 25)]
                for a, b in zip(p, p[1:]):
                    m.line(a, b, colour, 1, 0.3)
            for k in range(SPOKES):
                a = 2 * pi * k / SPOKES - turn
                m.line((f, WHEEL, side), (f + cos(a) * 5.4, WHEEL + sin(a) * 5.4, side), WOOD[3], 1, 0.6)
            m.limb([(f, WHEEL, side, 1.3), (f, WHEEL, side + s, 1.3)], WOOD, 60, 0.1)
            m.line((f, WHEEL, side + s * 2), (f, WHEEL, side + s * 2), "#e0b050", 1, 2)
    for s in (-1, 1):  # from the box to the hitch
        m.line((LONG, 14, s * 7), (REACH, 15, s * 7), WOOD[4], 2, 0.5)
        if shafts:
            m.line((REACH, 14, s * 7), (REACH + 25, 1, s * 8), WOOD[4], 2, 0.5)
    if load == "goods":
        r = np.random.default_rng(7)
        for f0 in (-12.5, -5.5):  # standing sheaves
            for i in range(26):
                a, q = i * 2.4, np.sqrt((i + 0.5) / 26)
                f, s = cos(a) * q, sin(a) * q
                top = HIGH + 11 - q * 3 + r.uniform(-1, 1)
                foot, head = (f0 + f * 2.4, 15, s * 5), (f0 + f * 4.4, top, s * 8)
                m.line(foot, head, GOLD[1 + i % 3], 1)
                m.limb([(*head, 1.1), (f0 + f * 5, top + 3.6, s * 8.8, 0.9)], GOLD, 700 + i % 3, 0.05 - 0.1 * (i % 2))
        for s in (-4.6, 3.4):
            m.ball(0.6, HIGH + 1.4, s, 3.7, CABBAGE)
        for i, s in enumerate(np.linspace(-7, 7, 6)):  # carrots on end, leaves up
            m.limb([(6, HIGH - 1, s, 1), (6, HIGH + 3 + i % 2, s, 1.6)], OR[1:], 720 + i, 0.15)
            for d in (-0.8, 0.8):
                m.line((6, HIGH + 4.5 + i % 2, s), (5.4, HIGH + 8 + i % 2, s + d * 1.4), GRN2[3 + (d > 0)], 1, 0.5)
    elif load == "coins":  # what is left after the market: a fat purse and an empty basket
        m.limb([(-2, 19, 1, 5.2), (-2, 23, 1, 3.8), (-2, 26, 1, 1.6)], LEATHER, 800, 0.12)
        m.limb([(-2, 26, -1, 0.9), (-2, 26, 3, 0.9)], GOLD, 801)
        m.limb([(-2, 27.6, -0.6, 1.4), (-2, 28.4, 1, 1.6), (-2, 27.6, 2.6, 1.4)], LEATHER, 802, 0.2)
        for f, s in ((4, -5), (5, 5), (-7, 6), (3, 0), (4.4, -2)):
            m.ball(f, 17, s, 1.6, GOLD, None, 0.15)
        m.limb([(-12, 17, -4, 3.4), (-12, 19, -4, 3.8)], OR, 803, -0.05)
    if snow:
        for s in (-1, 1):
            m.limb([(-LONG, HIGH + 0.8, s * WIDE, 1.3), (LONG, HIGH + 0.8, s * WIDE, 1.3)], SNOW, 900, 0.1)
            m.limb([(s * LONG, HIGH + 0.8, -WIDE, 1.3), (s * LONG, HIGH + 0.8, WIDE, 1.3)], SNOW, 900, 0.1)
        m.board((-LONG, LOW + 7, -WIDE), (2 * LONG, 0, 0), (0, 0, 2 * WIDE), np.tile(SNOW[3], (18, 36, 1)), 901, (0, 1, 0))
        m.board((9, HIGH + 2.4, -WIDE), (5.5, 0, 0), (0, 0, 2 * WIDE), np.tile(SNOW[4], (18, 5, 1)), 902, (0, 1, 0))
    return m


def hay():
    """Winter food for the horse, nose high in front of it."""
    m, r = Model(), np.random.default_rng(2)
    m.limb([(-3, 1.5, 0, 3), (3, 1.5, 0, 3)], GOLD, 1, -0.1)
    for _ in range(46):
        f, s, a = r.uniform(-7, 7), r.uniform(-5, 5), r.uniform(0, 6.28)
        h = max(0, 5 - abs(f) * 0.6 - abs(s) * 0.4)
        m.line((f, h, s), (f + cos(a) * 3, h + r.uniform(-1, 1.5), s + sin(a) * 3), GOLD[r.integers(1, 5)], 1, 3)
    return m


# ---- the horse from near ----
def horse_close(k, eye=1.0, nod=(0.0, 0.0), ear=0.0, chew=0.0):
    """Head, neck and chest, for the page where it is stroked. It looks to the right, and the page cuts it off below."""
    s = Sp(36, 37, k)
    nx, ny = nod
    hx, hy, mx, my = 18.4 + nx * 0.7, 11.2 + ny * 0.7, 28.2 + nx, 21.6 + ny
    dx, dy = mx - hx, my - hy

    def face(t, out=0.0):
        """A place on the face: t from the forehead to the nose, out towards the bridge of it."""
        return hx + dx * t + out * 0.73, hy + dy * t - out * 0.68

    s.cap([(10.4, 41, -1, 9.2), (10.6, 30, -0.6, 8.2), (13.4, 19.6, 0, 6.6), (hx - 1.2, hy + 2, 1, 5)], COAT, g=1)
    s.cap([(14, 42, -0.4, 8.6), (13, 33, -0.6, 7.4)], COAT, g=1)
    s.cap([(hx, hy, 3, 5), (*face(0.3), 3.6, 4.7), (*face(0.62), 4, 3.7), (*face(0.86), 4, 3.2)], COAT, g=2)
    s.e(hx - 0.2, hy + 4.2, 4.4, 4, 4, 2.4, COAT, g=2)
    s.cap([(*face(0.97), 4.3, 3.0), (*face(1.06), 4.3, 2.7)], NOSE, g=2)
    s.e(mx - 1.8 + chew * 0.5, my + 2.9 + chew * 0.35, 3.8, 2.1, 1.5, 1.8, NOSE, g=3)
    for t in np.linspace(0.12, 0.74, 12):  # a white blaze
        s.e(*face(t, 3.1 - t * 0.7), 6.6, 1.15, 1.1, 1, MANE[2:], g=2)
    # the far ear, then the near one with its pink inside
    for ex, z, tilt in ((3.0, 1, 0.5), (-1.4, 5, 0.1 - ear)):
        for i in range(9):
            w = 1.7 * (1 - (i / 8.4) ** 1.5)
            s.cap([(hx + ex + tilt * i * 0.3 - w * 0.6, hy - 4 - i * 0.62, z, 0.62 - i * 0.04), (hx + ex + tilt * i * 0.3 + w * 0.6, hy - 4 - i * 0.62, z, 0.62 - i * 0.04)], COAT, g=500 + int(z))
        if z > 2:
            for i in range(5):
                s.e(hx + ex + 0.3 + tilt * i * 0.3, hy - 4.6 - i * 0.62, z + 1.6, 0.75 * (1 - i / 6), 0.5, 0.3, NOSE[:3], g=510)
    # the mane falls to this side of the neck, lock by lock
    for i in range(11):
        t = i / 10
        x, y = hx - 3.0 - 12.4 * t ** 0.95, hy - 2.2 + 21.5 * t ** 1.25
        long = 7.5 + 2.2 * sin(i * 2.1) + 3 * t
        s.cap([(x, y, 5.6 - t, 1.9), (x + 1.7, y + long * 0.45, 7 - t, 1.85), (x + 1.4 + sin(i * 1.7) * 0.5, y + long, 6.4 - t, 0.7)], MANE, g=600 + i, lift=-0.02 - 0.16 * (i % 2))
    for i, (x1, y1) in enumerate(((-0.4, 4.0), (1.5, 4.8), (3.1, 3.7))):  # the forelock
        s.cap([(hx - 0.6 + i * 0.7, hy - 4.5, 7.6, 1.25), (hx + x1 + 0.9, hy - 4.5 + y1 * 0.5, 8.4, 1.2), (hx + x1 + 1, hy - 4.5 + y1, 8.2, 0.5)], MANE, g=620 + i, lift=-0.02 - 0.14 * (i % 2))
    x, y = face(0.3, 0.4)
    if eye > 0.5:
        s.e(x, y, 9, 1.35, 1.3, 0.5, ramp("#24120f", "#3a1d16", "#54301f", "#6d4228"), g=700).e(x + 0.15, y, 9.4, 0.75, 0.85, 0.3, ramp("#0d0809", "#140d0e", "#1a1113"), g=701)
        s.px(x - 0.5, y - 0.75, "#ffffff", 0.5, 0.5).px(x + 0.45, y + 0.45, "#b08468", 0.3, 0.3)
        for i, q in enumerate((0.75, 0.25, 0, 0, 0.25, 0.7, 1.3)):
            s.px(x - 1.6 + i * 0.5, y - 1.65 + q, "#2c1414", 0.52, 0.32)
    else:
        for i, q in enumerate((0, 0.3, 0.55, 0.6, 0.6, 0.45, 0.15, -0.15)):
            s.px(x - 1.7 + i * 0.42, y + 0.1 + q, "#2c1414", 0.45, 0.55)
        for i, q in ((1, 0.9), (3, 1.15), (5, 1.0)):
            s.px(x - 1.8 + i * 0.42, y + 0.1 + q, "#2c1414", 0.28, 0.5)
    s.e(mx + 0.9, my - 0.2, 8, 0.8, 0.6, 0.3, ramp("#2e1a1c", "#3c2424"), g=710, rot=40)
    for i in range(8):
        s.px(mx - 2.6 + i * 0.5, my + 2.35 - (0.3, 0.1, 0, 0, 0.05, 0.1, 0.25, 0.5)[i] + chew * 0.15, "#4a2a2a", 0.52, 0.3)
    return s


def close(at):
    k = 3.5
    large = lambda **p: horse_close(k, **p).out()
    at.add("horse.close", large(), 60, 126, trim=False)
    for name, frames, order, ms in (
        ("idle", [large(), large(eye=0), large(ear=0.9), large(nod=(0.5, 0.7)), large(chew=1)], (0, 0, 0, 0, 1, 0, 0, 2, 0, 2, 0, 0, 4, 0, 4, 0, 4, 0, 3, 3, 3, 3), 190),
        ("happy", [large(eye=0, nod=(0.2, 0.5)), large(eye=0, nod=(0.5, 1.2), ear=0.4), large(eye=0, nod=(0.7, 1.7), ear=0.6), large(eye=0, nod=(0.5, 1.2), ear=0.4)], (0, 1, 2, 3), 260),
    ):
        for i, im in enumerate(frames):
            at.add(f"horse.close.{name}.{i}", im, 60, 126, trim=False)
        at.anim(f"horse.close.{name}", [f"horse.close.{name}.{i}" for i in order], ms)


def main():
    at = Atlas("horse", width=2048)
    turn = 2 * pi / SPOKES / TURNS
    for k in range(9):
        for name, harness in (("horse", False), ("horse.pull", True)):
            at.add(f"{name}.stand.{k}", *horse(None, harness).draw(k))
            for n in range(STEPS):
                at.add(f"{name}.trot.{k}.{n}", *horse(n, harness).draw(k))
        for name, load in (("cart.drive.full", "goods"), ("cart.drive.home", "coins")):
            for n in range(TURNS):
                at.add(f"{name}.{k}.{n}", *cart(load, n * turn).draw(k))
    for k in (4, 5):
        for n in range(4):
            at.add(f"horse.graze.{k}.{n}", *horse(graze=n).draw(k))
        at.anim(f"horse.graze.{k}", [f"horse.graze.{k}.{n}" for n in (0, 1, 0, 1, 2, 1, 0, 3)], 420)
    for k in range(16):
        at.add(f"horse.{k}.shadow", *horse().shadow(k))
        at.add(f"cart.drive.{k}.shadow", *cart("goods").shadow(k))
    # The parked cart looks to the left, towards the road: heading 4, mirrored.
    for name, model in (("cart", cart(shafts=True)), ("cart.full", cart("goods", shafts=True)), ("cart.winter", cart(shafts=True, snow=True))):
        im, ax, ay = model.draw(4)
        at.add(name, im.transpose(Image.FLIP_LEFT_RIGHT), im.width - 1 - ax, ay)
    at.add("cart.shadow", *cart(shafts=True).shadow(12))
    at.add("cart.full.shadow", *cart("goods", shafts=True).shadow(12))
    at.add("hay.winter", *hay().draw(4))
    at.add("horse.graze.4.shadow", *horse(graze=0).shadow(4))
    at.add("horse.graze.5.shadow", *horse(graze=0).shadow(5))
    at.add("horse.graze.11.shadow", *horse(graze=0).shadow(11))
    at.add("horse.graze.12.shadow", *horse(graze=0).shadow(12))
    close(at)
    at.save()


def preview(path):
    from atlas import Sheet
    sheet = Sheet("horse")
    im = Image.new("RGBA", (1000, 560), "#6ba64e")
    for k in range(9):
        x = 50 + k * 104
        sheet.draw(im, f"horse.{k}.shadow", x, 80)
        sheet.draw(im, f"horse.stand.{k}", x, 80)
        sheet.draw(im, f"horse.pull.trot.{k}.{k % 8}", x, 170)
        sheet.draw(im, f"cart.drive.{k}.shadow", x, 260)
        sheet.draw(im, f"cart.drive.full.{k}.0", x, 260)
        sheet.draw(im, f"cart.drive.home.{k}.1", x, 340)
    for n in range(8):
        sheet.draw(im, f"horse.pull.trot.4.{n}", 50 + n * 104, 430)
    for i, name in enumerate(("horse.graze.4.0", "horse.graze.5.1", "cart", "cart.full", "cart.winter")):
        sheet.draw(im, name, 50 + i * 104, 520)
    im.resize((2000, 1120), 0).convert("RGB").save(path)


if __name__ == "__main__":
    main()
    if folder := os.environ.get("PREVIEW"):
        preview(folder + "/horse.png")
