"""The fox that sneaks round the henhouse. It is curious and shy, never dangerous.

Everything faces right. The anchor is the ground between the feet.
"""
import numpy as np

from atlas import Atlas, ground_shadow
from sprites import WHITE, Sp, ramp

COAT = ramp("#6b2a1e", "#96401f", "#c25c26", "#e07f35", "#f2a255")
FAR = ramp("#4a1f1c", "#6b2e1e", "#8c4222", "#a8582c", "#bd6f3c")
SOCK = ramp("#1c141c", "#2c2028", "#3e2e34", "#544044", "#6a5454")
INK, AMBER = "#1a1018", "#f0b840"
FOOT = (20, 25)


def tail(s, x, y, swing=0.0, up=0.0):
    """Thick, with a white tip."""
    p = [(x, y, -2, 1.7), (x - 4, y + 0.6 - up * 0.6, -2, 3.0), (x - 8.5, y + 1.4 - up + swing, -2, 3.2), (x - 12, y + 1.6 - up * 1.5 + swing * 1.6, -2, 2.1), (x - 14.2, y + 1.2 - up * 2 + swing * 2, -2, 1.0)]
    s.cap(p, COAT, tex=[(WHITE, lambda X, Y: X < x - 10.4)])


def head(s, x, y, eye=1, ears=0.0):
    """Pointed ears and nose, white cheeks. `ears` lays them back."""
    for ex, z, R in ((-1.6, 3, FAR), (2.0, 6.5, COAT)):
        s.cap([(x + ex, y - 2, z, 1.7), (x + ex - 0.4 - ears * 2.2, y - 6.2 + ears * 2.4, z, 0.7)], R)
        s.px(x + ex - 0.6 - ears * 2.2, y - 7 + ears * 2.4, INK, 1, 2)
    s.e(x, y, 5, 4.2, 3.5, 3.2, COAT)
    s.cap([(x + 2.6, y + 1.2, 6, 2.0), (x + 6.4, y + 2.1, 6, 1.0)], COAT)
    s.cap([(x - 1.2, y + 2.6, 7, 1.4), (x + 2.6, y + 2.9, 7.4, 1.2), (x + 5.4, y + 3.1, 7.2, 0.7)], WHITE)
    s.px(x + 7, y + 1, INK, 1, 1)
    if eye:
        s.px(x + 1, y - 1, INK, 2, 2).px(x + 2, y - 1, AMBER)
    else:
        s.px(x + 1, y, INK, 2, 1)


def walk(f, crouch=0.0, eye=1, ears=0.0):
    """Four steps. `crouch` makes it sneak with its belly low."""
    s = Sp(46, 28)
    a = f * np.pi / 2
    up = 0.6 * abs(np.sin(a)) - crouch * 2.6

    def leg(x, phase, z, R):
        k, lift = np.sin(a + phase), 1.6 * max(0, np.cos(a + phase))
        s.cap([(x, 16 - up, z, 2.3), (x + k * 1.4, 19.5, z, 1.4)], R)
        s.cap([(x + k * 1.4, 19.8, z, 1.35), (x + k * 3, 24.2 - lift, z, 1.05), (x + k * 3 + 0.9, 24.6 - lift, z, 1.0)], SOCK)

    leg(15, np.pi, -3, FAR), leg(27.5, 0, -3, FAR)
    tail(s, 13, 13 - up, 0.5 * np.sin(a))
    s.e(20.5, 14 - up, 0, 9.6, 4.3, 4, COAT).e(27, 13.6 - up, 0.6, 5, 4.6, 4, COAT)
    s.e(28.6, 16 - up, 2.6, 3.4, 2.7, 2.2, WHITE)
    leg(14.4, 0, 2, COAT), leg(27, np.pi, 2, COAT)
    hy = 9.6 - up + crouch * 2.4
    s.cap([(28, 12.4 - up, 2, 3.4), (32, hy + 1, 3, 2.7)], COAT)
    head(s, 34, hy, eye, ears)
    return s.out()


def run(f):
    """Leaps: gathered, off, stretched, landing."""
    s = Sp(50, 28)
    up, reach = ((0, -3.5), (2.5, 2.5), (3.5, 5.5), (1, 0))[f]
    for x, d, z, R in ((14, -1, -3, FAR), (30, 1, -3, FAR), (13, -1, 2, COAT), (29, 1, 2, COAT)):
        s.cap([(x, 16 - up, z, 2.3), (x + d * reach * 0.6, 19.4 - up * 0.8, z, 1.4)], R)
        s.cap([(x + d * reach * 0.6, 19.6 - up * 0.8, z, 1.3), (x + d * (reach + 0.4), 24.2 - up * (1.3 if reach > 1 else 0.6), z, 1.0)], SOCK)
    tail(s, 12.5, 13 - up, (0.8, 0, -0.8, 0)[f], 1.2)
    s.e(21, 14 - up, 0, 10.4, 4.0, 4, COAT).e(28.6, 13.8 - up, 0.6, 5, 4.3, 4, COAT).e(30, 16 - up, 2.6, 3.3, 2.4, 2.2, WHITE)
    s.cap([(30, 12.6 - up, 2, 3.2), (34.4, 11.4 - up, 3, 2.6)], COAT)
    head(s, 36.5, 10.6 - up, 1, 0.8)
    return s.out()


def sit(eye=1, tip=0.0, look=0.0):
    """Sits and watches the hens with its tail round its feet."""
    s = Sp(40, 30)
    s.e(15, 20.4, 0, 6, 6, 4.4, COAT)
    s.cap([(17, 17, 1, 4.8), (20, 11.6, 1.4, 3.4)], COAT)
    s.e(21.4, 16, 3.4, 2.6, 4.6, 1.8, WHITE)
    s.cap([(20.6, 18, 3, 1.9), (21, 22, 3, 1.4)], COAT).cap([(21, 22, 3, 1.35), (21.2, 26, 3, 1.05), (22.4, 26.4, 3, 1)], SOCK)
    s.e(14.6, 22.4, 4, 4.4, 3.8, 2.4, COAT)
    s.cap([(9.6, 24.6, 2, 1.6), (7, 25.2 - tip * 0.4, 4, 2.4), (11, 26 - tip * 0.3, 6, 2.5), (15.6, 26.2 - tip, 7, 1.9), (18, 25.8 - tip * 1.6, 7, 0.9)], COAT, tex=[(WHITE, lambda X, Y: X > 14.6)])
    head(s, 22 + look, 8 + abs(look) * 0.3, eye)
    return s.out()


def build():
    at = Atlas("fox", 512)

    def add(name, frames, anchor, ms, order=None):
        names = [f"{name}.{i}" for i in range(len(frames))]
        for n, im in zip(names, frames):
            at.add(n, im, *anchor)
        at.anim(name, [names[i] for i in order or range(len(names))], ms)

    add("fox.walk", [walk(i) for i in range(4)], (22, 26), 130)
    add("fox.sneak", [walk(i, 1.0, ears=0.35) for i in range(4)], (22, 26), 190)
    add("fox.run", [run(i) for i in range(4)], (23, 26), 85)
    add("fox.sit", [sit(), sit(0), sit(1, 1.2), sit(1, 0, 1)], (17, 28), 190, (0, 0, 0, 0, 1, 0, 0, 2, 2, 0, 0, 3, 3, 3, 3, 0))
    at.add("fox.shadow", *ground_shadow(24, 6))
    at.save()


if __name__ == "__main__":
    build()
