"""Sidewalk dressing props for Diliveri street kit (§4).

Modules (bottom-centre pivot at origin, front faces -Y -> +Z in glTF):
- LAMP (<= 600 tris)
- TREE_PLANTER (<= 600 tris)
- SCOOTERS_PARKED (3 scooters, <= 600 tris)
- PLANTS_POTS (<= 600 tris)
- STALL_SIDE (<= 600 tris)
- LANTERN_STRING (14m across street, <= 300 tris)
- AWNING_SIDE (5 x 2.5m, <= 200 tris)
"""
import math
from .lib import KitBuilder


def build_lamp(collection=None):
    b = KitBuilder("LAMP")
    # Fluted concrete/steel base + tapered post
    b.cyl((0.0, 0.0, 0.0), (0.0, 0.0, 0.55), 0.16, 0.11, segs=6, uv="concrete_mid")
    b.cyl((0.0, 0.0, 0.55), (0.0, 0.0, 6.20), 0.09, 0.055, segs=6, uv="steel_dark")
    # Curved arm arching toward -Y (into street)
    pts = [
        (0.0, 0.0, 5.95),
        (0.0, -0.25, 6.42),
        (0.0, -0.78, 6.72),
        (0.0, -1.35, 6.80),
    ]
    b.tube_path(pts, radius=0.036, segs_rad=5, uv="steel_dark")
    b.box((0.0, -1.55, 6.82), (0.24, 0.52, 0.14), "lamp_head", bevel=0.025)
    b.box((0.0, -1.56, 6.74), (0.16, 0.38, 0.04), "lamp_glow")
    return b.finish(collection=collection)


def build_tree_planter(collection=None):
    b = KitBuilder("TREE_PLANTER")
    # Square concrete sidewalk planter curb + dark soil
    b.box((0.0, 0.0, 0.10), (1.42, 1.42, 0.20), "curb_stone", bevel=0.02)
    b.box((0.0, 0.0, 0.17), (1.10, 1.10, 0.08), "soil_dark")

    # Slightly leaning gnarled trunk + 3 main branches
    b.cyl((0.0, 0.0, 0.16), (0.06, -0.04, 1.85), 0.16, 0.11, segs=6, uv="bark_brown")
    b.cyl((0.05, -0.03, 1.55), (-0.52, -0.35, 2.55), 0.09, 0.05, segs=5, uv="bark_brown")
    b.cyl((0.05, -0.03, 1.65), (0.58, 0.25, 2.65), 0.08, 0.05, segs=5, uv="bark_brown")
    b.cyl((0.06, -0.04, 1.75), (-0.10, 0.48, 2.75), 0.08, 0.04, segs=5, uv="bark_brown")

    # Chunky multi-tone sunlit canopy clusters (icosphere subd 1 = 80 tris each -> 5 clusters = ~400 tris)
    clusters = [
        ((0.0, 0.0, 3.25), 0.95, 0.90, 0.72, "leaf_mid", 10),
        ((-0.65, -0.35, 2.85), 0.72, 0.68, 0.58, "leaf_dark", 11),
        ((0.72, 0.22, 2.95), 0.75, 0.70, 0.60, "leaf_light", 12),
        ((-0.15, 0.55, 3.05), 0.68, 0.65, 0.55, "leaf_mid", 13),
        ((0.20, -0.30, 3.55), 0.65, 0.62, 0.48, "leaf_sun", 14),
    ]
    for pos, rx, ry, rz, uv, seed in clusters:
        b.foliage_puff(pos, rx, ry, rz, uv=uv, seed=seed, count=1)

    return b.finish(collection=collection)


def _add_mini_scooter(b, cx, cy, yaw_deg, body_uv):
    """Chunky vintage Vespa-style scooter (~180 tris) facing -Y rotated by yaw_deg."""
    rad = math.radians(yaw_deg)
    ca, sa = math.cos(rad), math.sin(rad)

    def p(lx, ly, lz):
        return (cx + lx * ca - ly * sa, cy + lx * sa + ly * ca, lz)

    rot = (0.0, 0.0, rad)
    # Front & rear tires (6-sided cylinders along local X)
    for wy in (-0.54, 0.52):
        b.cyl(p(-0.08, wy, 0.24), p(0.08, wy, 0.24), 0.24, 0.24, segs=6, uv="tire_rubber")
    # Floorboard & curved rear body shell
    b.box(p(0.0, 0.0, 0.28), (0.44, 0.78, 0.10), body_uv, rot_euler=rot)
    b.box(p(0.0, 0.40, 0.52), (0.50, 0.64, 0.36), body_uv, rot_euler=rot)
    # Front leg shield + fender
    b.box(p(0.0, -0.44, 0.64), (0.44, 0.16, 0.62), body_uv, rot_euler=rot)
    b.box(p(0.0, -0.54, 0.42), (0.24, 0.34, 0.12), body_uv, rot_euler=rot)
    # Handlebar + headlight
    b.box(p(0.0, -0.46, 0.98), (0.62, 0.10, 0.08), "steel_dark", rot_euler=rot)
    b.box(p(0.0, -0.54, 0.96), (0.16, 0.12, 0.16), "lamp_glow", rot_euler=rot)
    # Saddle seat
    b.box(p(0.0, 0.34, 0.76), (0.36, 0.64, 0.14), "scooter_seat", rot_euler=rot)


