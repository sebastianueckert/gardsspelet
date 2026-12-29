"""Animals: the hens (small, and large for the stroking screen) and all the small life of the farm.

Everything faces right. The anchor is the ground between the feet; for butterflies, the bee
and the flying bird it is the middle of the body.
"""
import os

import numpy as np
from PIL import Image, ImageDraw

from atlas import Atlas, ground_shadow
from kit import bay
from sprites import BRN, H, OR, PINK, Sp, WHITE, ramp

# ---- the large close-up hen, drawn feather by feather ----
W, HIGH, FOOT = 104, 100, (51, 95)  # canvas and the ground point between the feet
YY, XX = np.mgrid[0:HIGH, 0:W] + 0.5
OX = OY = 0  # where the hen's own (0, 0) is on a larger canvas


def canvas(w=104, high=100, ox=0, oy=0):
    """The cock needs more room for his tail. Everything keeps the coordinates of the hen."""
    global W, HIGH, XX, YY, OX, OY
    W, HIGH, OX, OY = w, high, ox, oy
    YY, XX = np.mgrid[0:high, 0:w] + 0.5
    XX, YY = XX - ox, YY - oy


SHANK = ramp("#7a4a2a", "#a86c30", "#d0943e", "#e8b758", "#f6d684")
HORN = ramp("#7c5230", "#b07e3c", "#d9ab56", "#efcf84", "#fbeab8")
COMB = ramp("#6e1c28", "#9c2a30", "#c23c38", "#da5a4a", "#ec8068", "#f6a88c")
# plumage: body, wing, tail, hackle (dark to light); lobe = the ear lobe
PLUMAGE = {
    "white": dict(
        body=ramp("#857a90", "#a99fae", "#c9bfc6", "#e2d8d2", "#f2e9dc", "#fbf5e9", "#fffdf6"),
        wing=ramp("#7d728a", "#a096a8", "#c0b6c0", "#dad0cd", "#eee4d8", "#faf3e6", "#fffdf6"),
        tail=ramp("#756a82", "#978c9e", "#b8adb8", "#d5cbca", "#ebe2d8", "#f8f1e6", "#fffcf4"),
        hackle=ramp("#8c8094", "#b3a6ac", "#d6c9c4", "#ecdfcc", "#f8eed8", "#fdf7e6", "#fffdf4"),
        lobe=ramp("#a89fa8", "#e6ded6", "#fffaf0")),
    "brown": dict(
        body=ramp("#43212a", "#683128", "#8c462c", "#ad6036", "#c87e48", "#dd9c62", "#eebc86"),
        wing=ramp("#3a1d27", "#592a26", "#793a28", "#9a5030", "#b86a3c", "#d08850", "#e6aa72"),
        tail=ramp("#1d141f", "#2e1e26", "#44292a", "#5c3830", "#784a38", "#946046", "#b07c5c"),
        hackle=ramp("#552826", "#80402a", "#a85c30", "#c87c3e", "#e09c54", "#f0ba74", "#f9d79c"),
        lobe=ramp("#8c2a30", "#ad3838", "#cc5048")),
    "black": dict(
        body=ramp("#15111d", "#1d1926", "#272331", "#322f3e", "#3c404e", "#46595f", "#648a80"),
        wing=ramp("#120f1a", "#1a1723", "#242331", "#2b3040", "#2f4554", "#3a6a6e", "#66a08e"),
        tail=ramp("#110e18", "#191622", "#232231", "#282e44", "#2c4560", "#386c7c", "#62a098"),
        hackle=ramp("#3a2220", "#6e4224", "#9c6428", "#c68a34", "#e0ac4c", "#f2cc74", "#fbe6a8"),
        lobe=ramp("#8c2a30", "#ad3838", "#cc5048")),
    # like ripe corn, all in one tone
    "golden": dict(
        body=ramp("#6e4028", "#98602c", "#bf8434", "#d9a443", "#ecc05c", "#f8d880", "#fdeaac"),
        wing=ramp("#643a26", "#8c5829", "#b27a30", "#cf983e", "#e4b554", "#f3cf76", "#fbe5a4"),
        tail=ramp("#573024", "#7c4a28", "#a0692c", "#bf8638", "#d6a34c", "#e8bf6a", "#f4d892"),
        hackle=ramp("#80502a", "#b0762e", "#d69c3c", "#ecba50", "#f8d26c", "#fde592", "#fff3be"),
        lobe=ramp("#8c2a30", "#ad3838", "#cc5048")),
    # slate blue
    "grey": dict(
        body=ramp("#2e2d40", "#444659", "#5e6377", "#7a8296", "#97a2b4", "#b4bfcd", "#d2dbe3"),
        wing=ramp("#292839", "#3d3f52", "#555a6e", "#6f778c", "#8b96aa", "#a8b4c4", "#c8d2dc"),
        tail=ramp("#232231", "#343547", "#494d61", "#60677c", "#7a8499", "#96a2b4", "#b6c1ce"),
        hackle=ramp("#232233", "#343548", "#484c62", "#5e657c", "#778197", "#929db1", "#b2bcca"),
        lobe=ramp("#a89fa8", "#e6ded6", "#fffaf0")),
    # a Swedish flower hen: red brown, every other feather with a white tip
    "flowery": dict(
        body=ramp("#3a1a22", "#5a2624", "#7c3527", "#9c482c", "#b75f38", "#cd7a4c", "#e09a6a"),
        wing=ramp("#32171f", "#4e2122", "#6c2e25", "#8a3f2a", "#a55334", "#be6d46", "#d58e62"),
        tail=ramp("#191420", "#252030", "#33303f", "#454452", "#5a5b68", "#737682", "#9296a0"),
        hackle=ramp("#4a2224", "#743426", "#9c4c2a", "#be6a34", "#d88a46", "#eaa862", "#f6c88c"),
        lobe=ramp("#8c2a30", "#ad3838", "#cc5048"),
        tips=("#a898a4", "#cfc0c0", "#ede0d2", "#fdf6e8"), share=0.5),
    # white with a black collar and tail
    "collar": dict(
        body=ramp("#857a90", "#a99fae", "#c9bfc6", "#e2d8d2", "#f2e9dc", "#fbf5e9", "#fffdf6"),
        wing=ramp("#7d728a", "#a096a8", "#c0b6c0", "#dad0cd", "#eee4d8", "#faf3e6", "#fffdf6"),
        tail=ramp("#110e18", "#191622", "#232231", "#282e44", "#2c4560", "#386c7c", "#62a098"),
        hackle=ramp("#18141f", "#232030", "#343140", "#4b4957", "#8d8791", "#d8cfcc", "#fbf4e8"),
        lobe=ramp("#8c2a30", "#ad3838", "#cc5048")),
    # striped in light and dark grey
    "striped": dict(
        body=ramp("#4e4a5c", "#7a7686", "#a3a0aa", "#c4c1c6", "#dcd9d9", "#ecebe6", "#faf9f2"),
        wing=ramp("#484456", "#726e80", "#9a97a3", "#bbb8bf", "#d5d2d3", "#e8e6e2", "#f8f7f0"),
        tail=ramp("#413d50", "#686476", "#8f8c99", "#b1aeb6", "#cdcacd", "#e2e0dd", "#f5f3ec"),
        hackle=ramp("#565264", "#85818f", "#aeabb3", "#cdcace", "#e3e0df", "#f1efea", "#fcfbf5"),
        lobe=ramp("#8c2a30", "#ad3838", "#cc5048"),
        bars=("#17131e", "#231f2c", "#322f3d", "#454350", "#5d5c68")),
    # dark chestnut with a black tail
    "chestnut": dict(
        body=ramp("#260f1b", "#3f161f", "#5c2022", "#7a2d26", "#963e2d", "#b0553c", "#c97654"),
        wing=ramp("#210d19", "#37141d", "#501c20", "#6b2824", "#86372a", "#a04c37", "#ba6b4e"),
        tail=ramp("#110e18", "#191622", "#232231", "#262c40", "#294056", "#336270", "#5c968e"),
        hackle=ramp("#34131d", "#561d20", "#7c2c24", "#a0422a", "#bf5c36", "#d67c4c", "#e8a26e"),
        lobe=ramp("#8c2a30", "#ad3838", "#cc5048")),
    # black with white dots, like the first snow
    "dotted": dict(
        body=ramp("#15111d", "#1f1b28", "#2b2735", "#383442", "#474451", "#5a5a66", "#7a7d88"),
        wing=ramp("#120f1a", "#1b1824", "#262330", "#32303d", "#403f4c", "#535460", "#727681"),
        tail=ramp("#110e18", "#191622", "#232231", "#2d2c3c", "#3a3b4a", "#4d505e", "#6c717d"),
        hackle=ramp("#17131f", "#211d2a", "#2e2a38", "#3c3946", "#4d4b58", "#62636f", "#838791"),
        lobe=ramp("#a89fa8", "#e6ded6", "#fffaf0"),
        tips=("#a298a8", "#c9c0c6", "#e9e1da", "#fffaf0"), share=0.62),
    # The looks below cannot be bought: they are a mother's colours mixed with the cock's, so they only hatch.
    # cream with an apricot neck
    "cream": dict(
        body=ramp("#8a6a62", "#b0917c", "#d2b695", "#e8d0a8", "#f4e2be", "#fbeed2", "#fff8e6"),
        wing=ramp("#80605c", "#a68672", "#caa986", "#e2c496", "#f0d8ae", "#f9e8c6", "#fff6e0"),
        tail=ramp("#5e3a34", "#855440", "#aa7450", "#c89464", "#dcb07c", "#ecca9a", "#f8e2bc"),
        hackle=ramp("#80402a", "#ac5e30", "#d07e3c", "#e69c50", "#f2b468", "#f9ca84", "#fde0a8"),
        lobe=ramp("#a89fa8", "#e6ded6", "#fffaf0")),
    # dark as chocolate with a neck of copper
    "copper": dict(
        body=ramp("#1a1018", "#281820", "#382228", "#4a2e30", "#5e3c38", "#765046", "#946a58"),
        wing=ramp("#160e16", "#22151d", "#311e25", "#42292c", "#553634", "#6c4840", "#8a6252"),
        tail=ramp("#110e18", "#191622", "#232231", "#282e44", "#2c4560", "#386c7c", "#62a098"),
        hackle=ramp("#4a1a1e", "#782c22", "#a84428", "#d06030", "#e87e3e", "#f6a058", "#fcc480"),
        lobe=ramp("#8c2a30", "#ad3838", "#cc5048")),
    # blue grey as the evening, with a golden neck
    "dusk": dict(
        body=ramp("#33324a", "#4b4e68", "#666c88", "#838aa6", "#a0a8c0", "#bdc4d6", "#dadfe8"),
        wing=ramp("#2d2c42", "#434660", "#5c627e", "#777e9a", "#949cb6", "#b0b8cc", "#d0d6e2"),
        tail=ramp("#1f1e30", "#2e3048", "#424762", "#58607c", "#717a96", "#8e97b0", "#b0b8cc"),
        hackle=ramp("#5a3228", "#8c5428", "#bc7c30", "#dca040", "#f0be5a", "#f9d580", "#ffebae"),
        lobe=ramp("#8c2a30", "#ad3838", "#cc5048")),
    # stripes of gold and brown
    "gilded": dict(
        body=ramp("#7a4a2a", "#a86c30", "#cc903a", "#e4ae4c", "#f2c868", "#fadd8c", "#feeeb4"),
        wing=ramp("#704428", "#9c622e", "#c08436", "#daa246", "#ecbe60", "#f7d582", "#fde9ac"),
        tail=ramp("#603a26", "#88542a", "#ac7232", "#c89040", "#deae58", "#eec878", "#f8dea0"),
        hackle=ramp("#8a5a2c", "#b88034", "#dca644", "#f0c25a", "#fad67a", "#fee69c", "#fff4c6"),
        lobe=ramp("#8c2a30", "#ad3838", "#cc5048"),
        bars=("#2e161c", "#46221f", "#5e3022", "#784028", "#925434")),
    # white, sprinkled with cinnamon
    "speckled": dict(
        body=ramp("#8a7a86", "#b0a2a6", "#d0c4c2", "#e8dcd0", "#f6ecdc", "#fdf6e8", "#fffdf6"),
        wing=ramp("#827280", "#a8989e", "#c8bab8", "#e0d2c6", "#f1e5d4", "#fbf2e2", "#fffdf6"),
        tail=ramp("#4a2428", "#743628", "#9c4e30", "#be6c3c", "#d68c52", "#e8aa72", "#f6ca9a"),
        hackle=ramp("#6e3024", "#9c4a2a", "#c26a34", "#dc8a48", "#eca662", "#f6c086", "#fcdab0"),
        lobe=ramp("#8c2a30", "#ad3838", "#cc5048"),
        tips=("#8c4228", "#ae5a30", "#cc783e", "#e0985a"), share=0.5),
    # the cock: neck and back of gold, copper wings, black breast, a tail that shines green
    "cock": dict(
        body=ramp("#140f1a", "#1e1824", "#2a2230", "#372c3a", "#463a48", "#5a4c58", "#786a70"),
        wing=ramp("#3a141c", "#5e2020", "#862e24", "#ac422a", "#c85a34", "#de7844", "#f09e66"),
        tail=ramp("#0e1018", "#142026", "#1a3236", "#214a48", "#2c6858", "#46906c", "#86c896"),
        hackle=ramp("#6a2c22", "#a04c28", "#d07830", "#eca03e", "#f9c258", "#fedb80", "#fff0b4"),
        lobe=ramp("#a89fa8", "#e6ded6", "#fffaf0")),
}
for part in ("body", "wing", "tail", "hackle"):  # half of the evening tint taken out again: a white hen is white
    for look in ("white", "collar"):
        PLUMAGE[look][part] = np.clip(PLUMAGE[look][part] * np.array([0.975, 1.0, 1.045]) - np.array([3, 1, 0]), 0, 255)
