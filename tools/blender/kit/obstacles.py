"""Obstacles v2 (Subway-readable, bold silhouettes, hazard colour code) for kit_obstacles.glb.

All pivots: bottom-centre of lane footprint (0, 0, 0), front facing -Y (-> +Z glTF).
- Low obstacles (jump over): warm yellow/orange accents + red/white barrier stripes + amber lamps.
- Overhead obstacles (slide under): red/white steel height-limit gate (OBS_GATE / _2L) with 2,0m sign,
  and bold blue/white striped tarp (OBS_AWNING / _2L); bottom clearance >= 1.25 m, top <= 2.4 m.
- Full blockers: chunky lane-filling cart, 5.7 m flatbed truck, and oncoming scooter with emissive headlight.
"""
import math
from .lib import KitBuilder


def build_obs_manhole(collection=None):
    """Open manhole + chunky broken asphalt ring + 4 tall cones + yellow hazard frame (2.75x2.65m, <= 1,800 tris)."""
    b = KitBuilder("OBS_MANHOLE")
    em_amber = b.register_emissive("EmissiveAmber", (1.0, 0.68, 0.10), strength=3.4)

    # Wide broken asphalt mound + raised concrete collar + deep dark pit
    b.cyl((0.0, 0.0, 0.0), (0.0, 0.0, 0.035), 1.38, 1.30, segs=12, uv="concrete_dark")
    b.cyl((0.0, 0.0, 0.02), (0.0, 0.0, 0.095), 0.78, 0.78, segs=12, uv="concrete_mid")
    b.cyl((0.0, 0.0, 0.03), (0.0, 0.0, 0.100), 0.62, 0.62, segs=12, uv="shadow_void")
    # Heavy cast-iron manhole lid propped half-off the pit
    b.cyl((0.50, 0.30, 0.09), (0.44, 0.26, 0.18), 0.60, 0.60, segs=10, uv="iron_dark")

    # 4 tall chunky orange/white striped traffic cones at corners (+-1.14, +-1.06), height 0.82 m
    corners = [(-1.14, -1.06), (1.14, -1.06), (1.14, 1.06), (-1.14, 1.06)]
    for cx, cy in corners:
        b.box((cx, cy, 0.04), (0.50, 0.50, 0.08), "cone_orange", bevel=0.015)
        b.cyl((cx, cy, 0.08), (cx, cy, 0.82), 0.19, 0.052, segs=8, uv="cone_orange")

    # Bold yellow/black hazard tape ribbons + front low yellow/black warning board (visible at 60m)
    for i in range(4):
        p0 = corners[i]
        p1 = corners[(i + 1) % 4]
        b.catenary((p0[0], p0[1], 0.66), (p1[0], p1[1], 0.66), sag=0.14,
                   radius=0.036, segs_len=4, segs_rad=4, uv="hazard_stripe")
    b.box((0.0, -1.06, 0.42), (2.28, 0.08, 0.22), "hazard_stripe", bevel=0.01)
    # 2 bright amber corner beacons on front cones
    for cx in (-1.14, 1.14):
        faces = b.cyl((cx, -1.06, 0.82), (cx, -1.06, 0.94), 0.068, 0.058, segs=8, uv="amber_lamp")
        for f in faces:
            f.material_index = em_amber

    return b.finish(collection=collection)


