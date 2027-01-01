"""People: the two farmer girls, drawn from one rig so that they share every pose.

Girl a is a bit taller than girl b. The whole figure is drawn at her own size, with everything
she holds, so hands and tools fit both.

A Pose says where the hips, chest, head, feet and hands are; draw() turns it into
pixels for one girl. All coordinates are those of sprites.girl(): the body stands
at x = 13, the shoulders are at y = 16 and the soles at y = 43.
"""
import os
from dataclasses import dataclass, field
from math import cos, hypot, pi, sin, sqrt

import numpy as np
from PIL import Image

from atlas import Atlas, Sheet, ground_shadow
from sprites import (BLU, BRN, GOLD, GRN2, H, OR, RED, SKIN, TAN, TEAL, WHITE, WOOD, WOOL, Sp, ramp)

SIZE = {"a": 0.9, "b": 0.8}  # real pixels per body unit
K = SIZE["a"]  # the size of the girl being drawn, set by size()
P = 1 / K  # one real pixel, in body units
OX, OY = 24, 16  # free pixels to the left and above; multiples of 4 keep the dithering of girl()
W, HT = 80, 60  # canvas in pixels
STEEL = ramp("#4a5868", "#74879a", "#a3b4bf", "#cfdadb", "#f0f5f0")
EYE, MOUTH, CHEEK = "#2a1820", "#b05a52", "#ea9e86"

DARK_BLOND = ramp("#3a271d", "#5d4029", "#84603a", "#a67f4b", "#c8a069")


def size(who):
    global K, P
    K, P = SIZE[who], 1 / SIZE[who]


def anchor(seated=False):
    """Between the feet on the ground, or the seat under a sitting girl."""
    return OX + round(13 * K) + 1, OY + round((26.8 if seated else 42.8) * K) + 1


LOOKS = {
    "a": dict(hair=DARK_BLOND, top=RED, over=GRN2, legs=BLU, boots=BRN, tie="#97bcd8", hand=SKIN, dress=False),
    "b": dict(hair=DARK_BLOND, top=WHITE, over=TEAL, legs=BRN, boots=RED, tie="#c8483c", hand=SKIN, dress=True),
}
WINTER = {
    "a": dict(top=GRN2, hat=RED, cuff=WOOL, scarf=TAN, hand=RED),
    "b": dict(top=TEAL, hat=WOOL, cuff=TEAL, scarf=RED, hand=WOOL),
}


@dataclass
class Pose:
    """hip, chest and head are moves in whole pixels, feet in units, hands are places (x, y, z).

    The first foot and hand are the viewer's left ones, or the far ones seen from the side.
    """
    view: str = "down"  # down, up or right
    hip: tuple = (0, 0)
    chest: tuple = (0, 0)
    head: tuple = (0, 0)
    feet: tuple = ((0, 0), (0, 0))
    hands: tuple = ((6.2, 27, 1), (20.8, 26.8, 4))
    hair: float = 0  # swing of the ponytail
    face: str = "calm"  # calm, blink or happy
    turned: bool = False  # body from the side, but the face half towards us
    props: list = field(default_factory=list)  # functions that draw on the Figure
    dots: list = field(default_factory=list)  # (x, y, colour): loose pixels such as seeds


class Figure:
    """An Sp canvas with room around the body."""

    def __init__(self):
        self.sp = Sp((W - 2) / K, (HT - 2) / K, K)

    def e(self, x, y, z, a, b, c, colours, **o):
        self.sp.e(x + OX * P, y + OY * P, z, a, b, c, colours, **o)

    def cap(self, points, colours, **o):
        self.sp.cap([(x + OX * P, y + OY * P, z, r) for x, y, z, r in points], colours, **o)

    def px(self, x, y, colour, w=1, h=1):
        """w x h real pixels."""
        self.sp.px((round(x * K) + OX) / K, (round(y * K) + OY) / K, colour, w, h, sc=False)

    def out(self, dots):
        a = np.array(self.sp.out())
        for x, y, colour in dots:
            a[round(y * K) + OY + 1, round(x * K) + OX + 1] = (*H(colour), 255)
        return Image.fromarray(a)


