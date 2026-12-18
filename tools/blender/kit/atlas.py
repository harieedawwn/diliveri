"""Generate the shared 1024x1024 kit_atlas.png and sign_atlas.png for Diliveri.

Run with system Python (needs Pillow + numpy):
    python tools/blender/kit/atlas.py

Atlas layout (UV origin bottom-left in Blender/glTF; PIL origin top-left):
- kit_atlas.png (1024x1024):
    * Top half (PIL y = 0..512 -> UV v = 0.50..1.00):
      16 vertical gradient/textured strips, each 64x512 (col 0..15).
      Bottom of strip (v = 0.50, PIL y = 512) = dark warm weathered base;
      Top of strip (v = 1.00, PIL y = 0) = sunlit top.
    * Bottom half (PIL y = 512..1024 -> UV v = 0.00..0.50):
      16x8 grid of 64x64 swatches (col 0..15, row 0..7 where row 0 is top of bottom half).
      Each swatch has subtle painterly micro-variation so nothing looks flat-plastic.

- sign_atlas.png (1024x1024):
    * Top half (PIL y = 0..512 -> UV v = 0.50..1.00):
      8 horizontal Vietnamese shop fascia signs (2 cols x 4 rows, each 512x128).
    * Bottom half (PIL y = 512..1024 -> UV v = 0.00..0.50):
      8 vertical hanging blade signs + road signs (8 cols x 1 row, each 128x512).
"""
import math
import os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
OUT_DIR = os.path.join(ROOT, "public", "assets", "runner")
FONT_DIR = os.path.join(ROOT, "art-src", "fonts")

SIZE = 1024


# ---------------------------------------------------------------------------
# UV coordinate lookup (imported by lib.py so UVs never drift from atlas.py)
# ---------------------------------------------------------------------------
STRIPS = [
    "wall_ochre",       # 0: warm Hanoi yellow plaster (SHP_A)
    "wall_terracotta",  # 1: dusty coral/terracotta red plaster (SHP_B)
    "wall_mint",        # 2: vintage pastel mint-green plaster (SHP_C)
    "wall_cream",       # 3: warm aged ivory/cream plaster (SHP_D)
    "wall_peach",       # 4: warm apricot/sandstone plaster (SHP_E)
    "wall_sage",        # 5: muted dusty blue-grey/sage plaster (SHP_F)
    "shutter_metal",    # 6: corrugated metal rolling shutter with warm rust base
    "roof_tile",        # 7: warm Vietnamese terracotta roof tiles
    "road_asphalt",     # 8: warm sun-baked grey-brown asphalt with subtle patches
    "sidewalk_tile",    # 9: warm beige-terracotta sidewalk paving blocks
    "concrete_pole",    # 10: weathered warm-grey concrete pole with grime base
    "awning_red",       # 11: red & warm-cream striped market awning
    "awning_blue",      # 12: muted blue & terracotta-orange striped awning
    "awning_mint",      # 13: sage-green & cream striped awning
    "awning_ochre",     # 14: warm ochre & cream striped awning
    "alley_dark",       # 15: deep shaded warm-brown plaster for alley mouths
]

