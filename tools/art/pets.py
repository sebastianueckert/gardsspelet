"""The farm dog, small in the yard, and the cat and the dog large for the page where they are stroked.
The small cat is in animals.py.

Everything faces right. The anchor is the ground between the feet.
"""
import numpy as np

from animals import pixels
from atlas import Atlas, ground_shadow
from sprites import BLK, OR, PINK, WHITE, Sp, ramp

# A Danish-Swedish farmdog: white, with brown and black patches.
TAN = ramp("#5a2f22", "#84492c", "#ad6a3a", "#cc8a50", "#e6ad72")
NIGHT = ramp("#1c1722", "#2c2430", "#43363f", "#5d4b50", "#7c6764")
BROWN = ramp("#3a201e", "#5a3226", "#7c4830", "#9a613e", "#b87e54")
FAR = np.array(WHITE) * 0.78
RED = ramp("#5a1a2a", "#8c2a30", "#bd4238", "#dc6a4a", "#f0986a")
GOLD = ramp("#7a4a22", "#ad7428", "#dba23a", "#f3c95c", "#ffe99a")
TABBY = ramp("#6b2f22", "#8c4226", "#b0602e", "#cc7c40", "#e09a58")
CREAM = ramp("#a8764e", "#cfa070", "#ecc898", "#fbe6c4", "#fff6e2")
INK = "#140e16"


def patch(*spots):
    """Patches of colour: (x, y, width, height, colour)."""
    return [(c, lambda X, Y, x=x, y=y, a=a, b=b: ((X - x) / a) ** 2 + ((Y - y) / b) ** 2 + 0.14 * np.sin(X * 1.7 + Y) < 1) for x, y, a, b, c in spots]


def dog_head(s, x, y, k=1, eye=1, tongue=0.0, ears=0.0):
    """Brown over the eyes with a white stripe between them, folded ears and a black nose."""
    big = k > 2
    s.cap([(x - 1.6, y - 2.6, 3, 1.5), (x - 3.6 - ears, y - 2.4 + ears * 0.6, 3.4, 1.2), (x - 3.9 - ears, y - 0.6 + ears * 0.2, 3.8, 0.9)], BROWN * 0.75)  # the far ear
    s.e(x, y, 5, 4.2, 3.8, 3.4, TAN, g=400, tex=[(WHITE, lambda X, Y: abs(X - x - 1.5 - (Y - y) * 0.15) < 0.75 + 0.35 * np.maximum(0, Y - y + 1))])
    s.cap([(x + 2.0, y + 1.5, 6.2, 2.2), (x + 4.4, y + 1.9, 6.6, 1.7)], WHITE, g=400)
    if tongue:
        s.cap([(x + 3.6, y + 3.2, 6.4, 0.9), (x + 3.9, y + 3.4 + 1.9 * tongue, 6.8, 0.9)], PINK)
    s.cap([(x + 1.6, y + 3.1, 6.2, 1.1), (x + 4.0, y + 3.3, 6.0, 0.8)], WHITE, g=401 if big else 400)
    if big:  # the near ear is folded: it stands up a little and the tip hangs forward
        s.cap([(x - 2.2, y - 2.6, 8, 1.3), (x - 3.4 - ears, y - 2.5 + ears * 0.3, 9, 1.45), (x - 3.5 - ears * 1.3, y - 0.2 + ears * 0.2, 9.6, 1.5), (x - 2.9 - ears * 1.3, y + 1.9 + ears * 0.1, 9.8, 0.75)], BROWN, g=420)
    else:
        s.cap([(x - 1.0, y - 2.8, 7, 1.4), (x - 2.4 - ears, y - 2.2 + ears * 0.5, 9, 1.5), (x - 2.6 - ears * 1.2, y + 0.4 + ears * 0.2, 9.4, 1.2)], BROWN)
    if big:
        s.e(x + 5.7, y + 0.9, 8.6, 1.05, 0.8, 0.8, BLK, g=402).px(x + 5.5, y + 0.45, "#a89aa4", 0.4, 0.2)
        for ex in (-0.2, 3.3):
            if eye:
                s.e(x + ex + 0.1, y - 0.5, 10, 0.95, 1.1, 0.4, ramp("#3a1a18", "#5a2e20", "#7a4426"), g=410).e(x + ex + 0.15, y - 0.45, 11, 0.62, 0.8, 0.3, BLK, lift=-0.6, g=411)
                s.px(x + ex + 0.15, y - 1.05, "#ffffff", 0.55, 0.55)
                s.px(x + ex - 0.4, y - 2.3, "#f0c48c", 1.1, 0.5)
            else:
                for i, q in enumerate((0.0, 0.3, 0.42, 0.3, 0.0)):
                    s.px(x + ex - 0.75 + i * 0.36, y - 0.4 - q, "#35191a", 0.4, 0.28)
        s.px(x + 5.3, y + 2.0, "#5a3a40", 0.24, 0.8).px(x + 2.8, y + 2.95, "#5a3a40", 2.2, 0.24).px(x + 2.4, y + 2.7, "#5a3a40", 0.5, 0.24)
        for dx, dy in ((2.6, 1.7), (3.3, 2.2), (2.3, 2.3)):
            s.px(x + dx, y + dy, "#9a8a90", 0.2, 0.2)
    else:
        s.px(x + 5, y + 0.6, INK, 2, 1)
        s.px(x, y - 0.6, INK if eye else "#5a2f22", 1, 1).px(x + 3, y - 0.6, INK if eye else "#8a6a5a", 1, 1)


