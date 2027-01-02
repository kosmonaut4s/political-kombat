"""Makes the things of the rocket quest ready for the game: right size, feet on 0, smaller pictures in WebP.

  blender -b --factory-startup -P tools/rocket/parts.py -- <folder with the files of mint.gg> <public/assets/rocket>
"""
import bpy, os, sys
from mathutils import Vector

SRC, OUT = (os.path.abspath(p) for p in sys.argv[sys.argv.index('--') + 1:][:2])
# file, name in the game, height or longest side in metres, pixels of a picture, and how much of its shape is kept; what is not in the folder is left alone
PARTS = [('sci-fi-astronaut-helmet', 'helmet', 0.42, 512), ('sci-fi-oxygen-tank', 'oxygen', 0.75, 512), ('sci-fi-control-panel', 'panel', 1.3, 1024), ('jet-engine-turbofan', 'engine', 2.2, 1024),
         ('airplane-landing-gear', 'gear', 2.4, 512, 0.6), ('sci-fi-power-generator', 'power', 1.7, 1024, 0.7), ('sci-fi-antenna-dish', 'dish', 2.6, 512, 0.6), ('crew-space-capsule', 'capsule', 2.6, 1024, 0.7), ('sci-fi-supply-box', 'box', 0.9, 512, 0.5),
         ('sci-fi-computer-terminal', 'terminal', 1.75, 1024, 0.7), ('sci-fi-server-rack', 'rack', 2.1, 512, 0.5), ('sci-fi-fuel-pump-station', 'pump', 2.0, 512, 0.5), ('sci-fi-fuel-barrel', 'barrel', 1.15, 512, 0.35), ('sci-fi-cargo-crate', 'crate', 1.5, 512, 0.35),
         ('industrial-robot-arm', 'arm', 3.2, 1024, 0.7), ('aircraft-fuel-tanker-truck', 'truck', 8.5, 1024, 0.8), ('concrete-jersey-barrier', 'barrier', 2.6, 512, 0.06), ('aircraft-hangar', 'hangar', 19, 1024, 0.7)]
for src, name, size, dots, *keep in PARTS:
    if not os.path.exists(os.path.join(SRC, src + '.glb')): continue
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
    if keep:
        m = o.modifiers.new('less', 'DECIMATE'); m.ratio = keep[0]; bpy.ops.object.modifier_apply(modifier='less')
    for i in bpy.data.images:
        if i.size[0] > dots: i.scale(dots, dots)
    for x in [x for x in bpy.data.objects if x is not o]: bpy.data.objects.remove(x)
    o.name = o.data.name = name
    for m in o.data.materials: m.name = name
    os.makedirs(OUT, exist_ok=True); out = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_apply=True, export_yup=True, export_image_format='WEBP', export_image_quality=85)
    print('PART', name, os.path.getsize(out), len(o.data.polygons), tuple(round(v * k, 2) for v in d), [(i.name, tuple(i.size)) for i in bpy.data.images])
