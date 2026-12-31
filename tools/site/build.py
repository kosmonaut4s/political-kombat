"""
The building site: what nobody gives away for free is built here (scaffold, fence, tower crane, board, welding drone), the rest are free models that
are only made smaller, taken apart where something moves, and put onto one sheet. How to run it and where the models come from: README.md.

  blender --background --factory-startup --python tools/site/build.py -- <raw models> <work> show    a picture of every piece
  blender --background --factory-startup --python tools/site/build.py -- <raw models> <work> <out>   site.glb, own.png and own-n.png

Places are those of the game: x along the wall, y up, z towards whoever watches, in metres.
"""
import bpy, bmesh, json, math, struct, sys
import numpy as np
from mathutils import Matrix, Vector
from pathlib import Path

argv = sys.argv[sys.argv.index('--') + 1:]; RAW, WORK, WHAT = Path(argv[0]).resolve(), Path(argv[1]).resolve(), argv[2]; SHOW = WHAT == 'show'; S = bpy.context.scene
GLOW = dict(amber=1, white=2, cyan=3, red=4, glass=5, strip=6)          # what a corner does at night, see SiteKit.ts; everything else is 0
LEVEL, BAY, DEEP, IN = 2.1, 2.4, 1.25, .3                       # metres of a floor and of a field of the scaffold, its depth, and how far it is from the wall
UNIT, SIZE, APART = 2000, 2048, 40.0
V = lambda p: Vector((p[0], -p[2], p[1]))
PIECES, LOOK, METAL, NOW = {}, {}, {}, []
for o in list(bpy.data.objects): bpy.data.objects.remove(o)


def piece(name): global NOW; NOW = PIECES[name] = []


def done(bm, mat, smooth=32):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(mat)
    for f in bm.faces: f.smooth = True
    bm.to_mesh(me); bm.free(); me.materials.append(LOOK[mat]); me.set_sharp_from_angle(angle=math.radians(smooth)); NOW.append(me); return me


def bevel(bm, edges, by, seg=1): bmesh.ops.bevel(bm, geom=list(edges), offset=by, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
def box(c, size, mat, by=.004, seg=1, turn=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(size[0], size[2], size[1]), verts=bm.verts)
    if by: bevel(bm, bm.edges, min(by, min(size) * .4), seg)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(V(c)) @ Matrix.Rotation(turn[1], 4, 'Z') @ Matrix.Rotation(-turn[2], 4, 'Y') @ Matrix.Rotation(turn[0], 4, 'X'), verts=bm.verts); return done(bm, mat)
def spin(profile, mat, at, axis='y', n=16):
    """Turned on a lathe: (radius, how far along the axis)."""
    bm = bmesh.new(); rows = []
    for r, a in profile:
        row = []
        for i in range(n if r > 1e-6 else 1): w = 2 * math.pi * i / n; c, s = r * math.cos(w), r * math.sin(w); p = {'y': (s, a, c), 'x': (a, s, c), 'z': (c, s, a)}[axis]; row.append(bm.verts.new(V([p[j] + at[j] for j in range(3)])))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            f = [a[i % len(a)], a[(i + 1) % len(a)], b[(i + 1) % len(b)], b[i % len(b)]]; f = [v for j, v in enumerate(f) if v not in f[:j]]
            if len(f) > 2: bm.faces.new(f)
    return done(bm, mat)
def rod(a, b, r, mat, n=10, caps=True):
    p, q = V(a), V(b); d = q - p; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, segments=n, radius1=r, radius2=r, depth=d.length); bmesh.ops.transform(bm, matrix=Matrix.Translation((p + q) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), verts=bm.verts); return done(bm, mat)
def bar(a, b, t, mat, by=.004):
    """A bar with corners, `t` thick, or (wide, high)."""
    w, h = t if isinstance(t, tuple) else (t, t); p, q = V(a), V(b); d = q - p; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, h, d.length), verts=bm.verts)
    if by: bevel(bm, [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co).z) > .5 * d.length], by)
    bmesh.ops.transform(bm, matrix=Matrix.Translation((p + q) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), verts=bm.verts); return done(bm, mat)
