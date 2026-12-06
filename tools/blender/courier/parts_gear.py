"""Scarf (wrap + long feather-cut tail + glowing stars), backpack, straps, satchel."""
import math
from mathutils import Vector
from .loft import Loft, path_loft, ribbon, t_at_z, tube, TAU
from .materials import flat, glow
from .skeleton import SCARF_TAIL
from .parts_head import tag


def star(name, p, n, size, mat):
    """Four-point flat star facing normal n."""
    up = Vector((0, 0, 1)) if abs(n.z) < 0.9 else Vector((0, 1, 0))
    x = n.cross(up).normalized()
    y = x.cross(n).normalized()
    verts, faces = [p + n * 0.002], []
    for k in range(8):
        a = k / 8 * TAU
        r = size if k % 2 == 0 else size * 0.32
        verts.append(p + (x * math.cos(a) + y * math.sin(a)) * r + n * 0.001)
    for k in range(8):
        faces.append((0, 1 + k, 1 + (k + 1) % 8))
    from .loft import mesh_obj
    o = mesh_obj(name, verts, faces, [mat], smooth=False)
    o["nosub"] = True
    return o


def build_scarf(pal):
    out = []
    sc = flat("scarf", pal["scarf"], 0.8, fabric=0.6, color2=pal["scarf_tip"])
    gm = glow(pal["star"], 5.0, "GlowStar")

    # chunky cowl: tall soft tube around the neck, top dips in front under the mask
    K = [(1.035, 0.170, 0.150), (1.075, 0.184, 0.162), (1.115, 0.170, 0.152), (1.152, 0.146, 0.133), (1.182, 0.122, 0.112)]
    keys = [dict(c=Vector((0, 0.016, z)), rx=rx, ry=ry, n=2.1) for z, rx, ry in K]

    def folds(th, t):
        s = 1.0 + 0.045 * math.sin(3 * th + 1.0 + 2.0 * t) + 0.03 * math.sin(t * TAU * 1.5 + th)
        return s, -0.05 * max(math.cos(th), 0.0) ** 2 * t * t

    cowl = Loft(keys, rings=7, seg=18, mod=folds)
    o = cowl.build("scarf_cowl", [sc])
    out.append(tag(o, "neck,chest*0.7,head*0.2"))
    top = [cowl.point(len(cowl.rings) - 1, TAU * k / 28, -0.012) for k in range(29)]
    roll = tube("scarf_roll", top, 0.02, [sc], seg=7, rings=29)
    roll["nosub"] = True
    out.append(tag(roll, "neck,head*0.3"))
    for k, (th, t) in enumerate(((-0.25, 0.45), (-0.55, 0.62), (-0.85, 0.4), (0.35, 0.7), (-1.15, 0.6))):
        p = cowl.at(t, th, 0.004)
        out.append(tag(star(f"star_wrap{k}", p, cowl.at_normal(t, th), 0.012 + 0.003 * (k % 2), gm), "neck,chest*0.5"))
    # long tail with feather cut tip
    nrm = [Vector((-0.25, 1.0, 0.1)).normalized()] * len(SCARF_TAIL)
    widths = [0.10, 0.11, 0.115, 0.12, 0.13, 0.14]
    o = ribbon("scarf_tail", SCARF_TAIL, widths, nrm, thick=0.014, rows=24, cols=6, tip=3, mats=[sc],
               attr_fn=lambda t: t)
    o["nosub"] = True
    out.append(tag(o, "chain:scarf"))
    # stars along the tail and on the wrap
    for k, f in enumerate((0.3, 0.5, 0.68, 0.84)):
        i = f * (len(SCARF_TAIL) - 1)
        a = SCARF_TAIL[int(i)].lerp(SCARF_TAIL[min(int(i) + 1, len(SCARF_TAIL) - 1)], i - int(i))
        off = Vector((0.012 * math.sin(k * 2.3), 0, 0))
        n = nrm[0]
        out.append(tag(star(f"star_tail{k}", a + off - n * 0.009, -n, 0.014 + 0.004 * (k % 2), gm), "chain:scarf"))
        out.append(tag(star(f"star_tailb{k}", a - off + n * 0.009, n, 0.012, gm), "chain:scarf"))
    return out


