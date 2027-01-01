"""
What Alexanderplatz gets back, step 1 of 2: flower beds with a bench, benches with a wall of light, parasols and market stalls are built here out of boards, concrete, rust and cloth; the free
models (chairs, flowers, fruit, junk) only lose corners. Step 2 is parts.py.

  blender -b --factory-startup -P tools/plaza/build.py -- <folder with the downloads> <work>

Places are those of the game: x, y up, z to the front, in metres. Every board is made and painted once (`PROTO`) and stands in the models as often as it is needed.
"""
import bpy, bmesh, math, random, sys
import numpy as np
from mathutils import Matrix, Vector, noise
SRC, WORK = sys.argv[sys.argv.index('--') + 1:]; TAU, SIZE = 2 * math.pi, 2048; random.seed(7)
V = lambda p: Vector((p[0], -p[2], p[1])); scene = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
GLOW = dict(none=0, warm=1, cyan=2, pink=3, bar=4, leaf=7)   # see RevivalWorks.ts

# ---------- what things are made of ----------
def look(name, tex, metres, tint=(1, 1, 1), sat=1.0, val=1.0, bump=.25, rough=1.0, weave=0.0, turn=False):
    """Pictures laid onto it from three sides, the grain along x of each board, and a colour over them."""
    m = bpy.data.materials.new(name); t = m.node_tree; n, l = t.nodes, t.links; at = n.new('ShaderNodeAttribute'); at.attribute_name = 'oc'; mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / metres,) * 3; l.new(at.outputs['Vector'], mp.inputs['Vector'])
    if turn: mp.inputs['Rotation'].default_value = (0, 0, math.pi / 2)
    def pic(kind):
        q = n.new('ShaderNodeTexImage'); q.image = bpy.data.images.load(f'{SRC}/{tex}/textures/{tex}_{kind}_1k.jpg', check_existing=True); q.projection, q.projection_blend = ('FLAT', 0) if name == 'wood' else ('BOX', .15); l.new(mp.outputs['Vector'], q.inputs['Vector'])
        if kind != 'diff': q.image.colorspace_settings.name = 'Non-Color'
        return q
    c, a = pic('diff'), pic('arm'); hsv = n.new('ShaderNodeHueSaturation'); hsv.inputs['Saturation'].default_value = sat; hsv.inputs['Value'].default_value = val; l.new(c.outputs['Color'], hsv.inputs['Color'])
    dye = n.new('ShaderNodeAttribute'); dye.attribute_name = 'dye'; mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1; l.new(hsv.outputs['Color'], mix.inputs[6]); l.new(dye.outputs['Color'], mix.inputs[7])
    flat = n.new('ShaderNodeMix'); flat.data_type = 'RGBA'; flat.blend_type = 'MULTIPLY'; flat.inputs['Factor'].default_value = 1; flat.inputs[7].default_value = (*tint, 1); l.new(mix.outputs[2], flat.inputs[6])
    grey = n.new('ShaderNodeRGBToBW'); l.new(c.outputs['Color'], grey.inputs['Color']); b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = .012; l.new(grey.outputs['Val'], b.inputs['Height']); p = n['Principled BSDF']; l.new(b.outputs['Normal'], p.inputs['Normal'])
    if weave:
        for k, d in enumerate('XY'): w = n.new('ShaderNodeTexWave'); w.bands_direction = d; w.inputs['Scale'].default_value = weave; l.new(at.outputs['Vector'], w.inputs['Vector']); h = n.new('ShaderNodeBump'); h.inputs['Strength'].default_value = .25; h.inputs['Distance'].default_value = .002; l.new(w.outputs['Color'], h.inputs['Height']); l.new((b if k == 0 else last).outputs['Normal'], h.inputs['Normal']); last = h
        l.new(last.outputs['Normal'], p.inputs['Normal'])
    sep = n.new('ShaderNodeSeparateColor'); l.new(a.outputs['Color'], sep.inputs['Color']); r = n.new('ShaderNodeMath'); r.operation = 'MULTIPLY'; r.inputs[1].default_value = rough; r.use_clamp = True; l.new(sep.outputs['Green'], r.inputs[0])
    for key, out in (('HUE', flat.outputs[2]), ('SURF', r.outputs[0])): e = n.new('ShaderNodeEmission'); e.name = key; l.new(out, e.inputs['Color'])
    return m
LOOK = dict(
    concrete=look('concrete', 'brushed_concrete_03', 2.6, (.95, 1, 1.08), .35, 1.5, .3), rust=look('rust', 'rust_coarse_01', 1.1, bump=.4, val=1.15), wood=look('wood', 'wood_floor_deck', 1, (1, 1.02, .86), .78, 1.05, .5, 1.1),
    soil=look('soil', 'farm_soil', 1.4, (.62, .58, .55), .8, 1, 1), steel=look('steel', 'rust_coarse_01', 2.2, (.2, .215, .24), .12, 1.1, .12, .75), alu=look('alu', 'brushed_concrete_03', 1.4, (.62, .65, .7), .1, 2, .1, .7), tarp=look('tarp', 'denim_fabric_05', 1.2, (1, 1, 1), 0, 2.2, .2, .8),
    cloth=look('cloth', 'denim_fabric_05', .8, (1, 1, 1), 0, 2.6, .12, 1.2, weave=260))
