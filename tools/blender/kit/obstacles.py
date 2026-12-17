"""7 street obstacles (+ 2-lane variants) matching docs/ref/art/obs-*.jpg (§5).

All pivots: bottom-centre of lane footprint (0, 0, 0), front facing -Y (-> +Z glTF).
Low obstacles carry warm yellow/orange accents; overhead obstacles carry blue accents
with bottom clearance >= 1.25 m; full blockers are large and solid.
"""
import math
from .lib import KitBuilder


def build_obs_manhole(collection=None):
    """Open manhole + broken asphalt ring + askew lid + 4 cones + hazard tape (2.6x2.6m, <= 1,200 tris)."""
    b = KitBuilder("OBS_MANHOLE")

    # Broken dark asphalt patch disc + recessed manhole pit + concrete rim
    b.cyl((0.0, 0.0, 0.0), (0.0, 0.0, 0.025), 1.32, 1.26, segs=12, uv="concrete_dark")
    b.cyl((0.0, 0.0, 0.01), (0.0, 0.0, 0.065), 0.72, 0.72, segs=12, uv="concrete_mid")
    b.cyl((0.0, 0.0, 0.02), (0.0, 0.0, 0.068), 0.58, 0.58, segs=12, uv="shadow_void")
    # Heavy cast-iron manhole lid tilted/pushed half-off the pit
    b.cyl((0.46, 0.28, 0.07), (0.42, 0.25, 0.14), 0.56, 0.56, segs=10, uv="iron_dark")

    # 4 orange/white striped traffic cones at corners (+-1.08, +-1.02), height 0.70 m
    corners = [(-1.05, -0.98), (1.05, -0.98), (1.05, 0.98), (-1.05, 0.98)]
    for cx, cy in corners:
        b.box((cx, cy, 0.03), (0.42, 0.42, 0.06), "cone_orange", bevel=0.01)
        b.cyl((cx, cy, 0.06), (cx, cy, 0.70), 0.16, 0.045, segs=8, uv="cone_orange")

    # Sagging yellow/orange hazard barrier tape connecting the 4 cones
    for i in range(4):
        p0 = corners[i]
        p1 = corners[(i + 1) % 4]
        b.catenary((p0[0], p0[1], 0.56), (p1[0], p1[1], 0.56), sag=0.14,
                   radius=0.024, segs_len=4, segs_rad=4, uv="hazard_stripe")

    return b.finish(collection=collection)


def build_obs_barrier(collection=None):
    """Yellow/black striped sawhorse barrier with 2 amber warning lamps (2.8m wide x 1.0m high, <= 1,200 tris)."""
    b = KitBuilder("OBS_BARRIER")
    em_amber = b.register_emissive("EmissiveAmber", (1.0, 0.62, 0.10), strength=3.0)

    # A-frame steel legs on left & right (x = +-1.08)
    for sx in (-1.08, 1.08):
        b.box((sx, -0.22, 0.48), (0.10, 0.09, 1.00), "steel_dark", rot_euler=(math.radians(-16), 0.0, 0.0))
        b.box((sx,  0.22, 0.48), (0.10, 0.09, 1.00), "steel_dark", rot_euler=(math.radians(16), 0.0, 0.0))
        b.box((sx, 0.0, 0.34), (0.08, 0.58, 0.07), "steel_dark")

    # Top and bottom yellow/black diagonal hazard planks (2.76m wide)
    b.box((0.0, -0.14, 0.80), (2.76, 0.08, 0.28), "hazard_stripe", bevel=0.015)
    b.box((0.0,  0.14, 0.80), (2.76, 0.08, 0.28), "hazard_stripe", bevel=0.015)
    b.box((0.0,  0.00, 0.94), (2.76, 0.34, 0.06), "steel_dark")
    b.box((0.0, -0.28, 0.38), (2.72, 0.07, 0.18), "hazard_stripe", bevel=0.01)
    b.box((0.0,  0.28, 0.38), (2.72, 0.07, 0.18), "hazard_stripe", bevel=0.01)

    # 2 amber warning lamps on top corners
    for lx in (-0.98, 0.98):
        b.cyl((lx, 0.0, 0.96), (lx, 0.0, 1.03), 0.09, 0.09, segs=8, uv="steel_dark")
        faces = b.cyl((lx, 0.0, 1.03), (lx, 0.0, 1.20), 0.075, 0.065, segs=8, uv="amber_lamp")
        for f in faces:
            f.material_index = em_amber

    return b.finish(collection=collection)


