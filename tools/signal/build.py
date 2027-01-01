"""
The signal tower on Potsdamer Platz, built only here: a shaft with five sides, a cabin for whoever should decide, three lights across on each side, and the clocks.
It is built with the kit of the building site (tools/site/build.py and sheets.py: materials, baking, the file).

  blender --background --factory-startup --python tools/signal/build.py -- <any folder> <work> show    pictures of it
  blender --background --factory-startup --python tools/signal/build.py -- <any folder> <work> <out>   site.glb, own.png and own-n.png
  python -I tools/signal/webp.py <work> <out> public/assets/signal                                     signal.glb and its two sheets, half as fine

Places are those of the game: y up from the pavement, side 0 looks to z, in metres.
"""
from pathlib import Path
SITE = Path(__file__).resolve().parent.parent / 'site'; exec(compile((SITE / 'build.py').read_text(encoding='utf-8').split('# ---------- the scaffold ----------')[0], 'build.py', 'exec'))
ALONE = True; GLOW = dict(lensA=1, clock=2, line=3, lensR=4, room=5, lensG=6)   # see SignalTower.ts
material('green', (.022, .135, .078), .36, .15, wear=1, chip=(.20, .085, .035), dirt=.75); material('green2', (.014, .088, .054), .42, .15, wear=.9, chip=(.20, .085, .035), dirt=.8); material('granite', (.19, .185, .18), .55, kind='concrete', other=(.08, .078, .08), dirt=.7)
material('copper', (.12, .31, .245), .55, .35, wear=.8, chip=(.45, .20, .09), dirt=.6); material('brass', (.72, .44, .13), .28, .95, wear=.3, chip=(.25, .14, .05), dirt=.5); material('black', (.014, .015, .017), .34, .3, wear=.5, chip=(.2, .2, .2), dirt=.4); material('enamel', (.78, .76, .70), .22, wear=.6, chip=(.12, .05, .03), dirt=.5)
for k, h in dict(lensR=(.55, .02, .012), lensA=(.6, .26, .015), lensG=(.02, .42, .14), clock=(.85, .82, .72), line=(.1, .5, .6), room=(.75, .5, .25)).items(): material(k, h, .18, dirt=0, glow=h)

N = 5; HALF = math.pi / N; flat = lambda r: r * math.cos(HALF); wide = lambda r: 2 * r * math.sin(HALF)
def ring(r): return [(math.sin((k - .5) * 2 * HALF) * r, math.cos((k - .5) * 2 * HALF) * r) for k in range(N)]
def prism(r0, y0, r1, y1, mat, by=.02, caps=True):
    bm = bmesh.new(); a, b = [[bm.verts.new(V((x, y, z))) for x, z in ring(r)] for r, y in ((r0, y0), (r1, y1))]
    for i in range(N): bm.faces.new((a[i], a[(i + 1) % N], b[(i + 1) % N], b[i]))
    if caps: bm.faces.new(a[::-1]); bm.faces.new(b)
    if by: bevel(bm, bm.edges, by, 2)
    return done(bm, mat)
def profile(rows, mat):
    """A moulding that goes round: (radius, height) from below to above."""
    bm = bmesh.new(); all_ = [[bm.verts.new(V((x, y, z))) for x, z in ring(r)] for r, y in rows]
    for a, b in zip(all_, all_[1:]):
        for i in range(N): bm.faces.new((a[i], a[(i + 1) % N], b[(i + 1) % N], b[i]))
    return done(bm, mat, 25)
def sides(make, corners=False):
    """Does something for side 0 (or its left corner) and repeats it on all of them."""
    n = len(NOW); make(); mine = NOW[n:]
    for k in range(1, N):
        for m in mine: q = m.copy(); q.transform(Matrix.Rotation(k * 2 * HALF, 4, 'Z')); NOW.append(q)
def corner(make):
    """The same, but what is made ahead of z stands on the corners."""
    n = len(NOW); make()
    for m in NOW[n:]: m.transform(Matrix.Rotation(HALF, 4, 'Z'))
    mine = NOW[n:]
    for k in range(1, N):
        for m in mine: q = m.copy(); q.transform(Matrix.Rotation(k * 2 * HALF, 4, 'Z')); NOW.append(q)
