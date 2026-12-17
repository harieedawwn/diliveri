"""Vietnamese shophouse modules (5m wide x 12m deep x 10-14m high, <= 1,500 tris each).

Pivot: bottom-front-centre on the frontage line (front face at y=0 facing -Y,
building extends toward +Y). Exports to glTF with front facing +Z, body toward -Z.
"""
from .lib import KitBuilder


# ---------------------------------------------------------------------------
# Shared architectural helpers (budget-conscious, chunky stylised shapes)
# ---------------------------------------------------------------------------
def _add_rolling_shutter(b, cx=0.0, w=3.45, h=2.55, y_front=0.0):
    """Recessed Vietnamese corrugated rolling shutter with frame & bottom rail."""
    # Deep projecting surround jambs & header box so shutter reads recessed against facade
    b.box((cx - w * 0.5 - 0.09, y_front - 0.08, h * 0.5), (0.18, 0.22, h), "concrete_mid")
    b.box((cx + w * 0.5 + 0.09, y_front - 0.08, h * 0.5), (0.18, 0.22, h), "concrete_mid")
    b.box((cx, y_front - 0.10, h + 0.12), (w + 0.36, 0.26, 0.24), "concrete_dark")
    # Corrugated shutter face cleanly in front of main wall (y = -0.04) inside the jamb recess
    b.box((cx, y_front - 0.04, h * 0.5), (w, 0.06, h), "shutter_metal", kind="strip",
          mode="strip_z", z_range=(0.0, h))
    b.box((cx, y_front - 0.08, 0.08), (w, 0.08, 0.12), "iron_dark")
    b.box((cx, y_front - 0.14, 0.05), (w + 0.5, 0.30, 0.10), "curb_stone")


def _add_fascia_sign(b, slot, cx=0.0, z=3.02, w=3.30, h=0.58, y_front=0.0):
    """Shop fascia signboard cleanly positioned between shutter and 2nd-floor balcony."""
    b.box((cx, y_front - 0.09, z), (w + 0.10, 0.09, h + 0.08), "sign_frame")
    hw, hh = w * 0.5, h * 0.5
    yf = y_front - 0.14
    b.quad(
        (cx - hw, yf, z - hh),
        (cx + hw, yf, z - hh),
        (cx + hw, yf, z + hh),
        (cx - hw, yf, z + hh),
        slot, kind="sign",
    )


def _add_blade_sign(b, slot, x_side=-2.42, z=5.05, h=1.36, depth=0.46, y_front=0.0):
    """Projecting vertical hanging signboard perpendicular to facade."""
    sign_y = y_front - 0.42
    for bz in (z + h * 0.35, z - h * 0.35):
        b.box((x_side, y_front - 0.22, bz), (0.05, 0.44, 0.05), "iron_dark")
    b.box((x_side, sign_y, z), (0.08, depth + 0.08, h + 0.08), "sign_frame")
    hd, hh = depth * 0.5, h * 0.5
    b.quad(
        (x_side - 0.044, sign_y + hd, z - hh),
        (x_side - 0.044, sign_y - hd, z - hh),
        (x_side - 0.044, sign_y - hd, z + hh),
        (x_side - 0.044, sign_y + hd, z + hh),
        slot, kind="sign",
    )
    b.quad(
        (x_side + 0.044, sign_y - hd, z - hh),
        (x_side + 0.044, sign_y + hd, z - hh),
        (x_side + 0.044, sign_y + hd, z + hh),
        (x_side + 0.044, sign_y - hd, z + hh),
        slot, kind="sign",
    )


