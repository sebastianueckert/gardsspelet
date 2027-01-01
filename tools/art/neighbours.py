"""The neighbours who buy at the stall, on foot or by bicycle. The same rig as the farmer girls in people.py.

They are called neighbour.<who>.<what>, with ".winter" for their winter clothes. The bicycle is part of the
picture while they ride. "bike" is the one that waits while its owner is at the stall.
"""
import os
from math import cos, pi, sin

import numpy as np
from PIL import Image

import people
from atlas import Atlas, Sheet, ground_shadow
from kit import Cv
from people import DARK_BLOND, Pose, anchor, hold, idle, walk
from sprites import BLU, BRN, GOLD, GRN2, HAIRA, OR, PINK, RED, SKIN, TAN, TEAL, WHITE, WOOL, ramp

GREY = ramp("#6a6672", "#928e98", "#b8b4b8", "#d8d4d2", "#f2eee8")
LILAC = ramp("#3c2c54", "#5c4680", "#8068a8", "#a892cc", "#d0c0e8")
DEEP = ramp("#4a2a24", "#6e4232", "#95603f", "#b98253", "#d8a874")  # darker skin
YELLOW = ramp("#80561a", "#b8862a", "#e0b23e", "#f4d46a", "#fdeda8")

people.SIZE |= {"farfar": 0.9, "farmor": 0.84, "granne": 0.92, "barn": 0.68}
people.LOOKS |= {
    "farfar": dict(hair=GREY, style="cap", cap=BRN, beard=GREY, top=BLU, over=BRN, legs=BRN, boots=HAIRA, hand=SKIN, dress=False),
    "farmor": dict(hair=GREY, style="bun", top=LILAC, over=LILAC, legs=WOOL, boots=BRN, hand=SKIN, dress=True),
    "granne": dict(hair=HAIRA, skin=DEEP, style="bun", top=YELLOW, over=RED, legs=BLU, boots=BRN, hand=DEEP, dress=True),
    "barn": dict(hair=DARK_BLOND, style="short", top=OR, over=BLU, legs=BLU, boots=RED, hand=SKIN, dress=False),
}
people.WINTER |= {
    "farfar": dict(top=BRN, hat=BLU, cuff=GREY, scarf=GREY, hand=HAIRA),
    "farmor": dict(top=LILAC, hat=WOOL, cuff=PINK, scarf=PINK, hand=WOOL),
    "granne": dict(top=YELLOW, hat=RED, cuff=RED, scarf=WHITE, hand=RED),
    "barn": dict(top=RED, hat=GOLD, cuff=BLU, scarf=TAN, hand=BLU),
}
WHO = ("farfar", "farmor", "granne", "barn")


def wave(n):
    x = (21.6, 24, 25.4, 24)[n]
    return Pose("down", hands=((6.2, 26.8, 1), (x, 8.6 + (n % 2) * 0.6, 6)), hair=0, face="happy")


# ---- the bicycle ----
INK, TYRE, RIM = "#2a1c26", "#3a3038", "#aeb6bc"
FRAME = {"farfar": "#3f6f52", "farmor": "#8a4a9a", "granne": "#c83a40", "barn": "#2f7cc0"}
R = 7  # the wheels


def side(colour, turn=0.0, stand=False):
    """From the side, going right. The ground is at y = 27 and the saddle over x = 14."""
    c, low = Cv(44, 30), 27 - R
    for cx in (9, 32):
        for a in np.arange(0, 6.29, 0.05):
            c.r(round(cx + cos(a) * R), round(low + sin(a) * R), 1, 1, TYRE)
            c.r(round(cx + cos(a) * (R - 1)), round(low + sin(a) * (R - 1)), 1, 1, RIM)
        for k in range(3):
            a = turn + k * pi / 3
            c.l(cx - cos(a) * (R - 2), low - sin(a) * (R - 2), cx + cos(a) * (R - 2), low + sin(a) * (R - 2), "#d8dcdc")
        c.r(cx - 6, low - R - 2, 9, 1, colour).r(cx + 3, low - R - 1, 2, 1, colour)  # mudguard
    c.l(9, low, 19, low + 1, colour, 1, 2).l(9, low, 15, low - 9, colour, 1, 2)
    c.l(15, low - 11, 19, low + 1, colour, 2).l(19, low, 28, low - 9, colour, 1, 2).l(16, low - 7, 28, low - 10, colour, 1, 2)
    c.l(28, low - 13, 32, low, colour, 2)
    c.r(12, low - 13, 7, 2, "#5a3426").r(12, low - 13, 7, 1, "#8a5636")  # saddle
    c.r(26, low - 15, 3, 2, RIM).r(24, low - 15, 3, 1, INK)
    c.r(29, low - 12, 8, 6, "#bd8a44").r(29, low - 12, 8, 1, "#f2d596").r(29, low - 9, 8, 1, "#94652f")  # basket
    c.r(3, low - 10, 10, 1, RIM)  # carrier
    c.r(18, low, 3, 3, RIM)
    if stand:
        c.l(17, low + 2, 14, 27, INK)
    return c.im("#2a1c26")


