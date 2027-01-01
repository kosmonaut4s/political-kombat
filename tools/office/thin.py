"""
Fewer corners for what stands before Bellevue Palace: one for near, one for far away and for weak devices.

  blender -b --factory-startup -P tools/office/thin.py -- <folder with the downloads> <where to>      writes lamp, lamp-far, frame, frame-far, horse and horse-far.glb
"""
import sys, bpy
source, to = sys.argv[sys.argv.index('--') + 1:]
for folder, which, name, ratios in (('brass_candleholders', 'brass_candleholder_03', 'lamp', (.34, .07)), ('fancy_picture_frame_02', 'fancy_picture_frame_02', 'frame', (.52, .13)), ('horse_statue_01', 'horse_statue_01', 'horse', (.62, .16))):
    for end, ratio in zip(('', '-far'), ratios):
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{source}/{folder}/{folder}.gltf')
        for o in list(bpy.data.objects):
            if o.type != 'MESH' or o.name != which: bpy.data.objects.remove(o)
        o = bpy.data.objects[0]; bpy.context.view_layer.objects.active = o
        # the painted flames are planes: the game has its own
        if any('flame' in m.name for m in o.data.materials):
            i = next(i for i, m in enumerate(o.data.materials) if 'flame' in m.name); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); o.active_material_index = i; bpy.ops.object.material_slot_select(); bpy.ops.mesh.delete(type='FACE'); bpy.ops.object.mode_set(mode='OBJECT')
        if o.data.shape_keys: o.shape_key_clear()
        m = o.modifiers.new('weld', 'WELD'); m.merge_threshold = 1e-5; bpy.ops.object.modifier_apply(modifier='weld')
        m = o.modifiers.new('thin', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='thin')
        print('triangles', name + end, len(o.data.polygons)); bpy.ops.export_scene.gltf(filepath=f'{to}/{name}{end}.glb', export_format='GLB', export_image_format='NONE', export_materials='PLACEHOLDER', export_yup=True)
