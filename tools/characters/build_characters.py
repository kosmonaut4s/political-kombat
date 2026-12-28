"""Builds rigged GLB figures from CC0 MakeHuman/MPFB data: substitutes for the sculpted figures of tools/characters/sculpt.

No photographs or scans of real people are used: every face is a hand-tuned mix of generic
MakeHuman morph targets defined in roster.json (see ASSET_REGISTER.md).

Usage: python3 tools/characters/build_characters.py <HumanGenWeb checkout> <vrm-avatar-maker checkout> <id ...>
Writes public/assets/characters/<id>.glb and the shared textures in public/assets/textures/. The figure also needs a `CharacterLook` in
src/game/characters/roster.ts; the values that were in use are in commit 61d7c2b.
"""
import gzip, json, os, struct, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HGW, VAM = sys.argv[1], sys.argv[2]
ONLY = set(sys.argv[3:])
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
OUT_C = os.path.join(ROOT, "public/assets/characters")
OUT_T = os.path.join(ROOT, "public/assets/textures")
D = os.path.join(HGW, "data")
SCALE = 0.1  # MakeHuman decimetres -> metres

# ---------------------------------------------------------------- base mesh
info = json.load(open(f"{D}/mesh.json"))
raw = open(f"{D}/mesh.bin", "rb").read()
NV, NR, NQ = info["vertexCount"], info["renderCount"], info["quadCornerCount"]
o = 0
BASE = np.frombuffer(raw, "<f4", NV * 3, o).reshape(-1, 3).astype(np.float64); o += NV * 12
RVMAP = np.frombuffer(raw, "<u4", NR, o).astype(int); o += NR * 4
RVUV = np.frombuffer(raw, "<f4", NR * 2, o).reshape(-1, 2); o += NR * 8
QUADS = np.frombuffer(raw, "<u4", NQ, o).astype(int).reshape(-1, 4)
META = json.load(open(f"{D}/targets.json"))
RIG = json.load(open(f"{D}/rigs/game_engine.json"))["bones"]
WR = np.frombuffer(open(f"{D}/rigs/game_engine.bin", "rb").read(), "u1").reshape(-1, 8)
W_IDX, W_VAL = WR[:, :4].astype(int), WR[:, 4:].astype(np.float64) / 255

_cache = {}
def target(name):
    if name not in _cache:
        b = open(f"{D}/targets/{name}.bin", "rb").read()
        n = struct.unpack("<I", b[:4])[0]
        _cache[name] = (np.frombuffer(b, "<u2", n, 4).astype(int), np.frombuffer(b, "<i2", n * 3, 4 + 2 * n).reshape(-1, 3) * 0.001)
    return _cache[name]

def has(name): return os.path.exists(f"{D}/targets/{name}.bin")

def interp(macro, v):
    out = []
    for p in META["macro"][macro]["parts"]:
        if p["lowest"] < v < p["highest"]:
            t = (v - p["lowest"]) / (p["highest"] - p["lowest"])
            if p["low"]: out.append((p["low"], 1 - t))
            if p["high"]: out.append((p["high"], t))
    return out

def macro_stack(m):
    """Port of mpfb2's TargetService macro blending (caucasian base only)."""
    c = {k: interp(k, m[k]) for k in ["gender", "age", "muscle", "weight", "height", "proportions", "cupsize", "firmness"]}
    out = []
    for a, aw in c["age"]:
        for g, gw in c["gender"]:
            out.append((f"macrodetails/caucasian-{g}-{a}", aw * gw))
            for mu, muw in c["muscle"]:
                for w, ww in c["weight"]:
                    b, bw = f"{g}-{a}-{mu}-{w}", gw * aw * muw * ww
                    out.append((f"macrodetails/universal-{b}", bw))
                    out += [(f"macrodetails/height/{b}-{h}", bw * hw) for h, hw in c["height"]]
                    out += [(f"macrodetails/proportions/{b}-{p}", bw * pw) for p, pw in c["proportions"]]
                    if g == "female":
                        out += [(f"breast/{b}-{cu}-{f}", aw * muw * ww * cw * fw) for cu, cw in c["cupsize"] for f, fw in c["firmness"]]
    return [(n, w) for n, w in out if w > 0.005 and has(n)]

SUFFIX = [("incr", "decr"), ("up", "down"), ("out", "in"), ("forward", "backward"), ("convex", "concave"), ("uncompress", "compress")]
def detail(name, v):
    """'nose/nose-hump': 0.4 -> the matching incr/decr target; l-/r- pairs are applied together."""
    sec, n = name.split("/")
    res = []
    for side in ("", "l-", "r-"):
        if has(f"{sec}/{side}{n}"):
            res.append((f"{sec}/{side}{n}", v)); continue
        for pos, neg in SUFFIX:
            t = f"{sec}/{side}{n}-{pos if v > 0 else neg}"
            if has(t): res.append((t, abs(v))); break
    if not res: raise ValueError(f"unknown target {name}")
    return res

