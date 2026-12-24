"""Step 1: unpack a raw sculpt, weld its vertices and repair the texture borders.

The source textures have no padding around their islands, so every seam would show the white background.
Usage: SCULPT_WORK=<dir> python3 -I prep.py <raw.glb> <id>
"""
import io, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from scipy import ndimage
from lib import WORK, cover, read_glb

Image.MAX_IMAGE_PIXELS = None
src, name = sys.argv[1:3]
os.makedirs(WORK, exist_ok=True)
j, acc, img = read_glb(src)
p = j["meshes"][0]["primitives"][0]
P, N, U, I = (acc(p["attributes"]["POSITION"]), acc(p["attributes"]["NORMAL"]), acc(p["attributes"]["TEXCOORD_0"]), acc(p["indices"]).reshape(-1, 3).astype(np.int64))
m = j["materials"][0]
tex = lambda t: j["textures"][t["index"]]["source"]
which = {"color": tex(m["pbrMetallicRoughness"]["baseColorTexture"]), "rough": tex(m["pbrMetallicRoughness"]["metallicRoughnessTexture"]), "normal": tex(m["normalTexture"])}
_, first, inv = np.unique(np.round(P * 1e6).astype(np.int64), axis=0, return_index=True, return_inverse=True)
inv = inv.ravel()
np.savez(f"{WORK}/{name}_mesh.npz", P=P, N=N, U=U, I=I, V=P[first], W=inv, F=inv[I])
for k, i in which.items():
    a = np.asarray(Image.open(io.BytesIO(img(i))).convert("RGB"))
    h, w = a.shape[:2]
    # texels next to a border already contain background, so they are replaced as well
    ok = ndimage.binary_erosion(cover(U.astype(np.float64), I, h, w), np.ones((3, 3)), iterations=1 if h < 4096 else 2)
    idx = ndimage.distance_transform_edt(~ok, return_distances=False, return_indices=True)
    np.save(f"{WORK}/{name}_{k}.npy", a[idx[0], idx[1]])
    print(name, k, a.shape, f"island area {ok.mean():.2f}")
