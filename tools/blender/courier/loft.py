"""Procedural surface builders: ring lofts, ribbons, surface patches.

Blender space: Z up, character faces -Y, character's left = +X.
Angle theta on a ring: 0 = ring 'front' axis (y), +90deg = ring 'x' axis.
"""
import math
import bpy
from mathutils import Vector

TAU = math.tau


def V(*a):
    return Vector(a if len(a) == 3 else a[0])


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mesh_obj(name, verts, faces, mats=None, face_mats=None, smooth=True, attrs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate(clean_customdata=False)
    me.update()
    for m in mats or []:
        me.materials.append(m)
    if face_mats:
        me.polygons.foreach_set("material_index", face_mats[: len(me.polygons)])
    me.polygons.foreach_set("use_smooth", [smooth] * len(me.polygons))
    for key, vals in (attrs or {}).items():
        at = me.attributes.new(key, "FLOAT", "POINT")
        at.data.foreach_set("value", vals)
    return link(bpy.data.objects.new(name, me))


def _cr(p0, p1, p2, p3, t):
    t2, t3 = t * t, t * t * t
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)


def spline(keys, n):
    """Catmull-Rom resample a list of equal-shaped tuples/Vectors to n samples."""
    out = []
    m = len(keys) - 1
    for i in range(n):
        u = i / (n - 1) * m
        k = min(int(u), m - 1)
        t = u - k
        p = [keys[max(k - 1, 0)], keys[k], keys[k + 1], keys[min(k + 2, m)]]
        if isinstance(keys[0], Vector):
            out.append(_cr(*p, t))
        else:
            out.append(tuple(_cr(*(q[j] for q in p), t) for j in range(len(keys[0]))))
    return out


def superell(v, n):
    return math.copysign(abs(v) ** (2.0 / n), v)


