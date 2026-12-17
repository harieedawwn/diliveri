"""Special street-kit building modules (§4):
- SHP_HALF_A, SHP_HALF_B (2.5 x 12 x 8-11 m, <= 900 tris)
- ALLEY_GAP (2.5 x 12 x 4 m, <= 300 tris)
- SHP_CORNER (7 x 7 x 12 m, <= 2,500 tris)
- WALL_CLOSED (14 x 1 x 10 m, <= 800 tris)
- CULDESAC_END (14 x 2 x 3 m, <= 600 tris)
"""
import math
from .lib import KitBuilder
from .shophouses import (
    _add_rolling_shutter, _add_fascia_sign, _add_blade_sign, _add_window,
    _add_balcony, _add_ac_unit, _add_potted_plant, _add_water_tank_vertical,
)


def build_shp_half_a(collection=None):
    """Narrow 2.5m warm cream tube-house filler (<= 900 tris)."""
    b = KitBuilder("SHP_HALF_A")
    W, D, H = 2.5, 12.0, 8.8
    b.box((0.0, D * 0.5, H * 0.5), (W, D, H), "wall_cream", kind="strip",
          mode="strip_z", z_range=(0.0, H), bevel=0.025)
    b.box((0.0, -0.05, 3.55), (W + 0.08, 0.12, 0.14), "trim_cream")

    _add_rolling_shutter(b, cx=0.0, w=1.85, h=2.45)
    b.sloped_roof_eave(-1.15, 1.15, y_back=0.0, y_front=-0.95, z_top=2.92, z_bot=2.45,
                       thick=0.06, uv="awning_mint", kind="strip", ribs=0)
    _add_blade_sign(b, "V6", x_side=-1.18, z=4.85, h=1.25, depth=0.40)  # TRÀ ĐÁ

    _add_balcony(b, cx=0.0, z_floor=3.68, w=2.25, depth=0.68, rail_h=0.86,
                 slab_uv="trim_cream", balusters=3)
    _add_window(b, cx=0.0, cz=5.05, w=1.05, h=1.85, shutters=False, sill_uv="trim_cream")
    _add_potted_plant(b, 0.72, -0.38, 3.68, scale=0.85, flowers=False, seed=91)

    _add_window(b, cx=0.0, cz=7.45, w=1.05, h=1.45, shutters=True, shutter_uv="shutter_wood",
                sill_uv="trim_cream")
    b.sloped_roof_eave(-1.32, 1.32, y_back=0.05, y_front=-0.75, z_top=8.75, z_bot=8.25,
                       thick=0.12, uv="roof_tile", kind="strip", ribs=3)
    b.box((0.0, 0.16, 9.15), (W, 0.22, 0.68), "trim_cream")
    return b.finish(collection=collection)


def build_shp_half_b(collection=None):
    """Narrow 2.5m terracotta-ochre 3-floor tube-house filler (<= 900 tris)."""
    b = KitBuilder("SHP_HALF_B")
    W, D, H = 2.5, 12.0, 10.6
    b.box((0.0, D * 0.5, H * 0.5), (W, D, H), "wall_ochre", kind="strip",
          mode="strip_z", z_range=(0.0, H), bevel=0.025)
    for mz in (3.55, 6.85, 10.55):
        b.box((0.0, -0.05, mz), (W + 0.08, 0.12, 0.14), "trim_ochre")

    _add_rolling_shutter(b, cx=0.0, w=1.85, h=2.50)
    _add_window(b, cx=0.0, cz=5.15, w=1.05, h=1.75, shutters=True, shutter_uv="shutter_green",
                sill_uv="trim_cream")
    _add_ac_unit(b, cx=0.55, cz=3.95)

    _add_balcony(b, cx=0.0, z_floor=6.98, w=2.25, depth=0.68, rail_h=0.86,
                 slab_uv="trim_ochre", balusters=3)
    _add_window(b, cx=0.0, cz=8.35, w=1.05, h=1.85, shutters=False, sill_uv="trim_cream")
    _add_potted_plant(b, -0.68, -0.38, 6.98, scale=0.85, flowers=True, seed=93)

    b.box((0.0, 0.16, 11.00), (W, 0.24, 0.80), "trim_ochre")
    return b.finish(collection=collection)


