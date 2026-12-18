"""Fitted cloth face mask and sculpted hair matching docs/ref/char-*-face.png."""
import math
from mathutils import Vector
from .loft import path_loft, grid_obj, ribbon, TAU
from .materials import flat
from . import mods


def tag(obj, bones):
    obj["bones"] = bones
    return obj


def build_mask(pal, head):
    """Full wrap-around lower-face cloth mask: seamless nose-bridge front, tucked behind hair around sides/back."""
    mat = flat("mask", pal["mask"], rough=0.78, fabric=0.22)
    cols, rows = 32, 7
    grid = []
    for r in range(rows + 1):
        v = r / rows
        row = []
        for c in range(cols):
            # Full 360-degree wrap around the lower head/neck (closed loop, zero side gaps!)
            th = (c / cols) * TAU
            if th > math.pi:
                th -= TAU
            ath = abs(th)
            # Front nose-bridge & cheek dip (|th| <= 1.15); smooth wrap tucked behind hair on sides/back
            u = min(ath / 1.18, 1.0)
            nose_peak = 0.035 * math.exp(-((th / 0.34) ** 2))
            front_top = 1.221 + nose_peak + 0.011 * (u ** 1.8)
            back_blend = max(0.0, min(1.0, (ath - 1.10) / 0.45))
            back_blend = back_blend * back_blend * (3.0 - 2.0 * back_blend)
            top = front_top * (1.0 - back_blend) + 1.258 * back_blend
            # Low continuous bottom edge tucked cleanly inside the scarf collar all the way around
            bot = 1.148 + 0.008 * (ath / math.pi)
            z = bot + (top - bot) * v
            # Soft cloth volume only across the front face; flush under hair along sides/back (no hair noclip!)
            fade = (math.cos(u * math.pi * 0.5) ** 1.1) if ath < 1.18 else 0.0
            proj = (0.006 + 0.014 * math.sin(math.pi * min(1.0, 0.10 + 0.88 * v))) * fade
            ridge = 0.005 * math.exp(-((th / 0.16) ** 2)) * math.sin(math.pi * min(1.0, 0.12 + 0.88 * v))
            base_off = 0.0022 * (1.0 - back_blend) + 0.0012 * back_blend
            p, _ = head.surf(th, z, base_off + proj + ridge)
            row.append(p)
        grid.append(row)
    m = grid_obj("mask", grid, [mat], closed_u=True)
    mods.solidify(m, 0.003)
    out = [tag(m, "head")]

    # Sculpted matte charcoal ears kept tucked inside the wrap-around mask & hair arch
    return out


def clump(name, head, th, z, length, width, mat, curl=0.0, flare=0.0, lift=0.0, thick_ratio=0.46, bones="head"):
    """Sculpted tapered vinyl-style hair lock hugging the head cleanly."""
    pts, rad = [], []
    for k in range(6):
        f = k / 5
        zz = z - length * f
        thf = th + flare * (f ** 1.35)
        p, _ = head.surf(thf, max(zz, 1.168), 0.006 + 0.003 * math.sin(f * math.pi) + curl * f * f)
        if zz < 1.168:
            p = p + Vector((0, 0, zz - 1.168))
        p = p + Vector((0, 0, lift * f * f))
        pts.append(p)
        w = width * (1.0 - 0.84 * (f ** 2.1))
        rad.append((w, w * thick_ratio))
    lf = path_loft(pts, rad, rings=6, seg=8, front=pts[0] - Vector((0, 0, 1.28)))
    return tag(lf.build(name, [mat], cap0=True, cap1=True), bones)


