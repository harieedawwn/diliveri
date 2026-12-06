"""Head: deep matte dark visor, non-glowing warm cream eyes, fitted white mask, tailored newsboy cap, hair."""
import math
from mathutils import Vector
from .loft import Loft, path_loft, grid_obj, t_at_z, TAU
from .materials import flat, eye_mat
from . import mods
from . import parts_face

# Cute rounded stylized head proportions matching docs/ref/char-*-face.png
HEAD_KEYS = [
    (1.148, 0.044, 0.044), (1.162, 0.088, 0.086), (1.194, 0.116, 0.112), (1.242, 0.129, 0.123),
    (1.306, 0.132, 0.126), (1.366, 0.122, 0.116), (1.410, 0.088, 0.084), (1.434, 0.028, 0.028),
]


def tag(obj, bones):
    obj["bones"] = bones
    return obj


class Head:
    def __init__(self):
        keys = [dict(c=Vector((0, -0.004, z)), rx=rx, ry=ry, front=(0, -1, 0)) for z, rx, ry in HEAD_KEYS]

        def chin(th, t):
            low = min(1.0, max(0.0, (0.45 - t) / 0.4))
            c = math.cos(th)
            return 1.0 + low * (0.012 * max(c, 0.0) ** 3 - 0.020 * (1 - abs(c))), 0.0

        self.loft = Loft(keys, rings=12, seg=18, front=(0, 0, 1), mod=chin)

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
    """Friendly vertical rounded-oval eye disc sitting flush on the matte visor (zero glow)."""
    keys = [p - n * 0.003, p + n * 0.0025, p + n * 0.004]
    # front=(0,0,1) => ry is vertical height, rx is horizontal width
    lf = path_loft(keys, [(0.019, 0.022), (0.018, 0.021), (0.008, 0.010)], rings=3, seg=12, front=(0, 0, 1))
    o = lf.build(name, [mat], cap1=True)
    o["nosub"] = True
    return o


def build_head(pal, shape, variant):
    out = []
    head = Head()
    # Matte charcoal visor (rough=0.90, low spec) -> NEVER reflects golden glare!
    visor = flat("visor", pal["visor"], rough=0.90, spec=0.12)
    o = head.loft.build("head", [visor], cap1=True)
    out.append(tag(o, "head"))

    neck = path_loft([(0, 0.012, 1.06), (0, 0.008, 1.155)], [(0.050, 0.048), (0.045, 0.045)], rings=3, seg=12)
    o = neck.build("neck", [flat("skin", pal["skin"], rough=0.84, spec=0.18)])
    o["nosub"] = True
    out.append(tag(o, "neck"))

    # Non-emissive warm cream eyes (zero bloom, crisp friendly contrast on matte charcoal visor)
    em = eye_mat(pal["eye"], "EyeMat")
    for s in (-1, 1):
        p, n = head.surf(0.35 * s, 1.275, 0.001)
        out.append(tag(eye(f"eye_{s}", p, n, em), "head"))

    out += parts_face.build_mask(pal, head)
    out += build_cap(pal, head)
    out += parts_face.build_hair(pal, head, variant)
    return out, head


def build_cap(pal, head):
    """Tailored low-profile 6-panel newsboy/beret cap tilted gently back, with fitted headband & curved visor."""
    cap = flat("cap", pal["cap"], rough=0.84, fabric=0.34)
    seams = 6

    def cmod(th, t):
        d = abs(((th / (TAU / seams)) + 0.5) % 1.0 - 0.5) * (TAU / seams)
        s = 1.0
        if t > 0.24:
            s -= 0.022 * math.exp(-((d / 0.055) ** 2)) * min(1.0, (t - 0.24) * 4.5)
        # Fitted stitched headband welt around base of cap
        s += 0.022 * math.exp(-(((t - 0.14) / 0.045) ** 2))
        return s, 0.0

    # Gently tilted backward (~8 deg): sits ~1.351 at front brow and cradles back of head at ~1.313
    tilt_front = (0, -0.990, 0.142)
    K = [
        (1.330, -0.004, 0.142, 0.134),
        (1.346, -0.002, 0.154, 0.146),
        (1.372, 0.001, 0.168, 0.160),
        (1.402, 0.005, 0.168, 0.160),
        (1.432, 0.009, 0.148, 0.141),
        (1.456, 0.013, 0.110, 0.105),
        (1.472, 0.015, 0.060, 0.058),
        (1.479, 0.016, 0.016, 0.016),
    ]
    keys = [dict(c=Vector((0, y, z)), rx=rx, ry=ry, front=tilt_front) for z, y, rx, ry in K]
    crown = Loft(keys, rings=9, seg=18, front=tilt_front, mod=cmod)
    out = [tag(crown.build("cap_crown", [cap], cap1=True), "head")]

    btn = path_loft(
        [(0, 0.015, 1.474), (0, 0.016, 1.483), (0, 0.017, 1.487)],
        [(0.014, 0.014), (0.012, 0.012), (0.004, 0.004)],
        rings=3, seg=8, front=(0, -1, 0),
    )
    out.append(tag(btn.build("cap_button", [cap], cap1=True), "head"))

    # Curved front visor brim attached cleanly along the tilted headband
    grid = []
    span = 1.12
    for r in range(4):
        v = r / 3
        row = []
        for c in range(15):
            th = (c / 14 - 0.5) * 2 * span
            base = crown.at(0.14, th, -0.003)
            out_dir = Vector((math.sin(th), -math.cos(th), 0.0))
            L = 0.068 * math.cos(th / span * math.pi / 2) ** 0.72 + 0.005
            arch = 0.005 * math.cos(th / span * math.pi / 2) * v - 0.022 * v * v * (L / 0.073)
            p = base + out_dir * (L * v) + Vector((0, 0, arch))
            row.append(p)
        grid.append(row)
    brim = grid_obj("cap_brim", grid, [cap])
    mods.solidify(brim, 0.008)
    out.append(tag(brim, "head"))
    return out
