"""Layered A-line parka: body shell, yoke + front panels, piping, pockets, belt, sleeves with plush cuffs & shoulder patches."""
import math
from mathutils import Vector
from .loft import Loft, path_loft, grid_obj, t_at_z, tube, TAU
from .materials import flat
from .skeleton import joints
from . import mods
from .parts_head import tag

COAT_BONES = "hips,spine,chest,neck*0.45,shoulder.L*0.55,shoulder.R*0.55,thigh.L*0.44,thigh.R*0.44"


def coat_loft(shape):
    hem = shape["hem_z"]
    k = (0.83 - hem) / (0.83 - 0.50)
    # Clean A-line flare from tailored waist down to open hem
    lower = [
        (0.83 - (0.83 - z) * k, rx, ry)
        for z, rx, ry in ((0.50, 1.0, 1.0), (0.56, 0.96, 0.95), (0.67, 0.88, 0.88), (0.78, 0.79, 0.80))
    ]
    keys = [(z, shape["hem_rx"] * a, shape["hem_ry"] * b, 2.3) for z, a, b in lower]
    w, c = shape["waist_rx"], shape["chest_rx"]
    keys += [
        (0.84, w, 0.112, 2.4),
        (0.94, c, 0.116, 2.5),
        (1.02, c + 0.004, 0.115, 2.5),
        (1.072, c - 0.004, 0.105, 2.5),
        (1.105, 0.118, 0.092, 2.2),
        (1.138, 0.072, 0.068, 2.0),
    ]
    rk = [dict(c=Vector((0, 0.012, z)), rx=rx, ry=ry, n=n) for z, rx, ry, n in keys]

    def fold(th, t):
        f = max(0.0, 0.42 - t) / 0.42
        return 1.0 + 0.012 * f * math.sin(th * 6 + 0.5), 0.0

    return Loft(rk, rings=13, seg=22, mod=fold)


def yoke_z(th, variant):
    c = max(math.cos(th), 0.0)
    if variant == "female":
        return 1.005 - 0.078 * c ** 2.6
    # Male crisp V-shaped chest yoke in front + curved shoulder yoke across upper back
    ang = abs(math.atan2(math.sin(th), math.cos(th)))
    a = min(ang / 1.25, 1.0)
    back_dip = 0.032 * max(0.0, (ang - 1.45) / (math.pi - 1.45)) ** 1.4
    return 0.878 + 0.118 * a ** 0.85 - back_dip


def overlay(loft, name, mat, lo_fn, hi_fn, a0, a1, off=0.004, rows=8, cols=24, thick=0.004):
    closed = (a1 - a0) >= TAU - 1e-6
    nc = cols if closed else cols + 1
    grid = []
    for r in range(rows + 1):
        v = r / rows
        row = []
        for c in range(nc):
            th = a0 + (a1 - a0) * c / cols
            z = lo_fn(th) + (hi_fn(th) - lo_fn(th)) * v
            row.append(loft.at(t_at_z(loft, z, th), th, off))
        grid.append(row)
    o = grid_obj(name, grid, [mat], closed_u=closed)
    mods.solidify(o, thick)
    o["nosub"] = True
    return o


def pipe(loft, name, mat, z_fn, a0, a1, off=0.008, r=0.0042, n=36):
    pts = [
        loft.at(t_at_z(loft, z_fn(a0 + (a1 - a0) * i / n), a0 + (a1 - a0) * i / n), a0 + (a1 - a0) * i / n, off)
        for i in range(n + 1)
    ]
    o = tube(name, pts, r, [mat], seg=5, rings=n + 1)
    o["nosub"] = True
    return o


def vpipe(loft, name, mat, th, z0, z1, off=0.008, r=0.0042, n=10):
    pts = [loft.at(t_at_z(loft, z0 + (z1 - z0) * i / n, th), th, off) for i in range(n + 1)]
    o = tube(name, pts, r, [mat], seg=6, rings=n + 1)
    o["nosub"] = True
    return o