DENSE = dict(concrete=.8, rust=.6, wood=1, soil=.5, steel=.5, cloth=.62, alu=.3, tarp=.24); METAL = dict(steel=.9, rust=.15, alu=.95)

# ---------- boards, once each ----------
PROTO, PIECES = {}, {}
def proto(key, mat, make, dye=(1, 1, 1), smooth=35, offset=None):
    """`make(bm)` in places of the game around 0. What lies where on the picture of the material is where it is in the board, moved by chance."""
    if key in PROTO: return
    bm = bmesh.new(); make(bm); bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if not key.startswith('open') else None
    me = bpy.data.meshes.new(key); bm.to_mesh(me); bm.free(); me.materials.append(LOOK[mat]); oc, dy = me.attributes.new('oc', 'FLOAT_VECTOR', 'POINT'), me.attributes.new('dye', 'FLOAT_COLOR', 'POINT'); off = offset or [random.uniform(0, 3) for _ in range(3)]
    # twelve planks lie on top of each other in the picture of the wood: each board is a piece of one of them, without the gaps
    size = [max(abs(v.co[i]) for v in me.vertices) for i in range(3)]; row = random.randrange(12)
    for i, v in enumerate(me.vertices):
        oc.data[i].vector = ((v.co.x / 1.5 + off[0], (row + .5 + .36 * v.co.y / size[1] + .06 * v.co.z / size[2]) / 12, 0) if mat == 'wood' else (v.co.x + off[0], v.co.y + off[1], v.co.z + off[2])); dy.data[i].color = (*(dye(v.co) if callable(dye) else dye), 1)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(smooth)); o = bpy.data.objects.new(key, me); scene.collection.objects.link(o); PROTO[key] = (o, mat)
def at(x=0, y=0, z=0, yaw=0, tilt=0, roll=0, flip=1):
    """Turned about the up axis, then tilted about x, then rolled about z, in places of the game."""
    return Matrix.Translation(V((x, y, z))) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Rotation(-roll, 4, 'Y') @ Matrix.Diagonal((flip, 1, 1, 1))
def put(piece, key, *where, **more): PIECES.setdefault(piece, []).append((key, at(*where, **more), 'none'))
def box(bm, w, h, d, by=.006, seg=2, c=(0, 0, 0)):
    g = bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(V(c)) @ Matrix.Diagonal((w, d, h, 1))); es = {e for v in g['verts'] for e in v.link_edges}
    if by: bmesh.ops.bevel(bm, geom=list(es), offset=by, segments=seg, profile=.6, affect='EDGES', clamp_overlap=True)
WOODS = [(1, 1, 1), (.86, .84, .82), (1.08, 1.02, .95), (.93, .9, .86)]
def board(l, w, t, by=.005, kinds=3):
    """The name of a board of this size; there are some of each, so that no two beside each other are the same."""
    k = random.randrange(kinds); key = f'board {l:.3f} {w:.3f} {t:.3f} {k}'; proto(key, 'wood', lambda bm: box(bm, l, t, w, by, 2), WOODS[k]); return key
def rod(l, r, mat='steel', n=10):
    key = f'rod {mat} {l:.3f} {r:.4f}'; proto(key, mat, lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r, depth=l, matrix=Matrix.Rotation(math.pi / 2, 4, 'Y'))); return key   # along x
def skin(bm, rows, closed=False):
    vs = [[bm.verts.new(V(p)) for p in r] for r in rows]; n = len(rows[0])
    for a, b in zip(vs, vs[1:]):
        for j in range(n if closed else n - 1): q = [a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]]; bm.faces.new(q)
# light is no board: bare shapes with a number
def glow(piece, kind, make, *where, **more):
    bm = bmesh.new(); make(bm); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); PIECES.setdefault(piece, []).append((bm, at(*where, **more), kind))
bulb = lambda bm: bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.021)

# ---------- the bed: 4.4 by 2.2 m ----------
LX, LZ, R = 2.2, 1.1, .16
def ring(d, y, half=True):
    """Half of the way around the bed, `d` metres inwards."""
    out = []; r = max(.01, R - d); x, z = LX - d - r, LZ - d - r
    for cx, cz, a0 in ((x, -z, -math.pi / 2), (x, z, 0)):
        for i in range(7): a = a0 + i / 6 * math.pi / 2; out.append((cx + math.cos(a) * r, y, cz + math.sin(a) * r))
    return [(0, y, -(LZ - d)), *out, (0, y, LZ - d)]
