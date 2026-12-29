"""The cows and the calves: small on the meadow, and large for the page where they are stroked and milked.

Everything faces right. The anchor is the ground between the feet.
"""
import numpy as np
from PIL import Image

from animals import pixels
from atlas import Atlas, ground_shadow
from kit import Cv
from sprites import BLK, BRN, GOLD, PINK, RED, TAN, WHITE, WOOD, Sp, noise, ramp

RUST = ramp("#4a1f22", "#74332a", "#9c4a33", "#bf6a45", "#da9068")
FAWN = ramp("#5e3a2c", "#8c5c3e", "#b98456", "#d9a876", "#f0cda0")
GREY = ramp("#3c3f50", "#5b6072", "#828796", "#a8acb4", "#cdd0d0")
HONEY = ramp("#86502e", "#b57a42", "#dca661", "#f0c888", "#fbe4b8")
NIGHT = ramp("#17141f", "#26222e", "#3a3441", "#54495a", "#70626f")
SOOT = ramp("#2a2026", "#43343a", "#5f4c4e", "#7e6866", "#9c8682")


def spotted(seed, size, over):
    f = noise(seed, size)
    return lambda x, y: f(x, y) > over


def flecks(x, y):
    """Small dots along the side and the belly, as on the old Swedish mountain cows."""
    return (np.sin(x * 1.7 + np.sin(y * 1.3) * 2) * np.sin(y * 1.9 + x * 0.6) > 0.62) & (y > 13) & (x > 8)


def stars(x, y):
    return np.sin(x * 1.5 + np.sin(y * 1.1) * 2) * np.sin(y * 1.7 + x * 0.5) > 0.72


# body, second colour, where the second colour is, head, stripe down the face, ears, horns
LOOKS = {
    "rust": (WHITE, RUST, spotted(3, 0.22, 0.0), RUST, True, RUST, True),
    "black": (WHITE, BLK, spotted(1, 0.24, 0.35), BLK, True, BLK, False),
    "mountain": (WHITE, NIGHT, flecks, WHITE, False, NIGHT, False),
    "fawn": (FAWN, None, None, FAWN, False, FAWN, True),
    "grey": (GREY, None, None, GREY, True, GREY, False),
    "belted": (NIGHT, WHITE, lambda x, y: (x > 14 + np.sin(y * 0.7)) & (x < 27 + np.sin(y * 0.6 + 2)), NIGHT, False, NIGHT, False),
    # these are only born here
    "honey": (HONEY, WHITE, spotted(6, 0.26, 0.9), HONEY, True, HONEY, True),
    "starry": (NIGHT, WHITE, stars, NIGHT, True, NIGHT, False),
}
INK = "#120d14"


def eye(s, x, y, dark, k, open_):
    if k <= 1.5:
        if open_:
            s.px(x, y, "#f4ead8" if dark else INK, 1, 1, False).px(x + 1, y, INK, 1, 1, False)
        else:
            s.px(x, y + 0.5, "#9a8682" if dark else "#6a4038", 2, 1, False)
        return
    if open_:
        s.e(x + 0.6, y + 0.3, 12, 1.25, 1.35, 0.4, WHITE if dark else SOOT, g=300).e(x + 0.75, y + 0.4, 13, 0.95, 1.1, 0.4, BLK, lift=-0.5, g=301)
        s.px(x + 0.35, y - 0.3, "#ffffff", 0.5, 0.5).px(x + 1.1, y + 0.8, "#8a7480", 0.25, 0.25)
        for i, (dx, dy) in enumerate(((-0.9, -0.9), (-0.2, -1.35), (0.6, -1.5), (1.4, -1.25))):  # lashes
            s.px(x + dx + 0.3, y + dy, INK, 0.5, 0.25)
    else:
        for i, q in enumerate((0, 0.35, 0.5, 0.5, 0.35, 0)):
            s.px(x - 0.6 + i * 0.45, y + 0.3 + q, "#e6d2c0" if dark else "#4a2a28", 0.46, 0.3)


