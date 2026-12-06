"""Face mask and hair, matched to docs/ref/char-*-face.png.

Mask: soft fabric shell from just under the eyes to the chin. Top edge peaks at the nose
bridge and dips under each eye; a centre ridge runs nose -> chin like a folded cloth mask.
Hair: pointed bangs under the brim, long face-framing locks; female braided rosette buns
behind the ears with red bows, male messy spiky layers.
"""
import math
from mathutils import Vector
from .loft import path_loft, grid_obj, TAU
from .materials import flat
from . import mods


def tag(obj, bones):
    obj["bones"] = bones
    return obj


def build_mask(pal, head):
    """3D cloth mask: wraps the cheeks to the ears, projects forward with a centre fold
    (nose -> chin), V-point under the chin, straps run round the back of the head."""
    mat = flat("mask", pal["mask"], rough=0.6, fabric=0.25)
    cols, rows = 14, 6
    grid = []
    for r in range(rows + 1):
        v = r / rows
        A = 0.55 + 0.95 * min(1.0, v / 0.55) ** 0.55
        row = []
        for c in range(cols + 1):
            th = (c / cols - 0.5) * 2 * A
            a = abs(th) / 1.5
            top = 1.236 + 0.012 * math.exp(-((th / 0.2) ** 2)) + 0.016 * a ** 2
            bot = 1.128 + 0.07 * (abs(th) / A) ** 1.4
            z = bot + (top - bot) * v
            fade = math.exp(-((th / 0.7) ** 2))
            proj = (0.012 + 0.02 * math.sin(math.pi * min(1.0, 0.15 + 0.9 * v))) * fade
            fold = 0.007 * math.exp(-((th / 0.12) ** 2)) * math.sin(math.pi * min(1.0, 0.1 + 0.95 * v))
            off = 0.004 + proj + fold
            if z < 1.15:
                p, n = head.surf(th, 1.15, off)
                p = p + Vector((0, -0.25 * (1.15 - z), z - 1.15))
            else:
                p, n = head.surf(th, z, off)
            row.append(p)
        grid.append(row)
    m = grid_obj("mask", grid, [mat])
    mods.solidify(m, 0.004)
    out = [tag(m, "head")]
    # straps round the back of the head (under the hair)
    from .loft import ribbon
    pts, nrm = [], []
    for k in range(13):
        th = 1.42 + (TAU - 2.84) * k / 12
        p, n = head.surf(th, 1.258, 0.005)
        pts.append(p)
        nrm.append(n)
    st = ribbon("mask_strap", pts, [0.014] * 13, nrm, thick=0.004, rows=24, cols=2, mats=[mat])
    st["nosub"] = True
    out.append(tag(st, "head"))
    # ears
    skin = flat("visor", pal["visor"], rough=0.22)
    for s in (-1, 1):
        p, n = head.surf(1.6 * s, 1.27, 0.0)
        lf = path_loft([p - n * 0.012, p + n * 0.004, p + n * 0.011], [(0.02, 0.03), (0.019, 0.028), (0.008, 0.012)],
                       rings=4, seg=8, front=(0, 0.25, 1))
        out.append(tag(lf.build(f"ear_{s}", [skin], cap1=True), "head"))
    return out


def clump(name, head, th, z, length, width, mat, curl=0.0, flare=0.0, lift=0.0, bones="head"):
    """Pointed hair lock rooted under the cap; follows the head, tip lifts by `curl`."""
    pts, rad = [], []
    for k in range(5):
        f = k / 4
        zz = z - length * f
        thf = th + flare * f * f
        p, n = head.surf(thf, max(zz, 1.17), 0.007 + 0.006 * f + curl * f * f)
        if zz < 1.17:
            p = p + Vector((0, 0, zz - 1.17))
        p = p + Vector((0, 0, lift * f * f))
        pts.append(p)
        w = width * (1 - 0.8 * f ** 2.2)
        rad.append((w, w * 0.5))
    lf = path_loft(pts, rad, rings=4, seg=5, front=pts[0] - Vector((0, 0, 1.30)))
    return tag(lf.build(name, [mat], cap0=True, cap1=True), bones)


def back_shell(head, mat, male):
    a0, a1 = 1.85, TAU - 1.85
    grid = []
    for r in range(5):
        v = r / 4
        row = []
        for c in range(13):
            u = c / 12
            th = a0 + (a1 - a0) * u
            side = abs(u - 0.5) * 2
            if male:
                jag = abs(math.sin(u * math.pi * 7))
                lo = 1.18 + 0.04 * jag + 0.03 * side ** 2
            else:
                jag = 0.5 + 0.5 * math.cos(u * math.pi * 6)
                lo = 1.19 + 0.008 * jag + 0.05 * side ** 1.5
            z = lo + (1.405 - lo) * v
            comb = (0.004 if male else 0.008) * abs(math.sin(u * math.pi * 12 + (v * 3.0 if not male else 0)))
            p, n = head.surf(th, max(z, 1.16), 0.005 + 0.006 * v * v + comb)
            if z < 1.16:
                p = p + Vector((0, 0.008, z - 1.16))
            if r == 0 and male:
                p = p + n * 0.014 * jag
            row.append(p)
        grid.append(row)
    sh = grid_obj("hair_back", grid, [mat])
    mods.solidify(sh, 0.008)
    return tag(sh, "head")