def slab(ring, y0, y1, mat, by=.01):
    """A block with this outline (x, z)."""
    bm = bmesh.new(); low, top = [[bm.verts.new(V((x, y, z))) for x, z in ring] for y in (y0, y1)]; n = len(ring); bm.faces.new(low[::-1]); bm.faces.new(top)
    for i in range(n): bm.faces.new((low[i], low[(i + 1) % n], top[(i + 1) % n], top[i]))
    if by: bevel(bm, bm.edges, by)
    return done(bm, mat)
def side(ring, x0, x1, mat, by=.01):
    """A block with this outline from the side (z, y)."""
    bm = bmesh.new(); a, b = [[bm.verts.new(V((x, y, z))) for z, y in ring] for x in (x0, x1)]; n = len(ring); bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if by: bevel(bm, bm.edges, by)
    return done(bm, mat)


# ---------- what it is made of ----------
def material(name, hue, rough, metal=0.0, wear=0.0, chip=(.05, .05, .055), dirt=.5, kind='plain', other=None, bumps=0.0, glow=None):
    m = bpy.data.materials.new(name); t = m.node_tree; n, l = t.nodes, t.links; b = n['Principled BSDF']; LOOK[name] = m; METAL[name] = metal
    def node(k, **o):
        q = n.new('ShaderNode' + k)
        for a, v in o.items(): setattr(q, a, v)
        return q
    def calc(op, *v):
        o = node('Math', operation=op)
        for i, x in enumerate(v):
            if isinstance(x, (int, float)): o.inputs[i].default_value = x
            else: l.new(x, o.inputs[i])
        return o.outputs[0]
    def mix(f, a, c):
        o = node('Mix', data_type='RGBA'); l.new(f, o.inputs[0])
        for i, x in ((6, a), (7, c)):
            if isinstance(x, tuple): o.inputs[i].default_value = (*x, 1)
            else: l.new(x, o.inputs[i])
        return o.outputs[2]
    spot = node('NewGeometry'); at = spot.outputs['Position']
    def noise(scale, detail=4, rough_=.6, stretch=None):
        o = node('TexNoise'); o.inputs['Scale'].default_value = scale; o.inputs['Detail'].default_value = detail; o.inputs['Roughness'].default_value = rough_; v = at
        if stretch: q = node('VectorMath', operation='MULTIPLY'); l.new(at, q.inputs[0]); q.inputs[1].default_value = stretch; v = q.outputs[0]
        l.new(v, o.inputs['Vector']); return o.outputs['Fac']
    def ramp(x, a, c, lo=0.0, hi=1.0): o = node('MapRange'); l.new(x, o.inputs[0]); o.inputs[1].default_value, o.inputs[2].default_value, o.inputs[3].default_value, o.inputs[4].default_value = a, c, lo, hi; return o.outputs[0]
    dark = tuple(v * .72 for v in hue); c = mix(ramp(noise(3.1, 5), .3, .72), dark, hue); r = ramp(noise(11, 5), .3, .75, rough * .8, min(1, rough * 1.25)); high = []
    if kind == 'zinc':   # flakes of zinc, and streaks where it was dragged
        o = node('TexVoronoi'); o.inputs['Scale'].default_value = 26; l.new(at, o.inputs['Vector']); s = node('SeparateColor'); l.new(o.outputs['Color'], s.inputs[0]); c = mix(ramp(s.outputs[0], 0, 1, 0, .5), c, tuple(v * 1.35 for v in hue)); r = calc('MULTIPLY_ADD', s.outputs[1], .16, calc('MULTIPLY', r, .9))
    if kind == 'wood':   # the grain runs along x
        g = noise(9, 6, .7, (.35, 9, 9)); c = mix(ramp(g, .38, .66), other, hue); c = mix(ramp(noise(2.3, 3, .5, (.4, 2.6, 2.6)), .42, .62, 0, .55), c, (.13, .115, .10)); c = mix(ramp(noise(7, 7, .75), .60, .70, 0, .7), c, (.30, .29, .27)); high.append((g, .004)); r = ramp(g, .3, .7, .62, .9)
    if kind == 'concrete': c = mix(ramp(noise(40, 8, .75), .35, .7), c, other); c = mix(ramp(noise(6, 6, .7, (1, 1, .3)), .55, .72, 0, .6), c, tuple(v * .55 for v in hue)); high += [(noise(60, 8, .8), .006), (calc('SUBTRACT', 1.0, ramp(noise(22, 3, .5), .28, .33)), -.006)]
    if bumps: high.append((noise(420, 2), bumps))
    if wear:
        soft = node('Bevel', samples=8); soft.inputs['Radius'].default_value = .012; d = node('VectorMath', operation='DOT_PRODUCT'); l.new(soft.outputs[0], d.inputs[0]); l.new(spot.outputs['Normal'], d.inputs[1])
        worn = calc('MAXIMUM', calc('MULTIPLY', ramp(d.outputs['Value'], .995, .9), ramp(noise(19, 7, .75), .47, .56)), calc('MULTIPLY', ramp(noise(13, 9, .8), .685, .70), .9)); worn = calc('MULTIPLY', worn, wear); c = mix(worn, c, chip); r = calc('MULTIPLY_ADD', worn, .25, r); high.append((worn, -.0015))
    if dirt:
        ao = node('AmbientOcclusion', samples=12); ao.inputs['Distance'].default_value = .12; grime = calc('MULTIPLY', calc('SUBTRACT', 1.0, ao.outputs['AO']), ramp(noise(12, 6), .25, .7)); c = mix(calc('MINIMUM', calc('MULTIPLY', grime, dirt * 1.7), .85), c, (.045, .036, .028)); c = mix(ramp(noise(1.7, 7, .7), .5, .8, 0, dirt * .5), c, (.12, .10, .085)); r = calc('MULTIPLY_ADD', grime, .3, r)
    up = None
    for h, far in high:
        o = node('Bump'); o.inputs['Distance'].default_value = abs(far); o.inputs['Strength'].default_value = 1; o.invert = far < 0; l.new(h, o.inputs['Height'])
        if up: l.new(up, o.inputs['Normal'])
        up = o.outputs[0]
    if up: l.new(up, b.inputs['Normal'])
    l.new(c, b.inputs['Base Color']); l.new(r, b.inputs['Roughness']); b.inputs['Metallic'].default_value = metal
    for k, v in (('HUE', c), ('ROUGH', r)): q = n.new('NodeReroute'); q.name = k; l.new(v, q.inputs[0])
    if glow and SHOW: b.inputs['Emission Color'].default_value = (*glow, 1); b.inputs['Emission Strength'].default_value = 5