def build_coat(pal, shape, variant):
    out = []
    lf = coat_loft(shape)
    hem = shape["hem_z"]
    base = flat("coat_side", pal["coat_side"], 0.84, fabric=0.45)
    cream = flat("coat", pal["coat"], 0.84, fabric=0.45)
    trim = flat("coat_trim", pal["coat_trim"], 0.80, fabric=0.38)
    yoke = flat("coat_yoke", pal["coat_yoke"], 0.84, fabric=0.45)

    def zone(t, th):
        return 1 if lf.at(t, th).z < hem + 0.036 else 0

    body = lf.build("coat", [base, trim], mat_fn=zone)
    out.append(tag(body, COAT_BONES))

    # Rolled bottom hem border
    hp = [lf.at(0.0, TAU * i / 36, -0.003) for i in range(37)]
    hr = tube("hem_roll", hp, 0.010, [trim], seg=6, rings=37)
    hr["nosub"] = True
    out.append(tag(hr, COAT_BONES))

    top = lambda th: 1.125
    yz = lambda th: yoke_z(th, variant)
    out.append(tag(overlay(lf, "yoke", yoke, yz, top, 0, TAU, rows=4, cols=32), COAT_BONES))
    out.append(tag(pipe(lf, "pipe_yoke", cream if variant == "male" else trim, yz, 0, TAU, off=0.010), COAT_BONES))
    out.append(tag(pipe(lf, "pipe_hem", cream if variant == "female" else trim, lambda th: hem + 0.038, 0, TAU), COAT_BONES))

    if variant == "female":
        lo = lambda th: hem + 0.038
        hi = lambda th: yoke_z(th, variant) - 0.004
        out.append(tag(overlay(lf, "front_panel", cream, lo, hi, -0.58, 0.58, rows=6, cols=10), COAT_BONES))
        for s in (-1, 1):
            out.append(tag(vpipe(lf, f"pipe_panel{s}", trim, 0.58 * s, hem + 0.038, yoke_z(0.58, variant), off=0.009), COAT_BONES))
        out.append(tag(vpipe(lf, "pipe_center", trim, 0.0, hem, yoke_z(0.0, variant), off=0.010), COAT_BONES))
        out += belt(lf, pal)
    else:
        # Male vertical center placket strip + CENTERED diamond emblem on chest V-yoke!
        pl = overlay(
            lf, "placket", trim,
            lambda th: hem + 0.01, lambda th: yoke_z(0.0, variant) + 0.008,
            -0.11, 0.11, off=0.007, rows=8, cols=3, thick=0.005,
        )
        out.append(tag(pl, COAT_BONES))
        dz = yoke_z(0.0, variant) + 0.042
        p = lf.at(t_at_z(lf, dz, 0.0), 0.0, 0.014)
        n = lf.at_normal(t_at_z(lf, dz, 0.0), 0.0)
        dm = path_loft(
            [p - n * 0.005, p + n * 0.003, p + n * 0.005],
            [(0.012, 0.020), (0.011, 0.019), (0.004, 0.007)],
            rings=3, seg=8, front=(0, 0, 1), n=1.0,
        )
        d = dm.build("emblem", [cream], cap1=True)
        d["nosub"] = True
        out.append(tag(d, "chest"))

    # Angled side pocket welts (/  \ slant: higher toward center chest, sloping down toward outer hips!)
    pmat = trim
    pz = hem + (0.145 if variant == "male" else 0.130)
    slope = 0.095 if variant == "male" else 0.075
    span = 0.22 if variant == "male" else 0.19
    for s in (-1, 1):
        a = (0.54 if variant == "male" else 0.82) * s
        o = overlay(
            lf, f"pocket{s}", pmat,
            lambda th, a=a, s=s: pz - slope * (th - a) * s,
            lambda th, a=a, s=s: pz + 0.025 - slope * (th - a) * s,
            a - span, a + span, off=0.012, rows=3, cols=6, thick=0.0045,
        )
        out.append(tag(o, COAT_BONES))

    out += build_sleeves(pal, shape, variant, cream, trim, base, yoke)
    return out, lf


def belt(lf, pal):
    leather = flat("leather", pal["leather"], 0.55)
    metal = flat("metal", pal["metal"], 0.38)
    o = overlay(lf, "belt", leather, lambda th: 0.812, lambda th: 0.842, 0, TAU, off=0.014, rows=2, cols=32, thick=0.006)
    out = [tag(o, COAT_BONES)]
    p = lf.at(t_at_z(lf, 0.827), 0.0, 0.024)
    frame = [p + Vector((x, 0, z)) for x, z in ((-0.020, -0.018), (0.020, -0.018), (0.020, 0.018), (-0.020, 0.018), (-0.020, -0.018))]
    b = tube("buckle", frame, 0.0042, [metal], seg=6, rings=13)
    b["nosub"] = True
    out.append(tag(b, "hips"))
    return out


