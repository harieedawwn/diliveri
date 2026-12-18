"""Sculpted gloved hands (broad back facing outward, curved thumb), trousers, shin wraps, Grav-Ready boots."""
import math
from mathutils import Vector
from .loft import Loft, path_loft, TAU
from .materials import flat
from .skeleton import joints
from .parts_head import tag


def build_hands(pal, variant="female"):
    J = joints()
    skin = flat("skin", pal["skin"], rough=0.80, spec=0.2)
    sc = 1.24 if variant == "male" else 1.0
    out = []
    for s, side in ((1, "L"), (-1, "R")):
        wr, tip = J[f"hand.{side}"]
        d = (tip - wr).normalized()
        # Orient glove palm inward toward thigh (-X * s) and slightly forward (-Y),
        # so from the front view we see a sculpted 3D gloved hand with curled fingers + thumb!
        inward = Vector((-0.82 * s, -0.57, 0.0)).normalized()
        fwd = d.cross(inward).normalized() * s

        # Sculpted glove palm pad
        p_pts = [
            wr - d * (0.024 * sc),
            wr + d * (0.010 * sc),
            wr + d * (0.032 * sc) + inward * (0.002 * sc),
            wr + d * (0.050 * sc) + inward * (0.005 * sc),
        ]
        p_rad = [(0.023 * sc, 0.020 * sc), (0.029 * sc, 0.020 * sc), (0.031 * sc, 0.019 * sc), (0.026 * sc, 0.015 * sc)]
        palm = path_loft(p_pts, p_rad, rings=5, seg=10, front=inward).build(f"hand_{side}", [skin], cap1=True)
        out.append(tag(palm, f"hand.{side},forearm.{side}*0.25"))

        # Four gently curled rounded fingers (crisp silhouette without melting together)
        f_specs = (
            ("idx", 0.019, 0.039, 0.0085),
            ("mid", 0.006, 0.044, 0.0090),
            ("rng", -0.007, 0.040, 0.0085),
            ("pnk", -0.019, 0.032, 0.0075),
        )
        for fname, f_off, flen, fr in f_specs:
            fb = wr + d * (0.044 * sc) + fwd * (f_off * sc) + inward * (0.005 * sc)
            fpts = [
                fb - d * (0.005 * sc),
                fb + d * (flen * 0.48 * sc) + inward * (0.006 * sc),
                fb + d * (flen * sc) + inward * (0.016 * sc),
            ]
            frad = [(fr * 1.05 * sc, fr * sc), (fr * 0.96 * sc, fr * 0.92 * sc), (fr * 0.72 * sc, fr * 0.70 * sc)]
            fo = path_loft(fpts, frad, rings=4, seg=7, front=inward).build(f"finger_{fname}_{side}", [skin], cap1=True)
            fo["nosub"] = True
            out.append(tag(fo, f"hand.{side}"))

        # Distinct sculpted opposable thumb on front-inner edge of the glove
        b = wr + d * (0.016 * sc) + fwd * (0.023 * sc) + inward * (0.009 * sc)
        tp = [
            b,
            b + d * (0.022 * sc) + fwd * (0.012 * sc) + inward * (0.006 * sc),
            b + d * (0.043 * sc) + fwd * (0.008 * sc) + inward * (0.013 * sc),
        ]
        th = path_loft(tp, [(0.012 * sc, 0.011 * sc), (0.011 * sc, 0.010 * sc), (0.008 * sc, 0.008 * sc)], rings=4, seg=7, front=inward)
        to = th.build(f"thumb_{side}", [skin], cap1=True)
        to["nosub"] = True
        out.append(tag(to, "thumb.R,hand.R*0.15" if side == "R" else f"hand.{side}"))
    return out