WALL = [(.05, .07), (.012, .1), (0, .115), (0, .46), (.006, .478), (.02, .488), (.125, .488), (.139, .478), (.145, .46), (.145, .36)]
proto('openwall', 'concrete', lambda bm: skin(bm, [ring(d, y) for d, y in WALL]), smooth=50); proto('openband', 'rust', lambda bm: skin(bm, [ring(d, y) for d, y in ((.1, .486), (.1, .556), (.103, .559), (.109, .559), (.112, .556), (.112, .4))]), smooth=40)
proto('openfoot', 'steel', lambda bm: skin(bm, [ring(.09, 0), ring(.09, .09)]))
def soil(bm):
    n, m = 20, 18; skin(bm, [[(x, .43 + .07 * noise.noise(Vector((x * 3.1, z * 3.1, 1))) + .025 * noise.noise(Vector((x * 11, z * 11, 4))) + .05 * (1 - (z / .95) ** 2), z) for x in [2.05 * i / n for i in range(n + 1)]] for z in [-.96 + 1.92 * j / m for j in range(m + 1)]])
proto('opensoil', 'soil', soil, smooth=180)
for turn in (0, math.pi): put('tub', 'openwall', yaw=turn); put('tub', 'openband', yaw=turn); put('tub', 'openfoot', yaw=turn); put('tub', 'opensoil', yaw=turn)
# a bench on the wall at the front: five boards on brackets of steel
for k in range(4): put('tub', board(3.5, .088, .034), 0, .585, 1.045 - k * .1)
for x in (-1.5, -.5, .5, 1.5): proto('bracket', 'steel', lambda bm: box(bm, .05, .012, .4, .002, 1)); proto('bracketfoot', 'steel', lambda bm: box(bm, .05, .08, .012, .002, 1)); put('tub', 'bracket', x, .562, .895); put('tub', 'bracketfoot', x, .524, 1.0); put('tub', 'bracketfoot', x, .5, .71)
glow('tubLight', 'cyan', lambda bm: [skin(bm, [[(x * s, y, z * s) for x, _, z in ring(.075, 0)] for y in (.052, .072)]) for s in (1, -1)])
glow('tubLight', 'pink', lambda bm: box(bm, 3.4, .01, .012, 0), 0, .56, 1.07)

# ---------- the bench with a wall of light ----------
def plinth(bm): box(bm, 2.5, .36, .34, .025, 3, (0, .18, 0))
proto('plinth', 'concrete', plinth); put('bench', 'plinth')
for s in (1, -1):
    for k in range(5): put('bench', board(2.9, .088, .034), 0, .445, s * (.16 + k * .1))
    for k in range(3): put('bench', board(2.9, .088, .026), 0, .585 + k * .105, s * (.075 + k * .012), tilt=s * (math.pi / 2 - .12))
    for x in (-1.25, 0, 1.25): proto('rib', 'steel', lambda bm: box(bm, .012, .05, .52, .002, 1)); proto('ribfoot', 'steel', lambda bm: box(bm, .012, .28, .05, .002, 1)); put('bench', 'rib', x, .402, s * .33); put('bench', 'ribfoot', x, .26, s * .2)
