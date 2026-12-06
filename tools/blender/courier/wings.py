"""Glide mode: translucent peach feather wings, a separate mesh toggled at runtime."""
import math
from mathutils import Vector
from .loft import ribbon, spline
from .materials import wing as wing_mat
from .parts_head import tag


def feather(name, base, direction, length, width, normal, mat, curl=0.0):
    d = direction.normalized()
    side = d.cross(normal).normalized()
    pts = [base + d * (length * f) + normal * (curl * f * f) + side * (0.01 * math.sin(f * 3)) for f in (0, 0.33, 0.66, 1.0)]
    widths = [width * 0.4, width, width * 0.8, width * 0.12]
    return ribbon(name, pts, widths, [normal] * 4, thick=0.004, rows=5, cols=3, mats=[mat], attr_fn=lambda t: t)


def build_wings(pal):
    mat = wing_mat(pal["wing"])
    out = []
    for s, side in ((1, "L"), (-1, "R")):
        root = Vector((0.07 * s, 0.17, 1.02))
        wrist = Vector((0.40 * s, 0.25, 1.27))
        tip = Vector((0.78 * s, 0.33, 1.44))
        arm = spline([root, root.lerp(wrist, 0.5) + Vector((0, 0, 0.03)), wrist, tip], 12)
        nrm = Vector((0.0, 1.0, -0.15 * 0)).normalized()
        rows = (
            # (count, length range, width, angle range deg from +X up, layer offset)
            (13, (0.24, 0.50), 0.085, (-105, 28), 0.0),
            (9, (0.14, 0.24), 0.08, (-85, 18), -0.012),
            (6, (0.08, 0.12), 0.075, (-65, 8), -0.022),
        )
        for r, (n, (l0, l1), w, (a0, a1), off) in enumerate(rows):
            for i in range(n):
                f = i / (n - 1)
                b = arm[min(int(f * (len(arm) - 1) * (0.92 if r else 1.0)), len(arm) - 1)] + nrm * off
                ang = math.radians(a0 + (a1 - a0) * f ** 0.8)
                d = Vector((math.cos(ang) * s, 0.08, math.sin(ang)))
                L = l0 + (l1 - l0) * math.sin(min(f, 0.999) * math.pi * 0.62)
                o = feather(f"feather_{side}{r}_{i}", b, d, L, w, nrm, mat, curl=0.02)
                out.append(tag(o, f"wing.{side}"))
    return out


def color_feathers(objs, pal):
    """Bake grad (0 root -> 1 tip) into the 'Col' colour attribute with alpha."""
    root = (1.0, 0.2, 0.06)
    tip = (1.0, 0.5, 0.24)
    for o in objs:
        me = o.data
        g = me.attributes.get("grad")
        col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        vals = []
        for k in range(len(me.vertices)):
            t = g.data[k].value if g else 0.5
            c = [root[j] + (tip[j] - root[j]) * t for j in range(3)]
            vals += c + [0.96 - 0.3 * t]
        col.data.foreach_set("color", vals)
