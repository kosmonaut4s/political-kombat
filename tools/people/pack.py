"""
Step 3 of 3: one picture and one file for everybody.

  python -I tools/people/pack.py <raw> <work> [m1 f1 ...]

Reads what take.py and thin.mjs have left in <work> and the pictures of the original, writes public/assets/people/<id>.glb.
"""
import glob, io, json, os, site, struct, sys
sys.path.append(site.getusersitepackages())  # python -I leaves it out
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'public', 'assets', 'people')
RAW, WORK, *IDS = sys.argv[1:]
WIDE, HIGH = 1536, 1024
# the same places as SPOT in take.py
SPOT = {'body': (0, 0, 1024, 1024), 'head': (1024, 0, 512, 512), 'opacity': (1024, 512, 512, 512), 'helmet': (1024, 512, 512, 512)}
HELMET = (226, 178, 40)  # its picture was not among the files; a plain hard hat needs none
MARK = {'m6': (1068, 1018, 1150, 1062)}  # the name of a maker on the chest: left, top, right, bottom in the original of 2048; painted over in the black of its strip
CAST = {'m1': 'Male_Adult_07', 'f1': 'Female_Adult_09', 'm2': 'Business_Male_03', 'f2': 'Female_Adult_04', 'm3': 'Male_Adult_04', 'f3': 'Female_Adult_15', 'm4': 'Male_Adult_18',
        'f4': 'Business_Female_01', 'm5': 'Male_Adult_03', 'f5': 'Female_Adult_07', 'm6': 'Male_Adult_17', 'f6': 'Female_Adult_14', 'm7': 'Construction_Male_07',
        'm8': 'Male_Adult_01', 'f7': 'Female_Adult_01', 'm9': 'Male_Adult_06', 'f8': 'Female_Adult_05', 'm10': 'Male_Adult_10', 'f9': 'Female_Adult_12', 'm11': 'Male_Adult_13', 'f10': 'Female_Party_01', 'm12': 'Male_Adult_20', 'm13': 'Gardener_Male_01'}