material('steel', (.47, .49, .51), .42, .85, wear=.35, chip=(.16, .09, .055), kind='zinc'); material('dark', (.05, .052, .058), .5, .5, wear=.6, chip=(.2, .2, .21)); material('yellow', (.80, .43, .015), .4, wear=.9, chip=(.13, .085, .06)); material('wood', (.42, .29, .165), .8, kind='wood', other=(.24, .155, .082))
material('concrete', (.40, .39, .37), .85, kind='concrete', other=(.29, .285, .275)); material('rubber', (.028, .028, .03), .85, bumps=.002, wear=.3, chip=(.09, .088, .085)); material('redfoil', (.62, .018, .012), .3, wear=.35, chip=(.35, .30, .28)); material('whitefoil', (.74, .74, .72), .3, wear=.35, chip=(.35, .33, .3)); material('plastic', (.72, .30, .01), .35, wear=.25, dirt=.4)
material('shell', (.70, .71, .73), .33, wear=.7, chip=(.09, .09, .10), dirt=.4); material('alu', (.50, .51, .53), .38, .75, wear=.25, dirt=.3); material('glass', (.008, .012, .016), .06, dirt=0)
for k, h in dict(amber=(.75, .30, .02), white=(.8, .8, .75), cyan=(.05, .3, .36), red=(.6, .03, .02), strip=(.75, .30, .02)).items(): material(k, h, .2, dirt=0, glow=h)

