"""Build only the fictional story avatars. Usage and asset sources in README.md."""
from pathlib import Path
import json
import os
import shutil
import struct
import sys
import tempfile

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import repair as clothes
import build_characters as mh  # expects HumanGenWeb and vrm-avatar-maker paths in argv

HAIR = ['short01', 'short04', 'afro01', 'bob01', 'ponytail01']
SUITS = ['male_elegantsuit01', 'male_casualsuit03', 'male_casualsuit04']
BROWS = 'eyebrow001'
EYES = ['brown']
SKINS = ['caucasian', 'asian', 'african']
# Original fictional adult faces. No photos, scans or old roster recipes.
FACES = [
    {'head/head-oval': .72, 'cheek/cheek-bones': .28, 'eyes/eye-corner2': .32,
     'nose/nose-scale-horiz': -.24, 'nose/nose-point': .18, 'mouth/mouth-angles': .16,
     'chin/chin-width': -.32, 'mouth/mouth-cupidsbow': .23, 'eyebrows/eyebrows-angle': .14},
    {'head/head-square': .76, 'head/head-rectangular': .24, 'chin/chin-width': .5,
     'chin/chin-prominent': .29, 'mouth/mouth-scale-horiz': .35, 'mouth/mouth-upperlip-height': -.3,
     'nose/nose-hump': .46, 'nose/nose-scale-vert': .31, 'cheek/cheek-volume': -.32,
     'eyes/eye-scale': -.25, 'eyebrows/eyebrows-angle': .48, 'forehead/forehead-scale-vert': .14},
    {'head/head-round': .86, 'head/head-scale-horiz': .18, 'chin/chin-height': -.32,
     'cheek/cheek-volume': .55, 'nose/nose-scale-horiz': .46, 'nose/nose-scale-vert': -.18,
     'nose/nose-point-width': .33, 'mouth/mouth-upperlip-height': .34, 'mouth/mouth-lowerlip-height': .26,
     'eyes/eye-scale': .22, 'eyes/eye-trans': .1, 'eyebrows/eyebrows-angle': -.22},
]
BODIES = {
    'male': dict(gender=1, age=.576, muscle=.76, weight=.54, height=.555, proportions=.61, cupsize=.4, firmness=.5),
    'female': dict(gender=0, age=.565, muscle=.67, weight=.51, height=.55, proportions=.60, cupsize=.38, firmness=.54),
}
LOADER = mh.load_proxy


def proxy(kind, name):
    p = LOADER(kind, name)
    if name in SUITS[1:]:
        # The author made the top and jeans distinct connected meshes. Pack them
        # into the left and right atlas pages, retaining each item's source UVs.
        edges = p['map'][p['tri']]
        n = len(p['ref'])
        links = coo_matrix((np.ones(edges.size), (edges.ravel(), np.roll(edges, 1, axis=1).ravel())), shape=(n, n))
        _, groups = connected_components(links, directed=False)
        pts = mh.fit(p, mh.BASE)
        pants = groups == groups[pts[:, 1].argmin()]
        assert not pants[pts[:, 1].argmax()]
        p['uv'][:, 0] = .5 * (p['uv'][:, 0] + pants[p['map']])
    return p


def extra_skin(doc, binary, spec):
    """One common expression mesh plus only the forearm/neck patches exposed per cut."""
    masks = [LOADER('clothes', s)['hide'] | LOADER('clothes', 'shoes01')['hide'] for s in SUITS]
    corners = mh.RVMAP[mh.QUADS]
    common = ~np.logical_or.reduce(masks)[corners].all(1)
    stack = mh.macro_stack(spec['macro'])
    for key, amount in spec['detail'].items():
        stack += mh.detail(key, amount)
    v = mh.morph(mh.BASE, stack)
    # Recover the exact lift used in build_characters from the common skin.
    mesh = doc['meshes'][0]['primitives'][0]
    assert doc['nodes'][len(mh.RIG)]['name'] == 'm_skin'
    high = doc['accessors'][mesh['attributes']['POSITION']]['max'][1]
    v[:, 1] += high / mh.SCALE - v[corners[common].ravel(), 1].max()
    norm = mh.normals(v, np.concatenate((corners[:, [0, 1, 2]], corners[:, [0, 2, 3]])))
    g = mh.Glb()
    g.acc, g.views, g.bin = doc['accessors'], doc['bufferViews'], bytearray(binary)
    root = doc['nodes'][doc['scenes'][0]['nodes'][0]]
    for cut, hidden in enumerate(masks):
        q = mh.QUADS[(~hidden[corners].all(1)) & ~common]
        if not len(q):
            continue
        inds, tris = np.unique(np.concatenate((q[:, [0, 1, 2]], q[:, [0, 2, 3]])).ravel(), return_inverse=True)
        refs = mh.RVMAP[inds]
        uv = mh.RVUV[inds].copy()
        uv[:, 1] = 1 - uv[:, 1]
        w = np.round(mh.W_VAL[refs] * 255).astype(int)
        w[:, 0] += 255 - w.sum(1)
        attrs = {
            'POSITION': g.accessor((v[refs] * mh.SCALE).astype('<f4'), 'VEC3', 5126, target=34962, mm=True),
            'NORMAL': g.accessor(norm[refs].astype('<f4'), 'VEC3', 5126, target=34962),
            'TEXCOORD_0': g.accessor(uv.astype('<f4'), 'VEC2', 5126, target=34962),
            'JOINTS_0': g.accessor(mh.W_IDX[refs].astype('u1'), 'VEC4', 5121, target=34962),
            'WEIGHTS_0': g.accessor(w.astype('u1'), 'VEC4', 5121, True, 34962),
        }
        name = f'skin_{cut}'
        prim = {'attributes': attrs, 'material': mesh['material'], 'indices': g.accessor(tris.astype('<u2'), 'SCALAR', 5123, target=34963)}
        root['children'].append(len(doc['nodes']))
        doc['nodes'].append({'name': 'm_' + name, 'mesh': len(doc['meshes']), 'skin': 0})
        doc['meshes'].append({'name': name, 'primitives': [prim]})
    return bytes(g.bin)