def cow(look, k=1, graze=0.0, step=(0, 0, 0, 0), open_=1, call=False, nod=(0, 0), tail=0.0, udder=True, bell=True, lie=False):
    R, P, where, F, blaze, E, horns = LOOKS[look]
    s, near = Sp(60, 44, k), k > 1.5
    tex = [(P, where)] if P is not None else None
    u = 3.5
    feet = u + 37
    if lie:  # the body rests on the ground, with the legs folded beside it
        u += 11
        graze, nod = 0.0, (nod[0] + 0.5, nod[1] + 4)
    # legs, far ones first: x at the top, x of the foot
    for i, (x, q) in enumerate(((14, -0.6), (35, 0.6), (8.5, -0.8), (33.5, 0.4)) if not lie else ()):
        front, dx = i > 1, step[i]
        z, C, r = (5, np.array(R), 1.0) if front else (-6, np.array(R) * 0.72, 0.9)
        lift = max(0, dx) * 0.35
        s.cap([(x, u + 21, z, 4.0 * r), (x + q + dx * 0.5, u + 29, z, 2.2 * r), (x + q + dx, feet - 1 - lift, z, 1.75 * r)], C, g=50 + i, tex=tex if front and look != "belted" else None)
        s.e(x + q + dx + 0.4, feet - 0.4 - lift, z + 0.6, 2.2 * r, 1.3, 1.8, SOOT, g=60 + i)
    if lie:
        s.cap([(34, feet - 5, 6, 3.6), (40.5, feet - 3, 7, 2.3), (45, feet - 1.4, 7, 1.8)], R, g=53).e(46.6, feet - 1.1, 7.4, 2.0, 1.3, 1.6, SOOT, g=63)
        s.e(11, feet - 6, 7, 6.5, 5.4, 3, R, tex=tex, g=52).cap([(12, feet - 2.4, 8, 2.1), (20, feet - 1.4, 8, 1.7)], R, g=54).e(21.8, feet - 1.1, 8.4, 1.9, 1.2, 1.6, SOOT, g=62)
    # the tail with its tuft
    T = P if look in ("rust", "black") else R
    s.cap([(3.6, u + 11, -2, 1.1), (2.0 - tail, u + 18, -2, 0.85), (1.8 - tail * 2.6, u + 25 - abs(tail), -2, 0.8)], T)
    s.e(1.9 - tail * 3, u + 27.5 - abs(tail), -2, 1.4, 2.7, 1.4, T, rot=tail * 22)
    # the body: hips, belly and shoulders
    s.e(21, u + 17, 0, 18, 9.0, 9, R, tex=tex, g=1).e(9.6, u + 15.6, 0, 7.4, 9.0, 8, R, tex=tex, g=1).e(33, u + 16.6, 0, 8, 9.2, 8, R, tex=tex, g=1)
    s.e(21, u + 18.6, 0.6, 14, 8.6, 8.8, R, tex=tex, g=1)
    if udder and not lie:
        s.e(16.2, u + 25.6, 3.5, 4.6, 3.3, 3.4, PINK, g=90)
        for x in ((14.0, 18.0) if near else ()):
            s.cap([(x, u + 27.6, 6, 0.85), (x, u + 30.2, 6, 0.65)], PINK, g=91 + int(x))
    # neck and head
    hx, hy = 48 + nod[0] - graze * 1.5, u + 7.8 + graze * 22.5 + nod[1]
    N = F if P is None or look != "mountain" else R
    s.cap([(36, u + 13.6, 1, 7.0), (41.5 + nod[0] * 0.4, u + 11.4 + graze * 9 + nod[1] * 0.4, 2, 5.2), (hx - 2.6, hy + 0.4, 3, 4.2)], N, g=70)
    if bell:  # a red collar with a bell
        cx, cy = 41.6 + nod[0] * 0.4 - graze * 0.6, u + 11.6 + graze * 9 + nod[1] * 0.4
        for i in range(9):
            t = i / 8 * 2 - 1
            s.e(cx + 0.7 + t * (1.4 + graze * 4), cy + t * (5.4 - graze * 3.5) , 8.2 - abs(t) * 2.4, 1.0, 1.15, 1, RED, g=75)
        bx, by = cx + 2.4 + graze * 3, cy + 6.8 - graze * 2.4
        s.e(bx, by, 9.5, 1.7, 1.9, 1.5, GOLD, g=76).e(bx, by + 1.7, 9.6, 2.1, 0.8, 1.6, GOLD, g=77)
    dark = np.asarray(F)[2].mean() < 130
    tip = 14 * graze
    s.e(hx, hy, 5, 4.9, 4.5, 4.4, F, g=71).e(hx + 2.4, hy + 1.7, 5.4, 4.2, 3.6, 3.9, F, g=71, rot=25 + tip)
    if blaze:
        s.e(hx + 2.0, hy - 1.6, 8.4, 1.1, 3.4, 1.5, WHITE, rot=-28, g=71)
    muzzle = SOOT if look in ("fawn", "grey") else PINK
    if look == "fawn":
        s.e(hx + 4.6, hy + 3.0, 6.0, 3.6, 3.2, 3.4, HONEY[[1, 2, 3, 4, 4]], g=71, rot=20)
    mx, my = hx + 5.0, hy + 3.4
    s.e(mx, my, 6.6, 3.3, 2.8, 3.4, muzzle, g=72, rot=20)
    if call:
        s.e(mx - 0.4, my + 2.6, 7.4, 2.3, 1.3, 1.2, ramp("#6a2a34", "#8a3b42", "#b45a5c"), g=74)
    line = "#7a3a44" if muzzle is PINK else "#1c1418"
    if near:
        s.e(mx + 1.3, my - 0.8, 10.4, 0.6, 0.45, 0.3, ramp(line, line, line), g=73, rot=-20)
        if not call:
            s.px(mx - 2.2, my + 1.3, line, 2.6, 0.22).px(mx - 2.5, my + 1.05, line, 0.4, 0.25)
    else:
        s.px(mx + 1, my - 1, line, 1, 1, False)
    ear = 24 * call
    s.e(hx - 5.0, hy - 1.7, 8, 3.5, 1.7, 1.1, E, rot=-14 + ear, g=80)
    if near:
        s.e(hx - 5.1, hy - 1.5, 8.7, 2.3, 0.9, 0.5, PINK, rot=-14 + ear, g=80)
    if horns:
        s.cap([(hx - 1.6, hy - 3.8, 4, 1.15), (hx - 1.0, hy - 6.4, 4.4, 0.85), (hx + 0.6, hy - 8.0, 4.8, 0.45)], TAN, g=81)
    else:  # a tuft of hair
        for i in range(5):
            s.e(hx - 1.6 + i * 0.7, hy - 4.2 - (i % 2) * 0.5, 5.4, 1.3, 1.3, 1.2, F, g=82 + i if near else 82)
    eye(s, hx + (0.0 if near else 0), hy - 1.2, dark, k, open_)
    return s