def spread(color, sure):
    """fills what no triangle shows with the colours next to it, so that no dark edge comes in when the picture is shrunk far away"""
    if min(color.shape[:2]) <= 2: return np.where(sure[..., None] > 0, color, (color * sure[..., None]).sum((0, 1)) / max(sure.sum(), 1e-6))
    h, w = color.shape[:2]; half = lambda a: a.reshape(h // 2, 2, w // 2, 2, -1).mean((1, 3)); s = half(sure[..., None])
    small = spread(half(color * sure[..., None]) / np.maximum(s, 1e-6), np.minimum(s[..., 0] * 4, 1) * (s[..., 0] > 1e-3))
    big = np.stack([np.asarray(Image.fromarray(small[..., i].astype(np.float32)).resize((w, h), Image.BILINEAR)) for i in range(3)], -1)
    return color * sure[..., None] + big * (1 - sure[..., None])

def picture(who, uv, tris):
    color, alpha = np.zeros((HIGH, WIDE, 3), np.float32), np.full((HIGH, WIDE), 255, np.float32)
    for part, (left, top, w, h) in SPOT.items():
        spot = np.s_[top:top + h, left:left + w]; file = glob.glob(f'{RAW}/{CAST[who]}/*_{part}_color.tga')
        if file:
            im = Image.open(file[0])
            if part == 'body' and who in MARK: l, t, r, b = MARK[who]; whole = np.array(im); box = whole[t:b, l:r].astype(int); box[(box.min(2) > 26) & (np.ptp(box, axis=2) < 40)] = (21, 21, 22); whole[t:b, l:r] = box; im = Image.fromarray(whole)
            a = np.asarray(im.convert('RGBA').resize((w, h), Image.LANCZOS), np.float32) if im.mode != 'RGBA' else np.asarray(im.resize((w, h), Image.BOX), np.float32)
            color[spot] = a[..., :3]; alpha[spot] = a[..., 3]
        elif part == 'helmet' and who == 'm7': color[spot] = HELMET
    seen = Image.new('L', (WIDE, HIGH)); draw = ImageDraw.Draw(seen)
    for t in uv[tris] * (WIDE, HIGH): draw.polygon([tuple(p) for p in t], fill=255, outline=255)
    sure = np.asarray(seen, np.float32) / 255; hair = np.s_[512:, 1024:]
    sure[hair] *= np.clip(alpha[hair] / 255, 0, 1) ** 2
    out = np.dstack([np.clip(spread(color, sure), 0, 255), alpha]).round().astype(np.uint8); file = io.BytesIO()
    Image.fromarray(out if (alpha < 255).any() else out[..., :3]).save(file, 'WEBP', quality=88, alpha_quality=80, method=6, exact=True)
    return file.getvalue()

def pack(who):
    info = json.load(open(f'{WORK}/{who}.json')); read = lambda name, kind, n: np.fromfile(f'{WORK}/{who}.{name}', kind).reshape(-1, n)
    corners, joints, weights, near, far = read('corners.f32', '<f4', 8), read('joints.u8', 'u1', 4), read('weights.f32', '<f4', 4), read('near.u32', '<u4', 3), read('far.u32', '<u4', 3)
    used, back = np.unique(near, return_inverse=True); near = back.reshape(-1, 3); far = np.searchsorted(used, far); corners, joints, weights = corners[used], joints[used], weights[used]
    whole = np.round(weights * 255).astype(int); whole[:, 0] += 255 - whole.sum(1)  # the first one is the largest
    normal = np.round(corners[:, 3:6] / np.linalg.norm(corners[:, 3:6], axis=1, keepdims=True) * 127).astype('i1')
    turn, place, parent = np.array(info['turn']), np.array(info['place']), info['parent']
    pose = np.tile(np.eye(4), (len(parent), 1, 1)); pose[:, :3, :3] = turn; pose[:, :3, 3] = place
    blob, views, access = bytearray(), [], []
    def view(data, **more):
        blob.extend(b'\0' * (-len(blob) % 4)); views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **more}); blob.extend(data); return len(views) - 1
    def accessor(a, kind, of, target=None, **more):
        access.append({'bufferView': view(a.tobytes(), **({'target': target} if target else {}), **({'byteStride': 4} if a.dtype.itemsize == 1 else {})), 'componentType': kind, 'count': len(a) if of != 'SCALAR' else a.size, 'type': of, **more}); return len(access) - 1
    at = corners[:, :3].astype('<f4')
    attributes = {
        'POSITION': accessor(at, 5126, 'VEC3', 34962, min=at.min(0).tolist(), max=at.max(0).tolist()),
        'NORMAL': accessor(np.pad(normal, ((0, 0), (0, 1))), 5120, 'VEC3', 34962, normalized=True),
        'TEXCOORD_0': accessor(np.round(np.clip(corners[:, 6:], 0, 1) * 65535).astype('<u2'), 5123, 'VEC2', 34962, normalized=True),
        'JOINTS_0': accessor(joints, 5121, 'VEC4', 34962), 'WEIGHTS_0': accessor(whole.astype('u1'), 5121, 'VEC4', 34962, normalized=True)}
    mesh = lambda name, tris: {'name': name, 'primitives': [{'attributes': attributes, 'indices': accessor(tris.astype('<u2'), 5123, 'SCALAR', 34963), 'material': 0}]}
    meshes = [mesh('near', near), mesh('far', far)]
    inverse = accessor(np.linalg.inv(pose).transpose(0, 2, 1).astype('<f4'), 5126, 'MAT4')
    nodes = [{'name': who, 'children': [1, 2, 3]}, {'name': 'near', 'mesh': 0, 'skin': 0}, {'name': 'far', 'mesh': 1, 'skin': 0}]; FIRST = len(nodes)
    for b, (name, p) in enumerate(zip(info['bones'], parent)):
        local = np.linalg.inv(pose[p]) @ pose[b] if p >= 0 else pose[b]; below = [FIRST + c for c, q in enumerate(parent) if q == b]
        nodes.append({'name': 'Bip01 ' + name, 'translation': local[:3, 3].tolist(), 'rotation': quaternion(local[:3, :3]), **({'children': below} if below else {})})
    webp = picture(who, corners[:, 6:], near)
    doc = {'asset': {'version': '2.0', 'generator': 'tools/people', 'copyright': 'Microsoft Rocketbox, (c) 2020 Microsoft, MIT licence'}, 'extensionsUsed': ['EXT_texture_webp', 'KHR_mesh_quantization'], 'extensionsRequired': ['EXT_texture_webp', 'KHR_mesh_quantization'],
           'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes, 'meshes': meshes, 'skins': [{'inverseBindMatrices': inverse, 'joints': [FIRST + b for b in range(len(parent))], 'skeleton': FIRST}],
           'materials': [{'name': who, 'alphaMode': 'MASK', 'alphaCutoff': 0.5, 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.9}}],
           'textures': [{'extensions': {'EXT_texture_webp': {'source': 0}}}], 'images': [{'mimeType': 'image/webp', 'bufferView': view(webp)}], 'accessors': access, 'bufferViews': views, 'buffers': [{'byteLength': 0}]}
    blob.extend(b'\0' * (-len(blob) % 4)); doc['buffers'][0]['byteLength'] = len(blob); text = json.dumps(doc, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
    os.makedirs(OUT, exist_ok=True)
    with open(f'{OUT}/{who}.glb', 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    print(who, CAST[who], 'near', len(near), 'far', len(far), 'corners', len(corners), 'picture', len(webp) // 1000, 'kB, file', os.path.getsize(f'{OUT}/{who}.glb') // 1000, 'kB')

def quaternion(m):
    """x, y, z, w of a rotation"""
    k = np.array([[m[0, 0] - m[1, 1] - m[2, 2], 0, 0, 0], [m[0, 1] + m[1, 0], m[1, 1] - m[0, 0] - m[2, 2], 0, 0], [m[0, 2] + m[2, 0], m[1, 2] + m[2, 1], m[2, 2] - m[0, 0] - m[1, 1], 0], [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], m[0, 0] + m[1, 1] + m[2, 2]]])
    return np.linalg.eigh(k / 3)[1][:, -1].tolist()

for who in IDS or CAST: pack(who)