def _build_awning_core(name, width):
    """Blue/white striped overhead tarp on poles anchored in concrete blocks (bottom >= 1.35m, top ~2.2m)."""
    b = KitBuilder(name)
    hx = width * 0.5
    depth = 1.65
    hy = depth * 0.5

    # 4 bamboo/wood poles + concrete anchor blocks at corners
    for sx in (-hx + 0.10, hx - 0.10):
        for sy, h_pole in ((-hy, 2.05), (hy, 2.25)):
            b.box((sx, sy, 0.13), (0.32, 0.42, 0.26), "concrete_mid", bevel=0.02)
            b.cyl((sx, sy, 0.24), (sx, sy, h_pole), 0.048, 0.042, segs=6, uv="wood_light")

    # Blue/white striped tarp stretched across top (sagging slightly in middle, bottom clearance >= 1.45m!)
    b.sloped_roof_eave(-hx, hx, y_back=hy, y_front=-hy, z_top=2.22, z_bot=1.96,
                       thick=0.06, uv="tarp_blue", kind="swatch", ribs=0)
    # Hanging blue/white valance skirts along front & back edges (bottom at z = 1.52 m -> safe slide clearance!)
    b.box((0.0, -hy, 1.76), (width, 0.04, 0.40), "tarp_blue")
    b.box((0.0,  hy, 2.02), (width, 0.04, 0.36), "tarp_blue")

    return b.finish()


def build_obs_awning(collection=None):
    return _build_awning_core("OBS_AWNING", 2.8)


def build_obs_awning_2l(collection=None):
    return _build_awning_core("OBS_AWNING_2L", 5.8)


def _build_wires_core(name, width):
    """Overhead sagging power wires + hanging laundry line between 2 poles (bottom >= 1.35m)."""
    b = KitBuilder(name)
    hx = width * 0.5

    # 2 concrete poles at x = +-hx (height 3.6 m)
    for sx in (-hx, hx):
        b.box((sx, 0.0, 1.80), (0.24, 0.24, 3.60), "concrete_pole", kind="strip",
              mode="strip_z", z_range=(0.0, 3.6), bevel=0.02)
        b.box((sx, 0.0, 3.20), (0.12, 0.85, 0.10), "wood_mid")
        b.box((sx, -0.18, 2.05), (0.22, 0.16, 0.34), "meter_box")

    # 3 sagging upper power wires
    for wy, wz, sag in ((-0.28, 3.25, 0.45), (0.0, 3.15, 0.55), (0.28, 3.22, 0.42)):
        b.catenary((-hx, wy, wz), (hx, wy, wz), sag=sag, radius=0.022, segs_len=5, segs_rad=4)

    # Lower laundry line at z = 2.35 (sag 0.25 -> clothes hang z = 1.45..2.15 -> bottom >= 1.40m!)
    b.catenary((-hx, 0.0, 2.35), (hx, 0.0, 2.35), sag=0.22, radius=0.015, segs_len=5, segs_rad=4)
    n_items = 4 if width < 4.0 else 7
    clothes_uvs = ("tarp_blue", "laundry_blue", "laundry_cream", "tarp_blue", "laundry_blue", "laundry_cream", "tarp_blue")
    for i in range(n_items):
        t = (i + 1) / (n_items + 1)
        cx = -hx + t * width
        lz = 2.35 - 0.22 * 4.0 * t * (1.0 - t)
        ch = 0.62 if (i % 2 == 0) else 0.50
        b.box((cx, 0.0, lz - ch * 0.5), (0.48, 0.05, ch), clothes_uvs[i % len(clothes_uvs)])

    return b.finish()


def build_obs_wires(collection=None):
    return _build_wires_core("OBS_WIRES", 2.8)


def build_obs_wires_2l(collection=None):
    return _build_wires_core("OBS_WIRES_2L", 5.8)