# Swatches: 16 cols x 8 rows in bottom half (v = 0.00..0.50)
# Format: name -> (col, row, rgb_hex, style)
SWATCH_DEFS = [
    # Row 0: architectural trim, concrete, stone, wood
    ("trim_cream",      0, 0, "#E4D3B4", "plaster"),
    ("trim_ochre",      1, 0, "#D6A85C", "plaster"),
    ("trim_terracotta", 2, 0, "#B86652", "plaster"),
    ("trim_mint",       3, 0, "#8EB89E", "plaster"),
    ("concrete_light",  4, 0, "#C4B9A6", "concrete"),
    ("concrete_mid",    5, 0, "#9E9484", "concrete"),
    ("concrete_dark",   6, 0, "#6E675C", "concrete"),
    ("curb_stone",      7, 0, "#BDB09B", "concrete"),
    ("wood_dark",       8, 0, "#5C3D2E", "wood"),
    ("wood_mid",        9, 0, "#875C3E", "wood"),
    ("wood_light",     10, 0, "#B8885C", "wood"),
    ("crate_wood",     11, 0, "#C4915A", "wood"),
    ("asphalt_dark",   12, 0, "#4B4744", "concrete"),
    ("road_line",      13, 0, "#EDE3CE", "plaster"),
    ("drain_grate",    14, 0, "#3D3A37", "grate"),
    ("shadow_void",    15, 0, "#231E1C", "flat"),

    # Row 1: metals, railings, water tank, AC unit, windows
    ("iron_dark",       0, 1, "#3A3938", "metal"),
    ("iron_rust",       1, 1, "#5E4A3E", "metal"),
    ("steel_tank",      2, 1, "#C9CCD0", "brushed_metal"),
    ("steel_dark",      3, 1, "#8A8E94", "brushed_metal"),
    ("ac_body",         4, 1, "#DDD5C4", "plaster"),
    ("ac_grille",       5, 1, "#484540", "fan_grille"),
    ("window_glass",    6, 1, "#3E4A4D", "window_pane"),
    ("window_warm",     7, 1, "#695A46", "window_pane"),
    ("shutter_wood",    8, 1, "#704E37", "louver"),
    ("shutter_green",   9, 1, "#4B6E57", "louver"),
    ("insulator",      10, 1, "#DED6C8", "plaster"),
    ("wire_black",     11, 1, "#2A2624", "flat"),
    ("meter_box",      12, 1, "#CEC5B4", "concrete"),
    ("lamp_head",      13, 1, "#B8B0A0", "metal"),
    ("lamp_glow",      14, 1, "#FFE6A3", "glow"),
    ("roof_ridge",     15, 1, "#A84E32", "plaster"),

    # Row 2: foliage, flowers, pots, produce
    ("leaf_dark",       0, 2, "#3E6135", "foliage"),
    ("leaf_mid",        1, 2, "#5E8744", "foliage"),
    ("leaf_light",      2, 2, "#89AD52", "foliage"),
    ("leaf_sun",        3, 2, "#B3C760", "foliage"),
    ("bark_brown",      4, 2, "#6B4F3B", "wood"),
    ("soil_dark",       5, 2, "#4F3B2B", "concrete"),
    ("pot_terracotta",  6, 2, "#B55D3C", "plaster"),
    ("flower_pink",     7, 2, "#D95F86", "foliage"),
    ("flower_magenta",  8, 2, "#B83B66", "foliage"),
    ("flower_yellow",   9, 2, "#E8B848", "foliage"),
    ("fruit_orange",   10, 2, "#E07A32", "plaster"),
    ("fruit_red",      11, 2, "#C93E36", "plaster"),
    ("fruit_green",    12, 2, "#76A340", "plaster"),
    ("lantern_red",    13, 2, "#D6382E", "lantern"),
    ("lantern_gold",   14, 2, "#EBB74B", "metal"),
    ("tarp_cream",     15, 2, "#DECAA8", "plaster"),

    # Row 3: scooters, trucks, obstacles, safety stripes, pickups
    ("scooter_red",     0, 3, "#C44138", "metal"),
    ("scooter_mint",    1, 3, "#5CA39D", "metal"),
    ("scooter_cream",   2, 3, "#E0D1B0", "metal"),
    ("scooter_seat",    3, 3, "#4A3A31", "plaster"),
    ("tire_rubber",     4, 3, "#2E2C2B", "concrete"),
    ("truck_blue",      5, 3, "#6CA4C4", "metal"),
    ("truck_white",     6, 3, "#E5DEC9", "plaster"),
    ("cone_orange",     7, 3, "#E86826", "cone_stripe"),
    ("hazard_stripe",   8, 3, "#E8B426", "hazard"),
    ("barrier_rw",      9, 3, "#D43B32", "red_white"),
    ("amber_lamp",     10, 3, "#F5A623", "glow"),
    ("tarp_blue",      11, 3, "#3D7BA6", "blue_stripe"),
    ("laundry_cream",  12, 3, "#E3D6BE", "plaster"),
    ("laundry_blue",   13, 3, "#6A8EB0", "plaster"),
    ("laundry_pink",   14, 3, "#CF7A78", "plaster"),
    ("sign_frame",     15, 3, "#635548", "metal"),

    # Row 4: pickup accents & extra clothing/rider colors
    ("pu_gold",         0, 4, "#F2BE3B", "metal"),
    ("pu_gold_bright",  1, 4, "#FFE680", "glow"),
    ("pu_teal",         2, 4, "#30B8B0", "metal"),
    ("pu_teal_bright",  3, 4, "#85F2E8", "glow"),
    ("rider_jacket",    4, 4, "#3A5F7D", "plaster"),
    ("rider_helmet",    5, 4, "#D94C3D", "metal"),
    ("rider_skin",      6, 4, "#DDA982", "plaster"),
    ("umbrella_red",    7, 4, "#C74638", "plaster"),
    ("umbrella_blue",   8, 4, "#3E6E96", "plaster"),
    ("headlight_glow",  9, 4, "#FFF2C2", "glow"),
    ("height_sign_2m", 10, 4, "#F7F3EA", "height_sign"),
]