def back_shell(head, mat, male):
    """Continuous smooth hair cap from temples (|th|=1.06) around the back, arching neatly over the ears."""
    a0, a1 = 1.06, TAU - 1.06
    cols, rows = 22, 6
    grid = []
    for r in range(rows + 1):
        v = r / rows
        row = []
        for c in range(cols + 1):
            u = c / cols
            th = a0 + (a1 - a0) * u
            # Symmetric distance from back-center (0 at back th=pi, 1 at temples th=1.06)
            ath = th if th <= math.pi else TAU - th
            ear_arch = 0.056 * math.exp(-(((ath - 1.50) / 0.24) ** 2))
            temple_dip = -0.022 * math.exp(-(((ath - 1.12) / 0.18) ** 2))
            if male:
                jag = abs(math.sin(u * math.pi * 7)) * max(0.0, (ath - 1.85) / 1.29)
                lo = 1.192 + 0.022 * jag + 0.036 * ((math.pi - ath) / 2.08) ** 1.4 + ear_arch + temple_dip
            else:
                part_notch = 0.012 * math.exp(-(((th - math.pi) / 0.16) ** 2))
                lo = 1.196 + part_notch + 0.038 * ((math.pi - ath) / 2.08) ** 1.4 + ear_arch + temple_dip
            z = lo + (1.368 - lo) * v
            comb = (0.0025 if male else 0.0045) * abs(math.sin(u * math.pi * 12)) * (1.0 - 0.5 * v)
            p, n = head.surf(th, max(z, 1.168), 0.006 + 0.004 * v + comb)
            if z < 1.168:
                p = p + Vector((0, 0.005, z - 1.168))
            if r == 0 and male and ath > 1.85:
                p = p + n * 0.005 * jag
            row.append(p)
        grid.append(row)
    sh = grid_obj("hair_back", grid, [mat])
    mods.solidify(sh, 0.008)
    return tag(sh, "head")


def build_hair(pal, head, variant):
    hair = flat("hair", pal["hair"], rough=0.72)
    male = variant == "male"
    out = [back_shell(head, hair, male)]
    if male:
        # Asymmetric parted fringe matching char-male-face.png: clear brow margin above both eyes!
        bangs = [
            (-0.82, 0.062, 0.044, -0.08),
            (-0.56, 0.048, 0.042, -0.10),
            (-0.14, 0.054, 0.050, 0.20),
            (0.14, 0.058, 0.054, 0.22),
            (0.44, 0.056, 0.050, 0.16),
            (0.72, 0.058, 0.046, 0.08),
        ]
        for i, (th, L, w, fl) in enumerate(bangs):
            out.append(clump(f"bang{i}", head, th, 1.360, L, w, hair, curl=0.002, flare=fl, thick_ratio=0.50))
        # Broad sculpted sideburns in front of ears meeting mask corners cleanly (zero temple gaps!)
        for s in (-1, 1):
            out.append(clump(f"side{s}", head, 1.00 * s, 1.352, 0.132, 0.046, hair, curl=-0.002, flare=-0.05 * s, thick_ratio=0.48))
            out.append(clump(f"sideb{s}", head, 1.22 * s, 1.350, 0.098, 0.042, hair, curl=0.0, flare=-0.03 * s))
        for i in range(7):
            th = 1.92 + (TAU - 3.84) * i / 6
            L = 0.095 + 0.022 * ((i * 5) % 3) / 2
            out.append(clump(f"backtuft{i}", head, th, 1.352, L, 0.040, hair, curl=0.005, flare=0.04 * math.sin(th)))
        return out

    # Female: off-center arched part at th~-0.26, swept bangs well clear of eyes, cheek-framing locks + twin buns
    bangs = [
        (-0.78, 0.064, 0.046, -0.10),
        (-0.50, 0.046, 0.044, -0.12),
        (-0.08, 0.050, 0.050, 0.18),
        (0.20, 0.055, 0.054, 0.20),
        (0.50, 0.054, 0.048, 0.14),
        (0.76, 0.060, 0.044, 0.06),
    ]
    for i, (th, L, w, fl) in enumerate(bangs):
        out.append(clump(f"bang{i}", head, th, 1.360, L, w, hair, curl=0.002, flare=fl, thick_ratio=0.50))
    for s in (-1, 1):
        # Primary long curved cheek-framing lock tapering neatly along the side of the mask
        out.append(clump(f"lock{s}", head, 0.99 * s, 1.352, 0.168, 0.044, hair, curl=-0.002, flare=-0.10 * s, thick_ratio=0.48))
        # Upper temple bridge lock overlapping seamlessly into back_shell
        out.append(clump(f"lockb{s}", head, 1.20 * s, 1.350, 0.112, 0.042, hair, curl=-0.002, flare=-0.04 * s))
    out += buns(pal, hair)
    return out


