"""
The monument to the unknown form, built only here: a clipboard as high as a house on a foot of granite, a form of brass on it with fourteen boxes, and the pen on its chain.
It is built with the kit of the building site (tools/site/build.py and sheets.py: materials, baking, the file).

  blender --background --factory-startup --python tools/form/build.py -- <any folder> <work> show    pictures of it
  blender --background --factory-startup --python tools/form/build.py -- <any folder> <work> <out>   site.glb, own.png and own-n.png
  python -I tools/form/webp.py <work> <out> public/assets/form                                      form.glb and its two sheets, half as fine

Places are those of the game: y up from the lawn, the front looks to z, in metres. What is written on it the game draws: PAPER, ROWS and BOX are the same in src/world/view/city/FormMonument.ts.
"""
from pathlib import Path
SITE = Path(__file__).resolve().parent.parent / 'site'; exec(compile((SITE / 'build.py').read_text(encoding='utf-8').split('# ---------- the scaffold ----------')[0], 'build.py', 'exec'))
ALONE = True; GLOW = dict(sheet=1, line=2, lens=3, back=4, name=5, ink=6)   # see FormMonument.ts
PAPER = dict(w=8.0, y0=2.25, y1=13.5, z=.16); ROWS = dict(n=14, top=10.62, step=.5); BOX = dict(x=3.3, size=.36)
material('granite', (.055, .056, .062), .3, kind='concrete', other=(.115, .11, .115), dirt=.35); material('granite2', (.16, .157, .155), .5, kind='concrete', other=(.08, .078, .08), dirt=.6)
material('bronze', (.085, .058, .034), .42, .85, wear=1, chip=(.52, .31, .10), dirt=.5); material('bronze2', (.05, .036, .024), .5, .8, wear=.9, chip=(.45, .27, .09), dirt=.6)
material('brass', (.78, .50, .17), .2, .95, wear=.35, chip=(.34, .19, .07), dirt=.45); material('chrome', (.62, .64, .67), .14, 1, wear=.2, chip=(.2, .2, .22), dirt=.35); material('black', (.012, .013, .016), .3, .2, wear=.35, chip=(.16, .16, .17), dirt=.4)
material('blue', (.012, .035, .20), .2, .15, wear=.3, chip=(.4, .42, .46), dirt=.35); material('page', (.72, .69, .60), .55, wear=.3, chip=(.3, .27, .2), dirt=.6)
for k, h, r, m in (('sheet', (.66, .44, .17), .27, .92), ('name', (.70, .46, .17), .26, .9), ('back', (.60, .39, .15), .34, .9)): material(k, h, r, m, wear=.1, chip=(.3, .18, .07), dirt=.15)
for k, h in dict(line=(.5, .6, .9), lens=(.85, .82, .72), ink=(.1, .2, .9)).items(): material(k, h, .18, dirt=0, glow=h)

def plate(ring, z0, z1, mat, by=.02, seg=2, open_=False):
    """A plate with this outline (x, y); `open_`: without what nobody sees behind it."""
    bm = bmesh.new(); a, b = [[bm.verts.new(V((x, y, z))) for x, y in ring] for z in (z0, z1)]; n = len(ring); bm.faces.new(b)
    if not open_: bm.faces.new(a[::-1])
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if by: bevel(bm, [e for e in bm.edges if not e.is_boundary and e.calc_face_angle(0) > .6], by, seg)
    return done(bm, mat, 40)
def rounded(x0, y0, x1, y1, r, n=6):
    return [(cx + r * math.cos(a), cy + r * math.sin(a)) for cx, cy, s in ((x1 - r, y1 - r, 0), (x0 + r, y1 - r, 1), (x0 + r, y0 + r, 2), (x1 - r, y0 + r, 3)) for a in [math.pi / 2 * (s + i / n) for i in range(n + 1)]]
def hollow(out, in_, z0, z1, mat, by=.015):
    """A frame between two outlines with the same number of corners."""
    bm = bmesh.new(); v = [[bm.verts.new(V((x, y, z))) for x, y in ring] for ring in (out, in_) for z in (z0, z1)]; n = len(out)
    for a, b in ((v[0], v[1]), (v[1], v[3]), (v[3], v[2])): [bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])) for i in range(n)]
    if by: bevel(bm, [e for e in bm.edges if not e.is_boundary and e.calc_face_angle(0) > .9], by, 2)
    return done(bm, mat, 40)