def _add_window(b, cx, cz, w=1.05, h=1.45, y_front=0.0, shutters=True, shutter_uv="shutter_wood",
                sill_uv="trim_cream"):
    """Recessed window with frame, sill, lintel, glass, and optional louvered shutters."""
    b.box((cx, y_front - 0.07, cz - h * 0.5 - 0.06), (w + 0.24, 0.18, 0.10), sill_uv)
    b.box((cx, y_front - 0.07, cz + h * 0.5 + 0.07), (w + 0.26, 0.20, 0.12), sill_uv)
    b.box((cx, y_front - 0.01, cz), (w + 0.10, 0.10, h + 0.08), "wood_dark")
    hw, hh = w * 0.46, h * 0.46
    b.quad(
        (cx - hw, y_front - 0.064, cz - hh),
        (cx + hw, y_front - 0.064, cz - hh),
        (cx + hw, y_front - 0.064, cz + hh),
        (cx - hw, y_front - 0.064, cz + hh),
        "window_glass",
    )
    b.box((cx, y_front - 0.072, cz), (0.05, 0.04, h * 0.92), "wood_dark")
    if shutters:
        sw = w * 0.45
        for s in (-1.0, 1.0):
            sx = cx + s * (w * 0.5 + sw * 0.5 + 0.04)
            b.box((sx, y_front - 0.06, cz), (sw, 0.06, h), shutter_uv)


def _add_side_window(b, x_wall, cy, cz, w=0.90, h=1.20, normal_sign=1.0, sill_uv="trim_cream"):
    """Small window on the building's side wall so 3/4 views & alley gaps have detail."""
    xo = x_wall + normal_sign * 0.04
    b.box((xo, cy, cz + h * 0.5 + 0.06), (0.14, w + 0.20, 0.10), sill_uv)
    b.box((x_wall + normal_sign * 0.02, cy, cz), (0.08, w, h), "shutter_wood")


def _add_balcony(b, cx, z_floor, w=4.5, depth=0.78, rail_h=0.90, y_front=0.0,
                 slab_uv="trim_cream", rail_uv="iron_dark", balusters=6):
    """Cantilevered balcony slab + corbels + wrought-iron railing."""
    b.box((cx, y_front - depth * 0.5, z_floor - 0.08), (w, depth, 0.16), slab_uv, bevel=0.02)
    for s in (-1.0, 1.0):
        bx = cx + s * (w * 0.38)
        b.box((bx, y_front - depth * 0.35, z_floor - 0.24), (0.18, depth * 0.55, 0.20), slab_uv)
    yf = y_front - depth + 0.05
    for rz in (z_floor + rail_h, z_floor + 0.10):
        b.box((cx, yf, rz), (w - 0.06, 0.05, 0.05), rail_uv)
        for s in (-1.0, 1.0):
            sx = cx + s * (w * 0.5 - 0.05)
            b.box((sx, y_front - depth * 0.5, rz), (0.05, depth - 0.04, 0.05), rail_uv)
    for i in range(balusters + 1):
        t = i / balusters
        bx = (cx - w * 0.5 + 0.05) + t * (w - 0.10)
        b.box((bx, yf, z_floor + rail_h * 0.5), (0.04, 0.04, rail_h), rail_uv)


def _add_ac_unit(b, cx, cz, y_front=0.0):
    """Wall-mounted outdoor AC condenser unit with fan grille & bracket."""
    ay = y_front - 0.19
    b.box((cx, ay, cz), (0.76, 0.34, 0.52), "ac_body")
    b.quad(
        (cx - 0.30, ay - 0.174, cz - 0.20),
        (cx + 0.12, ay - 0.174, cz - 0.20),
        (cx + 0.12, ay - 0.174, cz + 0.20),
        (cx - 0.30, ay - 0.174, cz + 0.20),
        "ac_grille",
    )
    b.box((cx, y_front - 0.17, cz - 0.28), (0.62, 0.34, 0.05), "iron_dark")


def _add_potted_plant(b, x, y, z_base, scale=1.0, flowers=False, seed=0):
    """Terracotta pot + chunky stylized foliage (+ optional pink bougainvillea)."""
    r_bot = 0.14 * scale
    r_top = 0.20 * scale
    ph = 0.28 * scale
    b.cyl((x, y, z_base), (x, y, z_base + ph), r_bot, r_top, segs=5, uv="pot_terracotta")
    b.foliage_puff((x, y, z_base + ph + 0.24 * scale), 0.32 * scale, 0.30 * scale, 0.28 * scale,
                   uv=("leaf_mid", "leaf_light"), seed=seed, count=2 if not flowers else 1)
    if flowers:
        b.foliage_puff((x - 0.14 * scale, y - 0.14 * scale, z_base + ph + 0.34 * scale),
                       0.26 * scale, 0.24 * scale, 0.22 * scale,
                       uv=("flower_pink", "flower_magenta"), seed=seed + 7, count=2)


