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


def _eye_verts(head, th0, z0, happy=False):
    """Generate eye mesh vertices in either Basis (oval) or eyes_happy (plump filled smile dome) pose."""
    N, SEG = 10, 8
    dth = 0.165 if happy else 0.145

    def zc_ry(u):
        if not happy:
            return z0, 0.022 * math.sqrt(max(0.08, 1.0 - u * u))
        s = math.sqrt(max(0.0, 1.0 - u * u))
        bot = z0 - 0.004 + 0.0070 * (1.0 - u * u)
        h = 0.0165 * s
        return bot + 0.5 * h, max(0.0020, 0.5 * h)

    surf_off = 0.0012 if happy else 0.0005
    verts = []
    # Left cap center
    c0_z, _ = zc_ry(-1.0)
    c0, _ = head.surf(th0 - 0.99 * dth, c0_z, surf_off)
    verts.append(c0)
    for i in range(N + 1):
        u = -0.94 + 1.88 * (i / N)
        th = th0 + u * dth
        zc, ry = zc_ry(u)
        c, n = head.surf(th, zc, surf_off)
        zp, _ = zc_ry(u - 0.02)
        zn, _ = zc_ry(u + 0.02)
        c_prev, _ = head.surf(th0 + (u - 0.02) * dth, zp, surf_off)
        c_next, _ = head.surf(th0 + (u + 0.02) * dth, zn, surf_off)
        t_u = (c_next - c_prev).normalized()
        up_vec = n.cross(t_u).normalized()
        if up_vec.z < 0.0:
            up_vec = -up_vec
        if happy:
            rz_d = 0.0042 * math.sqrt(max(0.16, 1.0 - u * u))
        else:
            rz_d = 0.0040 * math.sqrt(max(0.12, 1.0 - u * u))
        for k in range(SEG):
            phi = k * TAU / SEG
            verts.append(c + n * (rz_d * math.cos(phi)) + up_vec * (ry * math.sin(phi)))
    # Right cap center
    c1_z, _ = zc_ry(1.0)
    c1, _ = head.surf(th0 + 0.99 * dth, c1_z, surf_off)
    verts.append(c1)
    return verts


def eye(name, head, th0, z0, mat):
    """Friendly vertical rounded-oval eye disc with an `eyes_happy` upward-arc morph target."""
    from .loft import mesh_obj
    N, SEG = 10, 8
    basis_verts = _eye_verts(head, th0, z0, happy=False)
    happy_verts = _eye_verts(head, th0, z0, happy=True)

    faces = []
    # Left cap fan (vertex 0 -> ring 0 at indices 1..SEG)
    for k in range(SEG):
        faces.append([0, 1 + (k + 1) % SEG, 1 + k])
    # Side quads between consecutive slices
    for i in range(N):
        r0 = 1 + i * SEG
        r1 = 1 + (i + 1) * SEG
        for k in range(SEG):
            kn = (k + 1) % SEG
            faces.append([r0 + k, r0 + kn, r1 + kn, r1 + k])
    # Right cap fan
    last_ring = 1 + N * SEG
    c1_idx = len(basis_verts) - 1
    for k in range(SEG):
        faces.append([c1_idx, last_ring + k, last_ring + (k + 1) % SEG])

    o = mesh_obj(name, basis_verts, faces, mats=[mat], smooth=True)
    o["nosub"] = True
    o.shape_key_add(name="Basis", from_mix=False)
    sk = o.shape_key_add(name="eyes_happy", from_mix=False)
    for idx, co in enumerate(happy_verts):
        sk.data[idx].co = co
    sk.value = 0.0
    o.active_shape_key_index = 0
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

    # Non-emissive warm cream eyes (seated slightly lower closer to the mask edge)
    em = eye_mat(pal["eye"], "EyeMat")
    for s in (-1, 1):
        out.append(tag(eye(f"eye_{s}", head, 0.35 * s, 1.266, em), "head"))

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
