"""Colours (linear-ish sRGB hex) and per-variant shape parameters."""


def hex_rgb(h):
    h = h.lstrip("#")
    srgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb) + (1.0,)


COMMON = {
    "visor": "#2f2a2b",
    "skin": "#3a3537",  # gloves / neck: charcoal
    "mask": "#eeeae4",
    "cap": "#e8e4dc",
    "hair": "#eeebe6",
    "eye": "#ffd58a",
    "scarf": "#ec6a4c",
    "scarf_tip": "#f7a27a",
    "star": "#ffe7b0",
    "pants": "#45464c",
    "wrap": "#55545a",
    "boot": "#6f6467",
    "sole": "#e9dcc6",
    "pack": "#e6e1d8",
    "pack_strap": "#cdbfa8",
    "metal": "#9a8f86",
    "wing": "#f6a77c",
}

FEMALE = dict(
    COMMON,
    coat="#ece4d4",
    coat_side="#6f9e9c",
    coat_trim="#9b7a62",
    coat_yoke="#c98a73",
    leather="#7b5440",
    satchel="#b8a58f",
    bow="#d8513f",
)

MALE = dict(
    COMMON,
    coat="#ece4d4",
    coat_side="#ece4d4",
    coat_trim="#cf7f6a",
    coat_yoke="#cf7f6a",
    leather="#7b5440",
    satchel="#b8a58f",
    bow="#d8513f",
)

# Shape parameters (metres). Feet at z=0, cap top ~1.55.
SHAPE = {
    "female": dict(
        hem_z=0.46, hem_rx=0.21, hem_ry=0.150, waist_rx=0.150, chest_rx=0.165, sleeve_r=0.060,
        thigh_r=0.078, knee_r=0.064, ankle_r=0.050, coat_len_back=0.49, pockets=False, belt=True,
        satchel=True, buns=True,
    ),
    "male": dict(
        hem_z=0.56, hem_rx=0.205, hem_ry=0.150, waist_rx=0.165, chest_rx=0.172, sleeve_r=0.064,
        thigh_r=0.090, knee_r=0.084, ankle_r=0.056, coat_len_back=0.59, pockets=True, belt=False,
        satchel=False, buns=False,
    ),
}


def palette(variant):
    return {k: hex_rgb(v) for k, v in (FEMALE if variant == "female" else MALE).items()}
