"""Brings a hero as Blender writes it into the form of the game and checks the contract (CHARACTER_SYSTEM.md, "Fertige Helden").

Usage: python tools/characters/heroes/pack.py <raw.glb> public/assets/heroes/<id>.glb
Then:  npm run assets:figures -- <id>

base.glb beside the raw file says where the bones belong and how tall the figure is. When something is wrong nothing is written and the exit code is 1.
What can be put right without a loss is put right and only mentioned.
"""
import io, json, os, re, struct, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

FINGERS = [f"{f}_0{k}_{s}" for f in ("index", "middle", "pinky", "ring", "thumb") for k in (1, 2, 3) for s in "lr"]
BONES = ("Root pelvis thigh_l calf_l foot_l ball_l thigh_r calf_r foot_r ball_r spine_01 spine_02 spine_03 clavicle_l clavicle_r "
         "upperarm_l lowerarm_l hand_l upperarm_r lowerarm_r hand_r neck_01 head").split() + FINGERS
UP = {"pelvis": "Root", "spine_01": "pelvis", "spine_02": "spine_01", "spine_03": "spine_02", "neck_01": "spine_03", "head": "neck_01"}
for s in "lr":
    UP |= {f"{a}_{s}": b if b in BONES else f"{b}_{s}" for a, b in (("thigh", "pelvis"), ("calf", "thigh"), ("foot", "calf"), ("ball", "foot"), ("clavicle", "spine_03"), ("upperarm", "clavicle"), ("lowerarm", "upperarm"), ("hand", "lowerarm"))}
UP |= {f: f"hand_{f[-1]}" if "_01_" in f else f.replace("_02_", "_01_").replace("_03_", "_02_") for f in FINGERS}
FACE = ["angry", "pain", "smile", "blink", "open"]
TRIANGLES, MESHES, BYTES, PICTURE, SKIN = 45000, 9, 3_000_000, 1024, 2048
MOVED, SOLES = .002, .02  # metres
COMP = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
WIDE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
MAPS = ("baseColorTexture", "metallicRoughnessTexture", "normalTexture", "occlusionTexture", "emissiveTexture")
KEEP = ("KHR_materials_emissive_strength", "KHR_texture_transform")
wrong, said = [], []


