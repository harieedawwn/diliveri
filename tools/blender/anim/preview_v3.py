"""Render Art Kit v3 review sheets for walk_phone, pose_evan, pose_navy, and eyes_happy.

Run headless after build_courier.py has exported courier_female.glb and courier_male.glb:
    blender --background --python tools/blender/anim/preview_v3.py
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


def _setup_glb(glb_path, show_phone=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    bpy.ops.import_scene.gltf(filepath=glb_path)
    arm = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
    arm.animation_data_create()
    arm.animation_data.use_nla = False
    body = None
    phone = None
    for o in bpy.data.objects:
        if o.type == "MESH":
            nm = o.name.lower()
            if "wing" in nm:
                o.hide_render = True
                o.hide_viewport = True
            elif "phone" in nm:
                phone = o
                o.hide_render = not show_phone
                o.hide_viewport = not show_phone
            elif nm == "courier":
                body = o
    bpy.ops.mesh.primitive_plane_add(size=1.8, location=(0, 0, -0.001))
    disc = bpy.context.object
    disc.name = "GroundRef"
    mat = bpy.data.materials.new("GroundRefMat")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.68, 0.66, 0.63, 1.0)
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.95
    disc.data.materials.append(mat)
    cam = crender.setup(samples=16, res=(360, 420))
    return arm, body, phone, cam


def _set_eyes_happy(body, val):
    if body and body.data.shape_keys and "eyes_happy" in body.data.shape_keys.key_blocks:
        body.data.shape_keys.key_blocks["eyes_happy"].value = val


def _aim_menu(cam, target_z=0.88):
    """In-game menu framing: camera ~1.2 m high, 2.5 m away (+Z in glTF = -Y in Blender)."""
    cam.location = Vector((0.0, -2.5, 1.2))
    d = Vector((0.0, 0.0, target_z)) - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def _aim_face_closeup(cam, az_deg=-10, dist=0.72, z=1.27):
    a = az_deg * 3.14159265 / 180.0
    target = Vector((0.0, -0.06, z))
    cam.location = target + Vector((dist * __import__("math").sin(a), -dist * __import__("math").cos(a), 0.02))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()


def _render_walk_phone(variant, clips_meta):
    arm, body, phone, cam = _setup_glb(os.path.join(CHARS_DIR, f"courier_{variant}.glb"), show_phone=True)
    cname = "walk_phone"
    frames = int(clips_meta[cname]["frames"])
    retarget._bind_action(arm, bpy.data.actions[cname])
    sc = bpy.context.scene
    target = Vector((0, 0, 0.80))

    # Row 1: 4 views at mid-tap (f=17) + in-game menu framing (1.2m high, 2.5m away)
    row1 = []
    sc.frame_set(17)
    bpy.context.view_layer.update()
    for idx, az in enumerate((-15, 42, 90, 165)):
        crender.aim(cam, az, dist=3.8, height=1.02, target=target)
        p = os.path.join(PREVIEW_DIR, f".v3_wp_{variant}_v{idx}.png")
        crender.shot(p)
        row1.append(p)
    _aim_menu(cam, target_z=0.88)
    p_menu = os.path.join(PREVIEW_DIR, f".v3_wp_{variant}_menu.png")
    crender.shot(p_menu)
    row1.append(p_menu)

    # Row 2: 5 phases from 3/4-front (-32 deg) showing stride + tap1 (17) + mid + tap2 (49)
    row2 = []
    for idx, f in enumerate((0, 17, 36, 49, 64)):
        sc.frame_set(f)
        bpy.context.view_layer.update()
        crender.aim(cam, -32, dist=3.6, height=1.05, target=target)
        p = os.path.join(PREVIEW_DIR, f".v3_wp_{variant}_p{idx}.png")
        crender.shot(p)
        row2.append(p)

    out_path = os.path.join(PREVIEW_DIR, f"anim-v3-walk_phone-{variant}.png")
    p1._tile_grid([row1, row2], out_path)
    print(f"[preview_v3] wrote {out_path}", flush=True)


def _render_pose_evan(clips_meta):
    arm, body, phone, cam = _setup_glb(os.path.join(CHARS_DIR, "courier_male.glb"), show_phone=False)
    cname = "pose_evan"
    retarget._bind_action(arm, bpy.data.actions[cname])
    sc = bpy.context.scene
    target = Vector((0, 0, 0.80))

    # Row 1: 4 views at wave peak (f=108) + in-game menu framing
    row1 = []
    sc.frame_set(108)
    bpy.context.view_layer.update()
    for idx, az in enumerate((-15, 42, 90, 165)):
        crender.aim(cam, az, dist=3.8, height=1.02, target=target)
        p = os.path.join(PREVIEW_DIR, f".v3_evan_v{idx}.png")
        crender.shot(p)
        row1.append(p)
    _aim_menu(cam, target_z=0.88)
    p_menu = os.path.join(PREVIEW_DIR, f".v3_evan_menu.png")
    crender.shot(p_menu)
    row1.append(p_menu)

    # Row 2: 5 phases across 6s loop (rest -> raise -> wave -> lower -> rest) from front -15 deg
    row2 = []
    for idx, f in enumerate((0, 50, 88, 108, 145)):
        sc.frame_set(f)
        bpy.context.view_layer.update()
        crender.aim(cam, -15, dist=3.6, height=1.02, target=target)
        p = os.path.join(PREVIEW_DIR, f".v3_evan_p{idx}.png")
        crender.shot(p)
        row2.append(p)

    out_path = os.path.join(PREVIEW_DIR, "anim-v3-pose_evan.png")
    p1._tile_grid([row1, row2], out_path)
    print(f"[preview_v3] wrote {out_path}", flush=True)


def _render_pose_navy(clips_meta):
    arm, body, phone, cam = _setup_glb(os.path.join(CHARS_DIR, "courier_female.glb"), show_phone=False)
    cname = "pose_navy"
    retarget._bind_action(arm, bpy.data.actions[cname])
    sc = bpy.context.scene
    target = Vector((0, 0, 0.80))

    # Row 1: 4 views at f=45 (eyes_happy=0) + in-game menu framing (eyes_happy=1)
    row1 = []
    sc.frame_set(45)
    bpy.context.view_layer.update()
    _set_eyes_happy(body, 0.0)
    for idx, az in enumerate((-15, 42, 90, 165)):
        crender.aim(cam, az, dist=3.8, height=1.02, target=target)
        p = os.path.join(PREVIEW_DIR, f".v3_navy_v{idx}.png")
        crender.shot(p)
        row1.append(p)
    _set_eyes_happy(body, 1.0)
    _aim_menu(cam, target_z=0.88)
    p_menu = os.path.join(PREVIEW_DIR, ".v3_navy_menu.png")
    crender.shot(p_menu)
    row1.append(p_menu)

    # Row 2: weight shift phases (0, 45, 90, 135) + close-up of crossed arms & chin
    row2 = []
    _set_eyes_happy(body, 1.0)
    for idx, f in enumerate((0, 45, 90, 135)):
        sc.frame_set(f)
        bpy.context.view_layer.update()
        crender.aim(cam, -12, dist=3.6, height=1.05, target=target)
        p = os.path.join(PREVIEW_DIR, f".v3_navy_p{idx}.png")
        crender.shot(p)
        row2.append(p)
    sc.frame_set(45)
    bpy.context.view_layer.update()
    crender.aim(cam, 28, dist=1.55, height=1.18, target=Vector((0, -0.08, 1.02)))
    p_cu = os.path.join(PREVIEW_DIR, ".v3_navy_cu.png")
    crender.shot(p_cu)
    row2.append(p_cu)

    out_path = os.path.join(PREVIEW_DIR, "anim-v3-pose_navy.png")
    p1._tile_grid([row1, row2], out_path)
    print(f"[preview_v3] wrote {out_path}", flush=True)


def _render_eyes_happy():
    rows = []
    for variant in ("female", "male"):
        arm, body, phone, cam = _setup_glb(os.path.join(CHARS_DIR, f"courier_{variant}.glb"), show_phone=False)
        retarget._bind_action(arm, bpy.data.actions["pose_navy" if variant == "female" else "pose_evan"])
        bpy.context.scene.frame_set(0)
        bpy.context.view_layer.update()
        row = []
        for idx, val in enumerate((0.0, 0.5, 1.0)):
            _set_eyes_happy(body, val)
            bpy.context.view_layer.update()
            _aim_face_closeup(cam, az_deg=-10, dist=0.72, z=1.27)
            p = os.path.join(PREVIEW_DIR, f".v3_eyes_{variant}_{idx}.png")
            crender.shot(p)
            row.append(p)
        rows.append(row)
    out_path = os.path.join(PREVIEW_DIR, "anim-v3-eyes_happy.png")
    p1._tile_grid(rows, out_path)
    print(f"[preview_v3] wrote {out_path}", flush=True)


def main():
    t0 = time.time()
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    with open(os.path.join(CHARS_DIR, "clips.json"), "r", encoding="utf-8") as f:
        clips_meta = json.load(f)["clips"]

    _render_walk_phone("female", clips_meta)
    _render_walk_phone("male", clips_meta)
    _render_pose_evan(clips_meta)
    _render_pose_navy(clips_meta)
    _render_eyes_happy()
    print(f"[preview_v3] done in {time.time() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
