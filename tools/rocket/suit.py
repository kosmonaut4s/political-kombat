"""The space suit: a model that stands with its arms down is put on the skeleton of the game, so that every movement of the game fits it. It gets a pack with air on its back, lines that glow, and a finer surface.

    blender -b --factory-startup -P tools/rocket/suit.py -- <sci-fi-soldier-character.glb> <rig.glb of rig.mjs> public/assets/rocket/suit.glb <folder with hull_*.png of hull.py> <folder with the scans>

The joints of the model are measured (shares of its height, JOINTS). Weights come from the heat of bones that stand there; then the arms are brought to where the skeleton of the game has them.
"""
import bpy, sys, numpy as np
from mathutils import Vector, Matrix
import os; src, rig, out, hull, scans = map(os.path.abspath, sys.argv[sys.argv.index("--") + 1:])
H = 1.97  # metres, soles to the top of the helmet
# side, up, front as shares of the height; the left side is +x in the game and in Blender
JOINTS = {'pelvis': (0, .51, -.01), 'spine_01': (0, .565, -.01), 'spine_02': (0, .63, -.012), 'spine_03': (0, .70, -.012), 'neck_01': (0, .825, -.012), 'head': (0, .865, 0), 'top': (0, .99, 0),
          'clavicle': (.035, .79, -.01), 'upperarm': (.14, .775, -.03), 'lowerarm': (.158, .645, -.03), 'hand': (.19, .545, .01), 'tip': (.203, .44, .035),
          'thigh': (.07, .49, -.005), 'calf': (.085, .305, -.012), 'foot': (.095, .07, -.035), 'ball': (.1, .02, .05), 'toe': (.105, .02, .1)}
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
    if n == 'head': w[:, k] = np.where(up > .855, 1, 0)
    if part in ('upperarm', 'lowerarm', 'hand', 'clavicle') and n.endswith('_l'): w[side < .07, k] = 0
    if part in ('upperarm', 'lowerarm', 'hand', 'clavicle') and n.endswith('_r'): w[side > -.07, k] = 0
    if part in ('thigh', 'calf', 'foot', 'ball'): w[(side < -.004) if n.endswith('_l') else (side > .004), k] = 0
w[up > .855] = 0; w[up > .855, names.index('head')] = 1
bare = w.sum(1) < .05; cold = int(bare.sum())
if cold: k = far[bare].argmin(1); w[bare] = 0; w[np.where(bare)[0], k] = 1
w /= w.sum(1, keepdims=True)
# soften: every corner takes half of its neighbours', twice; whoever is near one bone alone keeps it
edges = np.array([e.vertices[:] for e in seal.data.edges]); own = np.array([kd.find(Vector(p))[1] for p in v]); n2 = len(seal.data.vertices)
ws = np.zeros((n2, len(names))); ws[own] = w
for _ in range(3):
    total = np.zeros_like(ws); count = np.zeros(n2); np.add.at(total, edges[:, 0], ws[edges[:, 1]]); np.add.at(total, edges[:, 1], ws[edges[:, 0]]); np.add.at(count, edges.ravel(), 1)
    ws = (ws + total / np.maximum(count, 1)[:, None]) / 2
w = ws[own]; w[up > .865] = 0; w[up > .865, names.index('head')] = 1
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
# its pictures: the lines glow, the visor as well, and the plates get the weave of carbon and the scratches they are too smooth for
def grid(i, n): i.scale(n, n); a = np.empty(n * n * 4, np.float32); i.pixels.foreach_get(a); return a.reshape(n, n, 4)
def image(name, a, srgb=False):
    h, w = a.shape[:2]; i = bpy.data.images.new(name, w, h, alpha=False); i.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; i.pixels.foreach_set(np.dstack([a[..., :3], np.ones((h, w))]).astype(np.float32).ravel()); i.pack(); return i