def build_sleeves(pal, shape, variant, cream, trim, side_mat, yoke):
    J = joints()
    out = []
    r = shape["sleeve_r"]
    is_fem = variant == "female"
    for s, side in ((1, "L"), (-1, "R")):
        sh0, sh1 = J[f"shoulder.{side}"]
        ua, el = J[f"upper_arm.{side}"]
        _, wr = J[f"forearm.{side}"]
        d1 = (el - ua).normalized()
        d2 = (wr - el).normalized()

        pts = [sh0.lerp(sh1, 0.55), sh1, ua.lerp(el, 0.5), el, el.lerp(wr, 0.52), wr - d2 * 0.006]
        bell = 1.02 if variant == "male" else 1.02
        rad = [
            (r * 1.06, r * 1.06),
            (r * 1.04, r * 1.02),
            (r * 0.98, r * 0.96),
            (r * 0.94, r * 0.94),
            (r * 1.00 * bell, r * 0.98 * bell),
            (r * 1.02 * bell, r * 1.00 * bell),
        ]

        def creases(th, t):
            e = math.exp(-(((t - 0.60) / 0.12) ** 2))
            return 1.0 + 0.035 * e * math.sin(th * 3 + t * 36), 0.0

        lf = path_loft(pts, rad, rings=10, seg=12, front=(0, -1, 0), mod=creases)
        o = lf.build(f"sleeve_{side}", [cream])
        bones = f"chest*0.35,shoulder.{side},upper_arm.{side},forearm.{side}"
        out.append(tag(o, bones))

        # Plush rolled/turned-back cuff band with subtle top trim welt
        cuff_mat = side_mat if is_fem else trim
        cw = 0.048 if variant == "male" else 0.046
        cr = r * (1.10 if variant == "male" else 1.13)
        cpts = [
            wr - d2 * (cw + 0.004),
            wr - d2 * (cw * 0.75),
            wr - d2 * (cw * 0.25),
            wr + d2 * 0.008,
            wr + d2 * 0.014,
        ]
        crad = [(cr * 0.88, cr * 0.88), (cr, cr), (cr * 1.02, cr * 1.02), (cr, cr), (cr * 0.86, cr * 0.86)]
        cl = path_loft(cpts, crad, rings=6, seg=14, front=(0, -1, 0))
        c = cl.build(f"cuff_{side}", [cuff_mat], cap0=True, cap1=True)
        c["nosub"] = True
        out.append(tag(c, f"forearm.{side}"))

        if is_fem:
            # Thin tan piping ring at top of sage-teal cuff (Images 2-7)
            ring_pts = [cl.at(0.18, TAU * k / 16, 0.002) for k in range(17)]
            ct = tube(f"cuff_trim_{side}", ring_pts, 0.0032, [trim], seg=5, rings=17)
            ct["nosub"] = True
            out.append(tag(ct, f"forearm.{side}"))

        # Outer upper-sleeve curved shoulder patch (sage-teal + tan border on female; subtle tan on male)
        # Note: in sleeve Loft (t down-arm, y=-Y front), outer-top shoulder is th = -pi/2 * s!
        th_center = -math.pi * 0.5 * s
        layers = ((trim, 1.14, 0.004, 0.004), (side_mat, 1.0, 0.0065, 0.0045)) if is_fem else (( flat("pack_strap", pal["pack_strap"], 0.82, fabric=0.4), 0.90, 0.005, 0.004),)
        for li, (p_mat, scale_w, p_off, p_thk) in enumerate(layers):
            patch_grid = []
            for ri in range(6):
                fv = ri / 5
                prow = []
                t_arm = (0.11 - 0.015 * (scale_w - 1.0)) + (0.27 * scale_w) * fv
                span_a = 0.96 * scale_w * math.sin(math.pi * (0.14 + 0.80 * (1 - fv * 0.58)))
                for ci in range(9):
                    th = th_center + (ci / 8 - 0.5) * 2 * span_a
                    prow.append(lf.at(min(max(t_arm, 0.04), 0.50), th, p_off))
                patch_grid.append(prow)
            sp = grid_obj(f"shoulder_patch_{side}_{li}", patch_grid, [p_mat])
            mods.solidify(sp, p_thk)
            sp["nosub"] = True
            out.append(tag(sp, f"shoulder.{side}*0.4,upper_arm.{side}"))
    return out
