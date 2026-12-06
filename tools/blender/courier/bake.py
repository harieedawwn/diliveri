"""Single 2048 atlas: base colour (with a little baked AO), ORM (AO, roughness, metal) and tangent normal."""
import math
import os
import bpy
import numpy as np
from .materials import atlas

SIZE = 2048
TMP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".bake")


def _img(name, non_color=False):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=non_color)
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    return img


def _target(obj, img):
    for slot in obj.material_slots:
        nt = slot.material.node_tree
        node = nt.nodes.get("bake_target") or nt.nodes.new("ShaderNodeTexImage")
        node.name = "bake_target"
        node.image = img
        nt.nodes.active = node


def _px(img):
    a = np.empty(SIZE * SIZE * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(SIZE, SIZE, 4)


def uv_unwrap(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.004, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")


def bake_atlas(body, variant, hide=()):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 48
    if not sc.world:
        sc.world = bpy.data.worlds.new("BakeWorld")
    sc.world.light_settings.distance = 0.12
    rig = body.parent
    if rig:
        rig.data.pose_position = "REST"
    for o in hide:
        o.hide_render = True
    uv_unwrap(body)
    bk = sc.render.bake
    bk.margin = 8
    srcs = [s.material for s in body.material_slots]
    bake_mats = [m for m in srcs if m.name.startswith("src_")]
    results = {}
    for kind, non_color, kw in (
        ("DIFFUSE", False, {"pass_filter": {"COLOR"}}),
        ("ROUGHNESS", True, {}),
        ("AO", True, {}),
        ("NORMAL", True, {"normal_space": "TANGENT"}),
    ):
        img = _img(f"{variant}_{kind.lower()}", non_color)
        _target(body, img)
        bpy.ops.object.bake(type=kind, use_clear=True, **kw)
        results[kind] = img
    base, rough, ao = _px(results["DIFFUSE"]), _px(results["ROUGHNESS"]), _px(results["AO"])
    ao = _blur(ao, 3)
    ao_s = 0.35 + 0.65 * ao[..., 0]
    base[..., :3] *= (0.72 + 0.28 * ao_s)[..., None]
    out_base = _img(f"courier_{variant}_base")
    out_base.pixels.foreach_set(base.ravel())
    orm = np.zeros_like(base)
    orm[..., 0] = ao_s
    orm[..., 1] = rough[..., 0]
    orm[..., 3] = 1.0
    out_orm = _img(f"courier_{variant}_orm", True)
    out_orm.pixels.foreach_set(orm.ravel())
    out_nrm = results["NORMAL"]
    out_nrm.name = f"courier_{variant}_normal"
    os.makedirs(TMP, exist_ok=True)
    for img in (out_base, out_orm, out_nrm):
        img.filepath_raw = os.path.join(TMP, img.name + ".png")
        img.file_format = "PNG"
        img.save()
    final = atlas(out_base, out_orm, out_nrm)
    _swap(body, final, bake_mats)
    if rig:
        rig.data.pose_position = "POSE"
    for o in hide:
        o.hide_render = False
    return final


def _blur(a, r):
    """Separable box blur; AO bakes are noisy and noise costs bytes in WebP."""
    out = a.copy()
    for axis in (0, 1):
        acc = np.zeros_like(out)
        for d in range(-r, r + 1):
            acc += np.roll(out, d, axis=axis)
        out = acc / (2 * r + 1)
    return out


def _swap(body, final, bake_mats):
    me = body.data
    old = [m for m in me.materials]
    keep = [m for m in old if m not in bake_mats]
    new = [final] + keep
    remap = [0 if m in bake_mats else 1 + keep.index(m) for m in old]
    idx = np.empty(len(me.polygons), dtype=np.int32)
    me.polygons.foreach_get("material_index", idx)
    idx = np.array(remap, dtype=np.int32)[idx]
    me.materials.clear()
    for m in new:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", idx)