def buns(pal, hair):
    """Plump braided rosette twin buns tucked behind the ears + coral ribbon bows on top."""
    out = []
    bow = flat("bow", pal["bow"], rough=0.68, fabric=0.2)
    for s, side in ((1, "L"), (-1, "R")):
        c = Vector((0.140 * s, 0.056, 1.236))
        nrm = Vector((0.85 * s, 0.50, -0.05)).normalized()
        u = Vector((0, 0, 1))
        w = nrm.cross(u).normalized()
        lobes = [(0.0, 0.0, 0.046, 0.95)] + [
            (math.cos(k * TAU / 6 + 0.25), math.sin(k * TAU / 6 + 0.25), 0.036, 0.74) for k in range(6)
        ]
        for k, (x, y, r, depth) in enumerate(lobes):
            p = c + (w * x + u * y) * 0.030
            ax = (nrm * 0.82 + (w * x + u * y) * 0.55).normalized()
            pts = [p - ax * r * 0.65, p + ax * r * 0.22 * depth, p + ax * r * 0.84 * depth]

            def braid(th, t):
                return 1.0 + 0.12 * math.sin(th * 2 + t * TAU * 1.5), 0.0

            lf = path_loft(
                pts, [(r * 0.88, r * 0.76), (r, r * 0.88), (r * 0.46, r * 0.42)],
                rings=4, seg=6, front=(0, 0, 1), mod=braid,
            )
            out.append(tag(lf.build(f"bun_{side}{k}", [hair], cap0=True, cap1=True), f"bun.{side}"))

        # Crisp coral ribbon bow perched neatly atop each bun
        w_ax = Vector((0.88, -0.45 * s, 0.12)).normalized()
        b_nrm = Vector((0.45 * s, 0.88, 0.10)).normalized()
        k0 = c + u * 0.062 + Vector((-0.008 * s, 0.004, 0))
        knot = path_loft([k0 - b_nrm * 0.006, k0 + b_nrm * 0.006], [(0.008, 0.009)] * 2, rings=3, seg=8, front=u)
        o = knot.build(f"bowknot_{side}", [bow], cap0=True, cap1=True)
        o["nosub"] = True
        out.append(tag(o, f"bun.{side}"))
        for d in (-1, 1):
            loop = [
                k0,
                k0 + w_ax * d * 0.026 + u * 0.018,
                k0 + w_ax * d * 0.046 + u * 0.007,
                k0 + w_ax * d * 0.038 - u * 0.009,
                k0 + w_ax * d * 0.016 - u * 0.004,
                k0,
            ]
            lf = path_loft(loop, [(0.004, 0.013)] * 6, rings=8, seg=5, front=b_nrm)
            o = lf.build(f"bowloop_{side}{d}", [bow])
            o["nosub"] = True
            out.append(tag(o, f"bun.{side}"))
            tail = [k0, k0 + w_ax * d * 0.014 - u * 0.022, k0 + w_ax * d * 0.022 - u * 0.042]
            lf = path_loft(tail, [(0.0025, 0.009), (0.0025, 0.009), (0.0025, 0.005)], rings=5, seg=5, front=b_nrm)
            o = lf.build(f"bowtail_{side}{d}", [bow], cap1=True)
            o["nosub"] = True
            out.append(tag(o, f"bun.{side}"))
    return out