def build_obs_barrier(collection=None):
    """Bold red/white striped steel sawhorse hurdle + yellow top rail + 2 amber lamps (2.8m wide x 1.05m high, <= 1,800 tris)."""
    b = KitBuilder("OBS_BARRIER")
    em_amber = b.register_emissive("EmissiveAmber", (1.0, 0.66, 0.10), strength=3.8)

    # Chunky A-frame steel legs + concrete ballast feet (x = +-1.16)
    for sx in (-1.16, 1.16):
        b.box((sx, -0.34, 0.08), (0.28, 0.24, 0.16), "concrete_dark", bevel=0.015)
        b.box((sx,  0.34, 0.08), (0.28, 0.24, 0.16), "concrete_dark", bevel=0.015)
        b.box((sx, -0.22, 0.52), (0.12, 0.11, 1.04), "steel_dark", rot_euler=(math.radians(-17), 0.0, 0.0))
        b.box((sx,  0.22, 0.52), (0.12, 0.11, 1.04), "steel_dark", rot_euler=(math.radians(17), 0.0, 0.0))
        b.box((sx,  0.00, 0.36), (0.10, 0.64, 0.08), "steel_dark")

    # Wide bold red/white diagonal-striped barrier planks (2.80m full lane width!)
    b.box((0.0, -0.15, 0.78), (2.80, 0.10, 0.36), "barrier_rw", bevel=0.02)
    b.box((0.0,  0.15, 0.78), (2.80, 0.10, 0.36), "barrier_rw", bevel=0.02)
    # Bright warm-yellow top cap rail for low-obstacle jump readability
    b.box((0.0,  0.00, 0.98), (2.80, 0.38, 0.08), "hazard_stripe", bevel=0.015)
    # Lower red/white plank
    b.box((0.0, -0.28, 0.36), (2.76, 0.09, 0.22), "barrier_rw", bevel=0.015)
    b.box((0.0,  0.28, 0.36), (2.76, 0.09, 0.22), "barrier_rw", bevel=0.015)

    # 2 prominent amber warning lamps on top corners
    for lx in (-1.04, 1.04):
        b.cyl((lx, 0.0, 1.01), (lx, 0.0, 1.08), 0.11, 0.11, segs=8, uv="steel_dark")
        faces = b.cyl((lx, 0.0, 1.08), (lx, 0.0, 1.28), 0.095, 0.082, segs=8, uv="amber_lamp")
        for f in faces:
            f.material_index = em_amber

    return b.finish(collection=collection)


def _build_gate_core(name, width):
    """Red/white striped steel construction height-limit gate + '2,0m' sign (bottom 1.25m, top <= 2.40m)."""
    b = KitBuilder(name)
    em_red = b.register_emissive("EmissiveRedBeacon", (1.0, 0.22, 0.14), strength=3.2)
    hx = width * 0.5
    px = hx - 0.16

    # 2 chunky concrete jersey-block footings + thick red/white steel vertical posts (top z = 2.34m)
    for sx in (-px, px):
        b.box((sx, 0.0, 0.17), (0.38, 0.64, 0.34), "concrete_mid", bevel=0.025)
        b.box((sx, 0.0, 0.06), (0.44, 0.72, 0.12), "concrete_dark", bevel=0.015)
        # Main vertical steel post with bold red/white hazard sleeves
        b.box((sx, 0.0, 1.32), (0.18, 0.18, 2.04), "barrier_rw", bevel=0.015)
        # Corner gusset brace connecting post to overhead bar (stays >= 1.25m!)
        sign_in = 1.0 if sx < 0 else -1.0
        b.box((sx + sign_in * 0.24, 0.0, 1.56), (0.46, 0.10, 0.10), "steel_dark",
              rot_euler=(0.0, math.radians(-sign_in * 38.0), 0.0))
        # Top red clearance beacon on each post (top = 2.40m)
        faces = b.cyl((sx, 0.0, 2.34), (sx, 0.0, 2.40), 0.08, 0.07, segs=8, uv="amber_lamp")
        for f in faces:
            f.material_index = em_red

    # Main chunky overhead red/white striped steel beam (bottom = 1.25m, top = 1.78m)
    b.box((0.0, 0.0, 1.52), (width, 0.24, 0.52), "barrier_rw", bevel=0.025)
    # Upper truss frame bar (z = 2.24m, top = 2.36m <= 2.4m) + vertical truss struts
    b.box((0.0, 0.0, 2.26), (width - 0.12, 0.16, 0.16), "steel_dark", bevel=0.015)
    n_struts = 3 if width < 4.0 else 5
    for i in range(n_struts):
        t = (i + 1) / (n_struts + 1)
        sx = -px + t * (2.0 * px)
        b.box((sx, 0.0, 1.98), (0.10, 0.10, 0.44), "steel_dark")

    # Prominent circular '2,0m' height-limit road sign mounted front (-Y) and back (+Y) at centre
    from . import atlas
    sign_uv_rect = atlas.swatch_uv("height_sign_2m", pad=0.02)
    sign_xs = [0.0] if width < 4.0 else [-1.45, 1.45]
    for sx in sign_xs:
        b.box((sx, 0.0, 1.88), (0.64, 0.14, 0.64), "steel_dark", bevel=0.02)
        b.box((sx, -0.09, 1.88), (0.58, 0.04, 0.58), sign_uv_rect, mode="swatch")
        b.box((sx,  0.09, 1.88), (0.58, 0.04, 0.58), sign_uv_rect, mode="swatch")

    return b.finish()


