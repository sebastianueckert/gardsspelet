"""Trees and bushes in all four seasons."""
import numpy as np
from PIL import Image

import kit
from kit import RNG, Cv
from sprites import GRN2, WOOD, ramp, tree

BIRCH = {
    "spring": ramp("#4f7f42", "#73a548", "#9cc858", "#c2e070", "#e4f29a"),
    "summer": ramp("#2f5b3c", "#477d42", "#69a04c", "#96c05c", "#c6dc82"),
    "autumn": ramp("#8a5a28", "#b87c2c", "#dba23a", "#f0c450", "#fbe48a"),
    "winter": ramp("#4a3c48", "#6a5862", "#8a7880", "#c8d2e0", "#f6f9fb"),
}
SPRUCE = ramp("#142c36", "#1d4242", "#2c5b4a", "#447a52", "#74a05c")
SNOW = ramp("#8fa4c4", "#b4c4da", "#d4deea", "#eef3f7", "#ffffff")
APPLE = {
    "spring": ramp("#3a6b45", "#6b9a52", "#d58aa4", "#f4bccb", "#fff2f0"),  # in blossom
    "summer": GRN2,
    "autumn": ramp("#5a4a2c", "#8a7434", "#b89a3e", "#d8bc50", "#f0dc80"),
}


def snow_cap(im, depth=2, seed=0, chance=1.0):
    """Lay snow on every upper edge of a sprite."""
    a, r = np.array(im), RNG(seed)
    solid = a[..., 3] > 0
    h, w = solid.shape
    for x in range(w):
        for y in range(1, h - 2):
            if solid[y, x] and not solid[y - 1, x] and r.random() < chance:
                for k in range(depth + r.integers(0, 2)):
                    if y + 1 + k < h - 2 and solid[y + 1 + k, x]:
                        a[y + 1 + k, x, :3] = SNOW[4 if k < depth - 1 else 2]
    return Image.fromarray(a)


