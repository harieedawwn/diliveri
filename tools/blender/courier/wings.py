"""Glide mode: plush sweeping coral-to-cream feathered wings toggled at runtime."""
import math
from mathutils import Vector
from .loft import ribbon, spline
from .materials import wing as wing_mat
from .parts_head import tag


def feather(name, base, direction, length, width, normal, mat, curl=0.0, up_sweep=0.0):
    d = direction.normalized()
    pts = [
        base + d * (length * f) + normal * (curl * f * f) + Vector((0, 0, up_sweep * (f ** 1.8)))
        for f in (0, 0.35, 0.70, 1.0)
    ]
    widths = [width * 0.58, width * 1.06, width * 0.90, width * 0.30]
    return ribbon(name, pts, widths, [normal] * 4, thick=0.006, rows=6, cols=3, mats=[mat], attr_fn=lambda t: t)


def build_wings(pal):
    mat = wing_mat(pal["wing"])
    out = []
    for s, side in ((1, "L"), (-1, "R")):
        root = Vector((0.060 * s, 0.145, 1.06))
        mid = Vector((0.28 * s, 0.195, 1.15))
        wrist = Vector((0.52 * s, 0.23, 1.28))
        tip = Vector((0.78 * s, 0.27, 1.50))
        arm = spline([root, mid, wrist, tip], 16)
        nrm = Vector((0.0, 1.0, -0.08)).normalized()
        rows = (
            # Primary flight feathers: sweeping curved silhouette matching Image 5 & model sheets
            (13, (0.26, 0.54), 0.106, (-96, 36), 0.0, 0.055),
            # Secondary overlapping mid-coverts
            (10, (0.16, 0.29), 0.096, (-80, 22), -0.014, 0.025),
            # Plush inner shoulder coverts emerging directly from scarf cowl
            (7, (0.10, 0.17), 0.090, (-62, 12), -0.026, 0.010),
        )
        for r, (n, (l0, l1), w, (a0, a1), off, sweep) in enumerate(rows):
            for i in range(n):
                f = i / (n - 1)
                b = arm[min(int(f * (len(arm) - 1) * (0.90 if r else 1.0)), len(arm) - 1)] + nrm * off
                ang = math.radians(a0 + (a1 - a0) * (f ** 0.78))
                d = Vector((math.cos(ang) * s, 0.05, math.sin(ang)))
                L = l0 + (l1 - l0) * math.sin(min(f, 0.999) * math.pi * 0.65)
                o = feather(f"feather_{side}{r}_{i}", b, d, L, w, nrm, mat, curl=0.020, up_sweep=sweep * f)
                o["wing_layer"] = r
                out.append(tag(o, f"wing.{side}"))
    return out


def color_feathers(objs, pal):
    """Bake rich coral -> sunset peach -> warm cream-gold gradient into 'Col' vertex attribute."""
    # Linear RGB matching coral scarf (#e46347) -> sunset peach (#f79c5e) -> luminous cream (#fff0be)
    c_root = (0.76, 0.125, 0.062)
    c_mid = (0.91, 0.33, 0.115)
    c_tip = (1.0, 0.85, 0.50)
    for o in objs:
        me = o.data
        g = me.attributes.get("grad")
        layer = o.get("wing_layer", 0)
        layer_scale = 1.0 if layer == 0 else (0.72 if layer == 1 else 0.48)
        col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        vals = []
        for k in range(len(me.vertices)):
            raw_t = g.data[k].value if g else 0.5
            t = min(1.0, max(0.0, raw_t * layer_scale))
            if t < 0.55:
                u = t / 0.55
                rgb = [c_root[j] + (c_mid[j] - c_root[j]) * u for j in range(3)]
            else:
                u = (t - 0.55) / 0.45
                rgb = [c_mid[j] + (c_tip[j] - c_mid[j]) * u for j in range(3)]
            alpha = 0.98 - 0.14 * (raw_t ** 1.6)
            vals += rgb + [alpha]
        col.data.foreach_set("color", vals)