def build_obs_gate(collection=None):
    return _build_gate_core("OBS_GATE", 2.8)


def build_obs_gate_2l(collection=None):
    return _build_gate_core("OBS_GATE_2L", 5.8)


def _build_awning_core(name, width):
    """Bold blue/white striped overhead market tarp on sturdy poles (bottom >= 1.38m, top ~2.30m)."""
    b = KitBuilder(name)
    hx = width * 0.5
    depth = 1.75
    hy = depth * 0.5

    # 4 heavy concrete anchor blocks + thicker steel/bamboo corner posts
    for sx in (-hx + 0.12, hx - 0.12):
        for sy, h_pole in ((-hy, 2.12), (hy, 2.30)):
            b.box((sx, sy, 0.16), (0.38, 0.46, 0.32), "concrete_mid", bevel=0.02)
            b.cyl((sx, sy, 0.30), (sx, sy, h_pole), 0.062, 0.056, segs=6, uv="steel_dark")

    # Thick blue/white striped canopy roof + bold front & back hanging valances (bottom = 1.38m >= 1.20m!)
    b.sloped_roof_eave(-hx, hx, y_back=hy, y_front=-hy, z_top=2.30, z_bot=1.96,
                       thick=0.10, uv="tarp_blue", kind="swatch", ribs=0)
    b.box((0.0, -hy, 1.67), (width, 0.08, 0.58), "tarp_blue", bevel=0.015)
    b.box((0.0,  hy, 1.98), (width, 0.08, 0.48), "tarp_blue", bevel=0.015)
    # Bright cream trim strip along bottom edge of front valance for 60m silhouette pop
    b.box((0.0, -hy - 0.02, 1.40), (width, 0.09, 0.09), "truck_white")

    return b.finish()


def build_obs_awning(collection=None):
    return _build_awning_core("OBS_AWNING", 2.8)


def build_obs_awning_2l(collection=None):
    return _build_awning_core("OBS_AWNING_2L", 5.8)


def build_obs_cart(collection=None):
    """Chunky Vietnamese fruit vendor cart + wide red/cream striped umbrella (2.3x2.15x2.45m, <= 2,250 tris)."""
    b = KitBuilder("OBS_CART")

    # Wider, bolder wooden cart deck & lower shelf
    b.box((0.0, 0.0, 0.92), (1.56, 1.92, 0.18), "wood_mid", bevel=0.02)
    b.box((0.0, 0.0, 0.44), (1.42, 1.74, 0.10), "wood_dark")
    # Front bright red/white striped cloth apron on the cart body for strong 60m read
    b.box((0.0, -0.94, 0.66), (1.48, 0.06, 0.48), "barrier_rw")
    for sx in (-0.68, 0.68):
        for sy in (-0.84, 0.84):
            b.box((sx, sy, 0.50), (0.10, 0.10, 0.96), "wood_dark")
        b.cyl((sx, 0.90, 0.92), (sx, 1.28, 0.98), 0.038, 0.035, segs=5, uv="wood_dark")

    # 2 large chunky spoked wooden wheels (x = +-0.82, radius 0.45 m)
    for sx in (-0.82, 0.82):
        b.cyl((sx - 0.05, 0.0, 0.45), (sx + 0.05, 0.0, 0.45), 0.45, 0.45, segs=12, uv="wood_dark")
        b.cyl((sx - 0.06, 0.0, 0.45), (sx + 0.06, 0.0, 0.45), 0.32, 0.32, segs=10, uv="wood_light")
        b.cyl((sx - 0.07, 0.0, 0.45), (sx + 0.07, 0.0, 0.45), 0.10, 0.10, segs=6, uv="iron_dark")

    # Abundant high-contrast fruit crates & big colourful mounds
    crates = [
        (-0.40, -0.48, 1.12, 0.64, 0.76, "fruit_orange"),
        ( 0.40, -0.48, 1.12, 0.64, 0.76, "flower_yellow"),
        (-0.40,  0.42, 1.14, 0.64, 0.78, "fruit_green"),
        ( 0.40,  0.42, 1.12, 0.64, 0.78, "fruit_red"),
    ]
    for cx, cy, cz, cw, cd, fuv in crates:
        b.box((cx, cy, cz), (cw, cd, 0.26), "crate_wood", bevel=0.015)
        b.foliage_puff((cx, cy, cz + 0.20), cw * 0.46, cd * 0.44, 0.22, uv=fuv, seed=int(abs(cx * 10 + cy * 7)), count=1)

    # Wide bold tilted red umbrella canopy (2.30 m diameter, height 2.45 m)
    b.cyl((0.0, 0.05, 0.92), (-0.12, -0.08, 2.36), 0.042, 0.036, segs=6, uv="wood_dark")
    b.cyl((-0.12, -0.08, 2.06), (-0.15, -0.10, 2.45), 1.18, 0.14, segs=8, uv="umbrella_red")
    b.cyl((-0.12, -0.08, 1.94), (-0.12, -0.08, 2.08), 1.18, 1.18, segs=8, uv="tarp_cream")

    return b.finish(collection=collection)