def _add_water_tank_vertical(b, cx, cy, z_roof):
    """Iconic Vietnamese stainless steel vertical water tank on 4-leg stand."""
    stand_h = 0.78
    r = 0.56
    tank_h = 1.32
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            b.cyl(
                (cx + sx * 0.56, cy + sy * 0.56, z_roof),
                (cx + sx * 0.42, cy + sy * 0.42, z_roof + stand_h),
                0.035, 0.035, segs=4, uv="steel_dark", cap=False,
            )
    b.box((cx, cy, z_roof + stand_h), (1.02, 1.02, 0.08), "steel_dark")
    b.cyl((cx, cy, z_roof + stand_h + 0.04), (cx, cy, z_roof + stand_h + tank_h),
          r, r, segs=8, uv="steel_tank")
    b.cyl((cx, cy, z_roof + stand_h + tank_h), (cx, cy, z_roof + stand_h + tank_h + 0.18),
          r, r * 0.65, segs=8, uv="steel_tank")


def _add_water_tank_horizontal(b, cx, cy, z_roof):
    """Horizontal cylindrical stainless steel water tank on cradle stand."""
    stand_h = 0.42
    r = 0.48
    length = 1.45
    for sx in (-0.48, 0.48):
        b.box((cx + sx, cy, z_roof + stand_h * 0.5), (0.09, 0.88, stand_h), "steel_dark")
    b.cyl((cx - length * 0.5, cy, z_roof + stand_h + r * 0.85),
          (cx + length * 0.5, cy, z_roof + stand_h + r * 0.85),
          r, r, segs=8, uv="steel_tank")


