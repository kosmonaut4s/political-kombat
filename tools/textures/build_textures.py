"""Generates every environment texture of the game from scratch (numpy only, no photographs, no downloads).

Usage: python3 tools/textures/build_textures.py [name ...]   -> public/assets/textures/env/*.webp
Everything except the sky panoramas tiles seamlessly. *_n = tangent space normal, *_r = roughness.
"""
import os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public/assets/textures/env")
N = 1024

def fbm(n, beta, seed, lo=1, hi=None, aniso=(1, 1)):
    """Tileable noise with a 1/f^beta spectrum, normalised to 0..1."""
    rng = np.random.default_rng(seed)
    fy = np.fft.fftfreq(n)[:, None] * n * aniso[1]; fx = np.fft.rfftfreq(n)[None] * n * aniso[0]
    f = np.hypot(fx, fy); amp = np.where((f >= lo) & (f <= (hi or n)), np.maximum(f, 1e-6) ** (-beta / 2 - .5), 0)
    ph = rng.uniform(0, 2 * np.pi, amp.shape)
    a = np.fft.irfft2(amp * np.exp(1j * ph), s=(n, n)); a = (a - a.mean()) / a.std()
    return np.clip(a * .2 + .5, 0, 1)

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def worley(n, cells, seed, second=False):
    rng = np.random.default_rng(seed); p = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells), indexing="ij"), -1) + rng.uniform(.08, .92, (cells, cells, 2))) * n / cells
    y, x = np.mgrid[0:n, 0:n]; c = n / cells; d1 = np.full((n, n), 1e9); d2 = d1.copy()
    iy, ix = (y / c).astype(int), (x / c).astype(int)
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            q = p[(iy + oy) % cells, (ix + ox) % cells]
            dy = np.abs(q[..., 0] - y); dx = np.abs(q[..., 1] - x); d = np.hypot(np.minimum(dy, n - dy), np.minimum(dx, n - dx))
            d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = np.minimum(d1, d)
    return (d2 - d1) / c if second else d1 / c