def calf(look, k=1, step=(0, 0, 0, 0), open_=1, call=False, nod=(0, 0), tail=0.0, hop=0.0):
    R, P, where, F, blaze, E, _ = LOOKS[look]
    s, near = Sp(38, 38, k), k > 1.5
    tex = [(P, lambda x, y: where(x * 1.35 + 4, y * 1.2))] if P is not None else None
    u = 4 - hop
    for i, (x, q) in enumerate(((10.5, -0.8), (21, 0.5), (7.6, -0.6), (19.6, 0.3))):
        front, dx = i > 1, step[i]
        z, C = (4, np.array(R)) if front else (-4, np.array(R) * 0.72)
        s.cap([(x, u + 17, z, 2.7), (x + q + dx * 0.5, u + 24, z, 1.6), (x + q + dx, u + 30.6 - max(0, dx) * 0.3, z, 1.35)], C, g=50 + i)
        s.e(x + q + dx + 0.3, u + 31.6 - max(0, dx) * 0.3, z + 0.5, 1.7, 1.1, 1.5, SOOT, g=60 + i)
    T = P if look in ("rust", "black") else R
    s.cap([(4.4, u + 12, -2, 0.9), (2.6 - tail, u + 16.5 - tail, -2, 0.75), (2.2 - tail * 2, u + 20.5 - tail * 2.5, -2, 0.7)], T).e(2.1 - tail * 2.3, u + 21.6 - tail * 2.6, -2, 1.1, 1.8, 1.1, T)
    s.e(13.6, u + 14.6, 0, 9.6, 5.7, 5.6, R, tex=tex, g=1).e(8, u + 14, 0, 4.8, 5.5, 5, R, tex=tex, g=1).e(20, u + 14, 0, 5, 5.7, 5, R, tex=tex, g=1)
    nx, ny = nod
    hx, hy = 27.5 + nx, u + 6.2 + ny
    s.cap([(20.5, u + 12, 1, 4.4), (hx - 2.4, hy + 2, 2, 3.3)], F, g=70)
    s.e(hx, hy, 5, 4.3, 4.1, 4, F, g=71).e(hx + 1.9, hy + 1.5, 5.3, 3.4, 3.1, 3.3, F, g=71, rot=22)
    if blaze:
        s.e(hx + 1.7, hy - 1.5, 8.0, 0.95, 2.9, 1.2, WHITE, rot=-28, g=71)
    muzzle = SOOT if look in ("fawn", "grey") else PINK
    mx, my = hx + 3.9, hy + 2.6
    s.e(mx, my, 6.2, 2.6, 2.1, 2.7, muzzle, g=72, rot=18)
    line = "#7a3a44" if muzzle is PINK else "#1c1418"
    if call:
        s.e(mx - 0.3, my + 1.9, 7, 1.7, 1, 1, ramp("#6a2a34", "#8a3b42", "#b45a5c"), g=74)
    if near:
        s.e(mx + 1.0, my - 0.6, 9.4, 0.45, 0.35, 0.3, ramp(line, line, line), g=73)
        if not call:
            s.px(mx - 1.6, my + 1.0, line, 1.9, 0.2).px(mx - 1.9, my + 0.8, line, 0.35, 0.2)
    else:
        s.px(mx + 1, my - 1, line, 1, 1, False)
    s.e(hx - 4.6, hy - 0.6, 8, 3.5, 1.7, 1, E, rot=-16 + 26 * call, g=80)
    if near:
        s.e(hx - 4.7, hy - 0.4, 8.7, 2.4, 0.95, 0.5, PINK, rot=-16 + 26 * call, g=80)
    for i in range(5):
        s.e(hx - 1.4 + i * 0.6, hy - 3.8 - (i % 2) * 0.4, 5.4, 1.15, 1.1, 1.1, F, g=82 + i if near else 82)
    eye(s, hx, hy - 1.0, np.asarray(F)[2].mean() < 130, k, open_)
    return s


