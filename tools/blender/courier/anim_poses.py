"""Key poses for every clip. Angles in degrees on bone-local XYZ.

Bone axes (see rig.build_armature): Y along the bone, Z toward the character's front
(feet/toes: Z up). +X = pitch forward, +Y = twist toward character's left, +Z on a left arm
raises it sideways. Right-side bones are mirrored: (x, -y, -z).

Rest pose has ARM_DOWN = 46 deg (44 deg out from body). Keeping arm Z around -18..-22 deg
places the hands naturally outside the flared A-line coat with zero sleeve/cuff clipping!
"""
import math

TAU = math.tau
SIDES = ("L", "R")


def cyc(vals, p):
    """Cyclic Catmull-Rom through equally spaced key values; p in [0,1)."""
    n = len(vals)
    u = (p % 1.0) * n
    i = int(u)
    t = u - i
    p0, p1, p2, p3 = vals[(i - 1) % n], vals[i % n], vals[(i + 1) % n], vals[(i + 2) % n]
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)


# Leg & arm key tables over 8 phases: contact, down, passing, up, other-contact, toe-off/lift, swing-pass, reach
GAITS = {
    "walk": dict(
        thigh=[24, 16, 3, -10, -18, -8, 14, 26],
        shin=[-3, -16, -6, -8, -24, -52, -58, -18],
        foot=[14, 0, 2, -8, -22, -18, 8, 14],
        bob=[0, -1, 0.5, 1, 0, -1, 0.5, 1],
        b=0.016, arm=22, fore=(14, 14), lean=3, twist=6, roll=3, down=-19, scarf=(-6, 6, 2),
    ),
    "jog": dict(
        thigh=[30, 18, 0, -18, -30, -10, 26, 36],
        shin=[-12, -38, -22, -18, -40, -88, -95, -40],
        foot=[8, 8, 4, -18, -30, -10, 12, 12],
        bob=[-0.4, -1, 0, 1, -0.4, -1, 0, 1],
        b=0.028, arm=34, fore=(48, 22), lean=8, twist=8, roll=3, down=-21, scarf=(-22, 10, 2),
    ),
    "run": dict(
        thigh=[38, 18, -6, -28, -42, -12, 40, 50],
        shin=[-18, -50, -32, -22, -50, -110, -118, -55],
        foot=[4, 14, 6, -24, -38, -6, 18, 10],
        bob=[-0.5, -1, 0, 1, -0.5, -1, 0, 1],
        b=0.04, arm=46, fore=(70, 22), lean=14, twist=10, roll=2, down=-23, scarf=(-38, 14, 2),
    ),
}


def mirror(rot):
    return (rot[0], -rot[1], -rot[2])


def add(pose, bone, rot):
    a = pose.get(bone, (0.0, 0.0, 0.0))
    pose[bone] = (a[0] + rot[0], a[1] + rot[1], a[2] + rot[2])


def secondary(pose, p, swing, lift, k, bounce=1.0):
    """Scarf tail ripple, bun / satchel / pack follow-through."""
    for i in range(5):
        w = math.sin(TAU * (k * p) - i * 0.9)
        v = math.cos(TAU * (k * p) - i * 1.1)
        add(pose, f"scarf.{i + 1:02d}", (lift * (1.0 if i == 0 else 0.35) + swing * w, swing * 0.4 * v, swing * 0.6 * v))
    for s in SIDES:
        add(pose, f"bun.{s}", (0, 0, 3 * bounce * math.sin(TAU * 2 * p + (0.4 if s == "L" else 0.0))))
    add(pose, "satchel", (6 * bounce * math.sin(TAU * k * p - 0.6), 0, 5 * bounce * math.sin(TAU * k * p)))
    add(pose, "pack", (1.5 * bounce * math.sin(TAU * 2 * p - 0.8), 0, 0))


