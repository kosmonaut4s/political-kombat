"""Pictures of a model as it stands, to judge its form. How it looks is judged in the game. Run by figures.py."""
S = cycles(48); S.cycles.use_denoising = True; S.render.resolution_x, S.render.resolution_y = 900, 1200; S.view_settings.view_transform = 'AgX'
glows = {k: h for k, h in zip(GLOW.values(), (None, (.2, .7, 1), (.2, .7, 1), (1, .55, .18), (1, .5, .12), (.1, .8, 1), (1, .5, .15), None, (1, .45, .12), (1, .05, .03), None, None, (1, .55, .2), (.2, 1, .45)))}
for g, h in glows.items():
    if not h: continue
    m = bpy.data.materials.new(f'glow{g}'); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.01, .01, .01, 1); b.inputs['Emission Color'].default_value = (*h, 1); b.inputs['Emission Strength'].default_value = 60 if g == 3 else 12 if g == 8 else 2.5
    for o in PARTS:
        if o.data.attributes['glow'].data[0].value == g: o.data.materials.clear(); o.data.materials.append(m)
glass = bpy.data.materials.new('glass'); b = glass.node_tree.nodes['Principled BSDF']; b.inputs['Transmission Weight'].default_value = 1; b.inputs['Roughness'].default_value = .03; b.inputs['IOR'].default_value = 1.45; b.inputs['Base Color'].default_value = (.96, .95, .90, 1)
for o in PARTS:
    if o.data.attributes['glow'].data[0].value == 7: o.data.materials.clear(); o.data.materials.append(glass)
for o in [o for o in PARTS if o.data.attributes['twin'].data[0].value]: mirrored(o)
w = bpy.data.worlds.new('w'); S.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (.10, .12, .19, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.2
def lamp(at, size, power, hue): l = bpy.data.lights.new('l', 'AREA'); l.size, l.energy, l.color = size, power, hue; o = bpy.data.objects.new('l', l); S.collection.objects.link(o); o.location = V(at); o.rotation_euler = (V((0, 1, 0)) - V(at)).to_track_quat('-Z', 'Y').to_euler()
lamp((2.2, 2.6, 2.4), 1.2, 60, (1, .93, .85)); lamp((-2.6, 1.8, -1.6), 1.0, 90, (.45, .6, 1)); lamp((-1.8, .8, 2.6), .8, 14, (.9, .45, .9))
bpy.ops.mesh.primitive_plane_add(size=12); fl = bpy.data.materials.new('floor'); fl.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.045, .045, .05, 1); fl.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .35; bpy.context.object.data.materials.append(fl)
c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(c); S.camera = c; (WORK / NAME).mkdir(exist_ok=True)
lids = [list(BONES).index(b) for b in getattr(model, 'LIDS', ())]
for name, at, to, lens in model.VIEWS if not argv[3:] else [v for v in model.VIEWS if v[0] in argv[3:]]:
    for o in bpy.data.objects:
        if o.type == 'MESH' and 'b0' in o.data.attributes: o.hide_render = name.startswith('offen') and o.data.attributes['b0'].data[0].value in lids   # as if its doors were gone
    c.location = V(at); c.data.lens = lens; c.rotation_euler = (V(to) - V(at)).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = str(WORK / NAME / f'{name}.png'); bpy.ops.render.render(write_still=True)
