"""Second half of build.py: makes the free models smaller, takes apart what turns, paints everything onto two sheets and writes site.glb."""
CELL, BIG = 1024, 4096
# file, how much larger it is in the city than in the file, triangles, place on the sheet (in quarters of a cell of 1024, column and row) and its size, and how it is laid down
MODELS = {
    'digger': ('mint/mini-excavator.glb', 1.65, 9000, (0, 0, 4), None), 'mixer': ('mint/portable-cement-mixer.glb', .76, 6000, (4, 0, 4), None), 'lights': ('mint/portable-light-tower.glb', 2.3, 7000, (8, 0, 4), None), 'barrow': ('mint/steel-wheelbarrow.glb', .76, 4500, (12, 0, 4), None),
    'lumber': ('mint/lumber-stack.glb', 1.35, 2200, (0, 4, 4), None), 'bricks': ('mint/stack-of-bricks.glb', .6, 3500, (4, 4, 4), None), 'gravel': ('mint/gravel-pile.glb', 1.5, 3500, (8, 4, 4), None), 'skip': ('mint/construction-skip-bin.glb', 1.15, 4500, (12, 4, 4), None),
    'rammer': ('mint/plate-compactor.glb', .55, 5000, (0, 8, 4), None), 'rebar': ('mint/steel-rebar-bundle.glb', 1.5, 4000, (4, 8, 4), 'flat'), 'spool': ('mint/wooden-cable-spool.glb', .65, 4000, (8, 8, 4), None), 'barrier': ('poly/concrete_road_barrier_02/concrete_road_barrier_02.gltf', 1, 1200, (12, 8, 4), None),
    'generator': ('poly/portable_generator/portable_generator.gltf', 1, 6000, (0, 12, 4), None), 'welder': ('poly/portable_welding_cart/portable_welding_cart.gltf', 1, 7000, (4, 12, 4), None), 'cone': ('mint/orange-traffic-cone.glb', .4, 1600, (8, 12, 2), None), 'hammer': ('mint/jackhammer.glb', .6, 3500, (10, 12, 2), None),
    'cement': ('poly/cement_bag/cement_bag.gltf', 1, 700, (8, 14, 2), None), 'toolbox': ('poly/metal_toolbox/metal_toolbox.gltf', 1, 4000, (10, 14, 2), None),
}
if 'ALONE' in globals(): MODELS = {}   # somebody else builds with this: only what is built
# points on the sheet a metre has, against the others: what one stands beside more, what hangs high up less
SHARE = {'foot of the crane': .8, 'mast': .75, 'slew': .5, 'jib': .6, 'tip': .5, 'trolley': .6, 'rope': .2, 'sling': .4, 'hook': .9, 'board': .8, 'drone': 2.4, 'rotor': 1.6, 'lamp': 2.2, 'spot': 1.8, 'stand': 1.5, 'bay': 1.35, 'frame': 1.2, 'fence': 1.5}
CLEAR = ('Emission Color', 'Emission Strength')


def pick(o): bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in (o if isinstance(o, list) else [o])]; bpy.context.view_layer.objects.active = o[0] if isinstance(o, list) else o
def places(m): a = np.zeros(len(m.vertices) * 3, 'f'); m.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def few(o, much):
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); b.to_mesh(o.data); b.free()   # the file has every corner once for each side of a seam, and it would tear open there
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n <= much: return
    pick(o); d = o.modifiers.new('few', 'DECIMATE'); d.ratio = much / n; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='few')
def pixels(im, side): c = im.copy(); c.scale(side, side); a = np.zeros(side * side * 4, 'f'); c.pixels.foreach_get(a); bpy.data.images.remove(c); return a.reshape(side, side, 4)


# ---------- the free models ----------
hue_, fine_ = np.zeros((BIG, BIG, 4), 'f'), np.zeros((BIG, BIG, 4), 'f'); hue_[..., 3] = fine_[..., 3] = 1; fine_[..., :2] = .5; fine_[..., 2] = .8; READY = {}
def split(o, keep, name):
    """Takes the faces for which `keep` is true out of o as a part of its own."""
    q = o.copy(); q.data = o.data.copy(); q.name = name; S.collection.objects.link(q)
    for x, what in ((o, True), (q, False)):
        b = bmesh.new(); b.from_mesh(x.data); bmesh.ops.delete(b, geom=[f for f in b.faces if keep(f.calc_center_median()) == what], context='FACES'); b.to_mesh(x.data); b.free()
    return q
