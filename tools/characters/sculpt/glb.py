"""Shared by the steps that patch the finished figures of the game: reads a GLB of export.py and writes it back with other corners, triangles or bones."""
import json, os, struct
import numpy as np

TYPE = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}; WIDE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


class Glb:
    def __init__(s, path):
        raw = open(path, "rb").read(); size = struct.unpack_from("<I", raw, 12)[0]; s.js = json.loads(raw[20:20 + size]); data = raw[28 + size:]
        s.views = [data[v["byteOffset"]:v["byteOffset"] + v["byteLength"]] for v in s.js["bufferViews"]]; s.size = len(raw)
    def read(s, i):
        a = s.js["accessors"][i]; v = s.js["bufferViews"][a["bufferView"]]; t = np.dtype(TYPE[a["componentType"]]); n = v.get("byteStride", 0) // t.itemsize or WIDE[a["type"]]
        return np.frombuffer(s.views[a["bufferView"]], t).reshape(a["count"], n)
    def body(s):
        """the body with all its clothes, without eyes and glasses"""
        return s.js['meshes'][next(n['mesh'] for n in s.js['nodes'] if n.get('name') == 'm_body')]['primitives'][0]
    def put(s, i, a):
        """another content for an accessor that has a view of its own"""
        acc = s.js["accessors"][i]; s.views[acc["bufferView"]] = a.tobytes(); acc["count"] = len(a)
        if "min" in acc: acc["min"], acc["max"] = a.min(0).tolist(), a.max(0).tolist()
    def sway(s, at, n):
        """how much each of the n corners lags behind in motion; None if nothing does. Most files name only the corners that do"""
        if '_SWAY' not in at: return None
        a = s.js['accessors'][at['_SWAY']]
        if 'sparse' not in a: return s.read(at['_SWAY'])[:, 0].astype(float)
        p = a['sparse']; i = np.frombuffer(s.views[p['indices']['bufferView']], '<u2').astype(int); out = np.zeros(n)
        out[i] = np.frombuffer(s.views[p['values']['bufferView']], 'u1').reshape(len(i), -1)[:, 0]; return out
    def put_sway(s, at, y):
        a = s.js['accessors'][at['_SWAY']]; y = y.round().astype('u1')
        if 'sparse' not in a: v = np.zeros((len(y), s.read(at['_SWAY']).shape[1]), 'u1'); v[:, 0] = y; s.put(at['_SWAY'], v); return
        i = np.nonzero(y)[0]; p = a['sparse']; v = np.zeros((len(i), len(s.views[p['values']['bufferView']]) // p['count']), 'u1'); v[:, 0] = y[i]; p['count'] = len(i)
        s.views[p['indices']['bufferView']] = i.astype('<u2').tobytes(); s.views[p['values']['bufferView']] = v.tobytes(); a['count'] = len(y)
    def lengthen(s, i, src):
        """further corners at the end of an accessor that names only those that differ from nothing, each like the corner in `src`"""
        a = s.js['accessors'][i]; n = a['count']; a['count'] = n + len(src)
        if 'sparse' not in a: z = s.read(i); s.put(i, np.concatenate([z[:n], z[src]])); return
        p = a['sparse']; k, v = p['indices']['bufferView'], p['values']['bufferView']; ix = np.frombuffer(s.views[k], TYPE[p['indices']['componentType']]); val = np.frombuffer(s.views[v], 'u1').reshape(len(ix), -1)
        at = np.full(n, -1); at[ix.astype(int)] = np.arange(len(ix)); m = np.nonzero(at[src] >= 0)[0]; p['count'] = len(ix) + len(m)
        s.views[k] = np.concatenate([ix, (m + n).astype(ix.dtype)]).tobytes(); s.views[v] = np.concatenate([val, val[at[src[m]]]]).tobytes()
    def put_corners(s, at, P, N, U, J, W):
        """places, normals, texture coordinates, bones and their shares (out of 255)"""
        old = s.read(at['NORMAL']); n = np.zeros((len(P), old.shape[1]), old.dtype); n[:, :3] = np.round(np.clip(N, -1, 1) * 127); s.put(at['POSITION'], P.astype('<f4'))
        s.put(at['NORMAL'], n); s.put(at['TEXCOORD_0'], np.round(np.clip(U, 0, 1) * 65535).astype('<u2')); s.put(at['JOINTS_0'], J.astype('u1')); s.put(at['WEIGHTS_0'], W.astype('u1'))
    def joints(s): return [s.js["nodes"][j]["name"] for j in s.js["skins"][0]["joints"]]
    def save(s, out):
        buf = bytearray()
        for v, b in zip(s.js["bufferViews"], s.views):
            while len(buf) % 4: buf.append(0)
            v["byteOffset"], v["byteLength"] = len(buf), len(b); buf += b
        while len(buf) % 4: buf.append(0)
        s.js["buffers"][0]["byteLength"] = len(buf); jb = json.dumps(s.js, separators=(",", ":")).encode(); jb += b" " * (-len(jb) % 4)
        with open(out, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(jb) + len(buf)) + struct.pack("<II", len(jb), 0x4E4F534A) + jb + struct.pack("<II", len(buf), 0x004E4942) + bytes(buf))
        return 28 + len(jb) + len(buf)


def bind(g):
    """matrices of the bones in the pose the figure was modelled in"""
    m = g.read(g.js["skins"][0]["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); return {n: np.linalg.inv(x) for n, x in zip(g.joints(), m)}


def which(ids, folder):
    """`all` or names with commas between them"""
    return sorted(f[:-4] for f in os.listdir(folder) if f.endswith('.glb') and f != 'hands.glb') if ids == 'all' else ids.split(',')
