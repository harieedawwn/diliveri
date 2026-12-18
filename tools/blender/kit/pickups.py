"""3 floating spinning pickups matching docs/ref/art/obs-zoom-2c-pickups-front-view.jpg (§5).

- PU_SHIELD: gold shield with teal glowing inner trim (1.0m, float centre z=1.0m, <= 600 tris)
- PU_FLASH: faceted glowing gold lightning bolt (1.0m, float centre z=1.0m, <= 600 tris)
- PU_SLOWMO: teal-capped hourglass with brass pillars & golden sand (1.0m, float centre z=1.0m, <= 600 tris)
"""
import math
import bmesh
from mathutils import Vector
from .lib import KitBuilder


def _extrude_2d_profile(b, pts_xz, y_half, uv, mat_idx=0):
    """Extrude a closed 2D (x, z) polygon along Y from -y_half to +y_half."""
    n = len(pts_xz)
    vf = [b.bm.verts.new(Vector((x, -y_half, z))) for x, z in pts_xz]
    vb = [b.bm.verts.new(Vector((x,  y_half, z))) for x, z in pts_xz]
    faces = []
    # Front (-Y) and back (+Y) caps
    faces.append(b.bm.faces.new(vf))
    faces.append(b.bm.faces.new(list(reversed(vb))))
    # Side rim quads
    for i in range(n):
        j = (i + 1) % n
        faces.append(b.bm.faces.new((vf[i], vf[j], vb[j], vb[i])))
    uv_rect = b._resolve_uv(uv, "swatch")
    b._assign_uv_box(faces, uv_rect, mode="swatch", mat_idx=mat_idx)
    return faces


def build_pu_shield(collection=None):
    """Chunky bevelled gold shield with glowing teal inner border (centred at z=1.0m, <= 600 tris)."""
    b = KitBuilder("PU_SHIELD")
    em_teal = b.register_emissive("EmissiveTeal", (0.14, 0.82, 0.78), strength=1.2)
    em_gold = b.register_emissive("EmissiveGold", (1.0, 0.72, 0.14), strength=0.9)
    cz = 1.0

    # Outer chunky gold shield body
    outer = [
        ( 0.00, cz + 0.48),
        ( 0.38, cz + 0.34),
        ( 0.35, cz - 0.04),
        ( 0.20, cz - 0.32),
        ( 0.00, cz - 0.48),
        (-0.20, cz - 0.32),
        (-0.35, cz - 0.04),
        (-0.38, cz + 0.34),
    ]
    _extrude_2d_profile(b, outer, 0.08, "pu_gold", mat_idx=0)

    # Glowing teal inner rim ring (slightly thicker in Y so it pops on both front & back!)
    mid = [(x * 0.82, cz + (z - cz) * 0.82) for x, z in outer]
    _extrude_2d_profile(b, mid, 0.10, "pu_teal_bright", mat_idx=em_teal)

    # Raised bright gold inner crest
    inner = [(x * 0.64, cz + (z - cz) * 0.64) for x, z in outer]
    _extrude_2d_profile(b, inner, 0.125, "pu_gold_bright", mat_idx=em_gold)

    return b.finish(collection=collection)


def build_pu_flash(collection=None):
    """Faceted glowing gold lightning bolt (centred at z=1.0m, <= 600 tris)."""
    b = KitBuilder("PU_FLASH")
    em_gold = b.register_emissive("EmissiveGoldBright", (1.0, 0.74, 0.14), strength=1.2)
    cz = 1.0

    # Classic crisp lightning bolt silhouette (convex-safe split into 2 overlapping wedges!)
    top_half = [
        ( 0.26, cz + 0.50),
        ( 0.06, cz + 0.04),
        (-0.30, cz + 0.02),
        (-0.08, cz + 0.46),
    ]
    bot_half = [
        ( 0.30, cz + 0.06),
        (-0.22, cz - 0.50),
        (-0.06, cz - 0.04),
        ( 0.10, cz + 0.06),
    ]
    # Outer metallic gold rim
    _extrude_2d_profile(b, top_half, 0.09, "pu_gold", mat_idx=0)
    _extrude_2d_profile(b, bot_half, 0.09, "pu_gold", mat_idx=0)
    # Bright glowing core slightly proud on front & back
    top_in = [(x * 0.80, cz + (z - cz) * 0.86) for x, z in top_half]
    bot_in = [(x * 0.80, cz + (z - cz) * 0.86) for x, z in bot_half]
    _extrude_2d_profile(b, top_in, 0.115, "pu_gold_bright", mat_idx=em_gold)
    _extrude_2d_profile(b, bot_in, 0.115, "pu_gold_bright", mat_idx=em_gold)

    return b.finish(collection=collection)


