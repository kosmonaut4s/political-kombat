"""Paints a model onto its sheets and writes <name>.glb with its bones, near and far. Run by figures.py; pack.py makes the sheets small."""
import struct
from mathutils.bvhtree import BVHTree
# what opens: doors and shutters hide nothing and shade nothing, or behind them everything would be thrown away or black
LIDS = [list(BONES).index(b) for b in getattr(model, 'LIDS', ())]
SIZE, S, SCALE = getattr(model, 'SIZE', 2048), cycles(16), getattr(model, 'SHARE', {})
def join(parts):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); return bpy.context.object
def only(o, test):
    """A copy with the faces for which test(face, what glows, twin, lid) holds."""
    q = o.copy(); q.data = o.data.copy(); S.collection.objects.link(q); b = bmesh.new(); b.from_mesh(q.data); g, t, k = b.faces.layers.int['glow'], b.faces.layers.int['twin'], b.verts.layers.int['b0']; bmesh.ops.delete(b, geom=[f for f in b.faces if not test(f, f[g], f[t], f.verts[0][k] in LIDS)], context='FACES'); b.to_mesh(q.data); b.free(); return q
def alone(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o


whole = join(PARTS); me = whole.data; far = max(abs(c) for v in me.vertices for c in v.co); UNIT = 16000 if far < 2.04 else 8000 if far < 4.09 else 4000 if far < 8.18 else 2000; assert far < 16.3, 'too large for whole numbers of two bytes'
CLEAR = (GLOW['pane'], GLOW['flame']); body = only(whole, lambda f, g, t, lid: g not in CLEAR and not lid); flaps = only(whole, lambda f, g, t, lid: g not in CLEAR and lid)
def hides(o): b, q = bmesh.new(), mirrored(only(o, lambda f, g, t, lid: t)); b.from_mesh(o.data); b.from_mesh(q.data); t = BVHTree.FromBMesh(b); b.free(); bpy.data.objects.remove(q); bpy.data.objects.remove(o); return t
# what nobody can ever see: no ray from the middle or the corners of a face gets out. What opens is only hidden by itself
trees = hides(body), hides(flaps); bm = bmesh.new(); bm.from_mesh(me); bone = bm.verts.layers.int['b0']; golden = math.pi * (3 - math.sqrt(5)); n = 60; ball = [Vector((math.cos(i * golden) * math.sqrt(1 - z * z), math.sin(i * golden) * math.sqrt(1 - z * z), z)) for i in range(n) for z in [1 - (2 * i + 1) / n]]; gone = []; g = bm.faces.layers.int['glow']
for f in bm.faces:
    if f[g] and f[g] not in (GLOW['tint'], GLOW['slat']): continue
    tree = trees[f.verts[0][bone] in LIDS]
    c = f.calc_center_median(); spots = [c] + [c.lerp(v.co, .8) for v in f.verts[:4]]
    # a face with four corners is bent: from too close above its middle a ray would meet the face itself
    off = 4e-4 + 2 * max(abs((v.co - c).dot(f.normal)) for v in f.verts)
    if not any(tree.ray_cast(p + f.normal * off, b, 3.0)[0] is None for p in spots for b in ball if b.dot(f.normal) > .02): gone.append(f)
print('UNSEEN', len(gone), 'of', len(bm.faces)); bmesh.ops.delete(bm, geom=gone, context='FACES'); bm.to_mesh(me); bm.free()

# ---------- everything flat on one sheet ----------
sheet_ = me.uv_layers.new(name='sheet'); me.uv_layers.active = sheet_
for u in me.uv_layers: u.active_render = u.name == 'sheet'
SQUARE = bpy.data.images.new('square', 8, 8)   # Blender stretches everything by the shape of the picture that is active in a material
for m in {s.material for s in whole.material_slots}: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.name = 'BAKE'; t.image = SQUARE; m.node_tree.nodes.active = t
laid = [d.value for d in me.attributes['laid'].data]; me.polygons.foreach_set('select', [not v for v in laid]); alone(whole); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.0, area_weight=.4, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
for p in me.polygons:
    if laid[p.index]:
        for i in p.loop_indices: me.uv_layers['sheet'].uv[i].vector = me.uv_layers['st'].uv[i].vector
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
b = bmesh.new(); b.from_mesh(me); L = b.loops.layers.uv['sheet']; seen = set(); names = [s.material.name for s in whole.material_slots]
for f in b.faces:
    if f in seen: continue
    seen.add(f); isle, look = [f], [f]
    while look:
        for l in look.pop().loops:
            for o in l.edge.link_loops:
                if o.face in seen or (o[L].uv - l.link_loop_next[L].uv).length > 1e-6 or (o.link_loop_next[L].uv - l[L].uv).length > 1e-6: continue
                seen.add(o.face); isle.append(o.face); look.append(o.face)
    # the face is what everybody looks at
    k = SCALE.get(names[f.material_index], .12) * model.CLOSE(G(f.calc_center_median())); mid = sum((l[L].uv for q in isle for l in q.loops), Vector((0, 0))) / sum(len(q.loops) for q in isle)
    for q in isle:
        for l in q.loops: l[L].uv = mid + (l[L].uv - mid) * k
b.to_mesh(me); b.free()
alone(whole); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=.0012 * 2048 / SIZE, rotate=True, scale=True, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
uv = np.zeros(len(me.loops) * 2, 'f'); me.uv_layers['sheet'].uv.foreach_get('vector', uv); uv = uv.reshape(-1, 2); area = real = 0.0
for p in me.polygons: q = uv[p.loop_start:p.loop_start + p.loop_total]; x, y = q[:, 0], q[:, 1]; area += abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))) / 2; real += p.area
print('SHEET', uv.min(0), uv.max(0), 'used', round(area, 3), 'points a metre', round(math.sqrt(area / real) * SIZE))