# ---------------------------------------------------------------------------
# SHP_A: Ochre yellow 3-floor shophouse (kit-zoom-1a hero reference)
# ---------------------------------------------------------------------------
def build_shp_a(collection=None):
    b = KitBuilder("SHP_A")
    W, D, H = 5.0, 12.0, 9.6

    b.box((0.0, D * 0.5, H * 0.5), (W, D, H), "wall_ochre", kind="strip",
          mode="strip_z", z_range=(0.0, H), bevel=0.03, bevel_segs=1)

    for mz in (3.58, 6.58):
        b.box((0.0, -0.05, mz), (W + 0.08, 0.12, 0.14), "trim_ochre")
    for sx in (-2.38, 2.38):
        b.box((sx, -0.04, H * 0.5), (0.24, 0.10, H), "trim_ochre")

    # Side-wall windows for 3/4 view & alley gaps
    _add_side_window(b, -2.5, 2.6, 5.2, normal_sign=-1.0)
    _add_side_window(b, -2.5, 2.6, 8.0, normal_sign=-1.0)
    _add_side_window(b,  2.5, 2.6, 5.2, normal_sign=1.0)

    # Ground floor: rolling shutter + fascia sign cleanly below 2nd-floor balcony + blade sign
    _add_rolling_shutter(b, cx=0.0, w=3.55, h=2.55)
    _add_fascia_sign(b, "H0", cx=0.0, z=3.02, w=3.35, h=0.58)  # PHỞ BÀ TƯ
    _add_blade_sign(b, "V0", x_side=-2.42, z=5.05, h=1.36, depth=0.44)

    # 2nd floor
    _add_balcony(b, cx=0.0, z_floor=3.70, w=4.60, depth=0.80, rail_h=0.88,
                 slab_uv="trim_cream", balusters=5)
    _add_window(b, cx=0.0, cz=4.95, w=1.42, h=2.00, shutters=True, shutter_uv="shutter_wood",
                sill_uv="trim_cream")
    _add_potted_plant(b, -1.85, -0.46, 3.70, scale=1.18, flowers=True, seed=11)
    _add_potted_plant(b, 1.75, -0.46, 3.70, scale=1.05, flowers=False, seed=17)
    _add_ac_unit(b, cx=1.72, cz=5.75)

    # 3rd floor
    _add_balcony(b, cx=-0.85, z_floor=6.68, w=2.70, depth=0.72, rail_h=0.86,
                 slab_uv="trim_cream", balusters=4)
    _add_window(b, cx=-0.85, cz=7.88, w=1.18, h=1.78, shutters=False, sill_uv="trim_cream")
    _add_window(b, cx=1.45, cz=8.10, w=0.95, h=1.22, shutters=False, sill_uv="trim_cream")
    _add_potted_plant(b, -1.85, -0.40, 6.68, scale=0.92, flowers=False, seed=23)
    _add_ac_unit(b, cx=1.50, cz=6.95)

    # Sloped terracotta roof eave across front (5 ribs keeps crisp silhouette under 1,500 tri cap)
    b.sloped_roof_eave(-2.60, 2.60, y_back=0.05, y_front=-0.88, z_top=9.55, z_bot=9.00,
                       thick=0.14, uv="roof_tile", kind="strip", ribs=5)
    for cx in (-1.9, 0.0, 1.9):
        b.box((cx, -0.35, 8.98), (0.14, 0.65, 0.16), "wood_dark")

    # Rooftop parapet + water tank + bulkhead + antenna
    b.box((0.0, 0.16, 10.05), (W, 0.24, 0.90), "trim_ochre")
    b.box((0.0, 0.16, 10.52), (W + 0.12, 0.34, 0.12), "trim_cream")
    for sx in (-2.38, 2.38):
        b.box((sx, D * 0.5, 9.95), (0.24, D, 0.70), "trim_ochre")
    b.box((0.0, D - 0.14, 9.95), (W, 0.28, 0.70), "trim_ochre")

    _add_water_tank_vertical(b, cx=-1.25, cy=2.4, z_roof=9.6)
    b.box((1.25, 3.2, 10.35), (1.85, 2.2, 1.50), "trim_cream")
    b.box((1.25, 2.08, 10.22), (0.78, 0.08, 1.20), "wood_dark")
    b.cyl((1.55, 2.6, 11.10), (1.55, 2.6, 12.15), 0.025, 0.02, segs=4, uv="iron_dark", cap=False)
    b.cyl((1.05, 2.6, 11.95), (2.05, 2.6, 11.95), 0.018, 0.018, segs=4, uv="iron_dark", cap=False)

    b.catenary((-2.35, -0.14, 6.45), (2.35, -0.14, 6.45), sag=0.20, radius=0.016, segs_len=4, segs_rad=4)

    return b.finish(collection=collection)