class Raw:
    def __init__(s, path):
        b = open(path, "rb").read(); n = struct.unpack_from("<I", b, 12)[0]
        s.js, s.bin = json.loads(b[20:20 + n]), b[28 + n:]
        s.nodes = s.js["nodes"]; s.up = {k: i for i, n in enumerate(s.nodes) for k in n.get("children", [])}
        s.world = {}
        for i in range(len(s.nodes)): s.place(i)

    def place(s, i):
        """Matrix of a node in the space of the scene, columns as in mathematics."""
        if i not in s.world:
            n = s.nodes[i]; m = np.eye(4)
            if "matrix" in n: m = np.array(n["matrix"], float).reshape(4, 4).T
            else:
                x, y, z, w = n.get("rotation", (0, 0, 0, 1))
                m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * n.get("scale", (1, 1, 1))
                m[:3, 3] = n.get("translation", (0, 0, 0))
            s.world[i] = s.place(s.up[i]) @ m if i in s.up else m
        return s.world[i]

    def view(s, i):
        v = s.js["bufferViews"][i]; at = v.get("byteOffset", 0); return s.bin[at:at + v["byteLength"]]

    def read(s, i):
        a = s.js["accessors"][i]; t, w = np.dtype(COMP[a["componentType"]]), WIDE[a["type"]]; out = np.zeros((a["count"], w), t)
        if "bufferView" in a: out = np.ndarray(out.shape, t, s.view(a["bufferView"]), a.get("byteOffset", 0), (s.js["bufferViews"][a["bufferView"]].get("byteStride") or t.itemsize * w, t.itemsize)).copy()
        if "sparse" in a:
            few = a["sparse"]; n = few["count"]; i, v = few["indices"], few["values"]
            out[np.frombuffer(s.view(i["bufferView"]), COMP[i["componentType"]], n, i.get("byteOffset", 0)).astype(int)] = np.frombuffer(s.view(v["bufferView"]), t, n * w, v.get("byteOffset", 0)).reshape(n, w)
        return out / np.iinfo(t).max if a.get("normalized") else out

    def bind(s, skin):
        """Where the bones are while the skin is as it was modelled, and what brings its corners there. A pose in which the file was saved does not count."""
        k = s.js["skins"][skin]; names = [s.nodes[j]["name"] for j in k["joints"]]; inv = s.read(k["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)
        root = names.index("Root") if "Root" in names else 0; m = s.place(k["joints"][root]) @ inv[root]
        return names, {n: m @ np.linalg.inv(i) for n, i in zip(names, inv)}, m


class Glb:
    def __init__(s): s.bin = bytearray(); s.views = []; s.acc = []
    def view(s, b, **more):
        s.bin += b"\0" * (-len(s.bin) % 4); s.views.append({"buffer": 0, "byteOffset": len(s.bin), "byteLength": len(b), **more}); s.bin += b; return len(s.views) - 1
    def put(s, a, typ, comp, norm=False, target=34962, stride=None):
        d = {"bufferView": s.view(a.astype(COMP[comp]).tobytes(), **({"target": target} if target else {}), **({"byteStride": stride} if stride else {})), "componentType": comp, "count": len(a), "type": typ}
        if norm: d["normalized"] = True
        if typ == "VEC3" and comp == 5126: d["min"], d["max"] = a.min(0).tolist(), a.max(0).tolist()
        s.acc.append(d); return len(s.acc) - 1
    def few(s, a):
        """A form of the face: only the corners that it moves."""
        at = np.nonzero(np.abs(a).max(1) > 2e-5)[0]; wide = len(a) > 65535; a = a.astype("<f4")
        s.acc.append({"componentType": 5126, "count": len(a), "type": "VEC3", "min": np.minimum(a.min(0), 0).tolist(), "max": np.maximum(a.max(0), 0).tolist(), "sparse": {
            "count": len(at), "indices": {"bufferView": s.view(at.astype("<u4" if wide else "<u2").tobytes()), "componentType": 5125 if wide else 5123}, "values": {"bufferView": s.view(a[at].tobytes())}}})
        return len(s.acc) - 1


# ---------------------------------------------------------------- skeleton
def skeleton(raw, base):
    """Names of the bones in the order of the game, their places, parents and swings."""
    if not raw.js.get("skins"): wrong.append("there is no skeleton in the file"); return [], {}, {}, {}
    names, at, _ = raw.bind(0)
    for i in range(1, len(raw.js["skins"])):
        for n, m in raw.bind(i)[1].items():
            if np.abs(at.setdefault(n, m)[:3, 3] - m[:3, 3]).max() > MOVED: wrong.append(f"two skeletons that do not agree about {n}: bind every mesh to the same armature")
    gone = [b for b in BONES if b not in at]
    if gone: wrong.append("bones missing: " + ", ".join(gone))
    place = {n: m[:3, 3] for n, m in at.items()}; there = [b for b in BONES if b in place]
    if base:
        right = {n: m[:3, 3] for n, m in base.bind(0)[1].items()}; off = {b: np.linalg.norm(place[b] - right[b]) for b in there}; far = {b: o for b, o in off.items() if o > MOVED}
        if len(far) > 40:
            big = np.median([np.linalg.norm(place[b] - place["Root"]) / np.linalg.norm(right[b] - right["Root"]) for b in there if b != "Root"])
            wrong.append(f"the whole skeleton is {big:.3g} times as large as in base.glb: wrong scale, export in metres without a scaled armature" if abs(big - 1) > .02 else "the whole skeleton is somewhere else than in base.glb: moved, or not exported with y up (export_yup=True)")
        elif far: wrong.append("bones moved, they have to be where base.glb has them: " + ", ".join(f"{b} {o * 1000:.0f} mm" for b, o in sorted(far.items(), key=lambda x: -x[1])))
        else: place |= {b: right[b] for b in there}
    turned = [b for b in there if np.abs(at[b][:3, :3] / np.linalg.norm(at[b][:3, 0]) - np.eye(3)).max() > .01]
    if turned: said.append(f"{len(turned)} of the 53 bones were turned (imported without bone_heuristic='BLENDER'?) and are straight again; the figure looks the same: {', '.join(turned[:6])}")
    # what swings by itself
    node = {raw.nodes[j]["name"]: j for s in raw.js["skins"] for j in s["joints"]}; extra = [n for n in at if n.startswith("x_")]; up, swing = {}, {}
    for n in extra:
        up[n] = raw.nodes[raw.up[node[n]]].get("name") if node[n] in raw.up else None
        if up[n] not in BONES and up[n] not in extra: wrong.append(f"{n} hangs on {up[n]}: it has to be the child of one of the 53 bones or of another x_ bone")
        s = raw.nodes[node[n]].get("extras", {}).get("swing")
        if s is None: said.append(f"{n} has no property swing and will not move by itself (pose bone → custom property)")
        elif not (isinstance(s, list) and len(s) == 5 and all(isinstance(v, (int, float)) for v in s) and s[3] > 0): wrong.append(f"{n}: swing has to be [degrees around x, y, z, seconds > 0, phase 0..1], it is {s}")
        else: swing[n] = [round(float(v), 4) for v in s]
    for b in there:
        if "swing" in raw.nodes[node[b]].get("extras", {}): wrong.append(f"{b} has a property swing: only x_ bones may have one, the others are moved by the game")
    order = list(BONES)
    while len(order) < len(BONES) + len(extra):
        more = [n for n in extra if n not in order and up[n] in order]
        if not more: break
        order += more
    return order, place, UP | up, swing


# ---------------------------------------------------------------- meshes
def corners(raw, node, order, uvs):
    """One mesh: its corners in the numbers of the game, each only once, and its triangles."""
    name, mesh = node["name"], raw.js["meshes"][node["mesh"]]; p = mesh["primitives"][0]; at = p["attributes"]; names, _, m = raw.bind(node["skin"])
    pos = raw.read(at["POSITION"]) @ m[:3, :3].T + m[:3, 3]; n = len(pos); nrm = raw.read(at["NORMAL"]) @ np.linalg.inv(m[:3, :3]); nrm = nrm / np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
    tri = (raw.read(p["indices"])[:, 0].astype(int) if "indices" in p else np.arange(n)).reshape(-1, 3)
    # weights: the four strongest
    dense = np.zeros((n, len(order) + 1)); col = np.array([order.index(b) if b in order else len(order) for b in names])
    for k in range(4):
        if f"JOINTS_{k}" in at:
            j, w = raw.read(at[f"JOINTS_{k}"]).astype(int), raw.read(at[f"WEIGHTS_{k}"])
            for c in range(4): np.add.at(dense, (np.arange(n), col[j[:, c]]), w[:, c])
    strange = sorted({names[j] for j in np.unique(raw.read(at["JOINTS_0"])[raw.read(at["WEIGHTS_0"]) > .01].astype(int)) if names[j] not in order and names[j] != "neutral_bone"})
    if strange: wrong.append(f"{name} hangs on bones the game does not know: {', '.join(strange)}; further bones have to be called x_…")
    dense = dense[:, :-1]; free = np.unique(tri[dense[tri].sum(2) < .01])
    if len(free) and not strange: wrong.append(f"{name}: {len(free)} corners without weights, for example at {np.round(pos[free[0]], 2).tolist()} (x, y, z in the game)")
    j = np.argsort(-dense, axis=1, kind="stable")[:, :4]; w = np.take_along_axis(dense, j, 1); w = np.round(w / np.maximum(w.sum(1, keepdims=True), 1e-9) * 255).astype(int); w[:, 0] += 255 - w.sum(1); j[w == 0] = 0
    part = {"pos": (pos + 0.0).astype("<f4"), "nrm": np.pad(np.round(nrm * 127).astype("i1"), ((0, 0), (0, 1))), "joints": j.astype("u1"), "weights": w.astype("u1")}
    if f"TEXCOORD_{uvs}" in at: part["uv"] = (raw.read(at[f"TEXCOORD_{uvs}"]) + 0.0).astype("<f4")
    elif uvs is not None: wrong.append(f"{name} has pictures but no UV map")
    sway = next((k for k in at if k.upper() == "_SWAY"), None)
    if sway:
        s = np.round(np.clip(raw.read(at[sway])[:, :1], 0, 1) * 255).astype("u1")
        if s.any(): part["sway"] = np.pad(s, ((0, 0), (0, 3)))
    if "COLOR_0" in at:
        c = raw.read(at["COLOR_0"])
        if (c < .996).any(): part["colour"] = np.round(np.clip(np.pad(c, ((0, 0), (0, 4 - c.shape[1])), constant_values=1), 0, 1) * 255).astype("u1")
    known = mesh.get("extras", {}).get("targetNames", [])
    for k, t in zip(known, p.get("targets", [])):
        if k not in FACE: said.append(f"{name}: shape key {k} left out, the game only knows {', '.join(FACE)}"); continue
        d = (raw.read(t["POSITION"]) @ m[:3, :3].T).astype("<f4") if "POSITION" in t else np.zeros((n, 3), "<f4")
        if np.abs(d).max(initial=0) > 2e-5: part[k] = np.where(np.abs(d) > 1e-6, d, 0).astype("<f4")
    # equal corners once, in the order in which the triangles need them
    raws = np.concatenate([np.ascontiguousarray(v).view("u1").reshape(n, -1) for v in part.values()], 1); _, first, same = np.unique(np.ascontiguousarray(raws).view(f"V{raws.shape[1]}").ravel(), return_index=True, return_inverse=True)
    tri = same.reshape(-1)[tri]; tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 2] != tri[:, 0])]
    if not len(tri): return None
    used, turn = np.unique(tri.ravel(), return_index=True); used = used[np.argsort(turn)]; new = np.empty(len(first), int); new[used] = np.arange(len(used))
    return {k: v[first[used]] for k, v in part.items()} | {"tri": new[tri]}