# ---------- the sheets ----------
body, lids, glass = only(whole, lambda f, g, t, lid: g not in CLEAR and not lid), only(whole, lambda f, g, t, lid: g not in CLEAR and lid), only(whole, lambda f, g, t, lid: g in CLEAR); other = mirrored(only(body, lambda f, g, t, lid: t)); lids.hide_render = True; whole.hide_render = True; S.render.bake.margin = 8; S.render.bake.margin_type = 'EXTEND'; mats = {s.material for s in whole.material_slots}
def bake(kind, samples, out, panes=True):
    im = bpy.data.images.new(out, SIZE, SIZE, float_buffer=out == 'WHITE'); im.colorspace_settings.name = 'sRGB' if out == 'HUE' else 'Non-Color'; S.cycles.samples = samples; glass.hide_render = not panes
    for m in mats: n = m.node_tree.nodes; n['BAKE'].image = im; n.active = n['BAKE']; m.node_tree.links.new(n[out].outputs[0], n['Material Output'].inputs['Surface'])
    for i, o in enumerate([o for o in (body, lids, glass) if len(o.data.polygons) and (panes or o is not glass)]): lids.hide_render = o is not lids; body.hide_render = other.hide_render = o is lids; alone(o); bpy.ops.object.bake(type=kind, use_clear=i == 0, **({'pass_filter': {'DIRECT', 'INDIRECT'}} if kind == 'DIFFUSE' else {}))
    a = np.zeros(SIZE * SIZE * 4, 'f'); im.pixels.foreach_get(a); return a.reshape(SIZE, SIZE, 4)[..., :3]