def rivets(x0, x1, y, z, n, r=.014): [spin([(r, 0), (r * .85, r * .5), (0, r * .75)], 'green', (x0 + (x1 - x0) * i / (n - 1), y, z), 'z', 6) for i in range(n)]
def frame(w, h, y, z, t, mat, deep=.03):
    """A raised frame on a side, `w` by `h` around y."""
    for s in (-1, 1): box((s * (w - t) / 2, y, z), (t, h, deep), mat, .008); box((0, y + s * (h - t) / 2, z), (w - 2 * t, t, deep), mat, .008)

piece('tower')
# the foot: granite, and a step of it all round
prism(1.86, -.7, 1.86, .17, 'granite', .03); prism(1.68, .17, 1.62, .46, 'granite', .025)
# the base of steel with its door
B = 1.45; prism(B, .46, B, 2.2, 'green', .012); profile([(B, .46), (B + .07, .47), (B + .07, .62), (B + .02, .68), (B, .7)], 'green2'); profile([(B, 2.08), (B + .05, 2.11), (B + .05, 2.17), (B + .13, 2.24), (B + .13, 2.31), (B - .1, 2.40), (1.25, 2.46)], 'green2')
def base():
    z = flat(B); w = wide(B); frame(w - .22, 1.22, 1.4, z + .008, .075, 'green2'); rivets(-w / 2 + .15, w / 2 - .15, 1.97, z + .024, 9); rivets(-w / 2 + .15, w / 2 - .15, .83, z + .024, 9)
    for i in range(7): box(((i - 3) * .15, 1.4, z + .004), (.05, .98, .028), 'green2', .01)
sides(base)
z = flat(B)   # the door on side 0 lies before the panel
box((0, 1.33, z + .05), (.92, 1.72, .05), 'green2', .012); box((0, 1.33, z + .085), (.76, 1.56, .03), 'green', .012)
for y, h in ((1.0, .62), (1.72, .6)): frame(.6, h, y, z + .105, .05, 'green2', .02)
for y in (1.62, 1.68, 1.74, 1.80): box((0, y, z + .108), (.42, .018, .02), 'black', .004, turn=(.5, 0, 0))
spin([(.0, .05), (.022, .05), (.03, .03), (.022, .0)], 'brass', (.3, 1.34, z + .1), 'z', 12); box((.3, 1.34, z + .102), (.06, .2, .012), 'brass', .004); [spin([(.016, -.07), (.016, .07), (0, .075)], 'black', (-.4, y, z + .1), 'y', 8) for y in (.85, 1.8)]
box((0, .5, z + .3), (1.0, .1, .42), 'granite', .015)
# the shaft: panels between pilasters that carry a line of light
S_ = 1.2; prism(S_, 2.3, S_, 5.0, 'green', .012)
def shaft():
    z = flat(S_); w = wide(S_)
    frame(w - .3, 1.12, 3.06, z + .008, .06, 'green2'); [box(((i - 2) * .16, 3.06, z + .002), (.035, .92, .03), 'green2', .01) for i in range(5)]; rivets(-w / 2 + .2, w / 2 - .2, 3.595, z + .024, 7)
    box((0, 2.68, z + .028), (.86, .22, .02), 'enamel', .008); [spin([(.011, 0), (.009, .008), (0, .01)], 'brass', (s * .4, 2.68, z + .038), 'z', 6) for s in (-1, 1)]
    # the clock: its face glows, the bezel is brass, and the marks of the hours are dark
    c = (0, 4.18, z); spin([(.0, .0), (.53, .0), (.53, .05), (.5, .085), (.46, .09), (.44, .06), (.44, .045)], 'green2', c, 'z', 40); spin([(.445, .05), (.46, .098), (.435, .105), (.42, .06)], 'brass', c, 'z', 40); spin([(.43, .05), (.0, .052)], 'clock', c, 'z', 40)
    for i in range(12):
        a = i * math.pi / 6; r = .35 if i % 3 else .335; box((math.sin(a) * r, 4.18 + math.cos(a) * r, z + .056), (.022 if i % 3 else .038, .07 if i % 3 else .1, .008), 'black', 0, turn=(0, 0, -a))
    for s in (-1, 1): box((s * (w / 2 - .13), 4.18, z + .01), (.06, .95, .03), 'green2', .01)
    rivets(-w / 2 + .12, w / 2 - .12, 4.84, z + .005, 8)
