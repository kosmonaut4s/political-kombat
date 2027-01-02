"""
Step 0 for the briefcase of the lobby hunt: puts a suitcase and one leg of a suit, both from elsewhere, to where figures.py wants them.

  blender --background --factory-startup --python tools/tale/take_briefcase.py -- <suitcase .gltf> <folder with Business_Male_03.fbx and m020_body_*.tga> <work>

Writes <work>/briefcase_raw.glb with the objects back, lid, grip, cloth and shoe, in the metres and the axes of the game's figures. Sources and licences: ASSET_REGISTER.md.
"""
import bpy, bmesh, sys
from pathlib import Path
import numpy as np
from mathutils import Matrix

CASE, MAN, WORK = [Path(p).resolve() for p in sys.argv[sys.argv.index('--') + 1:]]; WIDE, UP = .62 / .694, .36
for o in list(bpy.data.objects): bpy.data.objects.remove(o)


def whole(names, name, m):
    """The objects with these words in their names as one, moved by `m`."""
    all_ = [o for o in bpy.data.objects if o.type == 'MESH' and any(w in o.name for w in names)]; bpy.ops.object.select_all(action='DESELECT')
    for o in all_: o.data = o.data.copy(); o.data.transform(m @ o.matrix_world); o.parent = None; o.matrix_world = Matrix(); o.select_set(True)
    bpy.context.view_layer.objects.active = o = all_[0]; bpy.ops.object.join(); o.name = o.data.name = name; return o


bpy.ops.import_scene.gltf(filepath=str(CASE)); place = Matrix.Translation((0, 0, UP)) @ Matrix.Scale(WIDE, 4) @ Matrix.Translation((-.458, 0, 0))
made = [whole(w, n, place) for w, n in ((('01_bottom', '01_clasp'), 'back'), (('01_top',), 'lid'), (('01_handle',), 'grip'))]
for o in [o for o in bpy.data.objects if o not in made]: bpy.data.objects.remove(o)

# the left leg of a suit: short, so that it is funny, and its shoe a little too large
bpy.ops.import_scene.fbx(filepath=str(MAN / 'Business_Male_03.fbx')); man = next(o for o in bpy.data.objects if o.type == 'MESH' and o not in made); me = man.data.copy(); me.transform(man.matrix_world)
for o in [o for o in bpy.data.objects if o not in made]: bpy.data.objects.remove(o)
def short(v): x, y, z = v; low = .70 * z if z < .12 else .084 + (z - .12) * .44; w = .74 if z < .12 else .68; return .058 + .074 + (x - .108) * w, y * w, low
bm = bmesh.new(); bm.from_mesh(me); body = [m.name for m in me.materials].index('m020_body')
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != body or not (.002 < f.calc_center_median().x < .32) or f.calc_center_median().z > .775], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
# leather lies at the foot of the picture, cloth above it
uv = bm.loops.layers.uv.active; bm.faces.index_update(); shoe = {f.index for f in bm.faces if f.loops[0][uv].uv.y < .3}
def paint(name, hue, gain, tint, rough):
    """Its own colour, lighter: black cloth in a dark city is a hole."""
    im = bpy.data.images.load(str(MAN / 'm020_body_color.tga')); w, h = im.size; a = np.empty(w * h * 4, 'f'); im.pixels.foreach_get(a); a = a.reshape(-1, 4); a[:, :3] = np.clip(a[:, :3] * gain + hue, 0, 1) * tint; a[:, 3] = 1
    out = bpy.data.images.new(name, w, h); out.pixels.foreach_set(np.clip(a, 0, 1).ravel()); out.filepath_raw = str(WORK / f'{name}.png'); out.file_format = 'PNG'; out.save()
    m = bpy.data.materials.new(name); t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough
    c = t.nodes.new('ShaderNodeTexImage'); c.image = bpy.data.images.load(str(WORK / f'{name}.png')); t.links.new(c.outputs[0], b.inputs['Base Color'])
    n = t.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(str(MAN / 'm020_body_normal.tga'), check_existing=True); n.image.colorspace_settings.name = 'Non-Color'; k = t.nodes.new('ShaderNodeNormalMap'); t.links.new(n.outputs[0], k.inputs['Color']); t.links.new(k.outputs[0], b.inputs['Normal']); return m
for name, wanted, m in (('cloth', False, paint('cloth', .015, 1.75, (.88, .95, 1.22), .82)), ('shoe', True, paint('shoe', .0, 1.35, (1, .97, .95), .24))):
    b = bm.copy(); b.faces.ensure_lookup_table(); bmesh.ops.delete(b, geom=[f for f in b.faces if (f.index in shoe) != wanted], context='FACES')
    for v in b.verts: v.co = short(v.co)
    bmesh.ops.bisect_plane(b, geom=[*b.verts, *b.edges, *b.faces], plane_co=(0, 0, UP + .010), plane_no=(0, 0, 1), clear_outer=True)   # no waistband inside the case
    for f in b.faces: f.material_index = 0
    q = bpy.data.meshes.new(name); b.to_mesh(q); b.free(); q.materials.append(m); o = bpy.data.objects.new(name, q); bpy.context.scene.collection.objects.link(o); made.append(o)
for o in made: c = [v.co for v in o.data.vertices]; print('TAKEN', o.name, len(o.data.polygons), [[round(f(v[i] for v in c), 3) for i in range(3)] for f in (min, max)])
bpy.ops.export_scene.gltf(filepath=str(WORK / 'briefcase_raw.glb'), export_format='GLB', export_yup=True)
