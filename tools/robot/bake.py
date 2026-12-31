"""Paints the model onto one sheet and writes robot.glb: body and wheel, near and far. Run by build.py."""
OUT, SIZE, S = Path(WHAT).resolve(), 2048, bpy.context.scene
UNIT = 20000   # a corner is a whole number of twentieths of a millimetre


def places(o): m = o.data; a = np.zeros(len(m.vertices) * 3, 'f'); m.vertices.foreach_get('co', a); return a.reshape(-1, 3)
# what nobody can ever see: no ray from the middle or the corners of a face gets out
def unseen(o, others):
    bm = bmesh.new(); bm.from_mesh(o.data); whole = bmesh.new(); whole.from_mesh(o.data)
    for q in others: whole.from_mesh(q)
    tree = BVHTree.FromBMesh(whole); golden = math.pi * (3 - math.sqrt(5)); n = 90; ball = [Vector((math.cos(i * golden) * math.sqrt(1 - z * z), math.sin(i * golden) * math.sqrt(1 - z * z), z)) for i in range(n) for z in [1 - (2 * i + 1) / n]]; gone = []
    for f in bm.faces:
        c = f.calc_center_median(); spots = [c] + [c.lerp(v.co, .8) for v in f.verts]
        if not any(tree.ray_cast(p + f.normal * 2e-4, b, 2.0)[0] is None for p in spots for b in ball if b.dot(f.normal) > .02): gone.append(f)
    total = len(bm.faces); bmesh.ops.delete(bm, geom=gone, context='FACES'); bm.to_mesh(o.data); bm.free(); whole.free(); print('UNSEEN', o.name, len(gone), 'of', total)


unseen(body, []); unseen(wheel, [])
whole = join([body, wheel], 'robot'); me = whole.data; sheet = me.uv_layers.new(name='sheet'); me.uv_layers.active = sheet
for u in me.uv_layers: u.active_render = u.name == 'sheet'
# Blender stretches everything by the shape of the picture that is active in a material: it has to be a square
SQUARE = bpy.data.images.new('square', 8, 8)
for m in {s.material for s in whole.material_slots}: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.name = 'BAKE'; t.image = SQUARE; m.node_tree.nodes.active = t
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0, area_weight=.5, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
# most of the sheet for what is read, little for what is black or only shines
SHARE = {KIND[k]: v for k, v in dict(paint=1.25, cloth=1.5, solar=1.0, plastic=.8, rubber=1.0, metal=.8, glass=.35, gloss=.6).items()}; READ = 1.9
b = bmesh.new(); b.from_mesh(me); L, K = b.loops.layers.uv['sheet'], b.faces.layers.int['kind']; seen = set()
for f in b.faces:
    if f in seen: continue
    seen.add(f); isle, look = [f], [f]
    while look:
        for l in look.pop().loops:
            for o in l.edge.link_loops:
                if o.face in seen or (o[L].uv - l.link_loop_next[L].uv).length > 1e-6 or (o.link_loop_next[L].uv - l[L].uv).length > 1e-6: continue
                seen.add(o.face); isle.append(o.face); look.append(o.face)
    much = {}
    for q in isle: k = READ if q[K] == 0 and abs(q.normal.x) > .95 and q.calc_center_median().z < .53 else SHARE.get(q[K], .3); much[k] = much.get(k, 0) + q.calc_area()
    k = max(much, key=much.get); mid = sum((l[L].uv for q in isle for l in q.loops), Vector((0, 0))) / sum(len(q.loops) for q in isle)
    for q in isle:
        for l in q.loops: l[L].uv = mid + (l[L].uv - mid) * k