def build_obs_cart(collection=None):
    """Vietnamese wooden fruit vendor cart + tilted cream umbrella (1.6 x 2.0 x 2.4m, <= 1,500 tris)."""
    b = KitBuilder("OBS_CART")

    # Main wooden cart box & lower shelf
    b.box((0.0, 0.0, 0.88), (1.28, 1.72, 0.14), "wood_mid", bevel=0.015)
    b.box((0.0, 0.0, 0.42), (1.16, 1.56, 0.08), "wood_dark")
    for sx in (-0.56, 0.56):
        for sy in (-0.76, 0.76):
            b.box((sx, sy, 0.48), (0.08, 0.08, 0.90), "wood_dark")
        # Push handles extending toward +Y
        b.cyl((sx, 0.80, 0.88), (sx, 1.18, 0.94), 0.032, 0.030, segs=5, uv="wood_dark")

    # 2 large spoked wooden wheels (x = +-0.68, radius 0.42 m)
    for sx in (-0.68, 0.68):
        b.cyl((sx - 0.04, 0.0, 0.42), (sx + 0.04, 0.0, 0.42), 0.42, 0.42, segs=12, uv="wood_dark")
        b.cyl((sx - 0.05, 0.0, 0.42), (sx + 0.05, 0.0, 0.42), 0.30, 0.30, segs=10, uv="wood_light")
        b.cyl((sx - 0.06, 0.0, 0.42), (sx + 0.06, 0.0, 0.42), 0.09, 0.09, segs=6, uv="iron_dark")

    # Fruit crates & colourful piles (bananas, oranges, dragonfruit, durians)
    crates = [
        (-0.34, -0.45, 1.06, 0.52, 0.66, "fruit_orange"),
        ( 0.34, -0.45, 1.06, 0.52, 0.66, "flower_yellow"),  # bananas
        (-0.34,  0.38, 1.08, 0.52, 0.68, "fruit_green"),    # durians
        ( 0.34,  0.38, 1.06, 0.52, 0.68, "fruit_red"),      # dragonfruit
    ]
    for cx, cy, cz, cw, cd, fuv in crates:
        b.box((cx, cy, cz), (cw, cd, 0.22), "crate_wood")
        b.foliage_puff((cx, cy, cz + 0.16), cw * 0.44, cd * 0.42, 0.16, uv=fuv, seed=int(abs(cx * 10 + cy * 7)), count=1)

    # Tilted wooden umbrella pole + scalloped octagonal cream canopy (height ~2.38 m)
    b.cyl((0.0, 0.05, 0.88), (-0.12, -0.08, 2.28), 0.032, 0.028, segs=6, uv="wood_dark")
    b.cyl((-0.12, -0.08, 2.02), (-0.15, -0.10, 2.38), 1.02, 0.12, segs=8, uv="tarp_cream")
    b.cyl((-0.12, -0.08, 1.94), (-0.12, -0.08, 2.04), 1.02, 1.02, segs=8, uv="tarp_cream")

    return b.finish(collection=collection)


def build_obs_truck(collection=None):
    """Light-blue & white Vietnamese mini flatbed kei-truck with cargo crates (2.0 x 6.4 x 2.5m, <= 2,500 tris)."""
    b = KitBuilder("OBS_TRUCK")
    # Fits 2.0 x 8.0 footprint cleanly (length ~5.6m centred at origin, height ~2.45m)
    # Chassis & dark bumper
    b.box((0.0, 0.2, 0.52), (1.76, 5.10, 0.26), "iron_dark")
    b.box((0.0, -2.55, 0.56), (1.92, 0.30, 0.32), "concrete_dark", bevel=0.03)
    b.box((0.0,  2.80, 0.60), (1.90, 0.18, 0.28), "truck_blue")

    # 4 chunky wheels with hubcaps
    for wx in (-0.86, 0.86):
        for wy in (-1.65, 1.65):
            b.cyl((wx - 0.13, wy, 0.40), (wx + 0.13, wy, 0.40), 0.40, 0.40, segs=10, uv="tire_rubber")
            b.cyl((wx - 0.145, wy, 0.40), (wx + 0.145, wy, 0.40), 0.22, 0.22, segs=8, uv="steel_tank")

    # Forward cab: lower blue body + upper white greenhouse + sloped windshield
    b.box((0.0, -1.55, 1.06), (1.90, 1.95, 0.88), "truck_blue", bevel=0.05)
    b.box((0.0, -1.42, 1.88), (1.84, 1.68, 0.88), "truck_white", bevel=0.06)
    # Dark windshield & side windows
    b.box((0.0, -2.26, 1.82), (1.60, 0.12, 0.68), "window_glass", rot_euler=(math.radians(14), 0.0, 0.0))
    for sx in (-0.93, 0.93):
        b.box((sx, -1.48, 1.84), (0.04, 0.96, 0.62), "window_glass")
        # Side mirrors
        b.box((sx * 1.12, -2.05, 1.65), (0.14, 0.10, 0.24), "iron_dark")
    # Front grille, headlights, turn signals, rear taillights
    b.box((0.0, -2.53, 0.98), (1.10, 0.06, 0.22), "steel_tank")
    for hx in (-0.68, 0.68):
        b.box((hx, -2.53, 0.98), (0.30, 0.08, 0.22), "headlight_glow")
        b.box((hx, -2.71, 0.56), (0.24, 0.05, 0.10), "amber_lamp")
        b.box((hx,  2.90, 0.62), (0.28, 0.05, 0.14), "fruit_red")

    # Rear flatbed deck + side drop-gates + headache rack behind cab
    b.box((0.0, 1.15, 0.82), (1.94, 3.35, 0.16), "truck_white", bevel=0.02)
    b.box((0.0, 2.80, 1.15), (1.94, 0.10, 0.56), "truck_white", bevel=0.015)
    for sx in (-0.93, 0.93):
        b.box((sx, 1.15, 1.15), (0.10, 3.35, 0.56), "truck_white", bevel=0.015)
    # Headache rack bars
    b.box((0.0, -0.50, 2.38), (1.88, 0.08, 0.08), "truck_white")
    for sx in (-0.90, -0.30, 0.30, 0.90):
        b.box((sx, -0.50, 1.68), (0.06, 0.06, 1.45), "truck_white")

    # 4 stacked wooden cargo crates in the flatbed
    crate_pos = [
        (-0.42, 0.35, 1.32, 0.78, 0.92, 0.84),
        ( 0.42, 0.35, 1.32, 0.78, 0.92, 0.84),
        (-0.42, 1.38, 1.24, 0.78, 0.88, 0.68),
        ( 0.42, 1.38, 1.36, 0.78, 0.88, 0.92),
    ]
    for cx, cy, cz, cw, cd, ch in crate_pos:
        b.box((cx, cy, cz), (cw, cd, ch), "crate_wood", bevel=0.02)

    return b.finish(collection=collection)