def gait(name, p, lean_side=0.0):
    G = GAITS[name]
    pose, loc = {}, {"hips": (0.0, G["b"] * cyc(G["bob"], p), 0.0)}
    for s, ph, amp in (("L", p, 1.0), ("R", p + 0.5, 0.94)):
        leg = {"thigh": cyc(G["thigh"], ph), "shin": cyc(G["shin"], ph), "foot": cyc(G["foot"], ph)}
        c = math.cos(TAU * ph - 0.25)
        arm = (-G["arm"] * amp * c, 0.0, G["down"] + 2.5 * math.sin(TAU * ph))
        fore = (G["fore"][0] + G["fore"][1] * (0.5 - 0.5 * c), 0.0, 0.0)
        rots = {
            "thigh": (leg["thigh"], 0, 0),
            "shin": (leg["shin"], 0, 0),
            "foot": (leg["foot"], 0, 0),
            "toe": (max(0.0, -leg["foot"] * 0.6), 0, 0),
            "upper_arm": arm,
            "forearm": fore,
            "hand": (6 + 5 * c, 0, -3),
            "shoulder": (0, 0, 2 * c),
        }
        for b, r in rots.items():
            add(pose, f"{b}.{s}", r if s == "L" else mirror(r))
    c0 = math.cos(TAU * p)
    add(pose, "hips", (G["lean"] * 0.3, -G["twist"] * c0, G["roll"] * math.sin(TAU * p) + lean_side))
    add(pose, "spine", (G["lean"] * 0.6, G["twist"] * 0.5 * c0, lean_side * 0.4))
    add(pose, "chest", (G["lean"] * 0.4 + 1.5 * math.sin(TAU * 2 * p), G["twist"] * 0.9 * c0, 0))
    add(pose, "neck", (-G["lean"] * 0.5, -G["twist"] * 0.4 * c0, 0))
    add(pose, "head", (-G["lean"] * 0.6 - 1.5 * cyc(G["bob"], p - 0.06), -G["twist"] * 0.3 * c0, 2 - lean_side * 1.3))
    lift, swing, k = G["scarf"]
    secondary(pose, p, swing, lift, k, bounce=G["b"] / 0.02)
    return pose, loc


def idle(p, carry=False):
    br = math.sin(TAU * p)
    sway = math.sin(TAU * p * 0.5 + 0.3)
    pose, loc = {}, {"hips": (0.004 * sway, -0.004 + 0.003 * br, 0.0)}
    add(pose, "hips", (0, 1.5 * sway, 1.5 * sway))
    add(pose, "spine", (1.0 + 0.8 * br, -0.8 * sway, -1.0 * sway))
    add(pose, "chest", (1.2 * br, 0, 0))
    add(pose, "neck", (-0.8 * br, 0, 0))
    add(pose, "head", (-1.2 + 1.0 * math.sin(TAU * p + 1.2), 2.8 * math.sin(TAU * p * 0.5), 1.6 - 1.0 * sway))
    for s in SIDES:
        k = 1 if s == "L" else -1
        if carry:
            # Cupping a parcel cleanly in front of the chest/waist (matching Image 7!)
            arm, fore, hand = (36, -8, -14), (62 + 2 * br, 12, 0), (4, -14, -6)
        else:
            # Relaxed natural courier A-stance cleanly OUTSIDE the flared coat skirt (matching Image 2 & sheets!)
            arm = (5 + 1.8 * br * k, 0, -18 + 1.2 * br)
            fore, hand = (15 + 2 * br, 0, 0), (4, 0, -4)
        thigh = (0, 0, 1.5 * sway * k)
        r = {
            "upper_arm": arm,
            "forearm": fore,
            "hand": hand,
            "shoulder": (0, 0, 1.2 * br),
            "thigh": (3 - 2 * sway * k, 0, thigh[2] - 1.0),
            "shin": (-5 + 3 * sway * k, 0, 0),
            "foot": (2 - 1.5 * sway * k, 0, 0),
        }
        for b, rot in r.items():
            add(pose, f"{b}.{s}", rot if s == "L" else mirror(rot))
    secondary(pose, p, 3.0, 0.0, 1, bounce=0.4)
    return pose, loc


def crouch(depth, arms_back):
    pose = {}
    for s in SIDES:
        r = {
            "thigh": (55 * depth, 0, -2),
            "shin": (-95 * depth, 0, 0),
            "foot": (40 * depth, 0, 0),
            "upper_arm": (-44 * arms_back, 0, -12),
            "forearm": (28, 0, 0),
        }
        for b, rot in r.items():
            pose[f"{b}.{s}"] = rot if s == "L" else mirror(rot)
    pose["spine"] = (22 * depth, 0, 0)
    pose["chest"] = (10 * depth, 0, 0)
    pose["head"] = (-20 * depth, 0, 0)
    return pose, {"hips": (0, -0.14 * depth, 0.02 * depth)}


