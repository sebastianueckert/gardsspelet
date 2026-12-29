"""The sheep, the lambs and the ram: small on the meadow, and large for the page where they are stroked and shorn.

Everything faces right. The anchor is the ground between the feet. The large pictures of one look all have the same size,
so that the shorn sheep can lie exactly under the woolly one.
"""
import sys

import numpy as np

from animals import pixels
from atlas import Atlas, ground_shadow
from sprites import BLK, DARKF, FACE, PINK, WOOL, Sp, noise, ramp

GREY = ramp("#4a4a5c", "#6d6e80", "#9496a2", "#b8bac0", "#dcdcda")
DARK = ramp("#1a1520", "#2c2632", "#423a46", "#5a505c", "#7a6e78")
BROWN = ramp("#40242a", "#623a34", "#875640", "#a97652", "#cc9c74")
HONEY = ramp("#8a5a3c", "#b98650", "#dcb070", "#f0cf94", "#fbe8bc")
CHARCOAL = ramp("#1c171f", "#2e272f", "#463d44", "#625760", "#80747a")
TAWNY = ramp("#6b4234", "#94624a", "#bd8a68", "#dcb08c", "#f2d2b0")
HORN = ramp("#6b5038", "#94744e", "#bd9c6c", "#dcc092", "#f2dfba")

# wool, face and legs, and a second colour of the wool with its share
LOOKS = {
    "white": (WOOL, FACE, None), "darkface": (WOOL, DARKF, None), "grey": (GREY, CHARCOAL, None), "black": (DARK, BLK, None),
    "brown": (BROWN, TAWNY * 0.72, None), "patched": (WOOL, FACE, (BROWN, 0.5, 0.2)),
    # these are only born here
    "honey": (HONEY, FACE, None), "freckled": (WOOL, DARKF, (CHARCOAL, 0.75, 0.62)),
}
INK = "#120d12"


def face(s, hx, hy, F, k, eye, call, lamb=False):
    """The eye, the nostril and the mouth, drawn finer from near."""
    dark = np.asarray(F)[2].mean() < 120
    if k <= 2:
        if eye:
            s.px(hx + 0.6, hy - 1, "#f0d59a" if dark else INK).px(hx + 1, hy - 1, "#0d0a10")
        else:
            s.px(hx + 0.2, hy - 0.6, "#8a7468" if dark else "#7d4a46", 2, 1, False)
        if call:
            s.px(hx + 3, hy + 3, "#8a3b42", 1, 1, False)
        return
    if eye > 0.6:
        if lamb:
            s.e(hx + 1.05, hy - 0.45, 8.6, 0.78, 0.95, 0.35, BLK, lift=-0.5, g=230).px(hx + 0.75, hy - 1.05, "#ffffff", 0.36, 0.36).px(hx + 1.3, hy - 0.05, "#a88a86", 0.2, 0.2)
        else:
            s.e(hx + 1, hy - 0.6, 8.6, 0.95, 0.8, 0.3, ramp("#b98a4a", "#d9ac62", "#e8c27c"), g=300).e(hx + 1.05, hy - 0.6, 9, 0.6, 0.42, 0.3, BLK, lift=-0.5, g=301)
            s.px(hx + 0.85, hy - 0.95, "#ffffff", 0.3, 0.3)
    else:  # a contented eye is a bow
        line = "#d8b48c" if dark else "#5e3630"
        for i, y in enumerate((0.1, -0.2, -0.3, -0.3, -0.2, 0.1)):
            s.px(hx + 0.1 + i * 0.32, hy - 0.5 + y, line, 0.34, 0.24)
    nose, mouth = (hx + 4.3, hy + 1.6) if not lamb else (hx + 4.5, hy + 1.2), "#0c080e" if dark else "#8c5a52"
    s.px(*nose, mouth, 0.4, 0.25)
    if call:
        s.e(hx + 3.0, hy + 3.5, 9, 1.3, 0.8, 0.4, ramp("#6a2a34", "#8a3b42", "#b45a5c"), g=240)
    else:
        s.px(nose[0] - 1.8, nose[1] + 1.4, mouth, 1.5, 0.16).px(nose[0] - 2.0, nose[1] + 1.2, mouth, 0.3, 0.2)


def legs(s, F, xs, top, foot, step, wide=1.0, wool=None):
    """step: how far the four feet are moved, far ones first."""
    for i, x in enumerate(xs):
        near, dx = i > 1, step[i]
        R = np.array(F) * (1 if near else 0.7)
        z, lift = (3, 0) if near else (-4, -0.6)
        s.cap([(x, top, z, 1.8 * wide), (x + dx * 0.4, (top + foot) / 2, z, 1.45 * wide), (x + dx, foot + lift - abs(dx) * 0.3 * (dx > 0), z, 1.25 * wide)], R)
        s.e(x + dx + 0.3, foot + lift + 0.9 - abs(dx) * 0.3 * (dx > 0), z + 0.4, 1.5 * wide, 0.9, 1.3 * wide, BLK)


