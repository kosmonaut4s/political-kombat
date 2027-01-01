"""
Step 1 of 2 for what is fixed to the houses: doors, lamps, machines, chimneys (step 2: parts.mjs).

    python -I tools/houses/parts.py <raw> <work> [name ...]

Every model is looked at from a few sides, and what is seen there is painted anew onto one sheet: so each field has as many pixels for a metre as it needs, and no seams.
<raw> holds the files as they were downloaded (mint/*.glb, ph/<name>/<name>.gltf, acg/Door002/*.jpg), see ASSET_REGISTER.md. <work> gets one file with triangles for each part and the two sheets:
  look.webp   colour; alpha: below 0.1 a hole, 0.3 to 1 how much it shines by itself
  skin.webp   green minus grey and red minus grey: how the surface leans, grey: how smooth it is; alpha: where the house has a colour of its own
"""
import io, json, math, os, struct, sys, site
sys.path.append(site.getusersitepackages())
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

RAW, WORK, ONLY = sys.argv[1], sys.argv[2], sys.argv[3:]
SIZE, HIGH = 2048, 1600; GAP = 6
# the sides from which a part is looked at: along the picture, up, and towards the eye
VIEWS = {'z': ((1, 0, 0), (0, 1, 0), (0, 0, 1)), 'x': ((0, 0, -1), (0, 1, 0), (1, 0, 0)), 'X': ((0, 0, 1), (0, 1, 0), (-1, 0, 0)), 'y': ((1, 0, 0), (0, 0, -1), (0, 1, 0)), 'Z': ((-1, 0, 0), (0, 1, 0), (0, 0, -1))}
WARM = (1.0, 0.74, 0.42)
FONT = 'node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff'

def glb(path):
    b = open(path, 'rb').read()
    if path.endswith('.gltf'):
        j, here = json.loads(b), os.path.dirname(path)
        bins = [open(os.path.join(here, x['uri']), 'rb').read() for x in j['buffers']]
        return j, bins, lambda i: Image.open(os.path.join(here, j['images'][i]['uri']))
    n = struct.unpack('<I', b[12:16])[0]; j, bins = json.loads(b[20:20 + n]), [b[28 + n:]]
    def image(i): v = j['bufferViews'][j['images'][i]['bufferView']]; o = v.get('byteOffset', 0); return Image.open(io.BytesIO(bins[0][o:o + v['byteLength']]))
    return j, bins, image

def numbers(j, bins, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; kind = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: '<u1', 5122: '<i2', 5120: '<i1'}[a['componentType']]
    size = np.dtype(kind).itemsize * wide; step = v.get('byteStride') or size; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); raw = np.frombuffer(bins[v['buffer']], np.uint8, step * (a['count'] - 1) + size, o)
    out = np.lib.stride_tricks.as_strided(raw, (a['count'], size), (step, 1)).copy().view(kind).astype(np.float64)
    return out / {'<u2': 65535, '<u1': 255, '<i2': 32767, '<i1': 127}.get(kind, 1) if a.get('normalized') else out

def turn(q):
    x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])

