"""Plush layered coral scarf cowl (subtle warm stars), magnetic parcel pack, straps, satchel."""
import math
from mathutils import Vector
from .loft import Loft, ribbon, t_at_z, tube, TAU
from .materials import flat, glow
from .skeleton import SCARF_TAIL
from .parts_head import tag


def star(name, p, n, size, mat):
    """Four-point flat diamond star inlay."""
    up = Vector((0, 0, 1)) if abs(n.z) < 0.9 else Vector((0, 1, 0))
    x = n.cross(up).normalized()
    y = x.cross(n).normalized()
    verts, faces = [p + n * 0.0018], []
    for k in range(8):
        a = k / 8 * TAU
        r = size if k % 2 == 0 else size * 0.34
        verts.append(p + (x * math.cos(a) + y * math.sin(a)) * r + n * 0.001)
    for k in range(8):
        faces.append((0, 1 + k, 1 + (k + 1) % 8))
    from .loft import mesh_obj
    o = mesh_obj(name, verts, faces, [mat], smooth=False)
    o["nosub"] = True
    return o


def build_scarf(pal):
    out = []
    sc = flat("scarf", pal["scarf"], 0.80, fabric=0.55, color2=pal["scarf_tip"])
    # Subtle warm star inlay (strength=0.95 stays below bloom blowout so stars look crisp & painted, never blurry white!)
    gm = glow(pal["star"], 0.95, "GlowStar")

    # Cozy 2-roll overlapping wrap-around cowl dipping neatly under chin in front
    K = [
        (1.042, 0.162, 0.145),
        (1.078, 0.178, 0.158),
        (1.116, 0.168, 0.150),
        (1.150, 0.146, 0.132),
        (1.178, 0.120, 0.110),
    ]
    keys = [dict(c=Vector((0, 0.014, z)), rx=rx, ry=ry, n=2.1) for z, rx, ry in K]

    def folds(th, t):
        # Two smooth diagonal scarf wrap rolls
        roll_wave = 0.042 * math.sin(t * math.pi * 2.2 + 0.35 * math.sin(th))
        front_dip = -0.038 * max(math.cos(th), 0.0) ** 2 * t
        return 1.0 + roll_wave, front_dip

    cowl = Loft(keys, rings=9, seg=20, mod=folds)
    o = cowl.build("scarf_cowl", [sc])
    out.append(tag(o, "neck,chest*0.65,head*0.18"))

    top = [cowl.point(len(cowl.rings) - 1, TAU * k / 28, -0.008) for k in range(29)]
    roll = tube("scarf_roll", top, 0.018, [sc], seg=7, rings=29)
    roll["nosub"] = True
    out.append(tag(roll, "neck,head*0.25"))

    # Crisp small 4-point star inlays along the diagonal front fold
    for k, (th, t) in enumerate(((-0.22, 0.44), (-0.52, 0.60), (-0.82, 0.42), (0.30, 0.66))):
        p = cowl.at(t, th, 0.0035)
        out.append(tag(star(f"star_wrap{k}", p, cowl.at_normal(t, th), 0.010 + 0.003 * (k % 2), gm), "neck,chest*0.5"))

    # Baked tail for standalone Blender preview renders (collapsed in-game where physical ScarfRibbon takes over)
    nrm = [Vector((-0.25, 1.0, 0.1)).normalized()] * len(SCARF_TAIL)
    widths = [0.10, 0.11, 0.115, 0.12, 0.13, 0.14]
    o = ribbon("scarf_tail", SCARF_TAIL, widths, nrm, thick=0.014, rows=24, cols=6, tip=3, mats=[sc], attr_fn=lambda t: t)
    o["nosub"] = True
    out.append(tag(o, "chain:scarf"))
    for k, f in enumerate((0.3, 0.5, 0.68, 0.84)):
        i = f * (len(SCARF_TAIL) - 1)
        a = SCARF_TAIL[int(i)].lerp(SCARF_TAIL[min(int(i) + 1, len(SCARF_TAIL) - 1)], i - int(i))
        off = Vector((0.012 * math.sin(k * 2.3), 0, 0))
        n = nrm[0]
        out.append(tag(star(f"star_tail{k}", a + off - n * 0.009, -n, 0.012 + 0.003 * (k % 2), gm), "chain:scarf"))
        out.append(tag(star(f"star_tailb{k}", a - off + n * 0.009, n, 0.011, gm), "chain:scarf"))
    return out


