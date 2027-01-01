"""The pictures of the working robots: python -I tools/workers/pictures.py <dir with mint-...> <out dir> [drones]

<trade>.webp    colour
<trade>-n.webp  red and green: relief; blue: how rough it is, above the middle for metal
What is written or printed on a model goes: none of it is ours. It is filled up from its surroundings.
"""
import io, json, site, struct, sys
sys.path.append(site.getusersitepackages())
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT, *WHICH = sys.argv[1:]
# trade: model, side of the picture, boxes in metres of the model (low, high, and the axis and sign the surface looks along) that are cleaned
TRADES = {
    'sweep': ('street-sweeper-truck', 1024, []),
    'lamp': ('warehouse-picking-robot', 1024, [((-0.4, -0.79, -0.02), (0.4, -0.68, 0.19)), ((-0.14, -0.72, 0.4), (0.02, -0.64, 0.46)), ((-0.2, 0.165, 0.0), (0.2, 0.225, 0.22)), ((-0.06, -0.27, -0.1), (0.06, -0.15, 0.3))]),
    'vote': ('security-patrol-robot', 1024, [((-0.36, -0.5, 0.2), (0.36, -0.42, 0.45))]),
    'office': ('service-robot', 1024, []),
    'demo': ('white-humanoid-robot', 1024, []),
    'horn': ('megaphone', 512, []),
}
# those of tools/drones/build.mjs; the one of the press has the picture of the one that films, and a camera
if WHICH == ['drones']:
    TRADES = {'film': ('quadcopter-drone', 1024, []), 'tv': ('professional-video-camera', 1024, []), 'parcel': ('package-delivery-drone', 1024, []), 'box': ('open-cardboard-box', 512, []), 'pad': ('sci-fi-teleporter-pad', 1024, []), 'desk': ('sci-fi-computer-terminal', 1024, []), 'spark': ('sci-fi-hover-drone', 512, []),
              **{'gift-' + k: (f, 512, []) for k, f in {'crown': 'jeweled-gold-crown', 'shredder': 'office-paper-shredder', 'pig': 'pink-ceramic-piggy-bank', 'typer': 'retro-typewriter', 'vane': 'garden-weather-vane', 'chair': 'executive-leather-office-chair', 'stamp': 'wooden-rubber-stamp', 'roll': 'toilet-paper-roll', 'duck': 'rubber-duck', 'cone': 'orange-traffic-cone', 'folder': 'accordion-file-folder', 'bulb': 'incandescent-light-bulb'}.items()}}

def read(name):
    b = open(f'{SRC}/mint-{name}/{name}.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); data = b[28 + n:]
    def view(i): v = j['bufferViews'][i]; o = v.get('byteOffset', 0); return data[o:o + v['byteLength']]
    def get(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; kind = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]; wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; size = np.dtype(kind).itemsize * wide; step = v.get('byteStride', size); o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        raw = np.frombuffer(data, 'u1', offset=o, count=step * (a['count'] - 1) + size); rows = np.stack([raw[i * step:i * step + size] for i in range(a['count'])]) if step != size else raw.reshape(-1, size); return np.frombuffer(rows.tobytes(), kind).reshape(-1, wide)
    def pic(t):
        t = j['textures'][t['index']]; i = t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source')); return Image.open(io.BytesIO(view(j['images'][i]['bufferView']))).convert('RGB')
    p = j['meshes'][0]['primitives'][0]; m = j['materials'][p['material']]; f = m['pbrMetallicRoughness']
    return get(p['attributes']['POSITION']), get(p['attributes']['TEXCOORD_0']), get(p['indices']).reshape(-1, 3).astype(int), pic(f['baseColorTexture']), pic(f['metallicRoughnessTexture']), pic(m['normalTexture']), f

def spots(at, uv, tris, size, boxes):
    """Which points of the picture lie inside one of the boxes."""
    hit = np.zeros((size, size), bool)
    for lo, hi in boxes:
        P = at[tris]; near = np.all(P.max(1) >= lo, 1) & np.all(P.min(1) <= hi, 1)
        for t in tris[near]:
            q = uv[t] * size; x0, y0 = np.floor(q.min(0) - 1).astype(int); x1, y1 = np.ceil(q.max(0) + 1).astype(int); xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, size)), np.arange(max(y0, 0), min(y1, size)))
            if not xs.size: continue
            (ax, ay), (bx, by), (cx, cy) = q; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(d) < 1e-9: continue
            a = ((by - cy) * (xs + .5 - cx) + (cx - bx) * (ys + .5 - cy)) / d; b = ((cy - ay) * (xs + .5 - cx) + (ax - cx) * (ys + .5 - cy)) / d; c = 1 - a - b; w = np.stack([a, b, c], -1); inside = np.all(w > -0.08, -1); place = w @ at[t]
            ok = inside & np.all(place >= lo, -1) & np.all(place <= hi, -1); hit[ys[ok], xs[ok]] = True
    return hit

def fill(px, hit):
    """From the edges inwards, and soft."""
    px = px.astype(float).copy(); known = ~hit; px[hit] = 0
    while not known.all():
        s = np.zeros_like(px); n = np.zeros(known.shape)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                k = np.roll(known, (dy, dx), (0, 1)); s += np.roll(px, (dy, dx), (0, 1)) * k[..., None]; n += k
        new = ~known & (n > 0); px[new] = s[new] / n[new][:, None]; known |= new
    soft = np.asarray(Image.fromarray(px.clip(0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(7))).astype(float); px[hit] = soft[hit]; return px

for name, (file, size, boxes) in TRADES.items():
    at, uv, tris, color, orm, relief, f = read(file); full = color.width; orm = orm.resize((full, full)); relief = relief.resize((full, full)); hit = spots(at, uv, tris, full, boxes)
    c, o, n = (np.asarray(i).astype(float) for i in (color, orm, relief))
    if hit.any(): c, n = fill(c, hit), fill(n, hit)
    half = lambda a: np.asarray(Image.fromarray(a.clip(0, 255).astype('u1')).resize((size, size), Image.LANCZOS)).astype(float)
    c, o, n = half(c), half(o), half(n); rough = np.clip(o[..., 1] * f.get('roughnessFactor', 1), 0, 255) / 255; metal = o[..., 2] * f.get('metallicFactor', 1) > 127
    fine = np.stack([n[..., 0], n[..., 1], np.where(metal, 146 + 109 * rough, 109 * rough)], -1)
    Image.fromarray(c.clip(0, 255).astype('u1')).save(f'{OUT}/{name}.webp', quality=84, method=6); Image.fromarray(fine.clip(0, 255).astype('u1')).save(f'{OUT}/{name}-n.webp', quality=86, method=6)
    print(name, size, 'cleaned', int(hit.sum()), 'metal', round(float(metal.mean()), 3), 'rough', round(float(rough.mean()), 2), 'mean', c.mean((0, 1)).round())