def dog_sit(k=1, eye=1, wag=0.0, tongue=0.0, nod=(0, 0), ears=0.0, breath=0.0):
    s = Sp(30, 31, k)
    b = breath * 0.35
    s.cap([(7.4, 26.2, -2, 1.5), (4.6, 25.2 - abs(wag), -2, 1.2), (2.6 - 0.3 * wag, 22.6 - wag * 1.6, -2, 0.8)], WHITE)
    s.e(10.8, 22.4, 0, 5.4 + b * 0.5, 5.8, 4.4, WHITE, g=1, tex=patch((8.2, 19.6, 4.0, 4.2, NIGHT)))
    s.cap([(12.4, 19.4 - b, 0.6, 4.8 + b), (15, 14, 1, 3.7)], WHITE, g=1, tex=patch((10.2, 14.8, 3.2, 3.6, TAN)))
    s.cap([(17.2, 18.4, -1, 1.7), (18.4, 24, -1, 1.3), (18.6, 27.6, -1, 1.15)], FAR).e(19.6, 28.2, -1, 1.7, 0.95, 1.2, FAR)
    s.cap([(14.8, 18.6, 3, 2.1), (15.6, 23.6, 3, 1.5), (15.6, 27.6, 3, 1.3)], WHITE).e(16.7, 28.4, 3.4, 2.0, 1.05, 1.3, WHITE)
    s.e(10.4, 24.2, 3.6, 4.0, 4.0, 2.4, WHITE, g=2, tex=patch((8.6, 22.0, 2.6, 2.0, NIGHT))).e(11.8, 28.3, 4, 3.0, 1.15, 1.2, WHITE, g=3)
    if k > 2:
        for x in (15.9, 16.9, 17.8):
            s.px(x, 28.2, "#a49498", 0.2, 0.9)
        for x in (12.7, 13.7):
            s.px(x, 28.1, "#a49498", 0.2, 0.8)
    hx, hy = 16.6 + nod[0], 8.0 + nod[1]
    s.cap([(14.9, 13.6, 2, 3.3), (hx - 0.8, hy + 2.4, 3, 2.7)], WHITE, g=1, tex=patch((11.4, 12.0, 2.6, 3.0, TAN)))
    s.cap([(12.3, 13.9, 4.6, 0.85), (15.0, 15.1, 5.4, 0.9), (18.2, 13.7, 4.4, 0.85)], RED)
    if k > 2:
        s.e(15.8, 16.6, 7, 1.1, 1.2, 0.7, GOLD)
    else:
        s.px(16, 16, "#f3c95c")
    dog_head(s, hx, hy, k, eye, tongue, ears)
    return s


def dog_lie(breath):
    """Asleep with the nose on its paws."""
    s = Sp(36, 18)
    b = (0, 0.3, 0.6, 0.3)[breath]
    s.cap([(5.6, 13, -1, 1.3), (2.8, 14.2, 1, 1.1), (2.6, 15.6, 2, 0.8)], WHITE)
    s.e(13, 10.8 - b * 0.5, 0, 9.0, 5.0 + b * 0.5, 4.2, WHITE, g=1, tex=patch((9.4, 7.6, 4.6, 4.0, NIGHT), (19, 7, 3.0, 2.6, TAN)))
    s.e(8.6, 12.4, 2.4, 4.4, 3.5, 2.4, WHITE, tex=patch((7.6, 9.8, 3.2, 1.8, NIGHT)))
    s.cap([(9, 15.4, 3.4, 1.15), (13, 15.6, 3.6, 1.1)], WHITE).cap([(20, 14.8, 2, 1.5), (30, 15.4, 2, 1.1)], WHITE)
    s.cap([(20, 11.4, 2, 3.4), (22.4, 11.4, 2.6, 2.8)], WHITE, g=1).cap([(20.6, 8.8, 5, 0.8), (21.4, 13.6, 6, 0.8)], RED)
    dog_head(s, 25, 11.2, eye=0)
    return s.out()