# ---------------------------------------------------------------- pictures
def bleed(im):
    """Colour under what is cut away: seen from further off the graphics chip mixes it in, and black there gives every strand of hair a dark edge."""
    a = np.asarray(im).astype(np.float32); steps = [np.dstack([a[..., :3] * a[..., 3:] / 255, a[..., 3] / 255])]
    while max(steps[-1].shape[:2]) > 1:
        s = steps[-1]; s = np.pad(s, ((0, s.shape[0] % 2), (0, s.shape[1] % 2), (0, 0)), mode="edge"); steps.append((s[::2, ::2] + s[1::2, ::2] + s[::2, 1::2] + s[1::2, 1::2]) / 4)
    full = steps[-1][..., :3] / np.maximum(steps[-1][..., 3:], 1e-4)
    for s in steps[-2::-1]:
        wide = full.repeat(2, 0).repeat(2, 1)[:s.shape[0], :s.shape[1]]; part = np.minimum(s[..., 3:] * 4, 1); full = s[..., :3] / np.maximum(s[..., 3:], 1e-4) * part + wide * (1 - part)
    return Image.fromarray(np.dstack([np.clip(np.where(a[..., 3:] > 250, a[..., :3], full), 0, 255), a[..., 3]]).astype("u1"), "RGBA")