def rivet(x, y, z, r=.045, mat='brass', to=1): spin([(r, 0), (r * .9, to * r * .4), (r * .5, to * r * .68), (0, to * r * .75)], mat, (x, y, z), 'z', 10)

# ---------- the foot ----------
piece('foot')
for (w, d, a, b), k in zip(((6.5, 2.9, -.7, .28), (5.95, 2.35, .28, .56), (5.4, 1.8, .56, .84)), ('granite2', 'granite2', 'granite2')): box((0, (a + b) / 2, 0), (2 * w, b - a, 2 * d), k, .03, 2)
side([(-.86, .84), (.98, .84), (.86, 1.02), (.74, 1.88), (.62, 1.96), (-.66, 1.96), (-.74, 1.86)], -4.95, 4.95, 'granite', .03)
for s in (-1, 1): box((s * 5.02, 1.36, .02), (.2, 1.1, 1.5), 'bronze2', .03, 2); [spin([(.05, 0), (.045, s * .02), (0, s * .036)], 'brass', (s * 5.12, y, z), 'x', 10) for y in (.98, 1.74) for z in (-.56, .6)]
# the line of light that runs round it, in a groove
for z in (1.84,): box((0, .875, z - .85), (10.05, .05, .05), 'line', 0)
# the foot of the pen
spin([(1.12, -.7), (1.12, .3), (1.07, .36), (.92, .36), (.92, .78), (.87, .84), (0, .84)], 'granite', (7.35, 0, .75), n=40); spin([(.98, .36), (.98, .42), (.92, .44)], 'bronze', (7.35, 0, .75), n=40); spin([(.5, .84), (.5, .9), (.42, .98), (.34, 1.16), (.3, 1.36), (.24, 1.4), (.17, 1.3)], 'brass', (7.35, 0, .75), n=32); [spin([(.032, 0), (.03, .02), (0, .03)], 'bronze2', (7.35 + math.cos(a) * .44, .89, .75 + math.sin(a) * .44), n=8) for a in [i * math.pi / 4 for i in range(8)]]
# lights that look up at it
for x, z in ((-4.5, 2.05), (-1.6, 2.05), (1.6, 2.05), (4.5, 2.05), (-3.4, -2.05), (3.4, -2.05)):
    t = -.62 if z > 0 else .62; box((x, .6, z), (.34, .06, .26), 'black', .012); [box((x + s * .15, .72, z), (.03, .24, .1), 'black', .01) for s in (-1, 1)]
    n = len(NOW); spin([(.0, -.1), (.1, -.1), (.13, -.04), (.13, .12), (.115, .13)], 'black', (0, 0, 0), n=20); spin([(.115, .11), (.0, .118)], 'lens', (0, 0, 0), n=20); [box((0, -.02 + i * .035, 0), (.3 - i * .0, .012, .012), 'black', 0) for i in range(3)]
    for m in NOW[n:]: m.transform(Matrix.Translation(V((x, .8, z))) @ Matrix.Rotation(t, 4, 'X'))
piece('name'); plate(rounded(-4.2, 1.08, 4.2, 1.72, .05, 2), .0, .05, 'name', .012); [rivet(s * 4.08, y, .05, .03) for s in (-1, 1) for y in (1.18, 1.62)]
for m in NOW: m.transform(Matrix.Translation(V((0, 1.08, .865))) @ Matrix.Rotation(-.139, 4, 'X') @ Matrix.Translation(V((0, -1.08, 0))))