# ---------- the scaffold ----------
A, B = IN, IN + DEEP; TOP = LEVEL - .06
def rosette(x, y, z): spin([(.03, -.006), (.062, -.006), (.062, .006), (.03, .006)], 'steel', (x, y, z), n=8)
def wedge(x, y, z, sx=0, sz=0): box((x + sx * .055, y, z + sz * .055), (.07 if sx else .034, .062, .07 if sz else .034), 'steel', .006); box((x + sx * .05, y + .012, z + sz * .05), (.012 if sx else .016, .12, .016 if sx else .012), 'dark', 0)
piece('frame')
for z in (A, B):
    rod((0, 0, z), (0, LEVEL, z), .0265, 'steel', 10, False); spin([(.0265, -.05), (.034, -.045), (.034, .10), (.0265, .11)], 'steel', (0, .06, z), n=10)
    for y in (.55, 1.05, 1.55, TOP): rosette(0, y, z)
rod((0, TOP, A), (0, TOP, B), .024, 'steel', 8, False); wedge(0, TOP, A, sz=1); wedge(0, TOP, B, sz=-1)
piece('foot')
for z in (A, B): box((0, .02, z), (.3, .04, .5), 'wood', .004); box((0, .045, z), (.15, .01, .15), 'steel', .002); rod((0, .04, z), (0, .2, z), .019, 'dark', 8); spin([(.02, 0), (.045, 0), (.045, .03), (.02, .03)], 'dark', (0, .15, z), n=8); rod((-.09, .165, z), (.09, .165, z), .009, 'dark', 6)
piece('bay')
for z in (A, B): rod((0, TOP, z), (BAY, TOP, z), .024, 'steel', 8, False); wedge(0, TOP, z, sx=1); wedge(BAY, TOP, z, sx=-1)
for i in range(3):
    z = A + .055 + (i + .5) * (DEEP - .11) / 3; w = (DEEP - .11) / 3 - .012; box((BAY / 2, LEVEL + .012, z), (BAY - .09, .045, w), 'wood', .004)
    for e in (.06, BAY - .06): box((e, LEVEL + .012, z), (.045, .052, w + .006), 'steel', .003); [rod((e, LEVEL + .0, z + q * w * .32), (e + (.05 if e > 1 else -.05), LEVEL - .035, z + q * w * .32), .012, 'dark', 6) for q in (-1, 1)]
box((BAY / 2, LEVEL + .13, B - .035), (BAY - .07, .15, .03), 'wood', .003); [box((e, LEVEL + .13, B - .035), (.05, .16, .036), 'yellow', .002) for e in (.07, BAY - .07)]
for y in (.55, 1.05): rod((0, LEVEL + y, B), (BAY, LEVEL + y, B), .021, 'steel', 8, False); wedge(0, LEVEL + y, B, sx=1); wedge(BAY, LEVEL + y, B, sx=-1)
for name, a, b in (('brace', 0, BAY), ('brace2', BAY, 0)): piece(name); rod((a, .06, B + .045), (b, LEVEL - .1, B + .045), .021, 'steel', 8, False); [box((x, y, B + .03), (.07, .05, .06), 'steel', .006) for x, y in ((a, .08), (b, LEVEL - .12))]
piece('ladder')
for x in (-.2, .2): bar((x, .04, B - .2), (x, LEVEL + .95, B - .2 - .72), (.024, .06), 'alu')
for i in range(10): q = (i + .7) / 10.4; rod((-.2, .04 + q * (LEVEL + .91), B - .2 - .72 * q), (.2, .04 + q * (LEVEL + .91), B - .2 - .72 * q), .015, 'alu', 6, False)
piece('post'); rod((0, 0, B), (0, 1.12, B), .0265, 'steel', 10); [rosette(0, y, B) for y in (.55, 1.05)]