def picture(data, alpha, limit):
    """As the game needs it, and the bytes it came as if they could stay."""
    im = Image.open(io.BytesIO(data)); was = im.size, im.format, "A" in im.getbands(); im = im.convert("RGBA" if alpha else "RGB")
    if alpha: im = bleed(im)
    if max(im.size) > limit: k = limit / max(im.size); im = im.resize([max(1, round(v * k)) for v in im.size], Image.LANCZOS)
    return im, data if was == (im.size, "WEBP", alpha) else None

def webp(im, came, quality, method):
    b = io.BytesIO(); im.save(b, "WEBP", quality=quality, method=method, exact=True); b = b.getvalue()
    # a picture that comes smaller than that has lost its details already, a second time only adds to it
    return came if came and len(came) <= len(b) else b


def materials(raw, users):
    """The materials without everything the game does not draw, and what has to become of every picture."""
    out, jobs = {}, {}; big = False
    for i, names in users.items():
        src = raw.js.get("materials", [])[i]; m = json.loads(json.dumps(src)); m.setdefault("pbrMetallicRoughness", {}); who = "/".join(names)
        ext = m.pop("extensions", {}); lost = [k.rsplit("_", 1)[-1] for k in ext if k not in KEEP and k.rsplit("_", 1)[-1] in ("transmission", "clearcoat", "iridescence", "sheen", "volume", "anisotropy", "unlit")]
        if lost: said.append(f"{who}: {', '.join(lost)} left out, the game does not draw that")
        glow = ext.get("KHR_materials_emissive_strength", {}).get("emissiveStrength", 1)
        if glow > 4: said.append(f"{who}: emissive strength {glow:.3g} lowered to 4")
        if glow != 1: m["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": min(glow, 4)}}
        m.pop("extras", None); mode = m.get("alphaMode", "OPAQUE"); fine = all(re.match("m_(brows|lashes)", n) for n in names)
        if mode == "BLEND" and not fine: said.append(f"{who}: alpha BLEND became MASK, BLEND is only for brows and lashes"); m |= {"alphaMode": "MASK", "alphaCutoff": .5}
        maps = [(k, t) for k in MAPS for t in [m.get(k) or m["pbrMetallicRoughness"].get(k)] if t]; sets = set()
        for k, t in maps:
            more = t.get("extensions", {}).get("KHR_texture_transform"); sets.add((more or {}).pop("texCoord", t.get("texCoord", 0)) if more else t.get("texCoord", 0)); t.pop("texCoord", None)
            if "extensions" in t: t["extensions"] = {a: b for a, b in t["extensions"].items() if a in KEEP}
            tex = raw.js["textures"][t["index"]]; pic = tex.get("extensions", {}).get("EXT_texture_webp", {}).get("source", tex.get("source")); job = jobs.setdefault(pic, {"alpha": False, "limit": PICTURE, "quality": 84, "names": []})
            job["names"].append(f"{who} {k[:-7]}")
            if k == "baseColorTexture": job["alpha"] |= m.get("alphaMode", "OPAQUE") != "OPAQUE"
            if k == "normalTexture": job["quality"] = 92
            if k == "baseColorTexture" and not big and "m_skin" in names: big = True; job["limit"] = SKIN
            t["index"] = (pic, tex.get("sampler"))
        if len(sets) > 1: wrong.append(f"{who}: the pictures of one material lie on different UV maps ({len(sets)}), use one for all")
        out[i] = m, (sets.pop() if sets else None)
    return out, jobs