MOO = [
    " kkkkkkkkkkkkkkkkkkkk ",
    "k....................k",
    "k..x...x..........x..k",
    "k..xx.xx..x..x....x..k",
    "k..x.x.x..x..x....x..k",
    "k..x...x..x..x....x..k",
    "k..x...x..x..x.......k",
    "k..x...x...xx.x...x..k",
    "k....................k",
    " kkkkk..kkkkkkkkkkkkk ",
    "    k..k              ",
    "    k.k               ",
    "    kk                "]

WALKS = ((2.2, -2.2, -2.2, 2.2), (0.4, 0.4, 0.4, 0.4), (-2.2, 2.2, 2.2, -2.2), (0.4, 0.4, 0.4, 0.4))
IDLE = (0, 0, 0, 0, 0, 1, 0, 0, 2, 3, 2, 3, 0, 0, 0, 4, 4, 4, 0)
CLOSE = 2.6


def pail(n):
    """The milk pail from near. n is how full it is, 0 to 4."""
    c = Cv(40, 40)
    steel = ramp("#5b6676", "#8492a2", "#aebac4", "#d3dbde", "#f4f6f4")
    for i in range(41):  # the handle hangs in a bow
        a = i / 40 * np.pi
        c.r(19 - np.cos(a) * 16, 12 - np.sin(a) * 9, 2, 2, steel[1])
    for y in range(24):
        half = 16 - y * 0.2
        for x in range(int(-half), int(half) + 1):
            t = x / half
            c.r(20 + x, 13 + y, 1, 1, steel[int(np.clip(3.4 - (t + 0.35) ** 2 * 3.2, 0, 4))])
    for y in (18, 31):
        half = int(16 - (y - 13) * 0.2)
        c.r(20 - half, y, 2 * half + 1, 1, steel[1]).r(20 - half, y + 1, half, 1, steel[4])
    yy, xx = np.mgrid[0:40, 0:40]
    inside = ((xx - 20) / 15.0) ** 2 + ((yy - 13) / 4.6) ** 2
    c.t(0, 0, np.broadcast_to(steel[4], (40, 40, 3)), inside <= 1.18)
    c.t(0, 0, np.broadcast_to(steel[0], (40, 40, 3)), inside <= 0.92)
    if n:
        q = 0.42 + 0.12 * n
        low = 13 + (4 - n) * 0.7
        milk = ((xx - 20) / (15 * q ** 0.35)) ** 2 + ((yy - low) / (4.6 * q ** 0.5)) ** 2 <= 0.92
        milk &= inside <= 0.92
        c.t(0, 0, np.broadcast_to(ramp("#fffaf0")[0], (40, 40, 3)), milk)
        c.r(12, int(low), 4, 1, "#e4e2dc").r(23, int(low) + 1, 5, 1, "#e4e2dc")
    return c.im()