# which way the feathers lie: (x, y, degrees; 90 is down, 180 towards the tail)
LIE = [(76, 32, 92), (66, 32, 108), (57, 34, 128), (44, 44, 172), (28, 46, 188), (80, 50, 108),
       (72, 64, 138), (54, 72, 160), (26, 62, 172), (40, 70, 160)]


def curve(points, closed=True, n=8):
    """A smooth Catmull-Rom line through the points."""
    p = np.array(points, float)
    if not closed:
        p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(len(p) if closed else len(p) - 3):
        a, b, c, d = (p[(i + k) % len(p)] for k in range(4))
        for t in np.arange(n) / n:
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    if not closed:
        out.append(p[-2])
    return np.array(out)


def area(points):
    """A boolean mask of a polygon, sampled at 4x."""
    im = Image.new("L", (W * 4, HIGH * 4))
    ImageDraw.Draw(im).polygon([((x + OX) * 4, (y + OY) * 4) for x, y in points], fill=255)
    return np.asarray(im.resize((W, HIGH), Image.BOX)) > 120


def soft(m, r):
    k = np.exp(-0.5 * (np.arange(-3 * r, 3 * r + 1) / r) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        pad = [(3 * r, 3 * r) if a == axis else (0, 0) for a in (0, 1)]
        m = np.apply_along_axis(np.convolve, axis, np.pad(m, pad), k, "valid")
    return m


def light(mask, bulge=1.0):
    """Light from the upper left on the mask, as if it were a cushion."""
    m = mask.astype(float)
    h = np.sqrt(0.25 * soft(m, 2) + 0.35 * soft(m, 5) + 0.4 * soft(m, 10)) * 26 * bulge
    gy, gx = np.gradient(h)
    n = np.sqrt(gx**2 + gy**2 + 1)
    return 0.5 + 0.5 * (gx * 0.36 + gy * 0.66 + 0.62) / n


def outlined(a):
    """The dark, slightly coloured outline that Sp also draws."""
    solid, edge = a[..., 3] > 0, a.copy()
    for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
        m = np.roll(solid, step, axis) & ~solid & (edge[..., 3] == 0)
        edge[m, :3] = np.roll(a[..., :3], step, axis)[m] * 0.22 + np.array([30, 20, 34]) * 0.7
        edge[m, 3] = 255
    return Image.fromarray(edge)


class Bird:
    """A canvas of materials (colour ramps) and lightness, so feathers can overlap and share one light."""

    def __init__(self):
        self.v, self.m = np.zeros((HIGH, W)), np.full((HIGH, W), -1)
        self.ramps, self.dots = [], []

    def mat(self, ramp_):
        self.ramps.append(np.asarray(ramp_))
        return len(self.ramps) - 1

    def fill(self, mask, mat, v):
        self.m[mask] = mat
        self.v[mask] = np.broadcast_to(v, mask.shape)[mask]

    def shape(self, points, ramp_, lift=0.0, bulge=1.0):
        mask = area(points)
        self.fill(mask, self.mat(ramp_), light(mask, bulge) + lift)
        return mask

    def shade(self, mask, amount):
        self.v[mask] += amount

    def feather(self, x, y, deg, length, width, mat, lit, clip=None, point=0.55, rim=0.17, shaft=0.0, tip=None, bars=None):
        """One feather from (x, y): a tongue with a shaded lower edge and a lighter upper one."""
        a = np.deg2rad(deg)
        u = (XX - x) * np.cos(a) + (YY - y) * np.sin(a)
        v = -(XX - x) * np.sin(a) + (YY - y) * np.cos(a)

        def inside(u, length, width):
            t = np.clip(u / length, 0, 1)
            half = width / 2 * (0.7 + 0.3 * np.minimum(1, t / 0.5)) * np.sqrt(np.clip(1 - (np.maximum(0, t - point) / (1 - point)) ** 2, 0, 1))
            return (u >= 0) & (u <= length) & (np.abs(v) < half)

        m = inside(u, length, width)
        edge = m & ~inside(u, length - 1.1, width - 2.0) & (u > length * 0.25)
        low = v * np.cos(a) + (u - length * 0.6) * np.sin(a) * 0.8 > 0  # the edge that faces the ground
        if clip is not None:
            m, edge = m & clip, edge & clip
        self.m[m] = mat
        self.v[m] = (lit + 0.10 * (u / length - 0.62))[m]
        if shaft:
            self.v[m & (np.abs(v) < 0.55) & (u < length * 0.85)] += shaft
        self.v[edge & low] -= rim
        self.v[edge & ~low] += rim * 0.35
        if tip is not None:
            self.m[m & (u > length * 0.6) & ~(edge & low)] = tip
        if bars is not None:  # two dark stripes across the feather
            q = u / length
            self.m[m & (((q > 0.34) & (q < 0.56)) | (q > 0.8))] = bars
        return m

    def dot(self, x, y, colour, w=1, h=1):
        self.dots.append((int(round(x)) + OX, int(round(y)) + OY, colour, w, h))

    def image(self):
        out = np.zeros((HIGH, W, 4), np.uint8)
        v = self.v + bay(HIGH, W) * 0.045
        for i, r in enumerate(self.ramps):
            m = self.m == i
            out[m, :3] = r[np.clip((v[m] * len(r)).astype(int), 0, len(r) - 1)]
            out[m, 3] = 255
        for x, y, c, w, h in self.dots:
            out[y:y + h, x:x + w] = (*H(c).astype(int), 255)
        return outlined(out)


def close_hen(colour, breath=0.0, tilt=0.0, nod=(0, 0), eye=1.0, fluff=0.0, wings=None, call=False):
    """tilt: degrees the head turns, nod: how far it moves, eye: 1 open to 0 closed, fluff: 0 to 1,
    wings: "up" or "down" when he beats them, call: the beak is open."""
    cock = colour == "cock"
    P, b, r = PLUMAGE[colour], Bird(), np.random.default_rng(4)
    nx, ny = nod
    tall = 6 if cock else 0  # he carries himself high
    ta = np.deg2rad(tilt)

    def body(x, y):
        """Moves a point of the resting bird with the breath, the fluffing and the neck."""
        up = np.clip((80 - y) / 36, 0, 1)
        neck = np.clip((46 - y) / 22, 0, 1) * np.clip((x - 44) / 12, 0, 1)
        k = 1 + 0.055 * fluff * (1 - neck)
        x2, y2 = 50 + (x - 50) * k, 60 + (y - 60) * k
        return x2 + breath * 0.8 * np.clip((x - 40) / 40, 0, 1) * (1 - neck) + nx * neck + 4, y2 - breath * up * (1 - neck) + ny * neck + 3 - tall

    def head(x, y):
        dx, dy = x - 67, y - 25
        return 67 + dx * np.cos(ta) - dy * np.sin(ta) + nx + 4, 25 + dx * np.sin(ta) + dy * np.cos(ta) + ny + 3 - tall

    def at(f, points):
        return [f(x, y) for x, y in points]

    # legs: the far one first and darker
    for x, y, dark in ((58, 90, -0.16), (45, 92, 0.0)):
        x, y = x + 4, y + 3
        leg = b.mat(SHANK)
        for pts in ([(x - 1, y - 3), (x - 6, y - 0.4), (x - 6.5, y + 1), (x - 5, y + 1), (x, y - 0.5)],  # hind toe
                    [(x - 1, y - 5), (x + 4, y - 4), (x + 9.5, y - 2.6), (x + 10, y - 0.8), (x + 4, y - 2), (x, y - 1)],
                    [(x - 2, y - 4), (x + 2, y - 2), (x + 7.5, y + 0.6), (x + 7.5, y + 2.4), (x + 5, y + 2.2), (x - 1, y + 0.2)],
                    [(x - 1.9, 70), (x + 2.1, 70), (x + 1.7, y - 1), (x - 1.7, y - 1)]):
            m = area(pts)
            b.fill(m, leg, 0.66 + dark - (XX - x) * 0.03)
        shank = (np.abs(XX - x) < 2.4) & (YY < y - 2) & (YY > 70)
        b.shade(shank & (YY.astype(int) % 3 == 0) & (XX > x - 1), -0.2)  # scales
        if cock:
            b.fill(area([(x - 1, y - 9), (x - 7, y - 11), (x - 1, y - 6)]), leg, 0.8 + dark)  # the spur
        for tx, ty in ((x + 9, y - 2), (x + 7, y + 1), (x - 7, y)):  # claws
            b.dot(tx, ty, "#5a4038")

    # patterns: white tips on some of the feathers, or dark stripes. Always on the same feathers, however she moves.
    tips = b.mat(ramp(*P["tips"])) if "tips" in P else None
    bars = b.mat(ramp(*P["bars"])) if "bars" in P else None
    lucky = np.random.default_rng(11)

    def tip():
        return tips if tips is not None and lucky.random() < P["share"] else None

    # tail: a fan of long feathers, the lowest at the back
    tail = b.mat(P["tail"])
    fan = [] if cock else [(-162, 27, 8), (-154, 31, 8.5), (-146, 34, 9), (-138, 36, 9), (-130, 36, 9), (-122, 34, 8.5), (-114, 30, 8)]
    for i, (deg, length, wide) in enumerate(fan):
        x, y = body(31 + i * 0.5, 49 - i * 0.4)
        wob = fluff * (i - 3) * 1.6
        b.feather(x, y, deg + wob, length * (1 + 0.02 * breath), wide, tail, 0.46 + 0.04 * i, point=0.72, rim=0.26, shaft=0.10, bars=bars)

    if cock:
        def sickle(points, wide, lit_):
            """A long feather that hangs in a bow."""
            line = curve(at(body, points), closed=False)
            d = np.gradient(line, axis=0)
            d /= np.hypot(d[:, 0], d[:, 1])[:, None] + 1e-9
            q = np.linspace(0, 1, len(line))
            half = wide / 2 * np.minimum(1, 0.55 + q * 1.4) * np.sqrt(np.clip(1 - np.maximum(0, q - 0.55) ** 2 / 0.2025, 0.02, 1))
            side = np.stack([-d[:, 1], d[:, 0]], 1)
            whole = area(np.vstack([line + side * half[:, None], (line - side * half[:, None])[::-1]]))
            core = area(np.vstack([line + side * (half - 1.1)[:, None], (line - side * (half - 1.1)[:, None])[::-1]]))
            b.fill(whole, tail, lit_ - 0.3)
            b.fill(core, tail, lit_)
            shine = area(np.vstack([line + side * (half * 0.55)[:, None], (line + side * (half * 0.05)[:, None])[::-1]]))
            b.shade(shine & core, 0.17)

        w = fluff * 2
        for i, (deg, length) in enumerate(((-168, 24), (-158, 27), (-148, 29), (-138, 30), (-126, 30))):  # the short ones behind
            x, y = body(30 + i * 0.6, 50 - i)
            b.feather(x, y, deg, length, 8, tail, 0.34 + 0.03 * i, point=0.7, rim=0.2, shaft=0.08)
        for pts, wide, lit_ in (([(33, 48), (22, 34), (8, 32), (-4, 42), (-8, 56 - w)], 7, 0.42),
                                ([(34, 47), (25, 27), (10, 21), (-4, 29), (-11, 45 - w)], 7.5, 0.48),
                                ([(35, 47), (28, 21), (15, 11), (0, 14), (-10, 28 - w)], 8, 0.54),
                                ([(36, 47), (33, 18), (23, 4), (9, 2), (-3, 11 - w)], 8.5, 0.6)):
            sickle(pts, wide, lit_)

    # thighs: fluffy, just below the belly
    skin = b.mat(P["body"])
    for x, dark in ((57, -0.22), (45, -0.06)):
        t = curve(at(body, [(x - 9, 66), (x + 8, 66), (x + 6, 76), (x + 1.5, 82), (x - 3, 82), (x - 8, 76)]))
        m = area(t)
        b.fill(m, skin, light(m) + dark - 0.05)
        for yy in (80, 77, 74, 71):
            for dx in (-6, -2, 2, 6):
                fx, fy = body(x + dx * (0.55 + (82 - yy) * 0.05), yy - 4)
                b.feather(fx, fy, 95 - dx * 3, 6, 5, skin, light(m) + dark, m, rim=0.1)

    # the body, scalloped with feathers
    outline = [(60, 19), (56, 28), (50, 37), (41, 43), (30, 44), (20, 45), (15, 51), (19, 62), (29, 72), (44, 78),
               (60, 78), (73, 72), (81, 62), (83.5, 52), (81, 44), (76.5, 37), (72.5, 30), (72, 20)]
    mask = area(curve(at(body, outline)))
    lit = light(mask) - 0.1
    b.fill(mask, skin, lit)
    loose = mask if fluff < 0.5 else area(curve(at(lambda x, y: np.add(body(x, y), np.multiply((x - 50, y - 60), 0.09)), outline)))
    rest = area(curve(outline))  # the same feathers in every frame, however she moves
    lit = np.where(mask, lit, light(loose) - 0.1)
    spots = []
    for row, y in enumerate(np.arange(20, 82, 4.8)):
        for x in np.arange(10 + (row % 2) * 3.5, 90, 7):
            spots.append((x + r.uniform(-0.6, 0.6), y + r.uniform(-0.5, 0.5), r.uniform(-1, 1)))
    lie = np.array(LIE, float)
    for x, y, j in sorted(spots, key=lambda s: -np.hypot(s[0] - 68, (s[1] - 20) * 1.05)):
        w = 1 / (np.hypot(lie[:, 0] - x, lie[:, 1] - y) ** 2 + 4)
        a = np.deg2rad(lie[:, 2])
        deg = np.rad2deg(np.arctan2((w * np.sin(a)).sum(), (w * np.cos(a)).sum()))
        far = min(1, np.hypot(x - 68, y - 20) / 40)
        fx, fy = body(x, y)
        white = tip()
        if y < 30 or not rest[int(y) + OY, [int(x) + OX, min(W - 1, int(x) + OX + 4)]].all():
            continue
        size = 1 + 0.12 * fluff
        b.feather(fx, fy, deg + j * (5 + 9 * fluff), (6.5 + 4 * far) * size, (5.5 + 3.4 * far) * size, skin,
                  lit + j * 0.025, mask if fluff < 0.5 else None, rim=0.25, tip=white, bars=bars)

    # wing: long quills folded back, two rows of coverts, small scallops at the shoulder
    wing_line = [(66, 47), (60, 43), (48, 44), (34, 47), (22, 52), (17, 57), (28, 61), (42, 66), (55, 66), (64, 60), (68, 53)]
    wm = area(curve(at(body, wing_line)))
    wl = light(wm, 0.8) * 0.6 + lit * 0.4 - 0.04
    wl = np.where(wl > 0.6, 0.6 + (wl - 0.6) * 0.55, wl)
    if wings:
        wm &= False
    under = np.roll(np.roll(wm, 2, 0), 1, 1) & ~wm & mask
    b.shade(under, -0.24)
    wing = b.mat(P["wing"])
    b.fill(wm, wing, wl)
    band = b.mat(P["tail"]) if cock else wing
    for i in range(0 if wings else 8):  # flight feathers, the lowest first
        fx, fy = body(58 - i * 1.2, 63.5 - i * 2.25)
        b.feather(fx, fy, 181 - i * 1.6 + (3 - i) * fluff, 34 + min(i, 4) * 1.6, 5.4, wing, wl + 0.012 * i, None if i in (3, 4, 5) else wm, point=0.8, rim=0.3, shaft=0.07, bars=bars)
    for i in range(0 if wings else 6):  # great coverts
        fx, fy = body(62 - i * 1.6 - (i % 2) * 4, 63 - i * 3.2)
        b.feather(fx, fy, 178, 17, 5.6, band, wl + 0.02, wm, rim=0.24, shaft=0.05, tip=tip(), bars=bars)
    for col in range(0 if wings else 5):  # small coverts
        for i in range(6):
            fx, fy = body(53 + col * 3.6 - i * 0.7, 63.5 - i * 3.5 - (col % 2) * 1.7)
            b.feather(fx, fy, 172 - col * 3, 7.5 - col * 0.4, 5.2 - col * 0.2, wing, wl + 0.05, wm, rim=0.18, tip=tip(), bars=bars)
    if wings:
        # the open wing: long feathers, a green band and the copper shoulder, like a hand with its fingers spread
        first, last, px, py = (-172, -88, 58, 50) if wings == "up" else (172, 104, 58, 47)
        for n, long, wide, mat, lit_ in ((11, 47, 8, wing, 0.36), (9, 30, 7.5, band, 0.48), (8, 20, 7, wing, 0.6), (6, 11, 6, wing, 0.7)):
            for i in range(n):
                q = i / (n - 1)
                fx, fy = body(px, py)
                b.feather(fx, fy, first + (last - first) * q, long * (0.86 + 0.18 * np.sin(q * 2.6)), wide, mat, lit_ + 0.05 * q, point=0.75, rim=0.24, shaft=0.07)
    if cock:  # the golden feathers of the back, which hang down over the wings and the root of the tail
        saddle = b.mat(P["hackle"])
        for row in range(4):
            for i in range(9):
                fx, fy = body(25 + i * 2.5 + (row % 2) * 1.2, 45 + row * 2.2 - i * 0.35)
                b.feather(fx, fy, 122 - i * 2.5 + r.uniform(-4, 4), 14 - row * 1.4, 3.6, saddle, 0.5 + 0.05 * row + r.uniform(-0.06, 0.06), point=0.35, rim=0.17, shaft=0.05)
    # hackles: narrow neck feathers that fall over the shoulders
    hack = b.mat(P["hackle"])
    hm = area(curve(at(body, [(61, 15), (56, 28), (49, 38), (45, 44), (52, 49), (62, 51), (72, 50), (80, 46), (78, 40), (72.5, 31), (72, 18)])))
    hl = light(hm, 0.7) * 0.5 + lit * 0.5 - 0.02
    if cock:
        b.fill(hm & mask, hack, hl)  # no black breast between the golden feathers
    for row in range(8):
        y = 40 - row * 3.4
        left, right = 47 + row * 1.7, 78 - row * 0.4
        n = 9 - row // 2
        for i in range(n):
            q = (i + 0.5 * (row % 2)) / (n - 1)
            x = left + (right - left) * q
            fx, fy = body(x + r.uniform(-0.5, 0.5), y + 2.5 * np.sin(min(q, 1) * 3.1) + r.uniform(-0.8, 0.8))
            b.feather(fx, fy, 138 - 50 * q + row * (0.5 - q) * -2, 10.5 - row * 0.45, 3.9 + 0.5 * fluff, hack,
                      hl + r.uniform(-0.05, 0.05), mask, point=0.35, rim=0.17,
                      shaft=-0.24 if colour == "black" else 0.05, bars=bars)

    # head
    skull = b.shape(curve(at(head, [(60, 25), (59.5, 18), (63, 12.5), (69, 11), (75, 13), (78, 18), (77.5, 24), (73, 29), (66, 30)])), P["hackle"], -0.04)
    for x, y, deg in ((62, 25, 120), (66, 27, 105), (70, 28, 95), (61, 19, 130), (64, 22, 120), (64, 14, 150)):
        fx, fy = head(x, y)
        b.feather(fx, fy, deg + tilt, 5, 3.6, len(b.ramps) - 1, light(skull) - 0.04, None, rim=0.1)
    # comb
    b.shape(curve(at(head, [(58, 20), (52, 13), (52, 9), (57, 11), (55.5, 2), (58.5, 0), (62, 8), (63, -4.5), (66, -6), (68.2, 5), (71, -5.5),
                            (74, -5.5), (74.4, 6), (78.5, -1), (81, 0), (79.8, 8), (83, 6.5), (84, 9.5), (80, 16), (72, 15), (65, 15)]
                            if cock else [(60, 17), (57.5, 10), (59, 7.5), (62, 11), (62.5, 4), (65, 2.5), (67, 8.5), (69, 2), (71.5, 1.8),
                            (72.2, 8.5), (75.2, 4.5), (77, 5.5), (76.5, 10.5), (79, 9.5), (80, 11.5), (78, 16), (72, 15), (66, 15)]), n=5), COMB, -0.2, 0.7)
    # beak, upper half hooked over the lower
    b.shape(at(head, [(76, 21), (82, 27), (80, 29.5), (75, 27)] if call else [(76, 21), (83, 23), (82, 25.4), (76, 26)]), HORN, -0.28, 0.4)
    b.shape(curve(at(head, [(76, 16), (80, 16.8), (84, 19.6), (86, 24), (82, 22.8), (76, 23)]), n=4), HORN, -0.05, 0.5)
    x, y = head(80, 18.6)
    b.dot(x, y, "#7c5230")
    # bare red face, wattle and ear lobe
    b.shape(curve(at(head, [(66, 19), (67, 14.5), (72, 13), (77, 15), (78.5, 20), (77, 25), (72, 26), (67.5, 24)])), COMB, -0.12, 0.5)
    sway = tilt * 0.06
    b.shape(curve(at(head, [(72, 24), (79, 24), (81.5 - sway, 31), (80 - sway, 40), (76 - sway, 42.5), (72.4 - sway, 39), (71 - sway, 31)] if cock else [(73, 24), (78, 24), (79 - sway, 29), (77.5 - sway, 34), (74.5 - sway, 34.5), (72.6 - sway, 30)])), COMB, -0.2, 0.9)
    b.shape(curve(at(head, [(64, 22), (67, 21.5), (69, 24), (68, 28.5), (65.5, 29), (63.6, 26)])), P["lobe"], 0.15, 0.7)

    # eye: amber with a dark pupil and a window-light glint
    ex, ey = head(71.5, 18.5)
    ex, ey = int(round(ex)) - 4, int(round(ey)) - 3
    rows = {1.0: ["  ooo  ", " oappo ", "oaGGppo", "oaGpppo", "oappppo", " oaggo ", "  ooo  "],
            0.5: ["       ", "  ooo  ", " oappo ", "oaGGppo", "oolllpo", " lllll ", "  lll  "],  # the lower lid rises
            0.0: ["       ", "  lll  ", " lllll ", "olllllo", "oollloo", " ooooo ", "  lll  "]}[eye]
    ink = dict(o="#2a141c", a="#e39a34", p="#140c14", G="#ffffff", g="#f6c860", l="#ee9c84")
    for j, line in enumerate(rows):
        for i, c in enumerate(line):
            if c != " ":
                b.dot(ex + i, ey + j, ink[c])
    return b.image()


COCK_FOOT = (51 + 18, 95 + 14)


def close_cock(**pose):
    canvas(126, 114, 18, 14)
    try:
        return close_hen("cock", **pose)
    finally:
        canvas()


# the down of the chicks: body, back, cheeks
DOWN = {"yellow": (ramp("#a06a28", "#c98f32", "#e6b444", "#f6d060", "#fce488", "#fff4b8"), "#d29a36"),
        "brown": (ramp("#5a3426", "#84522f", "#ae7a42", "#cfa060", "#e6c488", "#f6e2b4"), "#5e3626"),
        "dark": (ramp("#1a141f", "#2a2430", "#3e3844", "#5a5560", "#a89c94", "#f0e4c8"), "#241e2a"),
        "grey": (ramp("#44465a", "#666a80", "#8c92a6", "#aeb5c4", "#cdd3da", "#ecece4"), "#565a70")}


def close_chick(down, breath=0.0, tilt=0.0, eye=1.0, nod=0.0):
    """A chick, all fluff."""
    D, back = DOWN[down]
    b, r = Bird(), np.random.default_rng(8)
    ta = np.deg2rad(tilt)

    def head(x, y):
        dx, dy = x - 62, y - 40
        return 62 + dx * np.cos(ta) - dy * np.sin(ta) + nod, 40 + dx * np.sin(ta) + dy * np.cos(ta) + nod - breath

    for x, y, dark in ((56, 91, -0.16), (45, 94, 0.0)):
        leg = b.mat(SHANK)
        for pts in ([(x - 1, y - 3), (x + 8, y - 1.6), (x + 8, y + 0.2), (x, y)], [(x - 1, y - 2), (x + 5, y + 1.4), (x + 4, y + 2.6), (x - 2, y + 0.6)],
                    [(x, y - 2.5), (x - 5, y - 0.6), (x - 5, y + 0.8), (x, y)], [(x - 1.5, 76), (x + 1.5, 76), (x + 1.3, y), (x - 1.3, y)]):
            b.fill(area(pts), leg, 0.7 + dark)
    skin = b.mat(D)

    def fluffy(points, lift, lie, spots, size, bulge=1.0):
        m = area(curve(points))
        lit = light(m, bulge) + lift
        b.fill(m, skin, lit)
        out = area(curve([(px + (px - np.mean([q[0] for q in points])) * 0.05, py + (py - np.mean([q[1] for q in points])) * 0.05) for px, py in points]))
        ys, xs = np.nonzero(m)
        for i in r.permutation(len(ys))[:spots]:
            x, y = xs[i], ys[i]
            b.feather(x, y, lie + r.uniform(-28, 28), size * r.uniform(0.7, 1.2), 2.6, skin, lit + r.uniform(-0.05, 0.07), out, point=0.3, rim=0.09)
        return m

    fluffy([(24, 58), (17, 55), (17, 62), (24, 75), (36, 84), (50, 86), (63, 82), (71, 71), (71, 59), (62, 50), (46, 49 - breath), (33, 53 - breath)], -0.02, 150, 420, 7)
    # the little wing
    wing = curve([(52, 60), (43, 57 - breath), (32, 61), (25, 68), (33, 72), (45, 73), (53, 68)])
    m = area(wing)
    b.shade(np.roll(m, 2, 0) & ~m & (b.m == skin), -0.2)
    b.fill(m, skin, light(m, 0.8) - 0.06)
    for i in range(5):
        b.feather(49 - i, 70 - i * 2.4, 176 - i * 2, 21, 4.4, skin, light(m, 0.8) + 0.01 * i - 0.05, None, rim=0.22)
    skull = fluffy(at_(head, [(44, 38), (47, 27), (57, 20), (69, 22), (78, 31), (79, 43), (72, 53), (60, 57), (49, 51)]), 0.03, 118, 300, 5)
    # the stripe over the back of the head
    if down in ("brown", "dark"):
        cap = area(curve(at_(head, [(45, 36), (49, 27), (57, 21), (66, 21), (70, 25), (60, 28), (54, 36), (50, 46)])))
        b.fill(cap & (b.m == skin), b.mat(D * 0.3 + H(back) * 0.6), light(skull) - 0.04)
    b.shape(at_(head, [(76, 41), (84, 42.5), (82, 45), (76, 45.5)]), HORN, -0.28, 0.4)
    b.shape(curve(at_(head, [(76, 35), (82, 37.4), (88, 41.6), (82, 42.4), (76, 42.4)]), n=4), HORN, -0.02, 0.5)
    ex, ey = head(68, 36)
    ex, ey = int(round(ex)) - 3, int(round(ey)) - 4
    rows = {1.0: ["  ooo  ", " ooooo ", "ooGGooo", "ooGoooo", "ooooooo", "ooooogo", " ooggo ", "  ooo  "],
            0.0: ["       ", "       ", "       ", "o     o", "oo   oo", " ooooo ", "       ", "       "]}[eye]
    for j, line in enumerate(rows):
        for i, c in enumerate(line):
            if c != " ":
                b.dot(ex + i, ey + j, dict(o="#1c1218", G="#ffffff", g="#7a5a48")[c])
    return b.image()


def at_(f, points):
    return [f(x, y) for x, y in points]


CHICK_FOOT = (51, 95)

# ---- the small hens ----
SHEEN = ramp("#120e1a", "#1c1826", "#272636", "#2f3a48", "#3f6466")
NECK = ramp("#5a3020", "#93592a", "#c88c36", "#e6b850", "#f8dc88")
DARKTAIL = ramp("#1d141f", "#2e1e26", "#47292a", "#643c34", "#80543f")
RUST = ramp("#4a2428", "#74382c", "#a05834", "#c67e48", "#e2a468")
GOLD = ramp("#8a5a2a", "#b8802f", "#dba440", "#f0c25c", "#fbdf8e")
SLATE = ramp("#3a3b4e", "#565c72", "#7a849a", "#9ba8ba", "#c2cdd8")
SLATE2 = ramp("#2a2a3b", "#3e4155", "#565d73", "#707a90", "#929db0")
FOX = ramp("#46202a", "#6c2e28", "#94452c", "#b8623a", "#d68a58")
STRIPE = ramp("#6e6a7a", "#9a97a3", "#bfbcc2", "#dcd9d9", "#f4f2ec")
CHEST = ramp("#30121d", "#4c1a20", "#6e2824", "#8e3a2a", "#b05a40")
CHEST2 = ramp("#4c1a20", "#742a24", "#9c402a", "#c05e38", "#dc8a58")
INKY = ramp("#17131f", "#23202d", "#322f3c", "#454350", "#62636f")
CREAM = ramp("#b0917c", "#dcc09a", "#f0dab0", "#f9ebcc", "#fff8e6")
APRICOT = ramp("#ac5e30", "#d07e3c", "#e89c50", "#f4b86e", "#fcd498")
CHOCO = ramp("#24161e", "#382228", "#4e3032", "#64423c", "#80584a")
COPPER = ramp("#782c22", "#b04a2a", "#d86a34", "#f08c48", "#fab270")
DUSK = ramp("#43465e", "#636884", "#878eaa", "#a8b0c6", "#cdd4e0")
CINNAMON = ramp("#8c4228", "#ae5a30", "#cc783e", "#e0985a")
SNOW = ramp("#cfc6cc", "#e6ddd8", "#f6eee2", "#fffaf0")
# body, tail, neck
SMALL = {"white": (WHITE, WHITE, WHITE), "brown": (BRN, DARKTAIL, RUST), "black": (SHEEN, SHEEN, NECK),
         "golden": (GOLD, GOLD, GOLD), "grey": (SLATE, SLATE2, SLATE2), "flowery": (FOX, INKY, FOX),
         "collar": (WHITE, SHEEN, INKY), "striped": (STRIPE, STRIPE, STRIPE), "chestnut": (CHEST, SHEEN, CHEST2),
         "dotted": (INKY, INKY, INKY),
         "cream": (CREAM, APRICOT, APRICOT), "copper": (CHOCO, SHEEN, COPPER), "dusk": (DUSK, SLATE2, NECK),
         "gilded": (GOLD, GOLD, GOLD), "speckled": (WHITE, CINNAMON, CINNAMON)}


def pattern(colour, x, y):
    """White dots or dark stripes on a small hen whose body is at (x, y)."""
    if colour in ("flowery", "dotted", "speckled"):
        def dots(X, Y):
            i, j = np.floor(X - x), np.floor(Y - y)
            return (j % 2 == 0) & ((i + j) % 4 == 0) & (j > 4)
        return [(CINNAMON[:2] if colour == "speckled" else SNOW, dots)]
    if colour in ("striped", "gilded"):
        return [(INKY if colour == "striped" else FOX, lambda X, Y: np.floor(Y - y + np.floor((X - x) / 3)) % 3 == 0)]
    return None


LEG, LEG2, RED, BEAK, INK = "#d9912f", "#a86c2a", "#d8453a", "#f0b040", "#160d12"


def hen(colour, head=(0, 0), down=0, up=0, feet=((7, 0), (9, 0)), eye=1, wing=None, sit=False, puff=0.0, tail=0, k=1, call=False):
    """head: how far it moves, down: 0 upright to 2 beak in the grass, up: height of the body, call: the beak is open,
    feet: (x, lift) of the far and the near foot, wing: 0 half open, 1 raised, 2 beating down."""
    R, T, N = SMALL[colour]
    s = Sp(28, 26, k)
    x, y = 7, 9 - up + (3 if sit else 0)
    hx, hy = 11.6 + head[0], 4.4 + head[1]
    tilt, look = down * 9, dict(tex=pattern(colour, x, y))
    if wing == 1:
        s.e(x + 7.2, y + 2.4, -2, 1.8, 4.6, 1.2, np.array(R) * 0.8, rot=-16)
    s.e(x + 3 - down * 0.4 - 0.6 * sit, y + 6 - down * 0.9, 0, 3.4, 2.2, 1.5, T, rot=48 + tail - (8 if sit else 0), **(look if colour in ("striped", "gilded") else {}))
    if colour != "white":
        s.e(x + 2.2 - down * 0.4, y + 4.6 - down * 0.9, 0.2, 2, 1.3, 1.5, T, rot=62 + tail - (8 if sit else 0))
    s.e(x + 7.6, y + 9 - (0.6 if sit else 0), 0, 4.8 + puff, 3.8 + puff * 0.6, 3.6, R, rot=tilt, **look)
    if wing is None:
        s.e(x + 6.6, y + 9 - down * 0.2, 2.8, 2.9, 2, 1, np.array(R) * (0.88 if colour not in ("black", "dotted") else 1.1), rot=tilt, **look)
    s.cap([(x + 10.4 + min(down, 1) * 0.8, y + 7.6 + down * 0.4, 1, 2.3 + puff * 0.3), (x + hx, y + hy, 1, 1.7)], N, **(look if colour in ("striped", "gilded") else {}))
    if wing is not None:
        a, b, c, d, rot = [(4.6, 7.0, 4.3, 1.9, 18), (4.4, 3.4, 2.3, 5.2, -38), (5.4, 10.6, 3.9, 2.0, -38)][wing]
        s.e(x + a, y + b, 5, c, d, 1.4, np.array(R) * 0.94, rot=rot, **look)
        for i in range(3):  # the tips of the quills
            q = [(1 + i, 5 + i), (i * 1.3, 1 - i), (2 + i, 12 + (i > 0))][wing]
            s.px(x + q[0], y + q[1], "#%02x%02x%02x" % tuple(np.array(R)[1].astype(int)))
    hx, hy = int(round(x + hx - 11.6)), int(round(y + hy - 4.4))  # the pixels of the face move in whole steps
    if down < 2:
        s.px(hx + 11, hy + 1, RED, 2, 1).px(hx + 10, hy + 2, RED, 2, 1).px(hx + 12, hy + 1, "#ec6a50")
        s.px(hx + 13, hy + 4 + down - call, BEAK, 2, 1)
        if call:
            s.px(hx + 13, hy + 4, INK).px(hx + 13, hy + 5, BEAK, 2, 1)
        s.px(hx + 13 - min(down, 1), hy + 5 + down + call, RED, 1, 2 if eye and not down else 1)
    else:
        s.px(hx + 12, hy + 2, RED, 2, 1).px(hx + 13, hy + 3, RED, 1, 2).px(hx + 13, hy + 2, "#ec6a50")
        s.px(hx + 12, hy + 6, BEAK, 1, 2).px(hx + 11, hy + 6, RED, 1, 1)
    if eye:
        s.px(hx + 12, hy + 4, INK)
    else:
        s.px(hx + 11, hy + 4, "#54303a", 2, 1)
    if not sit:
        for (fx, lift), c in zip(feet, (LEG2, LEG)):
            top = y + 12
            s.px(x + fx, top, c, 1, 9 + 14 - lift - top).px(x + fx + 1, 9 + 14 - lift, c)
    return s.out(inner=3.4)


HEN_AT = (7 + 8 + 1, 9 + 14 + 1)


# a young hen, not yet full grown, is the same bird a little smaller
YOUNG = 0.76
YOUNG_AT = tuple(int(round((v - 1) * YOUNG)) + 1 for v in HEN_AT)


def nest(front, eggs=0, k=1):
    """Straw in a ring. The hen sits between the back, which holds the eggs, and the front."""
    s, r = Sp(30, 15, k), np.random.default_rng(5)
    S = ramp("#6e4a28", "#a07434", "#cc9f48", "#e8c468", "#f8e29a")
    if not front:
        s.e(14.5, 8.4, 0, 12.6, 4.6, 2, S).e(14.5, 8.2, 2, 9.4, 3.0, 1, ramp("#4a3024", "#5e3e28", "#745030", "#8a6238"))
        for x, y in ((10.6, 8), (18.4, 8.2), (14.5, 7.4))[:eggs]:
            s.e(x, y, 5, 2.5, 3.1, 2, ramp("#b08a74", "#d9b698", "#f2dcc0", "#fff2de"), rot=8)
    lines = [(a, 0.0) for a in np.linspace(0.1, 3.04, 26)] if front else [(a, 0.0) for a in np.linspace(3.2, 6.2, 22)]
    if front:
        s.cap([(2.6, 9, 6, 1.6), (7, 12, 7, 1.9), (14.5, 13, 7, 2.0), (22, 12, 7, 1.9), (26.4, 9, 6, 1.6)], S)
    for a, _ in lines:  # single straws, some of them sticking out
        q = r.uniform(0.88, 1.14)
        x, y = 14.5 + np.cos(a) * 12.4 * q, 8.6 + np.sin(a) * 4.4 * q
        s.px(x, y, ("#f8e29a", "#a07434", "#e8c468", "#7e5630")[r.integers(4)], int(r.integers(1, 4)), 1)
    return s.out()


# ---- the small cock ----
def cock(head=(0, 0), down=0, up=0, feet=((12, 0), (15, 0)), eye=1, wing=None, tail=0.0, call=False):
    """Taller than a hen, with a neck of gold and a tail like a fountain. The poses work as for the hen."""
    s = Sp(38, 36)
    G = ramp("#0f2429", "#17383a", "#215049", "#33755f", "#6cb48a")
    D, C = ramp("#1a141f", "#2a222e", "#3a303e", "#4e4250"), ramp("#6a2422", "#983628", "#c04e2e", "#dc7040", "#f29a62")
    N = ramp("#a04c28", "#d47c30", "#f0a840", "#fbca62", "#ffe694")
    x, y = 11, 17 - up
    tilt = down * 9
    if wing == 1:
        s.e(x + 7.6, y + 2, -2, 2, 5.6, 1.2, np.array(C) * 0.7, rot=-16)
    # the tail: feathers that rise and fall over in a bow
    tx, ty = x + 3.4, y + 5.6 - down
    for i, (a, b, c) in enumerate((((-3.4, -4.4), (-6.8, -4.2), (-8.6, 0.8)), ((-2.6, -7.2), (-6.4, -8.2), (-9.4, -3.6)), ((-1.2, -9.4), (-4.8, -11.6), (-8.6, -8.4)))):
        s.cap([(tx, ty, i, 1.7), (tx + a[0], ty + a[1] + tail, i, 1.5), (tx + b[0], ty + b[1] + tail, i, 1.25), (tx + c[0], ty + c[1] + tail * 1.6, i, 0.7)], G)
    s.e(x + 8.2, y + 9, 0, 5.4, 4.1, 3.8, D, rot=tilt - 8)
    if wing is None:
        s.e(x + 6.8, y + 8.6, 3, 3.7, 2.4, 1.2, C, rot=tilt - 4)
        s.e(x + 4.2, y + 10, 3.4, 2, 1.2, 1, G, rot=tilt - 4)
    s.e(x + 4.4, y + 6.6, 4, 2.7, 1.6, 1.2, N, rot=tilt - 28)  # the golden back
    hx, hy = 14 + head[0], 1.6 + head[1]
    s.cap([(x + 11, y + 7.2 + down * 0.6, 2, 3.0), (x + hx, y + hy, 3, 1.9)], N)
    if wing is not None:
        a, b, c, d, rot = [(4.8, 6.6, 5, 2.2, 18), (4.6, 2.2, 2.6, 6.2, -38), (5.6, 11, 4.4, 2.3, -38)][wing]
        s.e(x + a, y + b, 6, c, d, 1.4, C, rot=rot)
        for i in range(4):
            q = [(0 + i, 4 + i), (i * 1.3 - 1, -1.6 - i), (1 + i, 12 + (i > 0))][wing]
            s.px(x + q[0], y + q[1], "#1d4a48")
    fx, fy = int(round(x + hx - 1.6)), int(round(y + hy - 1.4))
    if down < 2:
        s.px(fx - 1, fy - 2, RED, 4, 2).px(fx - 1, fy - 3, RED).px(fx + 1, fy - 4, RED, 1, 2).px(fx + 3, fy - 3, RED, 1, 2).px(fx + 1, fy - 2, "#ec6a50", 2, 1)  # the comb
        s.px(fx + 3, fy + 1, BEAK, 2, 1).px(fx + 3, fy + 2, "#c8842c" if call else RED, 1, 1)
        s.px(fx + 2, fy + 2, RED, 2, 3 - down).px(fx + 2, fy + 1, "#e0685a")
        if call:
            s.px(fx + 4, fy, BEAK).px(fx + 3, fy + 2, BEAK, 2, 1)
    else:
        s.px(fx + 2, fy - 1, RED, 2, 2).px(fx + 4, fy, RED, 1, 3).px(fx + 3, fy, "#ec6a50")
        s.px(fx + 2, fy + 4, BEAK, 1, 2).px(fx, fy + 3, RED, 2, 2)
    if eye:
        s.px(fx + 1, fy, INK)
    else:
        s.px(fx, fy, "#54303a", 2, 1)
    for (q, lift), c in zip(feet, (LEG2, LEG)):
        top = y + 12
        s.px(q + 3, top, c, 1, 32 - lift - top).px(q + 3, 32 - lift, c, 3, 1).px(q + 2, 31 - lift, c)
    return s.out(inner=3.4)


COCK_AT = (20, 33)


def chick(step=0, down="yellow"):
    s = Sp(13, 13)
    D, back = DOWN[down]
    Y = D[[0, 1, 2, 3, 4]] if down == "dark" else D[[0, 1, 3, 4, 5]]
    s.e(5.2, 7.2, 0, 3.1, 2.7, 2.4, Y).e(7.6, 4.4, 1, 2.2, 2.1, 2, Y, g=1).e(4.4, 7.4, 3, 1.6, 1.1, 0.8, np.array(Y) * 0.92)
    if down != "yellow":
        s.px(6, 3, back, 2, 1).px(5, 4, back, 1, 2)
    if down == "dark":
        s.px(8, 5, "#e8dcc0", 1, 1).px(6, 8, "#d8ccb4", 2, 1)
    s.px(8, 4, INK if down != "dark" else "#f4ead8").px(10, 4 + (step == 1), "#e08a34")
    for x, lift in (((4, 0), (6, 0)), ((3, 0), (7, 0)), ((5, 0), (6, 1)))[max(0, step - 1)]:
        s.px(x, 10, "#c87c34", 1, 1 - lift)
    return s.out()


# ---- the cat ----
TABBY = ramp("#6b2f22", "#8c4226", "#b0602e", "#cc7c40", "#e09a58")


def striped(freq=1.5, lean=0.3, low=99):
    return [(TABBY, lambda x, y: (np.sin(x * freq + y * lean) > 0.55) & (y < low))]


def cat_face(s, x, y, eye=1, blinkc="#7a3a26"):
    """Ears, eyes and nose on a head with its middle at (x, y), looking to the right and at us."""
    for ex in (-2, 2):
        s.px(x + ex, y - 4, "#cf7a3a", 1, 2).px(x + ex, y - 3, "#d9948a" if ex > 0 else "#9c4c2a")
    s.px(x, y - 2, "#9c4c2a").px(x - 1, y - 2, "#9c4c2a")
    for ex in (-1, 2):
        s.px(x + ex, y, "#2c3a22" if eye else blinkc)
    s.px(x + 1, y + 1, "#d98078").px(x, y + 2, "#fbe6cc", 3, 1)


def cat_sleep(breath):
    s = Sp(24, 16)
    b = (0, 0.35, 0.7, 0.35)[breath]
    s.e(9.5, 8.6 - b * 0.5, 0, 7.4, 4.6 + b * 0.5, 4, OR, tex=striped(1.5, 0.35, 9))
    s.e(5.6, 9.4 - b * 0.3, 2.2, 3.9, 3.3 + b * 0.3, 2.4, OR, tex=striped(1.3, 0.6, 9))
    s.e(15.6, 9.0, 7, 3.5, 3.0, 2.6, OR)
    s.cap([(2.6, 10.6, 5, 1.2), (6, 12.2, 6, 1.35), (11, 12.6, 6, 1.35), (14, 12.4, 7, 1.0)], OR, tex=striped(1.6, 0))
    s.px(14, 12, "#fbe6cc")
    for ex in (13, 17):
        s.px(ex, 4, "#cf7a3a", 1, 2).px(ex, 5, "#9c4c2a")
    s.px(15, 7, "#9c4c2a", 1, 1).px(13, 9, "#54241e", 2, 1).px(17, 9, "#54241e", 2, 1).px(15, 10, "#fbe6cc", 3, 1).px(16, 10, "#d06a68")
    return s.out()


def cat_sit(frame):
    s = Sp(22, 22)
    tip = [(3.2, 17.4), (2.0, 15.6), (1.8, 13.6), (2.4, 16.4)][frame]
    s.cap([(8, 18.6, -1, 1.2), (4.8, 18.8, -1, 1.2), (*tip, -1, 0.95)], OR, tex=striped(1.6, 0.4))
    s.e(9, 15.6, 0, 4.2, 4.1, 3.4, OR, tex=striped(1.4, 0.7)).cap([(10.6, 14, 0.5, 3.4), (12.2, 9.6, 0.5, 2.6)], OR, tex=striped(0.2, 1.7))
    s.cap([(12.4, 13, 2, 1.7), (13, 19, 2, 1.0)], OR).e(12.9, 11.8, 3.4, 1.5, 2.2, 1.4, WHITE)
    s.e(9.2, 17, 3.2, 2.8, 2.6, 1.6, OR).e(11, 19.2, 4, 2, 0.9, 1, OR).e(13.8, 19.2, 4, 1.4, 0.9, 1, WHITE)
    s.e(13, 6.2, 4, 3.5, 3.0, 2.8, OR)
    cat_face(s, 13, 6, eye=frame != 2)
    return s.out()


def cat_walk(frame):
    s = Sp(30, 20)
    f = frame * np.pi / 2
    up = 0.5 * abs(np.sin(f))
    def leg(x, phase, z, R):
        a = np.sin(f + phase)
        lift = 1.4 * max(0, np.cos(f + phase))
        s.cap([(x, 11, z, 1.8), (x + a * 1.6 - 0.2, 14, z, 1.1), (x + a * 2.6, 16.6 - lift, z, 0.95)], R)
    dark = np.array(OR) * 0.72
    leg(8, np.pi, -3, dark), leg(18, 0, -3, dark)
    s.cap([(6, 8.8 - up, -1, 1.2), (3.2, 6.4 - up, -1, 1.1), (3.0 + 0.6 * np.sin(f), 2.6 - up, -1, 0.95)], OR, tex=striped(0.2, 1.6))
    s.e(12.6, 9.4 - up, 0, 7.6, 3.4, 3.2, OR, tex=striped(1.45, 0.25, 10))
    leg(8, 0, 2, OR), leg(17.6, np.pi, 2, OR)
    s.e(20.6, 7.2 - up, 4, 3.4, 2.9, 2.8, OR)
    cat_face(s, 21, 7 - (up > 0.3))
    return s.out()


# ---- hedgehog and hares ----
def hedgehog(frame):
    s = Sp(22, 14)
    Q = ramp("#2e2226", "#4a3630", "#6e5442", "#927458", "#b49a76")
    F = ramp("#5c4238", "#8a6a54", "#b8967a", "#d8bc9c", "#ecd8bc")
    bob = frame % 2
    for x, phase in ((5, 0), (8, 2), (12, 1), (14, 3)):
        step = ((phase + frame) % 4) in (0, 1)
        s.px(x + step, 11, "#6a4a3c", 2, 1)
    s.e(14.6, 8.8 - 0.4 * bob, 1, 3.4, 2.4, 2.2, F).e(17.4, 9.6 - 0.4 * bob, 1.4, 1.8, 1.0, 1.2, F, g=1)
    s.e(8.4, 6.8 - 0.4 * bob, 2, 6.7, 4.9, 4.4, Q)
    r = np.random.default_rng(3)
    for i in range(30):  # quills with pale tips
        a, q = i * 2.4, np.sqrt((i + 0.5) / 30)
        x, y = 8.2 + np.cos(a) * q * 5.6, 6.6 + np.sin(a) * q * 4 - bob * 0.4
        s.px(x, y, ("#d8c09a", "#3a2a2a", "#a88a68")[i % 3])
        if i % 3 == 0:
            s.px(x - 1, y + 1, "#4a3630")
    for x, y in ((1, 5), (3, 2), (6, 1), (9, 0), (12, 2), (1, 8)):  # the prickly outline
        s.px(x, y + bob * 0, "#6e5442")
    s.px(15, 8 - bob * 0, "#140c12").px(19, 9, "#1c1216").px(13, 7, "#c49a80")
    return s.out()


HARE = {
    "": (ramp("#4a3230", "#74503e", "#9c7250", "#c09468", "#dcb88c"), WHITE, "#d8a898"),
    ".winter": (ramp("#8e98b0", "#b4bccb", "#d6dbe2", "#eef0f0", "#fffffc"), ramp("#a0a8bc", "#c6ccd8", "#e6e9ec", "#fafaf8", "#ffffff"), "#dcb4b0"),
}


def hare_ear(s, x0, y0, x1, y1, R, z=3, tip=2):
    s.cap([(x0, y0, z, 1.0), ((x0 + x1) / 2, (y0 + y1) / 2, z, 1.25), (x1, y1, z, 0.7)], R)
    s.px(x1 - 0.5, y1 - 0.5, "#241a20", 1, tip)


def hare_idle(frame, look):
    R, belly, pink = HARE[look]
    s = Sp(22, 24)
    s.e(3.6, 18.8, -1, 1.9, 1.7, 1.5, belly)
    s.e(8.2, 16.6, 0, 5.2, 4.7, 4, R).cap([(10, 14.8, 0.5, 3.6), (12.8, 12, 0.5, 2.5)], R)
    s.cap([(12.6, 15, 1, 1.6), (13.4, 20, 1, 0.9)], R).e(13.4, 14.6, 1.6, 1.4, 2.6, 1.4, belly)
    s.e(7.4, 17.8, 3, 3.3, 2.9, 1.8, R).e(9.2, 20.3, 4, 3.2, 1.0, 1, R).e(14.4, 20.4, 3, 1.3, 0.8, 1, R)
    hare_ear(s, 12.4, 7.2, 10.6 - frame * 1.2, 1.8 + frame, np.array(R) * 0.82, 2)
    hare_ear(s, 13.4, 7, 13, 1.4, R, 5)
    s.px(13, 4, pink, 1, 2)
    s.e(14.4, 9.4, 4, 3.0, 2.5, 2.4, R, rot=18, g=90).e(16.7, 10.4, 4.6, 1.7, 1.4, 1.6, R, g=90).e(16.6, 11.4, 5, 1.2, 0.8, 1, belly, g=90)
    s.px(15, 8, INK, 1, 2).px(15, 7, "#f4e6cc").px(18, 10 - frame, "#7a4844")
    return s.out()


def hare_run(frame, look):
    R, belly, pink = HARE[look]
    s = Sp(34, 22)
    dark = np.array(R) * 0.75
    # hind feet, fore feet, height and bend of the back over one leap
    hind, fore, up, bend = [((3, 16), (27, 15), 2.5, -6), ((12.5, 15.5), (22.5, 17.6), 1.5, 5), ((18, 17), (14, 16.6), 0.8, 11), ((4.5, 17.6), (24.5, 13.5), 1.6, -10)][frame]
    cy = 11 - up
    for z, c, k in ((-3, dark, 1.8), (2, R, 0)):
        s.cap([(9.5, cy + 1.6, z, 2.7), ((9.5 + hind[0]) / 2 + (2 if frame == 2 else -0.6), (cy + hind[1]) / 2 + 1.6, z, 1.7), (hind[0] + k, hind[1], z, 1.0)], c)
        s.cap([(19, cy + 1.6, z, 1.9), ((19 + fore[0]) / 2, (cy + fore[1]) / 2 + 1, z, 1.2), (fore[0] - k, fore[1], z, 0.9)], c)
    s.e(4.6, cy - 0.6 + (2 if frame == 2 else 0), -1, 1.8, 1.5, 1.4, belly)
    s.e(10.4, cy + (0.8 if frame == 2 else 0), 0, 5.8, 3.6, 3.4, R, rot=-bend * 1.4, g=80).e(17, cy + 0.2, 0, 5.6, 2.9, 3, R, rot=bend, g=80)
    s.e(15, cy + 2.8, 1.6, 4.6, 0.9, 1.6, belly, rot=bend, g=80)
    hy = cy - 2.6
    hare_ear(s, 21.4, hy - 1.4, 16.4, hy - 4.2 + frame % 2, dark, 3, 1)
    hare_ear(s, 22.2, hy - 1.6, 17.6, hy - 5.4 + frame % 2, R, 5, 1)
    s.cap([(20, cy - 0.4, 1, 2.6), (22.6, hy, 3, 2.3)], R, g=85).e(23.6, hy, 4, 3.0, 2.3, 2.4, R, rot=14, g=85).e(26, hy + 0.9, 4.6, 1.6, 1.3, 1.6, R, g=85)
    s.px(24, hy - 1, INK, 1, 2).px(27, hy, "#7a4844")
    return s.out()


# ---- tiny things, pixel by pixel ----
def pixels(rows, colours, line=True):
    a = np.zeros((len(rows) + 2, max(map(len, rows)) + 2, 4), np.uint8)
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            if c != " ":
                a[y + 1, x + 1] = (*H(colours[c]).astype(int), 255)
    return outlined(a) if line else Image.fromarray(a)


# the great tit, talgoxe: black cap and bib, white cheek, yellow breast, blue-grey wing
TIT = dict(k="#34344c", K="#f4f0e8", w="#fbf7ea", g="#8a9c4c", G="#6c8040", b="#7f9ab4", B="#566f8c", y="#f2d050", Y="#d6ac38", n="#4c4650", l="#6a5a5c")
TIT_HOP = [
    ["            ",
     "      kkk   ",
     "     kkkkk  ",
     "    gwwwKkn ",
     "   ggwwwk   ",
     "  gGggykyy  ",
     " BbwbbykyY  ",
     "BBBBbyyyY   ",
     "BB   l l    "],
    ["      kkk   ",
     "     kkkkk  ",
     "    gwwwKkn ",
     "   ggwwwk   ",
     "BBgGggykyy  ",
     "BBbwbbykyY  ",
     "   BbyyyY   ",
     "     ll     ",
     "            "]]
TIT_PECK = [
    ["            ",
     "            ",
     "   ggg      ",
     "BBgGggkkk   ",
     "BBbwbgwwkk  ",
     "  BBbywwwKn ",
     "    yyykk   ",
     "     yYY    ",
     "     l l    "],
    ["            ",
     "B           ",
     "BBggg       ",
     " BbGggg     ",
     "  bwbbgkk   ",
     "   Bbywwkk  ",
     "    yywwwK  ",
     "     yYkkk  ",
     "     l l n  "]]
TIT_FLY = [
    ["     Bb      ",
     "    BbB      ",
     "    bbB kkk  ",
     "    bbgkkkkk ",
     "BBBGgggwwwKkn",
     " BByyyywwk   ",
     "    YYyyk    ",
     "             ",
     "             "],
    ["             ",
     "             ",
     "        kkk  ",
     "  BBbbgkkkkk ",
     "BBBwbbgwwwKkn",
     " BByyyywwk   ",
     "    YYyyk    ",
     "             ",
     "             "],
    ["             ",
     "             ",
     "        kkk  ",
     "    gggkkkkk ",
     "BBGGbbgwwwKkn",
     " BByBbbwwk   ",
     "    BwbYk    ",
     "    Bb       ",
     "    B        "]]

WINGS = {"yellow": ("#f6dc58", "#fff2a0", "#d8a83a"), "white": ("#f4efe2", "#fffef8", "#b8b0b4"), "blue": ("#7f9ce6", "#b8ccf8", "#5268b4")}
BUTTERFLY = [
    ["ab   ba", "abb bba", " abkba ", "  ckc  ", " cakac ", " c   c "],
    [" ab ba ", " ab ba ", " abkba ", "  ckc  ", "  akc  ", "  c c  "],
    ["   ba  ", "   bb  ", "   kb  ", "   kc  ", "   ka  ", "    c  "]]
BEE = [["  ww  ", " wwW  ", "ykykk ", "YkYkK ", "      "],
       ["      ", "wwW   ", "ykykk ", "YkYkK ", "      "]]


# what a hen says, as a small speech bubble whose tip is at her beak
KLUCK = [
    " kkkkkkkkkkkkkkkkkkkkkkkkkkk ",
    "k...........................k",
    "k..x....x...........x.....x.k",
    "k..x....x...........x.....x.k",
    "k..x..x.x..x..x..xx.x..x..x.k",
    "k..x.x..x..x..x.x...x.x...x.k",
    "k..xx...x..x..x.x...xx......k",
    "k..x.x..x..x..x.x...x.x...x.k",
    "k..x..x..x..xxx..xx.x..x....k",
    "k...........................k",
    " kkkkk..kkkkkkkkkkkkkkkkkkkk ",
    "    k..k                     ",
    "    k.k                      ",
    "    kk                       "]


def build():
    at = Atlas("animals")

    def add(name, frames, anchor, ms, look="", order=None):
        names = [f"{name}.{i}{look}" for i in range(len(frames))]
        for n, im in zip(names, frames):
            at.add(n, im, *anchor)
        at.anim(name + look, [names[i] for i in order or range(len(names))], ms)

    for c in SMALL:
        n = "hen." + c
        add(n + ".idle", [hen(c), hen(c, eye=0), hen(c, head=(1, 0)), hen(c, head=(1, 1), tail=-6)], HEN_AT, 170,
            order=(0, 0, 0, 0, 1, 0, 0, 2, 2, 2, 3, 3, 3, 2, 0, 0))
        add(n + ".walk", [hen(c, (1, 0), feet=((10, 0), (6, 0))), hen(c, (0, 0), up=1, feet=((9, 1), (8, 0))),
                          hen(c, (1, 0), feet=((6, 0), (10, 0))), hen(c, (0, 0), up=1, feet=((8, 0), (9, 1)))], HEN_AT, 130)
        add(n + ".peck", [hen(c, (2, 3), 1), hen(c, (3, 7), 2), hen(c, (3, 6), 2, eye=0), hen(c, (2, 3), 1)], HEN_AT, 150)
        add(n + ".sit", [hen(c, (-1, 1), sit=True, puff=0.5), hen(c, (-1, 1), sit=True, puff=0.95)], HEN_AT, 900)
        add(n + ".flap", [hen(c, wing=0), hen(c, up=2, wing=1, feet=((7, 1), (9, 2))),
                          hen(c, up=3, wing=2, feet=((7, 2), (9, 3))), hen(c, up=1, wing=1)], HEN_AT, 95)
        add(n + ".sleep", [hen(c, (-1, 3), sit=True, puff=0.5, eye=0), hen(c, (-1, 3), sit=True, puff=0.95, eye=0)], HEN_AT, 1100)
        for young, k, foot in (("", 1, HEN_AT), (".young", YOUNG, YOUNG_AT)):  # she looks up and clucks
            add(n + young + ".cluck", [hen(c, (0, -2), k=k), hen(c, (0, -2), k=k, call=True)], foot, 150, order=(0, 1, 0, 1, 0, 0, 0, 0))
        rest = close_hen(c)
        at.add(n + ".close", rest, *FOOT)
        add(n + ".close.idle", [rest, close_hen(c, breath=1), close_hen(c, breath=1, eye=0.0), close_hen(c, tilt=9, nod=(1, 0))], FOOT, 180,
            order=(0, 0, 0, 1, 1, 1, 2, 1, 0, 0, 0, 1, 1, 1, 0, 3, 3, 3, 3, 3))
        happy = dict(eye=0.5, fluff=1)
        add(n + ".close.happy", [close_hen(c, tilt=5, nod=(1, 2), **happy), close_hen(c, tilt=9, nod=(2, 3), breath=0.6, **happy),
                                 close_hen(c, tilt=12, nod=(3, 3), breath=1, eye=0.0, fluff=1), close_hen(c, tilt=9, nod=(2, 3), breath=0.6, **happy)], FOOT, 300)
        small = [hen(c, k=YOUNG), hen(c, eye=0, k=YOUNG), hen(c, head=(1, 0), k=YOUNG)]
        add(n + ".young.idle", small, YOUNG_AT, 170, order=(0, 0, 0, 0, 1, 0, 0, 2, 2, 2, 2, 0, 0))
        add(n + ".young.walk", [hen(c, (1, 0), feet=((10, 0), (6, 0)), k=YOUNG), hen(c, up=1, feet=((9, 1), (8, 0)), k=YOUNG),
                                hen(c, (1, 0), feet=((6, 0), (10, 0)), k=YOUNG), hen(c, up=1, feet=((8, 0), (9, 1)), k=YOUNG)], YOUNG_AT, 110)
        add(n + ".young.peck", [hen(c, (2, 3), 1, k=YOUNG), hen(c, (3, 7), 2, k=YOUNG), hen(c, (3, 6), 2, eye=0, k=YOUNG), hen(c, (2, 3), 1, k=YOUNG)], YOUNG_AT, 140)

    add("cock.idle", [cock(), cock(eye=0), cock(head=(1, 0)), cock(head=(1, 1), tail=0.6)], COCK_AT, 190, order=(0, 0, 0, 0, 1, 0, 0, 2, 2, 2, 3, 3, 3, 2, 0, 0))
    add("cock.walk", [cock((1.4, 0), feet=((17, 0), (11, 0))), cock((0, 0), up=1, feet=((16, 2), (14, 0)), tail=0.5),
                      cock((1.4, 0), feet=((11, 0), (17, 0))), cock((0, 0), up=1, feet=((14, 0), (16, 2)), tail=0.5)], COCK_AT, 170)
    add("cock.peck", [cock((2, 5), 1), cock((3.4, 12), 2), cock((3.4, 11), 2, eye=0), cock((2, 5), 1)], COCK_AT, 160)
    add("cock.flap", [cock(wing=0), cock((0, -1), up=1, wing=1, call=True), cock((0, -1), up=2, wing=2, call=True), cock((0, -1), up=1, wing=1)], COCK_AT, 105)
    rest = close_cock()
    at.add("cock.close", rest, *COCK_FOOT)
    add("cock.close.idle", [rest, close_cock(breath=1), close_cock(breath=1, eye=0.0), close_cock(tilt=9, nod=(1, 0)), close_cock(tilt=-7, nod=(0, -1))], COCK_FOOT, 190,
        order=(0, 0, 0, 1, 1, 2, 1, 0, 0, 0, 3, 3, 3, 3, 0, 1, 1, 0, 4, 4, 4))
    add("cock.close.flap", [close_cock(fluff=1, wings="up", nod=(0, -2), call=True), close_cock(fluff=1, wings="down", nod=(1, 0), call=True)], COCK_FOOT, 130)
    at.add("cock.shadow", *ground_shadow(17, 5))
    at.add("cluck", pixels(KLUCK, dict(zip("k.x", ("#3b2430", "#fbf0d9", "#8a3b32"))), line=False), 6, 15)
    at.add("nest", nest(False), 15, 9)
    at.add("nest.eggs", nest(False, 3), 15, 9)
    at.add("icon.nest", nest(False, 3, 0.8))
    at.add("nest.front", nest(True), 15, 9)
    at.add("hen.shadow", *ground_shadow(13, 5))
    at.add("chick.shadow", *ground_shadow(8, 3))
    at.add("young.shadow", *ground_shadow(10, 4))
    for d in DOWN:
        n = "chick." + d
        add(n + ".idle", [chick(0, d), chick(1, d)], (6, 11), 500)
        add(n + ".walk", [chick(2, d), chick(3, d)], (6, 11), 140)
        rest = close_chick(d)
        at.add(n + ".close", rest, *CHICK_FOOT)
        add(n + ".close.idle", [rest, close_chick(d, breath=1), close_chick(d, eye=0.0), close_chick(d, tilt=10, nod=1)], CHICK_FOOT, 180,
            order=(0, 0, 0, 1, 1, 1, 0, 2, 0, 0, 1, 1, 0, 3, 3, 3, 3))
        add(n + ".close.happy", [close_chick(d, tilt=6, eye=0.0), close_chick(d, tilt=-5, eye=0.0, breath=1)], CHICK_FOOT, 260)

    add("cat.sleep", [cat_sleep(i) for i in range(4)], (11, 14), 620)
    add("cat.sit", [cat_sit(i) for i in range(4)], (12, 20), 200, order=(0, 0, 0, 0, 2, 0, 0, 1, 3, 1, 0, 0))
    add("cat.walk", [cat_walk(i) for i in range(4)], (14, 18), 140)
    at.add("cat.shadow", *ground_shadow(19, 5))

    for c, (a, b, d) in WINGS.items():
        f = [pixels(rows, dict(a=a, b=b, c=d, k="#3a2a30"), line=False) for rows in BUTTERFLY]
        add("butterfly." + c, [f[0], f[1], f[2], f[1]], (4, 4), 90)
    add("bird.hop", [pixels(r, TIT) for r in TIT_HOP], (7, 9), 170)
    add("bird.peck", [pixels(r, TIT) for r in TIT_PECK], (7, 9), 200)
    up, mid, low = (pixels(r, TIT) for r in TIT_FLY)
    add("bird.fly", [up, mid, low, mid], (7, 5), 70)
    add("bee.fly", [pixels(r, dict(w="#f4f8f8", W="#c8d8e0", y="#f6c840", Y="#d89a2c", k="#3a2828", K="#1c1218"), line=False) for r in BEE], (3, 3), 50)
    add("hedgehog.walk", [hedgehog(i) for i in range(4)], (11, 12), 170)
    for look in HARE:  # winter frames end in ".winter", which keeps them out of the warm grade
        add("hare.idle", [hare_idle(i, look) for i in range(2)], (11, 21), 700, look)
        add("hare.run", [hare_run(i, look) for i in range(4)], (15, 19), 90, look)
    at.save()


if __name__ == "__main__":
    build()