def build_legs(pal, shape, variant):
    J = joints()
    pants = flat("pants", pal["pants"], 0.85, fabric=0.45)
    wrap = flat("wrap", pal["wrap"], 0.88, fabric=0.55)
    dark_ank = flat("skin", pal["skin"], 0.82, spec=0.2)
    boot = flat("boot", pal["boot"], 0.62)
    sole = flat("sole", pal["sole"], 0.72)
    out = []

    # Slimmer internal pelvis so it never pokes through coat waist in any pose
    pel = [
        dict(c=Vector((0, 0.01, z)), rx=rx, ry=ry, n=2.3)
        for z, rx, ry in ((0.66, 0.086, 0.072), (0.72, 0.106, 0.082), (0.78, 0.106, 0.082), (0.84, 0.104, 0.078))
    ]
    o = Loft(pel, rings=4, seg=12).build("pelvis", [pants], cap0=0.02)
    o["nosub"] = True
    out.append(tag(o, "hips,thigh.L*0.4,thigh.R*0.4"))

    th, kn, an = shape["thigh_r"], shape["knee_r"], shape["ankle_r"]
    baggy = variant == "male"
    for s, side in ((1, "L"), (-1, "R")):
        hip, knee = J[f"thigh.{side}"]
        _, ank = J[f"shin.{side}"]
        top = hip + Vector((-0.012 * s, 0, 0.05))

        if baggy:
            # Male: relaxed tapered trousers gathered smoothly into a clean cuff at z~0.24
            cuff_z = ank + Vector((0, -0.004, 0.155))
            pts = [top, hip, hip.lerp(knee, 0.5), knee, knee.lerp(ank, 0.42), cuff_z + Vector((0, 0, 0.04)), cuff_z]
            rad = [
                (th * 0.78, th * 0.76),
                (th * 0.88, th * 0.86),
                (th * 0.95, th * 0.94),
                (kn * 1.04, kn * 1.02),
                (kn * 1.06, kn * 1.06),
                (an * 1.28, an * 1.28),
                (an * 0.94, an * 0.94),
            ]
            lf = path_loft(pts, rad, rings=11, seg=12)
            out.append(tag(lf.build(f"leg_{side}", [pants], cap1=True), f"hips*0.45,thigh.{side},shin.{side}"))

            # Clean slim dark ankle shaft connecting trouser cuff down into boot collar
            ak_pts = [ank + Vector((0, -0.004, 0.05)), ank + Vector((0, -0.004, 0.185))]
            ak = path_loft(ak_pts, [(an * 0.86, an * 0.86), (an * 0.86, an * 0.86)], rings=4, seg=12)
            ao = ak.build(f"ankle_{side}", [dark_ank])
            ao["nosub"] = True
            out.append(tag(ao, f"shin.{side}"))
        else:
            # Female: tapered trousers gathered below knee + seamless tucked overlap into slim shin wraps
            cuff_top = ank + Vector((0, -0.003, 0.235))
            tuck_end = ank + Vector((0, -0.003, 0.195))
            pts = [top, hip, hip.lerp(knee, 0.52), knee, cuff_top + Vector((0, 0, 0.03)), cuff_top, tuck_end]
            rad = [
                (th * 1.04, th),
                (th, th * 0.98),
                (th * 0.94, th * 0.92),
                (kn * 1.02, kn * 1.00),
                (kn * 0.96, kn * 0.95),
                (an * 1.12, an * 1.12),
                (an * 0.88, an * 0.88),
            ]
            lf = path_loft(pts, rad, rings=11, seg=12)
            out.append(tag(lf.build(f"leg_{side}", [pants], cap1=True), f"hips*0.45,thigh.{side},shin.{side}"))

            def wrap_bands(thh, t):
                return 1.0 + 0.062 * abs(math.sin(t * math.pi * 5.0 + 0.28 * math.sin(thh))), 0.0

            wk = [
                dict(c=ank + Vector((0, -0.004, z)), rx=r, ry=r)
                for z, r in ((0.065, an * 0.94), (0.125, an * 0.98), (0.185, an * 1.02), (0.238, an * 1.05))
            ]
            wo = Loft(wk, rings=16, seg=14, mod=wrap_bands).build(f"wrap_{side}", [wrap], cap1=True)
            wo["nosub"] = True
            out.append(tag(wo, f"shin.{side}"))

        # Sculpted Grav-Ready Boot: trim ankle shaft, plush top collar cuff & rounded toe box
        bx = Vector((0.088 * s, 0.020, 0.0))
        K = [
            (0.172, -0.004, 0.052, 0.054),
            (0.145, -0.005, 0.053, 0.057),
            (0.095, -0.016, 0.054, 0.072),
            (0.058, -0.048, 0.058, 0.096),
            (0.036, -0.055, 0.060, 0.102),
            (0.022, -0.055, 0.057, 0.098),
        ]
        bk = [dict(c=bx + Vector((0, y, z)), rx=rx, ry=ry, n=2.2) for z, y, rx, ry in K]
        out.append(tag(Loft(bk, rings=8, seg=12).build(f"boot_{side}", [boot], cap1=False, cap0=0.004), f"shin.{side}*0.50,foot.{side},toe.{side}"))

        # Distinct top collar cuff around boot opening
        CK = [
            (0.190, -0.004, 0.058, 0.060),
            (0.184, -0.004, 0.065, 0.066),
            (0.156, -0.004, 0.064, 0.065),
            (0.148, -0.004, 0.055, 0.058),
        ]
        ck = [dict(c=bx + Vector((0, y, z)), rx=rx, ry=ry, n=2.3) for z, y, rx, ry in CK]
        co = Loft(ck, rings=5, seg=14).build(f"boot_cuff_{side}", [boot], cap0=True, cap1=True)
        co["nosub"] = True
        out.append(tag(co, f"shin.{side}*0.75,foot.{side}*0.25"))

        SK = [(0.0, 0.058, 0.098), (0.004, 0.065, 0.106), (0.022, 0.066, 0.108), (0.030, 0.062, 0.104), (0.034, 0.055, 0.096)]
        sk = [dict(c=bx + Vector((0, -0.055, z)), rx=rx, ry=ry, n=2.4) for z, rx, ry in SK]
        so = Loft(sk, rings=5, seg=14).build(f"sole_{side}", [sole], cap0=True, cap1=True)
        so["nosub"] = True
        out.append(tag(so, f"foot.{side},toe.{side}"))
    return out