proto('blade', 'steel', lambda bm: box(bm, 2.6, 1.3, .05, .008, 2, (0, .99, 0))); put('bench', 'blade')
glow('benchLight', 'cyan', lambda bm: box(bm, 2.5, .022, .056, 0), 0, 1.6, 0); glow('benchLight', 'pink', lambda bm: box(bm, 2.5, .014, .058, 0), 0, .96, 0)
for x in (-1.24, 1.24): glow('benchLight', 'cyan', lambda bm: box(bm, .022, .64, .056, 0), x, 1.28, 0)
# traces of a circuit on both sides of it
for k, (x0, x1, y0, y1) in enumerate([(-1.1, -.5, 1.1, 1.3), (-.9, .2, 1.48, 1.2), (-.2, .75, 1.06, 1.42), (.35, 1.1, 1.34, 1.14)]):
    for s in (1, -1):
        mid = x0 + (x1 - x0) * .55; z = s * .0275; glow('benchLight', 'cyan' if k % 2 else 'pink', lambda bm: [box(bm, abs(b[0] - a[0]) + .008, abs(b[1] - a[1]) + .008, .004, 0, c=((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z)) for a, b in (((x0, y0), (mid, y0)), ((mid, y0), (mid, y1)), ((mid, y1), (x1, y1)))] + [box(bm, .035, .035, .005, 0, c=(*q, z)) for q in ((x0, y0), (x1, y1))])

# ---------- the parasol, open and shut ----------
CREAM, WINE = (.95, .88, .74), (.46, .03, .07); RO, HI, LO = 1.52, 2.78, 2.26
def panel(bm):
    """One of eight: cloth that hangs a little between two ribs, and its edge with a wave in it."""
    rows = []; n = 8
    for i in range(9):
        t = .03 + .97 * i / 8; rows.append([])
        for j in range(n + 1): u = j / n * 2 - 1; a = u * math.pi / 8; r = t * RO * math.cos(math.pi / 8) / math.cos(a); rows[-1].append((math.sin(a) * r, HI + (LO - HI) * t ** 1.08 - .05 * (1 - u * u) * math.sin(t * math.pi * .9), math.cos(a) * r))
    edge = rows[-1]
    for h in (.07, .15): rows.append([(x * (1 + .012 * h / .15), y - h * (1 if h < .1 else .86 + .14 * abs(math.cos(j / n * math.pi * 2))), z * (1 + .012 * h / .15)) for j, (x, y, z) in enumerate(edge)])
    skin(bm, rows)
for name, dye in (('openpanelA', CREAM), ('openpanelB', WINE)): proto(name, 'cloth', panel, dye, 60)
for k in range(8):
    a = k * TAU / 8; put('parasol', 'openpanelA' if k % 2 else 'openpanelB', yaw=a); b = a + math.pi / 8; l = math.hypot(RO, HI - LO) * .98; d = RO / 2
    PIECES['parasol'].append((rod(l, .011, 'wood', 6), at(math.sin(b) * d, (HI + LO) / 2 - .022, math.cos(b) * d, b - math.pi / 2, roll=-math.atan2(HI - LO, RO)), 'none')); PIECES['parasol'].append((rod(.86, .009, 'wood', 6), at(math.sin(b) * .42, 2.3, math.cos(b) * .42, b - math.pi / 2, roll=.42), 'none'))
for p in ('parasol', 'parasolShut'):
    PIECES.setdefault(p, []).append((rod(2.8, .024, 'wood', 12), at(0, 1.45, 0, roll=math.pi / 2), 'none')); proto('disc', 'concrete', lambda bm: [bmesh.ops.create_cone(bm, cap_ends=True, segments=28, radius1=.28, radius2=.25, depth=.07, matrix=Matrix.Translation((0, 0, .035)))]); put(p, 'disc'); PIECES[p].append((rod(.3, .032, n=12), at(0, .21, 0, roll=math.pi / 2), 'none'))
proto('hub', 'steel', lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=.045, radius2=.03, depth=.09)); put('parasol', 'hub', 0, HI + .02, 0); put('parasol', 'hub', 0, 2.14, 0); put('parasolShut', 'hub', 0, HI + .02, 0)
def folded(bm):
    rows = []; n = 48
    for i in range(15): t = i / 14; r = .045 + .1 * t ** .8 - .045 * math.exp(-((t - .62) / .07) ** 2); rows.append([(math.cos(a) * q, HI - .02 - 1.5 * t - .05 * t * math.cos(8 * a), math.sin(a) * q) for a in [TAU * j / n for j in range(n)] for q in [r * (1 + .42 * t ** .5 * math.cos(8 * a + .5 * math.sin(3 * t)))]])
    skin(bm, rows, True)
proto('openfolded', 'cloth', folded, lambda c: WINE if math.cos(4 * math.atan2(c.y, c.x)) > 0 else CREAM, 60); put('parasolShut', 'openfolded')
for k in range(32):
    a = k / 32 * TAU; u = (a + math.pi / 8) % (TAU / 8) - math.pi / 8; r = (RO + .01) * math.cos(math.pi / 8) / math.cos(u); glow('parasolLight', 'warm', bulb, math.sin(a) * r, LO - .17 - .02 * math.sin(k * 2.4), math.cos(a) * r)
for k in range(8): a0, a1 = [(k + s) * TAU / 8 + math.pi / 8 for s in (-1, 0)]; glow('parasolLight', 'cyan', lambda bm: skin(bm, [[(math.sin(a) * RO * 1.004, y, math.cos(a) * RO * 1.004) for a in (a0, a1)] for y in (LO - .002, LO + .012)]))
glow('parasolLight', 'bar', lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=.075, radius2=.075, depth=.014), 0, 2.07, 0)

# ---------- the market stall: 3.4 by 2.4 m ----------
def post(h): key = f'post {h:.2f}'; proto(key, 'wood', lambda bm: box(bm, h, .085, .085, .008, 2), WOODS[1]); return key
for x in (-1.6, 1.6): put('stall', post(2.3), x, 1.15, 1.0, roll=math.pi / 2); put('stall', post(2.52), x, 1.26, -1.08, roll=math.pi / 2)
for y, z, l in ((2.27, 1.0, 3.3), (2.5, -1.08, 3.3)): put('stall', board(l, .07, .09), 0, y, z)
for x in (-1.6, 1.6): put('stall', board(2.5, .06, .08), x, 2.36, 0, yaw=math.pi / 2, roll=-.11)
for k in range(5): put('stall', board(3.3, .17, .024), 0, .16 + k * .182, 1.06, tilt=math.pi / 2)
for k in range(4): put('stall', board(3.5, .165, .032), 0, 1.03, 1.09 - k * .172)
for s in (-1, 1):
    for k in range(5): put('stall', board(2.06, .17, .022), s * 1.65, .16 + k * .182, -.04, yaw=math.pi / 2, tilt=math.pi / 2)