def sheep(look, fleece=1.0, k=1, graze=0.0, step=(0, 0, 0, 0), eye=1, call=False, breath=0.0, nod=(0, 0), horns=False, lie=False):
    """fleece: 1 is a thick one, 0 is just shorn. graze: 0 to 1, how far the head is down."""
    W, F, spots = LOOKS[look]
    s = Sp(42, 34, k)
    y0 = 3 + (1 - fleece) * 0.4 - breath * 0.25
    patches = None
    if spots:
        P, size, share = spots
        f = noise(5, 0.27 if size < 0.6 else 0.62)
        patches = [(P, lambda x, y: f(x, y) > (1.2 - share if size < 0.6 else 1.15))]
    if lie:  # the wool rests on the ground, with a folded leg in front
        y0 += 8
        s.cap([(24, 27, 5, 2), (30, 29, 6, 1.5)], F).e(31.6, 29.6, 6.4, 1.5, 0.9, 1.3, BLK).cap([(9, 28.5, 5, 1.8), (15, 29.4, 6, 1.4)], F).e(16.4, 29.8, 6.4, 1.5, 0.9, 1.3, BLK)
    else:
        legs(s, F, (12, 26, 8.5, 23), y0 + 14, 29.5, step)
    fat = 0.76 + 0.24 * fleece
    s.e(16, y0 + 13 + (1 - fleece) * 1.0, 0, 12 * (0.9 + 0.1 * fleece), 8 * fat, 7 * fat, W, g=1, wool=0.1 * fleece, tex=patches)
    if fleece > 0.3:
        n, r = 24, 3.1
        for i in range(n):
            a = i * 2.4
            q = np.sqrt((i + 0.5) / n)
            s.e(16 + np.cos(a) * q * 10.5, y0 + 12.4 + np.sin(a) * q * 6.6 * (0.86 + 0.14 * fleece), 5.5 * (1 - q * q) + 1, r, r - 0.1, 3, W, g=100 + i, wool=0.05 * (k > 1.5), seed=i, tex=patches)
    else:  # smooth, with the marks of the shears
        s.e(8.6, y0 + 13.2, 0.6, 5.0, 5.4, 5, W, g=1, tex=patches).e(23.4, y0 + 13.0, 0.6, 5.0, 5.2, 5, W, g=1, tex=patches)
        s.cap([(5, y0 + 11, 0, 1.1), (3.4, y0 + 14.5, 0, 1.0)], W)  # the tail can be seen now
        if k > 1.5:
            for i in range(4):
                for j in range(5):
                    s.e(8 + j * 4 + (i % 2) * 2, y0 + 9.4 + i * 2.5, 6.2, 1.9, 0.34, 0.3, W, lift=0.1, g=1, tex=patches)
    hx, hy = 31 + nod[0], 9 + (y0 - 1) * (1 - graze) * 0.8 + graze * 16 + nod[1]
    # the neck and the woolly breast
    s.cap([(26, y0 + 11, 2, 4.4 * (0.78 + 0.22 * fleece)), (28.5, (y0 + 11 + hy) / 2 + 1, 3, 3.6 * (0.72 + 0.28 * fleece))], W, tex=patches)
    s.e(hx, hy, 5, 3.6, 3.1, 3, F, rot=30, g=200).e(hx + 2.6, hy + 1.8, 5.5, 2.4, 2, 2.2, F, g=200)
    s.e(hx - 3, hy - 0.8, 8, 2.6, 1.2, 1, F, rot=25 - 16 * call)
    if fleece > 0.3:
        s.e(hx - 1.4, hy - 3, 6, 2.8, 1.8, 2.4, W)
    else:
        s.e(hx - 0.6, hy - 2.7, 6, 1.7, 0.8, 1.6, W)
    if horns:  # a big curl round the ear
        turn = [(np.cos(a) * r, np.sin(a) * r) for a, r in zip(np.linspace(-1.9, 3.5, 13) * -1, np.linspace(3.5, 2.2, 13))]
        s.cap([(hx - 3.7 + u, hy - 0.4 + v, 9 + i * 0.12, 1.45 - i * 0.075) for i, (u, v) in enumerate(turn)], HORN)
        if k > 1.5:
            for i in range(1, 11):
                u, v = turn[i]
                s.px(hx - 3.7 + u * 1.12, hy - 0.4 + v * 1.12, "#94744e", 0.3, 0.5)
    face(s, hx, hy, F, k, eye, call)
    return s