b.to_mesh(me); b.free()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=.0012, rotate=True, scale=True, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
uv = np.zeros(len(me.loops) * 2, 'f'); me.uv_layers['sheet'].uv.foreach_get('vector', uv); uv = uv.reshape(-1, 2); print('SHEET', uv.min(0), uv.max(0)); area = 0.0; real = 0.0
for p in me.polygons: q = uv[p.loop_start:p.loop_start + p.loop_total]; x, y = q[:, 0], q[:, 1]; area += abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))) / 2; real += p.area
big = max(me.polygons, key=lambda p: p.area if abs(p.normal.x) > .9 else 0); q = [me.loops[i].vertex_index for i in big.loop_indices]; print('USED', round(area, 3), 'points a metre', round(math.sqrt(area / real) * SIZE), 'on the flank', round((Vector(uv[big.loop_start]) - Vector(uv[big.loop_start + 1])).length / (me.vertices[q[0]].co - me.vertices[q[1]].co).length * SIZE))

S.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'OPTIX'
S.cycles.device = 'GPU'; S.render.bake.margin = 10; S.render.bake.margin_type = 'EXTEND'; S.render.bake.use_selected_to_active = False; bpy.ops.object.select_all(action='DESELECT'); whole.select_set(True); bpy.context.view_layer.objects.active = whole
def bake(kind, samples, plain=False):
    im = bpy.data.images.new(kind, SIZE, SIZE, float_buffer=False); im.colorspace_settings.name = 'sRGB' if kind == 'EMIT' else 'Non-Color'; S.cycles.samples = samples
    for m in {s.material for s in whole.material_slots}:
        n, l = m.node_tree.nodes, m.node_tree.links; t = n['BAKE']; t.image = im; n.active = t; b = n['Principled BSDF']
        if kind == 'EMIT':
            if m['out']: l.new(n[m['out']].outputs[0], b.inputs['Emission Color'])
            else: b.inputs['Emission Color'].default_value = (*m['flat'], 1)
            b.inputs['Emission Strength'].default_value = 1
        else: b.inputs['Emission Strength'].default_value = 0
    bpy.ops.object.bake(type=kind, use_clear=True); im.update(); a = np.zeros(SIZE * SIZE * 4, 'f'); im.pixels.foreach_get(a); return a.reshape(SIZE, SIZE, 4)
def save(name, a): im = bpy.data.images.new(name, SIZE, SIZE); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.ascontiguousarray(a, 'f').ravel()); im.filepath_raw = str(WORK / f'{name}.png'); im.file_format = 'PNG'; im.save()
hue = bake('EMIT', 24); save('robot', hue); normal = bake('NORMAL', 16)
# the wheels darken the body above them; what turns is far away and has no shade of anything
for s, z in AXLES: o = whole.copy(); o.data = me.copy(); b_ = bmesh.new(); b_.from_mesh(o.data); bmesh.ops.delete(b_, geom=[v for v in b_.verts if v.co.x < 1.5], context='VERTS'); b_.to_mesh(o.data); b_.free(); S.collection.objects.link(o); o.matrix_world = Matrix.Translation(V((s * WHEEL_X, RADIUS, z))) @ (Matrix.Identity(4) if s > 0 else Matrix.Rotation(math.pi, 4, 'Z')) @ Matrix.Translation(V((-AWAY, 0, 0)))
w = bpy.data.worlds.new('w'); S.world = w; w.light_settings.distance = .22; shade = bake('AO', 64); save('robot-n', np.dstack([normal[..., 0], normal[..., 1], shade[..., 0], np.ones((SIZE, SIZE))]))
print('BAKED colour', hue[..., :3].mean((0, 1)).round(3), 'spread', hue[..., :3].std((0, 1)).round(3), 'normal spread', normal[..., :2].std((0, 1)).round(3), 'shade', shade[..., 0].mean().round(3))

views, chunks, accessors, meshes = [], [], [], []; at_ = 0
def put(a, kind, target, normalized=False, extra={}):
    global at_
    raw = a.tobytes(); pad = -len(raw) % 4; v = dict(buffer=0, byteOffset=at_, byteLength=len(raw), target=target)
    if a.ndim > 1: v['byteStride'] = a.shape[1] * a.itemsize
    views.append(v); chunks.append(raw + bytes(pad)); at_ += len(raw) + pad; code = {'i2': 5122, 'i1': 5120, 'u2': 5123, 'u1': 5121}[a.dtype.str[1:]]
    accessors.append(dict(bufferView=len(views) - 1, componentType=code, count=len(a), type=kind, **({'normalized': True} if normalized else {}), **extra)); return len(accessors) - 1
