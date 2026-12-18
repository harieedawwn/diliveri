"""Build the Diliveri courier from scratch: mesh, rig, clips, atlas bake, GLB, previews.

    python tools/blender/build_courier.py --variant female|male [--quick] [--no-render] [--no-bake]

Needs the `bpy` wheel (see docs/spec/notes.md). Outputs:
    public/assets/characters/courier_<variant>.glb, clips.json, docs/preview/char-<variant>-*.png
"""
import argparse
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)

import bpy  # noqa: E402
import bmesh  # noqa: E402
from courier import parts_head, parts_coat, parts_body, parts_gear, parts_props, wings, rig, mods, render, anims, bake, export  # noqa: E402
from courier.palette import palette, SHAPE  # noqa: E402

OUT_DIR = os.path.join(ROOT, "public", "assets", "characters")
PREVIEW = os.path.join(ROOT, "docs", "preview")


def log(*a):
    print("[courier]", *a, flush=True)


def recalc_normals(objs):
    for o in objs:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data)
        bm.free()


def build_parts(variant):
    pal, shape = palette(variant), SHAPE[variant]
    parts, head = parts_head.build_head(pal, shape, variant)
    coat, coat_lf = parts_coat.build_coat(pal, shape, variant)
    parts += coat
    parts += parts_body.build_hands(pal, variant)
    parts += parts_body.build_legs(pal, shape, variant)
    parts += parts_gear.build_scarf(pal)
    parts += parts_gear.build_pack(pal, coat_lf)
    if shape["satchel"]:
        parts += parts_gear.build_satchel(pal, coat_lf)
    wing_parts = wings.build_wings(pal)
    recalc_normals(parts + wing_parts)
    mods.finish(parts, levels=1)
    mods.finish(wing_parts, levels=0)
    wings.color_feathers(wing_parts, pal)
    return parts, wing_parts


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    o.data.name = name
    return o


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--variant", choices=["female", "male"], required=True)
    ap.add_argument("--quick", action="store_true", help="geometry-only front/back/3q renders, no rig/bake/export")
    ap.add_argument("--no-render", action="store_true")
    ap.add_argument("--no-bake", action="store_true")
    ap.add_argument("--samples", type=int, default=48)
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    a = ap.parse_args(argv)
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(PREVIEW, exist_ok=True)
    parts, wing_parts = build_parts(a.variant)
    log("tris body", mods.tri_count(parts), "wings", mods.tri_count(wing_parts))
    if a.quick:
        for w in wing_parts:
            w.hide_render = True
        cam = render.setup(samples=16, res=(700, 780))
        for view, az in (("front", -25), ("back", 180), ("3q", 40)):
            render.aim(cam, az)
            render.shot(os.path.join(PREVIEW, f"char-{a.variant}-{view}.png"))
        log("quick done", round(time.time() - t0, 1), "s")
        return
    armature, bones = rig.build_armature(a.variant)
    for o in parts + wing_parts:
        rig.weight(o, bones)
    body = join(parts, "Courier")
    wing = join(wing_parts, "Wings")
    for o in (body, wing):
        rig.bind(o, armature)
    phone = parts_props.build_phone(armature)
    log("rigged", round(time.time() - t0, 1), "s")
    if not a.no_bake:
        bake.bake_atlas(body, a.variant, hide=[wing, phone])
        log("baked", round(time.time() - t0, 1), "s")
    clips = anims.build_all(armature, a.variant)
    export.export(armature, body, wing, phone, a.variant, clips, OUT_DIR)
    log("exported", round(time.time() - t0, 1), "s")
    if not a.no_render:
        export.previews(armature, wing, a.variant, a.samples, PREVIEW, ROOT)
        log("rendered", round(time.time() - t0, 1), "s")


if __name__ == "__main__":
    main()