# ---------- the fence, its lamp and what stands beside it ----------
piece('fence')
for y, h in ((1.0, .25), (.58, .2), (.2, .1)):
    for i in range(8): box((-.875 + i * .25, y, 0), (.249, h, .034), 'whitefoil' if (i + (y < .9)) % 2 else 'redfoil', .003 if 0 < i < 7 else .008)
    box((0, y + h / 2 + .008, 0), (2.0, .02, .04), 'whitefoil', .005); box((0, y - h / 2 - .008, 0), (2.0, .02, .04), 'whitefoil', .005)
for x in (-.8, .8): box((x, .6, -.036), (.042, 1.12, .036), 'steel', .004); slab([(x - .19, -.4), (x + .19, -.4), (x + .2, 0), (x + .19, .4), (x - .19, .4), (x - .2, 0)], 0, .11, 'rubber', .02); [box((x, .112, z), (.2, .012, .07), 'whitefoil', .003) for z in (-.3, .3)]; [box((x, y, -.055), (.07, .05, .012), 'dark', .003) for y in (1.0, .58)]
piece('lamp'); box((0, .1, 0), (.17, .17, .085), 'plastic', .015, 2); box((0, .012, 0), (.06, .05, .05), 'dark', .004); spin([(.098, -.04), (.104, -.03), (.104, .03), (.098, .04)], 'plastic', (0, .27, 0), 'z', 20); [spin([(.0, s * .062), (.05, s * .058), (.085, s * .044), (.097, s * .03)][::s], 'amber', (0, .27, 0), 'z', 20) for s in (1, -1)]
piece('stand')   # a small board for something small: two frames that lean against each other
for s in (1, -1):
    t = s * .22; [bar((x, 0, t + s * .1), (x, 1.12, s * .02), .032, 'yellow') for x in (-.33, .33)]; [bar((-.33, y, s * .02 + s * .30 * (1 - y / 1.12)), (.33, y, s * .02 + s * .30 * (1 - y / 1.12)), .028, 'yellow') for y in (.24, 1.1)]
rod((-.36, 1.12, 0), (.36, 1.12, 0), .014, 'dark', 8)

piece('spot')   # a floodlight that hangs under a floor of the scaffold and shines to +z
box((0, 0, 0), (.3, .2, .05), 'dark', .01); [box((x, 0, -.045), (.012, .17, .05), 'dark', .002) for x in (-.12, -.08, -.04, 0, .04, .08, .12)]; box((0, 0, .027), (.26, .16, .006), 'white', 0); [box((x, .05, -.01), (.012, .16, .03), 'yellow', .002) for x in (-.165, .165)]; box((0, .13, -.01), (.342, .012, .03), 'yellow', .002)

# ---------- the board: its middle is zero, 3.2 by 1.8 ----------
piece('board'); box((0, 0, -.045), (3.24, 1.84, .05), 'dark', .006)
for y in (-.95, .95): box((0, y, -.02), (3.4, .1, .12), 'alu', .012)
for x in (-1.65, 1.65): box((x, 0, -.02), (.1, 1.8, .12), 'alu', .012); [box((x, y, .045), (.06, .06, .012), 'dark', .002) for y in (-.8, 0, .8)]
for x in (-1.15, 1.15): box((x, -1.4, -.14), (.1, 5.0, .1), 'steel', .008); [box((x, y, -.09), (.2, .1, .03), 'dark', .004) for y in (-.6, .6)]
for x in (-1.05, 0, 1.05): bar((x, .96, -.02), (x, 1.22, .42), .035, 'dark'); box((x, 1.22, .46), (.42, .07, .17), 'dark', .012); box((x, 1.18, .465), (.36, .012, .12), 'white', 0)
piece('weight'); slab([(-.4, -.55), (.4, -.55), (.4, .55), (-.4, .55)], 0, .42, 'concrete', .035); [rod((x, .40, 0), (x, .5, 0), .012, 'dark', 6) for x in (-.18, .18)]; rod((-.18, .5, 0), (.18, .5, 0), .012, 'dark', 6)

