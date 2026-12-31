"""Pictures of the model from the sides of the drawing. Run by build.py."""
S = bpy.context.scene
for i, (s, z) in enumerate(AXLES):
    o = wheel.copy(); S.collection.objects.link(o); o.matrix_world = Matrix.Translation(V((s * WHEEL_X, RADIUS, z))) @ (Matrix.Identity(4) if s > 0 else Matrix.Rotation(math.pi, 4, 'Z')) @ Matrix.Translation(V((-AWAY, 0, 0)))
wheel.hide_render = True
# two eyes, as the game draws them
for x in (-.049, .049): box((x, .4808, screen(.4808) + .003), (.0240, .0980, .003), 'ring', by=.001, turn=(-.23, 0, 0), art=False)
bpy.ops.mesh.primitive_plane_add(size=30); floor = bpy.context.object; f = bpy.data.materials.new('floor'); f.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.035, .035, .037, 1); f.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .5; floor.data.materials.append(f)
w = bpy.data.worlds.new('w'); S.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (.16, .165, .18, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
def lamp(at, size, power):
    l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = power; o = bpy.data.objects.new('a', l); S.collection.objects.link(o); o.location = V(at); o.rotation_euler = (V((0, .3, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
for a in ((0, 3, .4), (2.6, 1.6, 1.8), (-2.6, 1.6, 1.8), (2.2, 1.8, -2.4), (-2.2, 1.8, -2.4)): lamp(a, 1.4, 62 if a[0] else 90)
S.render.engine = 'CYCLES'; S.cycles.samples = 48; S.cycles.use_denoising = True; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .35; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices: d.use = d.type == 'OPTIX'
S.cycles.device = 'GPU'; S.render.resolution_x, S.render.resolution_y = 1000, 1000
c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); S.collection.objects.link(cam); S.camera = cam; c.lens = 110
ONLY = argv[2].split(',') if len(argv) > 2 else None
for name, at, to, wide in (('front', (0, .62, 7), (0, .5, 0), 1.15), ('right', (-7, .62, 0), (0, .5, 0), 1.15), ('back', (0, .80, -7), (0, .5, 0), 1.15), ('left', (7, .62, 0), (0, .5, 0), 1.15), ('top', (0, 7, 0.001), (0, .3, 0), 1.05), ('slant', (4.1, 2.9, 5.6), (0, .42, 0), 1.3), ('near', (1.5, .85, 2.2), (.02, .36, .12), .85), ('tail', (-3.2, 1.9, -4.6), (0, .36, 0), 1.0)):
    if ONLY and name not in ONLY: continue
    cam.location = V(at); d = V(to) - cam.location; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler() if name != 'top' else (0, 0, math.radians(-90)); c.angle = 2 * math.atan(wide / 2 / d.length); S.render.filepath = str(WORK / f'show-{name}.png'); bpy.ops.render.render(write_still=True)