def normal(h, k):
    """Height in metres-ish units -> OpenGL style normal map."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    v = np.dstack([-dx, dy, np.ones_like(h)]); v /= np.linalg.norm(v, axis=2, keepdims=True)
    return v * .5 + .5

def save(a, name, q=84, size=None):
    a = np.clip(a, 0, 1)
    if a.ndim == 2: a = np.dstack([a] * 3)
    im = Image.fromarray((a * 255 + .5).astype("u1"))
    if size: im = im.resize(size if isinstance(size, tuple) else (size, size), Image.LANCZOS)
    im.save(f"{OUT}/{name}.webp", quality=q, method=5)

def tint(v, dark, light):
    d, l = np.array(dark) / 255, np.array(light) / 255; return d + (l - d) * v[..., None]

def blocks(n, rows, widths, seed, joint, stagger=True):
    """Masonry layout. Returns joint distance (px), a random value per block and a tilt field."""
    rng = np.random.default_rng(seed); dist = np.full((n, n), 1e9); val = np.zeros((n, n)); tilt = np.zeros((n, n)); ys = np.linspace(0, n, rows + 1).astype(int)
    y, x = np.mgrid[0:n, 0:n]
    for r in range(rows):
        w = []
        while sum(w) < 1: w.append(rng.uniform(*widths))
        w = np.array(w) / sum(w); xs = (np.concatenate([[0], np.cumsum(w)]) + (rng.uniform() if stagger else 0)) * n
        sl = slice(ys[r], ys[r + 1]); yy, xx = y[sl], x[sl]
        dy = np.minimum(yy - ys[r], ys[r + 1] - 1 - yy).astype(float)
        for k in range(len(w)):
            a, b = xs[k], xs[k + 1]
            for off in (0, -n):
                m = (xx >= a + off) & (xx < b + off)
                if not m.any(): continue
                dx = np.minimum(xx - (a + off), b + off - 1 - xx)
                dist[sl][m] = np.minimum(dx, dy)[m]; val[sl][m] = rng.uniform() if off == 0 else val[sl][m]
        for k in range(len(w)):
            v = rng.uniform(); tx, ty = rng.normal(0, 1, 2)
            for off in (0, -n):
                m = (xx >= xs[k] + off) & (xx < xs[k + 1] + off)
                val[sl][m] = v; tilt[sl][m] = (tx * (xx - xs[k] - off - w[k] * n / 2) / (w[k] * n) + ty * (yy - ys[r]) / (n / rows))[m]
    return dist, val, tilt

def paving():
    d, v, t = blocks(N, 8, (.12, .26), 11, 3)
    edge = smooth(1, 5, d); fine = fbm(N, .6, 1, 40); mid = fbm(N, 1.6, 2, 3); big = fbm(N, 2.6, 3, 1, 9)
    h = edge * .55 + t * .045 + v * .06 + (fine - .5) * .1 + (mid - .5) * .12
    level = .56 + (big - .5) * .95                                                       # standing water collects in low areas
    wet = smooth(-.04, .1, level - h); hw = np.where(level > h, h + (level - h) * .93, h)
    speck = fbm(N, .15, 4, 90)
    al = .42 + v * .17 + (fine - .5) * .25 + (mid - .5) * .3 + (speck - .5) * .3
    al *= .45 + .55 * edge
    save(tint(al * (1 - .42 * wet), (22, 23, 27), (178, 176, 172)), "paving", 82)
    save(normal(hw, 2.6), "paving_n", 90)
    save(np.clip(.74 - .1 * v + (fine - .5) * .3 - .68 * wet, .05, 1), "paving_r", 82)

def stone():
    d, v, t = blocks(N, 8, (.17, .27), 21, 3)
    edge = smooth(.5, 7, d); fine = fbm(N, .9, 5, 20); mid = fbm(N, 1.7, 6, 2); streak = fbm(N, 1.4, 7, 2, None, (4, .5))
    pits = smooth(.62, .8, fbm(N, .5, 8, 60))
    h = edge * .8 + v * .1 + (fine - .5) * .25 + (mid - .5) * .25 - pits * .16
    al = .56 + v * .2 + (mid - .5) * .4 + (fine - .5) * .22 - pits * .16 - smooth(.55, .85, streak) * .22
    al *= .55 + .45 * edge
    save(tint(al, (62, 54, 46), (226, 210, 184)), "stone", 82); save(normal(h, 2.4), "stone_n", 90)

def concrete():
    fine = fbm(N, .7, 31, 30); mid = fbm(N, 2.0, 32, 2); streak = fbm(N, 1.5, 33, 2, None, (5, .4)); bub = smooth(.09, .05, worley(N, 34, 34) + (fbm(N, 1, 35) - .5) * .1)
    y, x = np.mgrid[0:N, 0:N]; d = np.minimum(np.minimum(x % 512, 512 - x % 512), np.minimum(y % 512, 512 - y % 512)); edge = smooth(0, 4, d)
    cx, cy = np.abs((x % 512) - 256), np.abs((y % 512) - 256); hole = smooth(11, 8, np.hypot(cx - 176, cy - 176))
    al = .62 + (mid - .5) * .34 + (fine - .5) * .14 - smooth(.6, .9, streak) * .14 - bub * .16 - hole * .4
    save(tint(al * (.72 + .28 * edge), (70, 70, 72), (222, 219, 212)), "concrete", 80)
    save(normal(edge * .7 + (fine - .5) * .12 - bub * .3 - hole, 2.0), "concrete_n", 88)

def marble():
    n1, n2 = fbm(N, 2.2, 41, 1), fbm(N, 1.8, 42, 2); vein = np.abs(np.sin((n1 * 5 + n2 * 2.2) * np.pi * 2)); v1 = smooth(.16, 0, vein) * smooth(.4, .7, fbm(N, 2, 43, 1))
    y, x = np.mgrid[0:N, 0:N]; g = 512; d = np.minimum(np.minimum(x % g, g - x % g), np.minimum(y % g, g - y % g)); edge = smooth(0, 2.5, d)
    tone = np.random.default_rng(4).uniform(-.06, .06, (2, 2)).repeat(g, 0).repeat(g, 1)
    al = (.72 + tone + (n2 - .5) * .35 - v1 * .4 + (fbm(N, .4, 44, 80) - .5) * .1) * (.6 + .4 * edge)
    save(tint(al, (40, 42, 48), (225, 222, 216)), "marble", 82)
    save(normal(edge * .6 + (n2 - .5) * .04, 1.6), "marble_n", 86); save(.16 + (n2 - .5) * .16 + v1 * .1 + (1 - edge) * .5, "marble_r", 78)

def wood():
    n1 = fbm(N, 1.9, 51, 1, None, (1, 7)); y, x = np.mgrid[0:N, 0:N]; plank = (x // 128); rng = np.random.default_rng(5); off = rng.uniform(0, 1, 8)[plank]; shift = (rng.integers(0, N, 8)[plank] + y) % N
    grain = n1[shift, x]; ring = np.sin((grain * 7 + off * 3) * 2 * np.pi) * .5 + .5; pores = smooth(.6, .85, fbm(N, .6, 52, 30, None, (1, 12))[shift, x])
    d = np.minimum(x % 128, 128 - x % 128); edge = smooth(0, 2.5, d)
    al = (.45 + off * .22 + ring * .2 + (grain - .5) * .4 - pores * .2) * (.35 + .65 * edge)
    save(tint(al, (46, 24, 12), (196, 134, 82)), "wood", 82); save(normal(edge * .6 - pores * .18 + ring * .05, 1.8), "wood_n", 86)

def carpet():
    w = worley(512, 90, 61); f = fbm(512, .3, 62, 40); m = fbm(512, 2, 63, 1)
    save(np.clip(.72 - w * .5 + (f - .5) * .4 + (m - .5) * .3, 0, 1), "carpet", 80); save(normal(-w * .9 + (f - .5) * .5, 1.5), "carpet_n", 84)

def grass():
    a = fbm(512, .5, 71, 25, None, (2, .6)); b = fbm(512, 1.8, 72, 2); al = .35 + (a - .5) * .9 + (b - .5) * .5
    save(tint(np.clip(al, 0, 1), (18, 26, 10), (108, 128, 52)), "grass", 80)

def noise():
    """R soft clouds, G ridged wisps, B cells, A unused; used by fog, smoke, water and energy shaders."""
    r = fbm(512, 2.0, 81, 2); g = 1 - np.abs(fbm(512, 1.9, 82, 3) * 2 - 1) * 1.6; b = np.clip(worley(512, 9, 83) * 1.1, 0, 1)
    save(np.dstack([smooth(.1, .9, r), np.clip(g, 0, 1), b]), "noise", 88)

def sample(a, u, v):
    n = a.shape[0]; u, v = (u % 1) * n, (v % 1) * n; x0, y0 = np.floor(u).astype(int), np.floor(v).astype(int); fx, fy = u - x0, v - y0
    x1, y1 = (x0 + 1) % n, (y0 + 1) % n; x0 %= n; y0 %= n
    return (a[y0, x0] * (1 - fx) + a[y0, x1] * fx) * (1 - fy) + (a[y1, x0] * (1 - fx) + a[y1, x1] * fx) * fy

def sky(name, zenith, horizon, glow, glow_az, cloud_dark, cloud_light, cover, seed, W=2048, sharp=.22, stars=0, glow_h=.35, glow_w=1.0, strength=1.0):
    """Equirectangular panorama. Clouds live on a plane above the viewer, light bleeds in from the glow direction."""
    H = W // 2; v, u = np.mgrid[0:H, 0:W]; az = (u + .5) / W * 2 * np.pi - np.pi; el = np.pi / 2 - (v + .5) / H * np.pi
    d = np.stack([np.cos(el) * np.sin(az), np.sin(el), -np.cos(el) * np.cos(az)], -1); up = np.maximum(d[..., 1], 0)
    k = 1 / (up + .16); px, py = d[..., 0] * k, d[..., 2] * k
    n1, n2, n3 = fbm(1024, 2.5, seed, 1), fbm(1024, 2.0, seed + 1, 2), fbm(1024, 3.4, seed + 2, 1, 6)
    wx, wy = (sample(n3, px * .05, py * .05) - .5) * .3, (sample(n3, px * .05 + .4, py * .05 + .2) - .5) * .3
    calm = smooth(0, .25, up)                                                             # less detail near the horizon, where it would alias
    def dens(ox=0., oy=0.):
        a = sample(n1, px * .052 + wx + ox, py * .052 + wy + oy); b = sample(n2, px * .17 + wx * 1.6 + ox * 3, py * .17 + wy * 1.6 + oy * 3)
        return a * (1 - .3 * calm) + b * .3 * calm + (1 - calm) * 0
    c = dens(); g = np.array([np.sin(glow_az), 0, -np.cos(glow_az)])
    cl = smooth(cover, cover + sharp, c); shadow = sum(np.maximum(dens(g[0] * o, g[2] * o) - cover, 0) for o in (.006, .014, .026, .042)) / 4
    edge = np.clip(np.exp(-shadow * 7) * 1.25 - .12 + (c - dens(g[0] * .008, g[2] * .008)) * 3, 0, 1)
    toward = np.clip(d[..., 0] * g[0] + d[..., 2] * g[2], -1, 1); halo = np.exp(-((el / glow_h) ** 2)) * np.exp(-((1 - toward) / glow_w) ** 1.0 * 1.6)
    A = lambda c: np.array(c) / 255
    t = smooth(0, .75, up)[..., None]; base = (A(horizon) * (1 - t) + A(zenith) * t) ** 2.2
    if stars:
        rng = np.random.default_rng(seed + 9); s = np.zeros((H, W)); idx = rng.integers(0, H // 2, stars), rng.integers(0, W, stars); s[idx] = rng.uniform(.2, 1, stars) ** 3; base = base + s[..., None] * 1.2
    base = base + (A(glow) ** 2.2) * halo[..., None] * 1.5 * strength
    shade = (A(cloud_dark) ** 2.2) * (1 - edge[..., None]) + (A(cloud_light) ** 2.2) * edge[..., None]
    shade = shade + (A(glow) ** 2.2) * (halo * (.35 + 1.1 * edge))[..., None] * strength
    fade = smooth(.0, .1, up)[..., None]; cl = cl[..., None] * (.35 + .65 * fade)
    col = base * (1 - cl) + shade * cl
    low = smooth(.02, -.12, el)[..., None]; col = col * (1 - low) + ((A(horizon) * .35) ** 2.2) * low
    save(np.clip(col, 0, 1) ** (1 / 2.2), name, 84, (W, H))

def sky_storm(): sky("sky_storm", (26, 34, 48), (92, 78, 78), (255, 116, 38), 0, (14, 17, 23), (104, 110, 124), .36, 91, sharp=.26, glow_h=.24, glow_w=.9, strength=.95)
def sky_dusk(): sky("sky_dusk", (24, 44, 92), (236, 158, 112), (255, 150, 60), .6, (74, 64, 96), (252, 190, 150), .4, 104, sharp=.26, glow_h=.3, glow_w=1.4, strength=.75)
def sky_night(): sky("sky_night", (4, 8, 20), (30, 36, 62), (255, 170, 96), 2.6, (12, 15, 27), (52, 60, 86), .43, 113, sharp=.3, stars=1400, glow_h=.12, glow_w=1.6, strength=.2)
def sky_day(): sky("sky_day", (62, 112, 178), (190, 208, 222), (255, 240, 214), 1.0, (138, 150, 170), (253, 251, 247), .5, 121, sharp=.2, glow_h=.45, glow_w=1.2, strength=.45)

JOBS = {f.__name__: f for f in (paving, stone, concrete, marble, wood, carpet, grass, noise, sky_storm, sky_dusk, sky_night, sky_day)}
if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    with ProcessPoolExecutor() as ex:
        for f in [ex.submit(JOBS[n]) for n in (sys.argv[1:] or JOBS)]: f.result()
    print({f: os.path.getsize(f"{OUT}/{f}") // 1024 for f in sorted(os.listdir(OUT))})
