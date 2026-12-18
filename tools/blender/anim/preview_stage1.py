"""Render Stage 1 animation review sheets (female courier: run, jump_start, air, land + v1/v2 run compare).

Run headless:
    blender --background --python tools/blender/anim/preview_stage1.py
"""
import math
import os
import sys
import time
import numpy as np
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS_BLENDER = os.path.abspath(os.path.join(HERE, ".."))
ROOT = os.path.abspath(os.path.join(TOOLS_BLENDER, "..", ".."))
sys.path.insert(0, TOOLS_BLENDER)

from anim import retarget  # noqa: E402
from courier import render as crender  # noqa: E402

PREVIEW_DIR = os.path.join(ROOT, "docs", "preview")
GLB_FEMALE = os.path.join(ROOT, "public", "assets", "characters", "courier_female.glb")

STAGE1_CLIPS = ["run", "jump_start", "air", "land"]


def _load_rgb_srgb(path):
    w, h, rgba = crender._load_rgba(path)
    return crender._lin_to_srgb(rgba[..., :3])


def _tile_grid(rows_paths, out_path, pad=6, bg_val=0.88):
    """Tile a 2D list of PNG paths into one image (top row first) and delete temp files."""
    row_imgs = []
    for row in rows_paths:
        imgs = [_load_rgb_srgb(p) for p in row]
        h = imgs[0].shape[0]
        pieces = []
        for idx, im in enumerate(imgs):
            if idx > 0:
                pieces.append(np.full((h, pad, 3), bg_val, dtype=np.float32))
            pieces.append(im)
        row_imgs.append(np.concatenate(pieces, axis=1))
    w = row_imgs[0].shape[1]
    # Blender image arrays have row 0 at bottom, so reverse rows_paths for top-to-bottom layout
    stacked = []
    for idx, rim in enumerate(reversed(row_imgs)):
        if idx > 0:
            stacked.append(np.full((pad, w, 3), bg_val, dtype=np.float32))
        stacked.append(rim)
    grid = np.concatenate(stacked, axis=0)
    crender._save_rgb_np(grid, out_path)
    for row in rows_paths:
        for p in row:
            if os.path.exists(p):
                os.remove(p)


def _setup_scene_and_import_female():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    bpy.ops.import_scene.gltf(filepath=GLB_FEMALE)
    arm = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
    arm.animation_data_create()
    arm.animation_data.use_nla = False
    # Hide Wings mesh for locomotion previews
    for o in bpy.data.objects:
        if o.type == "MESH" and "wing" in o.name.lower():
            o.hide_render = True
            o.hide_viewport = True
    # Preserve old v1 run action under a new name before retarget overwrites "run"
    if "run" in bpy.data.actions:
        old_run = bpy.data.actions["run"]
        old_run.name = "run_v1_old"
        old_run.use_fake_user = True
    # Add subtle ground reference line at z=0.001 so foot contact is immediately visible
    bpy.ops.mesh.primitive_plane_add(size=1.8, location=(0, 0, -0.001))
    disc = bpy.context.object
    disc.name = "GroundRef"
    mat = bpy.data.materials.new("GroundRefMat")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.68, 0.66, 0.63, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.95
    disc.data.materials.append(mat)
    cam = crender.setup(samples=16, res=(380, 440))
    return arm, cam


def _render_clip_sheet(arm, cam, clip_name, frames, out_path, tmp_prefix):
    sc = bpy.context.scene
    retarget._bind_action(arm, bpy.data.actions[clip_name])
    mid_f = frames // 4 if clip_name == "run" else frames // 2
    target = Vector((0, 0, 0.78))

    # Row 1: 4 views at mid-cycle (Front, 3/4, Side, Back)
    row1 = []
    for idx, az in enumerate((-15, 42, 90, 165)):
        sc.frame_set(mid_f)
        bpy.context.view_layer.update()
        crender.aim(cam, az, dist=4.1, height=0.98, target=target)
        p = os.path.join(PREVIEW_DIR, f".{tmp_prefix}_v{idx}.png")
        crender.shot(p)
        row1.append(p)

    # Row 2: 4 motion phases from Side (+90 deg)
    row2 = []
    phase_frames = [
        0,
        max(1, frames // 4),
        max(2, frames // 2),
        max(3, (3 * frames) // 4),
    ]
    for idx, f in enumerate(phase_frames):
        sc.frame_set(f)
        bpy.context.view_layer.update()
        crender.aim(cam, 90, dist=4.2, height=0.92, target=target)
        p = os.path.join(PREVIEW_DIR, f".{tmp_prefix}_p{idx}.png")
        crender.shot(p)
        row2.append(p)

    _tile_grid([row1, row2], out_path)
    print(f"[preview] wrote {out_path}", flush=True)


def _render_run_compare(arm, cam, new_frames, out_path):
    """Top row: old v1 run (6 frames, side view). Bottom row: new v2 run (6 frames, side view)."""
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = 320, 420
    target = Vector((0, 0, 0.78))

    rows = []
    for tag, act_name, total_f in (("old", "run_v1_old", 18), ("new", "run", new_frames)):
        retarget._bind_action(arm, bpy.data.actions[act_name])
        row = []
        for i in range(6):
            f = int(round(i * total_f / 6.0))
            sc.frame_set(f)
            bpy.context.view_layer.update()
            crender.aim(cam, 90, dist=4.2, height=0.92, target=target)
            p = os.path.join(PREVIEW_DIR, f".cmp_{tag}_{i}.png")
            crender.shot(p)
            row.append(p)
        rows.append(row)

    _tile_grid(rows, out_path)
    print(f"[preview] wrote {out_path}", flush=True)


def main():
    t0 = time.time()
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    arm, cam = _setup_scene_and_import_female()
    meta = retarget.retarget_clips(arm, clip_names=STAGE1_CLIPS)

    for cname in STAGE1_CLIPS:
        _render_clip_sheet(
            arm, cam, cname, meta[cname]["frames"],
            os.path.join(PREVIEW_DIR, f"anim-v2-{cname}.png"),
            tmp_prefix=f"s1_{cname}",
        )

    _render_run_compare(
        arm, cam, meta["run"]["frames"],
        os.path.join(PREVIEW_DIR, "anim-v2-run-compare.png"),
    )
    print(f"[preview] Stage 1 complete in {time.time() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