# ---------- the crane: a foot, pieces of mast of 3 m, what turns on it, pieces of arm of 2.8 m ----------
R = .62
piece('foot of the crane')
for s in (1, -1): box((0, .16, s * .74), (3.1, .32, .26), 'yellow', .012); box((s * .74, .16, 0), (.26, .30, 3.1), 'yellow', .012)
for x in (-1.12, 1.12):
    for z in (-1.12, 1.12): [slab([(x - .5, z - .5), (x + .5, z - .5), (x + .5, z + .5), (x - .5, z + .5)], y, y + .4, 'concrete', .03) for y in (.33, .75)]; [rod((x + a, 1.14, z), (x + a, 1.24, z), .014, 'dark', 6) for a in (-.12, .12)]; rod((x - .12, 1.24, z), (x + .12, 1.24, z), .014, 'dark', 6); box((x, .045, z), (.5, .09, .5), 'wood', .006)
for x in (-R, R): [box((x, .5, z), (.24, .42, .24), 'yellow', .01) for z in (-R, R)]
piece('mast')
for x in (-R, R):
    for z in (-R, R): box((x, 1.5, z), (.13, 3.0, .13), 'yellow', .012); [box((x, y, z), (.17, .10, .17), 'yellow', .01) for y in (.06, 2.94)]; [spin([(.0, .0), (.024, 0), (.024, .03), (0, .03)], 'dark', (x + a * .055, .115, z + b * .055), n=6) for a in (-1, 1) for b in (-1, 1)]
for y in (.12, 1.5):
    for s in (1, -1): bar((-R, y, s * R), (R, y, s * R), .07, 'yellow'); bar((s * R, y, -R), (s * R, y, R), .07, 'yellow')
for i, y in enumerate((.12, 1.5)):
    e = 1 if i else -1; h = 1.38 if not i else 1.42
    for s in (1, -1): bar((-R * e, y, s * R), (R * e, y + h, s * R), .055, 'yellow'); bar((s * R, y, -R * e), (s * R, y + h, R * e), .055, 'yellow')
for x in (-.2, .2): rod((x, 0, -.42), (x, 3.0, -.42), .02, 'steel', 6, False)
for i in range(10): rod((-.2, .15 + i * .3, -.42), (.2, .15 + i * .3, -.42), .013, 'steel', 6, False)
box((R - .01, 1.5, R + .075), (.03, 2.6, .02), 'cyan', 0); box((R - .01, 1.5, R + .068), (.06, 2.7, .016), 'dark', 0)
piece('slew')
spin([(.0, -.02), (.92, -.02), (.92, .2), (.8, .24), (.8, .42), (0, .42)], 'yellow', (0, 0, 0), n=24); spin([(.84, .235), (.89, .25), (.89, .37), (.84, .38)], 'dark', (0, 0, 0), n=24); box((0, .48, -.1), (2.1, .1, 2.0), 'steel', .01)
C = 1.42   # the cab
side([(-.35, .30), (.75, .30), (1.08, .75), (.98, 2.05), (-.35, 2.12)], C - .62, C + .62, 'shell', .05); side([(.55, .40), (.80, .40), (1.125, .80), (1.025, 1.92), (.9, 1.94)], C - .54, C + .54, 'glass', .02); [side([(-.12, .98), (.88, .92), (.86, 1.86), (-.12, 1.9)], C + s * .60, C + s * .637, 'glass', .012) for s in (1, -1)]
box((C, 2.13, .28), (1.34, .06, 1.55), 'dark', .02); box((C, 1.9, .3), (.7, .03, .5), 'white', 0); box((C, 2.2, .9), (.5, .07, .1), 'white', .01); rod((C + .4, 2.1, -.1), (C + .4, 2.9, -.1), .012, 'dark', 6)
for x in (-.42, .42):
    bar((x, .5, -.45), (x * .25, 5.2, -.05), .13, 'yellow'); bar((x, .5, .55), (x * .25, 5.2, .05), .13, 'yellow')
    for i, q in enumerate((.2, .42, .62, .8)): k = 1 - q * .75; z0, z1 = -.45 + q * .4, .55 - q * .5; bar((x * k, .5 + q * 4.7, z0), (x * k, .5 + q * 4.7, z1), .06, 'yellow')
