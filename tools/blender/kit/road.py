"""Street ground module: ROAD_15 (14m wide x 15m long, <= 400 tris).

Contract (docs/spec/art-kit.md §3-4):
- Total width 14 m: 3 lanes x 3 m (lane centres x = -3, 0, +3 -> road x in [-4.5, +4.5])
  + 2.5 m sidewalk each side (x in [-7.0, -4.5] and [+4.5, +7.0]).
- Curb height 0.15 m.
- Length 15 m (y in [-7.5, +7.5]), tiles 5x per 75 m segment.
- Pivot at centre (0, 0, 0).
"""
from .lib import KitBuilder


def build_road_15(collection=None):
    b = KitBuilder("ROAD_15")
    L = 15.0

    # Main road bed (x in [-4.5, +4.5], z = 0)
    b.box((0.0, 0.0, -0.05), (9.0, L, 0.10), "road_asphalt", kind="strip", mode="strip_planar_xy")

    # Left and right curb stones (0.28 m wide, 0.15 m high, bevelled edge)
    for side in (-1.0, 1.0):
        cx = side * 4.64
        b.box((cx, 0.0, 0.075), (0.28, L, 0.15), "curb_stone", bevel=0.025, bevel_segs=1)
        # Sidewalk paving (x from 4.78 to 7.00 -> width 2.22 m)
        sx = side * 5.89
        b.box((sx, 0.0, 0.075), (2.22, L, 0.15), "sidewalk_tile", kind="strip", mode="strip_planar_xy")

        # Subtle curb drainage grate inset (1 per side per 15 m tile)
        gy = 3.2 * side
        b.quad(
            (side * 4.46, gy - 0.32, 0.008),
            (side * 4.18, gy - 0.32, 0.008),
            (side * 4.18, gy + 0.32, 0.008),
            (side * 4.46, gy + 0.32, 0.008),
            "drain_grate",
        )

        # Edge white road shoulder lines (at x = +-4.15)
        ex = side * 4.12
        b.quad(
            (ex - 0.06, -L * 0.5, 0.006),
            (ex + 0.06, -L * 0.5, 0.006),
            (ex + 0.06, L * 0.5, 0.006),
            (ex - 0.06, L * 0.5, 0.006),
            "road_line",
        )

    # Dashed lane dividers at x = -1.5 and x = +1.5 (3 dashes per 15 m -> 5 m pitch)
    for lx in (-1.5, 1.5):
        for dy in (-5.0, 0.0, 5.0):
            b.quad(
                (lx - 0.075, dy - 1.15, 0.007),
                (lx + 0.075, dy - 1.15, 0.007),
                (lx + 0.075, dy + 1.15, 0.007),
                (lx - 0.075, dy + 1.15, 0.007),
                "road_line",
            )

    return b.finish(collection=collection)


def build_junction_x(collection=None):
    """14m x 14m street intersection box with 4 corner sidewalk aprons and crosswalk stripes (<= 400 tris)."""
    b = KitBuilder("JUNCTION_X")

    # Main 14x14 asphalt bed
    b.box((0.0, 0.0, -0.05), (14.0, 14.0, 0.10), "road_asphalt", kind="strip", mode="strip_planar_xy")

    # 4 corner sidewalk squares (2.5m x 2.5m at corners x=+-5.75, y=+-5.75) + curb trim
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            b.box((sx * 5.75, sy * 5.75, 0.075), (2.50, 2.50, 0.15), "sidewalk_tile",
                  kind="strip", mode="strip_planar_xy")
            b.box((sx * 4.62, sy * 5.75, 0.075), (0.24, 2.50, 0.15), "curb_stone")
            b.box((sx * 5.75, sy * 4.62, 0.075), (2.50, 0.24, 0.15), "curb_stone")

    # 4 zebra crosswalks (5 crisp white stripes per side, x or y in [-3.4, +3.4])
    for sy in (-5.6, 5.6):
        for cx in (-3.2, -1.6, 0.0, 1.6, 3.2):
            b.quad(
                (cx - 0.36, sy - 1.05, 0.008),
                (cx + 0.36, sy - 1.05, 0.008),
                (cx + 0.36, sy + 1.05, 0.008),
                (cx - 0.36, sy + 1.05, 0.008),
                "road_line",
            )
    for sx in (-5.6, 5.6):
        for cy in (-3.2, -1.6, 0.0, 1.6, 3.2):
            b.quad(
                (sx - 1.05, cy - 0.36, 0.008),
                (sx + 1.05, cy - 0.36, 0.008),
                (sx + 1.05, cy + 0.36, 0.008),
                (sx - 1.05, cy + 0.36, 0.008),
                "road_line",
            )

    return b.finish(collection=collection)