def build_obs_moto(collection=None):
    """Oncoming Vietnamese scooter + rider + emissive headlight disc (0.8 x 2.0 x 1.8m, <= 2,000 tris)."""
    b = KitBuilder("OBS_MOTO")
    em_head = b.register_emissive("EmissiveHeadlight", (1.0, 0.94, 0.72), strength=3.4)

    # Wheels (radius 0.30 m)
    for wy in (-0.68, 0.64):
        b.cyl((-0.09, wy, 0.30), (0.09, wy, 0.30), 0.30, 0.30, segs=10, uv="tire_rubber")
        b.cyl((-0.10, wy, 0.30), (0.10, wy, 0.30), 0.16, 0.16, segs=8, uv="steel_tank")

    # Cream/beige step-through scooter body (Super Cub / Vespa silhouette)
    b.box((0.0, 0.0, 0.34), (0.48, 0.92, 0.12), "scooter_cream", bevel=0.02)
    b.box((0.0, 0.46, 0.62), (0.52, 0.76, 0.42), "scooter_cream", bevel=0.04)
    b.box((0.0, -0.52, 0.74), (0.48, 0.22, 0.72), "scooter_cream", bevel=0.04)
    b.box((0.0, -0.68, 0.50), (0.28, 0.44, 0.14), "scooter_cream", bevel=0.02)
    # Saddle seat & handlebars
    b.box((0.0, 0.38, 0.88), (0.38, 0.72, 0.16), "scooter_seat", bevel=0.03)
    b.box((0.0, -0.54, 1.12), (0.76, 0.10, 0.08), "steel_dark")
    # Emissive headlight disc facing -Y (toward player!)
    b.cyl((0.0, -0.60, 1.08), (0.0, -0.68, 1.08), 0.13, 0.13, segs=10, uv="steel_dark")
    hl_faces = b.cyl((0.0, -0.68, 1.08), (0.0, -0.71, 1.08), 0.11, 0.11, segs=10, uv="headlight_glow")
    for f in hl_faces:
        f.material_index = em_head

    # Chunky stylised rider seated on scooter (height ~1.76 m)
    # Torso (blue delivery/windbreaker jacket) + brown backpack
    b.box((0.0, 0.22, 1.24), (0.44, 0.30, 0.52), "rider_jacket", bevel=0.05,
          rot_euler=(math.radians(14), 0.0, 0.0))
    b.box((0.0, 0.44, 1.26), (0.36, 0.20, 0.42), "wood_mid", bevel=0.04)
    # Head + helmet + visor
    b.cyl((0.0, 0.14, 1.52), (0.0, 0.14, 1.66), 0.13, 0.13, segs=8, uv="rider_skin")
    b.foliage_puff((0.0, 0.15, 1.64), 0.18, 0.19, 0.17, uv="truck_white", seed=5, count=1)
    b.box((0.0, -0.02, 1.62), (0.24, 0.06, 0.10), "window_glass")
    # Arms reaching to handlebars + legs down to floorboards
    for sx in (-0.26, 0.26):
        b.cyl((sx, 0.18, 1.40), (sx * 1.15, -0.48, 1.14), 0.07, 0.055, segs=6, uv="rider_jacket")
        b.cyl((sx * 0.72, 0.26, 0.94), (sx * 0.85, -0.18, 0.62), 0.085, 0.075, segs=6, uv="laundry_blue")
        b.cyl((sx * 0.85, -0.18, 0.62), (sx * 0.78, -0.14, 0.36), 0.07, 0.06, segs=6, uv="laundry_blue")

    return b.finish(collection=collection)
