"""Cloth that falls on a person. A garment is a grid of corners; what is pinned goes with the bones, everything else hangs, and the way it lies at the end stays."""
import bpy, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from person import V

G = lambda v: np.array((v.x, v.z, -v.y))


def points(o, evaluated=True):
    """The corners of an object as it is now, in the axes of the game, and its faces."""
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()) if evaluated else o; me = e.to_mesh() if evaluated else o.data
    q = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', q); q = q.reshape(-1, 3) @ np.array(o.matrix_world.to_3x3()).T + np.array(o.matrix_world.translation); f = [tuple(p.vertices) for p in me.polygons]
    if evaluated: e.to_mesh_clear()
    return np.stack([q[:, 0], q[:, 2], -q[:, 1]], -1), f


def tree(*objects):
    P, F, n = [], [], 0
    for o in objects: p, f = points(o); P += [V(q) for q in p]; F += [[i + n for i in t] for t in f]; n += len(p)
    return BVHTree.FromPolygons(P, F)


def reach(t, c, d, far=.6, miss=.1):
    """How far it is from inside out to the surface."""
    c, d = V(c), V(d).normalized(); best = None; o = c
    for _ in range(6):                                  # the last surface that is met, not the first
        h = t.ray_cast(o, d, far)
        if h[0] is None: break
        best = (h[0] - c).length; o = h[0] + d * .002
        if best > far: break
    return best if best and best < far else miss


def grid(f, nu, nv, closed=False):
    """f(u, v) with both from 0 to 1. Rows go along v."""
    m = nu if closed else nu + 1; P = np.array([f(i / nu, j / nv) for j in range(nv + 1) for i in range(m)]); F = [(j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i) for j in range(nv) for i in range(nu)]
    return P, F, np.array([(i / nu, j / nv) for j in range(nv + 1) for i in range(m)])


def solid(o, thick=.006, outer=.003, friction=20):
    if not o.modifiers.get('hit'): o.modifiers.new('hit', 'COLLISION')
    c = o.collision; c.thickness_outer = outer; c.thickness_inner = thick; c.cloth_friction = friction; c.damping = .4


def drape(name, P, F, pin=None, person=None, W=None, frames=80, start=1, stiff=25, bend=2, mass=.35, quality=8, grow=0, air=1, own=None, near=.005, soft=1, wind=None, pressure=None):
    """`pin`: 0…1 for every corner. `grow`: how much more cloth there is than room for it, which makes folds. Gives back a still object."""
    if person is not None: o = person.mesh(name, P, F, W)
    else: me = bpy.data.meshes.new(name); me.from_pydata([V(p) for p in P], [], F); me.shade_smooth(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    sc = bpy.context.scene; m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = quality; s.mass = mass; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff * .6; s.bending_stiffness = bend; s.tension_damping = s.compression_damping = s.shear_damping = 12; s.bending_damping = 2; s.air_damping = air
    if grow: s.shrink_min = -grow
    if pin is not None:
        g = o.vertex_groups.new(name='pin')
        for i, k in enumerate(pin):
            if k > 0: g.add([i], float(k), 'REPLACE')
        s.vertex_group_mass = 'pin'; s.pin_stiffness = soft
    if pressure: s.use_pressure = True; s.uniform_pressure_force = pressure
    c = m.collision_settings; c.use_collision = True; c.distance_min = near; c.collision_quality = 3; c.use_self_collision = own is not None
    if own is not None: c.self_distance_min = own
    m.point_cache.frame_start = start; m.point_cache.frame_end = start + frames
    for f in range(start, start + frames + 1): sc.frame_set(f)
    P, F = points(o); bpy.data.objects.remove(o); return still(name, P, F)


def still(name, P, F):
    me = bpy.data.meshes.new(name); me.from_pydata([V(p) for p in P], [], F); me.shade_smooth(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