def cut(o, at, n): b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=at, plane_no=n); b.to_mesh(o.data); b.free()


for name, (file, much, tris, (col, row, wide), lay) in MODELS.items():
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(RAW / file)); new = [o for o in bpy.data.objects if o not in old]; bpy.context.view_layer.update(); ms = [o for o in new if o.type == 'MESH']
    for o in ms: w = o.matrix_world.copy(); o.data = o.data.copy(); o.parent = None; o.matrix_world = Matrix.Identity(4); o.data.transform(w)
    for x in new:
        if x.type != 'MESH': bpy.data.objects.remove(x)
    pick(ms); None if len(ms) == 1 else bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name
    if lay == 'flat': o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    side_ = wide * CELL // 4; x0, y0 = col * CELL // 4, row * CELL // 4; ims = {}
    for n in [n for m in o.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']:
        k = n.image.name.split('.')[0]; ims['hue' if k == 'diffuse' or k.endswith('_diff') else 'normal' if k == 'normal' or '_nor_' in k else 'rest'] = n.image
    a, b_, c_ = (pixels(ims[k], side_) for k in ('hue', 'normal', 'rest')); shade = c_[..., :1] ** .55 if file.startswith('mint') else 1
    hue_[y0:y0 + side_, x0:x0 + side_, :3] = a[..., :3] * (.45 + .55 * shade); fine_[y0:y0 + side_, x0:x0 + side_, :3] = np.dstack([b_[..., 0], b_[..., 1], c_[..., 1]])
    # how much of metal every corner is, looked up before the sheet moves
    uv = np.zeros(len(o.data.loops) * 2, 'f'); o.data.uv_layers.active.uv.foreach_get('vector', uv); uv = uv.reshape(-1, 2); at = np.clip((uv % 1.0001) * side_, 0, side_ - 1).astype('i4'); metal = c_[at[:, 1], at[:, 0], 2] if file.startswith('mint') or 'metal' in ims['rest'].name.lower() else np.zeros(len(uv), 'f')
    vert = np.zeros(len(o.data.loops), 'i4'); o.data.loops.foreach_get('vertex_index', vert); of = np.zeros(len(o.data.vertices), 'f'); of[vert] = metal; t = o.data.attributes.new('metal', 'FLOAT', 'POINT'); t.data.foreach_set('value', of)
    o.data.uv_layers.active.uv.foreach_set('vector', ((uv * side_ + (x0, y0)) / BIG).astype('f').ravel()); o.data.uv_layers.active.name = 'sheet'
    co = places(o.data); lo, hi = co.min(0), co.max(0); o.data.transform(Matrix.Scale(much, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))); few(o, tris)
    lit = o.data.attributes.new('glow', 'INT', 'FACE'); mid = np.array([p.center for p in o.data.polygons]); up = np.array([p.normal for p in o.data.polygons])
    if name == 'lights': lit.data.foreach_set('value', ((mid[:, 2] > 1.58 * much) & (up[:, 1] < -.6) & (abs(mid[:, 0]) > .04 * much)).astype('i4') * GLOW['white'])
    READY[name] = (o, {})
    if name == 'digger':
        cut(o, (0, 0, .305 * much), (0, 0, 1)); p = (0, .45 * much, .305 * much); q = split(o, lambda c: c.z > p[2] or c.y < -.32 * much, 'digger-top'); q.data.transform(Matrix.Translation([-v for v in p])); READY[q.name] = (q, dict(at=[p[0], p[2], -p[1]]))
    if name == 'mixer':
        for s in (1, -1): cut(o, (s * .5 * much, 0, 0), (1, 0, 0))
        q = split(o, lambda c: abs(c.x) < .5 * much and (c - Vector((0, 0, 1.33 * much))).length < .62 * much, 'mixer-drum'); b = bmesh.new(); b.from_mesh(q.data); left = set(b.faces)
        while left:   # small pieces of the frame are cut off with it
            isle = [left.pop()]
            for f in isle: more = {g for e in f.edges for g in e.link_faces} & left; left -= more; isle += more
            if len(isle) < 60: bmesh.ops.delete(b, geom=isle, context='FACES')
        b.to_mesh(q.data); b.free(); co = places(q.data); best = None
        # the line it turns round: the one from which every ring of it is equally far away
        for tilt in np.radians(np.arange(15, 60, 2.5)):
            axis = np.array([0, -math.sin(tilt), math.cos(tilt)]); across = np.array([0, math.cos(tilt), math.sin(tilt)])
            for off in np.linspace(-.12, .12, 13) * much:
                m = np.array([0, 0, 1.33 * much]) + across * off; d = co - m; along = d @ axis; r = np.linalg.norm(d - along[:, None] * axis, axis=1); ring = np.round(along / .04).astype(int); cost = sum(r[ring == k].var() * (ring == k).sum() for k in np.unique(ring)) / len(r)
                if best is None or cost < best[0]: best = (cost, tilt, m)
        cost, tilt, m = best; print('DRUM', 'off by', round(math.sqrt(cost) * 100, 1), 'cm, tilt', round(math.degrees(tilt)), m.round(3)); q.data.transform(Matrix.Rotation(-tilt, 4, 'X') @ Matrix.Translation(-m)); READY[q.name] = (q, dict(at=[float(m[0]), float(m[2]), float(-m[1])], tilt=float(tilt)))
