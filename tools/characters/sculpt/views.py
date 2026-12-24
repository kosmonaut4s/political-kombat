"""Step 2a: orthographic pictures of a sculpt from many sides, used to locate joints and facial features.

Usage: views.py <id> body | views.py <id> spots <spots.json> <set name>
A spot is {"name", "c": [x,y,z], "size": metres-in-model-units, "az": [...], "el": [...], "px": n}.
Writes <id>_<set>.npz with uint8 pictures and the camera basis of each one.
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from lib import WORK, Ray, bilinear, interp, normalize


def camera(az, el):
    a, e = np.radians([az, el])
    fwd = -np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)])
    right = normalize(np.cross(fwd, [0, 1, 0]))
    return right, np.cross(right, fwd), fwd


def render(ray, d, color, c, size, az, el, h, w, light=True):
    """Returns picture (h, w, 3) and hit position (h, w, 3), NaN where nothing was hit."""
    r, u, f = camera(az, el)
    s = size / h
    y, x = np.mgrid[0:h, 0:w]
    o = np.asarray(c) + ((x - w / 2 + 0.5) * s)[..., None] * r + ((h / 2 - y - 0.5) * s)[..., None] * u - f * 3
    o = o.reshape(-1, 3)
    p, a, b, t = ray.cast(o, np.tile(f, (len(o), 1)))
    hit = p >= 0
    img = np.full((h * w, 3), 150, np.float32)
    uv = interp(d["U"], d["I"], p[hit], a[hit], b[hit])
    col = bilinear(color, uv.astype(np.float64))
    if light:
        n = normalize(interp(d["N"], d["I"], p[hit], a[hit], b[hit]))
        k = np.clip(-(n @ (f + 0.25 * r - 0.35 * u) / 1.09), 0, 1)
        col = col * (0.35 + 0.75 * k)[:, None]
    img[hit] = np.clip(col, 0, 255)
    pos = np.full((h * w, 3), np.nan, np.float32)
    pos[hit] = o[hit] + f * t[hit][:, None]
    return img.reshape(h, w, 3).astype(np.uint8), pos.reshape(h, w, 3)


if __name__ == "__main__":
    name, mode = sys.argv[1:3]
    d = dict(np.load(f"{WORK}/{name}_mesh.npz"))
    color = np.load(f"{WORK}/{name}_color.npy")
    ray = Ray(d["V"], d["F"])
    out, cams, tags, poss = [], [], [], []
    if mode == "body":
        spots = [dict(name="body", c=[0, 0, 0], size=2.1, az=list(range(0, 360, 20)), el=[-8, 12, 32], px=720)]
        tag = "body"
    else:
        spots, tag = json.load(open(sys.argv[3])), sys.argv[4]
    for s in spots:
        for el in s["el"]:
            for az in s["az"]:
                im, pos = render(ray, d, color, s["c"], s["size"], az, el, s["px"], s["px"])
                r, u, f = camera(az, el)
                out.append(im); cams.append(np.concatenate([s["c"], r, u, f, [s["size"]]])); tags.append(s["name"])
                if s.get("depth"): poss.append(pos)
    extra = {"pos": np.array(poss)} if poss else {}
    np.savez(f"{WORK}/{name}_{tag}.npz", img=np.array(out), cam=np.array(cams), tag=np.array(tags), **extra)
    print(name, tag, len(out))
