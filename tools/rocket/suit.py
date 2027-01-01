"""The space suit: a model that stands with its arms down is put on the skeleton of the game, so that every movement of the game fits it.

    blender -b --factory-startup -P tools/rocket/suit.py -- <orange-spacesuit-astronaut.glb> public/assets/heroes/rig.glb public/assets/rocket/suit.glb

The joints of the model are measured (shares of its height, JOINTS). Weights come from the heat of bones that stand there; then the arms are brought to where the skeleton of the game has them.
"""
import bpy, sys, numpy as np
from mathutils import Vector, Matrix
import os; src, rig, out = map(os.path.abspath, sys.argv[sys.argv.index("--") + 1:])
H = 1.97  # metres, soles to the top of the helmet
# side, up, front as shares of the height; the left side is +x in the game and in Blender
JOINTS = {'pelvis': (0, .505, -.005), 'spine_01': (0, .56, -.01), 'spine_02': (0, .63, -.012), 'spine_03': (0, .70, -.012), 'neck_01': (0, .81, -.008), 'head': (0, .85, 0), 'top': (0, .99, 0),
          'clavicle': (.03, .785, -.005), 'upperarm': (.128, .775, -.008), 'lowerarm': (.195, .625, -.006), 'hand': (.212, .505, .02), 'tip': (.205, .41, .03),
          'thigh': (.068, .485, 0), 'calf': (.085, .29, .002), 'foot': (.10, .06, -.03), 'ball': (.105, .02, .05), 'toe': (.107, .02, .09)}
NEXT = {'pelvis': 'spine_01', 'spine_01': 'spine_02', 'spine_02': 'spine_03', 'spine_03': 'neck_01', 'neck_01': 'head', 'head': 'top', 'clavicle': 'upperarm', 'upperarm': 'lowerarm', 'lowerarm': 'hand', 'hand': 'tip', 'thigh': 'calf', 'calf': 'foot', 'foot': 'ball', 'ball': 'toe'}
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=rig); arm = next(o for o in scene.objects if o.type == 'ARMATURE')
for o in [o for o in scene.objects if o.type == 'MESH']: bpy.data.objects.remove(o)
bpy.context.view_layer.update()
bpy.ops.import_scene.gltf(filepath=src); me = next(o for o in bpy.context.selected_objects if o.type == 'MESH')
bpy.ops.object.select_all(action='DESELECT'); me.select_set(True); bpy.context.view_layer.objects.active = me
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
v = np.empty(len(me.data.vertices) * 3); me.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
v *= H / (v[:, 2].max() - v[:, 2].min()); v[:, 2] -= v[:, 2].min(); v[:, 0] -= (v[:, 0].max() + v[:, 0].min()) / 2; v[:, 1] -= (v[:, 1].max() + v[:, 1].min()) / 2
me.data.vertices.foreach_set('co', v.ravel()); me.data.update()
# a bone of the game and where it belongs in the model; Blender looks along -y, so the front is -y
def at(name, s): x, up, z = JOINTS[name]; return Vector((x * H * s, -z * H, up * H))
base = {b.name: arm.matrix_world @ b.matrix_local for b in arm.data.bones}; head = {n: m.translation.copy() for n, m in base.items()}
plan = {}
for n in head:
    part, s = (n[:-2], 1 if n.endswith('_l') else -1) if n[-2:] in ('_l', '_r') else (n, 1)
    if part in NEXT: plan[n] = (at(part, s), at(NEXT[part], s), part, n[-2:] if s == -1 or n.endswith('_l') else '')
# heat of bones that stand in the model, on a copy whose seams are closed
a2 = bpy.data.armatures.new('fit'); o2 = bpy.data.objects.new('fit', a2); scene.collection.objects.link(o2); bpy.context.view_layer.objects.active = o2; bpy.ops.object.mode_set(mode='EDIT')
for n, (p, q, *_) in plan.items(): b = a2.edit_bones.new(n); b.head, b.tail = p, q
bpy.ops.object.mode_set(mode='OBJECT')
seal = me.copy(); seal.data = me.data.copy(); scene.collection.objects.link(seal)
bpy.ops.object.select_all(action='DESELECT'); seal.select_set(True); bpy.context.view_layer.objects.active = seal
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0004); bpy.ops.object.mode_set(mode='OBJECT')
names = list(plan); w = np.zeros((len(v), len(names)))
# the distance to each bone is enough where the heat does not arrive
seg = [(np.array(plan[n][0]), np.array(plan[n][1])) for n in names]
def dist(p, a, b): d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1)[:, None]; return np.linalg.norm(p - a - t * d, axis=1)
far = np.stack([dist(v, a, b) for a, b in seg], 1)
o2.select_set(True); bpy.context.view_layer.objects.active = o2; bpy.ops.object.parent_set(type='ARMATURE_AUTO')
from mathutils.kdtree import KDTree
kd = KDTree(len(seal.data.vertices)); [kd.insert(p.co, i) for i, p in enumerate(seal.data.vertices)]; kd.balance()
group = {g.index: names.index(g.name) for g in seal.vertex_groups}; cold = 0
for i, p in enumerate(v):
    for g in seal.data.vertices[kd.find(Vector(p))[1]].groups: w[i, group[g.group]] = g.weight