def dog_walk(f, run=False):
    s = Sp(42, 29)
    a = f * np.pi / 2
    up = (1.6 if run else 0.5) * abs(np.sin(a))
    reach, high = (4.6, 2.6) if run else (2.6, 1.6)

    def leg(x, phase, z, R):
        k, lift = np.sin(a + phase), high * max(0, np.cos(a + phase))
        s.cap([(x, 16 - up, z, 2.1), (x + k * reach * 0.4 - 0.2, 20.4 - up * 0.4, z, 1.35), (x + k * reach, 25.4 - lift, z, 1.1)], R)
        s.e(x + k * reach + 0.8, 26 - lift, z + 0.2, 1.5, 0.9, 1.1, R)

    far = (np.pi, 0) if not run else (0.5, np.pi + 0.5)
    near = (0, np.pi) if not run else (0, np.pi)
    leg(11.6, far[0], -3, FAR), leg(25, far[1], -3, FAR)
    wag = 1.2 * np.sin(a)
    s.cap([(8.6, 12.6 - up, -1, 1.4), (5.8, 9.6 - up, -1, 1.2), (4.6 + wag, 6.6 - up, -1, 0.8)], WHITE)
    s.e(17, 14 - up, 0, 9.4, 4.5, 4.2, WHITE, g=1, tex=patch((12.4, 11.6 - up, 4.6, 4.2, NIGHT))).e(24, 13.8 - up, 0.5, 4.8, 4.9, 4.2, WHITE, g=1, tex=patch((23.6, 9.6 - up, 3.0, 2.8, TAN)))
    leg(11, near[0], 2, WHITE), leg(24.4, near[1], 2, WHITE)
    s.cap([(26, 12 - up, 2, 3.4), (29.4, 9 - up, 3, 2.7)], WHITE, g=1)
    s.cap([(26.2, 8.6 - up, 5, 0.85), (28.6, 12 - up, 6, 0.9), (31, 12.2 - up, 5, 0.8)], RED)
    dog_head(s, 31.4, 7.4 - up, tongue=0.9 if run else 0, ears=0.9 * (f % 2) if run else 0.3 * (f % 2))
    return s.out()


