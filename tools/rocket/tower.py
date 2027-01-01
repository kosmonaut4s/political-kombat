"""Makes the launch tower ready for the game: in metres, the middle of the rocket on 0, its feet on the ground.

  blender -b --factory-startup -P tools/rocket/tower.py -- <Mobile_Launcher__assembled_.glb> <public/assets/rocket/tower.glb>
"""
import bpy, os, sys
from mathutils import Matrix

SRC, OUT = (os.path.abspath(p) for p in sys.argv[sys.argv.index('--') + 1:][:2])
HIGH, AXIS = 42.0, -5 / 246.43  # metres, and where the opening for the flames is, in heights of the tower
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
all = [o for o in bpy.data.objects if o.type == 'MESH']
for o in all:
    m = o.matrix_world.copy(); o.animation_data_clear(); o.parent = None; o.matrix_world = m
bpy.context.view_layer.update()
k = HIGH / max((o.matrix_world @ v.co).z for o in all for v in o.data.vertices)
for o in all: o.matrix_world = Matrix.Translation((-AXIS * HIGH, 0, 0)) @ Matrix.Scale(k, 4) @ o.matrix_world
for x in [x for x in bpy.data.objects if x not in all]: bpy.data.objects.remove(x)
# only its shape is used, see src/world/view/RocketLook.ts
for o in all:
    o.data.materials.clear()
    o.select_set(True); bpy.context.view_layer.objects.active = o
bpy.ops.object.join(); o = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
o.name = o.data.name = 'tower'
while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True)
print('TOWER', os.path.getsize(OUT), [(round(min(v.co[i] for v in o.data.vertices), 2), round(max(v.co[i] for v in o.data.vertices), 2)) for i in range(3)])