def launch():
    pose = {}
    for s in SIDES:
        r = {
            "thigh": (-6, 0, 0),
            "shin": (-6, 0, 0),
            "foot": (-35, 0, 0),
            "toe": (10, 0, 0),
            "upper_arm": (68, 0, -4),
            "forearm": (30, 0, 0),
        }
        for b, rot in r.items():
            pose[f"{b}.{s}"] = rot if s == "L" else mirror(rot)
    pose["spine"] = (-6, 0, 0)
    pose["head"] = (-8, 0, 0)
    return pose, {"hips": (0, 0.03, 0)}


def air(p):
    pose = {}
    w = math.sin(TAU * p)
    for s, k in (("L", 1), ("R", -1)):
        r = {
            "thigh": (38 + 8 * w * k, 0, -3),
            "shin": (-70 - 10 * w * k, 0, 0),
            "foot": (10, 0, 0),
            "upper_arm": (18 + 8 * w * k, 0, 12 + 4 * w),
            "forearm": (32, 0, 0),
        }
        for b, rot in r.items():
            pose[f"{b}.{s}"] = rot if s == "L" else mirror(rot)
    pose["spine"] = (6, 0, 0)
    pose["head"] = (-8, 0, 0)
    secondary(pose, p, 8, -30, 2, bounce=0.8)
    return pose, {"hips": (0, 0.01 * w, 0)}


def glide(p):
    pose = {}
    w = math.sin(TAU * p)
    legs = {"L": ((-12, 0, -4), (-38, 0, 0), (-28, 0, 0)), "R": ((18, 0, -3), (-72, 0, 0), (-18, 0, 0))}
    for s in SIDES:
        th, sh, ft = legs[s]
        r = {
            "thigh": (th[0] + 4 * w, 0, th[2]),
            "shin": sh,
            "foot": ft,
            "upper_arm": (-14, -8, 12 + 4 * w),
            "forearm": (16, 0, 0),
            "hand": (0, 0, 6),
            "shoulder": (0, 0, 4),
        }
        for b, rot in r.items():
            pose[f"{b}.{s}"] = rot if s == "L" else mirror(rot)
    pose["hips"] = (-6, 0, 0)
    pose["spine"] = (12, 0, 0)
    pose["chest"] = (6, 0, 0)
    pose["neck"] = (-8, 0, 0)
    pose["head"] = (-12 + 2 * w, 0, 0)
    for s in SIDES:
        rot = (-6 * w, 0, 5 * math.sin(TAU * p + 0.4))
        pose[f"wing.{s}"] = rot if s == "L" else mirror(rot)
    secondary(pose, p, 10, -55, 2, bounce=0.6)
    return pose, {"hips": (0, 0.012 * w, 0)}


def slide_hold(p):
    """Feet-first baseball slide hold pose: hips ~0.35m, torso leaned back ~60 deg."""
    w = math.sin(TAU * p)
    pose = {}
    # Front leg (L) straight forward, back leg (R) bent/tucked under
    l_leg = {"thigh": (86 + 2 * w, 0, -4), "shin": (-8, 0, 0), "foot": (-22, 0, 0), "toe": (6, 0, 0)}
    r_leg = {"thigh": (58, 14, -14), "shin": (-108, 0, 0), "foot": (-18, 0, 0), "toe": (8, 0, 0)}
    # Balance arm (L) forward, trailing arm (R) reaching back near ground
    l_arm = {"upper_arm": (26, -8, -8 + 2 * w), "forearm": (42, 0, 0), "hand": (6, 0, -4), "shoulder": (0, 0, 4)}
    r_arm = {"upper_arm": (-34, -10, -14), "forearm": (18, 0, 0), "hand": (-32, 0, 0), "shoulder": (0, 0, -4)}
    for b, rot in {**l_leg, **l_arm}.items():
        pose[f"{b}.L"] = rot
    for b, rot in {**r_leg, **r_arm}.items():
        pose[f"{b}.R"] = mirror(rot)
    pose["hips"] = (-56, -10, -8)
    pose["spine"] = (-6, 6, 4)
    pose["chest"] = (8, 8, 4)
    pose["neck"] = (22, 0, 0)
    pose["head"] = (28 + 1.5 * w, -4, 4)
    secondary(pose, p, 12, -48, 1, bounce=0.6)
    add(pose, "pack", (-10, 0, 0))
    return pose, {"hips": (0.0, -0.43 + 0.008 * w, 0.04)}