for o, _ in READY.values(): o.data.set_sharp_from_angle(angle=math.radians(50)); print('MODEL', o.name, len(o.data.polygons), [round(float(v), 2) for v in np.ptp(places(o.data), 0)])

# ---------- what is built here: everything in one, far enough apart ----------
OWN = {}
for i, (name, parts) in enumerate(PIECES.items()):
    obs = []
    for m in parts:
        k = m.materials[0].name; o = bpy.data.objects.new(name, m); S.collection.objects.link(o); obs.append(o)
        for key, kind, v in (('glow', 'INT', GLOW.get(k, 0)), ('piece', 'INT', i), ('metal', 'FLOAT', METAL[k])): m.attributes.new(key, kind, 'FACE').data.foreach_set('value', [v] * len(m.polygons))
    pick(obs); None if len(obs) == 1 else bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; OWN[name] = o; print('PIECE', name, sum(len(p.vertices) - 2 for p in o.data.polygons))

S.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'OPTIX'
S.cycles.device = 'GPU'
if SHOW:
    m = bpy.data.materials.new('raw'); n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']
    for a, space in ((hue_, 'sRGB'), (fine_, 'Non-Color')):
        im = bpy.data.images.new(space, BIG, BIG); im.colorspace_settings.name = space; im.pixels.foreach_set(a.ravel()); t = n.new('ShaderNodeTexImage'); t.image = im
        if space == 'sRGB': l.new(t.outputs[0], b.inputs['Base Color'])
        else: q = n.new('ShaderNodeSeparateColor'); l.new(t.outputs[0], q.inputs[0]); l.new(q.outputs[2], b.inputs['Roughness'])
    for o, _ in READY.values(): o.data.materials.clear(); o.data.materials.append(m)
    all_ = [o for o, _ in READY.values()] if 'raw' in argv else [*OWN.values(), *(o for o, _ in READY.values())]; n = 5 if 'raw' in argv else 9
    for o in OWN.values(): o.hide_render = o not in all_
    for i, o in enumerate(all_): co = places(o.data); lo, hi = co.min(0), co.max(0); o.rotation_euler = (0, 0, .5); s = 1.75 / max(hi - lo); o.scale = (s,) * 3; o.location = Vector(((i % n) * 2.3, -(i // n) * 2.6, 0)) - Matrix.Rotation(.5, 3, 'Z') @ Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2])) * s
    mid = Vector(((n - 1) * 1.15, -(len(all_) // n) * 1.3, .4)); bpy.ops.mesh.primitive_plane_add(size=80, location=(9, -4, -.01)); m = bpy.data.materials.new('ground'); m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.2, .21, .23, 1); bpy.context.object.data.materials.append(m)
    w = bpy.data.worlds.new('w'); S.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (.6, .7, .85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7; bpy.ops.object.light_add(type='SUN', rotation=(math.radians(45), 0, math.radians(35))); bpy.context.object.data.energy = 3
    bpy.ops.object.camera_add(location=mid + Vector((0, -20, 13))); c = bpy.context.object; c.rotation_euler = (mid - c.location).to_track_quat('-Z', 'Y').to_euler(); c.data.type = 'ORTHO'; c.data.ortho_scale = n * 2.35; S.camera = c; S.cycles.samples = 40; S.render.resolution_x, S.render.resolution_y = 2600, 1500; S.render.image_settings.file_format = 'JPEG'; S.render.filepath = str(WORK / 'show.jpg'); bpy.ops.render.render(write_still=True); sys.exit()

spots = {}
for i, (name, o) in enumerate(OWN.items()): spots[name] = Vector(((i % 6) * APART, (i // 6) * APART, 0)); o.data.transform(Matrix.Translation(spots[name]))
pick(list(OWN.values())); names = list(OWN); bpy.ops.object.join(); whole = bpy.context.view_layer.objects.active; me = whole.data; sheet = me.uv_layers.new(name='sheet'); me.uv_layers.active = sheet; sheet.active_render = True
SQUARE = bpy.data.images.new('square', 8, 8); stuff = {s.material for s in whole.material_slots}
for m in stuff: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.name = 'BAKE'; t.image = SQUARE; m.node_tree.nodes.active = t
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0, area_weight=.5, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
of = np.zeros(len(me.loops), 'i4'); face = np.zeros(len(me.polygons), 'i4'); me.attributes['piece'].data.foreach_get('value', face); glow = np.zeros(len(me.polygons), 'i4'); me.attributes['glow'].data.foreach_get('value', glow)
for p in me.polygons: of[p.loop_start:p.loop_start + p.loop_total] = p.index
uv = np.zeros(len(me.loops) * 2, 'f'); me.uv_layers['sheet'].uv.foreach_get('vector', uv); much = np.array([SHARE.get(n, 1.0) for n in names])[face] * np.where((glow > 0), .45, 1); me.uv_layers['sheet'].uv.foreach_set('vector', (uv.reshape(-1, 2) * much[of][:, None]).astype('f').ravel())
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=.0006, rotate=True, scale=True, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
me.uv_layers['sheet'].uv.foreach_get('vector', uv); q = uv.reshape(-1, 2); area = sum(abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))) / 2 for p in me.polygons for x, y in [(q[p.loop_start:p.loop_start + p.loop_total, 0], q[p.loop_start:p.loop_start + p.loop_total, 1])]); real = sum(p.area for p in me.polygons); print('SHEET', q.min(0), q.max(0), 'used', round(area, 3), 'square metres', round(real), 'points a metre', round(math.sqrt(area / real) * BIG))

S.render.bake.margin = 6; S.render.bake.margin_type = 'EXTEND'; S.render.bake.use_selected_to_active = False
for o in bpy.data.objects: o.hide_render = o is not whole
pick(whole)
def bake(kind, samples, out=None):
    im = bpy.data.images.new(out or kind, BIG, BIG); im.colorspace_settings.name = 'sRGB' if out == 'HUE' else 'Non-Color'; S.cycles.samples = samples
    for m in stuff:
        n, l = m.node_tree.nodes, m.node_tree.links; n['BAKE'].image = im; n.active = n['BAKE']; b = n['Principled BSDF']; b.inputs['Emission Strength'].default_value = 1 if out else 0
        if out: l.new(n[out].outputs[0], b.inputs['Emission Color'])
    bpy.ops.object.bake(type=kind, use_clear=True); a = np.zeros(BIG * BIG * 4, 'f'); im.pixels.foreach_get(a); return a.reshape(BIG, BIG, 4)
def save(name, a): im = bpy.data.images.new(name, BIG, BIG); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.ascontiguousarray(a, 'f').ravel()); im.filepath_raw = str(WORK / f'{name}.png'); im.file_format = 'PNG'; im.save()
save('raw', hue_); save('raw-n', fine_); hue = bake('EMIT', 12, 'HUE'); rough = bake('EMIT', 4, 'ROUGH'); normal = bake('NORMAL', 8); hue[..., 3] = 1; save('own', hue); save('own-n', np.dstack([normal[..., 0], normal[..., 1], rough[..., 0], hue[..., 3]]))
print('BAKED colour', hue[..., :3].mean((0, 1)).round(3), 'spread', hue[..., :3].std((0, 1)).round(3), 'rough', rough[..., 0].mean().round(3), 'normal spread', normal[..., :2].std((0, 1)).round(3))

# ---------- the file ----------
views, chunks, accessors, meshes, nodes = [], [], [], [], []; at_ = 0
def put(a, kind, target, normalized=False, extra={}):
    global at_
    raw = a.tobytes(); pad = -len(raw) % 4; v = dict(buffer=0, byteOffset=at_, byteLength=len(raw), target=target)
    if a.ndim > 1: v['byteStride'] = a.shape[1] * a.itemsize
    views.append(v); chunks.append(raw + bytes(pad)); at_ += len(raw) + pad; code = {'i2': 5122, 'i1': 5120, 'u2': 5123, 'u1': 5121}[a.dtype.str[1:]]
    accessors.append(dict(bufferView=len(views) - 1, componentType=code, count=len(a), type=kind, **({'normalized': True} if normalized else {}), **extra)); return len(accessors) - 1
def write(name, m, which, only=None, away=None, more={}):
    m.calc_loop_triangles(); get = lambda src, key, wide, kind='f': (lambda a: (src.foreach_get(key, a), a.reshape(-1, wide) if wide > 1 else a)[1])(np.zeros(len(src) * wide, kind)); tri, face = get(m.loop_triangles, 'loops', 3, 'i'), get(m.loop_triangles, 'polygon_index', 1, 'i'); vert = get(m.loops, 'vertex_index', 1, 'i'); of = np.zeros(len(m.loops), 'i')
    for p in m.polygons: of[p.loop_start:p.loop_start + p.loop_total] = p.index
    if only is not None: tri = tri[get(m.attributes['piece'].data, 'value', 1, 'i')[face] == only]
    co = places(m)[vert] - (np.array(away, 'f') if away else 0); no, uv = get(m.corner_normals, 'vector', 3), get(m.uv_layers['sheet'].uv, 'vector', 2); metal = get(m.attributes['metal'].data, 'value', 1)[of if m.attributes['metal'].domain == 'FACE' else vert]; lit = get(m.attributes['glow'].data, 'value', 1, 'i')[of]
    game = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); rows = np.hstack([np.round(game(co) * UNIT), np.round(game(no) * 127), np.round(np.clip(uv, 0, 1) * 65535), lit[:, None], np.round(np.clip(metal, 0, 1) * 255)[:, None]]).astype('i4')
    kept, back = np.unique(rows[tri.ravel()], axis=0, return_inverse=True); assert len(kept) < 65536 and abs(kept[:, :3]).max() < 32767, name; z = np.zeros((len(kept), 1), 'i4'); lo, hi = kept[:, :3].min(0), kept[:, :3].max(0)
    attributes = dict(POSITION=put(np.hstack([kept[:, :3], z]).astype('<i2'), 'VEC3', 34962, extra=dict(min=lo.tolist(), max=hi.tolist())), NORMAL=put(np.hstack([kept[:, 3:6], z]).astype('i1'), 'VEC3', 34962, True), TEXCOORD_0=put(kept[:, 6:8].astype('<u2'), 'VEC2', 34962, True), _PART=put(np.hstack([kept[:, 8:10], z, z]).astype('u1'), 'VEC4', 34962))
    meshes.append(dict(name=name, primitives=[dict(attributes=attributes, indices=put(back.ravel().astype('<u2'), 'SCALAR', 34963))])); nodes.append(dict(name=name, mesh=len(meshes) - 1, scale=[1 / UNIT] * 3, extras=dict(sheet=which, **more))); print('MESH', name, len(tri), 'triangles', len(kept), 'corners', (lo / UNIT).round(2), (hi / UNIT).round(2))
for i, n in enumerate(names): write(n.replace(' of the ', '-'), me, 'own', i, spots[n])
for n, (o, more) in READY.items(): write(n, o.data, 'raw', more=more)
j = json.dumps(dict(asset=dict(version='2.0'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=accessors, bufferViews=views, buffers=[dict(byteLength=at_)]), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); data = b''.join(chunks)
OUT = Path(WHAT).resolve(); OUT.mkdir(parents=True, exist_ok=True); (OUT / 'site.glb').write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + data); print('WRITTEN', OUT / 'site.glb', 28 + len(j) + len(data))