def bend(a, b, length, side, most=9):
    """The knee or elbow between a and b, for two bones of this length. side 1: to the left of a hanging limb."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    d = hypot(dx, dy) + 1e-6
    out = side * min(most, sqrt(max(0, length ** 2 - d * d / 4)))
    return (a[0] + b[0]) / 2 - dy / d * out, (a[1] + b[1]) / 2 + dx / d * out


# ---- body parts ----
def arm(f, look, shoulder, hand, side, z, dark=1.0, most=3.0):
    r = 0.25 if "hat" in look else 0
    ex, ey = bend(shoulder, hand, 5.5, side, most)
    hx, hy, hz = hand
    wx, wy = hx + (ex - hx) * 0.25, hy + (ey - hy) * 0.25
    f.cap([(*shoulder, z, 1.65 + r), (ex, ey, (z + hz) / 2, 1.4 + r), (wx, wy, hz, 1.2 + r)], look["top"] * dark)
    f.e(hx, hy, hz + 0.5, 1.5, 1.5, 1.4, look["hand"] * dark)


def leg(f, look, hip, foot, z, side, most, toe=0.0, dark=1.0):
    """foot is the ankle; toe makes the boot point to the right."""
    kx, ky = bend(hip, foot, 6.1, side, most)
    x, y = foot
    f.cap([(*hip, z, 2.2), (kx, ky, z + 1, 1.8), (x, y, z, 1.5)], look["legs"] * dark)
    f.cap([(x, y + 0.2, z + 1, 1.8), (x - toe * 0.1, y + (3 if toe else 3.4), z + 2, 1.95)], look["boots"] * dark)
    if toe:
        f.e(x + toe, y + 3.6, z + 2, 2.4, 1.65, 2, look["boots"] * dark)


def head(f, look, view, x, y, face, swing):
    """x, y: how far the head has moved from its place in girl()."""
    hair, hat = look["hair"], "hat" in look
    skin, style = look.get("skin", SKIN), look.get("style", "tail")  # tail, short, bun or cap
    e = lambda px, py, *r, **o: f.e(px + x, py + y, *r, **o)
    cap = lambda pts, col: f.cap([(px + x, py + y, z, r) for px, py, z, r in pts], col)
    px = lambda px_, py, *r: f.px(px_ + x, py + y, *r)

    if view == "up":
        e(13, 7.4, 3, 5.3, 5.5, 4, hair)
        if style == "tail":
            cap([(13, 4.6, 6, 1.6), (13.5 + swing * 0.3, 8, 9, 1.9), (13.7 + swing * 0.7, 12.5, 9, 1.7), (13.6 + swing, 17.4, 9, 0.8)], hair)
        elif style == "bun":
            e(13, 3.4, 8, 2.8, 2.6, 2.4, hair)
        if not hat and style == "tail":
            px(12.2, 4, look["tie"], 2)
    elif view == "right":
        e(12.2, 7.4, -1, 5.3, 5.5, 4, hair)
        e(15, 8.6, 2, 3.4, 4.3, 3, skin)
        e(17.5, 9.4, 3, 1.3, 1.5, 1, skin)  # nose
        e(13.6, 4.3, 5, 4.4, 2.2, 2, hair, rot=8)
        e(11, 8, 4, 2.5, 4, 2, hair)
        if style == "tail":
            cap([(8, 4.6, 0, 1.6), (5.4 + swing * 0.3, 6, 0, 1.9), (4.4 + swing * 0.7, 11, 0, 1.6), (4.8 + swing, 15.6, 0, 0.8)], hair)
        elif style == "bun":
            e(7, 4.4, 0, 2.7, 2.6, 2.4, hair)
        if not hat and style == "tail":
            px(6.8, 4, look["tie"], 1, 2)
        eyes(px, (16,), face)
        px(16.6, 11, MOUTH)
        px(14.6, 10, CHEEK)
    else:
        t = 1.4 if view == "turned" else 0
        e(13 - t * 0.4, 7.4, -1, 5.3, 5.5, 4, hair)
        e(13 + t * 0.6, 8.4, 3, 4.2, 4.6, 3, skin)
        e(11.2, 4.4, 5, 3.4, 2.2, 2, hair, rot=-22)
        e(15.6, 4.4, 5, 2.7, 2.1, 2, hair, rot=28)
        if style != "tail":
            if style == "bun":
                e(13 - t, 1.4, -2, 2.9, 2.5, 2.4, hair)
        elif t:
            cap([(8, 4.6, -2, 1.6), (5.4 + swing * 0.3, 6, -2, 1.9), (4.5 + swing * 0.7, 11, -2, 1.6), (4.9 + swing, 15.6, -2, 0.8)], hair)
        else:
            cap([(17, 4, -2, 1.7), (20.2 + swing * 0.3, 6, -2, 1.9), (20.6 + swing * 0.7, 11, -2, 1.6), (19.8 + swing, 15.6, -2, 0.8)], hair)
        if not hat and style == "tail":
            px(6.8 if t else 18.4, 4, look["tie"], 1, 2)
        eyes(px, (11 + t, 15 + t), face)
        px(12 + t, 11, MOUTH, 2, 2 if face == "happy" else 1)
        px(10 + t, 10, CHEEK)
        px(16 + t, 10, CHEEK)

    if "beard" in look and view != "up":
        q = 2.6 if view == "right" else t * 0.6
        e(13 + q, 12.2, 6, 3.6, 2, 2, look["beard"])
        px(12 + (4 if view == "right" else t), 11, MOUTH, 1 if view == "right" else 2)
    if style == "cap" and not hat:  # a flat cap
        q = {"right": 1, "turned": 0.6}.get(view, 0)
        e(13 + q * 0.4, 3.4, 9, 5.6, 2.9, 4, look["cap"])
        if view != "up":
            cap([(13 + q * 3 - 3.4 * (q < 1), 5.2, 13, 0.9), (13 + q * 5 + 3.4 * (q < 1), 5.2, 13, 0.9)], look["cap"] * 0.8)
    if hat:
        c = {"right": 12.6, "turned": 12.8}.get(view, 13)
        e(c, 1.6, 8, 5.4, 3.9, 4.5, look["hat"])
        cap([(c - 4.2, 3.9, 9, 1.35), (c, 4.3, 12, 1.35), (c + 4.2, 3.9, 9, 1.35)], look["cuff"])
        e(c, -2.2, 9, 1.9, 1.7, 1.8, look["cuff"])


def eyes(px, places, face):
    for x in places:
        if face == "calm":
            px(x, 8, EYE, 1, 2)
        else:  # closed, or squeezed with joy
            px(x, 9, "#8a4f46" if face == "blink" else EYE)


def scarf(f, look, x, y, view):
    if "scarf" in look:
        f.cap([(x - 2.8, y + 14.4, 6, 1.5), (x, y + 15, 8, 1.6), (x + 2.8, y + 14.4, 6, 1.5)], look["scarf"])
        if view != "up":
            tail = x + (2.4 if view != "down" else -1.8)
            f.cap([(tail, y + 15.5, 9, 1.3), (tail - 0.2, y + 20, 9, 1.2)], look["scarf"])


# ---- the whole girl ----
def draw(who, pose, winter=False):
    look = dict(LOOKS[who], **(WINTER[who] if winter else {}))
    f = Figure()
    hx, hy = pose.hip[0] * P, pose.hip[1] * P
    cx, cy = pose.chest[0] * P, pose.chest[1] * P
    nx, ny = pose.head[0] * P, pose.head[1] * P
    (side_on if pose.view == "right" else facing)(f, look, pose, hx, hy, cx, cy)
    f.cap([(13 + cx, 14.5 + cy, 1, 1.6), (13 + nx, 12 + ny, 1, 1.6)], look.get("skin", SKIN))
    scarf(f, look, 13 + (cx + nx) / 2, (cy + ny) / 2, pose.view)
    head(f, look, "turned" if pose.turned else pose.view, nx, ny, pose.face, pose.hair)
    for prop in pose.props:
        prop(f)
    return f.out(pose.dots)


def facing(f, look, pose, hx, hy, cx, cy):
    """The body from the front or from behind."""
    back, winter = pose.view == "up", "hat" in look
    s = -1 if back else 1  # swaps near and far
    for i, (x, ankle, side) in enumerate(((11, 10.4, 1), (15, 15.6, -1))):
        dx, dy = pose.feet[i]
        leg(f, look, (x + hx, 26 + hy), (ankle + dx, 38.4 + round(dy * K) * P), -1 + i * 0.5, side, 0.3)
    mx, my, tall = 13 + (hx + cx) / 2, 20.5 + (hy + cy) / 2, 7.2 + (hy - cy) / 2
    wide = 0.5 if winter else 0
    f.e(mx, my, 1, 4.1 + wide, tall + wide, 3.6 + wide, look["top"])
    if winter:
        f.e(mx, my + 5.4, 1.2, 4.5, 2, 4, look["top"] * 0.9)  # the hem of the jacket
        if not back:
            f.px(mx + 0.4, my + 0.5, "#f1d9a8")
            f.px(mx + 0.4, my + 4, "#f1d9a8")
    elif not look["dress"]:
        if back:
            f.e(mx, my, 2, 4.2, tall, 3.6, look["over"], lift=-0.1)
        else:
            f.e(mx - 2.8, my - 0.5, 3, 1.7, 6, 2.4, look["over"], lift=-0.15)
            f.e(mx + 2.8, my - 0.5, 3, 1.7, 6, 2.4, look["over"], lift=-0.15)
    else:
        f.cap([(mx, my + (2 if back else -1.5), 3, 2.3), (mx, my + 3, 3, 2.9), (13 + hx, 27.6 + hy, 3, 3.7)], look["over"])
        for a, b in ((-2, -2), (2.2, 2.2)) if not back else ((-2.6, 0.6), (2.6, -0.6)):
            f.cap([(mx + a, my - 4.5, 5, 0.6), (mx + b, my + 1, 5, 0.6)], look["over"])
    for i, (x, side) in enumerate(((9.1, 1), (16.9, -1))):
        a, b, c = pose.hands[i]
        arm(f, look, (x + cx, 16.6 + cy), (a, b, c * s), side, (0, 2)[i] * s, most=0.8)


def side_on(f, look, pose, hx, hy, cx, cy):
    """The body from the side, facing right."""
    winter = "hat" in look
    r = 3.2 + (0.4 if winter else 0)
    for i, (z, dark) in enumerate(((-4, 0.78), (1, 1))):
        dx, dy = pose.feet[i]
        leg(f, look, (12.6 + hx, 26 + hy), (12.6 + dx, 38.4 + round(dy * K) * P), z, -1, 9, 1.5, dark)
    hip, chest = (12.6 + hx, 24.4 + hy), (12.6 + cx, 17.6 + cy)
    d = hypot(hip[0] - chest[0], hip[1] - chest[1]) + 1e-6
    ux, uy = (hip[0] - chest[0]) / d, (hip[1] - chest[1]) / d  # down the spine
    on = lambda down, front: (chest[0] + ux * down + uy * front, chest[1] + uy * down - ux * front)
    f.cap([(*chest, 1, r - 0.5), (*hip, 1, r)], look["top"])
    if winter:
        f.cap([(*on(d + 1.6, -2.4), 1.5, 1.7), (*on(d + 1.6, 2.4), 1.5, 1.7)], look["top"] * 0.9)
    elif not look["dress"]:
        f.cap([(*on(0, -0.7), 3, 2.3), (*on(d + 0.5, -0.5), 3, 2.6)], look["over"], lift=-0.1)
    else:
        f.cap([(*on(2, 1.1), 3, 1.7), (*on(d, 0.5), 3, 2.9), (*on(d + 3.4, 0), 3, 3.4)], look["over"])
        f.cap([(*on(-1, -1.2), 5, 0.6), (*on(3, 1), 5, 0.6)], look["over"])
    a, b, c = pose.hands[0]
    arm(f, look, (13.4 + cx, 17 + cy), (a, b, c), 1, -4, 0.8)
    a, b, c = pose.hands[1]
    arm(f, look, (12.4 + cx, 17 + cy), (a, b, c), 1, 5)


# ---- things in their hands ----
def basket(x, y, z, half=4.2):
    def prop(f):
        f.cap([(x - half, y - 0.6, z, 2.2), (x + half, y - 0.6, z, 2.2)], OR, lift=-0.05)
        f.cap([(x - half + 0.6, y + 1.8, z, 2.2), (x + half - 0.6, y + 1.8, z, 2.2)], OR, lift=-0.1)
        f.cap([(x - half - 1.4, y - 2.4, z + 2, 0.8), (x + half + 1.4, y - 2.4, z + 2, 0.8)], GOLD, lift=-0.1)
        for i in range(5 if z > 0 else 0):  # the weave
            f.px(x - 4.4 + i * 2 * P, y + 0.2, "#8a4526")
            f.px(x - 4.4 + (i * 2 + 1) * P if i < 4 else x - 4.4, y + 0.2 + P * 1.5, "#8a4526")
    return prop


def bag(x, y):
    def prop(f):
        f.cap([(x + 1, y - 8, 4, 0.7), (x, y - 3, 7, 0.7)], WOOD)
        f.e(x, y, 7, 3.6, 3.8, 3, TAN, lift=-0.05)
        f.e(x, y - 2.6, 9, 3, 1.3, 1.4, TAN * 0.8)
        f.e(x, y - 2.7, 10, 2, 0.8, 1, GOLD)
    return prop


def pail(x, y, z):
    def prop(f):
        f.cap([(x - 2.8, y + 2, z, 0.5), (x, y - 0.5, z, 0.5), (x + 2.8, y + 2, z, 0.5)], WOOD)
        f.cap([(x, y + 4, z, 3.1), (x, y + 6.4, z, 2.5)], STEEL)
        f.e(x, y + 2.3, z + 3, 2.8, 1.2, 1, GOLD)
    return prop


def can(x, y, z, tilt):
    """A watering can around (x, y), tilted clockwise by so many degrees."""
    c, s = cos(tilt * pi / 180), sin(tilt * pi / 180)
    at = lambda u, v: (x + u * c - v * s, y + u * s + v * c)

    def prop(f):
        f.cap([(*at(-1.5, -1.2), z, 2.9), (*at(-1.5, 1.4), z, 2.9)], STEEL, lift=-0.06)
        f.cap([(*at(1, 2), z + 1, 1), (*at(5.4, -1.6), z + 1, 0.8)], STEEL, lift=-0.06)
        f.e(*at(6.2, -2.2), z + 2, 1.1, 1.7, 1, STEEL, rot=tilt - 40)
        f.cap([(*at(-3.4, -3), z, 0.5), (*at(-1.5, -5.6), z, 0.5), (*at(0.6, -3), z, 0.5)], STEEL * 0.7)
    return prop


def rose(x, y, tilt):
    """Where the water leaves the can."""
    c, s = cos(tilt * pi / 180), sin(tilt * pi / 180)
    return x + 7.4 * c + 1.6 * s, y + 7.4 * s - 1.6 * c


def sickle(x, y, turn):
    """The handle is at (x, y); turn is the direction of the blade in degrees."""
    m = turn * pi / 180

    def prop(f):
        f.cap([(x, y, 11, 0.8), (x - cos(m) * 2.4, y - sin(m) * 2.4, 11, 0.8)], WOOD)
        blade = [m + i * pi / 5 for i in range(6)]
        f.cap([(x + 3.2 * (cos(m) - cos(a)), y + 3.2 * (sin(m) - sin(a)), 12, 0.75) for a in blade], STEEL, lift=0.1)
    return prop


def sheaf(x, y, lean=0):
    """A bundle of cut corn, held in the middle, with the ears at the top."""
    def prop(f):
        for i in (-2, -1, 0, 1, 2):
            shade = -0.22 if i % 2 else -0.04
            top = (x + i * 1.15 + lean, y - 3)
            f.cap([(x + i * 0.45 - lean * 0.8, y + 7, 7, 0.6), (x + i * 0.35, y, 8, 0.7), (*top, 8, 0.7)], GOLD, lift=shade)
            f.e(top[0] + i * 0.3, top[1] - 1.6 - (i % 2 == 0) * 1.4, 9, 0.95, 2.3, 1, GOLD, rot=i * 9, lift=shade + 0.1)
        for i in (-2, 0, 2):  # grains
                f.px(x + i * 1.4 + lean * 1.2, y - 5 + abs(i) * 0.7, "#ad7428")
        f.px(x - 1.2, y, "#8c3a2c", 3)
    return prop


def egg(x, y, z=9):
    return lambda f: f.e(x, y, z, 1.5, 1.8, 1.4, WHITE, lift=0.12)


# ---- the poses ----
def walk(view, n, carry=False):
    """Six frames: the feet touch ground in 0 and 3, where the body is one pixel lower."""
    t = 2 * pi * n / 6
    low = 1 if n % 3 == 0 else 0
    feet, hands = [], []
    for i in (0, 1):
        ahead, lift = cos(t + pi * (1 - i)), max(0, -sin(t + pi * (1 - i)))
        swing = -ahead  # the arm goes against the leg on its side
        if view == "right":
            feet.append((ahead * 5, -round(lift * 3.4) * P))
            hands.append((13.2 + swing * 5, 26.6 - abs(swing) * 1.4 + low * P, (-4, 7)[i]))
        else:
            toward = ahead if view == "down" else -ahead
            feet.append((0, round(toward * 1.2 - 0.6 - lift * 2.4) * P))
            hands.append(((6.2 + max(0, swing) * 1.6, 20.4 - max(0, swing) * 1.6)[i], 26.6 - max(0, swing) * 3.2 + low * P, 1 + swing * 4))
    pose = Pose(view, (0, low), (0, low), (0, low), feet, hands, hair=sin(t) * (1.3 if view != "right" else 1.6))
    if carry:
        d = low * P
        if view == "right":
            pose.hands, thing = ((19, 24 + d, 0), (18.4, 24.4 + d, 11)), basket(19.8, 23 + d, 5, 3)
        else:
            z = 9 if view == "down" else -10
            pose.hands, thing = ((7.6, 24 + d, 11), (18.4, 24 + d, 11)), basket(13, 23.6 + d, z)
            if view == "up":
                pose.hands = ((5.6, 22.6 + d, 4), (20.4, 22.6 + d, 4))
                thing = basket(13, 22.4 + d, z, 7)
        pose.props = [thing]
    return pose


def idle(view, n):
    """Breathing in, a blink on the way out."""
    d = 1 if n in (2, 3) else 0
    hands = ((6.2, 26.8 + d * P * 0.6, 1), (20.6, 26.6 + d * P * 0.6, 4))
    feet = ((0, 0), (0, 0.4))
    if view == "right":
        hands, feet = ((14.6, 26.4 + d * 0.6, -4), (12.6, 27 + d * 0.6, 7)), ((-1.2, -0.4), (0.8, 0.2))
    return Pose(view, (0, 0), (0, d), (0, d), feet, hands, hair=(0, 0.3, 0.8, 0.4)[n], face="blink" if n == 2 else "calm")


def hold(n):
    """Stands still with the basket, seen from the side."""
    pose, d = idle("right", n), (0.6 if n in (2, 3) else 0)
    pose.hands, pose.props = ((19, 24 + d, 0), (18.4, 24.4 + d, 11)), [basket(19.8, 23 + d, 5, 3)]
    return pose


SEED, CORN_, DROP, FOAM = "#fbe6a6", "#f6cf5e", "#a8dcf0", "#e6f8fc"


def sow(n):
    hand = ((9.6, 21.8, 12), (14, 20.6, 11), (21, 18.4, 8), (26, 18.6, 6), (25, 23, 6), (17.6, 24, 9))[n]
    turn = (-1, 0, 0, 1, 1, 0)[n]
    dots = {3: [(28.4, 17), (29.6, 15.4), (29, 18.6), (31, 17)],
            4: [(31, 15.6), (33.4, 16), (30.4, 19), (35, 18.6), (33, 20.6), (28.6, 22), (36.4, 22)],
            5: [(35.6, 26), (37.6, 29), (33.4, 28), (31, 31), (36, 33.4), (33.4, 36), (30, 38), (38, 37)],
            0: [(37, 41), (32, 42), (34.6, 39.6), (29.6, 41)]}.get(n, [])
    return Pose("down", (0, 0), (0, 0), (turn, 0), ((-0.4, 0), (0.6, 0.4)), ((7, 24.4, 8), hand), hair=(0, -0.6, -1, -0.4, 0.8, 0.8)[n],
                props=[bag(6.2, 25)], dots=[(x, y, SEED) for x, y in dots])


def feed(n):
    hand = ((18.4, 24, 14), (13, 24.4, 9), (17, 27, 12), (23, 23.4, 12), (22.6, 19, 12), (19, 21, 13))[n]
    lean = (1, 0, 1, 2, 1, 1)[n]
    dots = {3: [(26, 23), (27.4, 21.6), (27.6, 24.6), (29, 23)],
            4: [(27.6, 20), (30, 20.4), (32, 22.6), (29, 24), (33.6, 26), (31, 27)],
            5: [(30, 29), (33, 28), (35, 31), (32, 33), (36.4, 35), (29.4, 35), (34, 37)],
            0: [(30, 39), (33.4, 40), (36.6, 39), (28, 41), (35, 42)]}.get(n, [])
    return Pose("right", (0, 0), (lean, 0), (lean + 1, lean // 2), ((-2.6, -1.2), (2.6, 0.4)), ((19.6, 24, 3), hand), hair=(0, 0.4, 0, -1, -0.6, 0.4)[n],
                turned=True, props=[pail(19.6, 24, 5)], dots=[(x, y, CORN_) for x, y in dots])


def water(n):
    tilt = (0, 16, 32, 36, 32, 14)[n]
    x, y = 22.4, 25 - tilt * 0.05
    rx, ry = rose(x, y, tilt)
    lean = 1 if 0 < n < 5 else 0
    c, s = cos(tilt * pi / 180), sin(tilt * pi / 180)
    grip = (x - 1.5 * c + 5 * s, y - 1.5 * s - 5 * c, 12)
    dots = []
    if n > 1:
        for i in range(12 if n < 5 else 6):  # three jets, falling a step in every frame
            jet = i % 3
            down = (i // 3 * 4 + n * 1.4 + jet * 1.3) % 16 + (6 if n == 5 else 0)
            if ry + down < 43 and (n > 2 or down < 9):
                dots.append((rx + 0.6 + jet * 1.5 + down * 0.12 * (jet + 0.4), ry + 1 + down, (DROP, FOAM)[(i + n) % 3 == 0]))
    return Pose("right", (0, 0), (lean, 0), (lean + 1, lean), ((-2.4, -1.2), (2.4, 0.4)), ((grip[0] + 1, grip[1], 3), grip), hair=(0, 0.3, -0.5, -0.8, -0.5, 0.2)[n],
                turned=True, props=[can(x, y, 6, tilt)], dots=dots)


def harvest(n):
    """Reach down, cut, and come up with a sheaf."""
    hip = ((0, 0), (-2, 2), (-3, 3), (-3, 3), (-1, 1), (0, 0))[n]
    chest = ((1, 0), (3, 4), (4, 7), (4, 7), (2, 3), (0, 0))[n]
    top = ((2, 1), (7, 7), (9, 11), (9, 11), (5, 5), (1, 0))[n]
    near = ((19, 25.4, 10), (22, 32, 10), (27.6, 36.4, 10), (20, 37, 10), (17, 31, 10), (15.4, 27.4, 10))[n]
    far = ((17, 25, 0), (24.6, 31, 0), (28.6, 34, 5), (28, 33.4, 5), (25.6, 27.6, 5), (21.6, 23.4, 6))[n]
    props = [sickle(near[0], near[1], (-50, 10, 0, 170, 100, 75)[n])]
    if n > 1:
        props.append(sheaf(far[0] + 0.6, far[1] + (1 if n < 4 else 0), (0, 0, 0.6, 1.4, 2.4, 2)[n]))
    return Pose("right", hip, chest, top, ((-3, -1.2), (2.6, 0.4)), (far, near), hair=(0, 0.6, 1.4, 1, -0.6, -0.4)[n], turned=True, props=props,
                face="happy" if n == 5 else "calm")


def collect(n):
    hip, chest, top = (((-1, 2), (2, 4), (4, 5)), ((-3, 8), (2, 10), (6, 12)), ((-3, 8), (1, 9), (4, 10)), ((0, 0), (0, 0), (1, 0)))[n]
    near = ((21, 32, 10), (25, 38.6, 10), (23, 29.6, 10), (20.6, 20.4, 10))[n]
    where = (26.4, 41) if n < 2 else (near[0] + 1.2, near[1] - 2)
    far = ((17, 30, 0), (18, 35, 0), (17.6, 34, 0), (16, 26, 0))[n]
    return Pose("right", hip, chest, top, ((-3, -1.2), (2.6, 0.4)), (far, near), hair=(0.4, 1.2, 0.4, -0.4)[n], turned=True,
                props=[egg(*where, 9 if n < 2 else 8)], face="happy" if n == 3 else "calm")


def pet(n):
    near = ((22.6, 28.4, 10), (24.8, 28, 10), (26.4, 29.8, 10), (24.4, 30.6, 10))[n]
    d = (0, 0, 1, 1)[n]
    return Pose("right", (-3, 7), (1, 8), (4, 9 + d), ((-3, -1.2), (2.6, 0.4)), ((17.6, 33, 0), near), hair=(0, 0.4, 0.8, 0.4)[n], turned=True,
                face="happy" if n in (2, 3) else "calm")


def cheer(n):
    up = (1, -3, -4, 0)[n]
    lift = min(0, up) * P
    hands = ((5, 18, 6), (2, 8.4, 4), (3, 7.4, 4), (0.6, 10.6, 4))[n]
    x, y, z = hands
    hands = ((x, y + up * P, z), (26 - x, y + up * P, z))
    tuck = (0, 0, -2.4, 0)[n]
    return Pose("down", (0, up), (0, up + (n == 0)), (0, up + (n == 0)), ((-0.4, lift), (0.4, lift + tuck)), hands, hair=(0, 0.6, 1.4, -0.4)[n], face="happy")


def drive(view, n):
    """Sitting on the cart with the reins, rocking with the trot."""
    d = (0, 1)[n]
    if view == "right":
        feet, hands = ((5.4, -4.6), (7.4, -4)), ((20.4, 21.6 + d, -4), (19.6, 22.4 + d, 7))
    else:
        z = 10 if view == "down" else -10
        feet, hands = ((0, -4), (0, -4)), ((9, 23 + d, z), (17, 23 + d, z))
    return Pose(view, (0, 0), (0, d), (0, d), feet, hands, hair=(0, 0.9)[n])


def swing(n):
    """Sitting on the swing, seen from the front: 0 far back with the legs tucked in, 1 in the middle, 2 towards us with the legs out."""
    lean, out = (1, 0, -1)[n], (-4.6, -3.4, -2)[n]
    hands = ((3.4, 15.6, 9), (22.6, 15.6, 9))
    return Pose("down", (0, 0), (0, 0), (0, lean), ((0.2, out), (-0.2, out)), hands, hair=(1.2, 0, -1.2)[n], face=("calm", "happy", "happy")[n])


VIEWS = ("down", "up", "right")
ANIMS = {}  # name: (pose function, number of frames, milliseconds)
for v in VIEWS:
    ANIMS["walk." + v] = (lambda n, v=v: walk(v, n), 6, 110)
    ANIMS["idle." + v] = (lambda n, v=v: idle(v, n), 4, 400)
    ANIMS["drive." + v] = (lambda n, v=v: drive(v, n), 2, 160)
    ANIMS["carry." + v] = (lambda n, v=v: walk(v, n, True), 6, 110)
ANIMS |= {"sow": (sow, 6, 130), "harvest": (harvest, 6, 140), "water": (water, 6, 140), "feed": (feed, 6, 130),
          "collect": (collect, 4, 200), "pet": (pet, 4, 220), "cheer": (cheer, 4, 130), "swing": (swing, 3, 300), "hold.right": (hold, 4, 400)}


def portrait(who, winter=False):
    """Head and shoulders for the menus, drawn at its own larger size."""
    look = dict(LOOKS[who], **(WINTER[who] if winter else {}))
    a, hair = who == "a", look["hair"]
    s = Sp(38, 38)
    dy = 3
    s.e(19, 42, 0, 12, 12.4, 6, look["top"])  # shoulders
    if winter:
        s.cap([(12.5, 30.5, 9, 2.8), (19, 32, 12, 3), (25.5, 30.5, 9, 2.8)], look["scarf"])
        s.cap([(15, 32, 13, 2.3), (14.4, 38, 13, 2.3)], look["scarf"])
    else:
        s.cap([(19, 25, 3, 3.4), (19, 31, 5, 3.4)], SKIN)
        if a:
            s.e(9.6, 38, 5, 5, 9, 4, look["over"], rot=14, lift=-0.1).e(28.4, 38, 5, 5, 9, 4, look["over"], rot=-14, lift=-0.1)
        else:
            s.cap([(12.4, 32, 6, 1.4), (13, 38, 7, 1.4)], TEAL).cap([(25.6, 32, 6, 1.4), (25, 38, 7, 1.4)], TEAL)
            s.cap([(14, 38, 6, 2), (24, 38, 6, 2)], TEAL)
    s.e(19, 14.5 + dy, -3, 11, 12, 7, hair)
    s.e(19, 17 + dy, 3, 8.8, 9.8, 6, SKIN)
    s.e(14.4, 8 + dy, 8, 7.4, 4.2, 4, hair, rot=-26).e(25, 8 + dy, 8, 5.8, 4, 4, hair, rot=32)
    s.cap([(10, 12 + dy, 6, 1.8), (9.8, 18 + dy, 5, 1.2)], hair)
    s.cap([(28, 8 + dy, -4, 2.8), (32.6, 11 + dy, -4, 3.1), (33.6, 20 + dy, -4, 2.7), (31.8, 29 + dy, -4, 1.2)], hair)
    if not winter:
        s.px(29, 7 + dy, look["tie"], 2, 4)
    if winter:
        s.e(19, 9.6, 12, 11.4, 6.6, 6, look["hat"])
        s.cap([(9.4, 12.6, 16, 2.5), (19, 13.6, 19, 2.5), (28.6, 12.6, 16, 2.5)], look["cuff"])
        for x in range(9, 30, 3):  # knitted ribs
            s.px(x, 12 + (12 < x < 26), "#a89a92" if a else "#1c3a44", 1, 3)
        s.e(19, 3.4, 14, 3, 2.4, 2.6, look["cuff"])
    for x in (14, 22):
        s.px(x, 16 + dy, EYE, 2, 3).px(x, 16 + dy, "#fff6ea")
        s.px(x - (x < 19), 14 + dy, "#80603a", 3)
    s.px(18, 20 + dy, "#d08a6c", 2).px(16, 22 + dy, MOUTH).px(17, 23 + dy, MOUTH, 4).px(21, 22 + dy, MOUTH)
    for x in (12, 23):
        s.px(x, 20 + dy, CHEEK, 3, 1).px(x, 21 + dy, "#f0ac90", 3)
    return s.out()


def main():
    at = Atlas("people")
    at.add("farmer.shadow", *ground_shadow(14))
    for who in LOOKS:
        size(who)
        for season in ("", ".winter"):
            for name, (pose, count, ms) in ANIMS.items():
                full = f"farmer.{who}.{name}{season}"
                for n in range(count):
                    at.add(f"{full}.{n}", draw(who, pose(n), season != ""), *anchor(name.startswith(("drive", "swing"))))
                at.anim(full, [f"{full}.{n}" for n in range(count)], ms)
            im = portrait(who, season != "")
            at.add(f"farmer.{who}.portrait{season}", im, im.width // 2, im.height - 1, trim=False)
    at.save()


def preview(path, names, zoom=5):
    """Rows of frames on grass, one animation per row and girl."""
    sheet = Sheet("people")
    rows = [(n, w) for n in names for w in LOOKS]
    im = Image.new("RGBA", (420, 52 * ((len(rows) + 1) // 2)), "#6ba64e")
    for i, (n, w) in enumerate(rows):
        for j, frame in enumerate(sheet.data["anims"].get(f"farmer.{w}.{n}", {"frames": []})["frames"]):
            sheet.draw(im, frame, 16 + i % 2 * 210 + j * 34, 46 + i // 2 * 52)
    im.resize((im.width * zoom, im.height * zoom), 0).convert("RGB").save(path)


if __name__ == "__main__":
    main()
    if folder := os.environ.get("PREVIEW"):
        steps = [f"{a}.{v}" for a in ("walk", "carry", "idle") for v in VIEWS]
        work = ["sow", "harvest", "water", "feed", "collect", "pet", "cheer"]
        preview(folder + "/people.png", steps)
        preview(folder + "/people-work.png", work)
        preview(folder + "/people-winter.png", [n + ".winter" for n in ("walk.down", "walk.up", "walk.right", "idle.down", "harvest", "cheer")])
