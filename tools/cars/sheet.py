"""
Step 1 of 2: the pictures of the six bodies on one sheet of three by two fields, and small pictures of what stands at the kerb for build.mjs.

  python tools/cars/sheet.py <raw> <work>

What is painted gets the colour of each car in the game: there the sheet is grey and half see-through. Everything else is solid.
"""
import io, json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image

raw, work = Path(sys.argv[1]), Path(sys.argv[2])
SIZE, STRIP = 1024, 32
# the order is that of FIELD in build.mjs
BODIES = ['autonomous-robotaxi-pod', 'retro-futuristic-hover-car', 'futuristic-flying-car', 'electric-delivery-van', 'futuristic-police-car', 'double-decker-bus']
KERB = ['electric-kick-scooter', 'electric-bike', 'cyberpunk-motorcycle']


def read(name):
    b = (raw / f'{name}.glb').read_bytes(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); data = b[28 + n:]
    tex = next(m['pbrMetallicRoughness']['baseColorTexture'] for m in j['materials'] if 'baseColorTexture' in m.get('pbrMetallicRoughness', {}))
    v = j['bufferViews'][j['images'][j['textures'][tex['index']]['source']]['bufferView']]; at = v.get('byteOffset', 0)
    return j, Image.open(io.BytesIO(data[at:at + v['byteLength']])).convert('RGB')


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def paint(name, c):
    """How much of a pixel is paint, and how bright the paint is there."""
    r, g, b = c[..., 0], c[..., 1], c[..., 2]; light = c.mean(-1); grey = 1 - step(0.1, 0.2, c.max(-1) - c.min(-1))
    if name == BODIES[0]: return step(0.62, 0.78, light) * grey, light / 0.88
    if name == BODIES[1]: return step(0.1, 0.25, g - r), g / 0.62
    if name == BODIES[2]: return step(0.4, 0.55, light) * grey, light / 0.66
    if name == BODIES[3]: return step(0.12, 0.28, b - r), b / 0.8
    if name == BODIES[5]: return step(0.22, 0.38, r - b) * step(0.7, 0.85, r) * (1 - step(0.62, 0.72, g)), r / 0.92
    return np.zeros_like(light), light


sheet = Image.new('RGBA', (3 * SIZE, 2 * SIZE))
for i, name in enumerate(BODIES):
    j, im = read(name); c = np.asarray(im.resize((SIZE, SIZE - STRIP), Image.LANCZOS)).astype(np.float32) / 255
    m, light = paint(name, c); m = m[..., None]; c = c * (1 - m) + np.clip(light, 0, 1)[..., None] * m
    at = (i % 3 * SIZE, i // 3 * SIZE)
    sheet.paste(Image.fromarray((np.concatenate([c, 1 - m / 2], -1) * 255 + 0.5).astype(np.uint8), 'RGBA'), at)
    # what has only a colour and no picture gets a field of the strip below
    plain = [x['pbrMetallicRoughness']['baseColorFactor'] for x in j['materials'] if 'baseColorTexture' not in x.get('pbrMetallicRoughness', {})]
    for k, f in enumerate(sorted({tuple(p[:3]) for p in plain})):
        srgb = tuple(int(255 * (12.92 * v if v < 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055) + 0.5) for v in f)
        sheet.paste((*srgb, 255), (at[0] + k * 64, at[1] + SIZE - STRIP, at[0] + k * 64 + 64, at[1] + SIZE))
out = Path(__file__).parents[2] / 'public/assets/cars/cars.webp'
sheet.save(out, quality=84, alpha_quality=90, method=6, exact=True); print(out.name, out.stat().st_size)
for name in KERB: (work / f'{name}.rgb').write_bytes(read(name)[1].resize((512, 512), Image.LANCZOS).tobytes())