for k in range(13): put('stall', board(3.3, .17, .022), 0, .16 + k * .182, -1.13, tilt=math.pi / 2)
for y in (1.35, 1.8): put('stall', board(3.1, .26, .026), 0, y, -.97)
ZB, ZF, YB, YF = -1.28, 1.46, 2.64, 2.24; STRIPE = 3.72 / 8
def cloth(bm):
    rows = []
    for i in range(11): t = i / 10; rows.append([((u - .5) * STRIPE, YB + (YF - YB) * t - .045 * math.sin(t * math.pi) * (1 + .5 * math.sin(u * math.pi)), ZB + (ZF - ZB) * t) for u in (0, .25, .5, .75, 1)])
    x = rows[-1]; rows += [[(a, b - .1, c + .012) for a, b, c in x], [(a, b - .2 - .05 * math.sin(j / 4 * math.pi), c + .016) for j, (a, b, c) in enumerate(x)]]; skin(bm, rows)
for name, dye in (('openstripeA', CREAM), ('openstripeB', WINE)): proto(name, 'cloth', cloth, dye, 60)
for k in range(8): put('stall', 'openstripeA' if k % 2 else 'openstripeB', (k - 3.5) * STRIPE)
for k in range(22): glow('stallLight', 'warm', bulb, -1.78 + k * 3.56 / 21, YF - .3 - .035 * math.sin(k * math.pi / 3.5) ** 2, ZF + .03)
glow('stallLight', 'bar', lambda bm: box(bm, 2.8, .018, .035, 0), 0, 2.2, .96); glow('stallLight', 'cyan', lambda bm: box(bm, 3.3, .014, .012, 0), 0, .03, 1.085); glow('stallLight', 'pink', lambda bm: box(bm, 3.46, .012, .01, 0), 0, 1.008, 1.178)
# a crate for fruit: two ends and slats
for z in (-.24, .24): put('crate', board(.34, .13, .016, .002), z, .075, 0, yaw=math.pi / 2, tilt=math.pi / 2)
for s in (-1, 1):
    for y in (.04, .105): put('crate', board(.5, .052, .008, .0015), 0, y, s * .17, tilt=math.pi / 2)
for k in range(4): put('crate', board(.5, .075, .008, .0015), 0, .012, -.125 + k * .083)

# ---------- the stage: 9.2 by 5.2 m, its floor 0.98 m above the ground ----------
STAGE = .98; proto('plate', 'wood', lambda bm: box(bm, 2.29, .05, 1.29, .004, 1), (.2, .2, .22)); proto('skirt', 'steel', lambda bm: box(bm, 2.28, .86, .03, .008, 1)); proto('skirtside', 'steel', lambda bm: box(bm, 2.58, .86, .03, .008, 1))
for i in range(4):
    x = -3.45 + i * 2.3; put('deck', 'skirt', x, .47, 2.56); put('deck', 'skirt', x, .47, -2.56)
    for j in range(4): put('deck', 'plate', x, STAGE - .025, -1.95 + j * 1.3, yaw=math.pi * ((i + j) % 2))
for s in (-1, 1):
    for z in (-1.3, 1.3): put('deck', 'skirtside', s * 4.56, .47, z, yaw=math.pi / 2)
for z in (-2.6, 2.6): proto('edge', 'alu', lambda bm: box(bm, 4.6, .07, .05, .006, 1)); put('deck', 'edge', -2.3, STAGE - .02, z); put('deck', 'edge', 2.3, STAGE - .02, z)
for s in (-1, 1): proto('edgeside', 'alu', lambda bm: box(bm, 5.2, .07, .05, .006, 1)); put('deck', 'edgeside', s * 4.6, STAGE - .02, 0, yaw=math.pi / 2)
def truss(x0, y0, z0, way, n, side=.29, step=1.15):
    """`n` pieces of a lattice of four pipes, from there along x, y or z."""
    roll, yaw = (math.pi / 2, 0) if way == 'y' else (0, 0 if way == 'x' else -math.pi / 2); chord, slant = rod(step, .024, 'alu', 7), rod(round(math.hypot(step / 2, side), 3), .011, 'alu', 5); lean = math.atan2(side, step / 2); base = Matrix.Translation(V((x0, y0, z0))) @ at(yaw=yaw, roll=roll)
    for i in range(n):
        for a, b in ((-1, -1), (-1, 1), (1, -1), (1, 1)): PIECES['rig'].append((chord, base @ at((i + .5) * step, a * side / 2, b * side / 2), 'none'))
        for half in (0, 1):
            x, tip = (i + .25 + half / 2) * step, lean * (1 if half else -1)
            for s in (-1, 1): PIECES['rig'].append((slant, base @ at(x, 0, s * side / 2, roll=tip), 'none')); PIECES['rig'].append((slant, base @ Matrix.Rotation(math.pi / 2, 4, 'X') @ at(x, 0, s * side / 2, roll=tip), 'none'))