sides(shaft)
corner(lambda: (box((0, 3.66, S_ - .02), (.17, 2.5, .12), 'green2', .015), box((0, 3.66, S_ + .045), (.075, 2.44, .03), 'black', .008), box((0, 3.66, S_ + .061), (.034, 2.36, .008), 'line', 0), box((0, 2.52, S_ + .0), (.24, .14, .2), 'green2', .015), box((0, 4.84, S_ + .0), (.24, .12, .2), 'green2', .015)))
# what carries the cabin
profile([(S_, 4.9), (S_ + .06, 4.93), (S_ + .06, 5.0), (S_ + .2, 5.12), (S_ + .42, 5.3), (S_ + .5, 5.34), (S_ + .5, 5.42), (S_ + .42, 5.46)], 'green2')
def bracket():
    z = flat(S_)
    for x in (-.45, .45): side([(z - .02, 4.55), (z + .05, 4.58), (z + .1, 4.9), (z + .36, 5.26), (z + .36, 5.34), (z - .02, 5.34)], x - .045, x + .045, 'green', .008)
sides(bracket)
# the cabin: a parapet, windows to all sides, and a warm room in which nobody decides anything
C = 1.64; prism(C, 5.4, C, 5.86, 'green', .012, False); profile([(C, 5.82), (C + .05, 5.84), (C + .05, 5.9), (C - .12, 5.92)], 'green2'); prism(C - .1, 5.84, C - .1, 5.9, 'black', 0); prism(.34, 5.9, .34, 6.86, 'room', 0); prism(C - .06, 6.84, C - .06, 6.9, 'room', 0)
def cabin():
    z = flat(C); w = wide(C); frame(w - .2, .34, 5.63, z + .006, .05, 'green2', .026); rivets(-w / 2 + .15, w / 2 - .15, 5.63, z + .006, 8)
    for x in (-w / 6, w / 6): box((x, 6.38, z - .05), (.045, .96, .07), 'green', .008)
    box((0, 6.62, z - .05), (w - .1, .035, .05), 'green', .006)
    # a desk with three levers, one for each that wants to have its way
    zd = flat(.86); box((0, 5.98, zd), (.98, .06, .32), 'dark', .01, turn=(.22, 0, 0))
    for i, k in enumerate(('lensR', 'lensA', 'lensG')): x = (i - 1) * .28; rod((x, 5.98, zd), (x + (i - 1) * .03, 6.2, zd + .05), .012, 'steel', 6); spin([(0, -.04), (.03, -.03), (.042, 0), (.03, .03), (0, .04)], k, (x + (i - 1) * .03, 6.22, zd + .055), 'y', 10)
sides(cabin); corner(lambda: (box((0, 6.38, C - .07), (.15, .98, .12), 'green', .015), box((0, 6.38, C - .002), (.03, .84, .012), 'line', 0)))
# above it the lights: three on each side in a black field, each with its hood
L = 1.7; profile([(C - .1, 6.84), (L + .04, 6.84), (L + .1, 6.88), (L + .1, 6.95), (L, 6.98)], 'green2'); prism(L, 6.94, L, 7.86, 'green', .012, False)
def lights():
    z = flat(L); w = wide(L); box((0, 7.42, z + .015), (w - .16, .68, .05), 'black', .02); frame(w - .1, .76, 7.42, z + .02, .05, 'green2', .07)
    for i, k in enumerate(('lensR', 'lensA', 'lensG')):
        c = ((i - 1) * .56, 7.42, z + .04); spin([(.265, .0), (.265, .045), (.235, .06), (.222, .03)], 'green2', c, 'z', 32); spin([(.225, .03), (.19, .055), (.11, .083), (0, .092)], k, c, 'z', 32)
        # the hood goes round the upper two thirds of it and is cut off slantwise
        bm = bmesh.new(); rows = [[], [], [], []]
        for j in range(21):
            a = math.radians(-118 + 236 * j / 20); far = .09 + .25 * max(0, math.cos(a * .72)) ** .8
            for q, (r, d) in zip(rows, ((.25, .03), (.25, far), (.236, far), (.236, .03))): q.append(bm.verts.new(V((c[0] + math.sin(a) * r, c[1] + math.cos(a) * r, c[2] + d))))
        for a, b in zip(rows, rows[1:] + rows[:1]): [bm.faces.new((a[j], a[j + 1], b[j + 1], b[j])) for j in range(20)]
        [bm.faces.new([q[j] for q in rows]) for j in (0, 20)]; done(bm, 'black')
