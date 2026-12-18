"""Armature creation and procedural skin weights (distance-to-bone, per-part bone lists)."""
import bpy
from mathutils import Vector
from mathutils.geometry import intersect_point_line
from .skeleton import joints, PARENT, SCARF_TAIL

FRONT = Vector((0, -1, 0))


def web(name):
    """Bone names ship without '.' (three.js strips it when binding tracks): hand.L -> hand_L."""
    return name.replace(".", "_")


def extra_bones(variant):
    b = {}
    tail = SCARF_TAIL
    for i in range(5):
        b[f"scarf.{i + 1:02d}"] = (tail[i].copy(), tail[i + 1].copy(), "neck" if i == 0 else f"scarf.{i:02d}")
    b["pack"] = (Vector((0, 0.2, 0.86)), Vector((0, 0.2, 1.02)), "chest")
    b["wing.L"] = (Vector((0.07, 0.17, 1.02)), Vector((0.36, 0.24, 1.22)), "chest")
    b["wing.R"] = (Vector((-0.07, 0.17, 1.02)), Vector((-0.36, 0.24, 1.22)), "chest")
    # Right-hand thumb bone for subtle phone tap animation in walk_phone
    wr, tip = joints()["hand.R"]
    d = (tip - wr).normalized()
    inward = Vector((0.82, -0.57, 0.0)).normalized()
    fwd = (d.cross(inward).normalized()) * (-1.0)
    tb = wr + d * 0.016 + fwd * 0.023 + inward * 0.009
    b["thumb.R"] = (tb, tb + d * 0.043 + fwd * 0.008 + inward * 0.013, "hand.R")
    if variant == "female":
        b["bun.L"] = (Vector((0.13, 0.05, 1.25)), Vector((0.2, 0.06, 1.25)), "head")
        b["bun.R"] = (Vector((-0.13, 0.05, 1.25)), Vector((-0.2, 0.06, 1.25)), "head")
        b["satchel"] = (Vector((-0.19, -0.04, 0.80)), Vector((-0.215, -0.065, 0.66)), "hips")
    return b


def build_armature(variant):
    arm = bpy.data.armatures.new("CourierRig")
    obj = bpy.data.objects.new("CourierRig", arm)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.edit_bones
    J = joints()
    spec = {k: (h, t, PARENT.get(k)) for k, (h, t) in J.items()}
    spec.update(extra_bones(variant))
    for name, (h, t, _) in spec.items():
        b = eb.new(web(name))
        b.head, b.tail = h, t
        d = (t - h).normalized()
        b.align_roll(FRONT if abs(d.dot(FRONT)) < 0.9 else Vector((0, 0, 1)))
    for name, (h, t, par) in spec.items():
        if par:
            eb[web(name)].parent = eb[web(par)]
            eb[web(name)].use_connect = False
    eb["root"].use_deform = False
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in obj.pose.bones:
        pb.rotation_mode = "XYZ"
    return obj, {k: (v[0], v[1]) for k, v in spec.items()}


def parse(spec):
    if spec.startswith("chain:"):
        return {f"scarf.{i:02d}": 1.0 for i in range(1, 6)} | {"neck": 0.4}
    out = {}
    for part in spec.split(","):
        n, _, m = part.partition("*")
        out[n] = float(m) if m else 1.0
    return out


def weight(obj, bones):
    cands = parse(obj["bones"])
    groups = {n: obj.vertex_groups.get(web(n)) or obj.vertex_groups.new(name=web(n)) for n in cands}
    if len(cands) == 1:
        n = next(iter(cands))
        groups[n].add(range(len(obj.data.vertices)), 1.0, "REPLACE")
        return
    segs = {n: bones[n] for n in cands}
    for v in obj.data.vertices:
        p = obj.matrix_world @ v.co
        ws = []
        for n, (h, t) in segs.items():
            q, f = intersect_point_line(p, h, t)
            f = min(max(f, 0.0), 1.0)
            d = (p - h.lerp(t, f)).length
            ws.append((cands[n] / (d + 0.03) ** 5, n))
        ws.sort(reverse=True)
        ws = ws[:3]
        tot = sum(w for w, _ in ws)
        for w, n in ws:
            if w / tot > 0.01:
                groups[n].add([v.index], w / tot, "REPLACE")


def bind(mesh_obj, rig):
    mesh_obj.parent = rig
    m = mesh_obj.modifiers.new("Armature", "ARMATURE")
    m.object = rig