def build_pu_slowmo(collection=None):
    """Teal-capped hourglass with brass pillars & golden sand (centred at z=1.0m, <= 600 tris)."""
    b = KitBuilder("PU_SLOWMO")
    em_teal = b.register_emissive("EmissiveTeal", (0.14, 0.82, 0.78), strength=1.2)
    cz = 1.0

    # Top and bottom glowing teal caps
    for dz in (-0.42, 0.42):
        faces = b.cyl((0.0, 0.0, cz + dz - 0.06), (0.0, 0.0, cz + dz + 0.06),
                      0.32, 0.32, segs=12, uv="pu_teal_bright")
        for f in faces:
            f.material_index = em_teal
        b.cyl((0.0, 0.0, cz + dz - 0.03), (0.0, 0.0, cz + dz + 0.03),
              0.35, 0.35, segs=12, uv="pu_teal")

    # 3 golden brass vertical frame pillars around perimeter
    for i in range(3):
        ang = math.radians(30 + i * 120)
        px, py = math.cos(ang) * 0.25, math.sin(ang) * 0.25
        b.cyl((px, py, cz - 0.38), (px, py, cz + 0.38), 0.032, 0.032, segs=6, uv="pu_gold")

    # Upper & lower sand/glass cones meeting at the pinch waist
    b.cyl((0.0, 0.0, cz + 0.02), (0.0, 0.0, cz + 0.36), 0.04, 0.22, segs=10, uv="pu_gold_bright")
    b.cyl((0.0, 0.0, cz - 0.36), (0.0, 0.0, cz - 0.02), 0.22, 0.04, segs=10, uv="pu_gold_bright")
    # Waist gold collar
    b.cyl((0.0, 0.0, cz - 0.03), (0.0, 0.0, cz + 0.03), 0.08, 0.08, segs=8, uv="pu_gold")

    return b.finish(collection=collection)


def build_coin_tip(collection=None):
    """Gold tip coin (0.50 m diameter) with embossed parcel icon, pivot at centre (0,0,0), <= 120 tris."""
    b = KitBuilder("COIN_TIP")
    em_gold = b.register_emissive("EmissiveGoldRim", (1.0, 0.78, 0.18), strength=0.75)

    # Main 12-sided gold coin disc centred at origin (radius = 0.25m -> 0.50m diameter, thickness = 0.068m)
    b.cyl((0.0, -0.034, 0.0), (0.0, 0.034, 0.0), 0.25, 0.25, segs=12, uv="pu_gold")

    # Embossed glowing parcel box icon + ribbon cross on both front (-Y) and back (+Y) faces
    for sy in (-0.042, 0.042):
        faces_box = b.box((0.0, sy, 0.0), (0.21, 0.018, 0.19), "pu_gold_bright")
        for f in faces_box:
            f.material_index = em_gold
        # Vertical & horizontal embossed parcel ribbon cross
        b.box((0.0, sy + (0.010 if sy > 0 else -0.010), 0.0), (0.045, 0.008, 0.20), "pu_gold")
        b.box((0.0, sy + (0.010 if sy > 0 else -0.010), 0.0), (0.22, 0.008, 0.045), "pu_gold")

    return b.finish(collection=collection)