def main(src, dst):
    who = os.path.basename(dst).rsplit(".", 1)[0]; raw = Raw(src); js = raw.js; beside = os.path.join(os.path.dirname(os.path.abspath(src)), "base.glb"); base = Raw(beside) if os.path.exists(beside) else None
    if not base: said.append("no base.glb beside the raw file: not checked whether the bones are where they belong")
    order, place, up, swing = skeleton(raw, base)
    height = next((n["extras"]["height"] for r in (base, raw) if r for n in r.nodes if isinstance(n.get("extras", {}).get("height"), (int, float))), None)
    if height is None: wrong.append("nobody knows how tall the figure is: put base.glb beside the raw file or give the armature the property height (metres, crown of the skull)")

    nodes = [n for n in raw.nodes if "mesh" in n]; users, good, seen = {}, [], set()
    for n in nodes:
        name = n.get("name", "?"); parts = js["meshes"][n["mesh"]]["primitives"]
        if not re.fullmatch(r"m_\w+", name, re.A): wrong.append(f"mesh {name}: the name has to begin with m_ and may only have letters, numbers and _")
        if name in seen: wrong.append(f"two meshes are called {name}")
        seen.add(name)
        if len(parts) != 1 or "material" not in parts[0]: wrong.append(f"{name} has {len(parts) if 'material' in parts[0] else 'no'} materials, it has to be exactly one: join them in one picture or make several meshes")
        elif parts[0].get("mode", 4) != 4: wrong.append(f"{name} does not consist of triangles")
        elif "skin" not in n: wrong.append(f"{name} is not bound to the skeleton: it needs weights and the armature modifier")
        elif "NORMAL" not in parts[0]["attributes"] or "JOINTS_0" not in parts[0]["attributes"]: wrong.append(f"{name} has no normals or no weights")
        else: good.append(n); users.setdefault(parts[0]["material"], []).append(name)
    looks, jobs = materials(raw, users); meshes = {}
    if place and all(b in place for b in BONES):
        for n in good:
            c = corners(raw, n, order, looks[js["meshes"][n["mesh"]]["primitives"][0]["material"]][1])
            if c: meshes[n["name"]] = c, js["meshes"][n["mesh"]]["primitives"][0]["material"]
            else: said.append(f"{n['name']} is empty and left out")

    # the contract
    count = {k: len(c["tri"]) for k, (c, _) in meshes.items()}; total = sum(count.values())
    if total > TRIANGLES: wrong.append(f"{total:,} triangles, {TRIANGLES:,} are allowed: " + ", ".join(f"{k} {v:,}" for k, v in sorted(count.items(), key=lambda x: -x[1])))
    if len(nodes) > MESHES: wrong.append(f"{len(nodes)} meshes, {MESHES} are allowed: join what has the same kind of material")
    body = [c["pos"] for k, (c, _) in meshes.items() if not k.startswith("m_x_")]; tall = [c["pos"] for k, (c, _) in meshes.items() if not re.match("m_(x_|hair)", k)]
    if body and height:
        low, high = min(p[:, 1].min() for p in body), max((p[:, 1].max() for p in tall), default=0)
        if not height * .9 < high < height * 1.35: wrong.append(f"the figure ends at {high:.2f} m but its skull is {height:.2f} m high: wrong scale of the meshes, or the head is missing")
        elif abs(low) > SOLES: wrong.append(f"the soles are at y = {low:.3f} m, they have to stand on 0")
    if meshes:
        lids = {k for c, _ in meshes.values() for k in FACE if k in c}
        if not {"blink", "open"} <= lids: wrong.append(f"no part of the head has the shape key {' and '.join(sorted({'blink', 'open'} - lids))}")
        if set(FACE[:3]) - lids: said.append(f"the face cannot do: {', '.join(k for k in FACE[:3] if k not in lids)}")
        moved = {order[j] for c, _ in meshes.values() for j in np.unique(c["joints"][c["weights"] > 0])}
        idle = [b for b in order if b not in moved and b != "Root"]
        if idle: said.append(f"nothing hangs on {', '.join(idle)}")
    if wrong: return None

    # file
    pool = ThreadPoolExecutor(4); pics = dict(zip(jobs, pool.map(lambda k: picture(raw.view(js["images"][k]["bufferView"]), jobs[k]["alpha"], jobs[k]["limit"]), jobs)))
    def build(less, method=6):
        g = Glb(); done = dict(zip(jobs, pool.map(lambda k: webp(*pics[k], jobs[k]["quality"] - less, method), jobs))); out, prims = [], []
        ident = np.tile(np.eye(4), (len(order), 1, 1)); ident[:, 3, :3] = [-place[b] for b in order]; ibm = g.put(ident.reshape(-1, 16), "MAT4", 5126, target=None)
        which = {}
        for name, (c, mat) in meshes.items():
            at = {"POSITION": g.put(c["pos"], "VEC3", 5126), "NORMAL": g.put(c["nrm"], "VEC3", 5120, True, stride=4)}
            if "uv" in c: at["TEXCOORD_0"] = g.put(c["uv"], "VEC2", 5126)
            at |= {"JOINTS_0": g.put(c["joints"], "VEC4", 5121), "WEIGHTS_0": g.put(c["weights"], "VEC4", 5121, True)}
            if "colour" in c: at["COLOR_0"] = g.put(c["colour"], "VEC4", 5121, True)
            if "sway" in c: at["_SWAY"] = g.put(c["sway"], "SCALAR", 5121, True, stride=4)
            wide = len(c["pos"]) > 65535; pr = {"attributes": at, "indices": g.put(c["tri"].reshape(-1), "SCALAR", 5125 if wide else 5123, target=34963), "material": which.setdefault(mat, len(which))}; me = {"name": name[2:], "primitives": [pr]}
            forms = [k for k in FACE if k in c]
            if forms: pr["targets"] = [{"POSITION": g.few(c[k])} for k in forms]; me["extras"] = {"targetNames": forms}
            prims.append(me)
        textures, samplers, images, where = [], [], [], {}
        for pic, b in done.items(): where[pic] = len(images); images.append({"bufferView": g.view(b), "mimeType": "image/webp"})
        for mat in which:
            m = json.loads(json.dumps(looks[mat][0]))
            for t in [m.get(k) or m["pbrMetallicRoughness"].get(k) for k in MAPS]:
                if not t: continue
                pic, sampler = t["index"]; kind = js["samplers"][sampler] if sampler is not None else {}
                if kind not in samplers: samplers.append(kind)
                tex = {"sampler": samplers.index(kind), "extensions": {"EXT_texture_webp": {"source": where[pic]}}}
                if tex not in textures: textures.append(tex)
                t["index"] = textures.index(tex)
            out.append(m)
        bones = [{"name": b, "translation": (place[b] - (place[up[b]] if b != "Root" else 0)).tolist()} | ({"extras": {"swing": swing[b]}} if b in swing else {}) for b in order]
        for b in order[1:]: bones[order.index(up[b])].setdefault("children", []).append(order.index(b))
        every = bones + [{"name": "m_" + me["name"], "mesh": i, "skin": 0} for i, me in enumerate(prims)]
        every.append({"name": who, "children": [0, *range(len(order), len(every))], "extras": {"height": float(height)}})
        need = ["KHR_mesh_quantization"] + ["EXT_texture_webp"] * bool(images); extra = [k for k in KEEP if k in json.dumps(out)]
        doc = {"asset": {"version": "2.0", "generator": "political-kombat heroes/pack.py"}, "extensionsUsed": need + extra, "extensionsRequired": need, "scene": 0, "scenes": [{"nodes": [len(every) - 1]}], "nodes": every, "meshes": prims,
               "skins": [{"joints": list(range(len(order))), "skeleton": 0, "inverseBindMatrices": ibm}], "materials": out, "accessors": g.acc, "bufferViews": g.views, "buffers": [{"byteLength": (len(g.bin) + 3) // 4 * 4}]}
        if images: doc |= {"textures": textures, "samplers": samplers, "images": images}
        jb = json.dumps(doc, separators=(",", ":")).encode(); jb += b" " * (-len(jb) % 4); bb = bytes(g.bin) + b"\0" * (-len(g.bin) % 4)
        return struct.pack("<III", 0x46546C67, 2, 28 + len(jb) + len(bb)) + struct.pack("<II", len(jb), 0x4E4F534A) + jb + struct.pack("<II", len(bb), 0x004E4942) + bb, done

    room = BYTES - 5.5 * total  # the coarser levels and the measures come to it, see finish.mjs
    less, (file, done) = 0, build(0)
    if len(file) > room:
        # the best quality that fits; the search packs the pictures the quick way, which needs about a tenth more room than the thorough one
        low, less = 0, 24
        while less - low > 2:
            mid = (low + less) // 2
            if len(build(mid, 2)[0]) <= room: less = mid
            else: low = mid
        file, done = build(less)
        while len(file) > room and less < 24: less += 1; file, done = build(less)
    if len(file) > room: wrong.append(f"{len(file) / 1e6:.2f} MB, {room / 1e6:.2f} are allowed before the coarser levels are added; the pictures: " + ", ".join(f"{', '.join(jobs[k]['names'])} {len(b) // 1024} KB" for k, b in sorted(done.items(), key=lambda x: -len(x[1]))[:8])); return None
    if less: said.append(f"pictures {less} steps below the usual quality, so that the file keeps to its size")
    for i, (m, _) in looks.items():
        p = m["pbrMetallicRoughness"]; t = p.get("metallicRoughnessTexture"); px = np.asarray(pics[t["index"][0]][0])[::4, ::4, :3].reshape(-1, 3) / 255 if t else np.ones((1, 3))
        metal, rough = px[:, 2] * p.get("metallicFactor", 1), px[:, 1] * p.get("roughnessFactor", 1)
        if (metal > .6).mean() > .02 and not .18 <= (r := float(np.median(rough[metal > .6]))) <= .5: said.append(f"{'/'.join(users[i])}: metal with a roughness of {r:.2f}, it should be between 0.18 and 0.5 or it turns black at night")
    os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
    with open(dst, "wb") as fh: fh.write(file)
    print(f"{who}: {height:.2f} m, {len(meshes)} meshes, {total:,} triangles, {sum(len(c['pos']) for c, _ in meshes.values()):,} corners, {len(order)} bones, {len(file) / 1e6:.2f} MB")
    for name, (c, mat) in meshes.items(): print(f"  {name:14s} {count[name]:6,} triangles {len(c['pos']):6,} corners  {looks[mat][0].get('alphaMode', '').lower():5s} {' '.join(k for k in FACE if k in c)}{' sway' if 'sway' in c else ''}")
    for k, b in done.items(): print(f"  picture {pics[k][0].width}x{pics[k][0].height} {len(b) // 1024:4d} KB  {', '.join(jobs[k]['names'])}")
    return True


if __name__ == "__main__":
    if len(sys.argv) != 3: sys.exit(__doc__)
    fine = main(*sys.argv[1:])
    for s in said: print("note:", s)
    for w in wrong: print("WRONG:", w)
    if not fine: sys.exit("nothing written")
    print("next: npm run assets:figures --", os.path.basename(sys.argv[2])[:-4])