def end_on(colour, back):
    """From the front or from behind: the ground is at y = 27, the middle at x = 11."""
    c, low = Cv(23, 30), 27 - R
    c.r(10, low - R, 3, 2 * R + 1, TYRE).r(10, low - R + 1, 1, 2 * R - 1, "#5a5058")
    c.r(9, low - R - 1, 5, 3, colour)
    c.r(11, low - 12, 1, 6, colour)
    if back:
        c.r(8, low - 13, 7, 3, "#5a3426").r(8, low - 13, 7, 1, "#8a5636").r(7, low - 9, 9, 1, RIM).r(10, low - 7, 3, 2, "#e0402e")
    else:
        c.r(3, low - 14, 17, 1, RIM).r(2, low - 14, 3, 2, INK).r(18, low - 14, 3, 2, INK)
        c.r(6, low - 13, 11, 6, "#bd8a44").r(6, low - 13, 11, 1, "#f2d596").r(6, low - 10, 11, 1, "#94652f").r(10, low - 7, 3, 2, "#ffe9a8")
    return c.im("#2a1c26")


def ride(who, view, n, winter):
    """The rider on the bicycle: (picture, ax, ay)."""
    a = 2 * pi * n / 4
    k = people.K
    if view == "right":
        feet = [(5 + cos(a + q) * 2.6 / k, -3.4 / k + sin(a + q) * 2.4 / k) for q in (pi, 0)]
        pose = Pose("right", (0, 0), (1, 0), (2, 0), feet, ((25, 21.6, -4), (24, 22.4, 7)), hair=(0, -0.6, -1, -0.6)[n])
    else:
        up = view == "up"
        feet = [(0, (-2.6 + s * sin(a) * 2) / k) for s in (1, -1)]
        z = -10 if up else 10
        pose = Pose(view, feet=feet, hands=((6.4, 22, z), (19.6, 22, z)), hair=(0, 0.4, 0, -0.4)[n])
    body = people.draw(who, pose, winter)
    ax, ay = anchor()
    # The hips are over the saddle, whatever the size of the rider.
    hip = people.OY + round(26.5 * k) + 1
    im = Image.new("RGBA", (110, 90))
    gx, gy = 55, 76  # the ground under the saddle
    lift = gy - 14 - hip + 1
    if view == "right":
        im.alpha_composite(side(FRAME[who], n * pi / 6), (gx - 16, gy - 28))
        im.alpha_composite(body, (gx - ax, lift))
    else:
        bike, at = end_on(FRAME[who], view == "up"), (gx - 12, gy - 28)
        for part in ((body, bike) if view == "down" else (bike, body)):
            im.alpha_composite(part, at if part is bike else (gx - ax, lift))
        if view == "up":  # the back wheel is the nearest
            low = bike.crop((0, 14, bike.width, bike.height))
            im.alpha_composite(low, (at[0], at[1] + 14))
    return im, gx, gy


def main():
    at = Atlas("neighbours")
    at.add("neighbour.shadow", *ground_shadow(14))
    at.add("bike.shadow", *ground_shadow(34, 6))
    for who in WHO:
        people.size(who)
        im = side(FRAME[who], 0.3, True)
        at.add(f"bike.{who}", im, 22, 28)
        for season in ("", ".winter"):
            winter = season != ""
            acts = {"wave": (wave, 4, 160)}
            for v in ("down", "up", "right"):
                acts["walk." + v] = (lambda n, v=v: walk(v, n), 6, 120)
                acts["carry." + v] = (lambda n, v=v: walk(v, n, True), 6, 120)
            acts["idle.down"] = (lambda n: idle("down", n), 4, 400)
            acts["idle.up"] = (lambda n: idle("up", n), 4, 400)
            # When a girl hands over what they wished for.
            acts["idle.right"] = (lambda n: idle("right", n), 4, 400)
            acts["hold.right"] = (hold, 4, 400)
            for name, (pose, count, ms) in acts.items():
                full = f"neighbour.{who}.{name}{season}"
                for n in range(count):
                    at.add(f"{full}.{n}", people.draw(who, pose(n), winter), *anchor())
                at.anim(full, [f"{full}.{n}" for n in range(count)], ms)
            for v in ("down", "up", "right"):
                full = f"neighbour.{who}.ride.{v}{season}"
                for n in range(4):
                    at.add(f"{full}.{n}", *ride(who, v, n, winter))
                at.anim(full, [f"{full}.{n}" for n in range(4)], 130)
    at.save()


def preview(path, zoom=4):
    sheet = Sheet("neighbours")
    im = Image.new("RGBA", (560, 58 * 8), "#6ba64e")
    for i, who in enumerate(WHO):
        for j, season in enumerate(("", ".winter")):
            x, y = 20, 50 + (i * 2 + j) * 58
            for name in ("idle.down.0", "walk.down.1", "walk.right.1", "walk.up.1", "carry.down.0", "carry.right.0", "wave.1", "ride.right.0", "ride.right.2", "ride.down.0", "ride.up.0"):
                part, n = name.rsplit(".", 1)
                sheet.draw(im, f"neighbour.{who}.{part}{season}.{n}", x, y)
                x += 42 if not name.startswith("ride") else 52
            sheet.draw(im, f"bike.{who}", x, y)
    im.resize((im.width * zoom, im.height * zoom), 0).convert("RGB").save(path)


if __name__ == "__main__":
    main()
    if folder := os.environ.get("PREVIEW"):
        preview(folder + "/neighbours.png")
