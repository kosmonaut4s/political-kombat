"""Body of a finished hero (src/game/characters/heroes): a CC0 MakeHuman body with garments, hair and extra parts fitted to it, on the skeleton of the game.

    python tools/characters/heroes/base.py <id>

reads tools/characters/heroes/<id>.json and writes <work>/<id>/base.glb, the pictures of all parts to <work>/<id>/tex/ (index.json says which belongs
to which mesh, and who made the part under which licence) and parts with more corners than one mesh of the builder holds to <work>/<id>/parts/<mesh>.obj
(fitted to this body, in metres; for Blender). <work> is the environment variable PK_HEROES, or the one line of the file `.work` beside this script.
It holds the sources:
    quellen/hgw/HumanGenWeb-a8ee33f, quellen/vam/vrm-avatar-maker-1435345   as for build_characters.py, see story/README.md
    packs/<pack>/...                                                         asset packs of the MakeHuman community, unpacked

The json: {"macro": {"gender": 1, "age": 0.5, "muscle": 0.7, ...}, "detail": {"head/head-oval": 0.5}, "eyebrows": "eyebrow001",
           "skin": "young_caucasian_male" or "skins03/bogdan666_elfskinsohlen", "eyes": "brown",
           "parts": [["suit", "male_casualsuit03"], ["x_horns", "bodyparts01/culturalibre_minotaur_horns", false]]}
A part is [name of the mesh without m_, source, whether it hides the skin below it (default true)]; a source with a slash is <pack>/<name>.
"""
import glob, json, os, shutil, sys
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
WORK = os.environ.get('PK_HEROES') or ((HERE / '.work').read_text(encoding='utf-8').strip() if (HERE / '.work').exists() else '')
if not WORK or len(sys.argv) < 2: sys.exit(__doc__)
WORK, ID = Path(WORK), sys.argv[1]
HGW, VAM, PACKS = WORK / 'quellen/hgw/HumanGenWeb-a8ee33f', WORK / 'quellen/vam/vrm-avatar-maker-1435345', WORK / 'packs'
sys.argv = [sys.argv[0], str(HGW), str(VAM)]
sys.path.insert(0, str(HERE.parent))
import build_characters as mh  # noqa: E402

D, LOADER, MOST = Path(mh.D), mh.load_proxy, 65535
PICTURES = {'diffuseTexture': 'diffuse', 'normalmapTexture': 'normal', 'bumpmapTexture': 'bump', 'specularmapTexture': 'specular', 'aomapTexture': 'ao', 'transparencymapTexture': 'alpha'}


def read_obj(path):
    """-> number of points, point of every corner, its uv, triangles of corners"""
    n, uvs, corners, faces, index = 0, [], [], [], {}
    for line in open(path, encoding='utf-8', errors='replace'):
        p = line.split()
        if not p: continue
        if p[0] == 'v': n += 1
        elif p[0] == 'vt': uvs.append((float(p[1]), float(p[2])))
        elif p[0] == 'f':
            ring = []
            for c in p[1:]:
                a = c.split('/'); key = (int(a[0]) - 1, int(a[1]) - 1 if len(a) > 1 and a[1] else -1)
                if key not in index: index[key] = len(corners); corners.append(key)
                ring.append(index[key])
            faces += [[ring[0], ring[k], ring[k + 1]] for k in range(1, len(ring) - 1)]
    uv = np.array([uvs[t] if t >= 0 else (0, 0) for _, t in corners], float).reshape(-1, 2)
    return n, np.array([v for v, _ in corners], int), uv, np.array(faces, int).reshape(-1, 3)


