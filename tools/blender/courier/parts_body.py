"""Gloved hands, trousers, ankle wraps, boots."""
import math
from mathutils import Vector
from .loft import Loft, path_loft, TAU
from .materials import flat
from .skeleton import joints
from .parts_head import tag


def build_hands(pal):
    J = joints()
    skin = flat("skin", pal["skin"], 0.6)
    out = []
    for s, side in ((1, "L"), (-1, "R")):
        wr, tip = J[f"hand.{side}"]
        d = (tip - wr).normalized()
        L = 0.105
        pts = [wr - d * 0.035, wr + d * 0.01, wr + d * 0.045, wr + d * 0.07, wr + d * 0.095, wr + d * L]
        rad = [(0.022, 0.026), (0.019, 0.032), (0.018, 0.038), (0.016, 0.037), (0.013, 0.03), (0.006, 0.014)]

        def fingers(th, t):
            if t < 0.55:
                return 1.0, 0.0
            k = min(1.0, (t - 0.55) / 0.12)
            c = math.cos(th)
            dip = sum(math.exp(-(((c - g) / 0.09) ** 2)) for g in (-0.45, 0.05, 0.5))
            return 1.0 - 0.22 * k * dip * abs(math.sin(th)), 0.0

        front = Vector((0, -1, 0))
        lf = path_loft(pts, rad, rings=7, seg=8, front=front, mod=fingers)
        out.append(tag(lf.build(f"hand_{side}", [skin], cap1=True), f"hand.{side},forearm.{side}*0.3"))
        # thumb from the front edge of the palm, angled forward and down
        b = wr + d * 0.025 + Vector((0, -0.028, 0))
        tp = [b, b + d * 0.02 + Vector((0, -0.016, 0)), b + d * 0.045 + Vector((0, -0.02, 0))]
        th = path_loft(tp, [(0.012, 0.012), (0.011, 0.011), (0.006, 0.006)], rings=5, seg=6, front=(-s, 0, 0))
        out.append(tag(th.build(f"thumb_{side}", [skin], cap1=True), f"hand.{side}"))
    return out


def build_legs(pal, shape, variant):
    J = joints()
    pants = flat("pants", pal["pants"], 0.85, fabric=0.45)
    wrap = flat("wrap", pal["wrap"], 0.9, fabric=0.6)
    boot = flat("boot", pal["boot"], 0.55)
    sole = flat("sole", pal["sole"], 0.7)
    out = []
    pel = [dict(c=Vector((0, 0.01, z)), rx=rx, ry=ry, n=2.3) for z, rx, ry in
           ((0.64, 0.10, 0.085), (0.69, 0.145, 0.105), (0.76, 0.152, 0.112), (0.88, 0.148, 0.11))]
    o = Loft(pel, rings=4, seg=12).build("pelvis", [pants], cap0=0.02)
    o["nosub"] = True
    out.append(tag(o, "hips,thigh.L*0.4,thigh.R*0.4"))
    th, kn, an = shape["thigh_r"], shape["knee_r"], shape["ankle_r"]
    baggy = variant == "male"
    for s, side in ((1, "L"), (-1, "R")):
        hip, knee = J[f"thigh.{side}"]
        _, ank = J[f"shin.{side}"]
        top = hip + Vector((-0.012 * s, 0, 0.05))
        pts = [top, hip, hip.lerp(knee, 0.5), knee, knee.lerp(ank, 0.45), ank + Vector((0, 0, 0.16)), ank + Vector((0, 0, 0.1))]
        calf = kn * (1.0 if baggy else 1.04)
        rad = [(th * 1.05, th), (th, th * 0.98), (th * 0.92, th * 0.9), (kn, kn), (calf, calf * 1.02),
               (an * (1.25 if baggy else 1.05), an * (1.25 if baggy else 1.05)), (an, an)]

        def folds(thh, t):
            e = math.exp(-(((t - 0.5) / 0.07) ** 2))
            g = math.exp(-(((t - 0.85) / 0.08) ** 2)) * (1.6 if baggy else 0.8)
            return 1.0 + 0.035 * e * math.sin(thh * 3 + 1) + 0.05 * g * math.sin(thh * 5 + t * 50), 0.0

        lf = path_loft(pts, rad, rings=11, seg=10, mod=folds)
        bones = f"hips*0.5,thigh.{side},shin.{side}"
        out.append(tag(lf.build(f"leg_{side}", [pants]), bones))
        # ankle wraps: diagonal bands
        a = ank + Vector((0, 0, 0.0))

        def spiral(thh, t):
            return 1.0 + 0.09 * max(0.0, math.sin(thh - t * TAU * 3.2)) ** 3, 0.0

        wk = [dict(c=a + Vector((0, 0, z)), rx=r, ry=r) for z, r in
              ((0.07, an * 1.02), (0.12, an * 1.05), (0.17, an * 1.06), (0.205, an * 1.0))]
        o = Loft(wk, rings=11, seg=14, mod=spiral).build(f"wrap_{side}", [wrap])
        o["nosub"] = True
        out.append(tag(o, f"shin.{side}"))
        # boot: vertical loft with forward toe
        bx = Vector((0.09 * s, 0.022, 0.0))
        K = [(0.205, 0.0, 0.058, 0.058), (0.19, 0.0, 0.065, 0.066), (0.172, 0.0, 0.058, 0.060), (0.12, -0.004, 0.056, 0.062),
             (0.08, -0.024, 0.058, 0.08), (0.054, -0.05, 0.06, 0.098), (0.036, -0.056, 0.061, 0.104), (0.024, -0.056, 0.058, 0.1)]
        bk = [dict(c=bx + Vector((0, y, z)), rx=rx, ry=ry, n=2.2) for z, y, rx, ry in K]
        out.append(tag(Loft(bk, rings=8, seg=10).build(f"boot_{side}", [boot], cap1=False, cap0=0.004),
                       f"shin.{side}*0.6,foot.{side},toe.{side}"))
        SK = [(0.0, 0.058, 0.098), (0.004, 0.065, 0.106), (0.022, 0.066, 0.108), (0.032, 0.062, 0.104), (0.036, 0.055, 0.096)]
        sk = [dict(c=bx + Vector((0, -0.056, z)), rx=rx, ry=ry, n=2.4) for z, rx, ry in SK]
        o = Loft(sk, rings=3, seg=12).build(f"sole_{side}", [sole], cap0=True)
        out.append(tag(o, f"foot.{side},toe.{side}"))
    return out