def write(name, o, wheel_):
    m = o.data; m.calc_loop_triangles(); n = len(m.loops); get = lambda src, key, wide, kind='f': (lambda a: (src.foreach_get(key, a), a.reshape(-1, wide) if wide > 1 else a)[1])(np.zeros(len(src) * wide, kind)); tri = get(m.loop_triangles, 'loops', 3, 'i'); face = get(m.loop_triangles, 'polygon_index', 1, 'i'); vert = get(m.loops, 'vertex_index', 1, 'i')
    co = places(o)[vert]; no = get(m.corner_normals, 'vector', 3); uv = get(m.uv_layers['sheet'].uv, 'vector', 2); part = lambda key, src: get(m.attributes[key].data, 'value', 1, 'i' if src != 'w' else 'f'); of = np.zeros(n, 'i')
    for p in m.polygons: of[p.loop_start:p.loop_start + p.loop_total] = p.index
    if wheel_: co = co - np.array([AWAY, 0, 0], 'f')
    game = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); rows = np.hstack([np.round(game(co) * UNIT), np.round(game(no) * 127), np.round(uv * 65535), part('kind', 'f')[of][:, None], part('move', 'f')[of][:, None], np.round(np.clip(part('weight', 'w')[vert], 0, 1) * 255)[:, None]]).astype('i4')
    kept, back = np.unique(rows[tri.ravel()], axis=0, return_inverse=True); assert len(kept) < 65536; z = np.zeros((len(kept), 1), 'i4'); low, high = kept[:, :3].min(0), kept[:, :3].max(0)
    attributes = dict(POSITION=put(np.hstack([kept[:, :3], z]).astype('<i2'), 'VEC3', 34962, extra=dict(min=low.tolist(), max=high.tolist())), NORMAL=put(np.hstack([kept[:, 3:6], z]).astype('i1'), 'VEC3', 34962, True), TEXCOORD_0=put(kept[:, 6:8].astype('<u2'), 'VEC2', 34962, True), _PART=put(np.hstack([kept[:, 8:11], z]).astype('u1'), 'VEC4', 34962))
    meshes.append(dict(name=name, primitives=[dict(attributes=attributes, indices=put(back.ravel().astype('<u2'), 'SCALAR', 34963))])); print('MESH', name, len(tri), 'triangles', len(kept), 'corners', (low / UNIT).round(3), (high / UNIT).round(3))
def piece(test, few=None):
    o = whole.copy(); o.data = me.copy(); S.collection.objects.link(o); b = bmesh.new(); b.from_mesh(o.data); w = b.verts.layers.float['weight']; bmesh.ops.delete(b, geom=[v for v in b.verts if not test(v, w)], context='VERTS')
    if few: bmesh.ops.remove_doubles(b, verts=b.verts, dist=.0004)
    b.to_mesh(o.data); b.free()
    if few: d = o.modifiers.new('few', 'DECIMATE'); d.ratio = few / sum(len(p.vertices) - 2 for p in o.data.polygons); d.use_collapse_triangulate = True; bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='few'); o.data.set_sharp_from_angle(angle=math.radians(40))
    return o
write('bodyNear', piece(lambda v, w: v.co.x < 1.5), False); write('wheelNear', piece(lambda v, w: v.co.x > 1.5), True); write('bodyFar', piece(lambda v, w: v.co.x < 1.5, 2600), False); write('wheelFar', piece(lambda v, w: v.co.x > 1.5 and v[w] < .5, 340), True)
j = json.dumps(dict(asset=dict(version='2.0'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(meshes))))], nodes=[dict(name=m['name'], mesh=i, scale=[1 / UNIT] * 3) for i, m in enumerate(meshes)], meshes=meshes, accessors=accessors, bufferViews=views, buffers=[dict(byteLength=at_)]), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); data = b''.join(chunks)
OUT.mkdir(parents=True, exist_ok=True); (OUT / 'robot.glb').write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + data); print('WRITTEN', OUT / 'robot.glb', 28 + len(j) + len(data))