def build_hair(pal, head, variant):
    hair = flat("hair", pal["hair"], rough=0.55)
    male = variant == "male"
    out = [back_shell(head, hair, male)]
    if male:
        # messy pointed fringe, alternating lengths; side tufts flick outward
        bangs = [(-0.8, 0.051, 0.05, -0.3), (-0.58, 0.058, 0.056, -0.16), (-0.36, 0.047, 0.06, -0.08), (-0.14, 0.056, 0.062, 0.0),
                 (0.08, 0.048, 0.062, 0.06), (0.3, 0.056, 0.06, 0.12), (0.52, 0.049, 0.056, 0.2), (0.74, 0.056, 0.05, 0.32)]
        for i, (th, L, w, fl) in enumerate(bangs):
            out.append(clump(f"bang{i}", head, th, 1.385, L, w, hair, curl=0.006, flare=fl))
        for s in (-1, 1):
            out.append(clump(f"side{s}", head, 1.05 * s, 1.375, 0.10, 0.05, hair, curl=0.03, flare=0.18 * s))
            out.append(clump(f"sideb{s}", head, 1.42 * s, 1.375, 0.09, 0.05, hair, curl=0.05, flare=0.25 * s, lift=0.02))
        for i in range(9):
            th = 1.85 + (TAU - 3.7) * i / 8
            L = 0.12 + 0.04 * ((i * 7) % 3) / 2
            out.append(clump(f"backtuft{i}", head, th, 1.385, L, 0.042, hair, curl=0.022, flare=0.2 * math.sin(th) + 0.08 * (i % 2 - 0.5)))
        for i in range(6):
            th = 2.1 + (TAU - 4.2) * i / 5
            out.append(clump(f"backtop{i}", head, th, 1.39, 0.08, 0.04, hair, curl=0.03, flare=-0.1 * math.sin(th)))
        return out
    # female: soft pointed fringe, longer toward the temples, long framing locks to the jaw
    bangs = [(-0.7, 0.07, 0.06, -0.12), (-0.5, 0.055, 0.068, -0.08), (-0.27, 0.045, 0.07, -0.04), (-0.05, 0.038, 0.068, 0.0),
             (0.16, 0.043, 0.068, 0.05), (0.38, 0.052, 0.068, 0.09), (0.58, 0.06, 0.064, 0.13), (0.76, 0.072, 0.056, 0.17)]
    for i, (th, L, w, fl) in enumerate(bangs):
        out.append(clump(f"bang{i}", head, th, 1.385, L, w, hair, curl=0.004, flare=fl))
    for s in (-1, 1):
        out.append(clump(f"lock{s}", head, 1.06 * s, 1.378, 0.20, 0.032, hair, curl=0.01, flare=0.06 * s))
        out.append(clump(f"lockb{s}", head, 1.55 * s, 1.378, 0.12, 0.034, hair, curl=0.01, flare=0.15 * s))
        out.append(clump(f"lockc{s}", head, 1.8 * s, 1.378, 0.14, 0.04, hair, curl=0.006, flare=0.2 * s))
    out += buns(pal, hair)
    return out


def buns(pal, hair):
    """Braided rosette buns behind the ears + red bows on top."""
    out = []
    bow = flat("bow", pal["bow"], rough=0.6, fabric=0.2)
    for s, side in ((1, "L"), (-1, "R")):
        c = Vector((0.158 * s, 0.06, 1.25))
        nrm = Vector((0.85 * s, 0.5, 0.0)).normalized()
        u = Vector((0, 0, 1))
        w = nrm.cross(u).normalized()
        lobes = [(0.0, 0.0, 0.048, 1.0)] + [(math.cos(k * TAU / 4 + 0.4), math.sin(k * TAU / 4 + 0.4), 0.042, 0.75) for k in range(4)]
        for k, (x, y, r, depth) in enumerate(lobes):
            p = c + (w * x + u * y) * 0.034
            ax = (nrm * 0.8 + (w * x + u * y) * 0.6).normalized()
            pts = [p - ax * r * 0.7, p + ax * r * 0.2 * depth, p + ax * r * 0.9 * depth]

            def braid(th, t):
                return 1.0 + 0.14 * math.sin(th * 2 + t * TAU * 1.5), 0.0

            lf = path_loft(pts, [(r * 0.9, r * 0.75), (r, r * 0.85), (r * 0.45, r * 0.4)], rings=4, seg=5,
                           front=(0, 0, 1), mod=braid)
            out.append(tag(lf.build(f"bun_{side}{k}", [hair], cap0=True, cap1=True), f"bun.{side}"))
        # bow on top of the bun, ribbon loops spread sideways, faces front/back
        w = Vector((1.0, 0, 0))
        nrm = Vector((0, 1.0, 0))
        k0 = c + u * 0.075 + Vector((-0.012 * s, 0.006, 0))
        knot = path_loft([k0 - nrm * 0.006, k0 + nrm * 0.006], [(0.008, 0.009)] * 2, rings=3, seg=8, front=(0, 0, 1))
        o = knot.build(f"bowknot_{side}", [bow], cap0=True, cap1=True)
        o["nosub"] = True
        out.append(tag(o, f"bun.{side}"))
        for d in (-1, 1):
            loop = [k0, k0 + w * d * 0.03 + u * 0.022, k0 + w * d * 0.056 + u * 0.01,
                    k0 + w * d * 0.048 - u * 0.012, k0 + w * d * 0.02 - u * 0.006, k0]
            lf = path_loft(loop, [(0.004, 0.015)] * 6, rings=9, seg=5, front=nrm)
            o = lf.build(f"bowloop_{side}{d}", [bow])
            o["nosub"] = True
            out.append(tag(o, f"bun.{side}"))
            tail = [k0, k0 + w * d * 0.016 - u * 0.026, k0 + w * d * 0.026 - u * 0.05]
            lf = path_loft(tail, [(0.0025, 0.011), (0.0025, 0.011), (0.0025, 0.005)], rings=5, seg=5, front=nrm)
            o = lf.build(f"bowtail_{side}{d}", [bow], cap1=True)
            o["nosub"] = True
            out.append(tag(o, f"bun.{side}"))
    return out
