"""Layered parka: body shell, yoke + front panels, piping, pockets, belt, sleeves with cuffs."""
import math
from mathutils import Vector
from .loft import Loft, path_loft, grid_obj, t_at_z, tube, TAU
from .materials import flat
from .skeleton import joints
from . import mods
from .parts_head import tag

COAT_BONES = "hips,spine,chest,neck*0.5,shoulder.L*0.6,shoulder.R*0.6,thigh.L*0.35,thigh.R*0.35"


def coat_loft(shape):
    hem = shape["hem_z"]
    k = (0.84 - hem) / (0.84 - 0.50)
    lower = [(0.84 - (0.84 - z) * k, rx, ry) for z, rx, ry in ((0.50, 1.0, 1.0), (0.56, 0.975, 0.965), (0.66, 0.90, 0.90), (0.78, 0.80, 0.81))]
    keys = [(z, shape["hem_rx"] * a, shape["hem_ry"] * b, 2.3) for z, a, b in lower]
    w, c = shape["waist_rx"], shape["chest_rx"]
    keys += [(0.87, w, 0.115, 2.4), (0.95, c, 0.118, 2.5), (1.02, c + 0.006, 0.118, 2.6), (1.075, c, 0.108, 2.6),
             (1.105, 0.122, 0.094, 2.3), (1.138, 0.074, 0.070, 2.0)]
    rk = [dict(c=Vector((0, 0.012, z)), rx=rx, ry=ry, n=n) for z, rx, ry, n in keys]

    def fold(th, t):
        # soft vertical drape folds in the skirt, fading out above the waist
        f = max(0.0, 0.45 - t) / 0.45
        return 1.0 + 0.018 * f * math.sin(th * 7 + 0.6), 0.0

    return Loft(rk, rings=13, seg=18, mod=fold)


def yoke_z(th, variant):
    c = max(math.cos(th), 0.0)
    if variant == "female":
        return 1.0 - 0.07 * c ** 3
    a = min(abs(math.atan2(math.sin(th), math.cos(th))) / 1.3, 1.0)
    return 0.872 + 0.118 * a ** 0.85


def overlay(loft, name, mat, lo_fn, hi_fn, a0, a1, off=0.004, rows=8, cols=24, thick=0.004):
    grid = []
    for r in range(rows + 1):
        v = r / rows
        row = []
        for c in range(cols + 1):
            th = a0 + (a1 - a0) * c / cols
            z = lo_fn(th) + (hi_fn(th) - lo_fn(th)) * v
            row.append(loft.at(t_at_z(loft, z, th), th, off))
        grid.append(row)
    o = grid_obj(name, grid, [mat], closed_u=(a1 - a0) >= TAU - 1e-6)
    mods.solidify(o, thick)
    o["nosub"] = True
    return o


def pipe(loft, name, mat, z_fn, a0, a1, off=0.008, r=0.0045, n=36):
    pts = [loft.at(t_at_z(loft, z_fn(a0 + (a1 - a0) * i / n), a0 + (a1 - a0) * i / n),
                   a0 + (a1 - a0) * i / n, off) for i in range(n + 1)]
    o = tube(name, pts, r, [mat], seg=5, rings=n + 1)
    o["nosub"] = True
    return o


def vpipe(loft, name, mat, th, z0, z1, off=0.008, r=0.0045, n=10):
    pts = [loft.at(t_at_z(loft, z0 + (z1 - z0) * i / n, th), th, off) for i in range(n + 1)]
    o = tube(name, pts, r, [mat], seg=6, rings=n + 1)
    o["nosub"] = True
    return o


def build_coat(pal, shape, variant):
    out = []
    lf = coat_loft(shape)
    hem = shape["hem_z"]
    base = flat("coat_side", pal["coat_side"], 0.85, fabric=0.5)
    cream = flat("coat", pal["coat"], 0.85, fabric=0.5)
    trim = flat("coat_trim", pal["coat_trim"], 0.8, fabric=0.4)
    yoke = flat("coat_yoke", pal["coat_yoke"], 0.85, fabric=0.5)

    def zone(t, th):
        return 1 if lf.at(t, th).z < hem + 0.04 else 0

    body = lf.build("coat", [base, trim], mat_fn=zone)
    out.append(tag(body, COAT_BONES))
    # rolled hem gives the open edge visible thickness
    hp = [lf.at(0.0, TAU * i / 36, -0.004) for i in range(37)]
    hr = tube("hem_roll", hp, 0.011, [trim], seg=6, rings=37)
    hr["nosub"] = True
    out.append(tag(hr, COAT_BONES))
    top = lambda th: 1.128
    yz = lambda th: yoke_z(th, variant)
    out.append(tag(overlay(lf, "yoke", yoke, yz, top, 0, TAU, rows=4, cols=32), COAT_BONES))
    out.append(tag(pipe(lf, "pipe_yoke", trim, yz, 0, TAU, off=0.011), COAT_BONES))
    out.append(tag(pipe(lf, "pipe_hem", cream if variant == "female" else trim, lambda th: hem + 0.042, 0, TAU), COAT_BONES))
    if variant == "female":
        lo = lambda th: hem + 0.04
        hi = lambda th: yoke_z(th, variant) - 0.004
        out.append(tag(overlay(lf, "front_panel", cream, lo, hi, -0.72, 0.72, rows=6, cols=10), COAT_BONES))
        for s in (-1, 1):
            out.append(tag(vpipe(lf, f"pipe_panel{s}", trim, 0.72 * s, hem + 0.04, yoke_z(0.72, variant), off=0.01), COAT_BONES))
        out.append(tag(vpipe(lf, "pipe_center", trim, 0.0, hem, yoke_z(0.0, variant), off=0.01), COAT_BONES))
        out += belt(lf, pal)
    else:
        # front placket strip + small diamond emblem on the right chest
        pl = overlay(lf, "placket", trim, lambda th: hem + 0.01, lambda th: yoke_z(0.0, variant) + 0.01, -0.13, 0.13,
                     off=0.008, rows=8, cols=3, thick=0.006)
        out.append(tag(pl, COAT_BONES))
        dz = yoke_z(-0.36, variant) + 0.045
        p = lf.at(t_at_z(lf, dz, -0.36), -0.36, 0.014)
        n = lf.at_normal(t_at_z(lf, dz, -0.36), -0.36)
        dm = path_loft([p - n * 0.006, p + n * 0.002, p + n * 0.004], [(0.011, 0.018), (0.01, 0.017), (0.004, 0.007)],
                       rings=3, seg=8, front=(0, 0, 1), n=1.0)
        d = dm.build("emblem", [cream], cap1=True)
        d["nosub"] = True
        out.append(tag(d, "chest"))
    # pocket flaps
    pmat = trim if variant == "male" else base
    pz = hem + (0.11 if variant == "male" else 0.10)
    for s in (-1, 1):
        a = 0.52 * s
        o = overlay(lf, f"pocket{s}", pmat, lambda th, a=a: pz + 0.03 * (th - a) * s, lambda th, a=a: pz + 0.032 + 0.03 * (th - a) * s,
                    a - 0.2, a + 0.2, off=0.014, rows=3, cols=6, thick=0.005)
        out.append(tag(o, COAT_BONES))
    out += build_sleeves(pal, shape, variant, cream, trim, base, yoke)
    return out, lf