class Loft:
    """Rings along a path. ring = dict(c=Vector, rx, ry, n=2, up=Vector front hint).

    mod(theta, t) -> (radial_scale, along_offset) adds folds, seams, dips.
    """

    def __init__(self, keys, rings=24, seg=24, front=(0, -1, 0), mod=None, tilt=None):
        self.seg = seg
        cs = spline([k["c"] for k in keys], rings)
        rad = spline([(k["rx"], k["ry"], k.get("n", 2.0)) for k in keys], rings)
        fr = spline([Vector(k.get("front", front)) for k in keys], rings)
        self.rings = []
        for i in range(rings):
            a, b = cs[max(i - 1, 0)], cs[min(i + 1, rings - 1)]
            t = (b - a).normalized()
            y = (fr[i] - t * fr[i].dot(t)).normalized()
            x = t.cross(y)
            self.rings.append((cs[i], t, x, y, rad[i]))
        self.mod = mod

    def point(self, i, theta, off=0.0):
        c, t, x, y, (rx, ry, n) = self.rings[i]
        s, along = (1.0, 0.0)
        if self.mod:
            s, along = self.mod(theta, i / (len(self.rings) - 1))
        d = x * (rx * s * superell(math.sin(theta), n)) + y * (ry * s * superell(math.cos(theta), n))
        p = c + d + t * along
        if off:
            p = p + self.normal(i, theta) * off
        return p

    def normal(self, i, theta):
        e = 1e-3
        j = min(max(i, 1), len(self.rings) - 2)
        du = self.point(j, theta + e) - self.point(j, theta - e)
        dv = self.point(j + 1, theta) - self.point(j - 1, theta)
        return du.cross(dv).normalized()

    def at(self, t, theta, off=0.0):
        """Point at continuous t in [0,1]."""
        u = t * (len(self.rings) - 1)
        i = min(int(u), len(self.rings) - 2)
        f = u - i
        p = self.point(i, theta, off).lerp(self.point(i + 1, theta, off), f)
        return p

    def at_normal(self, t, theta):
        i = min(max(int(round(t * (len(self.rings) - 1))), 0), len(self.rings) - 1)
        return self.normal(i, theta)

    def build(self, name, mats=None, mat_fn=None, cap0=False, cap1=False, th0=0.0, th1=TAU, closed=True, attr_fn=None):
        seg = self.seg
        cols = seg if closed else seg + 1
        verts, faces, fm, at = [], [], [], {}
        R = len(self.rings)
        for i in range(R):
            for j in range(cols):
                th = th0 + (th1 - th0) * j / seg
                verts.append(self.point(i, th))
        for i in range(R - 1):
            for j in range(seg):
                j2 = (j + 1) % cols
                faces.append((i * cols + j, i * cols + j2, (i + 1) * cols + j2, (i + 1) * cols + j))
                if mat_fn:
                    th = th0 + (th1 - th0) * (j + 0.5) / seg
                    fm.append(mat_fn((i + 0.5) / (R - 1), th % TAU))
        for flag, i, sign in ((cap0, 0, -1), (cap1, R - 1, 1)):
            if not flag:
                continue
            ring = [i * cols + j for j in range(cols)]
            c = sum((verts[k] for k in ring), Vector()) / len(ring)
            verts.append(c + self.rings[i][1] * sign * (flag if isinstance(flag, float) else 0.0))
            ci = len(verts) - 1
            for j in range(seg):
                a, b = ring[j], ring[(j + 1) % cols]
                faces.append((b, a, ci) if sign < 0 else (a, b, ci))
                if mat_fn:
                    fm.append(mat_fn(0.0 if sign < 0 else 1.0, th0 + (th1 - th0) * (j + 0.5) / seg))
        attrs = None
        if attr_fn:
            vals = [attr_fn(k // cols / (R - 1) if k < R * cols else (0.0 if k == R * cols else 1.0)) for k in range(len(verts))]
            attrs = {"grad": vals}
        return mesh_obj(name, verts, faces, mats, fm or None, attrs=attrs)


def path_loft(points, radii, rings=20, seg=16, front=(0, -1, 0), n=2.0, mod=None):
    """Loft along a path. radii: list of (rx, ry) per key point."""
    keys = [dict(c=V(p), rx=r[0], ry=r[1], n=n, front=front) for p, r in zip(points, radii)]
    return Loft(keys, rings, seg, front, mod)


def grid_obj(name, grid, mats=None, mat_fn=None, closed_u=False, attr_fn=None):
    """grid: rows (v) of columns (u) of Vectors. Builds quads."""
    R, C = len(grid), len(grid[0])
    verts = [p for row in grid for p in row]
    faces, fm = [], []
    cu = C if closed_u else C - 1
    for i in range(R - 1):
        for j in range(cu):
            j2 = (j + 1) % C
            faces.append((i * C + j, i * C + j2, (i + 1) * C + j2, (i + 1) * C + j))
            if mat_fn:
                fm.append(mat_fn((i + 0.5) / (R - 1), (j + 0.5) / cu))
    attrs = {"grad": [attr_fn(k // C / (R - 1)) for k in range(len(verts))]} if attr_fn else None
    return mesh_obj(name, verts, faces, mats, fm or None, attrs=attrs)


def patch(loft, name, t0, t1, a0, a1, off, rows=6, cols=8, shape=None, mats=None):
    """Surface patch over a loft region, offset along normal. shape(u,v)->(t,theta) override."""
    grid = []
    for r in range(rows + 1):
        v = r / rows
        row = []
        for c in range(cols + 1):
            u = c / cols
            if shape:
                t, th = shape(u, v)
            else:
                t, th = t0 + (t1 - t0) * v, a0 + (a1 - a0) * u
            row.append(loft.at(t, th, off))
        grid.append(row)
    return grid_obj(name, grid, mats)


def ribbon(name, points, widths, normals, thick=0.01, rows=24, cols=4, tip=None, mats=None, attr_fn=None):
    """Flat strip along a path. normals: face normal hint per key. tip: number of feather points at end."""
    P = spline([V(p) for p in points], rows)
    W = spline([(w,) for w in widths], rows)
    N = spline([V(n) for n in normals], rows)
    top, bot = [], []
    for i in range(rows):
        a, b = P[max(i - 1, 0)], P[min(i + 1, rows - 1)]
        t = (b - a).normalized()
        nrm = (N[i] - t * N[i].dot(t)).normalized()
        side = t.cross(nrm)
        rt, rb = [], []
        for c in range(cols + 1):
            u = c / cols - 0.5
            p = P[i] + side * (u * W[i][0])
            if tip and i >= rows - 3:
                k = (rows - 1 - i) / 3.0
                lobe = abs(math.sin((c / cols) * math.pi * tip))
                p = p + t * (W[i][0] * 0.45 * lobe * (1 - k))
            edge = 1.0 - (2 * abs(u)) ** 4 * 0.6
            rt.append(p + nrm * thick * 0.5 * edge)
            rb.append(p - nrm * thick * 0.5 * edge)
        top.append(rt)
        bot.append(rb)
    # stitch top and reversed bottom into one closed-ish sheet (wrap around edges)
    grid = [row_t + list(reversed(row_b)) for row_t, row_b in zip(top, bot)]
    return grid_obj(name, grid, mats, closed_u=True, attr_fn=attr_fn)


def t_at_z(loft, z, th=0.0):
    """Binary-search the loft parameter t whose point at angle th has height z (loft must rise in z)."""
    lo, hi = 0.0, 1.0
    for _ in range(30):
        mid = (lo + hi) / 2
        if loft.at(mid, th).z < z:
            lo = mid
        else:
            hi = mid
    return lo


def tube(name, pts, r, mats, seg=6, rings=None):
    lf = path_loft(pts, [(r, r)] * len(pts), rings=rings or max(4, len(pts)), seg=seg)
    return lf.build(name, mats, cap0=True, cap1=True)