def lamb(look, k=1, step=(0, 0, 0, 0), eye=1, call=False, nod=(0, 0), tail=0.0, hop=0.0):
    W, F, spots = LOOKS[look]
    s, near = Sp(29, 31, k), k > 2
    f = noise(8, 0.5)
    tex = [(spots[0], lambda x, y: f(x, y) > 1.0)] if spots else None
    u = 3 - hop
    for i, (x, q) in enumerate(((8, -0.6), (16.5, 0.6), (6.4, 0.5), (15.2, -0.3))):
        front, dx = i > 1, step[i]
        z, R = (3, np.array(W)) if front else (-3, np.array(W) * 0.8)
        R = R if look not in ("darkface", "freckled") else np.array(F) * (1 if front else 0.7)
        x0 = x + (0 if front else 1.2)
        s.cap([(x0, u + 15, z, 2.0 if front else 1.8), (x0 + q + dx * 0.5, u + 20, z, 1.2), (x0 + q * 0.6 + dx, u + 24.6 - abs(dx) * 0.2, z, 1.05)], R, g=300 + i, wool=0.05 * near)
        s.e(x0 + q * 0.6 + dx + 0.4, u + 25.7 - abs(dx) * 0.2, z, 1.45, 1, 1.2, BLK)
    s.cap([(4.4, u + 11.5, -1, 1.5), (2.7 - tail * 0.6, u + 14 - tail, -1, 1.5), (2.3 - tail * 1.6, u + 17.5 - tail * 2.4, -1, 1.1)], W, wool=0.06 * near)
    s.e(11, u + 13, 0, 7.6, 4.9, 4.4, W, g=1, tex=tex)
    n = 30
    for i in range(n):
        a = i * 2.4
        q = np.sqrt((i + 0.5) / n)
        s.e(11 + np.cos(a) * q * 7, u + 12.8 + np.sin(a) * q * 4.3, 3.5 * (1 - q * q) + 0.8, 1.9, 1.85, 1.9, W, g=(100 + i) if near else 1, wool=0.05 * near, seed=i, tex=tex)
    nx, ny = nod
    s.cap([(16, u + 11.6, 2, 3.2), (18 + nx * 0.5, u + 8.6 + ny * 0.5, 3, 2.5)], W, wool=0.05 * near)
    hx, hy = 20 + nx, u + 5.8 + ny
    s.e(hx - 2.6, hy - 0.9, 1, 1.3, 3.2, 0.9, np.array(F) * 0.85, rot=78)
    s.e(hx, hy, 5, 3.5, 3.15, 3, F, g=200).e(hx + 2.9, hy + 1.6, 5.6, 2.5, 1.95, 2.2, F, g=200, rot=18)
    s.e(hx - 4.6, hy + 0.5, 8.2, 3.5, 1.35, 0.9, F, rot=-14 + 18 * call, g=210)
    if near:
        s.e(hx - 4.8, hy + 0.65, 8.9, 2.3, 0.7, 0.5, PINK, rot=-14 + 18 * call, g=210)
    for i in range(8):
        a = i * 2.4
        s.e(hx - 1 + np.cos(a) * 1.4, hy - 2.9 + np.sin(a) * 0.75, 6.4, 1.15, 1.05, 1.1, W, g=(220 + i) if near else 220, wool=0.05 * near)
    if near:
        s.e(hx + 4.75, hy + 1.2, 7.6, 0.62, 0.5, 0.5, PINK, g=231, lift=-0.1).e(hx + 1.6, hy + 1.5, 7.9, 0.9, 0.5, 0.2, PINK, lift=0.12, g=200)
        face(s, hx, hy, F, k, eye, call, True)
    else:
        dark = np.asarray(F)[2].mean() < 120
        if eye:
            s.px(hx + 1, hy - 0.8, "#f0d59a" if dark else "#1a1016", 1, 2, False)
            if dark:
                s.px(hx + 1, hy - 0.8, "#0d0a10", 1, 1, False)
        else:
            s.px(hx + 0.5, hy - 0.2, "#8a7468" if dark else "#7d4a46", 2, 1, False)
        s.px(hx + 5, hy + 1.2, "#c4766e", 1, 1, False)
    return s


BLEAT = [
    " kkkkkkkkkkkkkkkkkkkkkkkkkkk ",
    "k...........................k",
    "k..x......x..x....x..x...x..k",
    "k..x.............. ......x..k",
    "k..xxx...xx...xx....xx...x..k",
    "k..x..x....x....x.....x..x..k",
    "k..x..x..xxx..xxx...xxx..x..k",
    "k..x..x.x..x.x..x..x..x.....k",
    "k..xxx...xxx..xxx...xxx..x..k",
    "k...........................k",
    " kkkkk..kkkkkkkkkkkkkkkkkkkk ",
    "    k..k                     ",
    "    k.k                      ",
    "    kk                       "]
