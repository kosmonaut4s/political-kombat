"""Shared by the steps that work on finished figures: pictures of a mesh as if it were made of clay, to look at folds and gaps without its texture."""
import numpy as np
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh
from PIL import Image, ImageDraw


def view(V, F, N, col, at, yaw, pitch, wide, w, h):
    """V, F, N: points, triangles, normals; col: colour of every point or None; `wide` metres across, no perspective; yaw 0 looks from the front (+z), 90 from +x"""
    y, p = np.radians(yaw), np.radians(pitch); d = np.array([np.sin(y) * np.cos(p), np.sin(p), np.cos(y) * np.cos(p)]); r = np.cross((0, 1, 0), d); r /= np.linalg.norm(r); u = np.cross(d, r)
    s = wide / w; gx, gy = np.meshgrid((np.arange(w) - w / 2 + 0.5) * s, -(np.arange(h) - h / 2 + 0.5) * s); o = np.asarray(at) + gx.reshape(-1, 1) * r + gy.reshape(-1, 1) * u + d * 3
    sc = rtcs.EmbreeScene(); TriangleMesh(sc, V.astype(np.float32), F.astype(np.int32)); res = sc.run(o.astype(np.float32), np.tile(-d, (len(o), 1)).astype(np.float32), output=1)
    t = res['primID']; ok = t >= 0; img = np.full((len(o), 3), 0.45); f = F[t[ok]]; a, b = res['u'][ok], res['v'][ok]; bc = np.stack([1 - a - b, a, b], 1)
    n = (N[f] * bc[..., None]).sum(1); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
    n = np.where(((n @ d) < 0)[:, None], -n, n)
    L = [(d * 0.55 + u * 0.75 - r * 0.45, 0.75, (1, 0.97, 0.92)), (d * 0.2 + u * 0.1 + r * 1.0, 0.28, (0.75, 0.85, 1)), (d, 0.12, (1, 1, 1))]; c = np.full((ok.sum(), 3), 0.06)
    for l, k, tint in L: l = l / np.linalg.norm(l); c += np.clip(n @ l, 0, 1)[:, None] * k * np.array(tint)
    base = (col[f] * bc[..., None]).sum(1) if col is not None else np.full((ok.sum(), 3), 0.85)
    img[ok] = c * base; return (np.clip(img, 0, 1) ** (1 / 1.8) * 255).astype(np.uint8).reshape(h, w, 3)


def sheet(rows, out, labels=None, q=90):
    """rows of pictures of the same size, with a line of text on each row"""
    im = np.concatenate([np.concatenate(r, 1) for r in rows], 0); im = Image.fromarray(im); d = ImageDraw.Draw(im); y = 0
    for i, r in enumerate(rows):
        if labels: d.text((5, y + 4), labels[i], fill=(255, 255, 80))
        y += r[0].shape[0]
    im.save(out, quality=q)
