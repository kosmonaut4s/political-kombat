"""Keeps what the sculpted figures take from the generic body: the geometry, weights and skin of its hands.

Sculpted fists cannot open, so every figure gets the articulated hands of the generic MakeHuman body (CC0). They are stored next
to this script as hands.npz, hands_m.webp and hands_f.webp, because no figure of the game carries that body any more.
Usage: hands.py <male.glb> <male skin.webp> <female.glb> <female skin.webp>   (figures written by ../build_characters.py)
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
from PIL import Image
from lib import read_glb

out = {}
for sex, body, picture in (("m", *sys.argv[1:3]), ("f", *sys.argv[3:5])):
    j, acc, _ = read_glb(body)
    prim = next(x for x in j["meshes"] if x["name"] == "skin")["primitives"][0]; at = prim["attributes"]
    tri = acc(prim["indices"]).reshape(-1, 3).astype(np.int64); P, J, W, U = (acc(at[k]) for k in ("POSITION", "JOINTS_0", "WEIGHTS_0", "TEXCOORD_0")); W = W / 255.0
    nodes = j["nodes"]; parent = {c: i for i, x in enumerate(nodes) for c in x.get("children", [])}
    world = lambda i: np.array(nodes[i].get("translation", [0, 0, 0]), float) + (world(parent[i]) if i in parent else 0)
    joints = j["skins"][0]["joints"]; names = [nodes[k]["name"] for k in joints]
    hand = np.array([x.split("_")[0] in ("hand", "index", "middle", "ring", "pinky", "thumb", "lowerarm") for x in names]); left = np.array([x.endswith("_l") for x in names])
    used, faces = [], []
    for side in (left, ~left): t = tri[((W * (hand & side)[J]).sum(1)[tri] > 0.5).all(1)]; faces.append(t); used.append(np.unique(t))
    keep = np.unique(np.concatenate(used)); at_ = np.full(len(P), -1); at_[keep] = np.arange(len(keep))
    # both hands are painted with the skin of the left one
    im = Image.open(picture).convert("RGB"); size = np.array(im.size); lo, hi = U[used[0]].min(0) * size - 6, U[used[0]].max(0) * size + 6
    lo, hi = np.floor(np.maximum(lo, 0)).astype(int), np.ceil(np.minimum(hi, size)).astype(int); im.crop((*lo, *hi)).save(f"{HERE}/hands_{sex}.webp", quality=95, method=6)
    out |= {f"{sex}_P": P[keep], f"{sex}_J": J[keep], f"{sex}_W": W[keep], f"{sex}_U": U[keep], f"{sex}_crop": np.array([*lo, *hi, *size]), f"{sex}_I": at_[np.concatenate(faces)], f"{sex}_names": np.array(names), f"{sex}_at": np.stack([world(k) for k in joints])}
    print(sex, len(keep), "vertices", sum(map(len, faces)), "triangles, skin", tuple(hi - lo))
np.savez_compressed(f"{HERE}/hands.npz", **out)