def cat_close(k, eye=1.0, tip=0, nod=(0, 0), breath=0.0, lean=0.0):
    """The ginger cat sits, with her tail round her and a cream bib."""
    s = Sp(28, 30, k)
    b = breath * 0.3
    def bars(freq, skew, top=-99, low=99):
        return [(TABBY, lambda X, Y: (np.sin(X * freq + Y * skew) > 0.62) & (Y > top) & (Y < low))]
    s.e(11.4, 21.2, 0, 6.2 + b, 6.4, 4.6, OR, g=1, tex=bars(0.5, 1.5))
    s.cap([(13, 18.6, 0.6, 4.9 + b), (15.4 + lean * 0.4, 12.4, 1, 3.5)], OR, g=1, tex=bars(0.35, 1.6))
    s.e(16.6 + lean * 0.3, 16.4, 4.4, 2.5, 4.4, 1.4, CREAM, g=4)
    s.cap([(18.4, 18.4, 0, 1.6), (18.8, 24.6, 0, 1.3)], np.array(OR) * 0.85).e(19.6, 26.3, 0.4, 1.8, 1.1, 1.2, CREAM)
    s.cap([(15.2, 18.4, 3.4, 1.9), (15.6, 24.6, 3.4, 1.45)], OR, tex=bars(0.1, 1.9, low=23)).e(16.4, 26.5, 4, 2.0, 1.2, 1.3, CREAM)
    s.e(10.6, 23.0, 3.4, 4.2, 3.9, 2.4, OR, g=2, tex=bars(0.9, 1.3))
    t = (0, 0.8, 1.6)[tip]
    s.cap([(5.6, 24.4, 2, 1.4), (5.0, 26.6, 4, 1.45), (9, 27.6, 5.4, 1.45), (13.2, 27.3 - t * 0.5, 6.4, 1.3)], OR, tex=bars(1.9, 0.1)).cap([(13.2, 27.3 - t * 0.5, 6.4, 1.3), (14.8, 26.7 - t, 6.6, 0.9)], CREAM)
    for x in (16.0, 17.0):
        s.px(x, 26.5, "#b98a68", 0.2, 0.7)
    x, y = 16.4 + nod[0] + lean, 8.2 + nod[1]
    for ex, z, R in ((-2.9, 4, OR), (3.0, 4, OR)):
        side = np.sign(ex)
        for i in range(7):
            w = 2.9 * (1 - i / 6.8)
            s.cap([(x + ex - w * 0.7, y - 2.2 - i * 0.52, z, 0.55), (x + ex + w * 0.7, y - 2.2 - i * 0.52, z, 0.55)], R, g=500 + int(side))
        for i in range(4):
            w = 1.7 * (1 - i / 4.4)
            s.cap([(x + ex - w * 0.6, y - 2.7 - i * 0.55, z + 2, 0.3), (x + ex + w * 0.6, y - 2.7 - i * 0.55, z + 2, 0.3)], PINK, g=510 + int(side))
    s.e(x, y, 5, 5.0, 4.2, 3.8, OR, g=520)
    s.e(x - 2.6, y + 1.3, 5.4, 2.6, 2.4, 2.6, OR, g=520).e(x + 2.8, y + 1.3, 5.4, 2.5, 2.4, 2.6, OR, g=520)
    s.e(x - 0.9, y + 2.2, 7.6, 1.7, 1.35, 1.5, CREAM, g=521).e(x + 1.3, y + 2.2, 7.6, 1.7, 1.35, 1.5, CREAM, g=521).e(x + 0.2, y + 3.3, 7.0, 1.3, 0.8, 1.2, CREAM, g=521)
    for dx, h in ((-1.3, 1.5), (0.1, 2.0), (1.5, 1.5)):  # the M of a tabby
        s.px(x + dx, y - 3.8, "#8c4226", 0.42, h)
    for dy in (0.9, 1.9):
        s.px(x - 4.9, y + dy, "#9c4c2a", 1.2, 0.34).px(x + 4.0, y + dy, "#9c4c2a", 1.1, 0.34)
    for ex in (-2.1, 2.2):
        if eye > 0.5:
            s.e(x + ex, y + 0.1, 11, 1.2, 1.2, 0.4, ramp("#4c6a2c", "#7a9a38", "#a8c04c", "#d0dc74"), g=530).e(x + ex + 0.1, y + 0.1, 12, 0.5, 0.95, 0.3, BLK, lift=-0.6, g=531)
            s.px(x + ex + 0.1, y - 0.6, "#ffffff", 0.4, 0.4)
            for i, q in enumerate((0.5, 0.15, 0, 0, 0.15, 0.5)):
                s.px(x + ex - 1.25 + i * 0.42, y - 1.25 + q, "#54241e", 0.44, 0.26)
        else:
            for i, q in enumerate((0, 0.35, 0.55, 0.55, 0.35, 0)):
                s.px(x + ex - 1.2 + i * 0.4, y + 0.5 - q, "#54241e", 0.44, 0.3)
    s.e(x + 0.2, y + 1.35, 11, 0.62, 0.42, 0.4, PINK, g=540)
    s.px(x + 0.1, y + 1.8, "#8a4a40", 0.24, 0.6)
    for i, q in enumerate((0, 0.25, 0.25, 0, 0, 0.25, 0.25, 0)):
        s.px(x - 1.2 + i * 0.35, y + 2.35 + q, "#8a4a40", 0.37, 0.24)
    for side in (-1, 1):
        for dy, sl in ((1.7, -0.12), (2.4, 0.06)):
            for i in range(8):
                s.px(x + 0.2 + side * (2.9 + i * 0.42), y + dy + sl * i, "#fff6e2", 0.42, 0.18)
    return s


# The same bubble as the hens have, with other words.
LETTERS = {
    "m": ("", "", "xxxx.", "x.x.x", "x.x.x", "x.x.x", "x.x.x", ""), "j": ("..x", "", "..x", "..x", "..x", "..x", "x.x", ".x."), "a": ("", "", ".xx.", "...x", ".xxx", "x..x", ".xxx", ""),
    "u": ("", "", "x..x", "x..x", "x..x", "x..x", ".xxx", ""), "v": ("", "", "x...x", "x...x", ".x.x.", ".x.x.", "..x..", ""), "o": ("", "", ".xx.", "x..x", "x..x", "x..x", ".xx.", ""),
    "f": (".xx", "x..", "xxx", "x..", "x..", "x..", "x..", ""), "n": ("", "", "xxx.", "x..x", "x..x", "x..x", "x..x", ""), "g": ("", "", ".xxx", "x..x", "x..x", ".xxx", "...x", ".xx."), "ä": ("x..x", "", ".xx.", "...x", ".xxx", "x..x", ".xxx", ""),
    "!": ("x", "x", "x", "x", "x", "", "x", ""),
}