def save(name, a): im = bpy.data.images.new(name, SIZE, SIZE); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.ascontiguousarray(np.dstack([a, np.ones((SIZE, SIZE))]), 'f').ravel()); im.filepath_raw = str(WORK / f'{name}.png'); im.file_format = 'PNG'; im.save()
hue, surf, normal = bake('EMIT', 24, 'HUE'), bake('EMIT', 24, 'SURF'), bake('NORMAL', 16, 'Principled BSDF')
w = bpy.data.worlds.new('w'); S.world = w; w.light_settings.distance = .16; w.node_tree.nodes['Background'].inputs[1].default_value = 0; shade = bake('AO', 48, 'Principled BSDF', False)[..., 0]
fire = bpy.data.materials.new('fire'); fire.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0, 0, 0, 1); fire.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (1, 1, 1, 1)
for at, r, h, power in model.BURNS: bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, location=V(at)); o = bpy.context.object; o.scale = (r, r, h); m = fire.copy(); m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = power; o.data.materials.append(m)
S.cycles.use_denoising = False; lit = bake('DIFFUSE', 320, 'WHITE', False)[..., 0]; top = float(np.percentile(lit[lit > 0], 98.5)); print('LIT top', round(top, 3), 'mean', float(lit.mean()))
save(NAME, hue); save(NAME + '-n', np.dstack([normal[..., 0], normal[..., 1], shade])); save(NAME + '-m', np.dstack([surf[..., 0], surf[..., 1], np.sqrt(np.clip(lit / top, 0, 1))]))
print('BAKED colour', hue.mean((0, 1)).round(3), 'spread', hue.std((0, 1)).round(3), 'normal spread', normal[..., :2].std((0, 1)).round(3), 'surface', surf.mean((0, 1)).round(3))

# ---------- the file ----------
views, chunks, accessors, meshes = [], [], [], []; at_ = 0
def put(a, kind, target, normalized=False, extra={}):
    global at_
    raw = a.tobytes(); pad = -len(raw) % 4; v = dict(buffer=0, byteOffset=at_, byteLength=len(raw), target=target)
    if a.ndim > 1: v['byteStride'] = a.shape[1] * a.itemsize
    views.append(v); chunks.append(raw + bytes(pad)); at_ += len(raw) + pad; code = {'i2': 5122, 'i1': 5120, 'u2': 5123, 'u1': 5121, 'u4': 5125}[a.dtype.str[1:]]
    accessors.append(dict(bufferView=len(views) - 1, componentType=code, count=len(a), type=kind, **({'normalized': True} if normalized else {}), **extra)); return len(accessors) - 1
def write(name, o):
    m = o.data; m.calc_loop_triangles(); n = len(m.loops)
    if not n: return
    def get(src, key, wide, kind='f'): a = np.zeros(len(src) * wide, kind); src.foreach_get(key, a); return a.reshape(-1, wide) if wide > 1 else a
    tri, vert = get(m.loop_triangles, 'loops', 3, 'i'), get(m.loops, 'vertex_index', 1, 'i'); co = get(m.vertices, 'co', 3)[vert]; no = get(m.corner_normals, 'vector', 3); of = np.zeros(n, 'i')
    for p in m.polygons: of[p.loop_start:p.loop_start + p.loop_total] = p.index
    part = lambda key, kind: get(m.attributes[key].data, 'value', 1, kind); game = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); w = np.round(np.clip(part('w', 'f')[vert], 0, 1) * 255); b0, b1 = part('b0', 'i')[vert], part('b1', 'i')[vert]; b1 = np.where(w > 0, b1, 0)
    rows = np.hstack([np.round(game(co) * UNIT), np.round(game(no) * 127), np.round(np.clip(get(m.uv_layers['sheet'].uv, 'vector', 2), 0, 1) * 65535), np.stack([b0, b1, 255 - w, w, part('glow', 'i')[of], part('twin', 'i')[of]], 1), np.round(np.clip(get(m.uv_layers['ab'].uv, 'vector', 2), -1, 1) * 127 + 128)]).astype('i4')
    kept, back = np.unique(rows[tri.ravel()], axis=0, return_inverse=True); z = np.zeros((len(kept), 1), 'i4'); zz = np.hstack([z, z]); wide = '<u2' if len(kept) < 65536 else '<u4'
    a = dict(POSITION=put(np.hstack([kept[:, :3], z]).astype('<i2'), 'VEC3', 34962, extra=dict(min=kept[:, :3].min(0).tolist(), max=kept[:, :3].max(0).tolist())), NORMAL=put(np.hstack([kept[:, 3:6], z]).astype('i1'), 'VEC3', 34962, True), TEXCOORD_0=put(kept[:, 6:8].astype('<u2'), 'VEC2', 34962, True), _BONE=put(kept[:, 8:12].astype('u1'), 'VEC4', 34962), _PART=put(kept[:, 12:16].astype('u1'), 'VEC4', 34962))
    meshes.append(dict(name=name, primitives=[dict(attributes=a, indices=put(back.ravel().astype(wide), 'SCALAR', 34963))])); print('MESH', name, len(tri), 'triangles', len(kept), 'corners')