def belt(lf, pal):
    leather = flat("leather", pal["leather"], 0.5)
    metal = flat("metal", pal["metal"], 0.35)
    o = overlay(lf, "belt", leather, lambda th: 0.80, lambda th: 0.832, 0, TAU, off=0.016, rows=2, cols=32, thick=0.006)
    out = [tag(o, COAT_BONES)]
    p = lf.at(t_at_z(lf, 0.816), 0.0, 0.026)
    frame = [p + Vector((x, 0, z)) for x, z in ((-0.02, -0.02), (0.02, -0.02), (0.02, 0.02), (-0.02, 0.02), (-0.02, -0.02))]
    b = tube("buckle", frame, 0.0045, [metal], seg=6, rings=13)
    b["nosub"] = True
    out.append(tag(b, "hips"))
    return out


def build_sleeves(pal, shape, variant, cream, trim, side_mat, yoke):
    J = joints()
    out = []
    r = shape["sleeve_r"]
    for s, side in ((1, "L"), (-1, "R")):
        sh0, sh1 = J[f"shoulder.{side}"]
        ua, el = J[f"upper_arm.{side}"]
        _, wr = J[f"forearm.{side}"]
        d2 = (wr - el).normalized()
        pts = [sh0.lerp(sh1, 0.55), sh1, ua.lerp(el, 0.5), el, el.lerp(wr, 0.5), wr + d2 * 0.005]
        bell = 1.12 if variant == "male" else 1.04
        rad = [(r * 1.1, r * 1.1), (r * 1.08, r * 1.05), (r, r * 0.98), (r * 0.95, r * 0.95), (r * 1.04 * bell, r * bell),
               (r * 1.04 * bell, r * bell)]

        def creases(th, t):
            e = math.exp(-(((t - 0.62) / 0.12) ** 2))
            w = math.exp(-(((t - 0.9) / 0.06) ** 2))
            return 1.0 + 0.05 * e * math.sin(th * 3 + t * 40) + 0.03 * w * math.sin(th * 4), 0.0

        lf = path_loft(pts, rad, rings=10, seg=10, front=(0, -1, 0), mod=creases)
        two = variant == "female"

        def zone(t, th):
            return 1 if (two and t > 0.62) else 0

        o = lf.build(f"sleeve_{side}", [cream, side_mat], mat_fn=zone)
        bones = f"chest*0.4,shoulder.{side},upper_arm.{side},forearm.{side}"
        out.append(tag(o, bones))
        # cuff band (layered)
        # wide turned-back cuff (bell shaped on the male)
        cw = 0.07 if variant == "male" else 0.05
        flare = 1.45 if variant == "male" else 1.22
        cpts = [wr + d2 * 0.02 - d2 * cw, wr - d2 * cw * 0.3, wr + d2 * 0.012, wr + d2 * 0.02]
        cr = r * 1.08
        cl = path_loft(cpts, [(cr, cr), (cr * (1 + flare) / 2, cr * (1 + flare) / 2), (cr * flare, cr * flare),
                              (cr * flare * 0.97, cr * flare * 0.97)], rings=5, seg=14)
        c = cl.build(f"cuff_{side}", [trim])
        mods.solidify(c, 0.009, offset=-1)
        c["nosub"] = True
        out.append(tag(c, f"forearm.{side}"))
        # shoulder patch (epaulette) on the female, yoke cap on the male
        p0 = sh1 + Vector((0, 0, r * 0.95))
        ep = path_loft([p0 + Vector((-0.04 * s, 0, 0.004)), p0 + Vector((0.035 * s, 0, -0.016))],
                       [(0.03, 0.006), (0.028, 0.006)], rings=3, seg=8, front=(0, 0, 1))
        out.append(tag(ep.build(f"epaulette_{side}", [side_mat if two else yoke], cap0=True, cap1=True),
                       f"shoulder.{side},upper_arm.{side}*0.5"))
    return out