SWATCHES = {name: (col, row) for name, col, row, _, _ in SWATCH_DEFS}


def strip_uv(name, u_pad=0.08, v_pad=0.01):
    """Return (u0, v0, u1, v1) in Blender UV space (v=0 bottom, v=1 top) for a gradient strip."""
    idx = STRIPS.index(name)
    col_w = 1.0 / 16.0
    u0 = (idx + u_pad) * col_w
    u1 = (idx + 1.0 - u_pad) * col_w
    v0 = 0.50 + v_pad
    v1 = 1.00 - v_pad
    return (u0, v0, u1, v1)


def swatch_uv(name, pad=0.14):
    """Return (u0, v0, u1, v1) in Blender UV space for a 64x64 swatch."""
    col, row = SWATCHES[name]
    cw = 1.0 / 16.0
    ch = 0.50 / 8.0
    # row 0 is PIL y = 512..576 -> Blender v = 0.4375..0.5000
    u0 = (col + pad) * cw
    u1 = (col + 1.0 - pad) * cw
    v1 = 0.50 - (row + pad) * ch
    v0 = 0.50 - (row + 1.0 - pad) * ch
    return (u0, v0, u1, v1)


def sign_uv(slot_name, pad=0.015):
    """Return (u0, v0, u1, v1) in Blender UV space for sign_atlas.png."""
    if slot_name.startswith("H"):
        idx = int(slot_name[1:])
        col = idx % 2
        row = idx // 2
        u0 = col * 0.50 + pad
        u1 = (col + 1) * 0.50 - pad
        # row 0 = PIL y 0..128 -> Blender v 0.875..1.00
        v1 = 1.00 - row * 0.125 - pad
        v0 = 1.00 - (row + 1) * 0.125 + pad
        return (u0, v0, u1, v1)
    elif slot_name.startswith("V"):
        idx = int(slot_name[1:])
        u0 = idx * 0.125 + pad * 0.5
        u1 = (idx + 1) * 0.125 - pad * 0.5
        v0 = 0.00 + pad
        v1 = 0.50 - pad
        return (u0, v0, u1, v1)
    raise ValueError(f"Unknown sign slot: {slot_name}")


# ---------------------------------------------------------------------------
# Procedural painterly texture helpers
# ---------------------------------------------------------------------------
def _hex(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], dtype=np.float32)