# ---------- the board ----------
piece('back of it'); W, Y0, Y1 = 4.62, 1.9, 14.35
plate(rounded(-W, Y0, W, Y1, .42), -.02, -.2, 'bronze2', .03, 2, True)
for x in (-2.9, 0, 2.9): box((x, 7.9, -.26), (.34, 11.4, .14), 'bronze', .025, 2); [rivet(x, 2.6 + i * .95, -.33, .05, 'brass', -1) for i in range(12) if x or not 5 < i < 9]
for y in (4.2, 11.9): box((0, y, -.25), (8.5, .28, .12), 'bronze', .025, 2)
for x in (-2.9, 2.9): bar((x, .9, -1.5), (x, 7.2, -.3), (.2, .26), 'bronze', .03); box((x, .9, -1.45), (.5, .14, .5), 'bronze2', .02); box((x, 7.25, -.36), (.44, .5, .14), 'bronze2', .03)
plate(rounded(-2.35, 8.1, 2.35, 9.9, .08, 3), -.33, -.4, 'back', .015); [rivet(s * 2.2, y, -.4, .035, 'bronze', -1) for s in (-1, 1) for y in (8.25, 9.75)]
piece('board')
hollow(rounded(-W, Y0, W, Y1, .42), rounded(-3.86, 2.36, 3.86, 13.9, .1), -.03, .1, 'bronze', .03); hollow(rounded(-W - .02, Y0 - .02, W + .02, Y1 + .02, .44), rounded(-W + .07, Y0 + .07, W - .07, Y1 - .07, .36), -.21, .125, 'bronze2', .02)
hollow(rounded(-W - .035, Y0 - .035, W + .035, Y1 + .035, .455), rounded(-W + .02, Y0 + .02, W - .02, Y1 - .02, .4), -.075, -.02, 'line', 0)
for x in (-4.3, 4.3): [rivet(x, 2.5 + i * 1.2, .1, .05) for i in range(10)]
spin([(0, -.09), (.05, -.08), (.09, -.03), (.09, .03), (.05, .08), (0, .09)], 'brass', (4.74, 13.5, .0), 'z', 14)   # where the chain hangs
# what is attached to the form, a little crooked
for turn, dx, z in ((.011, .07, .11), (-.007, -.05, .13)): plate([(x * math.cos(turn) - (y - 8) * math.sin(turn) + dx, 8 + (y - 8) * math.cos(turn) + x * math.sin(turn)) for x, y in ((-4.02, 2.16), (4.02, 2.16), (4.02, 13.4), (-4.02, 13.4))], z - .01, z + .008, 'page', 0, 1, True)
# the form: one corner has been turned over by everybody who was here
piece('form'); p = PAPER; nx, ny = 40, 56; bm = bmesh.new(); rows = [[], []]
def lay(x, y, up):
    far = ((4 - x) + (y - p['y0'])) / math.sqrt(2); over = 1.35 - far; z = p['z'] + up; 
    if over <= 0: return V((x, y, z))
    r, a = .55, min(over / .55, 2.3); s, back = math.sin(a) * r, over - math.sin(a) * r; return V((x - back / math.sqrt(2), y + back / math.sqrt(2), z + (1 - math.cos(a)) * r))
xs = [-p['w'] / 2 + p['w'] * i / nx for i in range(nx + 1)]; ys = [p['y0'] + (p['y1'] - p['y0']) * j / ny for j in range(ny + 1)]
v = [[bm.verts.new(lay(x, y, 0)) for x in xs] for y in ys]
for j in range(ny):
    for i in range(nx): bm.faces.new((v[j][i], v[j][i + 1], v[j + 1][i + 1], v[j + 1][i]))
me = bpy.data.meshes.new('sheet'); [setattr(f, 'smooth', True) for f in bm.faces]; bm.normal_update(); bm.to_mesh(me); bm.free(); me.materials.append(LOOK['sheet']); NOW.append(me)
piece('boxes'); b = BOX
for i in range(ROWS['n']):
    y = ROWS['top'] - i * ROWS['step']; h = b['size'] / 2; hollow(rounded(b['x'] - h - .05, y - h - .05, b['x'] + h + .05, y + h + .05, .05, 2), rounded(b['x'] - h, y - h, b['x'] + h, y + h, .02, 2), p['z'] - .01, p['z'] + .055, 'brass', .01)
hollow(rounded(-3.72, 3.72, 3.72, 11.0, .06, 2), rounded(-3.66, 3.78, 3.66, 10.94, .04, 2), p['z'] - .01, p['z'] + .03, 'brass', .006)