def build_obs_truck(collection=None):
    """Bold light-blue/white Vietnamese mini flatbed kei-truck + hazard bumper (2.2 x 5.7 x 2.6m, <= 3,750 tris)."""
    b = KitBuilder("OBS_TRUCK")
    em_amber = b.register_emissive("EmissiveAmber", (1.0, 0.68, 0.12), strength=2.6)

    # Keep exact 5.7 m length (-2.85 .. +2.85) because game collision uses it!
    # Chassis & bold front/rear hazard bumpers
    b.box((0.0, 0.10, 0.54), (1.96, 5.15, 0.28), "iron_dark")
    b.box((0.0, -2.68, 0.58), (2.14, 0.34, 0.36), "barrier_rw", bevel=0.03)
    b.box((0.0,  2.76, 0.60), (2.12, 0.18, 0.32), "barrier_rw", bevel=0.02)

    # 4 chunky wheels with hubcaps
    for wx in (-0.96, 0.96):
        for wy in (-1.65, 1.65):
            b.cyl((wx - 0.15, wy, 0.42), (wx + 0.15, wy, 0.42), 0.42, 0.42, segs=10, uv="tire_rubber")
            b.cyl((wx - 0.165, wy, 0.42), (wx + 0.165, wy, 0.42), 0.24, 0.24, segs=8, uv="steel_tank")

    # Forward cab: bold light-blue lower body + tall white greenhouse
    b.box((0.0, -1.55, 1.12), (2.12, 2.02, 0.96), "truck_blue", bevel=0.06)
    b.box((0.0, -1.42, 1.98), (2.06, 1.74, 0.92), "truck_white", bevel=0.07)
    # Windshield, side windows, mirrors
    b.box((0.0, -2.30, 1.92), (1.80, 0.14, 0.72), "window_glass", rot_euler=(math.radians(14), 0.0, 0.0))
    for sx in (-1.04, 1.04):
        b.box((sx, -1.48, 1.94), (0.04, 1.02, 0.66), "window_glass")
        b.box((sx * 1.11, -2.08, 1.72), (0.15, 0.10, 0.28), "iron_dark")
    # Front grille, bright headlights, roof amber clearance lamps, rear taillights
    b.box((0.0, -2.57, 1.04), (1.24, 0.06, 0.26), "steel_tank")
    for hx in (-0.76, 0.76):
        b.box((hx, -2.57, 1.04), (0.34, 0.08, 0.26), "headlight_glow")
        b.box((hx, -2.85, 0.58), (0.28, 0.05, 0.12), "amber_lamp")
        b.box((hx,  2.85, 0.64), (0.32, 0.05, 0.16), "fruit_red")
        faces = b.box((hx * 0.75, -2.12, 2.48), (0.22, 0.14, 0.10), "amber_lamp")
        for f in faces:
            f.material_index = em_amber

    # Rear flatbed deck + drop-gates + headache rack
    b.box((0.0, 1.12, 0.86), (2.14, 3.38, 0.18), "truck_white", bevel=0.02)
    b.box((0.0, 2.78, 1.22), (2.14, 0.12, 0.64), "truck_white", bevel=0.02)
    for sx in (-1.03, 1.03):
        b.box((sx, 1.12, 1.22), (0.12, 3.38, 0.64), "truck_white", bevel=0.02)
    b.box((0.0, -0.52, 2.52), (2.08, 0.09, 0.09), "truck_white")
    for sx in (-0.98, -0.33, 0.33, 0.98):
        b.box((sx, -0.52, 1.76), (0.07, 0.07, 1.54), "truck_white")

    # Tall stacked wooden cargo crates + bright blue cargo tarp cap (reads bold at 60m!)
    crate_pos = [
        (-0.48, 0.35, 1.44, 0.88, 0.96, 1.00),
        ( 0.48, 0.35, 1.44, 0.88, 0.96, 1.00),
        (-0.48, 1.42, 1.38, 0.88, 0.94, 0.88),
        ( 0.48, 1.42, 1.50, 0.88, 0.94, 1.12),
    ]
    for cx, cy, cz, cw, cd, ch in crate_pos:
        b.box((cx, cy, cz), (cw, cd, ch), "crate_wood", bevel=0.025)
    b.box((0.0, 0.88, 2.02), (1.84, 2.04, 0.14), "tarp_blue", bevel=0.03)

    return b.finish(collection=collection)