sides(lights)
# the roof of copper with its seams, and what stands on it
profile([(L, 7.82), (L + .08, 7.84), (L + .22, 7.93), (L + .22, 8.02), (L + .15, 8.05)], 'green2'); prism(L + .17, 8.03, .36, 8.68, 'copper', .01); sides(lambda: box((0, 7.885, flat(L + .15)), (wide(L) * .9, .018, .03), 'line', 0, turn=(-.55, 0, 0)))
R0, R1 = L + .17, .36
corner(lambda: bar((0, 8.05, R0 - .02), (0, 8.69, R1 - .02), .05, 'copper', .01))
def seams():
    for q in (-.33, 0, .33): bar((wide(R0) * q, 8.045, flat(R0) - .01), (wide(R1) * q, 8.69, flat(R1) - .01), .024, 'copper', .004)
sides(seams)
profile([(.36, 8.66), (.42, 8.68), (.42, 8.76), (.3, 8.82), (.24, 8.98), (.3, 9.04), (.3, 9.08), (.1, 9.14)], 'copper'); spin([(.0, .0), (.1, .03), (.15, .12), (.1, .21), (0, .24)], 'brass', (0, 9.1, 0), n=18); rod((0, 9.3, 0), (0, 10.6, 0), .018, 'steel', 8)
for y, r in ((9.62, .2), (9.86, .14), (10.06, .09)): spin([(r, -.008), (r + .012, 0), (r, .008), (r - .012, 0), (r, -.008)], 'steel', (0, y, 0), n=20); [rod((math.sin(a) * r, y, math.cos(a) * r), (0, y, 0), .006, 'steel', 5, False) for a in (0, 2.09, 4.19)]
spin([(.0, -.03), (.035, -.02), (.045, .02), (.03, .07), (0, .09)], 'lensR', (0, 10.62, 0), n=12)
# the hands of the clocks, around the place they turn at
piece('hour'); box((0, .1, 0), (.042, .27, .01), 'black', .006); spin([(0, .012), (.035, .01), (.035, -.006)], 'black', (0, 0, 0), 'z', 14)
piece('minute'); box((0, .15, .012), (.028, .4, .008), 'black', .005); spin([(0, .026), (.022, .024), (.022, .006)], 'brass', (0, 0, 0), 'z', 12)

if SHOW:
    bpy.context.preferences.addons['cycles'].preferences.compute_device_type = 'OPTIX'; [setattr(d, 'use', True) for d in (bpy.context.preferences.addons['cycles'].preferences.get_devices() or bpy.context.preferences.addons['cycles'].preferences.devices)]
    S.render.engine = 'CYCLES'; S.cycles.device = 'GPU'; S.cycles.samples = 64; S.cycles.use_denoising = True
    for i, m in enumerate(PIECES['tower']): S.collection.objects.link(bpy.data.objects.new('t', m))
    for name, a in (('hour', .9), ('minute', 2.2)):
        for m in PIECES[name]:
            for k in range(N): o = bpy.data.objects.new(name, m); S.collection.objects.link(o); o.matrix_world = Matrix.Rotation(k * 2 * HALF, 4, 'Z') @ Matrix.Translation(V((0, 4.18, flat(S_) + .07))) @ Matrix.Rotation(a, 4, 'Y')
    print('TRIANGLES', {k: sum(len(p.vertices) - 2 for m in v for p in m.polygons) for k, v in PIECES.items()})
    bpy.ops.mesh.primitive_plane_add(size=60); m = bpy.data.materials.new('ground'); m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.06, .06, .07, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .3; bpy.context.object.data.materials.append(m)
    w = bpy.data.worlds.new('w'); S.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .42, .6, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8; bpy.ops.object.light_add(type='SUN', rotation=(math.radians(50), 0, math.radians(40))); bpy.context.object.data.energy = 2.5; bpy.context.object.data.angle = .2
    bpy.ops.object.camera_add(); cam = bpy.context.object; S.camera = cam; S.render.resolution_x, S.render.resolution_y = 900, 1200; S.render.image_settings.file_format = 'JPEG'
    for name, at, to, lens in (('ganz', (6.5, 2.2, 11.5), (0, 5.1, 0), 38), ('kopf', (2.6, 5.9, 5.6), (0, 7.1, 0), 42), ('fuss', (1.9, 1.7, 4.4), (0, 1.9, 0), 32)):
        cam.location = V(at); cam.data.lens = lens; cam.rotation_euler = (V(to) - V(at)).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = str(WORK / f'{name}.jpg'); bpy.ops.render.render(write_still=True)
    sys.exit()
exec(compile((SITE / 'sheets.py').read_text(encoding='utf-8'), 'sheets.py', 'exec'))
