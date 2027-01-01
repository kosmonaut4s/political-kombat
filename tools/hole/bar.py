"""
The gold bar of the hole in the budget. Nobody has made it before: it is cast here, out of numbers, and its stamps are our own. Only the fine marks of wear on it come from two scans of gold
by ambientCG (Metal007 and Metal048C, CC0). The letters are Barlow Condensed (OFL), which the game has anyway.

`bar(gold, font)`: what the corners of the light one have, its triangles, and the picture with the relief (red and green, as OpenGL has it) and with how clean it is (blue).
Heavy and light are the same surface, once with and once without the fine things, so the relief is exact and has no seams. The bar is one long, x to the right, y up, z to whoever reads it.
"""
import io
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates

HALF, ROUND = np.array([.5, .098, .178]), .026
SIDE, FINE, PAD = 1024, 2, 6
# where every face lies in the picture: to the right and down as directions, out of it, its left upper corner, and how many dots a length of one has
FACES = {'top': ((0, 1), (2, 1), (1, 1), (12, 8), 1000), 'front': ((0, 1), (1, -1), (2, 1), (12, 382), 1000), 'back': ((0, -1), (1, -1), (2, -1), (12, 594), 1000),
         'right': ((2, -1), (1, -1), (0, 1), (12, 808), 1000), 'left': ((2, 1), (1, -1), (0, -1), (388, 808), 1000), 'bottom': ((0, 1), (2, -1), (1, -1), (764, 808), 240)}
soft = lambda v, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((v - a) / (b - a), 0, 1))
unit = lambda a: a / np.maximum(1e-12, np.linalg.norm(a, axis=-1, keepdims=True))


def noise(p, seed):
    """Soft chance in space, from -1 to 1."""
    box = np.random.default_rng(seed).random((32, 32, 32)) * 2 - 1; return map_coordinates(box, np.moveaxis(p, -1, 0), order=1 if p.ndim > 3 else 3, mode='grid-wrap')


def cast(q):
    """From a place on a box to the bare bar: round edges, narrower at the top, sunk in the middle where it has cooled down last, and nowhere quite straight."""
    core = np.clip(q, -(HALF - ROUND), HALF - ROUND); p = core + unit(q - core) * ROUND; up = (p[..., 1] + HALF[1]) / (2 * HALF[1]); top = soft(up, .6, 1)
    wide, deep = 1 - .07 * up, 1 - .2 * up; x, z = p[..., 0] / HALF[0], p[..., 2] / HALF[2]; sunk = .016 * (1 - np.clip(np.abs(x), 0, 1) ** 4) * (1 - np.clip(np.abs(z), 0, 1) ** 2.6) * top
    return np.stack([p[..., 0] * wide, p[..., 1] - sunk, p[..., 2] * deep], -1) + .0035 * np.stack([noise(q * 4 + k, 3 + i) for i, k in enumerate((7, 13, 23))], -1)


def on(face, x, y):
    """The place on the box that lies `x` to the right and `y` down from the middle of a face."""
    (a, s), (b, t), (c, o), _, _ = FACES[face]; q = np.zeros((*x.shape, 3)); q[..., a] = x * s; q[..., b] = y * t; q[..., c] = HALF[c] * o; return q


