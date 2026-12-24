"""Shared helpers for the sculpt pipeline: raw model access, ray casting, sampling, GLB writing."""
import json, os, struct
import numpy as np
from numba import njit, prange
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh

WORK = os.environ.get("SCULPT_WORK", os.path.join(os.path.dirname(os.path.abspath(__file__)), "work"))


def read_glb(path):
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    off = 20 + n + 8

    def acc(i):
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        o = off + v.get("byteOffset", 0) + a.get("byteOffset", 0)
        c = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        t = {5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}[a["componentType"]]
        return np.frombuffer(b, t, a["count"] * c, o).reshape(-1, c)

    def img(i):
        v = j["bufferViews"][j["images"][i]["bufferView"]]
        o = off + v.get("byteOffset", 0)
        return b[o:o + v["byteLength"]]
    return j, acc, img


class Ray:
    """Closest-hit queries against a triangle mesh."""

    def __init__(self, v, f):
        self.scene = rtcs.EmbreeScene()
        self.mesh = TriangleMesh(self.scene, np.asarray(v, np.float32), np.asarray(f, np.int32))

    def cast(self, o, d, far=None):
        o = np.asarray(o, np.float32)
        d = np.asarray(d, np.float32)
        kw = {} if far is None else dict(dists=np.asarray(far, np.float32))
        r = self.scene.run(o, d, query="INTERSECT", output=1, **kw)
        return r["primID"].astype(np.int64), r["u"], r["v"], r["tfar"]


def interp(attr, f, prim, u, v):
    t = f[prim]
    return attr[t[:, 0]] * (1 - u - v)[:, None] + attr[t[:, 1]] * u[:, None] + attr[t[:, 2]] * v[:, None]


@njit(parallel=True, cache=True)
def bilinear(img, uv):
    """img: H x W x C uint8 or float, uv with v pointing down (glTF)."""
    h, w, c = img.shape
    out = np.empty((len(uv), c), np.float32)
    for i in prange(len(uv)):
        x = uv[i, 0] * w - 0.5
        y = uv[i, 1] * h - 0.5
        x0 = int(np.floor(x)); y0 = int(np.floor(y))
        fx = x - x0; fy = y - y0
        xa = x0 % w; xb = (x0 + 1) % w; ya = y0 % h; yb = (y0 + 1) % h
        for k in range(c):
            out[i, k] = (img[ya, xa, k] * (1 - fx) + img[ya, xb, k] * fx) * (1 - fy) + (img[yb, xa, k] * (1 - fx) + img[yb, xb, k] * fx) * fy
    return out


@njit(cache=True)
def raster(uv, tri, h, w):
    """Triangle index and barycentric coordinates for every texel."""
    idx = np.full((h, w), -1, np.int32); b = np.zeros((h, w, 2), np.float32)
    for t in range(len(tri)):
        ax = uv[tri[t, 0], 0] * w - 0.5; ay = uv[tri[t, 0], 1] * h - 0.5
        bx = uv[tri[t, 1], 0] * w - 0.5; by = uv[tri[t, 1], 1] * h - 0.5
        cx = uv[tri[t, 2], 0] * w - 0.5; cy = uv[tri[t, 2], 1] * h - 0.5
        det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(det) < 1e-12: continue
        for y in range(max(0, int(np.ceil(min(ay, by, cy)))), min(h - 1, int(np.floor(max(ay, by, cy)))) + 1):
            for x in range(max(0, int(np.ceil(min(ax, bx, cx)))), min(w - 1, int(np.floor(max(ax, bx, cx)))) + 1):
                u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / det
                v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det
                if u >= -1e-6 and v >= -1e-6 and u + v <= 1 + 1e-6: idx[y, x] = t; b[y, x, 0] = u; b[y, x, 1] = v
    return idx, b


@njit(cache=True)
def cover(uv, tri, h, w):
    """Texels whose centre lies inside a triangle of the given UV layout."""
    m = np.zeros((h, w), np.uint8)
    for t in range(len(tri)):
        ax = uv[tri[t, 0], 0] * w - 0.5; ay = uv[tri[t, 0], 1] * h - 0.5
        bx = uv[tri[t, 1], 0] * w - 0.5; by = uv[tri[t, 1], 1] * h - 0.5
        cx = uv[tri[t, 2], 0] * w - 0.5; cy = uv[tri[t, 2], 1] * h - 0.5
        d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if d == 0: continue
        x0 = max(0, int(np.ceil(min(ax, bx, cx)))); x1 = min(w - 1, int(np.floor(max(ax, bx, cx))))
        y0 = max(0, int(np.ceil(min(ay, by, cy)))); y1 = min(h - 1, int(np.floor(max(ay, by, cy))))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / d
                v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / d
                if u >= -1e-6 and v >= -1e-6 and u + v <= 1 + 1e-6: m[y, x] = 1
    return m


def normalize(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


def vertex_normals(v, f):
    n = np.zeros_like(v)
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], c)
    return normalize(n)