for q in (.2, .42, .62, .8): k = 1 - q * .75; [bar((-.42 * k, .5 + q * 4.7, z), (.42 * k, .5 + q * 4.7, z), .06, 'yellow') for z in (-.45 + q * .4, .55 - q * .5)]
spin([(0, -.12), (.2, -.12), (.2, .12), (0, .12)], 'dark', (0, 5.25, 0), 'x', 14); box((0, 5.48, 0), (.14, .06, .14), 'dark', .01); spin([(0, .2), (.05, .18), (.08, .1), (.08, 0)][::-1], 'red', (0, 5.5, 0), n=12)
for x in (-.5, .5):
    bar((x, 1.0, 0), (x, 1.0, -7.2), (.13, .17), 'yellow'); rod((x, 2.05, -.6), (x, 2.05, -5.0), .018, 'steel', 6); [rod((x, 1.05, z), (x, 2.05, z), .018, 'steel', 6) for z in (-.6, -1.7, -2.8, -3.9, -5.0)]
box((0, 1.09, -2.9), (.92, .03, 4.6), 'steel', .004); [bar((-.5, 1.0, z), (.5, 1.0, z), .09, 'yellow') for z in (-1.4, -2.8, -4.2, -5.6, -7.1)]
for i in range(3): slab([(-.75, -5.62 - i * .5), (.75, -5.62 - i * .5), (.75, -6.08 - i * .5), (-.75, -6.08 - i * .5)], -.05, 1.62, 'concrete', .03)
spin([(0, -.42), (.36, -.42), (.36, -.38), (.24, -.36), (.24, .36), (.36, .38), (.36, .42), (0, .42)], 'dark', (0, 1.5, -4.4), 'x', 16); box((.0, 1.45, -3.7), (.7, .62, .5), 'yellow', .03); box((-.2, 1.5, -2.6), (.42, .85, .7), 'shell', .03)
for x in (-.1, .1): rod((x, 5.25, 0), (x * 2, 1.98, 13.3), .02, 'dark', 6, False); rod((x, 5.25, 0), (x * 4.6, 1.1, -6.6), .02, 'dark', 6, False)
piece('jib'); P = 2.8
for x in (-.45, .45): bar((x, 1.0, 0), (x, 1.0, P), .1, 'yellow'); [box((x, 1.0, z), (.14, .14, .06), 'yellow', .008) for z in (.03, P - .03)]
bar((0, 1.9, 0), (0, 1.9, P), .11, 'yellow'); [box((0, 1.9, z), (.15, .15, .06), 'yellow', .008) for z in (.03, P - .03)]
for i in range(2):
    z = i * P / 2; bar((-.45, 1.0, z + .02), (.45, 1.0, z + .02), .05, 'yellow'); bar((-.45, 1.0, z), (.45, 1.0, z + P / 2), .045, 'yellow')
    for x in (-.45, .45): bar((x, 1.0, z), (0, 1.9, z + P / 4), .05, 'yellow'); bar((0, 1.9, z + P / 4), (x, 1.0, z + P / 2), .05, 'yellow')