def stamps(face, shape, k, font):
    """What is struck into a face: 1 where the stamp was, and how hard it was struck."""
    im = Image.new('L', shape[::-1], 0); d = ImageDraw.Draw(im); mid = shape[1] / 2, shape[0] / 2; r = np.random.default_rng(815)
    def text(words, x, y, high, gap=.0, tilt=0.):
        f = ImageFont.truetype(io.BytesIO(font), 400); box = f.getbbox('H'); f = ImageFont.truetype(io.BytesIO(font), round(400 * high * k / (box[3] - box[1]))); up = f.getbbox('H'); long = sum(f.getlength(c) + gap * k for c in words) - gap * k; at = mid[0] + x * k - long / 2
        for c in words:
            # every letter has a stamp of its own, and a hand that is never quite still
            w = f.getlength(c); tile = Image.new('L', (int(w + 60), int((up[3] - up[1]) * 1.9 + 60)), 0); ImageDraw.Draw(tile).text((30, 30 + (up[3] - up[1]) * .45 - up[1]), c, font=f, fill=255); tile = tile.rotate(r.normal(0, tilt), Image.BICUBIC); im.paste(255, (round(at - 30), round(mid[1] + y * k - tile.height / 2 + r.normal(0, tilt * .0006 * k))), tile); at += w + gap * k
    if face == 'top':
        x, y = mid[0] - .315 * k, mid[1]; ring = lambda a, b: (d.ellipse([x - a * k, y - a * k, x + a * k, y + a * k], fill=255), d.ellipse([x - b * k, y - b * k, x + b * k, y + b * k], fill=0)); ring(.098, .0925)
        for i in range(40): a = i * np.pi / 20; c = x + .084 * k * np.cos(a), y + .084 * k * np.sin(a); d.ellipse([c[0] - .0032 * k, c[1] - .0032 * k, c[0] + .0032 * k, c[1] + .0032 * k], fill=255)
        ring(.0755, .072); text('§', -.315, .0, .088)
        text('FEINGOLD 999,9', .1, -.078, .036, .006, .5); text('STEUERGELD', .1, -.004, .074, .007, .35); text('1 MILLIARDE', .02, .078, .036, .005, .5); text('NR. 0815', .29, .078, .036, .004, 1.6)
        for a, b in ((-.19, .39),): d.rectangle([mid[0] + a * k, mid[1] + .0465 * k, mid[0] + b * k, mid[1] + .0495 * k], fill=255)
    if face == 'front': text('BITTE SPAREN', 0, .004, .07, .02, .3)
    if face == 'back': text('NUR GELIEHEN', 0, .004, .07, .02, .3)
    return np.asarray(im) / 255.


def worn(face, q, p, scans, font, k):
    """How far the heavy one stands out from the bare one, and how clean it is there."""
    n = q.shape[:2]; x, y = np.meshgrid((np.arange(n[1]) + .5) / n[1], (np.arange(n[0]) + .5) / n[0]); out = ROUND - np.minimum(ROUND, (HALF - np.abs(q)).min(-1, initial=1, where=np.arange(3) != FACES[face][2][0])); flat = 1 - soft(out, .1 * ROUND, .9 * ROUND); high = np.zeros(n); tree = np.random.default_rng(len(face) * 7)
    # the metal has run up the mould in waves; on the top they are the rings in which it has cooled down
    if face in ('top', 'bottom'): rim = np.minimum(HALF[0] - np.abs(q[..., 0]), HALF[2] - np.abs(q[..., 2])); high += .00075 * np.sin(rim * 190 + 2.6 * noise(q * 11, 31)) * np.exp(-rim * 15) * flat + .0011 * noise(q * 17, 32)
    else: wave = q[..., 1] * 150 + 2.2 * noise(q * np.array([5, 9, 5]), 33); high += .0011 * (1 - np.abs(np.sin(wave * .5)) * 2) * (.45 + .55 * noise(q * np.array([6, 20, 6]), 34)) + .0009 * noise(q * 19, 35)
    high += .00035 * noise(q * 70, 36)
    # blows and bubbles, mostly along the edges
    for i in range(60 if face != 'bottom' else 20):
        big = tree.random() < .22; cx, cy = tree.random() * n[1], tree.random() * n[0]; cy = cy if i % 3 else (.03 + .94 * (i % 2)) * n[0]; w = (tree.uniform(.007, .016) if big else tree.uniform(.0014, .004)) * k; long, a = tree.uniform(1, 2.6) if big else 1, tree.random() * 3.1
        x0, x1, y0, y1 = (int(v) for v in (max(0, cx - 7 * w), min(n[1], cx + 7 * w), max(0, cy - 7 * w), min(n[0], cy + 7 * w)))
        if x1 <= x0 or y1 <= y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1) - cx, np.arange(y0, y1) - cy); u, v = (gx * np.cos(a) + gy * np.sin(a)) / (w * long), (gy * np.cos(a) - gx * np.sin(a)) / w; high[y0:y1, x0:x1] -= (.0022 if big else .0011) * np.exp(-(u * u + v * v))
    mark = stamps(face, n, k, font)
    if mark.any():
        # steep walls, a floor that is not even, and the metal that had to go somewhere stands up around it
        hit = mark > .5; inside, beside = distance_transform_edt(hit) / k, distance_transform_edt(~hit) / k; hard = .85 + .3 * noise(q * 6, 41); high = high * (1 - .65 * soft(inside, 0, .002)) - .0062 * hard * soft(inside, 0, .0034) + .0011 * soft(beside, .0085, .0012) * (1 - hit)
    # every face shows another part of the scans, and the deep pores of them are only hinted at
    go = tree.random(2); take = lambda a, size: map_coordinates(a, [((y * n[0] / k / size + go[0]) * a.shape[0]), ((x * n[1] / k / size + go[1]) * a.shape[1])], order=1, mode='grid-wrap')
    bumps, rough = scans; high += .0014 * np.clip(take(bumps, .9) - .5, -.28, .4) * (.35 + .65 * flat); low = gaussian_filter(high, .006 * k) - high; clean = 1 - .75 * soft(low, .0004, .0042) - .5 * (take(rough, .7) - .5) + .25 * soft(-low, .0003, .002)
    return high, np.clip(clean * .78, 0, 1)