PIECES['rig'] = []
for x in (-4.38, 4.38):
    for z in (-2.3, 2.3): truss(x, STAGE, z, 'y', 4); proto('foot', 'steel', lambda bm: box(bm, .5, .03, .5, .004, 1)); put('rig', 'foot', x, STAGE + .015, z)
    truss(x, 5.72, -2.3, 'z', 4)
for z in (-2.3, 2.3): truss(-4.6, 5.72, z, 'x', 8)
def roof(bm): skin(bm, [[(x, 5.93 + .5 * (1 - (x / 4.9) ** 2) - .05 * abs(math.sin(x * 2.73)) - .04 * math.cos(z * 2.2), z) for x in [-4.9 + 9.8 * i / 28 for i in range(29)]] for z in [-2.9 + 5.8 * j / 8 for j in range(9)]] + [[(x, 5.62 + .44 * (1 - (x / 4.9) ** 2) - .03 * abs(math.sin(x * 5.4)), 2.92) for x in [-4.9 + 9.8 * i / 28 for i in range(29)]]])
proto('openroof', 'tarp', roof, (.05, .055, .075), 60); put('rig', 'openroof')
# the wall of screens: 6 by 4 of them
proto('screen', 'steel', lambda bm: box(bm, 1.27, .94, .09, .012, 1))
for i in range(6):
    for j in range(4): put('rig', 'screen', -3.2 + i * 1.28, 1.52 + j * .95, -2.05)
proto('riser', 'steel', lambda bm: box(bm, 2.3, .25, 1.75, .012, 1)); put('rig', 'riser', .05, STAGE + .125, -.95)
# lamps that turn: on the floor and under the roof
proto('lampbase', 'steel', lambda bm: box(bm, .3, .11, .26, .02, 2)); proto('lamparm', 'steel', lambda bm: box(bm, .035, .3, .1, .012, 2)); proto('lamphead', 'steel', lambda bm: [bmesh.ops.create_cone(bm, cap_ends=True, segments=18, radius1=.125, radius2=.1, depth=.34)])
def lamp(x, y, z, up, yaw, tilt, kind):
    b = at(x, y, z, yaw, math.pi if not up else 0); head = b @ at(0, .32, 0) @ Matrix.Rotation(tilt, 4, 'X'); PIECES['rig'] += [('lampbase', b @ at(0, .055, 0), 'none'), ('lamparm', b @ at(-.155, .25, 0), 'none'), ('lamparm', b @ at(.155, .25, 0), 'none'), ('lamphead', head, 'none')]
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=18, radius1=.105, radius2=.105, depth=.012, matrix=Matrix.Translation((0, 0, -.172))); bmesh.ops.triangulate(bm, faces=bm.faces); PIECES.setdefault('rigLight', []).append((bm, head, kind))
for i in range(6): lamp(-3.5 + i * 1.4, 5.55, 2.3, False, 0, math.pi + .5, 'pink' if i % 2 else 'cyan')
for i in range(4): lamp([-3.3, -1.75, 1.75, 3.3][i], STAGE, -1.6, True, 0, math.pi - .45, 'cyan' if i % 2 else 'pink')
glow('rigLight', 'cyan', lambda bm: box(bm, 9.1, .018, .014, 0), 0, STAGE - .02, 2.63); glow('rigLight', 'pink', lambda bm: box(bm, 9.1, .012, .012, 0), 0, .07, 2.58)
for s in (-1, 1): glow('rigLight', 'cyan', lambda bm: box(bm, .012, 4.5, .012, 0), s * 4.38, 3.3, 2.3); glow('rigLight', 'cyan', lambda bm: box(bm, .025, 3.8, .03, 0), s * 3.86, 2.95, -1.99)
for y in (1.03, 4.87): glow('rigLight', 'cyan', lambda bm: box(bm, 7.74, .025, .03, 0), 0, y, -1.99)
# a stand for the keys
for s in (-1, 1): PIECES['rig'].append((rod(.98, .014, n=8), at(-3.05, STAGE + .36, .35 + s * .09, .5, roll=s * .82), 'none'))
# until then there is a sheet over all of it
def sheet(bm):
    lumps = [(-1.6, -.3, 1.1, .9, 1.25), (.2, -.5, 1.0, .8, 1.5), (1.7, -.2, .9, .9, .95), (.2, .7, 1.5, .6, .6)]; rows = []
    for j in range(31):
        z = -1.9 + 3.8 * j / 30; rows.append([])
        for i in range(53):
            x = -3.1 + 6.2 * i / 52; h = max(0, *(a[4] * max(0, 1 - max(abs(x - a[0]) / (a[2] * 1.35), abs(z - a[1]) / (a[3] * 1.5)) ** 4) ** .8 for a in lumps)); f = noise.noise(Vector((x * 2.1, z * 2.1, 3))) * .1 + abs(noise.noise(Vector((x * 4.3 + z, z * 3.1, 7)))) * .1; rows[-1].append((x + f * .3, STAGE + .015 + h * (1 - f * .8) + f * .5 * min(1, h * 3 + .25), z))
    skin(bm, rows)
