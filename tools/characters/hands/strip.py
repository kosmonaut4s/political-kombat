"""Takes the old hands out of finished figures: `strip.py <figure.glb> <out.glb>`.

Everything else stays bit for bit what it was. The hands are the pieces of the body whose points hang on hand and finger bones; since version 0.5.2 every
figure wears the hands of hands.glb instead (src/game/characters/hands.ts).
"""
import json
import re
import struct
import sys

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

src, out = sys.argv[1:3]
raw = open(src, "rb").read(); size = struct.unpack_from("<I", raw, 12)[0]; js = json.loads(raw[20:20 + size]); data = raw[28 + size:]
TYPE = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}; WIDE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
views = [data[v["byteOffset"]:v["byteOffset"] + v["byteLength"]] for v in js["bufferViews"]]
def read(i):
    a = js["accessors"][i]; v = js["bufferViews"][a["bufferView"]]; t = np.dtype(TYPE[a["componentType"]]); n = v.get("byteStride", 0) // t.itemsize or WIDE[a["type"]]
    return np.frombuffer(views[a["bufferView"]], t).reshape(a["count"], n)
names = [js["nodes"][j]["name"] for j in js["skins"][0]["joints"]]; hand = np.array([bool(re.match(r"(hand|index|middle|ring|pinky|thumb)_", n)) for n in names])
mesh = next(m for m in js["meshes"] if m["name"] == "body"); pr = mesh["primitives"][0]; at = pr["attributes"]
f = read(pr["indices"]).reshape(-1, 3).astype(np.int64); n = js["accessors"][at["POSITION"]]["count"]; j, w = read(at["JOINTS_0"]), read(at["WEIGHTS_0"]).astype(float)
# seams of the texture split points in two: they belong together where they share a place
p = read(at["POSITION"]); _, weld = np.unique(np.round(p / 1e-6).astype(np.int64), axis=0, return_inverse=True); weld = weld.ravel(); e = weld[f]; m = weld.max() + 1
_, piece = connected_components(coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 2]])), shape=(m, m)), directed=False); piece = piece[weld]
share = (w * hand[j]).sum(1) / w.sum(1); mean = np.bincount(piece, share) / np.bincount(piece); gone = mean[piece] > 0.5
keep = ~gone[f[:, 0]]; assert (gone[f].all(1) == gone[f].any(1)).all(); left = np.nonzero(~gone)[0]; to = np.full(n, -1); to[left] = np.arange(len(left)); f2 = to[f[keep]]
def put(i, a):
    acc = js["accessors"][i]; views[acc["bufferView"]] = a.tobytes(); acc["count"] = len(a)
    if "min" in acc: acc["min"], acc["max"] = a.min(0).tolist(), a.max(0).tolist()
for k, i in at.items():
    acc = js["accessors"][i]
    if "sparse" in acc:
        s = acc["sparse"]; at_ = np.frombuffer(views[s["indices"]["bufferView"]], "<u2"); v = np.frombuffer(views[s["values"]["bufferView"]], "u1").reshape(len(at_), -1); ok = ~gone[at_]
        s["count"] = int(ok.sum()); views[s["indices"]["bufferView"]] = to[at_[ok]].astype("<u2").tobytes(); views[s["values"]["bufferView"]] = v[ok].tobytes(); acc["count"] = len(left)
    else: put(i, read(i)[left])
put(pr["indices"], f2.astype("<u2").reshape(-1, 1))
buf = bytearray()
for v, b in zip(js["bufferViews"], views):
    while len(buf) % 4: buf.append(0)
    v["byteOffset"], v["byteLength"] = len(buf), len(b); buf += b
while len(buf) % 4: buf.append(0)
js["buffers"][0]["byteLength"] = len(buf); jb = json.dumps(js, separators=(",", ":")).encode(); jb += b" " * (-len(jb) % 4)
open(out, "wb").write(struct.pack("<III", 0x46546C67, 2, 28 + len(jb) + len(buf)) + struct.pack("<II", len(jb), 0x4E4F534A) + jb + struct.pack("<II", len(buf), 0x004E4942) + bytes(buf))
print(f"{js['nodes'][-1]['name']:12s} {int(gone.sum())} points and {int((~keep).sum())} triangles taken out, {len(left)} and {len(f2)} left, {len(raw) // 1024} -> {(28 + len(jb) + len(buf)) // 1024} KB")