# ---------- the clip ----------
piece('clip')
side([(.17, 12.86), (.24, 12.84), (.46, 13.2), (.6, 13.62), (.56, 14.0), (.42, 14.24), (.3, 14.3), (.3, 14.24), (.37, 14.18), (.5, 13.96), (.54, 13.62), (.41, 13.24), (.2, 12.94)], -2.35, 2.35, 'chrome', .012)
for s in (-1, 1): side([(.14, 12.96), (.24, 12.86), (.45, 13.2), (.585, 13.62), (.545, 13.99), (.41, 14.22), (.3, 14.28), (.14, 14.28)], min(s * 2.31, s * 2.37), max(s * 2.31, s * 2.37), 'chrome', .008)
plate(rounded(-2.7, 13.55, 2.7, 14.75, .16, 4), .1, .17, 'bronze', .02)
spin([(0, -2.78), (.16, -2.76), (.2, -2.66), (.2, -2.5), (.15, -2.46), (.15, 2.46), (.2, 2.5), (.2, 2.66), (.16, 2.76), (0, 2.78)], 'brass', (0, 14.34, .36), 'x', 28)
# the coils of its spring, and the two levers that nobody can press
for s in (-1, 1):
    for i in range(9): x = s * (1.05 + i * .085); spin([(.2 + .035 * math.cos(a), .035 * math.sin(a)) for a in [k * math.pi / 4 for k in range(9)]], 'chrome', (x, 14.34, .36), 'x', 20)
    pts = [(s * (1.95 - .0 * a) - s * .62 * (1 - math.cos(a)) / 1, 14.42 + 1.05 * math.sin(a / 2) ** .8 if a else 14.42, .36 + .28 * math.sin(a / 2)) for a in [k * math.pi / 12 for k in range(13)]]
    ring = [(s * 1.95, 14.4, .38), (s * 1.95, 15.0, .56), (s * 1.9, 15.2, .62), (s * 1.78, 15.34, .66), (s * 1.6, 15.38, .67), (s * 1.0, 15.38, .67), (s * .82, 15.34, .66), (s * .7, 15.2, .62), (s * .65, 15.0, .56), (s * .65, 14.4, .38)]
    for a, c in zip(ring, ring[1:]): rod(a, c, .055, 'chrome', 12, True)
    for q in ring[1:-1]: spin([(0, -.055), (.04, -.04), (.055, 0), (.04, .04), (0, .055)], 'chrome', q, 'y', 10)
spin([(.3, 0), (.34, .02), (.34, .07), (.3, .09), (.24, .09), (.22, .05)], 'brass', (0, 13.66, .54), 'z', 32); spin([(.24, .03), (0, .035)], 'black', (0, 13.66, .54), 'z', 32); [rivet(x, 14.58, .17, .05) for x in (-2.5, 2.5)]; [rivet(x, 13.72, .17, .05) for x in (-2.55, 2.55)]

# ---------- the pen on its chain ----------
piece('pen'); n = len(NOW)
spin([(0, 0), (.03, .01), (.035, .05), (.03, .09)], 'ink', (0, 0, 0), n=20); spin([(.03, .08), (.05, .12), (.06, .3), (.1, .34), (.2, .95), (.25, 1.2), (.26, 1.24)], 'brass', (0, 0, 0), n=32)
spin([(.26, 1.24), (.3, 1.28), (.31, 1.4)] + [q for i in range(8) for q in ((.31, 1.42 + i * .16), (.285, 1.45 + i * .16), (.285, 1.51 + i * .16), (.31, 1.54 + i * .16))] + [(.31, 2.74), (.295, 2.78)], 'black', (0, 0, 0), n=36)
spin([(.295, 2.78), (.32, 2.8), (.32, 2.9), (.3, 2.93)], 'brass', (0, 0, 0), n=36); spin([(.3, 2.93), (.305, 3.0), (.3, 5.4), (.29, 5.5)], 'blue', (0, 0, 0), n=36); spin([(.29, 5.48), (.325, 5.52), (.325, 5.72), (.29, 5.76)], 'brass', (0, 0, 0), n=36); spin([(.29, 5.75), (.28, 7.0), (.24, 7.14), (.2, 7.18), (.13, 7.19)], 'blue', (0, 0, 0), n=36); spin([(.13, 7.16), (.13, 7.52), (.11, 7.58), (0, 7.6)], 'brass', (0, 0, 0), n=24)
box((0, 6.2, .42), (.14, 1.7, .05), 'chrome', .018, 2); box((0, 7.02, .33), (.14, .1, .2), 'chrome', .02, 2); spin([(0, -.05), (.05, -.035), (.07, 0), (.05, .035), (0, .05)], 'chrome', (0, 5.42, .39), 'y', 12)
spin([(.1, -.02), (.12, 0), (.1, .02), (.08, 0), (.1, -.02)], 'chrome', (0, 7.68, 0), 'z', 20)
LEAN = Matrix.Translation(V((7.35, .96, .75))) @ Matrix.Rotation(.0, 4, 'X') @ Matrix.Rotation(-.1, 4, 'Y')
for m in NOW[n:]: m.transform(LEAN)
piece('chain'); q = LEAN @ V((0, 7.78, 0)); A, B = (q.x, q.z, -q.y), (4.74, 13.5, .0); long = 8.4; flat = math.hypot(B[0] - A[0], B[2] - A[2]); rise = B[1] - A[1]
lo, hi = .05, 40.0   # the curve a chain hangs in
for _ in range(80):
    c = (lo + hi) / 2
    if 2 * c * math.sinh(flat / (2 * c)) > math.sqrt(long ** 2 - rise ** 2): lo = c
    else: hi = c
