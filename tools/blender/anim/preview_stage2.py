"""Render Stage 2 animation review sheets for all v2 clips (female + male run check).

Run headless after build_courier.py has exported courier_female.glb and courier_male.glb:
    blender --background --python tools/blender/anim/preview_stage2.py
"""
import json
import os
import sys
import time
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS_BLENDER = os.path.abspath(os.path.join(HERE, ".."))
ROOT = os.path.abspath(os.path.join(TOOLS_BLENDER, "..", ".."))
sys.path.insert(0, TOOLS_BLENDER)

from anim import retarget, preview_stage1 as p1  # noqa: E402
from courier import render as crender  # noqa: E402

PREVIEW_DIR = os.path.join(ROOT, "docs", "preview")
CHARS_DIR = os.path.join(ROOT, "public", "assets", "characters")

CLIPS_FEMALE = ["run", "jog", "idle", "toss", "stumble", "fall", "cheer"]
CLIPS_MALE = ["run"]


def _setup_glb(glb_path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    bpy.ops.import_scene.gltf(filepath=glb_path)
    arm = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
    arm.animation_data_create()
    arm.animation_data.use_nla = False
    for o in bpy.data.objects:
        if o.type == "MESH" and "wing" in o.name.lower():
            o.hide_render = True
            o.hide_viewport = True
    bpy.ops.mesh.primitive_plane_add(size=1.8, location=(0, 0, -0.001))
    disc = bpy.context.object
    disc.name = "GroundRef"
    mat = bpy.data.materials.new("GroundRefMat")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.68, 0.66, 0.63, 1.0)
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.95
    disc.data.materials.append(mat)
    cam = crender.setup(samples=12, res=(340, 400))
    return arm, cam


def main():
    t0 = time.time()
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    with open(os.path.join(CHARS_DIR, "clips.json"), "r", encoding="utf-8") as f:
        clips_meta = json.load(f)["clips"]

    # Female v2 sheets
    arm, cam = _setup_glb(os.path.join(CHARS_DIR, "courier_female.glb"))
    for cname in CLIPS_FEMALE:
        frames = int(clips_meta[cname]["frames"])
        p1._render_clip_sheet(
            arm, cam, cname, frames,
            os.path.join(PREVIEW_DIR, f"anim-v2-{cname}.png"),
            tmp_prefix=f"s2f_{cname}",
        )

    # Male v2 run verification sheet
    arm, cam = _setup_glb(os.path.join(CHARS_DIR, "courier_male.glb"))
    for cname in CLIPS_MALE:
        frames = int(clips_meta[cname]["frames"])
        p1._render_clip_sheet(
            arm, cam, cname, frames,
            os.path.join(PREVIEW_DIR, f"anim-v2-male-{cname}.png"),
            tmp_prefix=f"s2m_{cname}",
        )

    print(f"[preview_stage2] done in {time.time() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