proto('opensheet', 'tarp', sheet, (.16, .34, .42), 70); put('sheet', 'opensheet')

# ---------- all boards on one sheet ----------
scene.render.engine = 'CYCLES'; c = scene.cycles; prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'OPTIX'; prefs.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in prefs.devices]; c.device = 'GPU'; c.samples = 12; c.use_denoising = False
names = list(PROTO); [bpy.ops.object.select_all(action='DESELECT')]
for i, k in enumerate(names): o, mat = PROTO[k]; o.select_set(True); me = o.data; a = me.attributes.new('who', 'INT', 'FACE'); a.data.foreach_set('value', [i] * len(me.polygons)); me.uv_layers.new(name='sheet'); me.transform(Matrix.Translation((i * 10, 0, 0)))
bpy.context.view_layer.objects.active = PROTO[names[0]][0]; bpy.ops.object.join(); whole = bpy.context.object; me = whole.data
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0, area_weight=0, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
uv = np.zeros(len(me.loops) * 2, 'f'); me.uv_layers['sheet'].uv.foreach_get('vector', uv); uv = uv.reshape(-1, 2); mats = [s.material.name for s in whole.material_slots]
ROUGHLY = dict(openroof=.1, opensheet=.24, plate=.5, skirt=.3, skirtside=.3, riser=.3, screen=.4, edge=.25, edgeside=.25, opensoil=.4); which = np.zeros(len(me.polygons), 'i'); me.attributes['who'].data.foreach_get('value', which)   # large things are not looked at from so near
for p in me.polygons: uv[p.loop_start:p.loop_start + p.loop_total] *= ROUGHLY.get(names[which[p.index]], DENSE[mats[p.material_index]])
me.uv_layers['sheet'].uv.foreach_set('vector', uv.ravel()); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=.0015, rotate=True, scale=True); bpy.ops.object.mode_set(mode='OBJECT')
me.uv_layers['sheet'].uv.foreach_get('vector', uv_ := np.zeros(len(me.loops) * 2, 'f')); uv = uv_.reshape(-1, 2); area = real = 0
for p in me.polygons: q = uv[p.loop_start:p.loop_start + p.loop_total]; x, y = q.T; area += abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))) / 2; real += p.area
share = {}
for p in me.polygons: q = uv[p.loop_start:p.loop_start + p.loop_total]; x, y = q.T; k = names[which[p.index]]; share[k] = share.get(k, 0) + abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))) / 2
print('MOST', [(k, round(v, 3)) for k, v in sorted(share.items(), key=lambda e: -e[1])[:12]]); print('SHEET used', round(area, 3), 'points a metre', round(math.sqrt(area / real) * SIZE), 'boards', len(names))
scene.render.bake.margin = 6
def bake(kind, out):
    im = bpy.data.images.new(out, SIZE, SIZE); im.colorspace_settings.name = 'sRGB' if out == 'HUE' else 'Non-Color'
    for s in whole.material_slots: n = s.material.node_tree.nodes; q = n.get('BAKE') or n.new('ShaderNodeTexImage'); q.name = 'BAKE'; q.image = im; n.active = q; s.material.node_tree.links.new(n[out].outputs[0], n['Material Output'].inputs['Surface'])
    bpy.ops.object.bake(type=kind); a = np.zeros(SIZE * SIZE * 4, 'f'); im.pixels.foreach_get(a); return a.reshape(SIZE, SIZE, 4)[::-1, :, :3]   # the top first
hue, rough, normal = bake('EMIT', 'HUE'), bake('EMIT', 'SURF'), bake('NORMAL', 'Principled BSDF'); print('BAKED', hue.mean((0, 1)).round(3), rough.mean().round(3), normal[..., :2].std((0, 1)).round(3)); out = dict(own_hue=(np.clip(hue, 0, 1) * 255).round().astype('u1'), own_fine=(np.clip(np.dstack([normal[..., 0], normal[..., 1], rough[..., 0]]), 0, 1) * 255).round().astype('u1'))