def read_pack(source):
    """A part of an asset pack (.mhclo): every point = w1*b1 + w2*b2 + w3*b3 + offset*scale over three points of the body."""
    pack, name = source.split('/')
    found = sorted(glob.glob(str(PACKS / pack / '*' / name / '*.mhclo')))
    if not found: sys.exit(f'{source}: no such part under {PACKS / pack}')
    path, fit, scale, hide, state, info = Path(found[0]), [], {}, np.zeros(mh.NV, bool), '', {'source': source}
    for line in open(path, encoding='utf-8', errors='replace'):
        p = line.split()
        if not p: continue
        if p[0] == '#' or p[0].startswith('#'):
            q = [t for t in line.replace('#', ' ').split()]
            if len(q) > 1 and q[0] in ('author', 'license', 'homepage'): info[q[0]] = ' '.join(q[1:])
            continue
        if p[0] == 'verts': state = 'verts'; continue
        if p[0] == 'delete_verts': state = 'hide'; continue
        if state == 'hide' and all(t == '-' or t.isdigit() for t in p):
            while p:
                if len(p) >= 3 and p[1] == '-': hide[int(p[0]):int(p[2]) + 1] = True; p = p[3:]
                else: hide[int(p[0])] = True; p = p[1:]
            continue
        if state == 'verts' and p[0].isdigit() and len(p) in (1, 6, 9):
            fit.append([int(p[0])] * 3 + [1.0, 0, 0, 0, 0, 0] if len(p) == 1 else [int(x) for x in p[:3]] + [float(x) for x in p[3:]] + [0.0] * (9 - len(p)))
            continue
        if state == 'hide': state = ''
        if p[0] in ('author', 'license', 'homepage') and len(p) > 1: info[p[0]] = ' '.join(p[1:])
        elif p[0] == 'obj_file': info['obj'] = p[1]
        elif p[0] == 'material': info['material'] = p[1]
        elif p[0] in ('x_scale', 'y_scale', 'z_scale') and len(p) == 4: scale[p[0][0]] = [int(p[1]), int(p[2]), float(p[3])]
    n, corner, uv, tri = read_obj(path.parent / info['obj'])
    fit = np.array(fit, float)
    if len(fit) != n: sys.exit(f'{source}: {len(fit)} fitted points, but {n} in {info["obj"]}')
    mat = path.parent / info.get('material', '-')
    if mat.exists():
        for line in open(mat, encoding='utf-8', errors='replace'):
            p = line.split()
            if len(p) == 2 and p[0] in PICTURES and (mat.parent / p[1]).exists(): info[PICTURES[p[0]]] = str(mat.parent / p[1])
            elif len(p) == 4 and p[0] == 'diffuseColor': info['colour'] = [float(x) for x in p[1:]]
    return dict(ref=fit[:, :3].astype(int), w=fit[:, 3:6], off=fit[:, 6:9], scale=scale, map=corner, uv=uv, tri=tri, hide=hide), info


def read_part(source):
    if '/' in source: return read_pack(source)
    kind = next((k for k in ('clothes', 'hair') if (D / 'proxies' / k / f'{source}.json').exists()), 'clothes')
    here, there = D / 'proxies' / kind / f'{source}.webp', VAM / 'web/assets/textures' / f'{source}.webp'
    info = {'source': source, 'author': 'MakeHuman Community', 'license': 'CC0'}
    for key, f in (('diffuse', here if here.exists() else there), ('normal', here.with_name(f'{source}_normal.webp'))):
        if f.exists(): info[key] = str(f)
    return LOADER(kind, source), info