def build_scooters_parked(collection=None):
    """3 parked Vietnamese scooters side-by-side (red, cream, mint), <= 600 tris."""
    b = KitBuilder("SCOOTERS_PARKED")
    _add_mini_scooter(b, -0.92,  0.04, -10.0, "scooter_red")
    _add_mini_scooter(b,  0.00, -0.04,  -4.0, "scooter_cream")
    _add_mini_scooter(b,  0.92,  0.06,   6.0, "scooter_mint")
    return b.finish(collection=collection)


def build_plants_pots(collection=None):
    """Sidewalk cluster of terracotta pots & lush foliage/flowers (<= 600 tris)."""
    b = KitBuilder("PLANTS_POTS")
    pots = [
        (-0.55, 0.05, 0.18, 0.24, 0.42, "leaf_mid", True, 1),
        ( 0.05, -0.08, 0.22, 0.28, 0.50, "leaf_dark", False, 2),
        ( 0.58, 0.08, 0.15, 0.20, 0.34, "leaf_light", False, 3),
    ]
    for x, y, rb, rt, h, luv, flower, seed in pots:
        b.cyl((x, y, 0.0), (x, y, h), rb, rt, segs=6, uv="pot_terracotta")
        b.foliage_puff((x, y, h + 0.30), 0.36, 0.34, 0.32, uv=luv, seed=seed, count=1)
        if flower:
            b.foliage_puff((x - 0.18, y - 0.12, h + 0.42), 0.24, 0.22, 0.20,
                           uv="flower_pink", seed=seed + 5, count=1)
    return b.finish(collection=collection)


def build_stall_side(collection=None):
    """Sidewalk wooden fruit stall with striped awning & produce crates (<= 600 tris)."""
    b = KitBuilder("STALL_SIDE")
    # 4 corner wooden posts
    for sx in (-1.15, 1.15):
        b.cyl((sx, 0.55, 0.0), (sx, 0.55, 2.38), 0.045, 0.045, segs=5, uv="wood_dark")
        b.cyl((sx, -0.55, 0.0), (sx, -0.55, 2.02), 0.045, 0.045, segs=5, uv="wood_dark")
    # Sloped striped red-white awning canopy
    b.sloped_roof_eave(-1.35, 1.35, y_back=0.72, y_front=-0.82, z_top=2.45, z_bot=1.98,
                       thick=0.06, uv="awning_red", kind="strip", ribs=0)
    # Wooden display table & lower shelf
    b.box((0.0, 0.0, 0.78), (2.20, 0.96, 0.08), "wood_mid")
    b.box((0.0, 0.0, 0.28), (2.10, 0.88, 0.06), "wood_dark")
    # 3 tilted wooden produce crates filled with colourful fruit
    for cx, fuv in ((-0.70, "fruit_orange"), (0.0, "fruit_red"), (0.70, "fruit_green")):
        b.box((cx, -0.05, 0.96), (0.60, 0.62, 0.24), "crate_wood", rot_euler=(math.radians(12), 0.0, 0.0))
        b.box((cx, -0.05, 1.08), (0.52, 0.52, 0.14), fuv, rot_euler=(math.radians(12), 0.0, 0.0))
    # Extra crate beside stall
    b.box((-1.42, -0.25, 0.22), (0.48, 0.44, 0.44), "crate_wood")
    return b.finish(collection=collection)


def build_lantern_string(collection=None):
    """14m catenary string spanning across street (x in [-7, +7]) with 7 red lanterns (<= 300 tris)."""
    b = KitBuilder("LANTERN_STRING")
    b.catenary((-7.0, 0.0, 0.0), (7.0, 0.0, 0.0), sag=1.15, radius=0.015, segs_len=5, segs_rad=3)
    for i in range(7):
        t = (i + 1) / 8.0
        lx = -7.0 + t * 14.0
        lz = -1.15 * 4.0 * t * (1.0 - t)
        # Red ribbed lantern body + small gold top cap (5-sided -> ~240 tris total <= 300)
        b.cyl((lx, 0.0, lz - 0.10), (lx, 0.0, lz - 0.16), 0.10, 0.12, segs=5, uv="lantern_gold")
        b.cyl((lx, 0.0, lz - 0.16), (lx, 0.0, lz - 0.50), 0.20, 0.18, segs=5, uv="lantern_red")
    return b.finish(collection=collection)


def build_awning_side(collection=None):
    """5m x 2.5m striped market awning attached to a facade (<= 200 tris)."""
    b = KitBuilder("AWNING_SIDE")
    b.sloped_roof_eave(-2.5, 2.5, y_back=0.0, y_front=-2.45, z_top=0.72, z_bot=0.0,
                       thick=0.07, uv="awning_blue", kind="strip", ribs=0)
    # Front scalloped/straight valance flap
    b.box((0.0, -2.46, -0.14), (5.0, 0.04, 0.24), "awning_blue", kind="strip", mode="strip_slope")
    # 2 side iron wall support struts
    for sx in (-2.35, 2.35):
        b.cyl((sx, 0.0, -0.45), (sx, -2.25, -0.02), 0.025, 0.025, segs=4, uv="iron_dark", cap=False)
    return b.finish(collection=collection)