def morph(base, stack):
    v = base.copy()
    for n, w in stack:
        i, d = target(n)
        v[i] += d * w
    return v

E = "expression/units/caucasian/"
EXPR = {
    "angry": [("eyebrows-left-down", 1), ("eyebrows-right-down", 1), ("eye-left-slit", .45), ("eye-right-slit", .45), ("nose-left-elevation", .6), ("nose-right-elevation", .6), ("mouth-compression", .5)],
    "pain": [("eye-left-closure", .85), ("eye-right-closure", .85), ("eyebrows-left-inner-up", .8), ("eyebrows-right-inner-up", .8), ("mouth-open", .55), ("mouth-retraction", .6), ("nose-left-elevation", .6), ("nose-right-elevation", .6)],
    "smile": [("mouth-corner-puller", .9), ("eye-left-slit", .3), ("eye-right-slit", .3), ("eyebrows-left-up", .3), ("eyebrows-right-up", .3)],
    "blink": [("eye-left-closure", 1), ("eye-right-closure", 1)],
    "open": [("mouth-open", .8)],
}
EXPR = {k: [(E + n, w) for n, w in v] for k, v in EXPR.items()}

# ---------------------------------------------------------------- proxies (clothes, hair, eyes, ...)
def load_proxy(kind, name):
    p = f"{D}/eye.json" if kind == "eyes" else f"{D}/proxies/{kind}/{name}.json"
    if os.path.exists(p):
        d = json.load(open(p))
        fit = np.array(d["fit"], float)
        q = np.array(d["quads"], int).reshape(-1, 4)
        h = np.zeros(NV, bool)
        for a, b in np.array(d.get("hide") or [], int).reshape(-1, 2): h[a:b + 1] = True
        return dict(ref=fit[:, :3].astype(int), w=fit[:, 3:6], off=fit[:, 6:9], scale=d["scale"], map=np.array(d["map"], int),
                    uv=np.array(d["uv"], float).reshape(-1, 2), tri=np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), hide=h)
    j = json.load(open(f"{VAM}/web/assets/items/{name}.json"))
    b = gzip.open(f"{VAM}/web/assets/items/{name}.bin.gz").read()
    def arr(k):
        off, n, t = j["layout"][k]
        return np.frombuffer(b, {"I": "<u4", "f": "<f4"}[t], n, off)
    h = np.zeros(NV, bool)
    if "delete" in j["layout"]: h[arr("delete").astype(int)] = True
    return dict(ref=arr("refs").astype(int).reshape(-1, 3), w=arr("weights").reshape(-1, 3).astype(float), off=arr("offsets").reshape(-1, 3).astype(float),
                scale=j["scale"], map=arr("source").astype(int), uv=arr("uv").reshape(-1, 2).astype(float), tri=arr("indices").astype(int).reshape(-1, 3), hide=h)

def fit(p, v):
    s = np.ones(3)
    for ax, (a, b, ref) in p["scale"].items():
        k = "xyz".index(ax); s[k] = abs(v[int(a), k] - v[int(b), k]) / ref
    return np.einsum("ij,ijk->ik", p["w"], v[p["ref"]]) + p["off"] * s

