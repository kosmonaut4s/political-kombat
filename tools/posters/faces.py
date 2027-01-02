"""The smiling people on the election posters, out of Microsoft Rocketbox (MIT): each from the chest up with the same smile, lit as in a
photographer's studio, and how deep every point of the picture lies, so that the hologram has a front and a back.
blender --background --factory-startup --python tools/posters/faces.py -- <folder of the figures> <work> <CPU|GPU> <samples> <share of the size> [names]"""
import math, os, sys
import bpy
from mathutils import Euler, Matrix, Vector

SRC, WORK, UNIT, RAYS, SHARE, *ONLY = sys.argv[sys.argv.index('--') + 1:]
SRC, WORK, RAYS, SHARE = os.path.abspath(SRC), os.path.abspath(WORK), int(RAYS), float(SHARE)
WIDE, HIGH, NEAR, DEEP = 768, 960, 2.3, 0.44
# who smiles for which office: figure, how far it is turned, how the head leans
PEOPLE = {'m1': ('Business_Male_01', 14, -3), 'f1': ('Business_Female_01', -14, 3), 'm2': ('Business_Male_02', -12, 2), 'f2': ('Business_Female_02', 13, -3),
          'm4': ('Business_Male_04', 15, -2), 'f3': ('Business_Female_03', -12, 4), 'm6': ('Business_Male_06', -15, 3), 'f4': ('Business_Female_04', 12, -3), 'm7': ('Business_Male_07', 12, 2)}
SMILE = {'SR_34_Mouth_Smile_Left': 1.2, 'SR_35_Mouth_Smile_Right': 1.2, 'AU_12_LipCornerPuller': 0.7, 'AK_07_CheekSquintLeft': 0.8, 'AK_08_CheekSquintRight': 0.8, 'AK_19_EyeSquintLeft': 0.3, 'AK_20_EyeSquintRight': 0.3,
         'AK_03_BrowInnerUp': 0.12, 'AK_04_BrowOuterUpLeft': 0.16, 'AK_05_BrowOuterUpRight': 0.16}


def picture(folder, part, kind, plain):
    for f in sorted(os.listdir(folder)):
        if f.endswith(f'_{part}_{kind}.tga'):
            i = bpy.data.images.load(os.path.join(folder, f), check_existing=True); i.colorspace_settings.name = 'Non-Color' if plain else 'sRGB'; return i
    return None