def birch(h, season="summer", seed=0):
    R, r = BIRCH[season], RNG(seed)
    w = int(h * 0.7)
    s, cx, lean = Cv(w, h), w // 2, r.uniform(-3, 3)

    def limb(x0, y0, x1, y1, a, b, bark="#f4efe6"):
        n = int(max(abs(y1 - y0), abs(x1 - x0))) + 1
        for i in range(n):
            t = i / n
            q = max(1, round(a + (b - a) * t))
            x, y = round(x0 + (x1 - x0) * t - q / 2), round(y0 + (y1 - y0) * t)
            s.r(x, y, q, 1, bark)
            if q > 1:
                s.r(x + q - 1, y, 1, 1, "#b9b3b8")
            if r.random() < 0.3:
                s.r(x + (0 if r.random() < 0.6 else q // 2), y, max(1, q // 2), 1, "#3a3038")

    limb(cx, h - 1, cx + lean, h * 0.12, max(3, h / 20), 1)
    for k in (-1, 1):
        limb(cx + lean * 0.35, h * 0.55, cx + k * w * 0.27, h * 0.24, 2, 1)
    if season == "winter":
        for i in range(22):  # bare twigs that arch out and hang down
            k = -1 if i % 2 else 1
            up = i / 21
            x, y = cx + lean * (0.4 + 0.6 * up), h * (0.62 - 0.5 * up)
            reach = w * (0.12 + 0.32 * np.sin(np.pi * (0.12 + 0.8 * up))) * r.uniform(0.7, 1.05)
            rise = h * r.uniform(0.05, 0.12)
            for j in range(int(reach)):
                q = j / reach
                xx, yy = int(x + k * j), int(y - rise * np.sin(q * 2.2))
                s.r(xx, yy, 1, 1, R[1 if q < 0.6 else 2])
                if j % 3 == 2:
                    drop = r.integers(2, 7)
                    for d in range(drop):
                        s.r(xx + k * (d // 4), yy + 1 + d, 1, 1, R[1 + (d > 2)])
                if q < 0.75 and r.random() < 0.55:
                    s.r(xx, yy - 1, 1, 1, R[4])
        return s.im(None)
    r2 = RNG(seed + 5)
    for _ in range(int(h * (1.7 if season == "spring" else 2.3))):
        a, u = r2.uniform(0, 6.283), np.sqrt(r2.random())
        x, y = cx + lean * 0.6 + np.cos(a) * u * w * 0.42, h * 0.36 + np.sin(a) * u * h * 0.33
        length = r2.integers(4, 10) if y > h * 0.3 else r2.integers(3, 6)
        light = 2.2 - (x - cx) / (w * 0.5) * 0.85 - (y - h * 0.36) / (h * 0.33) * 0.95 + r2.normal(0, 0.6)
        for j in range(length):
            c = R[int(np.clip(round(light - j * 0.13 + r2.normal(0, 0.35)), 0, 4))]
            s.r(int(x + (j % 3 == 1)), int(y + j), (2 if j < length * 0.6 else 1) + (j < 3), 1, c)
    return s.im("#5a4030" if season == "autumn" else "#213f34")


def spruce(h, season="summer", seed=0):
    im = kit.spruce(h, seed, SPRUCE)
    if season != "winter":
        return im
    a, r = np.array(im), RNG(seed + 9)
    light = a[..., :3].astype(int).sum(-1)
    solid = a[..., 3] > 0
    n = max(5, h // 9)
    y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    # snow rests on the outer part of each tier of branches
    band = ((y + np.abs(x - a.shape[1] / 2) * 0.35) % (h / n)) / (h / n)
    snow = solid & (y < h - 7) & (light > 150) & (band + r.random(band.shape) * 0.35 < 0.72)
    shade = np.clip((light - 150) // 55 + 1 + (x < a.shape[1] / 2), 0, 4)
    a[snow, :3] = SNOW[shade[snow]]
    return Image.fromarray(a)


def apple_tree(h=50, season="summer", seed=1, picked=False):
    if season != "winter":
        im = tree(h, APPLE[season], 0 if picked else {"spring": 0, "summer": 10, "autumn": 22}[season], seed)
        return im
    r, w = RNG(seed), int(h * 0.95) + 4
    s = Cv(w, h + 4)

    def branch(x, y, angle, length, q):
        for i in range(int(length)):
            x, y = x + np.cos(angle), y - np.sin(angle)
            angle += r.normal(0, 0.09)
            s.r(int(x - q / 2), int(y), max(1, int(q)), 1, WOOD[2])
            s.r(int(x - q / 2), int(y), 1, 1, WOOD[3])
            if q < 3 and abs(np.cos(angle)) > 0.35 and i % 3:
                s.r(int(x), int(y) - 1, 1, 1, SNOW[4])
        if length > 5:
            for k in (-1, 1):
                branch(x, y, angle + k * r.uniform(0.35, 0.75), length * 0.68, q * 0.62)

    branch(w / 2, h + 3, np.pi / 2, h * 0.36, 5)
    return s.im("#33283a")


BUSH = {
    "spring": ramp("#3f6b40", "#62964c", "#8cc058", "#b4d870", "#dcf09a"),
    "summer": ramp("#2f5b3c", "#4d8a48", "#76b054", "#a8cc6a", "#d0e48c"),
    "autumn": ramp("#6a2c28", "#96402c", "#c05e34", "#dc8a44", "#f0b860"),
}


def bush(w, h, season="summer", blossom=("#f6a8bc", "#fff0f0", "#ea7a98"), seed=0):
    if season == "winter":
        return snow_cap(kit.bush(w, h, ramp("#4a4450", "#6a606c", "#a4b2c8", "#dbe4ee", "#fbfdfe"), None, seed), 2, seed)
    return kit.bush(w, h, BUSH[season], list(blossom) if season == "summer" else None, seed)
