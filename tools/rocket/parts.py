"""Makes the things of the rocket quest ready for the game: right size, feet on 0, smaller pictures in WebP.

  blender -b --factory-startup -P tools/rocket/parts.py -- <folder with the files of mint.gg> <public/assets/rocket>
"""
import bpy, os, sys
from mathutils import Vector

SRC, OUT = (os.path.abspath(p) for p in sys.argv[sys.argv.index('--') + 1:][:2])
# file, name in the game, height or longest side in metres, pixels of a picture
PARTS = [('rocket-with-side-boosters', 'rocket', 32.0, 2048), ('sci-fi-astronaut-helmet', 'helmet', 0.42, 512), ('sci-fi-oxygen-tank', 'oxygen', 0.75, 512), ('sci-fi-control-panel', 'panel', 1.3, 1024), ('jet-engine-turbofan', 'engine', 2.2, 1024)]
for src, name, size, dots in PARTS:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, src + '.glb'))
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    pts = [v.co for v in o.data.vertices]
    low = Vector(min(p[i] for p in pts) for i in range(3)); high = Vector(max(p[i] for p in pts) for i in range(3)); d = high - low
    k = size / (d.z if name == 'rocket' else max(d)); mid = (low + high) / 2
    for v in o.data.vertices: v.co = Vector(((v.co.x - mid.x) * k, (v.co.y - mid.y) * k, (v.co.z - low.z) * k))
    for i in bpy.data.images:
        if i.size[0] > dots: i.scale(dots, dots)
    for x in [x for x in bpy.data.objects if x is not o]: bpy.data.objects.remove(x)
    o.name = o.data.name = name
    for m in o.data.materials: m.name = name
    os.makedirs(OUT, exist_ok=True); out = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_apply=True, export_yup=True, export_image_format='WEBP', export_image_quality=85)
    print('PART', name, os.path.getsize(out), len(o.data.polygons), tuple(round(v * k, 2) for v in d), [(i.name, tuple(i.size)) for i in bpy.data.images])
