"""Colours (linear-ish sRGB hex) and per-variant shape parameters."""


def hex_rgb(h):
    h = h.lstrip("#")
    srgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb) + (1.0,)


COMMON = {
    "visor": "#242124",
    "skin": "#323036",  # gloves / neck: matte charcoal
    "mask": "#f3efe8",
    "cap": "#ece6dc",
    "hair": "#f2efe9",
    "eye": "#fff3d6",
    "scarf": "#e25b3e",
    "scarf_tip": "#f7a26c",
    "star": "#ffe8b3",
    "pants": "#3b3c42",
    "wrap": "#4d4b53",
    "boot": "#74645c",
    "sole": "#ece0cb",
    "pack": "#ebe5db",
    "pack_strap": "#c8b8a0",
    "metal": "#9e9389",
    "wing": "#f59b67",
}

FEMALE = dict(
    COMMON,
    coat="#f0e8d9",
    coat_side="#689693",
    coat_trim="#aa8b71",
    coat_yoke="#ca876f",
    leather="#78523e",
    satchel="#baa58e",
    bow="#dc5642",
)

MALE = dict(
    COMMON,
    coat="#f0e8d9",
    coat_side="#f0e8d9",
    coat_trim="#cb7c66",
    coat_yoke="#cb7c66",
    leather="#78523e",
    satchel="#baa58e",
    bow="#dc5642",
)

# Shape parameters (metres). Feet at z=0, cap top ~1.48.
SHAPE = {
    "female": dict(
        hem_z=0.50, hem_rx=0.206, hem_ry=0.148, waist_rx=0.144, chest_rx=0.158, sleeve_r=0.054,
        thigh_r=0.076, knee_r=0.062, ankle_r=0.046, coat_len_back=0.50, pockets=True, belt=True,
        satchel=True, buns=True,
    ),
    "male": dict(
        hem_z=0.55, hem_rx=0.198, hem_ry=0.145, waist_rx=0.162, chest_rx=0.166, sleeve_r=0.058,
        thigh_r=0.086, knee_r=0.078, ankle_r=0.049, coat_len_back=0.55, pockets=True, belt=False,
        satchel=False, buns=False,
    ),
}


def palette(variant):
    return {k: hex_rgb(v) for k, v in (FEMALE if variant == "female" else MALE).items()}