# ---------------------------------------------------------------------------
# SHP_B: Terracotta/coral red 3-story shophouse (overview sheet #2)
# ---------------------------------------------------------------------------
def build_shp_b(collection=None):
    b = KitBuilder("SHP_B")
    W, D, H = 5.0, 12.0, 10.6

    b.box((0.0, D * 0.5, H * 0.5), (W, D, H), "wall_terracotta", kind="strip",
          mode="strip_z", z_range=(0.0, H), bevel=0.03, bevel_segs=1)

    for mz in (3.62, 6.98, 10.55):
        b.box((0.0, -0.06, mz), (W + 0.14, 0.18, 0.16), "trim_terracotta")

    _add_side_window(b, -2.5, 2.8, 5.2, normal_sign=-1.0)
    _add_side_window(b,  2.5, 2.8, 5.2, normal_sign=1.0)
    _add_side_window(b,  2.5, 2.8, 8.5, normal_sign=1.0)

    # Ground floor: rolling shutter + fascia sign cleanly visible + striped awning below sign
    _add_rolling_shutter(b, cx=0.0, w=3.50, h=2.45)
    b.sloped_roof_eave(-2.15, 2.15, y_back=0.0, y_front=-1.10, z_top=2.92, z_bot=2.42,
                       thick=0.07, uv="awning_ochre", kind="strip", ribs=0)
    _add_fascia_sign(b, "H4", cx=0.0, z=3.26, w=3.15, h=0.54)  # BÁNH MÌ 37
    _add_blade_sign(b, "V2", x_side=-2.42, z=5.35, h=1.38, depth=0.46)

    # 2nd floor: full balcony, twin doors, laundry line, plants, AC
    _add_balcony(b, cx=0.0, z_floor=3.75, w=4.65, depth=0.82, rail_h=0.88,
                 slab_uv="trim_terracotta", balusters=7)
    _add_window(b, cx=-1.05, cz=5.18, w=1.05, h=1.92, shutters=False, sill_uv="trim_cream")
    _add_window(b, cx=0.85, cz=5.18, w=1.05, h=1.92, shutters=False, sill_uv="trim_cream")
    _add_potted_plant(b, -1.92, -0.45, 3.75, scale=0.98, flowers=False, seed=31)
    _add_potted_plant(b, 1.92, -0.45, 3.75, scale=0.98, flowers=False, seed=37)
    b.catenary((-1.75, -0.58, 5.45), (1.75, -0.58, 5.45), sag=0.14, radius=0.012, segs_len=4, segs_rad=4)
    for lx, luv, lh in ((-0.75, "laundry_cream", 0.58), (0.0, "laundry_blue", 0.64), (0.72, "laundry_pink", 0.52)):
        b.box((lx, -0.58, 5.08), (0.44, 0.04, lh), luv)

    # 3rd floor: full balcony, 3 windows, plants, AC
    _add_balcony(b, cx=0.0, z_floor=7.08, w=4.65, depth=0.82, rail_h=0.88,
                 slab_uv="trim_terracotta", balusters=7)
    _add_window(b, cx=-1.22, cz=8.52, w=0.96, h=1.78, shutters=False, sill_uv="trim_cream")
    _add_window(b, cx=0.0, cz=8.52, w=1.04, h=2.02, shutters=False, sill_uv="trim_cream")
    _add_window(b, cx=1.22, cz=8.52, w=0.96, h=1.78, shutters=False, sill_uv="trim_cream")
    _add_potted_plant(b, -1.90, -0.45, 7.08, scale=1.05, flowers=True, seed=41)
    _add_potted_plant(b, 1.88, -0.45, 7.08, scale=0.92, flowers=False, seed=43)
    _add_ac_unit(b, cx=1.90, cz=6.25)

    # Rooftop parapet + horizontal stainless water tank + rooftop access shed
    b.box((0.0, 0.16, 11.05), (W, 0.28, 0.90), "trim_terracotta")
    b.box((0.0, 0.16, 11.54), (W + 0.14, 0.36, 0.12), "trim_cream")
    for sx in (-2.38, 2.38):
        b.box((sx, D * 0.5, 10.95), (0.24, D, 0.72), "trim_terracotta")
    b.box((0.0, D - 0.14, 10.95), (W, 0.28, 0.72), "trim_terracotta")

    _add_water_tank_horizontal(b, cx=-1.05, cy=2.45, z_roof=10.6)
    b.box((1.35, 3.6, 11.35), (1.75, 2.0, 1.50), "trim_terracotta")
    b.box((1.35, 3.6, 12.14), (1.92, 2.16, 0.12), "trim_cream")

    return b.finish(collection=collection)


