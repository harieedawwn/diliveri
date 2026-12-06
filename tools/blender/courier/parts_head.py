"""Head: dark visor, glowing eyes, white mask, newsboy cap, hair, buns + bows."""
import math
from mathutils import Vector
from .loft import Loft, path_loft, grid_obj, t_at_z, TAU
from .materials import flat, glow
from . import mods
from . import parts_face

HEAD_KEYS = [
    (1.138, 0.040, 0.040), (1.150, 0.084, 0.082), (1.184, 0.116, 0.110), (1.240, 0.132, 0.122),
    (1.320, 0.136, 0.125), (1.385, 0.127, 0.117), (1.428, 0.094, 0.086), (1.452, 0.030, 0.030),
]


def tag(obj, bones):
    obj["bones"] = bones
    return obj


class Head:
    def __init__(self):
        keys = [dict(c=Vector((0, -0.004, z)), rx=rx, ry=ry, front=(0, -1, 0)) for z, rx, ry in HEAD_KEYS]

        def chin(th, t):
            # narrow V-shaped jaw: pull the sides in and the chin point forward on the lower face
            low = min(1.0, max(0.0, (0.5 - t) / 0.4))
            c = math.cos(th)
            return 1.0 + low * (0.02 * max(c, 0.0) ** 4 - 0.04 * (1 - abs(c))), 0.0

        self.loft = Loft(keys, rings=12, seg=14, front=(0, 0, 1), mod=chin)

    def t_at(self, z):
        lo, hi = 0.0, 1.0
        for _ in range(30):
            mid = (lo + hi) / 2
            if self.loft.at(mid, 0.0).z < z:
                lo = mid
            else:
                hi = mid
        return lo

    def surf(self, theta, z, off=0.0):
        t = self.t_at(z)
        return self.loft.at(t, theta, off), self.loft.at_normal(t, theta)


def eye(name, p, n, mat):
    keys = [p - n * 0.004, p + n * 0.0035, p + n * 0.0055]
    lf = path_loft(keys, [(0.022, 0.024), (0.02, 0.022), (0.009, 0.01)], rings=4, seg=12, front=(0, 0, 1))
    o = lf.build(name, [mat], cap1=True)
    o["nosub"] = True
    return o


def build_head(pal, shape, variant):
    out = []
    head = Head()
    visor = flat("visor", pal["visor"], rough=0.22)
    o = head.loft.build("head", [visor], cap1=True)
    out.append(tag(o, "head"))
    neck = path_loft([(0, 0.012, 1.06), (0, 0.008, 1.15)], [(0.05, 0.048), (0.045, 0.045)], rings=3, seg=12)
    o = neck.build("neck", [flat("skin", pal["skin"], 0.6)])
    o["nosub"] = True
    out.append(tag(o, "neck"))
    gm = glow(pal["eye"], 7.0, "GlowEye")
    for s in (-1, 1):
        p, n = head.surf(0.37 * s, 1.288, 0.0)
        out.append(tag(eye(f"eye_{s}", p, n, gm), "head"))

    out += parts_face.build_mask(pal, head)
    out += build_cap(pal, head)
    out += parts_face.build_hair(pal, head, variant)
    return out, head


def build_cap(pal, head):
    cap = flat("cap", pal["cap"], rough=0.85, fabric=0.35)
    seams = 8

    def cmod(th, t):
        d = abs(((th / (TAU / seams)) + 0.5) % 1.0 - 0.5) * (TAU / seams)
        s = 1.0
        if t > 0.3:
            s -= 0.03 * math.exp(-((d / 0.05) ** 2)) * min(1.0, (t - 0.3) * 5)
        s += 0.012 * math.exp(-(((t - 0.24) / 0.035) ** 2))
        return s, 0.0

    K = [
        (1.358, 0.0, 0.152, 0.136), (1.378, -0.006, 0.176, 0.160), (1.402, -0.018, 0.196, 0.180),
        (1.436, -0.030, 0.198, 0.182), (1.47, -0.032, 0.178, 0.164), (1.498, -0.030, 0.136, 0.126),
        (1.517, -0.028, 0.08, 0.075), (1.524, -0.028, 0.02, 0.02),
    ]
    keys = [dict(c=Vector((0, y, z)), rx=rx, ry=ry) for z, y, rx, ry in K]
    crown = Loft(keys, rings=9, seg=16, mod=cmod)
    out = [tag(crown.build("cap_crown", [cap], cap1=True), "head")]
    btn = path_loft([(0, -0.028, 1.518), (0, -0.028, 1.53), (0, -0.028, 1.534)],
                    [(0.016, 0.016), (0.013, 0.013), (0.004, 0.004)], rings=3, seg=8, front=(0, -1, 0))
    out.append(tag(btn.build("cap_button", [cap], cap1=True), "head"))
    # brim: front crescent sweeping out of the band
    grid = []
    span = 1.2
    for r in range(4):
        v = r / 3
        row = []
        for c in range(11):
            th = (c / 10 - 0.5) * 2 * span
            base = crown.at(t_at_z(crown, 1.372, th), th, -0.004)
            out_dir = Vector((math.sin(th), -math.cos(th), 0.0))
            L = 0.07 * math.cos(th / span * math.pi / 2) ** 0.7 + 0.008
            p = base + out_dir * (L * v) + Vector((0, 0, -0.022 * v * v * (L / 0.08)))
            row.append(p)
        grid.append(row)
    brim = grid_obj("cap_brim", grid, [cap])
    mods.solidify(brim, 0.009)
    out.append(tag(brim, "head"))
    return out