def build_alley_gap(collection=None):
    """2.5 x 12 x 4m dark alley mouth with weathered side walls & hanging wires (<= 300 tris)."""
    b = KitBuilder("ALLEY_GAP")
    W, D, H = 2.5, 12.0, 4.0
    # Dark damp alley floor
    b.box((0.0, D * 0.5, 0.03), (W, D, 0.06), "asphalt_dark")
    # Recessed dark back wall (at y = 10.5) so player never sees void
    b.box((0.0, 10.8, H * 0.5), (W, 0.4, H), "alley_dark", kind="strip",
          mode="strip_z", z_range=(0.0, H))
    # Thin weathered masonry side liners (x = +-1.20)
    for sx in (-1.20, 1.20):
        b.box((sx, D * 0.5, H * 0.5), (0.10, D, H), "alley_dark", kind="strip",
              mode="strip_z", z_range=(0.0, H))
    # Small entrance curb + 3 sagging overhead utility wires crossing the alley mouth
    b.box((0.0, 0.05, 0.04), (W, 0.22, 0.08), "curb_stone")
    for wy, wz, sag in ((0.4, 3.65, 0.32), (1.8, 3.85, 0.25), (3.4, 3.55, 0.36)):
        b.catenary((-1.25, wy, wz), (1.25, wy, wz), sag=sag, radius=0.018, segs_len=4, segs_rad=4)
    return b.finish(collection=collection)


def build_shp_corner(collection=None):
    """7 x 7 x 12m corner shophouse wrapping a junction (two frontages: -Y and -X, <= 2,500 tris)."""
    b = KitBuilder("SHP_CORNER")
    W, D, H = 7.0, 7.0, 10.2
    # Main corner block (centred at x=0, y=3.5 so front face is y=0, extends to y=7.0)
    b.box((0.0, D * 0.5, H * 0.5), (W, D, H), "wall_ochre", kind="strip",
          mode="strip_z", z_range=(0.0, H), bevel=0.04, bevel_segs=1)

    # Terracotta accent wing on the right half for two-tone corner interest (like overview sheet!)
    b.box((1.75, D * 0.5, H * 0.5), (3.52, D + 0.02, H + 0.02), "wall_peach", kind="strip",
          mode="strip_z", z_range=(0.0, H))

    # Wrap-around cornice bands on front (-Y) and left (-X)
    for mz in (3.55, 6.85, 10.15):
        b.box((0.0, -0.06, mz), (W + 0.16, 0.18, 0.16), "trim_cream")
        b.box((-W * 0.5 - 0.06, D * 0.5, mz), (0.18, D + 0.16, 0.16), "trim_cream")

    # Front (-Y) frontage: twin rolling shutters + striped awnings + TIỆM THUỐC AN KHANG sign
    _add_rolling_shutter(b, cx=-1.65, w=2.55, h=2.45)
    _add_rolling_shutter(b, cx= 1.65, w=2.55, h=2.45)
    b.sloped_roof_eave(-3.10, -0.25, y_back=0.0, y_front=-1.05, z_top=2.92, z_bot=2.44,
                       thick=0.06, uv="awning_mint", kind="strip", ribs=0)
    b.sloped_roof_eave(0.25, 3.10, y_back=0.0, y_front=-1.05, z_top=2.92, z_bot=2.44,
                       thick=0.06, uv="awning_red", kind="strip", ribs=0)
    _add_fascia_sign(b, "H5", cx=-1.65, z=3.26, w=2.65, h=0.52)  # TIỆM THUỐC AN KHANG
    _add_fascia_sign(b, "H7", cx= 1.65, z=3.26, w=2.65, h=0.52)  # GIẶT ỦI SẠCH
    _add_blade_sign(b, "V0", x_side=-3.45, z=5.25, h=1.40, depth=0.46)

    # Front 2nd & 3rd floor balconies + windows + plants + AC
    _add_balcony(b, cx=0.0, z_floor=3.68, w=6.60, depth=0.80, rail_h=0.88,
                 slab_uv="trim_cream", balusters=8)
    for wx in (-2.0, 0.0, 2.0):
        _add_window(b, cx=wx, cz=5.12, w=1.08, h=1.88, shutters=False, sill_uv="trim_cream")
        _add_window(b, cx=wx, cz=8.38, w=1.08, h=1.82, shutters=False, sill_uv="trim_cream")
    _add_balcony(b, cx=0.0, z_floor=6.98, w=4.40, depth=0.72, rail_h=0.86,
                 slab_uv="trim_cream", balusters=5)
    _add_potted_plant(b, -2.75, -0.44, 3.68, scale=1.05, flowers=True, seed=101)
    _add_potted_plant(b,  2.75, -0.44, 3.68, scale=1.02, flowers=False, seed=102)
    _add_potted_plant(b, -1.75, -0.42, 6.98, scale=0.92, flowers=False, seed=103)
    _add_ac_unit(b, cx=2.65, cz=7.85)

    # Second frontage on left (-X face, x = -3.5): shutter + windows + balcony railing
    b.box((-3.54, 3.5, 1.25), (0.06, 3.4, 2.45), "shutter_metal", kind="strip",
          mode="strip_z", z_range=(0.0, 2.45))
    b.box((-3.92, 3.5, 3.60), (0.80, 6.4, 0.16), "trim_cream")
    b.box((-4.28, 3.5, 4.52), (0.05, 6.3, 0.05), "iron_dark")
    for wy in (1.8, 3.5, 5.2):
        b.box((-3.53, wy, 5.10), (0.08, 1.02, 1.75), "window_glass")
        b.box((-3.53, wy, 8.35), (0.08, 1.02, 1.65), "window_glass")

    # Rooftop parapet + stainless water tank
    b.box((0.0, 0.16, 10.62), (W, 0.24, 0.86), "trim_cream")
    b.box((-W * 0.5 + 0.14, D * 0.5, 10.62), (0.24, D, 0.86), "trim_cream")
    b.box((W * 0.5 - 0.14, D * 0.5, 10.62), (0.24, D, 0.86), "trim_cream")
    b.box((0.0, D - 0.14, 10.62), (W, 0.24, 0.86), "trim_cream")
    _add_water_tank_vertical(b, cx=-1.45, cy=2.8, z_roof=10.2)

    return b.finish(collection=collection)