# ---------- the models ----------
def arrays(me, uvs=None):
    """Three corners for each triangle: places and normals of the game, place on the sheet, face."""
    me.calc_loop_triangles(); n = len(me.loop_triangles); tri = np.zeros(n * 3, 'i'); me.loop_triangles.foreach_get('loops', tri); face = np.zeros(n, 'i'); me.loop_triangles.foreach_get('polygon_index', face); vert = np.zeros(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', vert)
    co = np.zeros(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); no = np.zeros(len(me.loops) * 3, 'f'); me.corner_normals.foreach_get('vector', no); return co.reshape(-1, 3)[vert[tri]], no.reshape(-1, 3)[tri], (uvs[tri] if uvs is not None else np.zeros((n * 3, 2))), np.repeat(face, 3)
P, N, U, face = arrays(me, uv); who = np.zeros(len(me.polygons), 'i'); me.attributes['who'].data.foreach_get('value', who); who = who[face]; P[:, 0] -= who * 10; game = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); kinds = {k: PROTO[k][1] for k in names}
for piece, items in PIECES.items():
    got = []
    for key, m, kind in items:
        if kind == 'none': q = who == names.index(key); p, n, u = P[q], N[q], U[q]; metal = METAL.get(kinds[key], 0)
        else: t = bpy.data.meshes.new('t'); key.to_mesh(t); p, n, u, _ = arrays(t); metal = 0
        m = np.array(m); r = m[:3, :3]; got.append((p @ r.T + m[:3, 3], n @ r.T, u, np.full((len(p), 2), (GLOW[kind], metal), 'f')))
    a = [np.concatenate(x) for x in zip(*got)]; out |= {f'own/{piece}/P': game(a[0]), f'own/{piece}/N': game(a[1]), f'own/{piece}/U': a[2], f'own/{piece}/W': a[3]}; print('PIECE', piece, len(a[0]) // 3, 'from', game(a[0]).min(0).round(2), 'to', game(a[0]).max(0).round(2))

# ---------- the free models with fewer corners ----------
for folder, share in dict(flower_gazania=.5, flower_ursinia=.17, periwinkle_plant=.16, shrub_sorrel_01=1, shrub_03=.4, outdoor_table_chair_set_01=.6, sofa_02=1, Television_01=1, old_tyre=.5, trashbag=.35, cardboard_box_01=.14, wicker_basket_01=.09,
                          food_apple_01=.03, food_lime_01=.02, food_pomegranate_01=.03, food_pears_asian_01=.05, wooden_lantern_01=.35, jug_01=.16, standing_chalkboard_01=.7).items():
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{SRC}/{folder}/{folder}.gltf'); bpy.context.view_layer.update()
    for o in [o for o in bpy.data.objects if o not in before and o.type == 'MESH']:
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; d = o.modifiers.new('w', 'WELD'); d.merge_threshold = 1e-5; bpy.ops.object.modifier_apply(modifier='w')
        if share < 1: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = share; bpy.ops.object.modifier_apply(modifier='d')
        m = o.data; u = np.zeros(len(m.loops) * 2, 'f'); m.uv_layers[0].uv.foreach_get('vector', u); p, n, u, f = arrays(m, u.reshape(-1, 2)); w = np.array(o.matrix_world); r = w[:3, :3]; p, n = game(p @ r.T + w[:3, 3]), game(n @ r.T); n /= np.linalg.norm(n, axis=1, keepdims=True); mi = np.zeros(len(m.polygons), 'i'); m.polygons.foreach_get('material_index', mi)
        out |= {f'raw/{folder}/{o.name}/P': p, f'raw/{folder}/{o.name}/N': n, f'raw/{folder}/{o.name}/U': u, f'raw/{folder}/{o.name}/M': np.array([s.material.name for s in o.material_slots])[mi[f]]}; print('FREE', folder, o.name, len(p) // 3, p.min(0).round(2), p.max(0).round(2))
# and the band, a file each
for name, share in {'drum-kit': .3, 'electric-guitar': .11, 'bass-guitar': .11, 'guitar-amplifier': .06, 'microphone-stand': .1, 'handheld-stage-microphone': .03, 'synthesizer-keyboard': .09, 'studio-monitor-speaker': .07}.items():
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{SRC}/buehne/mint/{name}/{name}.glb'); bpy.context.view_layer.update(); o = next(o for o in bpy.data.objects if o not in before and o.type == 'MESH'); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    d = o.modifiers.new('w', 'WELD'); d.merge_threshold = 1e-5; bpy.ops.object.modifier_apply(modifier='w'); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = share; bpy.ops.object.modifier_apply(modifier='d'); m = o.data; u = np.zeros(len(m.loops) * 2, 'f'); m.uv_layers[0].uv.foreach_get('vector', u); p, n, u, f = arrays(m, u.reshape(-1, 2)); w = np.array(o.matrix_world); r = w[:3, :3]; p, n = game(p @ r.T + w[:3, 3]), game(n @ r.T)
    out |= {f'raw/{name}/{name}/P': p, f'raw/{name}/{name}/N': n / np.linalg.norm(n, axis=1, keepdims=True), f'raw/{name}/{name}/U': u, f'raw/{name}/{name}/M': np.full(len(p), name)}; print('FREE', name, len(p) // 3, p.min(0).round(2), p.max(0).round(2))
np.savez(f'{WORK}/plaza.npz', **out)