def main():
    spec = json.load(open(HERE / f'{ID}.json', encoding='utf-8'))
    out = WORK / ID; tex = out / 'tex'
    tex.mkdir(parents=True, exist_ok=True)
    parts, index, heavy = {}, {}, []
    for mesh, source, *more in spec.get('parts', []):
        p, info = read_part(source)
        if more and not more[0]: p = dict(p, hide=np.zeros(mh.NV, bool))
        index[mesh] = info
        if len(p['map']) > MOST: heavy.append((mesh, p))
        else: parts[source] = (mesh, p)
    mh.load_proxy = lambda kind, name: parts[name][1] if kind == 'clothes' else LOADER(kind, name)
    mh.OUT_C = str(out)
    build = {k: v for k, v in spec.items() if k not in ('parts', 'skin', 'eyes')} | {'eyebrows': spec.get('eyebrows', 'eyebrow001'), 'clothes': [(source, mesh) for source, (mesh, _) in parts.items()]}
    mh.build(ID, build)
    shutil.move(out / f'{ID}.glb', out / 'base.glb')

    # pictures: as they are, under the name of the mesh
    skin = spec.get('skin', 'young_caucasian_male')
    if '/' in skin:
        pack, name = skin.split('/'); mat = sorted(glob.glob(str(PACKS / pack / 'skins' / name / '*.mhmat')))
        if not mat: sys.exit(f'{skin}: no such skin under {PACKS / pack}')
        index['skin'] = {'source': skin} | {PICTURES[p[0]]: str(Path(mat[0]).parent / p[1]) for p in (l.split() for l in open(mat[0], encoding='utf-8', errors='replace')) if len(p) == 2 and p[0] in PICTURES}
        index['skin'] |= {k: ' '.join(q[1:]) for q in (l.replace('#', ' ').split() for l in open(mat[0], encoding='utf-8', errors='replace')) if len(q) > 1 and (k := q[0]) in ('author', 'license')}
    else: index['skin'] = {'source': skin, 'author': 'MakeHuman Community', 'license': 'CC0', 'diffuse': str(D / 'skins' / f'{skin}.jpg')}
    base = {'author': 'MakeHuman Community', 'license': 'CC0'}
    index['eyes'] = base | {'diffuse': str(D / 'textures' / f'eye_{spec.get("eyes", "brown")}.png')}
    index['brows'] = base | {'diffuse': str(D / 'proxies/eyebrows' / f'{build["eyebrows"]}.webp')}
    index['lashes'] = base | {'diffuse': str(D / 'proxies/eyelashes/eyelashes01.webp')}
    index['teeth'] = base | {'diffuse': str(VAM / 'web/assets/textures/teeth_front.jpg')}
    for mesh, info in index.items():
        for key in PICTURES.values():
            if key not in info: continue
            src = Path(info[key])
            if not src.exists(): sys.exit(f'{mesh}: {src} is missing')
            name = f'{mesh}{"" if key == "diffuse" else "_" + key}{src.suffix.lower()}'
            shutil.copyfile(src, tex / name); info[key] = name
    json.dump(index, open(tex / 'index.json', 'w', encoding='utf-8'), indent=1)

    if heavy:
        # the same body once more, and how far the builder has lifted it onto its soles: the pelvis says so
        m = dict(gender=1.0, age=.7, muscle=.55, weight=.55, height=.5, proportions=.6, cupsize=.4, firmness=.5) | spec['macro']
        stack = mh.macro_stack(m)
        for n, w in spec.get('detail', {}).items(): stack += mh.detail(n, w)
        v = mh.morph(mh.BASE, stack)
        raw = (out / 'base.glb').read_bytes(); doc = json.loads(raw[20:20 + int.from_bytes(raw[12:16], 'little')])
        pelvis = next(b for b in mh.RIG if b['name'] == 'pelvis'); lifted = next(n for n in doc['nodes'] if n['name'] == 'pelvis')['translation'][1]
        v[:, 1] -= v[pelvis['head']].mean(0)[1] - lifted / mh.SCALE
        (out / 'parts').mkdir(exist_ok=True)
        for mesh, p in heavy:
            at = mh.fit(p, v)[p['map']] * mh.SCALE
            with open(out / 'parts' / f'{mesh}.obj', 'w', encoding='utf-8') as f:
                f.write(''.join(f'v {x:.5f} {y:.5f} {z:.5f}\n' for x, y, z in at) + ''.join(f'vt {a:.5f} {b:.5f}\n' for a, b in p['uv']) + ''.join(f'f {a}/{a} {b}/{b} {c}/{c}\n' for a, b, c in p['tri'] + 1))
            print(f'{mesh}: {len(at)} corners are too many for the builder: fitted to the body in parts/{mesh}.obj, bring it in with Blender (it hides no skin)')
    print(f'{out / "base.glb"}: meshes skin, eyes, brows, lashes, teeth, {", ".join(mesh for mesh, _ in parts.values())}; pictures in {tex}')


if __name__ == '__main__':
    main()