BLEAT[3] = "k..x.....................x..k"

GRAZES = ((1.0, 0.0), (1.0, 0.7), (0.96, 0.0), (1.0, 0.7))
WALKS = ((1.6, -1.6, -1.6, 1.6), (0.3, 0.3, 0.3, 0.3), (-1.6, 1.6, 1.6, -1.6), (0.3, 0.3, 0.3, 0.3))
IDLE = (0, 0, 0, 0, 0, 1, 0, 0, 0, 2, 2, 2, 2, 0, 0)
CLOSE = 2.9


def build():
    at = Atlas("sheep", 1536)

    def add(name, sprites, foot, k, ms, order=None, trim=True):
        names = [f"{name}.{i}" for i in range(len(sprites))]
        for n, s in zip(names, sprites):
            at.add(n, s.out(inner=2.2), int(round(foot[0] * k)) + 1, int(round(foot[1] * k)) + 1, trim=trim)
        at.anim(name, [names[i] for i in order or range(len(names))], ms)

    def small(name, k, **o):
        look, foot = o.pop("look"), (16, 31)
        q = lambda **p: sheep(look, k=k, **{**o, **p})
        add(name + ".idle", [q(), q(eye=0), q(nod=(-0.6, 0.8))], foot, k, 190, IDLE)
        add(name + ".walk", [q(step=w, nod=(0, 0.4 * (i % 2))) for i, w in enumerate(WALKS)], foot, k, 170)
        add(name + ".peck", [q(graze=g, nod=(n, 0)) for g, n in GRAZES[:2]], foot, k, 420)
        add(name + ".cluck", [q(nod=(0, -1)), q(nod=(0, -1.4), call=True)], foot, k, 210, (0, 1, 1, 0, 1, 0, 0))
        if k == 1:
            add(name + ".sleep", [q(lie=True, eye=0, nod=(0, 2.4)), q(lie=True, eye=0, nod=(0.2, 3.2))], foot, k, 1100)

    def large(name, k, foot, q, extra=()):
        at.add(name + ".close", q().out(), int(foot[0] * k) + 1, int(foot[1] * k) + 1, trim=False)
        add(name + ".close.idle", [q(), q(eye=0), q(nod=(0.5, -0.5))], foot, k, 200, (0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 2, 2, 2, 2, 2), False)
        add(name + ".close.happy", [q(eye=0, nod=(0.3, 0.6)), q(eye=0, nod=(0.6, 1.0))], foot, k, 320, None, False)

    for look in LOOKS:
        n = "sheep." + look
        small(n, 1, look=look)
        small(n + ".shorn", 1, look=look, fleece=0)
        small(n + ".young", 0.8, look=look, fleece=0.5)
        large(n, CLOSE, (16, 31), lambda **p: sheep(look, k=CLOSE, **p))
        large(n + ".shorn", CLOSE, (16, 31), lambda **p: sheep(look, k=CLOSE, fleece=0, **p))
        m, foot, k = "lamb." + look, (11, 29), 0.72
        q = lambda **p: lamb(look, k=k, **p)
        add(m + ".idle", [q(), q(eye=0), q(tail=1), q(tail=0.4)], foot, k, 150, (0, 0, 0, 0, 1, 0, 0, 0, 2, 3, 2, 3, 0, 0))
        add(m + ".walk", [q(step=(1.8, -1.8, -1.8, 1.8), hop=1), q(hop=0), q(step=(-1.8, 1.8, 1.8, -1.8), hop=1), q(hop=0)], foot, k, 110)
        add(m + ".cluck", [q(nod=(0, -1)), q(nod=(0, -1), tail=1)], foot, k, 180)
        large(m, 3.1, foot, lambda **p: lamb(look, k=3.1, **p))
    small("ram", 1.12, look="white", horns=True)
    ram = lambda **p: sheep("white", k=CLOSE, horns=True, **p)
    large("ram", CLOSE, (16, 31), ram)
    add("ram.close.flap", [ram(nod=(-1.2, 0.4)), ram(nod=(1.2, 1.6), call=True)], (16, 31), CLOSE, 150, None, False)  # he nudges
    at.add("sheep.shadow", *ground_shadow(27, 7))
    at.add("sheep.young.shadow", *ground_shadow(21, 6))
    at.add("lamb.shadow", *ground_shadow(14, 5))
    at.add("ram.shadow", *ground_shadow(30, 8))
    at.add("bleat", pixels(BLEAT, dict(zip("k.x", ("#3b2430", "#fbf0d9", "#8a3b32"))), line=False), 6, 15)
    at.save()


if __name__ == "__main__":
    build()