def fewer(o, much):
    q = o.copy(); q.data = o.data.copy(); S.collection.objects.link(q); b = bmesh.new(); b.from_mesh(q.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=.0005)
    # what is smaller than a finger is not seen from far away
    seen = set(); small = []
    for v in b.verts:
        if v in seen: continue
        seen.add(v); isle, look = [v], [v]
        while look:
            for e in look.pop().link_edges:
                for u in e.verts:
                    if u not in seen: seen.add(u); isle.append(u); look.append(u)
        lo, hi = [[f(u.co[k] for u in isle) for k in range(3)] for f in (min, max)]
        if math.dist(lo, hi) < .022 and not any(f[b.faces.layers.int['glow']] for u in isle for f in u.link_faces): small += isle
    bmesh.ops.delete(b, geom=small, context='VERTS'); uv = b.loops.layers.uv['sheet']; at = lambda f, v: next(l[uv].uv for l in f.loops if l.vert == v)
    # open along the seams of the sheet, or a face that is drawn across one shows a stripe of everything between
    bmesh.ops.split_edges(b, edges=[e for e in b.edges if len(e.link_faces) == 2 and any((at(e.link_faces[0], v) - at(e.link_faces[1], v)).length > 1e-4 for v in e.verts)]); b.to_mesh(q.data); b.free(); d = q.modifiers.new('few', 'DECIMATE'); d.ratio = min(1, much / sum(len(p.vertices) - 2 for p in q.data.polygons)); d.use_collapse_triangulate = True; alone(q); bpy.ops.object.modifier_apply(modifier='few'); q.data.set_sharp_from_angle(angle=math.radians(45))
    m = q.data; way = [(max((m.uv_layers['sheet'].uv[i].vector - m.uv_layers['sheet'].uv[j].vector).length / max(1e-4, (m.vertices[m.loops[i].vertex_index].co - m.vertices[m.loops[j].vertex_index].co).length) for i, j in zip(p.loop_indices, [*p.loop_indices[1:], p.loop_indices[0]])), p.area) for p in m.polygons]; usual = sorted(w for w, _ in way)[len(way) // 2]
    print('FEWER', len(m.polygons), 'triangles,', sum(w > 5 * usual and a > 1e-5 for w, a in way), 'of them drawn across the sheet'); return q
body = only(whole, lambda f, g, t, lid: g not in CLEAR); write('near', body); write('nearGlass', glass); write('far', fewer(body, model.FAR))
nodes = [dict(name=m['name'], mesh=i, scale=[1 / UNIT] * 3) for i, m in enumerate(meshes)]; first = len(nodes)
for k, (p, up) in BONES.items(): nodes.append(dict(name=k, translation=[round(float(a - b), 5) for a, b in zip(p, BONES[up][0] if up else (0, 0, 0))]))
for i, (k, (p, up)) in enumerate(BONES.items()):
    if up: nodes[first + list(BONES).index(up)].setdefault('children', []).append(first + i)
top_ = list(range(first)) + [first + i for i, (p, up) in enumerate(BONES.values()) if not up]
j = json.dumps(dict(asset=dict(version='2.0', generator='tools/tale/bake.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=top_, extras=dict(bones=list(BONES)))], nodes=nodes, meshes=meshes, accessors=accessors, bufferViews=views, buffers=[dict(byteLength=at_)]), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); data = b''.join(chunks)
(WORK / f'{NAME}.glb').write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + data); print('WRITTEN', NAME, 28 + len(j) + len(data))