def normals(pos, tri):
    n = np.zeros_like(pos)
    f = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    for k in range(3): np.add.at(n, tri[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)

def proxy_weights(p):
    dense = np.zeros((len(p["ref"]), len(RIG)))
    for k in range(3):
        for j in range(4):
            np.add.at(dense, (np.arange(len(dense)), W_IDX[p["ref"][:, k], j]), W_VAL[p["ref"][:, k], j] * np.maximum(p["w"][:, k], 0))
    return top4(dense)

def top4(dense):
    i = np.argsort(-dense, axis=1)[:, :4]
    w = np.take_along_axis(dense, i, 1)
    return i, w / np.maximum(w.sum(1, keepdims=True), 1e-9)

# ---------------------------------------------------------------- generated hair and accessories
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

HEAD = [i for i, b in enumerate(RIG) if b["name"] == "head"][0]
HW = (W_VAL * (W_IDX == HEAD)).sum(1)
BODY = np.arange(NV) < 13380
SKULL = (HW > .5) & BODY
_i, _d = target("ears/l-ear-scale-incr"); _j, _e = target("ears/r-ear-scale-incr")
SIDES = np.zeros(NV, bool); SIDES[_i[np.linalg.norm(_d, axis=1) > .02]] = True; SIDES[_j[np.linalg.norm(_e, axis=1) > .02]] = True

def head_frame(v, brow_y):
    """Normalised head coordinates: u 0 = brows .. 1 = crown, s +1 = forehead .. -1 = back of the head, x = half widths."""
    h = v[SKULL & ~SIDES]; up = h[h[:, 1] > brow_y]
    crown, zf, zb, xw = up[:, 1].max(), up[:, 2].max(), up[:, 2].min(), np.abs(up[:, 0]).max()
    return (v[:, 1] - brow_y) / (crown - brow_y), (v[:, 2] - (zf + zb) / 2) / ((zf - zb) / 2), v[:, 0] / xw

def ears(u, s): return ((s + .08) / .2) ** 2 + ((u + .22) / .27) ** 2 < 1

def crop_density(style, v, brow_y):
    """How dense short hair or stubble grows at every base vertex (0 = bald), measured against natural hairlines."""
    u, s, x = head_frame(v, brow_y); ax = np.abs(x)
    if style == "stubble":
        cheek = np.interp(s, [.1, .3, .6, .8, 1], [-.28, -.52, -.62, -.52, -.47])        # upper edge of the beard
        lips = (((ax) / .46) ** 2 + ((u + .665) / .075) ** 2) < 1
        d = smooth(.06, -.06, u - cheek) * smooth(-1.3, -1.02, u + .3 * (1 - s)) * smooth(.04, .16, s)
        d *= np.where(lips, 0, 1) * (1 - .55 * smooth(.3, .1, np.hypot(ax / 1.3, (u + .78) / .5)) * (u < -.72) * 0)
        return np.clip(d, 0, 1) * BODY * (HW > .03) * ~ears(u, s)
    edge = np.interp(u, [-.4, 0, .2, .35, .5, .62], [.18, .24, .42, .56, .82, 1.3])              # face side of the hairline
    low = np.interp(s, [-1, -.7, -.42, -.28, .02, .1, .3], [-.68, -.68, -.5, -.3, -.3, -.34, -.34])  # nape, behind the ear, side burns
    full = smooth(.09, -.07, s - edge) * smooth(-.06, .06, u - low) * smooth(.46, .56, u + 1.4 * (s < .8) + .1 * ax)
    top = {"full": 1.0,
           "receding": np.maximum(smooth(.5, .3, u), smooth(.1, -.1, s - np.interp(ax, [0, .3, .55, .8, 1], [.6, .55, .22, .2, .45])) * np.interp(s, [-.2, .3], [1, .8])),
           "ring": smooth(.62, .42, u - .1 * (s < -.3))}[style]
    return np.clip(full * top, 0, 1) * BODY * (HW > .03) * ~ears(u, s)

def crop_shells(style, length, v, brow_y, nrm, shells, scale=15, cover=1.35):
    """Short hair as fur shells: copies of the scalp, pushed outwards. Vertex alpha says how long the strands are
    that still reach this shell; the material compares it with the strand heights in the fur texture."""
    dens = crop_density(style, v, brow_y)[RVMAP]
    tri = np.concatenate([QUADS[:, [0, 1, 2]], QUADS[:, [0, 2, 3]]])
    tri = tri[(dens[tri] > .04).any(1)]
    used = np.unique(tri); remap = np.full(NR, -1); remap[used] = np.arange(len(used)); tri = remap[tri]
    p, n, d, uv, base = v[RVMAP[used]], nrm[RVMAP[used]], dens[used], RVUV[used], RVMAP[used]
    flow = np.array([0, -.8, .1]) if style == "stubble" else np.array([0, -.5, -.8])
    comb = flow - n * (n @ flow)[:, None]
    out = []
    for k in range(shells):
        t = (k + .15) / shells
        pos = p + n * (length * (t * (.35 + .65 * d))[:, None]) + comb * (length * 1.1 * t * t)
        a = np.clip(d * cover, 0, 1) * (1 - .78 * t)
        out.append((pos, np.column_stack([np.full((len(p), 3), .55 + .45 * t), a])))
    m = len(p)
    return dict(pos=np.concatenate([o[0] for o in out]), col=np.concatenate([o[1] for o in out]), nrm=np.tile(n, (shells, 1)), uv=np.tile(uv * scale, (shells, 1)),
                tri=np.concatenate([tri + i * m for i in range(shells)]), wi=np.tile(W_IDX[base], (shells, 1)), ww=np.tile(W_VAL[base], (shells, 1)))

def scalp_tint(spec, v, brow_y):
    """Vertex colour of the skin: red = short hair, green = stubble, both slightly blurred so hairlines fade out."""
    col = np.zeros((NV, 4)); col[:, 3] = 1; f = RVMAP[QUADS]; f = f[(f < 13380).all(1)]
    for ch, name in enumerate(("crop", "stubble")):
        if name not in spec: continue
        d = crop_density(spec[name][0], v, brow_y).astype(float)
        for _ in range(2):
            tot, cnt = np.zeros(NV), np.zeros(NV); m = d[f].mean(1)
            for k in range(4): np.add.at(tot, f[:, k], m); np.add.at(cnt, f[:, k], 1)
            d = np.where(cnt > 0, .35 * d + .65 * tot / np.maximum(cnt, 1), d)
        col[:, ch] = d
    return col

def raise_fringe(f, v, brow_y, limit, keep):
    """Shortens strands that would hang over the eyes."""
    u, s, x = head_frame(v, brow_y); zf = v[SKULL][:, 2].max()
    h = v[SKULL & ~SIDES]; xw = np.abs(h[:, 0]).max(); zm = (h[:, 2].max() + h[:, 2].min()) / 2
    lim = brow_y + limit
    front = smooth(zm + .15, zm + .45, f[:, 2]) * smooth(xw * 1.02, xw * .8, np.abs(f[:, 0]))
    low = np.maximum(lim - f[:, 1], 0)
    f = f.copy(); f[:, 1] += low * (1 - keep) * front
    ys = np.linspace(brow_y - .4, h[:, 1].max(), 24); zs = np.array([h[np.abs(h[:, 1] - y) < .2][:, 2].max() for y in ys])
    room = np.interp(f[:, 1], ys, zs) + .2 - .5 * (f[:, 0] / xw) ** 2
    f[:, 2] -= np.maximum(f[:, 2] - room, 0) * .85 * front
    return f

def shorten(f, v, brow_y, limit, keep):
    """Compresses everything below `limit` (relative to the brows) so long bobs end above the collar."""
    f = f.copy(); lim = brow_y + limit; low = np.maximum(lim - f[:, 1], 0); f[:, 1] += low * (1 - keep); return f

def cut_tail(f, p, v):
    """Removes the pony tail; returns the remaining triangles and the point where the tail left the head."""
    h = v[SKULL]; c = f[p["map"]][p["tri"]].mean(1)
    dist = np.array([np.sqrt(((h - q) ** 2).sum(1).min()) for q in c])
    root = c[(dist > .3) & (dist < .6)]; root = root[root[:, 1] > root[:, 1].max() - .5]
    return dict(p, tri=p["tri"][dist < .3]), root.mean(0)

def bun(c, size):
    A, B = 28, 18
    th, ph = np.meshgrid(np.linspace(0, 2 * np.pi, A + 1), np.linspace(.03, np.pi - .03, B + 1))
    r = size * (1 + .06 * np.sin(4 * ph + 3 * th) + .03 * np.sin(9 * ph - 5 * th))
    d = np.stack([np.sin(ph) * np.cos(th), np.sin(ph) * np.sin(th), -np.cos(ph)], -1)
    pos = c + d * r[..., None] * np.array([1.0, 1.0, .72])
    i = np.arange(B)[:, None] * (A + 1) + np.arange(A)[None]
    q = np.stack([i, i + 1, i + A + 2, i + A + 1], -1).reshape(-1, 4)
    uv = np.stack([ph / np.pi * 1.6 + th * .35, th / (2 * np.pi) * 1.5], -1)
    pos = pos.reshape(-1, 3); tri = np.concatenate([q[:, [0, 2, 1]], q[:, [0, 3, 2]]])
    if (np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]]) * (pos[tri[:, 0]] - c)).sum() < 0: tri = tri[:, [0, 2, 1]]
    return pos, uv.reshape(-1, 2), tri