def skin(mat, folder):
    """Color, relief and shine of a part; light goes a little into the skin, and hair is cut out by its alpha."""
    part = mat.name.split('_', 1)[1].split('.')[0]; t = mat.node_tree; t.nodes.clear(); new = t.nodes.new; out, b = new('ShaderNodeOutputMaterial'), new('ShaderNodeBsdfPrincipled'); t.links.new(b.outputs[0], out.inputs[0])
    hue, bump, shine = picture(folder, part, 'color', False), picture(folder, part, 'normal', True), picture(folder, part, 'specular', True)
    if hue:
        n = new('ShaderNodeTexImage'); n.image = hue; t.links.new(n.outputs[0], b.inputs['Base Color'])
        if 'opacity' in part: t.links.new(n.outputs[1], b.inputs['Alpha'])
    if bump:
        n, m = new('ShaderNodeTexImage'), new('ShaderNodeNormalMap'); n.image = bump; m.inputs[0].default_value = 0.9; t.links.new(n.outputs[0], m.inputs[1]); t.links.new(m.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = 0.46 if part == 'head' else 0.72
    if shine:
        n, r = new('ShaderNodeTexImage'), new('ShaderNodeMapRange'); n.image = shine; r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = (0.62, 0.3) if part == 'head' else (0.85, 0.45); t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Roughness'])
    if part == 'head': b.inputs['Subsurface Weight'].default_value = 0.16; b.inputs['Subsurface Radius'].default_value = (0.9, 0.35, 0.2); b.inputs['Subsurface Scale'].default_value = 0.008


def lamp(name, at, to, size, watts, hue):
    l = bpy.data.lights.new(name, 'AREA'); l.size, l.energy, l.color = size, watts, hue; o = bpy.data.objects.new(name, l); bpy.context.scene.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()


def bend(rig, bone, axis, degrees):
    """Turns a bone around an axis of the world."""
    p = rig.pose.bones[bone]; m = rig.matrix_world @ p.matrix; at = m.to_translation(); p.matrix = rig.matrix_world.inverted() @ Matrix.Translation(at) @ Matrix.Rotation(math.radians(degrees), 4, axis) @ Matrix.Translation(-at) @ m; bpy.context.view_layer.update()


def one(key):
    figure, turn, lean = PEOPLE[key]; bpy.ops.wm.read_factory_settings(use_empty=True); folder = os.path.join(SRC, figure); bpy.ops.import_scene.fbx(filepath=os.path.join(folder, f'{figure}_facial.fbx'))
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); body = [o for o in bpy.data.objects if o.type == 'MESH']
    rig.animation_data_clear(); bpy.context.view_layer.update()
    for o in body:
        for m in o.data.materials: skin(m, folder)
        for p in o.data.polygons: p.use_smooth = True
        keys = o.data.shape_keys
        if keys:
            keys.animation_data_clear()
            # more than a whole smile is what a campaign asks for
            for k in keys.key_blocks: k.slider_max = 2; k.value = SMILE.get(k.name, 0) if k.name != keys.reference_key.name else 0
    # out of the T and into a stance: the arms hang down, the chest is turned away a little, and the face looks back into the lens
    at = lambda b: (rig.matrix_world @ rig.pose.bones[b].matrix).to_translation()
    for s in 'LR':
        arm = at(f'Bip01 {s} Forearm') - at(f'Bip01 {s} UpperArm'); side = 1 if arm.x > 0 else -1; now = math.degrees(math.atan2(-arm.z, abs(arm.x))); bend(rig, f'Bip01 {s} UpperArm', 'Y', side * (80 - now))
    rig.rotation_mode = 'XYZ'; rig.rotation_euler.rotate_axis('Z', 0); rig.matrix_world = Matrix.Rotation(math.radians(turn), 4, 'Z') @ rig.matrix_world; bpy.context.view_layer.update()
    bend(rig, 'Bip01 Neck', 'Z', -turn * 0.45); bend(rig, 'Bip01 Head', 'Z', -turn * 0.45); bend(rig, 'Bip01 Head', 'Y', lean)
    head = at('Bip01 Head'); look = Vector((head.x * 0.5, 0, head.z - 0.035)); print('HEAD', key, [round(v, 3) for v in head])
    s = bpy.context.scene; cam = bpy.data.cameras.new('c'); c = bpy.data.objects.new('c', cam); s.collection.objects.link(c); s.camera = c; front = -1
    c.location = look + Vector((0, front * NEAR, 0.05)); c.rotation_euler = (look - c.location).to_track_quat('-Z', 'Y').to_euler(); cam.sensor_fit = 'VERTICAL'; cam.angle = 2 * math.atan(0.29 / NEAR)
    # the photographer's light: a large soft one from above, one that fills, and two in the colours of the night behind the shoulders
    lamp('key', look + Vector((-1.1, -1.5, 1.0)), look, 0.9, 46, (1, 0.93, 0.86)); lamp('fill', look + Vector((1.5, -1.4, 0.1)), look, 1.4, 15, (0.72, 0.85, 1)); lamp('cyan', look + Vector((-1.1, 1.0, 0.5)), look, 0.6, 34, (0.2, 0.8, 1)); lamp('pink', look + Vector((1.1, 0.95, 0.45)), look, 0.6, 32, (1, 0.25, 0.65))
    w = s.world = bpy.data.worlds.new('w'); w.color = (0.05, 0.06, 0.09); s.render.engine = 'CYCLES'; y = s.cycles; y.samples, y.use_denoising, y.device = RAYS, True, UNIT
    if UNIT == 'GPU':
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
        for d in p.devices: d.use = d.type == 'OPTIX'
    r = s.render; r.resolution_x, r.resolution_y, r.resolution_percentage, r.film_transparent = WIDE, HIGH, round(SHARE * 100), True; r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGBA'; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'
    r.filepath = os.path.join(WORK, f'{key}.png'); bpy.ops.render.render(write_still=True)
    # and once more in grey: white is nearest to the lens, black DEEP metres behind that
    far = bpy.data.materials.new('deep'); t = far.node_tree; t.nodes.clear(); new = t.nodes.new; out, e, g, m = new('ShaderNodeOutputMaterial'), new('ShaderNodeEmission'), new('ShaderNodeCameraData'), new('ShaderNodeMapRange')
    m.inputs['From Min'].default_value, m.inputs['From Max'].default_value, m.inputs['To Min'].default_value, m.inputs['To Max'].default_value = NEAR - 0.2, NEAR - 0.2 + DEEP, 1, 0; t.links.new(g.outputs['View Z Depth'], m.inputs[0]); t.links.new(m.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], out.inputs[0])
    for o in body:
        for i, slot in enumerate(o.data.materials):
            if 'opacity' in slot.name:
                cut = far.copy(); q = cut.node_tree; pic, mix, clear = q.nodes.new('ShaderNodeTexImage'), q.nodes.new('ShaderNodeMixShader'), q.nodes.new('ShaderNodeBsdfTransparent'); pic.image = next(n.image for n in slot.node_tree.nodes if n.type == 'TEX_IMAGE'); em = next(n for n in q.nodes if n.type == 'EMISSION'); ou = next(n for n in q.nodes if n.type == 'OUTPUT_MATERIAL')
                q.links.new(pic.outputs[1], mix.inputs[0]); q.links.new(clear.outputs[0], mix.inputs[1]); q.links.new(em.outputs[0], mix.inputs[2]); q.links.new(mix.outputs[0], ou.inputs[0]); o.data.materials[i] = cut
            else: o.data.materials[i] = far
    y.samples, y.use_denoising = 16, False; s.view_settings.view_transform, s.view_settings.look = 'Raw', 'None'; r.image_settings.color_depth = '8'; r.filepath = os.path.join(WORK, f'{key}-deep.png'); bpy.ops.render.render(write_still=True)


for k in ONLY or PEOPLE: one(k)