# ---------------------------------------------------------------------------
# SHP_C: Mint-green 2-story colonial shophouse with pitched terracotta roof
# ---------------------------------------------------------------------------
def build_shp_c(collection=None):
    b = KitBuilder("SHP_C")
    W, D, H = 5.0, 12.0, 7.6

    b.box((0.0, D * 0.5, H * 0.5), (W, D, H), "wall_mint", kind="strip",
          mode="strip_z", z_range=(0.0, H), bevel=0.03, bevel_segs=1)
    b.box((0.0, -0.05, 3.55), (W + 0.10, 0.14, 0.14), "trim_mint")

    _add_side_window(b, -2.5, 2.8, 5.1, normal_sign=-1.0, sill_uv="trim_cream")
    _add_side_window(b,  2.5, 2.8, 5.1, normal_sign=1.0, sill_uv="trim_cream")

    # Ground floor: rolling shutter + striped mint awning + TẠP HÓA MINH CHÂU sign
    _add_rolling_shutter(b, cx=0.0, w=3.50, h=2.45)
    b.sloped_roof_eave(-2.10, 2.10, y_back=0.0, y_front=-1.05, z_top=2.92, z_bot=2.44,
                       thick=0.07, uv="awning_mint", kind="strip", ribs=0)
    _add_fascia_sign(b, "H1", cx=0.0, z=3.24, w=3.35, h=0.54)  # TẠP HÓA MINH CHÂU
    _add_blade_sign(b, "V3", x_side=-2.42, z=5.00, h=1.32, depth=0.44)

    # 2nd floor: colonial balcony + 3 tall windows with green shutters + plants + AC
    _add_balcony(b, cx=0.0, z_floor=3.68, w=4.55, depth=0.78, rail_h=0.88,
                 slab_uv="trim_mint", balusters=6)
    _add_window(b, cx=-1.28, cz=5.12, w=0.88, h=1.85, shutters=False, sill_uv="trim_cream")
    _add_window(b, cx=0.0, cz=5.18, w=1.08, h=2.02, shutters=False, sill_uv="trim_cream")
    _add_window(b, cx=1.28, cz=5.12, w=0.88, h=1.85, shutters=False, sill_uv="trim_cream")
    _add_potted_plant(b, -1.85, -0.44, 3.68, scale=1.08, flowers=False, seed=51)
    _add_potted_plant(b,  1.82, -0.44, 3.68, scale=1.00, flowers=False, seed=53)
    _add_ac_unit(b, cx=1.92, cz=2.85)

    # Iconic pitched Vietnamese terracotta roof (front slope + back slope + gable walls + ridge beam)
    ridge_y = 3.2
    ridge_z = 10.4
    b.sloped_roof_eave(-2.62, 2.62, y_back=ridge_y, y_front=-0.75, z_top=ridge_z, z_bot=7.35,
                       thick=0.16, uv="roof_tile", kind="strip", ribs=6)
    b.sloped_roof_eave(-2.62, 2.62, y_back=ridge_y, y_front=6.8, z_top=ridge_z, z_bot=7.50,
                       thick=0.16, uv="roof_tile", kind="strip", ribs=0)
    # Ridge cap beam
    b.box((0.0, ridge_y, ridge_z + 0.08), (W + 0.24, 0.24, 0.20), "roof_ridge")
    # Gable filler tucked cleanly under the pitched roof slopes
    b.box((0.0, ridge_y + 0.35, 8.35), (W - 0.06, 3.6, 1.50), "wall_mint", kind="strip",
          mode="strip_z", z_range=(0.0, 10.4))
    # Rear flat roof terrace + vertical water tank peeking behind ridge
    _add_water_tank_vertical(b, cx=1.20, cy=8.4, z_roof=7.6)

    return b.finish(collection=collection)