def build():
    at = Atlas("cows", 1536)

    def add(name, sprites, foot, k, ms, order=None, trim=True):
        names = [f"{name}.{i}" for i in range(len(sprites))]
        for n, s in zip(names, sprites):
            at.add(n, s.out(inner=2.2), int(round(foot[0] * k)) + 1, int(round(foot[1] * k)) + 1, trim=trim)
        at.anim(name, [names[i] for i in order or range(len(names))], ms)

    def small(name, k, **o):
        foot = (22, 41.5)
        q = lambda **p: cow(k=k, **{**o, **p})
        add(name + ".idle", [q(), q(open_=0), q(tail=1), q(tail=-0.5), q(nod=(-0.6, 0.8))], foot, k, 190, IDLE)
        add(name + ".walk", [q(step=w, nod=(0, 0.6 * (i % 2)), tail=0.4 * (i % 2)) for i, w in enumerate(WALKS)], foot, k, 190)
        add(name + ".peck", [q(graze=1), q(graze=1, nod=(0.9, -0.6)), q(graze=1, tail=0.8)], foot, k, 420, (0, 1, 0, 1, 0, 2))
        add(name + ".cluck", [q(nod=(0, -1)), q(nod=(0.6, -2), call=True)], foot, k, 260, (0, 1, 1, 1, 0, 0))
        if k == 1:
            add(name + ".sleep", [q(lie=True, open_=0), q(lie=True, open_=0, nod=(0.3, 0.9))], foot, k, 1100)

    def large(name, k, foot, q):
        at.add(name + ".close", q().out(), int(foot[0] * k) + 1, int(foot[1] * k) + 1, trim=False)
        add(name + ".close.idle", [q(), q(open_=0), q(nod=(0.5, -0.5)), q(tail=0.8)], foot, k, 200, (0, 0, 0, 0, 0, 1, 0, 0, 3, 0, 3, 0, 2, 2, 2, 2, 2), False)
        add(name + ".close.happy", [q(open_=0, nod=(0.2, 0.6)), q(open_=0, nod=(0.7, 1.1), tail=0.6)], foot, k, 320, None, False)

    for look in LOOKS:
        n = "cow." + look
        small(n, 1, look=look)
        small(n + ".young", 0.8, look=look, udder=False, bell=False)
        large(n, CLOSE, (22, 41.5), lambda **p: cow(look, k=CLOSE, **p))
        m, foot, k = "calf." + look, (14, 36), 0.85
        q = lambda **p: calf(look, k=k, **p)
        add(m + ".idle", [q(), q(open_=0), q(tail=1), q(tail=0.3)], foot, k, 160, (0, 0, 0, 0, 1, 0, 0, 0, 2, 3, 2, 3, 0, 0))
        add(m + ".walk", [q(step=(2, -2, -2, 2), hop=1.2), q(hop=0), q(step=(-2, 2, 2, -2), hop=1.2), q(hop=0)], foot, k, 120)
        add(m + ".cluck", [q(nod=(0, -1)), q(nod=(0.3, -1.4), call=True, tail=0.6)], foot, k, 200)
        large(m, 3.0, foot, lambda **p: calf(look, k=3.0, **p))
    at.add("cow.shadow", *ground_shadow(38, 9))
    at.add("cow.young.shadow", *ground_shadow(30, 7))
    at.add("calf.shadow", *ground_shadow(18, 5))
    at.add("moo", pixels(MOO, dict(zip("k.x", ("#3b2430", "#fbf0d9", "#8a3b32"))), line=False), 6, 14)
    for i in range(5):
        at.add(f"pail.{i}", pail(i), trim=False)
    at.save()


if __name__ == "__main__":
    build()
