"""
Fewer corners: the chandelier for far away and for weak devices, and one volume of the encyclopedia for the piles of them.

  blender -b --factory-startup -P tools/deal/thin.py -- <folder with the downloads> <where to>      writes lamp-far.glb and book-far.glb
"""
import sys, bpy
source, to = sys.argv[sys.argv.index('--') + 1:]
for folder, which, ratio, name in (('Chandelier_03', '', 0.24, 'lamp-far'), ('book_encyclopedia_set_01', 'book13', 0.13, 'book-far')):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{source}/{folder}/{folder}.gltf')
    for o in list(bpy.data.objects):
        if o.type != 'MESH' or not o.name.endswith(which): bpy.data.objects.remove(o)
    o = bpy.data.objects[0]; bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('weld', 'WELD'); m.merge_threshold = 1e-5; bpy.ops.object.modifier_apply(modifier='weld')
    m = o.modifiers.new('thin', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='thin')
    print('triangles', name, len(o.data.polygons)); bpy.ops.export_scene.gltf(filepath=f'{to}/{name}.glb', export_format='GLB', export_image_format='NONE', export_materials='PLACEHOLDER', export_yup=True)