u0 = flat / 2 - c * math.asinh(rise / (2 * c * math.sinh(flat / (2 * c)))); far, t, u, pts = 0, 0, 0, []
hang = lambda u: A[1] + c * (math.cosh((u - u0) / c) - math.cosh(u0 / c))
while u < flat:
    if far >= t: pts.append((A[0] + (B[0] - A[0]) * u / flat, hang(u), A[2] + (B[2] - A[2]) * u / flat)); t += .185
    step_ = .0005; far += math.hypot(step_, hang(u + step_) - hang(u)); u += step_
for k in pts: spin([(0, -.07), (.05, -.05), (.07, 0), (.05, .05), (0, .07)], 'chrome', k, 'y', 10)
for a, d in zip(pts, pts[1:]): rod(a, d, .018, 'chrome', 5, False)
print('CHAIN', len(pts), 'lowest', round(min(k[1] for k in pts), 2), 'pen top', [round(x, 2) for x in A])

if SHOW:
    bpy.context.preferences.addons['cycles'].preferences.compute_device_type = 'OPTIX'; [setattr(d, 'use', True) for d in (bpy.context.preferences.addons['cycles'].preferences.get_devices() or bpy.context.preferences.addons['cycles'].preferences.devices)]
    S.render.engine = 'CYCLES'; S.cycles.device = 'GPU'; S.cycles.samples = 48; S.cycles.use_denoising = True
    for name, ms in PIECES.items():
        for m in ms: S.collection.objects.link(bpy.data.objects.new(name, m))
    print('TRIANGLES', {k: sum(len(p.vertices) - 2 for m in v for p in m.polygons) for k, v in PIECES.items()})
    bpy.ops.mesh.primitive_plane_add(size=90); m = bpy.data.materials.new('ground'); m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.05, .08, .04, 1); bpy.context.object.data.materials.append(m)
    w = bpy.data.worlds.new('w'); S.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .42, .6, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9; bpy.ops.object.light_add(type='SUN', rotation=(math.radians(50), 0, math.radians(40))); bpy.context.object.data.energy = 2.5
    bpy.ops.object.camera_add(); cam = bpy.context.object; S.camera = cam; S.render.image_settings.file_format = 'JPEG'
    for name, at, to, lens, size in (('ganz', (9, 2.2, 27), (.9, 7.6, 0), 34, (1000, 1100)), ('clip', (4.5, 11.5, 7.5), (.4, 13.4, 0), 34, (1100, 800)), ('fuss', (7.5, 2.1, 9), (3.2, 2.4, 0), 30, (1100, 800)), ('hinten', (-10, 2.4, -22), (.5, 7, 0), 32, (1000, 1000))):
        cam.location = V(at); cam.data.lens = lens; cam.rotation_euler = (V(to) - V(at)).to_track_quat('-Z', 'Y').to_euler(); S.render.resolution_x, S.render.resolution_y = size; S.render.filepath = str(WORK / f'{name}.jpg'); bpy.ops.render.render(write_still=True)
    sys.exit()
exec(compile((SITE / 'sheets.py').read_text(encoding='utf-8'), 'sheets.py', 'exec'))