def build_wall_closed(collection=None):
    """14 x 1 x 10m building frontage closing a street end / T-junction wall (<= 800 tris)."""
    b = KitBuilder("WALL_CLOSED")
    W, D, H = 14.0, 1.0, 10.0

    # 3 distinct shophouse bays side-by-side so T-end reads like a real street block
    b.box((-4.67, D * 0.5, H * 0.5), (4.66, D, H), "wall_ochre", kind="strip",
          mode="strip_z", z_range=(0.0, H))
    b.box(( 0.00, D * 0.5, (H + 0.8) * 0.5), (4.68, D + 0.08, H + 0.8), "wall_terracotta",
          kind="strip", mode="strip_z", z_range=(0.0, H + 0.8))
    b.box(( 4.67, D * 0.5, (H - 0.6) * 0.5), (4.66, D, H - 0.6), "wall_mint", kind="strip",
          mode="strip_z", z_range=(0.0, H - 0.6))

    # Cornices & ground rolling shutters across all 3 bays
    for bx, sign_slot in ((-4.67, "H0"), (0.0, "H4"), (4.67, "H1")):
        _add_rolling_shutter(b, cx=bx, w=3.20, h=2.45)
        _add_fascia_sign(b, sign_slot, cx=bx, z=3.15, w=3.10, h=0.56)
        b.box((bx, -0.10, 3.60), (4.55, 0.22, 0.16), "trim_cream")
        b.box((bx, -0.10, 6.80), (4.55, 0.22, 0.16), "trim_cream")
        _add_window(b, cx=bx - 0.95, cz=5.15, w=0.95, h=1.65, shutters=False, sill_uv="trim_cream")
        _add_window(b, cx=bx + 0.95, cz=5.15, w=0.95, h=1.65, shutters=False, sill_uv="trim_cream")
        b.box((bx, -0.04, 8.15), (1.15, 0.10, 1.55), "window_glass")

    return b.finish(collection=collection)


def build_culdesac_end(collection=None):
    """14 x 2 x 3m dead-end wall + red/white striped barrier + ĐƯỜNG CỤT sign (<= 600 tris)."""
    b = KitBuilder("CULDESAC_END")
    # Weathered brick/plaster masonry dead-end wall with coping cap
    b.box((0.0, 0.65, 1.35), (14.0, 0.45, 2.70), "wall_cream", kind="strip",
          mode="strip_z", z_range=(0.0, 2.70), bevel=0.03)
    b.box((0.0, 0.65, 2.76), (14.16, 0.56, 0.14), "concrete_mid")
    # 5 concrete wall pilasters for rhythm
    for px in (-6.6, -3.3, 0.0, 3.3, 6.6):
        b.box((px, 0.58, 1.40), (0.34, 0.58, 2.80), "concrete_light")

    # Red/white striped road barrier spanning across the 3 lanes (x in [-4.4, +4.4])
    for bx in (-4.0, -1.35, 1.35, 4.0):
        b.box((bx, -0.45, 0.58), (0.14, 0.14, 1.16), "iron_dark")
        b.box((bx, -0.45, 0.06), (0.36, 0.36, 0.12), "concrete_dark")
    b.box((0.0, -0.52, 0.96), (8.6, 0.08, 0.28), "barrier_rw")
    b.box((0.0, -0.52, 0.48), (8.6, 0.08, 0.22), "barrier_rw")

    # Steel signpost + ĐƯỜNG CỤT traffic sign (MI_Sign slot V7) in centre
    b.cyl((0.0, -0.15, 0.0), (0.0, -0.15, 2.95), 0.045, 0.045, segs=6, uv="steel_dark")
    b.box((0.0, -0.21, 2.38), (0.98, 0.06, 1.18), "sign_frame")
    b.quad(
        (-0.45, -0.245, 1.84),
        ( 0.45, -0.245, 1.84),
        ( 0.45, -0.245, 2.92),
        (-0.45, -0.245, 2.92),
        "V7", kind="sign",
    )
    return b.finish(collection=collection)