def _value_noise(w, h, scale_x, scale_y, seed):
    from PIL import Image
    rng = np.random.default_rng(seed)
    gw = max(2, int(w // scale_x) + 2)
    gh = max(2, int(h // scale_y) + 2)
    grid = rng.uniform(0.0, 1.0, (gh, gw)).astype(np.float32)
    img = Image.fromarray((grid * 255).astype(np.uint8)).resize((w, h), Image.Resampling.BICUBIC)
    return np.asarray(img, dtype=np.float32) / 255.0


def _fbm(w, h, seed, scales=(32, 14, 6)):
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 0.55
    tot = 0.0
    for i, s in enumerate(scales):
        acc += amp * _value_noise(w, h, s, s, seed + i * 37)
        tot += amp
        amp *= 0.5
    return acc / tot


def _make_plaster_strip(w, h, base_hex, top_hex, stain_hex, seed):
    y = np.linspace(1.0, 0.0, h, dtype=np.float32)[:, None]  # 1 at top (PIL y=0), 0 at bottom
    c_bot = _hex(base_hex)
    c_top = _hex(top_hex)
    c_stain = _hex(stain_hex)
    # Warm sunlit gradient: darker near bottom, brightest near top
    grad = np.power(y, 0.72)
    rgb = np.broadcast_to(c_bot * (1.0 - grad[..., None]) + c_top * grad[..., None], (h, w, 3)).copy()
    n = _fbm(w, h, seed, scales=(28, 12, 5))
    # Painterly blotches
    rgb += (n[..., None] - 0.5) * 26.0
    # Damp / weathered plaster staining near bottom 28%
    damp = np.clip((0.30 - y) / 0.30, 0.0, 1.0)
    damp_mask = np.clip(damp * (0.45 + 0.85 * _fbm(w, h, seed + 101, scales=(22, 9))), 0.0, 0.78)
    rgb = rgb * (1.0 - damp_mask[..., None]) + c_stain * damp_mask[..., None]
    # Subtle water streaks from top eaves
    streak = _value_noise(w, h, 5, 64, seed + 202)
    top_fade = np.clip((y - 0.75) / 0.25, 0.0, 1.0)
    rgb -= (streak * top_fade)[..., None] * 14.0
    return np.clip(rgb, 0, 255).astype(np.uint8)


def _make_shutter_strip(w, h, seed):
    y = np.linspace(1.0, 0.0, h, dtype=np.float32)[:, None]
    base = np.broadcast_to(_hex("#A89E8E") * (0.78 + 0.28 * y[..., None]), (h, w, 3)).copy()
    # Horizontal corrugated rolling shutter slats
    slat_phase = (np.arange(h, dtype=np.float32) / 10.5) * 2.0 * math.pi
    slat = 0.5 + 0.5 * np.sin(slat_phase)[:, None, None]
    rgb = base * (0.82 + 0.24 * slat)
    # Warm rust weathering at bottom
    rust = _hex("#8C5638")
    damp = np.clip((0.32 - y) / 0.32, 0.0, 1.0) * _fbm(w, h, seed, scales=(18, 8))
    rgb = rgb * (1.0 - damp[..., None] * 0.65) + rust * (damp[..., None] * 0.65)
    # Subtle vertical grime
    n = _value_noise(w, h, 8, 40, seed + 19)
    rgb += (n[..., None] - 0.5) * 14.0
    return np.clip(rgb, 0, 255).astype(np.uint8)


def _make_roof_tile_strip(w, h, seed):
    yy = np.arange(h, dtype=np.float32)[:, None]
    xx = np.arange(w, dtype=np.float32)[None, :]
    row = (yy // 24).astype(np.int32)
    col = (xx // 16).astype(np.int32)
    # Scalloped cylindrical clay tile shading
    u_tile = (xx % 16) / 16.0
    v_tile = (yy % 24) / 24.0
    curve = 0.80 + 0.25 * np.sin(u_tile * math.pi)
    lip = np.where(v_tile > 0.84, 0.66, 0.92 + 0.10 * (1.0 - v_tile))
    rng = np.random.default_rng(seed)
    tile_var = rng.uniform(0.86, 1.12, (h // 24 + 2, w // 16 + 2))
    tv = tile_var[row, col]
    base = _hex("#C45B38")[None, None, :]
    rgb = base * (curve * lip * tv)[..., None]
    # Moss / weather variation
    moss = _fbm(w, h, seed + 7, scales=(20, 8))
    moss_m = np.clip((moss - 0.62) * 2.2, 0.0, 0.35)[..., None]
    rgb = rgb * (1.0 - moss_m) + _hex("#7D7448") * moss_m
    return np.clip(rgb, 0, 255).astype(np.uint8)


def _make_asphalt_strip(w, h, seed):
    y = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    base = np.broadcast_to(_hex("#877E74") * (0.94 + 0.08 * np.sin(y * math.pi)[..., None]), (h, w, 3)).copy()
    n1 = _fbm(w, h, seed, scales=(32, 12, 4))
    n2 = _value_noise(w, h, 3, 3, seed + 41)
    rgb = base + (n1[..., None] - 0.5) * 24.0 + (n2[..., None] - 0.5) * 10.0
    # Subtle darker tire-track patina & oil patches
    patch = np.clip((_fbm(w, h, seed + 88, scales=(24, 10)) - 0.58) * 2.5, 0.0, 0.4)
    rgb *= (1.0 - patch[..., None] * 0.25)
    return np.clip(rgb, 0, 255).astype(np.uint8)


def _make_sidewalk_strip(w, h, seed):
    yy = np.arange(h, dtype=np.float32)[:, None]
    xx = np.arange(w, dtype=np.float32)[None, :]
    tile = 32
    row = (yy // tile).astype(np.int32)
    col = (xx // tile).astype(np.int32)
    gx = xx % tile
    gy = yy % tile
    grout = ((gx < 2) | (gy < 2)).astype(np.float32)
    rng = np.random.default_rng(seed)
    tvar = rng.uniform(0.90, 1.08, (h // tile + 2, w // tile + 2))[row, col]
    # Warm Hanoi pinkish-beige sidewalk pavers
    c1 = _hex("#D2B696")
    c2 = _hex("#C79B7E")
    checker = ((row + col) % 2).astype(np.float32)[..., None]
    base = c1 * (1.0 - checker * 0.45) + c2 * (checker * 0.45)
    rgb = base * tvar[..., None]
    rgb += (_fbm(w, h, seed + 5, scales=(16, 6))[..., None] - 0.5) * 18.0
    rgb = rgb * (1.0 - grout[..., None] * 0.32)
    return np.clip(rgb, 0, 255).astype(np.uint8)


def _make_concrete_pole_strip(w, h, seed):
    y = np.linspace(1.0, 0.0, h, dtype=np.float32)[:, None]
    rgb = _make_plaster_strip(w, h, "#9E9584", "#CCC3B0", "#6B6356", seed).astype(np.float32)
    # Subtle recessed slot shadows along lower half of Vietnamese concrete pole
    yy = np.arange(h, dtype=np.float32)[:, None]
    xx = np.arange(w, dtype=np.float32)[None, :]
    in_x = (xx > w * 0.28) & (xx < w * 0.72)
    in_y = (yy > h * 0.48) & (yy < h * 0.92) & ((yy % 44) > 10) & ((yy % 44) < 34)
    slot = (in_x & in_y).astype(np.float32)[..., None]
    rgb *= (1.0 - slot * 0.22)
    return np.clip(rgb, 0, 255).astype(np.uint8)


def _make_awning_strip(w, h, c1_hex, c2_hex, seed):
    y = np.linspace(1.0, 0.0, h, dtype=np.float32)[:, None]
    xx = np.arange(w, dtype=np.float32)[None, :]
    stripe = ((xx // 16) % 2).astype(np.float32)[..., None]
    c1 = _hex(c1_hex)
    c2 = _hex(c2_hex)
    rgb = np.broadcast_to(c1 * (1.0 - stripe) + c2 * stripe, (h, w, 3)).copy()
    # Subtle sun-fade at top, shadow at valance bottom
    rgb *= (0.78 + 0.28 * y[..., None])
    rgb += (_fbm(w, h, seed, scales=(18, 8))[..., None] - 0.5) * 14.0
    return np.clip(rgb, 0, 255).astype(np.uint8)


def _make_swatch(size, hex_col, style, seed):
    c = _hex(hex_col)
    rgb = np.broadcast_to(c, (size, size, 3)).copy()
    yy = np.arange(size, dtype=np.float32)[:, None]
    xx = np.arange(size, dtype=np.float32)[None, :]

    if style == "plaster":
        n = _fbm(size, size, seed, scales=(16, 6))
        rgb += (n[..., None] - 0.5) * 18.0
    elif style == "concrete":
        n = _fbm(size, size, seed, scales=(14, 5, 3))
        rgb += (n[..., None] - 0.5) * 26.0
    elif style == "wood":
        n = _value_noise(size, size, 24, 4, seed)
        rgb += (n[..., None] - 0.5) * 26.0
    elif style == "metal":
        y = np.linspace(1.0, 0.0, size, dtype=np.float32)[:, None, None]
        rgb *= (0.88 + 0.20 * y)
        rgb += (_fbm(size, size, seed, scales=(16, 6))[..., None] - 0.5) * 10.0
    elif style == "brushed_metal":
        y = np.linspace(1.0, 0.0, size, dtype=np.float32)[:, None, None]
        band = np.sin(yy * 0.55)[..., None] * 10.0
        rgb = rgb * (0.86 + 0.22 * y) + band
    elif style == "foliage":
        n = _fbm(size, size, seed, scales=(12, 5))
        rgb += (n[..., None] - 0.5) * 34.0
    elif style == "fan_grille":
        cx, cy = size * 0.5, size * 0.5
        r = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        rings = (np.sin(r * 1.1) > 0.2).astype(np.float32)
        dark = (r < size * 0.42).astype(np.float32)
        rgb = rgb * (1.0 - dark[..., None] * 0.55) + rings[..., None] * dark[..., None] * 35.0
    elif style == "window_pane":
        # Dark warm interior with subtle frame border & reflection gradient
        y = np.linspace(1.0, 0.0, size, dtype=np.float32)[:, None, None]
        rgb = rgb * (0.75 + 0.40 * y)
        # Subtle diagonal reflection streak
        diag = np.clip(1.0 - np.abs((xx + yy) - size * 0.85) / 10.0, 0.0, 1.0)[..., None]
        rgb += diag * 28.0
    elif style == "louver":
        slat = 0.5 + 0.5 * np.sin((yy / 5.0) * 2.0 * math.pi)[..., None]
        rgb *= (0.76 + 0.34 * slat)
    elif style == "grate":
        bars = ((xx % 8) < 3).astype(np.float32)[..., None]
        rgb = rgb * (0.55 + 0.55 * bars)
    elif style == "lantern":
        ribs = 0.88 + 0.16 * np.sin((xx / 8.0) * math.pi)[..., None]
        y = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None, None]
        glow = np.sin(y * math.pi)
        rgb = rgb * ribs * (0.82 + 0.28 * glow)
    elif style == "cone_stripe":
        band = ((yy > size * 0.32) & (yy < size * 0.54)).astype(np.float32)[..., None]
        rgb = rgb * (1.0 - band) + _hex("#F2ECE0") * band
    elif style == "hazard":
        diag = (((xx + yy) // 11) % 2).astype(np.float32)[..., None]
        rgb = _hex("#FFD01A") * (1.0 - diag) + _hex("#201D1B") * diag
    elif style == "red_white":
        diag = (((xx + yy) // 12) % 2).astype(np.float32)[..., None]
        rgb = _hex("#E62C24") * (1.0 - diag) + _hex("#F8F4EC") * diag
    elif style == "blue_stripe":
        stripe = ((xx // 11) % 2).astype(np.float32)[..., None]
        rgb = _hex("#2C78B8") * (1.0 - stripe) + _hex("#F4F0E8") * stripe
    elif style == "height_sign":
        from PIL import Image, ImageDraw
        pil = Image.new("RGB", (size, size), (248, 244, 236))
        d = ImageDraw.Draw(pil)
        # Bold red prohibition circle ring + crisp "2,0m" text
        d.ellipse([3, 3, size - 4, size - 4], fill=(248, 244, 236), outline=(224, 38, 30), width=7)
        font = _load_font(True, 16)
        txt = "2,0m"
        bb = d.textbbox((0, 0), txt, font=font)
        tw, th = bb[2] - bb[0], bb[3] - bb[1]
        d.text(((size - tw) // 2, (size - th) // 2 - 2), txt, font=font, fill=(28, 24, 22))
        # Small top & bottom black height limit triangles
        cx = size // 2
        d.polygon([(cx - 5, 11), (cx + 5, 11), (cx, 17)], fill=(28, 24, 22))
        d.polygon([(cx - 5, size - 12), (cx + 5, size - 12), (cx, size - 18)], fill=(28, 24, 22))
        rgb = np.array(pil, dtype=np.float32)
    elif style == "glow":
        pass
    return np.clip(rgb, 0, 255).astype(np.uint8)


def build_kit_atlas(out_path):
    from PIL import Image
    arr = np.zeros((SIZE, SIZE, 3), dtype=np.uint8)
    sw, sh = 64, 512

    strip_specs = {
        "wall_ochre":      lambda s: _make_plaster_strip(sw, sh, "#D19B45", "#F7D37A", "#9E7339", s),
        "wall_terracotta": lambda s: _make_plaster_strip(sw, sh, "#B35240", "#E37B62", "#873D32", s),
        "wall_mint":       lambda s: _make_plaster_strip(sw, sh, "#72A88B", "#AEDEC1", "#57826B", s),
        "wall_cream":      lambda s: _make_plaster_strip(sw, sh, "#CCC0A8", "#F7EEDB", "#948872", s),
        "wall_peach":      lambda s: _make_plaster_strip(sw, sh, "#C98559", "#F2BD8A", "#966142", s),
        "wall_sage":       lambda s: _make_plaster_strip(sw, sh, "#7A9194", "#B8CCCA", "#5B6E70", s),
        "shutter_metal":   lambda s: _make_shutter_strip(sw, sh, s),
        "roof_tile":       lambda s: _make_roof_tile_strip(sw, sh, s),
        "road_asphalt":    lambda s: _make_asphalt_strip(sw, sh, s),
        "sidewalk_tile":   lambda s: _make_sidewalk_strip(sw, sh, s),
        "concrete_pole":   lambda s: _make_concrete_pole_strip(sw, sh, s),
        "awning_red":      lambda s: _make_awning_strip(sw, sh, "#D44E38", "#F5EBD6", s),
        "awning_blue":     lambda s: _make_awning_strip(sw, sh, "#4A82A8", "#DE714B", s),
        "awning_mint":     lambda s: _make_awning_strip(sw, sh, "#5E9676", "#F2EBD6", s),
        "awning_ochre":    lambda s: _make_awning_strip(sw, sh, "#D6973E", "#F5EBD6", s),
        "alley_dark":      lambda s: _make_plaster_strip(sw, sh, "#2B221D", "#59483D", "#1C1613", s),
    }

    for idx, name in enumerate(STRIPS):
        arr[0:512, idx * sw:(idx + 1) * sw] = strip_specs[name](1000 + idx * 53)

    # Fill unused bottom cells with warm neutral grey so mipmaps don't bleed black
    arr[512:1024, :] = np.array([150, 140, 128], dtype=np.uint8)
    for idx, (name, col, row, hex_col, style) in enumerate(SWATCH_DEFS):
        y0 = 512 + row * 64
        x0 = col * 64
        arr[y0:y0 + 64, x0:x0 + 64] = _make_swatch(64, hex_col, style, 2000 + idx * 31)

    img = Image.fromarray(arr, mode="RGB")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    img.save(out_path, optimize=True)
    print(f"[atlas] wrote {out_path} ({img.size[0]}x{img.size[1]})")


# ---------------------------------------------------------------------------
# Vietnamese shop sign atlas (Be Vietnam Pro)
# ---------------------------------------------------------------------------
HORIZONTAL_SIGNS = [
    ("PHỞ BÀ TƯ",            "GIA TRUYỀN • TÁI NẠM GẦU",  "#EFE3C8", "#A62822", "#8A6F4C"),
    ("TẠP HÓA MINH CHÂU",    "NƯỚC GIẢI KHÁT • BÁNH KẸO", "#2F6B60", "#F5E2A6", "#1D4A42"),
    ("SỬA XE HÙNG",          "VÁ VỎ • THAY NHỚT • RỬA XE", "#264B78", "#F4C438", "#183354"),
    ("CÀ PHÊ GIÓ",           "PHIN SỮA ĐÁ • TRÀ CHANH",   "#4A3224", "#F2DEC0", "#7D593E"),
    ("BÁNH MÌ 37",           "PATE • THỊT NGUỘI • NÓNG GIÒN", "#C74C32", "#F7EBD2", "#8A301D"),
    ("TIỆM THUỐC AN KHANG",  "DƯỢC SĨ TƯ VẤN • MỞ CỬA SỚM", "#ECECE2", "#226B46", "#358058"),
    ("CƠM TẤM CÔ BA",        "SƯỜN BÌ CHẢ • CANH CHUA",   "#E2B04A", "#7A201A", "#9E6D24"),
    ("GIẶT ỦI SẠCH",         "LẤY NGAY TRONG NGÀY",       "#3A789C", "#F5F0E4", "#245470"),
]

VERTICAL_SIGNS = [
    (["PHỞ", "BÀ", "TƯ"],      "#EFE3C8", "#A62822", "#8A6F4C"),
    (["CÀ", "PHÊ", "GIÓ"],     "#4A3224", "#F2DEC0", "#7D593E"),
    (["BÁNH", "MÌ", "37"],     "#C74C32", "#F7EBD2", "#8A301D"),
    (["TẠP", "HÓA"],           "#2F6B60", "#F5E2A6", "#1D4A42"),
    (["SỬA", "XE"],            "#264B78", "#F4C438", "#183354"),
    (["CƠM", "TẤM"],           "#E2B04A", "#7A201A", "#9E6D24"),
    (["TRÀ", "ĐÁ"],            "#5B8552", "#F5ECD8", "#3B5E34"),
    (["ĐƯỜNG", "CỤT"],         "#C92E28", "#F7F3E8", "#F7F3E8"),
]


def _load_font(bold_extra, size):
    from PIL import ImageFont
    fname = "BeVietnamPro-ExtraBold.ttf" if bold_extra else "BeVietnamPro-Bold.ttf"
    path = os.path.join(FONT_DIR, fname)
    return ImageFont.truetype(path, size)


def _draw_weathered_panel(img, box, bg_hex, border_hex, seed):
    from PIL import Image, ImageDraw
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    bg = _hex(bg_hex)
    arr = np.broadcast_to(bg, (h, w, 3)).copy()
    n = _fbm(w, h, seed, scales=(28, 10, 4))
    arr += (n[..., None] - 0.5) * 20.0
    # Slight warm vignette / aged corners
    yy = np.linspace(-1, 1, h, dtype=np.float32)[:, None]
    xx = np.linspace(-1, 1, w, dtype=np.float32)[None, :]
    edge = np.clip((xx ** 2 + yy ** 2 - 0.65) * 0.35, 0.0, 0.32)[..., None]
    arr = arr * (1.0 - edge) + _hex("#6B533E") * edge
    panel = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(panel)
    draw.rectangle([4, 4, w - 5, h - 5], outline=border_hex, width=4)
    draw.rectangle([10, 10, w - 11, h - 11], outline=border_hex, width=1)
    img.paste(panel, (x0, y0))


def build_sign_atlas(out_path):
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (SIZE, SIZE), (180, 165, 145))
    draw = ImageDraw.Draw(img)

    # Top half: 8 horizontal fascia signs (512x128 each)
    for idx, (title, sub, bg, fg, border) in enumerate(HORIZONTAL_SIGNS):
        col = idx % 2
        row = idx // 2
        x0, y0 = col * 512, row * 128
        _draw_weathered_panel(img, (x0, y0, x0 + 512, y0 + 128), bg, border, 3000 + idx * 17)
        draw = ImageDraw.Draw(img)
        # Fit title font size
        fsize = 44
        while fsize > 22:
            f_title = _load_font(True, fsize)
            bbox = draw.textbbox((0, 0), title, font=f_title)
            if bbox[2] - bbox[0] <= 460:
                break
            fsize -= 2
        tw = bbox[2] - bbox[0]
        tx = x0 + (512 - tw) // 2
        ty = y0 + 20
        # Subtle drop shadow for readability
        draw.text((tx + 2, ty + 2), title, font=f_title, fill="#2A2018")
        draw.text((tx, ty), title, font=f_title, fill=fg)

        f_sub = _load_font(False, 19)
        sb = draw.textbbox((0, 0), sub, font=f_sub)
        sw = sb[2] - sb[0]
        draw.text((x0 + (512 - sw) // 2, y0 + 82), sub, font=f_sub, fill=fg)

    # Bottom half: 8 vertical hanging blade signs (128x512 each)
    for idx, (lines, bg, fg, border) in enumerate(VERTICAL_SIGNS):
        x0, y0 = idx * 128, 512
        _draw_weathered_panel(img, (x0, y0, x0 + 128, y0 + 512), bg, border, 4000 + idx * 23)
        draw = ImageDraw.Draw(img)
        fsize = 34 if len(lines) <= 3 else 28
        while fsize > 18:
            font = _load_font(True, fsize)
            max_w = max(draw.textbbox((0, 0), ln, font=font)[2] for ln in lines)
            if max_w <= 104:
                break
            fsize -= 2
        total_h = len(lines) * (fsize + 26)
        cur_y = y0 + (512 - total_h) // 2
        for ln in lines:
            bb = draw.textbbox((0, 0), ln, font=font)
            lw = bb[2] - bb[0]
            tx = x0 + (128 - lw) // 2
            draw.text((tx + 2, cur_y + 2), ln, font=font, fill="#2A2018")
            draw.text((tx, cur_y), ln, font=font, fill=fg)
            cur_y += fsize + 26

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    img.save(out_path, optimize=True)
    print(f"[atlas] wrote {out_path} ({img.size[0]}x{img.size[1]})")


if __name__ == "__main__":
    build_kit_atlas(os.path.join(OUT_DIR, "kit_atlas.png"))
    build_sign_atlas(os.path.join(OUT_DIR, "sign_atlas.png"))