box((.51, 1.0, P / 2), (.02, .03, P * .92), 'strip', 0)
piece('tip'); bar((-.45, 1.0, 0), (0, 1.35, .5), .08, 'yellow'); bar((.45, 1.0, 0), (0, 1.35, .5), .08, 'yellow'); bar((0, 1.9, 0), (0, 1.35, .5), .08, 'yellow'); spin([(0, .16), (.05, .14), (.075, .08), (.075, 0)][::-1], 'red', (0, 1.95, .02), n=12)
piece('trolley')
for s in (1, -1): bar((s * .38, .88, -.55), (s * .38, .88, .55), .09, 'dark'); [spin([(0, -.03), (.09, -.03), (.09, .03), (0, .03)], 'steel', (s * .46, 1.09 - .02, z), 'x', 12) for z in (-.42, .42)]
for z in (-.3, .3): bar((-.38, .86, z), (.38, .86, z), .08, 'dark'); spin([(0, -.05), (.16, -.05), (.13, 0), (.16, .05), (0, .05)], 'steel', (0, .84, z), 'x', 16)
piece('rope'); [rod((x, 0, 0), (x, -1, 0), .013, 'dark', 6, False) for x in (-.06, .06)]
piece('hook'); [side([(-.16, .0), (.16, 0), (.24, -.2), (.16, -.62), (-.16, -.62), (-.24, -.2)], s * .06, s * .09, 'yellow', .008) for s in (1, -1)]; spin([(0, -.05), (.2, -.05), (.16, 0), (.2, .05), (0, .05)], 'dark', (0, -.24, 0), 'x', 18); rod((-.11, -.24, 0), (.11, -.24, 0), .04, 'steel', 8); rod((0, -.6, 0), (0, -.82, 0), .045, 'steel', 8)
q = [(math.sin(a) * .13, -.95 + math.cos(a) * .13) for a in [math.radians(x) for x in range(0, 271, 30)]]; [rod((0, a[1], a[0]), (0, b[1], b[0]), .034, 'steel', 8) for a, b in zip(q, q[1:])]
piece('sling'); [rod((0, -.98, 0), (x, -2.0, z), .012, 'dark', 6, False) for x in (-.26, .26) for z in (-1.1, 1.1)]

# ---------- the drone that welds, looks to -z ----------
piece('drone'); side([(-.26, -.02), (-.18, .10), (.16, .12), (.26, .04), (.24, -.05), (-.2, -.07)], -.15, .15, 'shell', .025); side([(-.275, -.015), (-.205, .075), (-.15, .085), (-.2, -.045)], -.11, .11, 'glass', .008); box((0, -.085, .03), (.2, .05, .28), 'dark', .015); box((0, .125, .1), (.07, .02, .2), 'dark', .006)
for x in (-1, 1):
    box((x * .156, .035, .02), (.008, .016, .26), 'cyan', 0)
    for z in (-1, 1):
        c = (x * .36, .08, z * .30); rod((x * .13, .03, z * .15), (c[0], .06, c[2]), .022, 'dark', 8); spin([(.172, -.03), (.182, -.026), (.182, .026), (.172, .03), (.166, .0), (.172, -.03)], 'yellow', c, n=22); spin([(0, -.035), (.035, -.035), (.035, .02), (0, .028)], 'dark', c, n=10); [rod((c[0], .055, c[2]), (c[0] + math.cos(w) * .172, .06, c[2] + math.sin(w) * .172), .007, 'dark', 5) for w in (.6, 2.7, 4.8)]
    rod((x * .12, -.06, -.14), (x * .16, -.2, -.17), .01, 'dark', 6); rod((x * .12, -.06, .16), (x * .16, -.2, .19), .01, 'dark', 6); rod((x * .16, -.2, -.24), (x * .16, -.2, .26), .011, 'dark', 6)
spin([(0, -.045), (.04, -.03), (.045, 0), (.04, .03), (0, .045)], 'steel', (0, -.11, -.16), 'x', 12); rod((0, -.12, -.17), (0, -.2, -.44), .017, 'steel', 8); rod((0, -.2, -.44), (0, -.225, -.52), .009, 'alu', 6); rod((.03, -.09, -.05), (.012, -.19, -.42), .008, 'dark', 5); spin([(0, .05), (.024, .044), (.035, 0)][::-1], 'red', (0, .135, .12), n=10)
piece('rotor')
for w in (0, 2.094, 4.189): bar((math.cos(w) * .02, .004, math.sin(w) * .02), (math.cos(w) * .16, .008, math.sin(w) * .16), (.03, .005), 'dark', 0)

exec(compile((Path(__file__).parent / 'sheets.py').read_text(encoding='utf-8'), 'sheets.py', 'exec'))