def build_pack(pal, coat_lf):
    pack = flat("pack", pal["pack"], 0.45)
    strap = flat("pack_strap", pal["pack_strap"], 0.8, fabric=0.5)
    metal = flat("metal", pal["metal"], 0.35)
    out = []
    zc, yc = 0.93, 0.205
    keys = []
    for z, sc in ((0.79, 0.86), (0.795, 0.95), (0.81, 1.0), (1.045, 1.0), (1.06, 0.95), (1.066, 0.85)):
        keys.append(dict(c=Vector((0, yc + 0.012, z)), rx=0.145 * sc, ry=0.085 * sc, n=5.0))

    def lid(th, t):
        return 1.0 + 0.03 * math.exp(-(((t - 0.78) / 0.025) ** 2)), 0.0

    lf = Loft(keys, rings=10, seg=36, front=(0, 1, 0), mod=lid)
    o = lf.build("backpack", [pack], cap0=0.004, cap1=0.004)
    o["nosub"] = True
    out.append(tag(o, "pack"))
    # front strap + clasp on the outer face
    p0 = Vector((0, yc + 0.1, 1.06))
    o = ribbon("pack_band", [p0, p0 + Vector((0, 0.002, -0.12)), p0 + Vector((0, 0, -0.19))], [0.04] * 3,
               [Vector((0, 1, 0))] * 3, thick=0.008, rows=8, cols=2, mats=[strap])
    o["nosub"] = True
    out.append(tag(o, "pack"))
    cl = Vector((0, yc + 0.108, 0.93))
    frame = [cl + Vector((x, 0, z)) for x, z in ((-0.03, -0.02), (0.03, -0.02), (0.03, 0.02), (-0.03, 0.02), (-0.03, -0.02))]
    c = tube("pack_clasp", frame, 0.0055, [metal], seg=6, rings=13)
    c["nosub"] = True
    out.append(tag(c, "pack"))
    # shoulder straps: over the shoulder, down the chest, back under the arm
    for s in (-1, 1):
        th = [2.6 * s, 2.0 * s, 1.45 * s, 0.95 * s, 0.75 * s, 0.9 * s, 1.5 * s, 2.3 * s]
        zs = [1.0, 1.085, 1.115, 1.08, 0.99, 0.9, 0.86, 0.85]
        pts = [coat_lf.at(t_at_z(coat_lf, z, a), a, 0.016) for a, z in zip(th, zs)]
        pts[1] = pts[1] + Vector((0, 0, 0.006))
        pts[2] = pts[2] + Vector((0, 0, 0.012))
        nrms = [coat_lf.at_normal(t_at_z(coat_lf, z, a), a) for a, z in zip(th, zs)]
        o = ribbon(f"pack_strap{s}", pts, [0.034] * len(pts), nrms, thick=0.009, rows=28, cols=2, mats=[strap])
        o["nosub"] = True
        out.append(tag(o, f"chest,shoulder.{'L' if s > 0 else 'R'}*0.6,spine*0.3"))
    return out


def build_satchel(pal, coat_lf):
    out = []
    leather = flat("leather", pal["leather"], 0.5)
    bag = flat("satchel", pal["satchel"], 0.8, fabric=0.4)
    metal = flat("metal", pal["metal"], 0.35)
    # crossbody: left shoulder (+X) across the chest to the right hip (-X)
    path = [(2.4, 1.07), (1.35, 1.10), (0.55, 1.03), (0.0, 0.92), (-0.55, 0.80), (-1.0, 0.72), (-1.35, 0.70)]
    pts = [coat_lf.at(t_at_z(coat_lf, z, a), a, 0.024) for a, z in path]
    nrms = [coat_lf.at_normal(t_at_z(coat_lf, z, a), a) for a, z in path]
    o = ribbon("crossbody", pts, [0.03] * len(pts), nrms, thick=0.008, rows=30, cols=2, mats=[leather])
    o["nosub"] = True
    out.append(tag(o, "chest,spine*0.6,hips*0.4,shoulder.L*0.4"))
    c = Vector((-0.215, -0.065, 0.66))
    keys = [dict(c=c + Vector((0, 0, z)), rx=rx, ry=ry, n=4.0, front=(0.45, -1, 0)) for z, rx, ry in
            ((-0.07, 0.075, 0.026), (-0.075, 0.085, 0.032), (-0.05, 0.09, 0.036), (0.05, 0.09, 0.034), (0.06, 0.084, 0.03))]
    lf = Loft(keys, rings=8, seg=28, front=(0.45, -1, 0))
    o = lf.build("satchel", [bag], cap0=0.003, cap1=0.003)
    o["nosub"] = True
    out.append(tag(o, "satchel"))
    fl = [dict(c=c + Vector((0.0, -0.004, z)), rx=rx, ry=ry, n=4.0, front=(0.45, -1, 0)) for z, rx, ry in
          ((0.066, 0.088, 0.034), (0.07, 0.092, 0.04), (0.02, 0.093, 0.041), (-0.01, 0.09, 0.04))]
    flap = Loft(fl, rings=6, seg=20, front=(0.45, -1, 0)).build("satchel_flap", [bag], th0=-1.2, th1=1.2, closed=False)
    from . import mods
    mods.solidify(flap, 0.005)
    flap["nosub"] = True
    out.append(tag(flap, "satchel"))
    b = c + Vector((0.016, -0.045, 0.0))
    out.append(tag(tube("satchel_buckle", [b + Vector((0, 0, 0.02)), b + Vector((0, -0.002, -0.025))], 0.006, [metal]), "satchel"))
    return out