def necklace(v, solids):
    """Pearls laid around the neck: rays from the neck axis hit the outermost surface."""
    n0 = v[[b for b in RIG if b["name"] == "neck_01"][0]["head"]].mean(0)
    pts = np.concatenate([p for p, _ in solids]); keep = np.linalg.norm(pts - n0, axis=1) < 2.6
    P = pts[keep]; out = []
    for a in np.linspace(0, 2 * np.pi, 44, endpoint=False):
        d = np.array([np.sin(a), 0, np.cos(a)]); f = (1 + np.cos(a)) / 2
        y = n0[1] + .3 - .86 * f ** 1.6
        rel = P - np.array([n0[0], y, n0[2] + .1]); along = rel @ d
        near = (np.abs(rel[:, 1]) < .16) & (np.abs(rel @ np.array([d[2], 0, -d[0]])) < .16) & (along > 0) & (along < 1.3)
        r = along[near].max() + .035 if near.any() else .9
        out.append(np.array([n0[0], y, n0[2] + .1]) + d * (.45 + (r - .45) * smooth(.52, .72, f)))
    out = np.array(out)
    for _ in range(3): out = (np.roll(out, 1, 0) + out * 2 + np.roll(out, -1, 0)) / 4
    phi = (1 + 5 ** .5) / 2
    ico = np.array([[-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0], [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi], [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]]) / np.sqrt(1 + phi * phi)
    fi = np.array([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
    pos = (out[:, None] + ico[None] * .058).reshape(-1, 3); nr = np.tile(ico, (len(out), 1))
    tri = np.concatenate([fi + 12 * i for i in range(len(out))])
    near = np.array([np.argmin(np.linalg.norm(v[:13380] - o, axis=1)) for o in out]).repeat(12)
    return pos, nr, tri, W_IDX[near], W_VAL[near]

# ---------------------------------------------------------------- GLB writer
class Glb:
    def __init__(s): s.bin = bytearray(); s.views = []; s.acc = []
    def view(s, a, target=None):
        while len(s.bin) % 4: s.bin.append(0)
        v = {"buffer": 0, "byteOffset": len(s.bin), "byteLength": a.nbytes}
        if target: v["target"] = target
        s.bin += a.tobytes(); s.views.append(v); return len(s.views) - 1
    def accessor(s, a, typ, comp, norm=False, target=None, mm=False):
        d = {"bufferView": s.view(a, target), "componentType": comp, "count": len(a), "type": typ}
        if norm: d["normalized"] = True
        if mm: d["min"], d["max"] = a.min(0).tolist(), a.max(0).tolist()
        s.acc.append(d); return len(s.acc) - 1
    def sparse(s, a):
        nz = np.nonzero(np.abs(a).max(1) > 2e-5)[0]
        d = {"componentType": 5126, "count": len(a), "type": "VEC3", "min": np.minimum(a.min(0), 0).tolist(), "max": np.maximum(a.max(0), 0).tolist()}
        if len(nz):
            d["sparse"] = {"count": len(nz), "indices": {"bufferView": s.view(nz.astype("<u2")), "componentType": 5123},
                           "values": {"bufferView": s.view(a[nz].astype("<f4"))}}
        s.acc.append(d); return len(s.acc) - 1

def build(cid, spec):
    m = dict(gender=1.0, age=.7, muscle=.55, weight=.55, height=.5, proportions=.6, cupsize=.4, firmness=.5) | spec["macro"]
    stack = macro_stack(m)
    for n, v in spec.get("detail", {}).items(): stack += detail(n, v)
    v = morph(BASE, stack)
    vx = {k: morph(v, st) for k, st in EXPR.items()}

    parts, hide = [], np.zeros(NV, bool)
    def add(kind, name, material):
        p = load_proxy(kind, name)
        parts.append((material, p)); return p
    for name, mat in spec["clothes"]:
        hide |= add("clothes", name, mat)["hide"]
    add("eyes", "eye", "eyes")
    add("eyebrows", spec["eyebrows"], "brows")
    add("eyelashes", "eyelashes01", "lashes")
    add("teeth", "teeth_front", "teeth")
    if spec.get("hair"): add("hair", spec["hair"], "hair")
    for kind, name in spec.get("extras", []): add("extra", name, kind)

    g = Glb(); prims = []; mats = []
    lift = None
    def emit(material, pos, nrm, uv, tri, wi, ww, morphs, col=None):
        pos, nrm = pos * SCALE, nrm
        used = np.unique(tri); remap = np.full(len(pos), -1); remap[used] = np.arange(len(used))
        tri = remap[tri]
        jw = np.round(ww[used] * 255).astype(int); jw[:, 0] += 255 - jw.sum(1)
        uvq = uv[used].copy(); uvq[:, 1] = 1 - uvq[:, 1]
        at = {
            "POSITION": g.accessor(pos[used].astype("<f4"), "VEC3", 5126, target=34962, mm=True),
            "NORMAL": g.accessor(np.pad(np.round(nrm[used] * 127).astype("i1"), ((0, 0), (0, 1))), "VEC3", 5120, True, 34962),
            "TEXCOORD_0": g.accessor(uvq.astype("<f4"), "VEC2", 5126, target=34962),
            "JOINTS_0": g.accessor(wi[used].astype("u1"), "VEC4", 5121, target=34962),
            "WEIGHTS_0": g.accessor(jw.astype("u1"), "VEC4", 5121, True, 34962)}
        g.views[g.acc[at["NORMAL"]]["bufferView"]]["byteStride"] = 4
        if col is not None: at["COLOR_0"] = g.accessor(np.round(np.clip(col[used], 0, 1) * 255).astype("u1"), "VEC4", 5121, True, 34962)
        idx = tri.astype("<u2").reshape(-1)
        pr = {"attributes": at, "indices": g.accessor(idx, "SCALAR", 5123, target=34963), "material": len(mats)}
        if morphs is not None:
            pr["targets"] = [{"POSITION": g.sparse(((x - pos / SCALE) * SCALE)[used])} for x in morphs]
        mats.append({"name": material, "pbrMetallicRoughness": {"baseColorFactor": [.8, .8, .8, 1], "metallicFactor": 0, "roughnessFactor": .7}})
        prims.append((material, pr))

    brow_y = fit(parts[[m for m, _ in parts].index("brows")][1], v)[:, 1].mean()
    def fitx(mat, p, vv):
        f = fit(p, vv)
        if mat == "hair":
            if "shorten" in spec: f = shorten(f, vv, brow_y, *spec["shorten"])
            if "fringe" in spec: f = raise_fringe(f, vv, brow_y, *spec["fringe"])
        return f
    fitted = [(mat, p, fit(p, v)) for mat, p in parts]
    lift = min(min(f[:, 1].min() for _, _, f in fitted), v[:13380, 1].min())
    v[:, 1] -= lift; brow_y -= lift
    for k in vx: vx[k][:, 1] -= lift

    # body: only faces not fully covered by clothing
    vis = ~hide[RVMAP[QUADS]].all(1)
    q = QUADS[vis]; tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    allq = np.concatenate([QUADS[:, [0, 1, 2]], QUADS[:, [0, 2, 3]]])
    bn = normals(v, RVMAP[allq])
    emit("skin", v[RVMAP], bn[RVMAP], RVUV, tri, W_IDX[RVMAP], W_VAL[RVMAP], [vx[k][RVMAP] for k in EXPR],
         scalp_tint(spec, v, brow_y)[RVMAP] if "crop" in spec or "stubble" in spec else None)
    for mat, p in parts:
        f = fitx(mat, p, v); wi, ww = proxy_weights(p); mp = p["map"]
        if mat == "hair" and "bun" in spec: p, knot = cut_tail(f, p, v)
        mo = [fit(p, vx[k])[mp] for k in EXPR] if mat in ("brows", "lashes", "teeth", "eyes") else None
        emit(mat, f[mp], normals(f, mp[p["tri"]])[mp], p["uv"], p["tri"], wi[mp], ww[mp], mo)

    for name, shells in (("crop", 10), ("stubble", 4)):
        if name not in spec: continue
        style, length = spec[name]
        c = crop_shells(style, length, v, brow_y, bn, shells, *((15, 1.35) if name == "crop" else (26, .7)))
        emit(name, c["pos"], c["nrm"], c["uv"], c["tri"], c["wi"], c["ww"], None, c["col"])
    if "bun" in spec:
        pos, uv, tri = bun(knot, spec["bun"])
        wi = np.zeros((len(pos), 4), int); wi[:, 0] = HEAD; ww = np.zeros((len(pos), 4)); ww[:, 0] = 1
        emit("bun", pos, normals(pos, tri), uv, tri, wi, ww, None)
    if spec.get("necklace"):
        solids = [(fit(p, v), None) for mat, p in parts if mat == "suit"] + [(v[:13380][~hide[:13380]], None)]
        pos, nr, tri, wi, ww = necklace(v, solids)
        emit("necklace", pos, nr, np.zeros((len(pos), 2)), tri, wi, ww, None)

    # skeleton: every bone has identity rest rotation; joints are means of their base-mesh vertices
    heads, nodes, idx = {}, [], {b["name"]: i for i, b in enumerate(RIG)}
    for b in RIG:
        h = v[b["head"]].mean(0) * SCALE if b["head"] else (heads[b["parent"]] if b["parent"] else np.zeros(3))
        heads[b["name"]] = h
        nodes.append({"name": b["name"], "translation": (h - (heads[b["parent"]] if b["parent"] else 0)).tolist()})
    for b in RIG:
        if b["parent"]: nodes[idx[b["parent"]]].setdefault("children", []).append(idx[b["name"]])
    ibm = np.tile(np.eye(4), (len(RIG), 1, 1))
    for i, b in enumerate(RIG): ibm[i, 3, :3] = -heads[b["name"]]
    skin = {"joints": list(range(len(RIG))), "skeleton": 0, "inverseBindMatrices": g.accessor(ibm.reshape(-1, 16).astype("<f4"), "MAT4", 5126)}
    meshes = []
    kids = [0]
    for mat, pr in prims:
        me = {"name": mat, "primitives": [pr]}
        if "targets" in pr: me["extras"] = {"targetNames": list(EXPR)}
        meshes.append(me); nodes.append({"name": "m_" + mat, "mesh": len(meshes) - 1, "skin": 0}); kids.append(len(nodes) - 1)
    height = float(v[:13380, 1].max() * SCALE)
    nodes.append({"name": cid, "children": kids, "extras": {"height": height}})
    js = {"asset": {"version": "2.0", "generator": "political-kombat build_characters.py"}, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
          "scene": 0, "scenes": [{"nodes": [len(nodes) - 1]}], "nodes": nodes, "meshes": meshes, "skins": [skin], "materials": mats,
          "accessors": g.acc, "bufferViews": g.views, "buffers": [{"byteLength": (len(g.bin) + 3) // 4 * 4}]}
    jb = json.dumps(js, separators=(",", ":")).encode(); jb += b" " * (-len(jb) % 4)
    bb = bytes(g.bin) + b"\0" * (-len(g.bin) % 4)
    out = f"{OUT_C}/{cid}.glb"
    with open(out, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, 28 + len(jb) + len(bb)) + struct.pack("<II", len(jb), 0x4E4F534A) + jb + struct.pack("<II", len(bb), 0x004E4942) + bb)
    nt = sum(g.acc[p["indices"]]["count"] for _, p in prims) // 3
    print(f"{cid}: height {height:.2f} m, {nt} tris, {os.path.getsize(out) // 1024} KB")

# ---------------------------------------------------------------- textures
def save(im, name, q=86, size=None):
    if size: im = im.resize((size, size), Image.LANCZOS)
    im.save(f"{OUT_T}/{name}.webp", quality=q, method=4)

def skin_tex(s):
    im = Image.open(f"{D}/skins/{s}.jpg").convert("RGB")
    im = clean_scalp(im)
    ImageDraw.Draw(im).rectangle([int(2048 * .97), int(2048 * .74), 2048, 2048], fill=im.getpixel((20, 1000)))
    save(im, f"skin_{s}", 84)

def clean_scalp(im):
    """Paints skin over the stubble that the MakeHuman skins show on the skull, so bald heads look bald."""
    S = im.width; brow_y = BASE[target("eyebrows/eyebrows-angle-up")[0]][:, 1].mean() if has("eyebrows/eyebrows-angle-up") else 7.45
    u, s, x = head_frame(BASE, brow_y)
    a = smooth(.36, .6, u + .5 * smooth(.55, .1, s)) * BODY * (HW > .03) * ~ears(u, s) * smooth(-.75, -.4, u) * smooth(.62, .4, s - .45 * (u > .45))
    m = Image.new("L", (S, S)); dr = ImageDraw.Draw(m)
    for q in QUADS:
        c = a[RVMAP[q]].mean()
        if c > .02: dr.polygon([(RVUV[i, 0] * S, (1 - RVUV[i, 1]) * S) for i in q], fill=int(255 * c), outline=int(255 * c))
    m = m.filter(ImageFilter.GaussianBlur(S / 160))
    px = np.asarray(im).astype(float); w = np.asarray(m).astype(float)[..., None] / 255
    fore = (u > .2) & (u < .4) & (np.abs(x) < .5) & (s > .7) & BODY
    ix = [i for i in range(NR) if fore[RVMAP[i]]]
    tone = np.mean([px[int((1 - RVUV[i, 1]) * S) - 6:int((1 - RVUV[i, 1]) * S) + 6, int(RVUV[i, 0] * S) - 6:int(RVUV[i, 0] * S) + 6].mean((0, 1)) for i in ix], 0)
    rng = np.random.default_rng(3); noise = np.zeros((S, S))
    for k, amp in ((16, 5), (64, 3.5), (256, 2.5)):
        noise += np.asarray(Image.fromarray(rng.normal(0, 1, (k, k)).astype("f4")).resize((S, S), Image.BICUBIC)) * amp
    skin = tone * np.array([.985, .975, .97]) + noise[..., None] * np.array([.8, 1, 1])
    return Image.fromarray(np.clip(px * (1 - w) + skin * w, 0, 255).astype("u1"))

def gray_hair(path, name, size):
    """Neutral luminance + alpha, so any hair colour can be tinted in the material."""
    a = np.asarray(Image.open(path).convert("RGBA").resize((size, size), Image.LANCZOS)).astype(float)
    al = a[..., 3]; l = a[..., :3] @ [.3, .59, .11]
    m = l[al > 128]; l = np.clip((l - m.mean()) / (m.std() + 1e-6) * 38 + 150, 20, 255)
    l[al < 8] = 150
    save(Image.fromarray(np.dstack([l, l, l, al]).astype("u1")), name, 82)

def plain_tex(path, name, q, size): save(Image.open(path).convert("RGBA"), name, q, size)

def texture_jobs(roster):
    jobs = {}
    for c in roster.values():
        jobs["skin_" + c["skin"]] = (skin_tex, c["skin"])
        if c.get("hair"):
            h = c["hair"]; p = f"{D}/proxies/hair/{h}.webp"
            jobs["hair_" + h] = (gray_hair, p if os.path.exists(p) else f"{VAM}/web/assets/textures/{h}.webp", f"hair_{h}", 1024)
        e = c["eyebrows"]; jobs["brow_" + e] = (gray_hair, f"{D}/proxies/eyebrows/{e}.webp", f"brow_{e}", 512)
        for kind, n in c.get("extras", []):
            p = f"{VAM}/web/assets/textures/{n}.webp"
            jobs["x_" + n] = (gray_hair, p, f"x_{n}", 1024) if kind == "beard" else (plain_tex, p, f"x_{n}", 88, 512)
        jobs["eye_" + c["eyes"]] = (plain_tex, f"{D}/textures/eye_{c['eyes']}.png", f"eye_{c['eyes']}", 88, 512)
    jobs["suit"] = (shared_textures,)
    return list(jobs.values())

def shared_textures():
    save(Image.open(f"{D}/proxies/eyelashes/eyelashes01.webp"), "lashes", 85, 512)
    save(Image.open(f"{VAM}/web/assets/textures/teeth_front.jpg").convert("RGB"), "teeth", 85, 256)
    save(Image.open(f"{D}/proxies/clothes/shoes01.webp").convert("L").convert("RGB"), "shoes", 85, 512)

    # suit: neutral shading map + region mask (R jacket, G shirt, B tie, black = trousers); colours are set per outfit
    S = 1024
    src = Image.open(f"{D}/proxies/clothes/male_elegantsuit01.webp").convert("RGB").resize((S, S), Image.LANCZOS)
    a = np.asarray(src).astype(float); lum = a.mean(2)
    mask = np.zeros((S, S, 3), "u1"); mask[: int(S * .465)] = (255, 0, 0); mask[int(S * .70):, int(S * .755):] = (255, 0, 0)  # the right sleeve begins at .715
    k = S / 1400
    im = Image.fromarray(mask); dr = ImageDraw.Draw(im)
    dr.rectangle([455 * k, 145 * k, 512 * k, 645 * k], fill=(0, 255, 0)); dr.rectangle([512 * k, 450 * k, 552 * k, 532 * k], fill=(0, 255, 0))
    dr.polygon([(x * k, y * k) for x, y in [(480, 15), (530, 15), (585, 88), (690, 65), (695, 105), (590, 175), (505, 262), (492, 120)]], fill=(0, 255, 0))
    dr.polygon([(x * k, y * k) for x, y in [(552, 100), (580, 106), (574, 170), (506, 260), (510, 185)]], fill=(0, 0, 255))
    dr.ellipse([170 * k, 25 * k, 285 * k, 140 * k], fill=(0, 0, 0)); dr.ellipse([325 * k, 20 * k, 460 * k, 163 * k], fill=(0, 0, 0))  # buttons keep the trouser (dark) tint
    im.filter(ImageFilter.GaussianBlur(.6)).save(f"{OUT_T}/suit_mask.webp", lossless=True)
    m = np.asarray(im)
    det = np.empty((S, S))
    blur = np.asarray(Image.fromarray(lum.astype("u1")).filter(ImageFilter.GaussianBlur(40))).astype(float)
    det[:] = np.clip(200 + (lum - 41) * 5.0, 90, 255)
    sh = m[..., 1] > 128; det[sh] = np.clip(lum[sh] * 1.02 + 15, 90, 255)
    tie = m[..., 2] > 128; det[tie] = 214
    tr = (m.max(2) < 10); det[tr] = np.clip(200 + (lum[tr] - 41) * 2.0, 150, 255)
    save(Image.fromarray(det.astype("u1")).convert("RGB"), "suit_detail", 88)
    # tileable fur: alpha is strand height, colour a slight variation per strand
    rng = np.random.default_rng(7); F = 256; al = np.zeros((F, F)); co = np.full((F, F), 150.0)
    for _ in range(5200):
        x0, y0, a, ln = rng.integers(F), rng.integers(F), rng.uniform(.35, 1), rng.integers(3, 8); c = rng.normal(165, 34); sx = rng.uniform(-.35, .35)
        for t in range(ln):
            for w in (0, 1):
                i, j = int(y0 + t) % F, int(x0 + sx * t + w) % F
                val = a * (1 - .35 * abs(t / ln - .5) * 2)
                if val > al[i, j]: al[i, j], co[i, j] = val, c
    co = np.clip(co, 40, 255)
    save(Image.fromarray(np.dstack([co, co, co, al * 255]).astype("u1")), "fur", 92)
    st = np.zeros((F, F)); xs = np.arange(F)
    for k in range(1, 60): st += np.sin(2 * np.pi * (k * xs / F) + rng.uniform(0, 6.28) + .5 * np.sin(2 * np.pi * np.arange(F)[:, None] / F + k)) * rng.uniform(.3, 1) / k ** .35
    st = np.clip(150 + st / st.std() * 36, 25, 255); save(Image.fromarray(np.dstack([st] * 3).astype("u1")), "strands", 88)
    # tileable twill weave normal map
    N = 128; y, x = np.mgrid[0:N, 0:N]
    hgt = np.sin(2 * np.pi * (x + y) * 8 / N) * .6 + np.sin(2 * np.pi * (x - y) * 16 / N) * .25
    dx, dy = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)), (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0))
    n = np.dstack([-dx, dy, np.full_like(dx, 1.6)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(((n * .5 + .5) * 255).astype("u1")).save(f"{OUT_T}/fabric_normal.webp", lossless=True)

if __name__ == "__main__":
    os.makedirs(OUT_C, exist_ok=True); os.makedirs(OUT_T, exist_ok=True)
    roster = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "roster.json")))
    # "sculpted" figures come from tools/characters/sculpt; their recipe stays as a substitute and is only built when named
    roster = {cid: spec for cid, spec in roster.items() if cid in ONLY or not (ONLY or spec.get("sculpted"))}
    if not roster: sys.exit("every figure has a sculpted model: name the ones to be replaced by a substitute")
    with ProcessPoolExecutor() as ex:
        jobs = [ex.submit(*j) for j in texture_jobs(roster)] + [ex.submit(build, cid, spec) for cid, spec in roster.items()]
        for j in jobs: j.result()