def scan(name, kind, times, n): i = bpy.data.images.load(os.path.join(scans, name, f'{name}_1K-JPG_{kind}.jpg')); i.colorspace_settings.name = 'Non-Color'; a = grid(i, n // times)[..., :3]; return np.tile(a, (times + 1, times + 1, 1))[:n, :n]
suit = me.data.materials[0]; N, L = suit.node_tree.nodes, suit.node_tree.links; main = N['Principled BSDF']; n = 1024
def behind(name):
    k = main.inputs[name].links[0].from_node
    while k.type != 'TEX_IMAGE': k = next(x for x in k.inputs if x.links).links[0].from_node
    return k
nc, nn, nm = behind('Base Color'), behind('Normal'), behind('Roughness'); c, b, r = (grid(k.image, n) for k in (nc, nn, nm)); R, G, B = c[..., 0], c[..., 1], c[..., 2]
line = np.clip((R - 1.35 * np.maximum(G, .05) - .08) * 7, 0, 1) * (R > B * 1.5); glass = np.clip((B - 1.25 * R - .08) * 6, 0, 1) * (B > .3); dark = (1 - line) * (1 - glass)
weave, worn = scan('Fabric004', 'Displacement', 16, n), scan('PaintedMetal002', 'Roughness', 4, n)[..., 0]; wn = scan('Fabric004', 'NormalGL', 16, n); # where on the body each point of the picture lies, so that it can be painted from outside
me.data.calc_loop_triangles(); k = len(me.data.loop_triangles); tri = np.empty(k * 3, np.int32); me.data.loop_triangles.foreach_get('loops', tri); own = np.empty(len(me.data.loops), np.int32); me.data.loops.foreach_get('vertex_index', own); tuv = np.empty(len(own) * 2, np.float32); me.data.uv_layers[0].data.foreach_get('uv', tuv); tuv = tuv.reshape(-1, 2) % 1.0001; spot = np.zeros((n, n, 3), np.float32)
for a in tri.reshape(-1, 3):
    q = tuv[a] * n - .5; lo, hi = np.maximum(np.floor(q.min(0)).astype(int) - 2, 0), np.minimum(np.ceil(q.max(0)).astype(int) + 3, n); d = np.linalg.det(np.array((q[1] - q[0], q[2] - q[0])))
    if abs(d) < 1e-9 or (hi - lo).max() > 400: continue
    X, Y = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1])); w1 = ((X - q[0, 0]) * (q[2, 1] - q[0, 1]) - (Y - q[0, 1]) * (q[2, 0] - q[0, 0])) / d; w2 = ((q[1, 0] - q[0, 0]) * (Y - q[0, 1]) - (q[1, 1] - q[0, 1]) * (X - q[0, 0])) / d; m = 2.5 / max(1., abs(d) ** .5); ok = (w1 > -m) & (w2 > -m) & (w1 + w2 < 1 + m); p3 = v[own[a]] / H; cell = spot[lo[1]:hi[1], lo[0]:hi[0]]; cell[ok] = (p3[0] + w1[..., None] * (p3[1] - p3[0]) + w2[..., None] * (p3[2] - p3[0]))[ok]
PX, PY, PZ = spot[..., 0], spot[..., 1], spot[..., 2]; AX = np.abs(PX); front = PY < -.01; rear = PY > .01; arms = (AX > .125) & (PZ < .79) & (PZ > .4); legs = (PZ < .5) & ~arms
def stroke(x, w, soft=.0008): return np.clip((w - np.abs(x)) / soft + .5, 0, 1)
lum = c[..., :3].mean(2)
for _ in range(3): lum = (lum + np.roll(lum, 2, 0) + np.roll(lum, -2, 0) + np.roll(lum, 2, 1) + np.roll(lum, -2, 1)) / 5
print('LUM', np.percentile(lum, [5, 25, 50, 75, 90]).round(3)); plate = np.clip((lum - .15) / .06, 0, 1)[..., None]; c[..., :3] = c[..., :3] * (1 - plate) + np.clip(c[..., :3].mean(2, keepdims=True) * 2.6 + .12, 0, .84) * np.array((.97, .98, 1.)) * plate; weave = weave * (1 - plate) + .5 * plate; wn = wn * (1 - plate) + .5 * plate
# panels in graphite, seams, the band of the country on the arm, and a cross in a circle as on every ballot
P = plate[..., 0]; grey = np.clip(arms * (PZ < .635) + legs * (PZ < .175) + legs * rear * (PZ > .2) * (PZ < .27) + (PZ > .86) * (stroke(PX, .016) + (AX > .052) * (PZ < .93)) + (PZ < .6) * (PZ > .5) * ~arms + (PZ > .62) * (PZ < .7) * ~arms * rear, 0, 1) * P
c[..., :3] = c[..., :3] * (1 - grey[..., None]) + c[..., :3] * np.array((.2, .21, .25)) * grey[..., None]
seam = np.zeros_like(P)
for z, where in ((.752, ~arms), (.715, ~arms), (.683, ~arms), (.44, legs), (.405, legs), (.36, legs), (.235, legs), (.135, legs), (.105, legs), (.72, arms), (.6, arms), (.575, arms), (.905, PZ > .86), (.955, PZ > .86)): seam = np.maximum(seam, stroke(PZ - z, .0011) * where)
for x, where in ((.03, (PZ > .87) & rear), (.045, (PZ > .68) & (PZ < .8)), (.085, (PZ > .68) & (PZ < .8)), (.065, legs & (PZ > .3)), (.11, legs & (PZ > .3)), (.095, legs & (PZ < .27))): seam = np.maximum(seam, stroke(AX - x, .0011) * where)
bolt = np.clip(1.6 - np.hypot((PZ * 62) % 1 - .5, ((AX + PY) * 62) % 1 - .5) / .09, 0, 1) * ((PZ * 62 % 4 < 1) & ((AX + PY) * 62 % 3 < 1)); seam = np.clip(seam + bolt * .8, 0, 1) * P; c[..., :3] *= (1 - .8 * seam)[..., None]
for i, k in enumerate(((.03, .03, .035), (.75, .03, .04), (.95, .62, .08))): m = (stroke(PZ - (.742 - .013 * i), .0065) * (PX > .12) * P)[..., None]; c[..., :3] = c[..., :3] * (1 - m) + np.array(k) * m
def ballot(x, z, r, where):
    a, b2 = (PX - x) / r, (PZ - z) / r; o = np.hypot(a, b2); return stroke(o, 1.25, .08) * where, stroke(o - 1, .1, .06) * where, np.maximum(stroke((a - b2) * .707, .13, .06), stroke((a + b2) * .707, .13, .06)) * (o < .78) * where