def build_obs_moto(collection=None):
    """Chunkier oncoming Vietnamese scooter + rider + vivid delivery box + emissive headlight (1.0x2.1x1.85m, <= 3,000 tris)."""
    b = KitBuilder("OBS_MOTO")
    em_head = b.register_emissive("EmissiveHeadlight", (1.0, 0.95, 0.72), strength=4.2)

    # Chunkier wheels (radius 0.32 m)
    for wy in (-0.70, 0.66):
        b.cyl((-0.11, wy, 0.32), (0.11, wy, 0.32), 0.32, 0.32, segs=10, uv="tire_rubber")
        b.cyl((-0.12, wy, 0.32), (0.12, wy, 0.32), 0.17, 0.17, segs=8, uv="steel_tank")

    # Bold red/cream scooter body for higher street contrast
    b.box((0.0, 0.0, 0.36), (0.56, 0.96, 0.14), "scooter_red", bevel=0.025)
    b.box((0.0, 0.48, 0.66), (0.60, 0.80, 0.46), "scooter_red", bevel=0.045)
    b.box((0.0, -0.54, 0.78), (0.58, 0.26, 0.78), "scooter_cream", bevel=0.045)
    b.box((0.0, -0.70, 0.52), (0.34, 0.48, 0.16), "scooter_red", bevel=0.025)
    # Saddle seat & wide handlebars + bright rear delivery box
    b.box((0.0, 0.38, 0.94), (0.44, 0.76, 0.18), "scooter_seat", bevel=0.035)
    b.box((0.0, 0.84, 1.18), (0.54, 0.48, 0.44), "fruit_orange", bevel=0.03)
    b.box((0.0, -0.56, 1.18), (0.88, 0.12, 0.09), "steel_dark")

    # Larger, brighter emissive headlight disc facing -Y (toward player!)
    b.cyl((0.0, -0.62, 1.14), (0.0, -0.72, 1.14), 0.16, 0.16, segs=10, uv="steel_dark")
    hl_faces = b.cyl((0.0, -0.72, 1.14), (0.0, -0.76, 1.14), 0.14, 0.14, segs=10, uv="headlight_glow")
    for f in hl_faces:
        f.material_index = em_head

    # Chunky stylised rider seated on scooter (height ~1.84 m)
    b.box((0.0, 0.22, 1.30), (0.50, 0.34, 0.56), "rider_jacket", bevel=0.055,
          rot_euler=(math.radians(14), 0.0, 0.0))
    # Head + vivid red helmet + dark visor
    b.cyl((0.0, 0.14, 1.58), (0.0, 0.14, 1.72), 0.14, 0.14, segs=8, uv="rider_skin")
    b.foliage_puff((0.0, 0.15, 1.71), 0.20, 0.21, 0.19, uv="rider_helmet", seed=5, count=1)
    b.box((0.0, -0.04, 1.69), (0.28, 0.07, 0.11), "window_glass")
    # Arms & legs
    for sx in (-0.30, 0.30):
        b.cyl((sx, 0.18, 1.46), (sx * 1.18, -0.50, 1.20), 0.08, 0.062, segs=6, uv="rider_jacket")
        b.cyl((sx * 0.76, 0.26, 0.98), (sx * 0.88, -0.18, 0.64), 0.095, 0.082, segs=6, uv="laundry_blue")
        b.cyl((sx * 0.88, -0.18, 0.64), (sx * 0.80, -0.14, 0.38), 0.078, 0.068, segs=6, uv="laundry_blue")

    return b.finish(collection=collection)
