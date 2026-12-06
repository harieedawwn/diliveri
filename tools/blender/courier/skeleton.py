"""Joint positions shared by body parts and the armature (Blender space, metres)."""
import math
from mathutils import Vector

ARM_DOWN = math.radians(52)  # A-pose


def joints():
    j = {
        "root": (Vector((0, 0, 0)), Vector((0, 0.12, 0))),
        "hips": (Vector((0, 0.01, 0.73)), Vector((0, 0.01, 0.84))),
        "spine": (Vector((0, 0.01, 0.84)), Vector((0, 0.012, 0.96))),
        "chest": (Vector((0, 0.012, 0.96)), Vector((0, 0.012, 1.11))),
        "neck": (Vector((0, 0.012, 1.11)), Vector((0, 0.006, 1.18))),
        "head": (Vector((0, 0.006, 1.18)), Vector((0, 0.0, 1.45))),
    }
    for s, side in ((1, "L"), (-1, "R")):
        sh = Vector((0.15 * s, 0.015, 1.065))
        d1 = Vector((math.cos(ARM_DOWN) * s, 0.0, -math.sin(ARM_DOWN)))
        el = sh + d1 * 0.215
        d2 = Vector((0.58 * s, -0.13, -0.80)).normalized()
        wr = el + d2 * 0.195
        j[f"shoulder.{side}"] = (Vector((0.035 * s, 0.012, 1.085)), sh.copy())
        j[f"upper_arm.{side}"] = (sh.copy(), el.copy())
        j[f"forearm.{side}"] = (el.copy(), wr.copy())
        j[f"hand.{side}"] = (wr.copy(), wr + d2 * 0.08)
        hip = Vector((0.085 * s, 0.01, 0.715))
        knee = Vector((0.088 * s, 0.0, 0.40))
        ank = Vector((0.09 * s, 0.022, 0.088))
        ball = Vector((0.09 * s, -0.072, 0.026))
        j[f"thigh.{side}"] = (hip, knee)
        j[f"shin.{side}"] = (knee.copy(), ank)
        j[f"foot.{side}"] = (ank.copy(), ball)
        j[f"toe.{side}"] = (ball.copy(), Vector((0.09 * s, -0.125, 0.022)))
    return j


PARENT = {
    "hips": "root", "spine": "hips", "chest": "spine", "neck": "chest", "head": "neck",
    "shoulder.L": "chest", "upper_arm.L": "shoulder.L", "forearm.L": "upper_arm.L", "hand.L": "forearm.L",
    "shoulder.R": "chest", "upper_arm.R": "shoulder.R", "forearm.R": "upper_arm.R", "hand.R": "forearm.R",
    "thigh.L": "hips", "shin.L": "thigh.L", "foot.L": "shin.L", "toe.L": "foot.L",
    "thigh.R": "hips", "shin.R": "thigh.R", "foot.R": "shin.R", "toe.R": "foot.R",
}

# Scarf tail rest path (character's right side, behind the shoulder), used by scarf mesh + bones.
SCARF_TAIL = [
    Vector((-0.06, 0.15, 1.13)), Vector((-0.08, 0.32, 1.02)), Vector((-0.10, 0.335, 0.88)),
    Vector((-0.12, 0.325, 0.74)), Vector((-0.135, 0.29, 0.60)), Vector((-0.145, 0.26, 0.46)),
]