def bubble(word):
    wide = {c: max(map(len, LETTERS[c])) for c in word}
    rows = ["." + ".".join(LETTERS[c][i].ljust(wide[c], ".") for c in word) + "." for i in range(8)]
    w = len(rows[0]) + 2
    frame = [" " + "k" * w + " "] + ["k" + r + "k" for r in ["." * w] + ["." + r + "." for r in rows] + ["." * w]]
    frame += [" kk..." + "k" * (w - 5) + " ", "  k.k", "  kk"]
    return pixels(frame, dict(zip("k.x", ("#3b2430", "#fbf0d9", "#8a3b32"))), line=False)


def build():
    at = Atlas("pets", 1024)

    def add(name, frames, anchor, ms, order=None, trim=True):
        names = [f"{name}.{i}" for i in range(len(frames))]
        for n, im in zip(names, frames):
            at.add(n, im, *anchor, trim=trim)
        at.anim(name, [names[i] for i in order or range(len(names))], ms)

    small = 0.86
    foot = (int(14 * small) + 1, int(29 * small) + 1)
    sit = lambda **p: dog_sit(small, **p).out()
    frames = [sit(), sit(eye=0), sit(wag=1), sit(wag=-0.6), sit(nod=(0.8, 0.3)), sit(tongue=1, wag=0.6)]
    order = (0, 0, 0, 0, 1, 0, 0, 2, 3, 2, 3, 0, 0, 4, 4, 4, 0, 5, 5, 5, 5)
    add("dog.sit", frames, foot, 190, order)
    at.anim("dog.idle", [f"dog.sit.{i}" for i in order], 190)
    add("dog.glad", [sit(wag=1.4, tongue=1), sit(wag=-1, tongue=1, nod=(0, -0.4))], foot, 120)
    add("dog.sleep", [dog_lie(i) for i in range(4)], (16, 17), 640)
    add("dog.walk", [dog_walk(i) for i in range(4)], (19, 27), 130)
    add("dog.run", [dog_walk(i, True) for i in range(4)], (19, 27), 85)
    at.add("dog.shadow", *ground_shadow(24, 6))

    k, foot = 3.6, (int(14 * 3.6) + 1, int(29 * 3.6) + 1)
    large = lambda **p: dog_sit(k, **p).out()
    at.add("dog.close", large(), *foot, trim=False)
    add("dog.close.idle", [large(), large(breath=1), large(eye=0), large(nod=(0.7, 0.5), ears=0.4), large(tongue=1, wag=1), large(tongue=1, wag=-0.8)], foot, 180,
        (0, 0, 0, 1, 1, 1, 0, 2, 0, 0, 1, 1, 3, 3, 3, 3, 0, 4, 5, 4, 5, 4, 5), False)
    add("dog.close.happy", [large(eye=0, tongue=1, wag=1.6, nod=(0.2, -0.6)), large(eye=0, tongue=1, wag=-1, nod=(0.5, -0.2), ears=0.5)], foot, 170, None, False)

    k, foot = 3.8, (int(14 * 3.8) + 1, int(28 * 3.8) + 1)
    large = lambda **p: cat_close(k, **p).out()
    at.add("cat.close", large(), *foot, trim=False)
    add("cat.close.idle", [large(), large(breath=1), large(eye=0), large(tip=1), large(tip=2), large(nod=(0.9, 0.3))], foot, 190,
        (0, 0, 0, 1, 1, 1, 0, 2, 0, 0, 3, 4, 3, 0, 1, 1, 0, 5, 5, 5, 5, 0), False)
    add("cat.close.happy", [large(eye=0, nod=(0, -0.3)), large(eye=0, lean=0.7, nod=(0, 0.2), breath=1), large(eye=0, lean=1.2, nod=(0, 0.6), breath=1, tip=1), large(eye=0, lean=0.7, nod=(0, 0.2))], foot, 280, None, False)
    at.add("woof", bubble("voff!"), 3, 14)
    at.add("meow", bubble("mjau!"), 3, 14)
    at.add("neigh", bubble("gnägg!"), 3, 14)
    at.save()


if __name__ == "__main__":
    build()