def build(body, face):
    name = f'{body}-{face}'
    spec = dict(macro=BODIES[body], detail=FACES[face], eyebrows=BROWS,
                clothes=[(s, f'suit_{k}') for k, s in enumerate(SUITS)] + [('shoes01', 'shoes')],
                extras=[(f'hair_{k}', h) for k, h in enumerate(HAIR)])
    mh.load_proxy = lambda kind, n: proxy('hair' if kind == 'extra' else kind, n)
    mh.build(name, spec)
    filename = Path(mh.OUT_C, name + '.glb')
    raw = filename.read_bytes()
    length, = struct.unpack_from('<I', raw, 12)
    doc = json.loads(raw[20:20+length])
    binary = extra_skin(doc, raw[28+length:], spec)
    doc['asset'].update(generator='Political Kombat / story/build.py', copyright='MakeHuman Community, CC0-1.0; sources: tools/characters/story/README.md')
    binary += b'\0' * (-len(binary) % 4)
    doc['buffers'][0]['byteLength'] = len(binary)
    meta = json.dumps(doc, separators=(',', ':'), allow_nan=False).encode()
    meta += b' ' * (-len(meta) % 4)
    raw = struct.pack('<5I', 0x46546C67, 2, 28 + len(meta) + len(binary), len(meta), 0x4E4F534A) + meta + struct.pack('<2I', len(binary), 0x004E4942) + binary
    filename.write_bytes(raw if os.environ.get('STORY_RAW') else clothes.repair(raw))


def textures():
    mh.shared_textures()
    for i, suit in enumerate(SUITS[1:], 1):
        # Neutral albedo with the original fabric weave, embroidery and stitching.
        src = Image.open(Path(mh.D, 'proxies', 'clothes', suit + '.webp')).convert('L').resize((512, 1024), Image.Resampling.LANCZOS)
        gray = np.asarray(src, dtype=float)
        top = np.clip(185 + gray * 1.35 if i == 1 else 137 + gray, 120, 255)
        jeans = np.clip(132 + gray * .86, 110, 255)
        atlas = Image.fromarray(np.hstack([top, jeans]).astype('u1')).convert('RGB')
        mh.save(atlas, f'suit_detail_{i}', 89)
        # Two constant dye swatches indexed by atlas page, matching the suit shader.
        palette = Image.fromarray(np.array([[[255, 0, 0], [0, 0, 0]]] * 2, 'u1'))
        palette.resize((64, 64), Image.Resampling.NEAREST).save(Path(mh.OUT_T, f'suit_mask_{i}.webp'), lossless=True)
    for h in HAIR:
        mh.gray_hair(Path(mh.D, 'proxies', 'hair', h + '.webp'), 'hair_' + h, 1024)
    mh.gray_hair(Path(mh.D, 'proxies', 'eyebrows', BROWS + '.webp'), 'brow_' + BROWS, 512)
    for e in EYES:
        mh.plain_tex(Path(mh.D, 'textures', f'eye_{e}.png'), 'eye_' + e, 88, 512)
    for body in BODIES:
        for skin in SKINS:
            mh.skin_tex(f'young_{skin}_{body}')


if __name__ == '__main__':
    out = Path(os.environ.get('STORY_OUT', Path(mh.ROOT, 'public/assets'))).resolve()
    with tempfile.TemporaryDirectory() as scratch:
        mh.OUT_T = mh.OUT_C = scratch
        if '--models-only' not in sys.argv:
            textures()
        if '--textures-only' not in sys.argv:
            for body in BODIES:
                for face in range(len(FACES)):
                    build(body, face)
        for f in Path(scratch).iterdir():
            if f.stem in ('fur', 'strands'):
                continue
            dest = out / ('story' if f.suffix == '.glb' else 'textures') / f.name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(f, dest)