def turned(p):
    """What lies across a surface: to the right, down, and out of it."""
    a, b = np.gradient(p, axis=1), np.gradient(p, axis=0); return unit(a), unit(b), unit(np.cross(b, a))


def bar(gold, font):
    grey = lambda name: (lambda a: (a - a.mean()) / (6 * a.std()) + .5)(np.asarray(Image.open(gold / name).convert('L')).astype(float))
    scans = grey('Metal007/Metal007_2K-JPG_Displacement.jpg'), grey('Metal048C/Metal048C_2K-JPG_Roughness.jpg'); pic = np.zeros((SIDE, SIDE, 3)); pic[:] = .5, .5, .78; has, tris = [], []
    from fontTools.ttLib import TTFont
    f = TTFont(font); f.flavor = None; raw = io.BytesIO(); f.save(raw); raw = raw.getvalue()
    # the same lines on all faces: three over every round edge, and some between them for the hollow on the top
    steps = [np.r_[-h, -h + ROUND * .4, -h + ROUND * .75, np.linspace(-h + ROUND * 1.1, h - ROUND * 1.1, m), h - ROUND * .75, h - ROUND * .4, h] for h, m in zip(HALF, (8, 2, 6))]
    for face, ((a, s), (b, t), (c, o), (left, top), dots) in FACES.items():
        k = dots * FINE; w, h = (int(round(2 * HALF[i] * dots)) + 2 * PAD for i in (a, b)); x, y = np.meshgrid((np.arange(w * FINE) + .5) / k - w / dots / 2, (np.arange(h * FINE) + .5) / k - h / dots / 2)
        q = on(face, x, y); p = cast(q); T, B, N = turned(p); flip = -1 if (N[h, w] * np.eye(3)[c] * o).sum() < 0 else 1; N *= flip; high, clean = worn(face, q, p, scans, raw, k); heavy = turned(p + N * high[..., None])[2] * flip
        # as the shader puts it together again: along the picture, across it, and the rest is out of the face
        rel = np.stack([(heavy * T).sum(-1), -(heavy * B).sum(-1), clean * 2 - 1], -1); rel = rel.reshape(h, FINE, w, FINE, 3).mean((1, 3)); pic[top - PAD:top - PAD + h, left - PAD:left - PAD + w] = rel * .5 + .5
        X, Y = np.meshgrid(steps[a] * 1., steps[b] * 1.); corner = on(face, X, Y); e = 1e-4; at = cast(corner); nn = unit(np.cross(cast(on(face, X, Y + e)) - cast(on(face, X, Y - e)), cast(on(face, X + e, Y)) - cast(on(face, X - e, Y)))) * flip
        uv = np.stack([(left + (X + HALF[a]) * dots) / SIDE, (top + (Y + HALF[b]) * dots) / SIDE], -1); base = sum(len(v) for v in has); has.append(np.concatenate([at, nn, uv], -1).reshape(-1, 8)); W = X.shape[1]
        i = (np.arange(X.shape[0] - 1)[:, None] * W + np.arange(W - 1)).ravel() + base; F = np.concatenate([np.c_[i, i + W, i + 1], np.c_[i + 1, i + W, i + W + 1]]); v = np.concatenate(has); own = np.cross(v[F[0, 1], :3] - v[F[0, 0], :3], v[F[0, 2], :3] - v[F[0, 0], :3]); tris.append(F if own @ v[F[0, 0], 3:6] > 0 else F[:, ::-1])
    v, F = np.concatenate(has), np.concatenate(tris); lo, hi = v[:, :3].min(0), v[:, :3].max(0); v[:, :3] = (v[:, :3] - (lo + hi) / 2) / (hi - lo).max(); return dict(POSITION=v[:, :3], NORMAL=v[:, 3:6], TEXCOORD_0=v[:, 6:]), F, pic * 255