signs = [ballot(.058, .757, .0155, front & ~arms), ballot(-.15, .745, .016, arms & (PX < 0)), ballot(0, .925, .024, rear & (PZ > .86))]; disc, hoop, cross = (np.max([k[i] for k in signs], 0) for i in range(3)); c[..., :3] = c[..., :3] * (1 - disc[..., None]) + np.array((.03, .03, .045)) * disc[..., None]
neon = np.max([stroke(AX - .019, .0016) * (PZ > .88) * ~front, stroke(PZ - .595, .002) * arms * P, stroke(PZ - .182, .002) * legs * P, stroke(AX - .098, .0016) * legs * rear * (PZ < .17) * (PZ > .07), stroke(AX - .09, .0016) * legs * rear * (PZ > .34) * (PZ < .47)], 0) * (1 - glass); weave = np.where(grey[..., None] > .5, scan('Fabric004', 'Displacement', 16, n), weave)
base = c[..., :3] * (.72 + .56 * weave) * (.8 + .5 * worn[..., None]) * 1.25; scratch = np.clip((worn - worn.mean() - .09) * 9, 0, 1)[..., None] * .22; base = base * (1 - scratch) + np.array((.5, .51, .55)) * scratch
c[..., :3] = np.clip(base * dark[..., None] + np.array((1., .3, .06)) * line[..., None] + np.array((.02, .1, .16)) * glass[..., None], 0, 1); b[..., :2] = np.clip(b[..., :2] + (wn[..., :2] - .5) * .3 * dark[..., None], 0, 1); r[..., 1] = np.clip((r[..., 1] * .85 + (worn - worn.mean()) * .5) * dark + .4 * line + .06 * glass, .05, 1); r[..., 2] = r[..., 2] * (1 - glass) * (1 - .8 * plate[..., 0])
e = np.array((1., .16, .02)) * line[..., None] + np.array((.0, .3, .5)) * glass[..., None] * .5 + np.array((.02, .55, 1.)) * np.maximum(neon, hoop)[..., None] + np.array((1., .05, .12)) * cross[..., None]
for k, a, srgb in ((nc, c, True), (nn, b, False), (nm, r, False)): k.image = image(k.name, a, srgb)
glowing = N.new('ShaderNodeTexImage'); glowing.image = image('suit_glow', e, True); L.new(glowing.outputs[0], main.inputs['Emission Color']); main.inputs['Emission Strength'].default_value = 2.6
# what it breathes from: built with the same tools and surfaces as the rocket; it hangs on the upper back and moves with it
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from shapes import AREAS, F, PI, T, V, at, bend, bolts, box, lathe, move, ring, slab, spin, tube; import random; random.seed(3)
back = float(v[(np.abs(v[:, 2] / H - .72) < .03) & (np.abs(side) < .05), 1].max())
with at(move(0, back + .075, H * .735)):
    with at(spin(PI / 2)): box(0, 0, 0, .15, .36, .44, 'plates', .03); box(.03, 0, .2, .12, .24, .1, 'plates', .025); box(.085, 0, -.03, .03, .1, .34, 'boxes', .012, True); box(.06, 0, -.235, .1, .26, .05, 'red', .012); slab([(-.0, -.0), (.01, .0), (.01, .01), (.0, .01)], .004)
    for s in (-1, 1):
        with at(move(s * .125, .1, -.2)):
            lathe([(0, 0), (.035, .004), (.058, .03), (.06, .06), (.06, .34), (.055, .375), (.032, .4), (.022, .405), (.022, .43), (.034, .435), (.034, .455), (0, .46)], 24, 'red' if s > 0 else 'foil')
            for z in (.075, .2, .31): ring(.059, z, .022, .006, 24)
            with at(move(0, 0, .252)): lathe([(.0615, 0), (.0615, .014)], 24, 'light')
        tube(bend([(s * .125, .1, .25), (s * .125, .1, .3), (s * .15, -.03, .31), (s * .105, -.15, .25), (s * .07, -.17, .215)], .05), .013, 'hose', 8)
        tube(bend([(s * .15, -.02, -.17), (s * .23, -.04, -.17), (s * .2, -.16, -.2), (s * .12, -.2, -.22)], .06), .01, 'hose', 7)
        with at(move(s * .187, 0, .0)): box(0, 0, .02, .035, .09, .3, 'boxes', .01, True); box(s * .019, 0, .02, .006, .012, .26, 'light', .002)
        with at(move(s * .1, .02, -.25), spin(PI, 'X')): lathe([(.018, 0), (.024, .02), (.042, .065)], 14, 'steel'); lathe([(.036, .062), (.016, .02), (0, .018)], 14, 'steel')
    tube([(.1, .02, .2), (.1, .02, .5)], .004, 'steel', 5); 
    with at(move(.1, .02, .5)): lathe([(0, 0), (.011, .004), (.011, .018), (0, .024)], 8, 'light')
