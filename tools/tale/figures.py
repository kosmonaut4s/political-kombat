"""
The figures of the story of the light, built only in Blender; nothing was loaded. Step 2 of 3, after art.py; pack.py puts them where the game reads them.

  blender --background --factory-startup --python tools/tale/figures.py -- <work> <lantern|fuse|clerk> show [view ...]    pictures of the model
  blender --background --factory-startup --python tools/tale/figures.py -- <work> <lantern|fuse|clerk> bake                 its sheets and its .glb
"""
import json, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE))
import craft
from craft import *

argv = sys.argv[sys.argv.index('--') + 1:]; WORK, NAME, WHAT = Path(argv[0]).resolve(), argv[1], argv[2]; random.seed(NAME)
clear(); craft.ART.update(json.loads((WORK / 'art.json').read_text())); craft.PRINTS.update(hue=bpy.data.images.load(str(WORK / 'hue.png')), high=bpy.data.images.load(str(WORK / 'high.png'))); craft.PRINTS['high'].colorspace_settings.name = 'Non-Color'
make_stuff(); model = __import__(NAME); model.make(); tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
print('BUILT', NAME, len(PARTS), 'parts', sum(tris(o) for o in PARTS), 'triangles', len(BONES), 'bones')


def mirrored(o):
    """What is there only once, on the other side."""
    q = o.copy(); q.data = o.data.copy(); q.data.transform(Matrix.Scale(-1, 4, (1, 0, 0))); q.data.flip_normals(); bpy.context.scene.collection.objects.link(q); return q
def cycles(samples):
    S = bpy.context.scene; S.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    S.cycles.device = 'GPU'; S.cycles.samples = samples; return S


if WHAT == 'count':
    for o in sorted(PARTS, key=tris, reverse=True)[:45]: c = sum((Vector(q) for q in o.bound_box), Vector()) / 8; print('COUNT', tris(o), o.data.materials[0].name, [round(v, 2) for v in G(c)], 'twin' if o.data.attributes['twin'].data[0].value else '')
    size = lambda o: sum(d * d for d in o.dimensions) ** .5; print('COUNT small', sum(tris(o) for o in PARTS if size(o) < .03), 'middle', sum(tris(o) for o in PARTS if .03 <= size(o) < .1), 'big', sum(tris(o) for o in PARTS if size(o) >= .1)); by = {}
    for o in PARTS: k = (o.data.materials[0].name, 'small' if size(o) < .03 else 'middle' if size(o) < .1 else 'big'); by[k] = by.get(k, 0) + tris(o)
    print('COUNT', sorted(by.items(), key=lambda e: -e[1])[:24]); sys.exit()
exec((HERE / ('show.py' if WHAT == 'show' else 'bake.py')).read_text(encoding='utf-8'))