up, side = v[:, 2] / H, v[:, 0] / H
for k, n in enumerate(names):
    part = plan[n][2]
    # what is stiff stays stiff: helmet and collar, the block on the chest and the back, the soles
    if n == 'head': w[:, k] = np.where(up > .83, 1, 0)
    if part in ('upperarm', 'lowerarm', 'hand', 'clavicle') and n.endswith('_l'): w[side < .07, k] = 0
    if part in ('upperarm', 'lowerarm', 'hand', 'clavicle') and n.endswith('_r'): w[side > -.07, k] = 0
    if part in ('thigh', 'calf', 'foot', 'ball'): w[(side < -.004) if n.endswith('_l') else (side > .004), k] = 0
w[up > .83] = 0; w[up > .83, names.index('head')] = 1
bare = w.sum(1) < .05; cold = int(bare.sum())
if cold: k = far[bare].argmin(1); w[bare] = 0; w[np.where(bare)[0], k] = 1
w /= w.sum(1, keepdims=True)
# soften: every corner takes half of its neighbours', twice; whoever is near one bone alone keeps it
edges = np.array([e.vertices[:] for e in seal.data.edges]); own = np.array([kd.find(Vector(p))[1] for p in v]); n2 = len(seal.data.vertices)
ws = np.zeros((n2, len(names))); ws[own] = w
for _ in range(3):
    total = np.zeros_like(ws); count = np.zeros(n2); np.add.at(total, edges[:, 0], ws[edges[:, 1]]); np.add.at(total, edges[:, 1], ws[edges[:, 0]]); np.add.at(count, edges.ravel(), 1)
    ws = (ws + total / np.maximum(count, 1)[:, None]) / 2
w = ws[own]; w[up > .845] = 0; w[up > .845, names.index('head')] = 1
keep = np.argsort(-w, 1)[:, :4]; mask = np.zeros_like(w); np.put_along_axis(mask, keep, 1, 1); w *= mask; w /= w.sum(1, keepdims=True)
# from where the bones stand in the model to where the game has them: turned from one direction to the other, and moved
end = {n: next((head[m] for m in ((NEXT[part] + s) if s and NEXT[part] + s in head else NEXT[part],) if m in head), None) for n, (_, _, part, s) in plan.items()}
mats = []
for n in names:
    p, q, part, s = plan[n]; a = head[n]
    if part in ('upperarm', 'lowerarm', 'thigh', 'calf'): turn = (q - p).rotation_difference(end[n] - a).to_matrix()
    elif part == 'hand': turn = (q - p).rotation_difference(head['middle_01' + s] - a).to_matrix()
    else: turn = Matrix.Identity(3)
    mats.append(np.array(Matrix.Translation(a) @ turn.to_4x4() @ Matrix.Translation(-p)))
v4 = np.c_[v, np.ones(len(v))]; new = np.einsum('ij,jkl,il->ik', w, np.array(mats), v4)[:, :3]; new[:, 2] -= new[:, 2].min()
print('SUIT cold', cold, 'high', round(new[:, 2].max(), 3), 'bones', {n: [round(c, 2) for c in head[n]] for n in ('upperarm_l', 'hand_l', 'thigh_l', 'foot_l', 'head')})
me.data.vertices.foreach_set('co', new.ravel()); me.data.update()
me.vertex_groups.clear()
for k, n in enumerate(names):
    g = me.vertex_groups.new(name=n)
    for i in np.where(w[:, k] > .002)[0]: g.add([int(i)], float(w[i, k]), 'REPLACE')
me.name = me.data.name = 'm_suit'; me.data.materials[0].name = 'suit'
for o in (seal, o2): bpy.data.objects.remove(o)
me.parent = arm; me.matrix_parent_inverse = arm.matrix_world.inverted(); m = me.modifiers.new('a', 'ARMATURE'); m.object = arm
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = me; me.select_set(True); bpy.ops.object.shade_smooth()
if me.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
arm['height'] = 1.84
for i in bpy.data.images:
    if i.size[0] > 1024: i.scale(1024, 1024)
arm.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_animations=False, export_extras=True, export_image_format='WEBP', export_image_quality=88, export_def_bones=False, export_rest_position_armature=True)
# a look at it
import math
w0 = bpy.data.worlds.new('w'); scene.world = w0; w0.color = (.3, .3, .35); l = bpy.data.lights.new('s', 'SUN'); l.energy = 3; lo = bpy.data.objects.new('s', l); lo.rotation_euler = (.9, .2, .6); scene.collection.objects.link(lo)
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 4.4; co = bpy.data.objects.new('c', c); scene.collection.objects.link(co); scene.camera = co; scene.render.engine = 'BLENDER_EEVEE'; scene.render.resolution_x, scene.render.resolution_y = 1400, 700
def see(name):
    for k, a in enumerate((.35, math.pi * .8)): co.location = (10 * math.sin(a), -10 * math.cos(a), 1); co.rotation_euler = (math.pi / 2, 0, a); scene.render.filepath = f'{out}-{name}{k}.png'; bpy.ops.render.render(write_still=True)
see('rest')
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='POSE')
for n, r in {'thigh_l': .9, 'calf_l': -1.1, 'thigh_r': -.5, 'calf_r': -.5, 'upperarm_l': -.7, 'lowerarm_l': 1.2, 'upperarm_r': .7, 'lowerarm_r': 1.2, 'head': .3}.items():
    b = arm.pose.bones[n]; world = Matrix.Rotation(-r, 4, 'X'); b.matrix = arm.matrix_world.inverted() @ Matrix.Translation(arm.matrix_world @ b.matrix.translation) @ world @ Matrix.Translation(-(arm.matrix_world @ b.matrix.translation)) @ arm.matrix_world @ b.matrix; bpy.context.view_layer.update()
see('pose')