x0 = AREAS['plates'][0] - 4; wide = 656; strip = []
for k in ('c', 'n', 'm'): i = bpy.data.images.load(os.path.join(hull, f'hull_{k}.png')); i.colorspace_settings.name = 'Non-Color'; a = np.empty(2048 * 2048 * 4, np.float32); i.pixels.foreach_get(a); strip.append(a.reshape(2048, 2048, 4)[:, x0:x0 + wide, :3].reshape(1024, 2, wide // 2, 2, 3).mean((1, 3)))
pc, pn, pm = strip; shine = pn[..., 2:] * (pn[..., 2:] > .1); white = (pc.min(2, keepdims=True) > .85) * shine; pe = pc * shine * (1 - (white > .5)) + np.array((.05, .7, 1.)) * white; pn = np.dstack([pn[..., :2], np.sqrt(np.clip(1 - ((pn[..., :2] * 2 - 1) ** 2).sum(2), 0, 1)) * .5 + .5]); pc = np.clip(pc * 1.3, 0, 1) * (1 - .8 * shine)
mat = bpy.data.materials.new('pack'); mat.use_nodes = True; PN, PL = mat.node_tree.nodes, mat.node_tree.links; top = PN['Principled BSDF']
def pic(name, a, srgb=False): t = PN.new('ShaderNodeTexImage'); t.image = image(name, a, srgb); return t
t = [pic('pack_c', pc, True), pic('pack_n', pn), pic('pack_m', pm), pic('pack_e', pe, True)]; part = PN.new('ShaderNodeSeparateColor'); bump = PN.new('ShaderNodeNormalMap'); PL.new(t[0].outputs[0], top.inputs['Base Color']); PL.new(t[1].outputs[0], bump.inputs['Color']); PL.new(bump.outputs[0], top.inputs['Normal']); PL.new(t[2].outputs[0], part.inputs[0]); PL.new(part.outputs[1], top.inputs['Roughness']); PL.new(part.outputs[2], top.inputs['Metallic']); PL.new(t[3].outputs[0], top.inputs['Emission Color']); top.inputs['Emission Strength'].default_value = 2.4
pack = bpy.data.meshes.new('m_pack'); pack.from_pydata([p[:] for p in V], [], F); pack.uv_layers.new(name=me.data.uv_layers[0].name).data.foreach_set('uv', np.array([((a * 2048 - x0) / wide, b) for a, b in T], np.float32).ravel()); pack.materials.append(mat); pack.shade_smooth(); pack.set_sharp_from_angle(angle=.7); po = bpy.data.objects.new('m_pack', pack); scene.collection.objects.link(po); po.vertex_groups.new(name='spine_03').add(list(range(len(pack.vertices))), 1., 'REPLACE')
po.parent = arm; po.matrix_parent_inverse = arm.matrix_world.inverted(); m = po.modifiers.new('a', 'ARMATURE'); m.object = arm; print('PACK', len(pack.polygons), 'faces, back at', round(back, 3)); po.select_set(True); arm.select_set(True)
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