def read(path, only=None, place=None):
    """Corners of all triangles: place, normal, picture; and for each triangle its pictures. `place` may put the pieces of a kit elsewhere: name -> list of (turn, move)."""
    j, bins, image = glb(path); P, N, U, M, mats = [], [], [], [], []
    def pick(t): x = j['textures'][t['index']]; return x.get('source', x.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))
    for m in j['materials']:
        p = m.get('pbrMetallicRoughness', {}); get = lambda t, mode='RGB': np.asarray(image(pick(t)).convert(mode), np.float32) / 255 if t else None
        mats.append({'c': get(p.get('baseColorTexture')), 'f': p.get('baseColorFactor', [1, 1, 1, 1]), 'mr': get(p.get('metallicRoughnessTexture')), 'n': get(m.get('normalTexture'))})
    for n in j['nodes']:
        if 'mesh' not in n or (only and not any(n['name'] == o or n['name'].startswith(o + '.') for o in only)): continue
        for how in (place or {}).get(n['name'], [None]):
            r, t = (turn(n.get('rotation', (0, 0, 0, 1))), np.array(n.get('translation', (0, 0, 0)))) if how is None else (np.array(how[0], float), np.array(how[1], float))
            for p in j['meshes'][n['mesh']]['primitives']:
                i = numbers(j, bins, p['indices']).astype(int).ravel(); a = p['attributes']
                P.append((numbers(j, bins, a['POSITION']) @ r.T + t)[i]); N.append((numbers(j, bins, a['NORMAL']) @ r.T)[i]); U.append(numbers(j, bins, a['TEXCOORD_0'])[i]); M.append(np.full(len(i) // 3, p.get('material', 0)))
    return np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(M), mats

def sample(t, u, v):
    h, w = t.shape[:2]; x, y = (u % 1) * w - .5, (v % 1) * h - .5; x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    g = lambda a, b: t[np.clip(b, 0, h - 1), np.clip(a, 0, w - 1)]
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy

def blur(a, r):
    for axis in (0, 1):
        k = np.cumsum(np.pad(a, [(r + 1, r) if x == axis else (0, 0) for x in range(2)], mode='edge'), axis=axis)
        a = (np.take(k, range(2 * r + 1, k.shape[axis]), axis) - np.take(k, range(0, k.shape[axis] - 2 * r - 1), axis)) / (2 * r + 1)
    return a

def bake(P, N, U, M, mats, view, box, per):
    """What is seen from one side: colour, lean, smoothness, and how near it is; twice as fine as it is needed. box: the lowest and highest corner of the part."""
    R = np.array(VIEWS[view], float); q = P @ R.T; n = N @ R.T; lo, hi = np.minimum(*(box @ R.T)), np.maximum(*(box @ R.T)); W, H = (max(8, int(round((hi[k] - lo[k]) * per))) * 2 for k in (0, 1)); s = np.array([W / (hi[0] - lo[0]), H / (hi[1] - lo[1])])
    near = np.full((H, W), -1e9); rgb = np.zeros((H, W, 3)); lean = np.zeros((H, W, 3)); lean[..., 2] = 1; smooth = np.zeros((H, W)); x = (q[:, 0] - lo[0]) * s[0]; y = (hi[1] - q[:, 1]) * s[1]
    for t in range(len(P) // 3):
        a, b, c = t * 3, t * 3 + 1, t * 3 + 2; d = (x[b] - x[a]) * (y[c] - y[a]) - (x[c] - x[a]) * (y[b] - y[a])
        if d >= -1e-9: continue  # it looks away
        x0, x1, y0, y1 = max(0, int(min(x[a], x[b], x[c]) - .5)), min(W, int(max(x[a], x[b], x[c]) + 1.5)), max(0, int(min(y[a], y[b], y[c]) - .5)), min(H, int(max(y[a], y[b], y[c]) + 1.5))
        if x1 <= x0 or y1 <= y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); w1 = ((gx - x[a]) * (y[c] - y[a]) - (x[c] - x[a]) * (gy - y[a])) / d; w2 = ((x[b] - x[a]) * (gy - y[a]) - (gx - x[a]) * (y[b] - y[a])) / d; w0 = 1 - w1 - w2
        z = w0 * q[a, 2] + w1 * q[b, 2] + w2 * q[c, 2]; ok = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6) & (z > near[y0:y1, x0:x1])
        if not ok.any(): continue
        k = np.nonzero(ok); w = np.stack([w0[k], w1[k], w2[k]], 1); at = (k[0] + y0, k[1] + x0); m = mats[M[t]]; uv = w @ U[[a, b, c]]; nn = w @ n[[a, b, c]]; nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9
        near[at] = z[k]; rgb[at] = (sample(m['c'], uv[:, 0], uv[:, 1]) if m['c'] is not None else 1) * np.array(m['f'][:3])
        if m['n'] is not None:
            e1, e2, u1, u2 = q[b] - q[a], q[c] - q[a], U[b] - U[a], U[c] - U[a]; r = u1[0] * u2[1] - u2[0] * u1[1]
            if abs(r) > 1e-12:
                tan, bit = (e1 * u2[1] - e2 * u1[1]) / r, (e2 * u1[0] - e1 * u2[0]) / r; tn = sample(m['n'], uv[:, 0], uv[:, 1]) * 2 - 1
                tt = tan - nn * (nn @ tan)[:, None]; tt /= np.linalg.norm(tt, axis=1, keepdims=True) + 1e-12; bb = np.cross(nn, tt); bb *= np.sign(bb @ bit)[:, None]
                # in the file green grows against v, which here runs down
                nn = tt * tn[:, :1] - bb * tn[:, 1:2] + nn * np.maximum(tn[:, 2:], .05); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9
        lean[at] = nn
        if m['mr'] is not None: o = sample(m['mr'], uv[:, 0], uv[:, 1]); smooth[at] = (1 - o[:, 1]) * (.55 + .45 * o[:, 2])
    return near, rgb, lean, smooth, (lo, hi)

def grown(mask, *layers, steps=24):
    """What lies beside the part takes the colour of its edge, so that smaller copies of the sheet do not fade there."""
    mask = mask.copy()
    for _ in range(steps):
        if mask.all(): break
        new = np.zeros_like(mask); all_ = [np.zeros_like(l) for l in layers]; n = np.zeros(mask.shape)
        for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
            m = np.roll(mask, (dy, dx), (0, 1)); m[0 if dy > 0 else slice(0, 0)] = False; n += m
            for s, l in zip(all_, layers): r = np.roll(l, (dy, dx), (0, 1)); s += r * (m[..., None] if l.ndim == 3 else m)
        new = (n > 0) & ~mask
        for s, l in zip(all_, layers): l[new] = (s / np.maximum(n, 1)[..., None] if l.ndim == 3 else s / np.maximum(n, 1))[new]
        mask |= new
    return layers

lum = lambda c: c @ np.array([.3, .59, .11])
def hue(c): m, n = c.max(-1), c.min(-1); return (m - n) / np.maximum(m, 1e-3)

# ---- what is special about each picture. It gets colour (0..1 as in the file), smoothness, place (x along, y up, from 0 to 1) and how many metres it lies behind what is in front of it, and gives back colour, light, hole, paint
def plain(c, s, x, y, z): return c, 0 * x, 0 * x, 0 * x
def painted(c, s, x, y, z): return np.repeat(np.clip(lum(c)[..., None] * .8 / max(1e-3, np.median(lum(c))), 0, 1), 3, -1), 0 * x, 0 * x, 1 + 0 * x
def front_door(c, s, x, y, z):
    blue = np.clip((c[..., 2] - c[..., 0] - .06) * 9, 0, 1); l = lum(c); g = np.clip(.52 * (l / (blur(l * blue, 36) / np.maximum(blur(blue, 36), .02) + 1e-3)) ** .85, 0, 1)[..., None]  # the picture has a gleam in it that is not there at night
    c = c * (1 - blue[..., None]) + g * blue[..., None]
    # the panes of the fan above the door are white in the picture: what is flat and bright between the rays
    fan = (y > .78) & (y < .94) & (np.hypot((x - .5) * 1.02, (y - .785) * 1.9) < .33) & (lum(c) < .86) & (lum(c) > .5)
    return np.where(fan[..., None], np.array(WARM), c), fan * .55, 0 * x, blue
def gate(c, s, x, y, z):
    pane = np.clip((lum(c) - .42) * 6, 0, 1) * (y > .5) * (c[..., 0] - c[..., 2] < .55); red = np.clip((.4 - lum(c)) * 8, 0, 1) * np.clip((c[..., 0] - c[..., 2]) * 12, 0, 1); g = np.clip(lum(c) * 3.6, 0, 1)[..., None]
    c = c * (1 - red[..., None]) + g * red[..., None]; return c * (1 - pane[..., None]) + np.array(WARM) * pane[..., None], pane * .6, 0 * x, red
SMOOTH = [None]
def panes(bars):
    """Doors of glass: the panes are holes through which the hall or the shop behind is seen, the frame takes the colour of the house."""
    def f(c, s, x, y, z): SMOOTH[0] = s; h, t = bars(c, x, y, z); l = lum(c); m = np.median(l); g = np.clip(l * .95 if m > .5 else np.clip(.5 + (l - np.median(l[~h])) * .8, .4, .66), 0, 1)[..., None]; gold = np.clip((c[..., 0] - c[..., 2] - .18) * 8, 0, 1); return c * gold[..., None] + np.repeat(g, 3, -1) * (1 - gold[..., None]), 0 * x, h, (1 - gold) * t
    return f
def leds(strength, low=.35):
    def f(c, s, x, y, z): v = c.max(-1); on = np.clip((hue(c) - .35) * 4, 0, 1) * np.clip((v - low) * 3, 0, 1); white = np.clip((c.min(-1) - .8) * 6, 0, 1) * (v > .95); on = np.clip(on + white * .6, 0, 1); return c, on * strength, 0 * x, 0 * x
    return f
def bell(c, s, x, y, z): on = np.clip((c[..., 2] - .5) * 4, 0, 1) * (np.hypot((x - .5) * .92, (y - .47) * 1.9) < .42); return c, on * .8, 0 * x, 0 * x
def lamp(c, s, x, y, z): on = np.clip((lum(c) - .3) * 4, 0, 1); return np.where(on[..., None] > .5, np.array(WARM), c), on, 0 * x, 0 * x
def lantern(c, s, x, y, z): on = ((lum(c) < .09) & (y > .5) & (y < .84) & (s > .47)) * 1.0; return np.where(on[..., None] > .5, np.array(WARM), c * 1.6), on * 1.0, 0 * x, 0 * x
def wood_stone(c, s, x, y, z): wood = np.clip((.5 - lum(c)) * 9, 0, 1) * np.clip(hue(c) * 4 - .8, 0, 1); g = np.clip(lum(c) * 2.3, 0, 1)[..., None]; return c * (1 - wood[..., None]) + g * wood[..., None], 0 * x, 0 * x, wood

def castle(c, s, x, y, z): return np.clip(c * 1.25, 0, 1), 0 * x, 0 * x, 0 * x

# ---- the parts: where the file is, what is taken of it, how wide, high and deep it is in metres, from where it is looked at, pixels for a metre, triangles near and far, and its picture
MINT = lambda n: f'mint/{n}.glb'; PH = lambda n: f'ph/{n}/{n}.gltf'; I3 = np.eye(3); UP90 = [[1, 0, 0], [0, 0, 1], [0, -1, 0]]  # z becomes up
PARTS = {
    # doors: the middle of the foot is 0, they stand before the wall
    'portal': dict(file='acg', size=(2.9, 3.52, .42), views='z', per=170, tris=(1500, 260), look=wood_stone),
    'front': dict(file=MINT('front-door'), size=(1.5, 2.8, .32), views='z', per=200, tris=(1100, 200), look=front_door),
    'gate': dict(file=MINT('wooden-double-door'), size=(2.7, 3.2, .3), views='z', per=160, tris=(1100, 200), look=gate),
    'oak': dict(file=PH('large_castle_door'), size=(2.1, 3.1, .24), views='z', per=170, tris=(900, 160), look=castle),
    'glass': dict(file=MINT('french-doors'), size=(1.55, 2.62, .2), views='z', per=200, tris=(1400, 220), look=panes),
    'slide': dict(file=MINT('sliding-glass-door'), size=(2.5, 2.66, .13), views='z', per=150, tris=(700, 140), look=panes),
    'shutter': dict(file=MINT('rolling-shutter-door'), size=(2.7, 3.0, .42), views='z', per=120, tris=(600, 120), look=painted),
    # beside and above them
    'bell': dict(file=MINT('video-doorbell'), size=(.17, .35, .035), views='z', per=520, tris=(120, 24), look=bell),
    'lantern': dict(file=MINT('victorian-wall-street-lamp'), size=(.36, 1.0, .5), views='zx', per=230, tris=(900, 150), look=lantern),
    'lamp': dict(file=PH('industrial_wall_lamp'), size=(.28, .42, .16), views='z', per=330, tris=(360, 60), look=lamp),
    'eye': dict(file=MINT('sci-fi-security-camera'), size=(.24, .37, .42), views='zxy', per=230, tris=(420, 80), look=leds(1)),
    'power': dict(file=PH('exterior_aircon_unit'), only=['exterior_aircon_unit'], size=(.9, .93, .42), views='zxy', per=230, tris=(900, 120), look=plain),
    'lion': dict(file=PH('lion_head'), size=(.5, .68, .3), views='z', per=300, tris=(700, 90), look=plain),
    # on the roofs: they stand around their middle
    'stack': dict(file=MINT('brick-chimney'), size=(.95, 2.55, 1.0), views='zxy', stands=True, per=90, tris=(420, 60), look=plain),
    'dish': dict(file=MINT('satellite-dish-antenna'), size=(1.1, 1.16, .75), views='zZ', stands=True, per=150, tris=(620, 80), look=plain),
    'mast': dict(file=MINT('cell-phone-tower'), size=(1.9, 6.2, 1.9), views='zx', stands=True, per=62, tris=(2200, 260), look=plain),
    'solar': dict(file=MINT('solar-panel'), size=(1.3, 1.85, 1.4), views='zZ', stands=True, per=150, tris=(420, 60), look=plain),
    'core': dict(file=MINT('sci-fi-reactor-core'), size=(1.9, 1.85, 1.9), views='zxy', stands=True, per=110, tris=(1100, 140), look=leds(.9, .3)),
    'rack': dict(file=MINT('sci-fi-server-rack'), size=(.95, 2.1, .95), views='zxy', stands=True, per=110, tris=(700, 90), look=leds(.9, .4)),
    'vent': dict(file=PH('modular_airduct_circular_01'), only=['modular_airduct_circular_smooth_double', 'modular_airduct_circular_fan'], place={'modular_airduct_circular_smooth_double': [(UP90, (0, 0, 0))], 'modular_airduct_circular_fan': [(UP90, (0, .43, 0))]}, size=(.72, .8, .72), views='zxy', stands=True, per=130, tris=(560, 70), look=plain),
    'flowers': dict(file='flowers', size=(1.1, .62, .42), views='zxy', per=190, tris=(1300, 120), look=plain),
}
# the railing of a balcony: a leaf of a wrought iron gate up to its second bar, with the rings from further up between the two bars; twice in front, once at each side, and a handrail. What is drawn are flat pieces with holes
PARTS['rail'] = dict(file='rail', size=(2.6, 1.0, 1.05), views='zx', per=200, tris=(64, 64), look=plain)
# what is drawn here: 64 plates with the number of a house, and boxes for letters with their bells
PARTS['plate'] = dict(file='drawn', size=(.34, .34, .07), views='z', per=1130, tris=(10, 10))
PARTS['post'] = dict(file='drawn', size=(1.0, .78, .16), views='z', per=230, tris=(10, 10))
PARTS['glass']['look'] = panes(lambda c, x, y, z: ((SMOOTH[0] > .275) & (SMOOTH[0] < .5) & (hue(c) < .14) & (abs(x - .5) < .36) & (y > .07) & (y < .97) & (abs(x - .5) > .045), 1))
PARTS['slide']['look'] = panes(lambda c, x, y, z: ((lum(c) > .42) & (abs(x - .5) < .46) & (y > .05) & (y < .96), 1))

def block(a, b):
    """The triangles of a box, seen from outside."""
    a, b = np.array(a, float), np.array(b, float); P, N = [], []
    for k in range(3):
        for s in (0, 1):
            u, v = (k + 1) % 3, (k + 2) % 3; c = np.tile(b if s else a, (4, 1)); c[:, u] = np.array([a[u], b[u], b[u], a[u]]); c[:, v] = np.array([a[v], a[v], b[v], b[v]]); c = c if s else c[::-1]; n = np.zeros(3); n[k] = 2 * s - 1; P.append(c[[0, 1, 2, 0, 2, 3]]); N.append(np.tile(n, (6, 1)))
    return np.concatenate(P), np.concatenate(N)

def sheet_of(w, h, d, r=.05):
    """The flat pieces of a railing: its front, both sides seen from both sides, and the handrail as boxes."""
    x, z = w / 2 - r / 2, d - r / 2; quad = lambda a, b, c, e: np.array([a, b, c, a, c, e], float); side = [quad((s * x, 0, z), (s * x, 0, 0), (s * x, h - r, 0), (s * x, h - r, z)) for s in (1, -1)]
    return np.concatenate([quad((-x, 0, z), (x, 0, z), (x, h - r, z), (-x, h - r, z)), *side, *(q[::-1] for q in side), *(block(a, b)[0] for a, b in (((-w / 2, h - r, d - r), (w / 2, h, d)), ((w / 2 - r, h - r, 0), (w / 2, h, d - r)), ((-w / 2, h - r, 0), (-w / 2 + r, h, d - r))))])

def load(name, p):
    if p['file'] == 'acg':  # a picture with heights becomes a shape
        get = lambda k, mode='RGB': np.asarray(Image.open(f'{RAW}/acg/Door002/Door002_2K-JPG_{k}.jpg').convert(mode), np.float32) / 255
        x0, x1, y0, y1 = .125, .915, .0, .965; h = blur(get('Displacement', 'L'), 3); nx, ny = 200, 240
        X, Y = np.meshgrid(np.linspace(0, 1, nx), np.linspace(0, 1, ny)); u, v = x0 + X * (x1 - x0), y0 + Y * (y1 - y0); z = h[np.clip((v * 2048).astype(int), 0, 2047), np.clip((u * 2048).astype(int), 0, 2047)]
        rim = (X < 1e-6) | (X > 1 - 1e-6) | (Y < 1e-6); z = np.where(rim, -.1, z); pos = np.stack([X, 1 - Y, z], -1).reshape(-1, 3); uv = np.stack([u, v], -1).reshape(-1, 2)
        i = (np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)).ravel(); t = np.stack([i, i + nx, i + 1, i + 1, i + nx, i + nx + 1], 1).ravel()
        mr = np.zeros((2048, 2048, 3), np.float32); mr[..., 1] = get('Roughness', 'L'); mr[..., 2] = get('Metalness', 'L')
        return pos[t], np.tile([0., 0, 1], (len(t), 1)), uv[t], np.zeros(len(t) // 3, int), [{'c': get('Color'), 'f': [1, 1, 1, 1], 'mr': mr, 'n': get('NormalGL')}]
    if p['file'] == 'rail':
        P, N, U, M, mats = read(f'{RAW}/' + MINT('cast-iron-double-gate')); key = np.unique(np.round(P, 4), axis=0, return_inverse=True)[1].reshape(-1, 3)
        # which triangles hang together
        _, piece = connected_components(coo_matrix((np.ones(len(key) * 2), (np.r_[key[:, 0], key[:, 1]], np.r_[key[:, 1], key[:, 2]])), shape=(key.max() + 1,) * 2), directed=False); piece = np.repeat(piece[key[:, 0]], 3)
        lo, hi = (np.stack([f(P[:, k], piece, np.arange(piece.max() + 1)) for k in range(3)], 1)[piece] for f in (ndi.minimum, ndi.maximum)); foot, top = .05, 1.07
        ring = (lo[:, 1] > 1.8) & (hi[:, 1] < 2.02) & (hi[:, 0] - lo[:, 0] < .2); ring &= hi[:, 0] - lo[:, 0] > .08; keep = (hi[:, 0] < 0) & (lo[:, 0] < -.07) & (lo[:, 0] > -1.45) & ((lo[:, 1] < .95) | ring); P = P - np.where(ring, .917, 0)[:, None] * [0, 1, 0]; P = P + [.039, 0, 0]; P[:, 1] = np.clip(P[:, 1], foot, top) - foot
        leaf = [v[keep] for v in (P, N, U, np.repeat(M, 3))]; post = (hi - lo)[keep][:, 0] > .034; post &= hi[keep][:, 1] > 2; L, h, out = -leaf[0][:, 0].min(), top - foot, []
        flip = np.arange(len(leaf[0])).reshape(-1, 3)[:, ::-1].ravel()
        for turn_, ids, mirror in ((I3, slice(None), 1), (I3, flip, -1), (np.array([[0, 0, 0], [0, 1, 0], [-.75, 0, 0]]), np.nonzero(~post)[0], 1)):
            p_, n_, u_, m_ = (v[ids] for v in leaf); p_ = p_ * [mirror, 1, 1]; n_ = n_ * [mirror, 1, 1]
            if turn_ is not I3: p_ = np.stack([L - .022 + p_[:, 2] * .2, p_[:, 1], (p_[:, 0] + L) * -.77], 1); n_ = np.stack([n_[:, 2], n_[:, 1], -n_[:, 0]], 1)
            out.append((p_, n_, u_, m_))
        # the handrail, in the colour of a post
        c = leaf[2][post][:3].mean(0) if post.any() else leaf[2][:3].mean(0); y0, y1 = h, h + .05
        for a, b in (((-.011, 0, -.01), (.011, h, .01)), ((-L, y0, -.045), (L, y1, .03)), ((L - .05, y0, -1.1), (L, y1, .03)), ((-L, y0, -1.1), (-L + .05, y1, .03))): q, n = block(a, b); out.append((q, n, np.tile(c, (len(q), 1)), np.zeros(len(q), int)))
        P, N, U, M = (np.concatenate(v) for v in zip(*out)); return P, N, U, M.reshape(-1, 3)[:, 0], mats
    if p['file'] == 'flowers':  # three plants in a box
        a, b = read(f'{RAW}/' + MINT('wooden-window-box-planter')), read(f'{RAW}/' + MINT('potted-red-geranium')); P, N, U, M, mats = a; out = [[P], [N], [U], [M]]
        for dx, s, r in ((-.6, .42, .4), (0, .46, 2.2), (.58, .4, 4.1)):
            q, n, u, m, more = b; keep = q.reshape(-1, 3, 3)[:, :, 1].mean(1) > -.12; k = np.repeat(keep, 3); c, d = math.cos(r), math.sin(r); R = np.array([[c, 0, d], [0, 1, 0], [-d, 0, c]])
            for l, v in zip(out, (q[k] @ R.T * s + [dx, .22, .02], n[k] @ R.T, u[k], m[keep] + len(mats))): l.append(v)
        return *(np.concatenate(l) for l in out), mats + b[4]
    return read(f"{RAW}/{p['file']}", p.get('only'), p.get('place'))

def drawn(name, p):
    w, h, d = p['size']; W, H = (int(round(v * p['per'])) for v in (w, h)); X, Y = np.meshgrid((np.arange(W) + .5) / W, 1 - (np.arange(H) + .5) / H); rng = np.random.default_rng(3)
    if name == 'plate':  # eight rows of eight; each part shows one of them
        im = Image.new('L', (W * 2, H * 2), 0); c = ImageDraw.Draw(im); cell = W * 2 / 8; f = ImageFont.truetype(FONT, int(cell * .78))
        for i in range(64): c.text(((i % 8 + .5) * cell, (i // 8 + .5) * cell), str(i + 1), 255, f, 'mm')
        ink = np.asarray(im.resize((W, H), Image.LANCZOS), float) / 255; u, v = X * 8 % 1, Y * 8 % 1; e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); rim = e < .07
        rgb = np.where(rim[..., None], .16, np.array((1, .95, .84)) * (1 - ink[..., None] * .96)); glow = np.where(rim, 0, 1 - ink) * .5; lean = np.zeros((H, W, 3)); lean[..., 2] = 1; img = [rgb, lean, np.where(rim, .5, .3), 0 * X, glow, 0 * X]
    else:  # four boxes side by side in three rows, above them what one rings and speaks at
        high = np.zeros((H, W)); rgb = np.ones((H, W, 3)) * .58; glow = 0 * X; x, y = X * w, Y * h
        for i in range(4):
            for k in range(3):
                x0, y0 = .035 + i * .235, .03 + k * .185; a, b = (x - x0) / .22, (y - y0) / .17; on = (a > 0) & (a < 1) & (b > 0) & (b < 1); high[on] = .006; rgb[on] = .5 + .1 * rng.random()
                slot = (abs(a - .5) < .38) & (abs(b - .78) < .11); high[slot] = .011; rgb[slot] = .68; gap = (abs(a - .5) < .38) & (abs(b - .655) < .018); high[gap] = 0; rgb[gap] = .05
                name_ = (abs(a - .3) < .2) & (abs(b - .42) < .08); rgb[name_] = (.9, .88, .8); ink = name_ & (abs(b - .42) < .03) & (abs(a - .3) < .08 + .1 * rng.random()); rgb[ink] = .2; lock = np.hypot((a - .84) * .22, (b - .42) * .17) < .011; high[lock] = .01; rgb[lock] = .78
        for i in range(12):
            a, b = x - (.09 + (i % 6) * .1), y - (.625 + (i // 6) * .075); on = (abs(a) < .034) & (abs(b) < .014); rgb[on] = (1, .93, .8); glow[on] = .55; push = np.hypot(a - .046, b) < .0095; high[push] = .006; rgb[push] = .8
        for i in range(5): hole = (abs(y - (.625 + i * .018)) < .004) & (abs(x - .77) < .06); rgb[hole] = .06; high[hole] = 0
        eye = np.hypot(x - .9, y - .665) < .028; rgb[eye] = .03; ring = abs(np.hypot(x - .9, y - .665) - .033) < .004; rgb[ring] = (.35, .8, 1); glow[ring] = .9
        high = blur(high, 1); gy, gx = np.gradient(high, 1 / p['per']); lean = np.stack([-gx, gy, np.ones_like(gx)], -1); lean /= np.linalg.norm(lean, axis=-1, keepdims=True); streak = blur(np.repeat(rng.random((H, 1)), W, 1) + .0, 0); rgb = rgb * (.94 + .12 * streak[..., None]); img = [rgb, lean, .55 + 0 * X, 0 * X, glow, 0 * X]
    c = np.array([[-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0]]); f = c + [0, 0, d]; quads = [(f[0], f[1], f[2], f[3]), (c[3], f[3], f[2], c[2]), (c[0], c[1], f[1], f[0]), (c[0], f[0], f[3], c[3]), (f[1], c[1], c[2], f[2])]
    P = np.array([q[i] for q in quads for i in (0, 1, 2, 0, 2, 3)]); return P, P * 0, [dict(view='z', lo=[-w / 2, 0], hi=[w / 2, h], img=img)]

def part(name, p):
    if p['file'] == 'drawn': return drawn(name, p)
    P, N, U, M, mats = load(name, p); lo, hi = P.min(0), P.max(0); s = np.array(p['size']) / (hi - lo); wall = not p.get('stands')
    P = (P - [(lo[0] + hi[0]) / 2, lo[1], lo[2] if wall else (lo[2] + hi[2]) / 2]) * s; N = N / s; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    box = np.array([P.min(0), P.max(0)]); fields = []
    for v in p['views']:
        near, rgb, lean, smooth, (a, b) = bake(P, N, U, M, mats, v, box, p['per']); there = near > -1e8
        # what lies deep between other things gets less light
        z = np.where(there, near, a[2]); px = p['per'] * 2; shade = np.ones_like(z)
        for r, k in ((.025, 9), (.08, 3.2)): shade *= np.clip(1 - k * np.maximum(0, blur(z, max(1, int(r * px))) - z), .45, 1)
        H, W = z.shape; X, Y = np.meshgrid((np.arange(W) + .5) / W, 1 - (np.arange(H) + .5) / H); rgb, glow, hole, paint = p['look'](np.clip(rgb, 0, 1), smooth, X, Y, ndi.maximum_filter(z, int(.05 * px) | 1) - z); rgb = rgb * shade[..., None] ** (1 - .8 * glow[..., None])
        # holes only where they are larger than a few pixels
        hole = blur(hole.astype(float), 2) > .5 if name != 'rail' else ndi.binary_erosion(~there, iterations=1)  # wire is thinner than that
        if p['look'].__qualname__.startswith('panes'):  # panes are rectangles, whatever the picture says
            marks, _ = ndi.label(hole); clear = np.zeros_like(hole)
            for k, (r, q) in enumerate(ndi.find_objects(marks)):
                own = marks[r, q] == k + 1; i, j = np.nonzero(own.mean(1) > .5)[0], np.nonzero(own.mean(0) > .5)[0]
                if own.sum() > 60 and len(i) and len(j): clear[r.start + i[0]:r.start + i[-1] + 1, q.start + j[0]:q.start + j[-1] + 1] = True
            hole = clear
        rgb, lean, smooth, paint, glow = grown(there, rgb, lean, smooth, paint * 1.0, glow * 1.0)
        half = lambda t: (t[::2, ::2] + t[1::2, ::2] + t[::2, 1::2] + t[1::2, 1::2]) / 4; fields.append(dict(view=v, lo=a[:2].tolist(), hi=b[:2].tolist(), img=[half(np.asarray(t, float)) for t in (rgb, lean, smooth, paint, glow, hole)]))
    return (P, N, fields) if name != 'rail' else (sheet_of(*p['size']), N, fields)

def main():
    os.makedirs(f'{WORK}/teile', exist_ok=True); made = {}
    for name, p in PARTS.items():
        keep = f'{WORK}/teile/{name}.npz'
        if (ONLY and name not in ONLY) and os.path.exists(keep) or not ONLY and os.path.exists(keep): made[name] = np.load(keep, allow_pickle=True)['a'].item(); continue
        P, N, fields = part(name, p); made[name] = {'P': P, 'N': N, 'fields': fields}; np.savez_compressed(keep, a=np.array(made[name], dtype=object)); print(name, len(P) // 3, [f['img'][0].shape[:2] for f in fields], flush=True)
    # the largest first, in rows
    rows, x, y, high = [], GAP, GAP, 0; all_ = sorted(((n, f) for n, m in made.items() for f in m['fields']), key=lambda t: -t[1]['img'][0].shape[0]); look, skin = np.zeros((HIGH, SIZE, 4)), np.zeros((HIGH, SIZE, 4)); look[..., 3] = .3; skin[..., :3] = .5
    for name, f in all_:
        h, w = f['img'][0].shape[:2]
        if x + w + GAP > SIZE: x, y, high = GAP, y + high + 2 * GAP, 0
        if y + h + GAP > HIGH: raise SystemExit(f'the sheet is full at {name}: {y + h}')
        rgb, lean, smooth, paint, glow, hole = f['img']; pad = lambda t: np.pad(t, [(GAP, GAP), (GAP, GAP)] + [(0, 0)] * (t.ndim - 2), mode='edge'); at = np.s_[y - GAP:y + h + GAP, x - GAP:x + w + GAP]
        look[at] = np.concatenate([pad(rgb), pad((1 - hole) * (.3 + .7 * np.clip(glow, 0, 1)))[..., None]], -1)
        g = pad(np.clip(smooth, 0, 1)) * .5 + .25; l = pad(lean); skin[at] = np.concatenate([np.stack([g + l[..., 1] * .25, g, g + l[..., 0] * .25], -1), pad(np.clip(paint, 0, 1))[..., None]], -1)
        f['at'] = [x / SIZE, y / HIGH, (x + w) / SIZE, (y + h) / HIGH]; x += w + 2 * GAP; high = max(high, h)
    print('sheet filled to', y + high, 'of', HIGH)
    out = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA'); a, b = out(look), out(skin); a.save(f'{WORK}/look.png'); b.save(f'{WORK}/skin.png')
    os.makedirs('public/assets/houses', exist_ok=True); a.save('public/assets/houses/parts.webp', quality=88, method=6, exact=True); b.save('public/assets/houses/parts-skin.webp', quality=86, method=6, exact=True)
    info = []
    for name, m in made.items():
        m['P'].astype('<f4').tofile(f'{WORK}/teile/{name}.pos'); p = PARTS[name]; info.append(dict(name=name, tris=p['tris'], wall=not p.get('stands'), fields=[dict(view=f['view'], lo=f['lo'], hi=f['hi'], at=f['at']) for f in m['fields']]))
    json.dump(info, open(f'{WORK}/parts.json', 'w'))
main()
