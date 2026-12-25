"""Measures the mean tone and the roughness of the old hands and of the face of every figure, for `hands` in src/game/characters/roster.ts.

Usage: tone.py   (SCULPT_WORK: needs <id>_mesh2.npz and <id>_parts.npz of every figure, see ../sculpt/README.md)   ->   tones.json
"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
from PIL import Image
from paths import ROOT, work
from lib import WORK, raster

def linear(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def inside(U, F): return cv2.erode((raster(U, F, 1024, 1024)[0] >= 0).astype(np.uint8), np.ones((5, 5))) > 0
if __name__ == '__main__':
    out = {}
    for n in sorted(f[:-10] for f in os.listdir(WORK) if re.fullmatch(r'[a-z]+_mesh2\.npz', f)):
        m, skin = np.load(f'{WORK}/{n}_mesh2.npz'), np.load(f'{WORK}/{n}_parts.npz')['skin']; T = f'{ROOT}/public/assets/textures/sculpt_{n}_'
        c = np.asarray(Image.open(T + 'c.webp').convert('RGB').resize((1024, 1024), Image.LANCZOS)) / 255; k = np.asarray(Image.open(T + 'm.webp').convert('RGB'))
        # the skin of the face: what belongs to the skin of the body and lies high
        F, src = m['body_F'], m['body_src']; face = skin[src[F]].all(1); up = m['V'][src[F]][:, :, 1].mean(1); face &= up > np.quantile(up[face], 0.35); r = {}
        for key, where in (('hand', inside(m['hand_U'], m['hand_l_F'])), ('face', inside(m['body_U'], F[face]))):
            r[key] = dict(tone=[round(float(x), 4) for x in np.median(linear(c[where]), 0)], rough=round(float(np.median(k[..., 1][where]) / 255), 3))
        out[n] = r; print(n, r)
    json.dump(out, open(work('tones.json'), 'w'))