# ---------------------------------------------------------------------------
# SHP_D: Warm aged ivory/cream 3-story shophouse (overview sheet #4)
# ---------------------------------------------------------------------------
def build_shp_d(collection=None):
    b = KitBuilder("SHP_D")
    W, D, H = 5.0, 12.0, 10.2

    b.box((0.0, D * 0.5, H * 0.5), (W, D, H), "wall_cream", kind="strip",
          mode="strip_z", z_range=(0.0, H), bevel=0.03, bevel_segs=1)
    for mz in (3.55, 6.80, 10.15):
        b.box((0.0, -0.06, mz), (W + 0.14, 0.16, 0.16), "trim_cream")

    _add_side_window(b, -2.5, 3.0, 5.0, normal_sign=-1.0)
    _add_side_window(b,  2.5, 3.0, 8.2, normal_sign=1.0)

    # Ground floor: rolling shutter + striped red awning + CÀ PHÊ GIÓ sign
    _add_rolling_shutter(b, cx=0.0, w=3.50, h=2.48)
    b.sloped_roof_eave(-2.05, 2.05, y_back=0.0, y_front=-1.00, z_top=2.94, z_bot=2.48,
                       thick=0.06, uv="awning_red", kind="strip", ribs=0)
    _add_fascia_sign(b, "H3", cx=0.0, z=3.26, w=3.20, h=0.54)  # CÀ PHÊ GIÓ
    _add_blade_sign(b, "V1", x_side=-2.42, z=5.20, h=1.38, depth=0.44)

    # 2nd & 3rd floor: concrete balustrade balconies + 3 windows + lush plants + AC
    for fl_z, win_z, seed in ((3.68, 5.08, 61), (6.92, 8.32, 67)):
        # Concrete low parapet balustrade instead of iron rails (distinct silhouette!)
        b.box((0.0, -0.40, fl_z - 0.08), (4.65, 0.80, 0.16), "trim_cream", bevel=0.02)
        b.box((0.0, -0.74, fl_z + 0.42), (4.65, 0.12, 0.82), "trim_cream")
        b.box((0.0, -0.74, fl_z + 0.86), (4.72, 0.18, 0.10), "concrete_mid")
        for sx in (-2.26, 2.26):
            b.box((sx, -0.40, fl_z + 0.42), (0.12, 0.72, 0.82), "trim_cream")
        _add_window(b, cx=-1.20, cz=win_z, w=0.92, h=1.78, shutters=False, sill_uv="trim_cream")
        _add_window(b, cx=0.0, cz=win_z, w=1.08, h=1.98, shutters=False, sill_uv="trim_cream")
        _add_window(b, cx=1.20, cz=win_z, w=0.92, h=1.78, shutters=False, sill_uv="trim_cream")
        _add_potted_plant(b, -1.85, -0.42, fl_z, scale=1.02, flowers=False, seed=seed)
        _add_potted_plant(b,  1.85, -0.42, fl_z, scale=0.95, flowers=False, seed=seed + 3)

    _add_ac_unit(b, cx=1.88, cz=5.95)

    # Overhanging flat roof cornice + vertical stainless water tank
    b.box((0.0, -0.25, 10.30), (W + 0.20, 0.60, 0.22), "trim_cream", bevel=0.02)
    b.box((0.0, 0.14, 10.65), (W, 0.24, 0.72), "trim_cream")
    for sx in (-2.38, 2.38):
        b.box((sx, D * 0.5, 10.55), (0.24, D, 0.52), "trim_cream")
    _add_water_tank_vertical(b, cx=1.15, cy=2.4, z_roof=10.2)

    return b.finish(collection=collection)


# ---------------------------------------------------------------------------
# SHP_E: Warm apricot/peach 3-story shophouse (green shutters + red awning)
# ---------------------------------------------------------------------------
def build_shp_e(collection=None):
    b = KitBuilder("SHP_E")
    W, D, H = 5.0, 12.0, 10.8

    b.box((0.0, D * 0.5, H * 0.5), (W, D, H), "wall_peach", kind="strip",
          mode="strip_z", z_range=(0.0, H), bevel=0.03, bevel_segs=1)
    for mz in (3.60, 7.00, 10.75):
        b.box((0.0, -0.05, mz), (W + 0.10, 0.14, 0.14), "trim_cream")

    _add_rolling_shutter(b, cx=0.0, w=3.55, h=2.50)
    b.sloped_roof_eave(-2.25, 2.25, y_back=0.0, y_front=-1.18, z_top=2.96, z_bot=2.45,
                       thick=0.07, uv="awning_red", kind="strip", ribs=0)
    _add_fascia_sign(b, "H6", cx=0.0, z=3.28, w=3.25, h=0.54)  # CƠM TẤM CÔ BA
    _add_blade_sign(b, "V5", x_side=2.42, z=5.20, h=1.35, depth=0.44)

    # 2nd floor: green louvered shutters + iron balcony + bougainvillea
    _add_balcony(b, cx=0.0, z_floor=3.72, w=4.50, depth=0.76, rail_h=0.88,
                 slab_uv="trim_cream", balusters=6)
    _add_window(b, cx=0.0, cz=5.12, w=1.40, h=1.98, shutters=True, shutter_uv="shutter_green",
                sill_uv="trim_cream")
    _add_potted_plant(b, -1.85, -0.44, 3.72, scale=1.08, flowers=True, seed=71)
    _add_ac_unit(b, cx=1.78, cz=5.85)

    # 3rd floor: twin windows with green shutters + narrow right balcony + laundry
    _add_balcony(b, cx=0.85, z_floor=7.12, w=2.75, depth=0.70, rail_h=0.86,
                 slab_uv="trim_cream", balusters=4)
    _add_window(b, cx=-1.30, cz=8.55, w=1.00, h=1.55, shutters=True, shutter_uv="shutter_green",
                sill_uv="trim_cream")
    _add_window(b, cx=0.85, cz=8.52, w=1.20, h=1.90, shutters=False, sill_uv="trim_cream")
    _add_potted_plant(b, 1.82, -0.40, 7.12, scale=0.92, flowers=False, seed=73)

    # Rooftop parapet + blue-roofed rooftop pergola/corrugated shed
    b.box((0.0, 0.16, 11.20), (W, 0.24, 0.80), "trim_cream")
    for sx in (-2.1, 2.1):
        b.cyl((sx, 1.0, 10.8), (sx, 1.0, 12.6), 0.04, 0.04, segs=4, uv="iron_dark")
        b.cyl((sx, 4.2, 10.8), (sx, 4.2, 12.9), 0.04, 0.04, segs=4, uv="iron_dark")
    b.sloped_roof_eave(-2.3, 2.3, y_back=4.4, y_front=0.6, z_top=12.95, z_bot=12.55,
                       thick=0.08, uv="awning_blue", kind="strip", ribs=0)

    return b.finish(collection=collection)


