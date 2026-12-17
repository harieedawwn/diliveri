"""Vietnamese street power pole (POLE_WIRES) and 25m sagging wire span (WIRE_SPAN).

Contract (docs/spec/art-kit.md §4):
- POLE_WIRES: 1 x 1 x 9 m, <= 600 tris, power pole + transformer/meter boxes +
  streetlamp arm + wire coil loops. Sockets: wire_in, wire_out.
- WIRE_SPAN: 25 m catenary bundle of 4-6 sagging wires, <= 200 tris.
"""
import math
from .lib import KitBuilder

# Exact socket coordinates in glTF space (+Y up, +Z front -> Blender (x, y, z) maps to (x, z, -y))
POLE_SOCKETS = {
    "wire_in":  [0.0, 7.85, -0.15],
    "wire_out": [0.0, 7.85,  0.15],
}


def build_pole_wires(collection=None):
    b = KitBuilder("POLE_WIRES")
    H = 9.0

    # Tapered square concrete utility pole (bevelled)
    b.box((0.0, 0.0, 2.25), (0.34, 0.34, 4.50), "concrete_pole", kind="strip",
          mode="strip_z", z_range=(0.0, H), bevel=0.03)
    b.box((0.0, 0.0, 6.75), (0.26, 0.26, 4.50), "concrete_pole", kind="strip",
          mode="strip_z", z_range=(0.0, H), bevel=0.025)
    b.box((0.0, 0.0, 0.16), (0.44, 0.44, 0.32), "concrete_mid")

    # Top crossarm + diagonal steel braces + 4 ceramic insulators
    b.box((0.0, 0.0, 7.85), (1.42, 0.12, 0.12), "wood_mid")
    for sx in (-1.0, 1.0):
        b.cyl((sx * 0.12, 0.0, 7.25), (sx * 0.56, 0.0, 7.82), 0.02, 0.02, segs=4, uv="iron_dark", cap=False)
    for ix in (-0.60, -0.26, 0.26, 0.60):
        b.cyl((ix, 0.0, 7.91), (ix, 0.0, 8.08), 0.044, 0.032, segs=5, uv="insulator")

    # Lower telecom cross-bracket at z = 5.65
    b.box((0.0, 0.0, 5.65), (0.86, 0.10, 0.08), "iron_dark")

    # Curved streetlamp arm arching toward +X (into the street) + cobra-head lamp
    lamp_pts = [
        (0.14, 0.0, 6.35),
        (0.32, 0.0, 6.90),
        (0.85, 0.0, 7.28),
        (1.52, 0.0, 7.38),
    ]
    b.tube_path(lamp_pts, radius=0.034, segs_rad=5, uv="steel_dark")
    b.box((1.72, 0.0, 7.40), (0.50, 0.24, 0.14), "lamp_head", bevel=0.025)
    b.box((1.74, 0.0, 7.32), (0.36, 0.16, 0.04), "lamp_glow")

    # 3 utility meter / transformer boxes strapped to pole + upper mini-transformer can
    b.box((-0.28, 0.04, 3.65), (0.28, 0.24, 0.52), "meter_box")
    b.box((0.26, -0.04, 4.10), (0.24, 0.22, 0.44), "meter_box")
    b.box((0.0, -0.26, 2.55), (0.26, 0.20, 0.38), "meter_box")
    b.cyl((-0.34, 0.0, 6.55), (-0.34, 0.0, 7.22), 0.14, 0.14, segs=6, uv="steel_dark")

    # Chunkier iconic Vietnamese tangled black cable loops near z = 5.45
    for loop_x, loop_y, r_loop in ((0.24, -0.18, 0.30), (-0.22, 0.16, 0.26)):
        pts = []
        n = 6
        for i in range(n):
            ang = (2.0 * math.pi * i) / n
            pts.append((loop_x + math.cos(ang) * r_loop * 0.48,
                        loop_y + math.sin(ang) * r_loop * 0.72,
                        5.38 + math.sin(ang) * r_loop))
        b.tube_path(pts, radius=0.030, segs_rad=4, uv="wire_black", closed=True)

    b.cyl((0.15, -0.15, 2.50), (0.15, -0.15, 6.30), 0.024, 0.024, segs=4, uv="wire_black", cap=False)

    return b.finish(collection=collection)


def build_wire_span(collection=None):
    """25m catenary bundle of 5 sagging wires along Y (y in [-12.5, +12.5]), <= 200 tris."""
    b = KitBuilder("WIRE_SPAN")
    half = 12.5
    # 5 wires x 4 length segs x 4 rad segs x 2 tris = 160 tris (<= 200 cap)
    b.catenary((-0.56, -half, 0.0), (-0.56, half, 0.0), sag=0.75, radius=0.018, segs_len=4, segs_rad=4)
    b.catenary((0.56, -half, 0.0), (0.56, half, 0.0), sag=0.82, radius=0.018, segs_len=4, segs_rad=4)
    b.catenary((-0.24, -half, -1.95), (-0.24, half, -1.95), sag=1.25, radius=0.026, segs_len=4, segs_rad=4)
    b.catenary((0.02, -half, -2.10), (0.02, half, -2.10), sag=1.45, radius=0.030, segs_len=4, segs_rad=4)
    b.catenary((0.26, -half, -1.88), (0.26, half, -1.88), sag=1.12, radius=0.020, segs_len=4, segs_rad=4)

    return b.finish(collection=collection)
