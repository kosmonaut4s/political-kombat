"""
Step 1 of 2: the pictures of the nine bodies on one sheet of three by three fields, and small pictures of what stands at the kerb for build.mjs.

  python tools/cars/sheet.py <raw> <work>          cars.webp
  python tools/cars/sheet.py <raw> <work> rides    rides.webp: one row for the tram and the boats

What is painted gets the colour of each car in the game: there the sheet is grey and half see-through. Everything else is solid.
"""
import io, json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image

raw, work = Path(sys.argv[1]), Path(sys.argv[2])
SIZE, STRIP = 1024, 32
WHAT = sys.argv[3] if len(sys.argv) > 3 else 'cars'
# the order is that of FIELD in build.mjs
BODIES = ['autonomous-robotaxi-pod', 'retro-futuristic-hover-car', 'futuristic-flying-car', 'electric-delivery-van', 'futuristic-police-car', 'double-decker-bus', 'pappe', 'besen', 'stimme']
KERB = ['electric-kick-scooter', 'electric-bike', 'cyberpunk-motorcycle', 'schwebe']
if WHAT == 'rides': BODIES, KERB = ['tram', 'water-taxi-boat', 'police-patrol-boat'], []
ROWS = len(BODIES) // 3
# fields of the pictures, out of 2048, that are changed: windows with somebody at home, and what looks like an emblem, a flag or a brand
PANES = [(270, 140, 675, 405), (1040, 210, 1445, 490), (1385, 1590, 1610, 2030)]
GONE = [(790, 415, 915, 535), (1670, 900, 1800, 1035), (1936, 1270, 2048, 1435), (1950, 1590, 2048, 1870)]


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
    if name == 'tram': return step(0.6, 0.72, light) * step(0.02, 0.06, r - b) * (1 - step(0.25, 0.35, r - b)), light / 0.8
    if name == 'water-taxi-boat': return step(0.18, 0.35, r - b), r / 0.88
    if name == 'police-patrol-boat': return step(0.12, 0.28, b - r), b / 0.88
    if name == BODIES[0]: return step(0.62, 0.78, light) * grey, light / 0.88
    if name == BODIES[1]: return step(0.1, 0.25, g - r), g / 0.62
    if name == BODIES[2]: return step(0.4, 0.55, light) * grey, light / 0.66
    if name == BODIES[3]: return step(0.12, 0.28, b - r), b / 0.8
    if name == BODIES[5]: return step(0.22, 0.38, r - b) * step(0.7, 0.85, r) * (1 - step(0.62, 0.72, g)), r / 0.92
    if name in BODIES[6:]: return step(0.06, 0.18, g - np.maximum(r, b)), g / 0.8
    return np.zeros_like(light), light


def change(name, c):
    h, w = c.shape[:2]; cut = lambda q: (slice(int(q[1] / 2048 * h), int(q[3] / 2048 * h)), slice(int(q[0] / 2048 * w), int(q[2] / 2048 * w)))
    if name == 'water-taxi-boat':
        for q in PANES:
            p = c[cut(q)]; light = p.mean(-1); m = (step(0.25, 0.4, light) * step(0.0, 0.03, p[..., 2] - p[..., 0]))[..., None]; c[cut(q)] = p * (1 - m) + m * np.array([1, 0.66, 0.33]) * np.clip(light / 0.8, 0.5, 1)[..., None]
    if name == 'police-patrol-boat':
        for q in GONE:
            y, x = cut(q); t = np.linspace(0, 1, x.stop - x.start)[None, :, None]
            c[y, x] = c[y, x.start - 2][:, None] * (1 - t) + c[y, x.stop + 2][:, None] * t if q[0] < 1900 else [0.09, 0.1, 0.12]
        red = c[..., 0] > np.maximum(c[..., 1], 0.75 * c[..., 2]) + 0.12; c[red] = [0.09, 0.1, 0.12]
    if name == 'tram':
        # green tin turns grey: the city is colourful enough
        m = step(0.05, 0.12, c[..., 1] - c[..., 0])[..., None]; c[:] = c * (1 - m) + m * c.mean(-1, keepdims=True) * 0.5
    return c


sheet = Image.new('RGBA', (3 * SIZE, ROWS * SIZE))
for i, name in enumerate(BODIES):
    j, im = read(name); c = np.asarray(im.resize((SIZE, SIZE - STRIP), Image.LANCZOS)).astype(np.float32) / 255; was = c.copy(); c = change(name, c)
    m, light = paint(name, was if name == 'water-taxi-boat' else c); m = m[..., None]; c = c * (1 - m) + np.clip(light, 0, 1)[..., None] * m
    at = (i % 3 * SIZE, i // 3 * SIZE)
    sheet.paste(Image.fromarray((np.concatenate([c, 1 - m / 2], -1) * 255 + 0.5).astype(np.uint8), 'RGBA'), at)
    # what has only a colour and no picture gets a field of the strip below
    plain = [x['pbrMetallicRoughness']['baseColorFactor'] for x in j['materials'] if 'baseColorTexture' not in x.get('pbrMetallicRoughness', {})]
    for k, f in enumerate(sorted({tuple(p[:3]) for p in plain})):
        srgb = tuple(int(255 * (12.92 * v if v < 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055) + 0.5) for v in f)
        sheet.paste((*srgb, 255), (at[0] + k * 64, at[1] + SIZE - STRIP, at[0] + k * 64 + 64, at[1] + SIZE))
out = Path(__file__).parents[2] / 'public/assets/cars' / f'{WHAT}.webp'
sheet.save(out, quality=84, alpha_quality=90, method=6, exact=True); print(out.name, out.stat().st_size)
for name in KERB:
    c = np.asarray(read(name)[1].resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255
    if name == 'schwebe': m = step(0.06, 0.18, c[..., 1] - np.maximum(c[..., 0], c[..., 2]))[..., None]; c = c * (1 - m) + m * np.array([0.6, 0.13, 0.42]) * c[..., 1:2] / 0.8
    (work / f'{name}.rgb').write_bytes((np.clip(c, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes())