# ---------------------------------------------------------------------------
# SHP_F: Dusty sage-blue 2-story workshop shophouse (SỬA XE HÙNG)
# ---------------------------------------------------------------------------
def build_shp_f(collection=None):
    b = KitBuilder("SHP_F")
    W, D, H = 5.0, 12.0, 8.6

    b.box((0.0, D * 0.5, H * 0.5), (W, D, H), "wall_sage", kind="strip",
          mode="strip_z", z_range=(0.0, H), bevel=0.03, bevel_segs=1)
    b.box((0.0, -0.05, 3.60), (W + 0.10, 0.14, 0.14), "trim_cream")

    # Wide workshop rolling shutter + blue-orange striped awning + SỬA XE HÙNG sign
    _add_rolling_shutter(b, cx=0.0, w=3.85, h=2.55)
    b.sloped_roof_eave(-2.30, 2.30, y_back=0.0, y_front=-1.15, z_top=2.98, z_bot=2.48,
                       thick=0.07, uv="awning_blue", kind="strip", ribs=0)
    _add_fascia_sign(b, "H2", cx=0.0, z=3.30, w=3.50, h=0.56)  # SỬA XE HÙNG
    _add_blade_sign(b, "V4", x_side=2.42, z=5.05, h=1.35, depth=0.44)

    # 2nd floor: balcony + twin shuttered windows + AC + plants
    _add_balcony(b, cx=0.0, z_floor=3.72, w=4.60, depth=0.78, rail_h=0.88,
                 slab_uv="concrete_light", balusters=6)
    _add_window(b, cx=-1.05, cz=5.15, w=1.05, h=1.85, shutters=True, shutter_uv="shutter_wood",
                sill_uv="trim_cream")
    _add_window(b, cx=1.05, cz=5.15, w=1.05, h=1.85, shutters=False, sill_uv="trim_cream")
    _add_potted_plant(b, -1.88, -0.44, 3.72, scale=1.0, flowers=False, seed=81)
    _add_ac_unit(b, cx=1.78, cz=6.45)

    # Terracotta eave + rooftop parapet + horizontal water tank
    b.sloped_roof_eave(-2.58, 2.58, y_back=0.05, y_front=-0.82, z_top=8.55, z_bot=8.05,
                       thick=0.14, uv="roof_tile", kind="strip", ribs=5)
    b.box((0.0, 0.16, 9.05), (W, 0.24, 0.88), "wall_sage", kind="strip",
          mode="strip_z", z_range=(0.0, 9.5))
    b.box((0.0, 0.16, 9.52), (W + 0.12, 0.32, 0.12), "trim_cream")
    _add_water_tank_horizontal(b, cx=0.0, cy=2.6, z_roof=8.6)

    return b.finish(collection=collection)