def build_pack(pal, coat_lf):
    pack = flat("pack", pal["pack"], 0.55)
    strap = flat("pack_strap", pal["pack_strap"], 0.80, fabric=0.45)
    metal = flat("metal", pal["metal"], 0.38)
    out = []
    yc = 0.198
    keys = []
    for z, sc in ((0.80, 0.86), (0.806, 0.96), (0.82, 1.0), (1.04, 1.0), (1.055, 0.95), (1.062, 0.85)):
        keys.append(dict(c=Vector((0, yc + 0.012, z)), rx=0.142 * sc, ry=0.082 * sc, n=4.6))

    def lid(th, t):
        return 1.0 + 0.028 * math.exp(-(((t - 0.78) / 0.025) ** 2)), 0.0

    lf = Loft(keys, rings=10, seg=32, front=(0, 1, 0), mod=lid)
    o = lf.build("backpack", [pack], cap0=0.004, cap1=0.004)
    o["nosub"] = True
    out.append(tag(o, "pack"))

    p0 = Vector((0, yc + 0.096, 1.055))
    o = ribbon("pack_band", [p0, p0 + Vector((0, 0.002, -0.115)), p0 + Vector((0, 0, -0.185))], [0.038] * 3, [Vector((0, 1, 0))] * 3, thick=0.007, rows=8, cols=2, mats=[strap])
    o["nosub"] = True
    out.append(tag(o, "pack"))

    cl = Vector((0, yc + 0.104, 0.93))
    frame = [cl + Vector((x, 0, z)) for x, z in ((-0.028, -0.018), (0.028, -0.018), (0.028, 0.018), (-0.028, 0.018), (-0.028, -0.018))]
    c = tube("pack_clasp", frame, 0.005, [metal], seg=6, rings=13)
    c["nosub"] = True
    out.append(tag(c, "pack"))

    for s in (-1, 1):
        th = [2.6 * s, 2.0 * s, 1.45 * s, 0.95 * s, 0.75 * s, 0.9 * s, 1.5 * s, 2.3 * s]
        zs = [1.0, 1.08, 1.11, 1.075, 0.99, 0.90, 0.86, 0.85]
        pts = [coat_lf.at(t_at_z(coat_lf, z, a), a, 0.014) for a, z in zip(th, zs)]
        pts[1] = pts[1] + Vector((0, 0, 0.006))
        pts[2] = pts[2] + Vector((0, 0, 0.010))
        nrms = [coat_lf.at_normal(t_at_z(coat_lf, z, a), a) for a, z in zip(th, zs)]
        o = ribbon(f"pack_strap{s}", pts, [0.032] * len(pts), nrms, thick=0.008, rows=26, cols=2, mats=[strap])
        o["nosub"] = True
        out.append(tag(o, f"chest,shoulder.{'L' if s > 0 else 'R'}*0.55,spine*0.3"))
    return out


def build_satchel(pal, coat_lf):
    out = []
    leather = flat("leather", pal["leather"], 0.55)
    bag = flat("satchel", pal["satchel"], 0.80, fabric=0.4)
    metal = flat("metal", pal["metal"], 0.38)

    # Diagonal crossbody strap from left shoulder (+X) across chest to right hip (-X)
    path = [(2.4, 1.065), (1.35, 1.095), (0.55, 1.025), (0.0, 0.92), (-0.55, 0.81), (-1.0, 0.73), (-1.35, 0.71)]
    pts = [coat_lf.at(t_at_z(coat_lf, z, a), a, 0.020) for a, z in path]
    nrms = [coat_lf.at_normal(t_at_z(coat_lf, z, a), a) for a, z in path]
    o = ribbon("crossbody", pts, [0.028] * len(pts), nrms, thick=0.007, rows=28, cols=2, mats=[leather])
    o["nosub"] = True
    out.append(tag(o, "chest,spine*0.6,hips*0.4,shoulder.L*0.4"))

    # Buckle on upper left chest strap (visible in char-female-sheet.png & Images 2-7!)
    bp = coat_lf.at(t_at_z(coat_lf, 1.01, 0.48), 0.48, 0.026)
    bn = coat_lf.at_normal(t_at_z(coat_lf, 1.01, 0.48), 0.48)
    bx = bn.cross(Vector((0.6, 0, -0.8)).normalized()).normalized()
    by = bx.cross(bn).normalized()
    bframe = [bp + bx * x + by * y for x, y in ((-0.018, -0.014), (0.018, -0.014), (0.018, 0.014), (-0.018, 0.014), (-0.018, -0.014))]
    sb = tube("crossbody_buckle", bframe, 0.0038, [metal], seg=5, rings=11)
    sb["nosub"] = True
    out.append(tag(sb, "chest"))

    c = Vector((-0.205, -0.055, 0.67))
    keys = [
        dict(c=c + Vector((0, 0, z)), rx=rx, ry=ry, n=4.0, front=(0.45, -1, 0))
        for z, rx, ry in ((-0.068, 0.074, 0.026), (-0.072, 0.084, 0.032), (-0.048, 0.088, 0.036), (0.048, 0.088, 0.034), (0.058, 0.082, 0.030))
    ]
    lf = Loft(keys, rings=8, seg=24, front=(0.45, -1, 0))
    o = lf.build("satchel", [bag], cap0=0.003, cap1=0.003)
    o["nosub"] = True
    out.append(tag(o, "satchel"))

    fl = [
        dict(c=c + Vector((0.0, -0.004, z)), rx=rx, ry=ry, n=4.0, front=(0.45, -1, 0))
        for z, rx, ry in ((0.064, 0.086, 0.034), (0.068, 0.090, 0.040), (0.018, 0.091, 0.041), (-0.010, 0.088, 0.040))
    ]
    flap = Loft(fl, rings=6, seg=18, front=(0.45, -1, 0)).build("satchel_flap", [bag], th0=-1.2, th1=1.2, closed=False)
    from . import mods
    mods.solidify(flap, 0.005)
    flap["nosub"] = True
    out.append(tag(flap, "satchel"))

    b = c + Vector((0.016, -0.044, 0.0))
    out.append(tag(tube("satchel_buckle", [b + Vector((0, 0, 0.018)), b + Vector((0, -0.002, -0.022))], 0.0055, [metal]), "satchel"))
    return out
