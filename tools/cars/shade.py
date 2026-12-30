"""How much of the sky every corner of a body sees, and which corners belong to a wheel. Both go into the free second number of _INFO, so the files keep their size:
shade (0 to 255) + 256 * wheel (0 none, 1 steers, 2 does not, 3 steers the other way because it is at the back).
   blender --background --factory-startup --python tools/cars/shade.py -- public/assets/cars/cars.glb public/assets/cars/rides.glb
May run again over its own result."""
import json, math, struct, sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

RAYS, FAR = 96, 0.9
# as WHEELS in CarsShape.ts: metres to the axles, and the radius
WHEELS = dict(taxi=(1.0, -1.0, .37), racer=(1.72, 0, .29), van=(1.76, -1.66, .39), patrol=(1.44, -1.44, .42), bus=(2.95, -1.9, .6), retro=(1.06, -1.08, .3), sweeper=(-1.42, 0, .4), stage=(1.62, -1.78, .36))
TYPES = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4'}
SIZES = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}
SKIN = 13
golden = math.pi * (3 - math.sqrt(5))
BALL = [Vector((math.cos(i * golden) * math.sqrt(1 - z * z), math.sin(i * golden) * math.sqrt(1 - z * z), z)) for i in range(RAYS) for z in [1 - (2 * i + 1) / RAYS]]

for path in sys.argv[sys.argv.index('--') + 1:]:
    data = bytearray(open(path, 'rb').read())
    n = struct.unpack('<I', data[12:16])[0]
    gltf = json.loads(data[20:20 + n])

    def view(i):
        a = gltf['accessors'][i]; v = gltf['bufferViews'][a['bufferView']]; d = np.dtype(TYPES[a['componentType']]); c = SIZES[a['type']]
        return np.ndarray((a['count'], c), d, data, 28 + n + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', d.itemsize * c), d.itemsize))

    for node in gltf['nodes']:
        if 'mesh' not in node: continue
        p = gltf['meshes'][node['mesh']]['primitives'][0]
        if '_INFO' not in p['attributes']: continue
        name = node['name'].split('.')[0]; info = view(p['attributes']['_INFO'])
        at = [Vector([float(c) / 1000 for c in v]) for v in view(p['attributes']['POSITION'])]; up = [Vector([float(c) for c in v]).normalized() for v in view(p['attributes']['NORMAL'])]
        tree = BVHTree.FromPolygons(at, [tuple(int(k) for k in t) for t in view(p['indices']).reshape(-1, 3)])
        front, back, r = WHEELS.get(name, (0, 0, 0)) if path.endswith('cars.glb') else (0, 0, 0); wide = max(abs(v.x) for v in at if v.y < 2 * r) if r else 0; seen = []; wheels = 0
        for i, (v, u) in enumerate(zip(at, up)):
            if info[i, 0] != SKIN: continue
            free, all_ = 0.0, 1e-9
            for b in BALL:
                w = b.dot(u)
                if w <= 0.05: continue
                hit = tree.ray_cast(v + u * 0.012, b, FAR)[3]; all_ += w
                free += w * (1 if hit is None else (hit / FAR) ** 0.7)
            shade = round(255 * free / all_); seen.append(shade); wheel = 0
            for axle in (front, back) if r else ():
                if axle and abs(v.x) > wide - 0.42 and math.hypot(v.z - axle, v.y - r) < r * (1.2 if name in ('van', 'bus', 'retro', 'sweeper', 'stage') else 1.03): wheel = 3 if axle == front and front < 0 else 1 if axle == front else 2
            wheels += wheel > 0; info[i, 1] = shade + 256 * wheel
        if seen: print('SHADE', node['name'], 'mean', round(sum(seen) / len(seen)), 'least', min(seen), 'wheel corners', wheels, 'out to', round(wide, 2))
    open(path, 'wb').write(data)
