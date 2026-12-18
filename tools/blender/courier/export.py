"""GLB export + gltf-transform compression, clips.json, preview renders."""
import json
import os
import subprocess
import bpy
from mathutils import Vector
from . import render, mods

GT = ["npx", "-y", "@gltf-transform/cli@4.5.1"]


def _gt(*args):
    subprocess.run(GT + list(args), check=True, stdout=subprocess.DEVNULL, shell=(os.name == "nt"))


def export(arm, body, wing, phone, variant, clips, out_dir):
    bpy.ops.object.select_all(action="DESELECT")
    for o in (arm, body, wing, phone):
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    raw = os.path.join(out_dir, f".courier_{variant}.raw.glb")
    final = os.path.join(out_dir, f"courier_{variant}.glb")
    bpy.ops.export_scene.gltf(
        filepath=raw, export_format="GLB", use_selection=True, export_apply=False, export_yup=True,
        export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=True,
        export_skins=True, export_morph=True, export_image_format="WEBP", export_image_quality=82,
        export_materials="EXPORT", export_texcoords=True, export_normals=True, export_tangents=False,
        export_vertex_color="MATERIAL", export_all_vertex_colors=False, export_extras=False,
    )
    mid = raw.replace(".raw.", ".mid.")
    _gt("resample", raw, mid)
    _gt("meshopt", mid, final, "--level", "medium")
    for p in (raw, mid):
        os.remove(p)
    size = os.path.getsize(final)
    _write_clips(out_dir, variant, clips, {
        "file": os.path.basename(final), "bytes": size, "tris": mods.tri_count([body]),
        "wing_tris": mods.tri_count([wing]), "phone_tris": mods.tri_count([phone]),
    })
    print(f"[courier] {final}: {size / 1e6:.2f} MB")
    return final


def _write_clips(out_dir, variant, clips, info):
    path = os.path.join(out_dir, "clips.json")
    data = {}
    if os.path.exists(path):
        with open(path) as f:
            data = json.load(f)
    data["version"] = 1
    data["note"] = ("In-place loops, 30 fps. stride_m = metres travelled per full cycle (two steps); "
                    "speed_mps = stride_m / duration. turn_lean leans to the character's left; mirror for right turns.")
    existing = data.get("clips", {})
    existing.update(clips)
    data["clips"] = existing
    data.setdefault("variants", {})[variant] = info
    with open(path, "w") as f:
        json.dump(data, f, indent=2, sort_keys=True)
        f.write("\n")


def _pose(arm, clip, frame):
    arm.animation_data.action = bpy.data.actions[clip]
    bpy.context.scene.frame_set(frame)


def previews(arm, wing, variant, samples, out, root):
    cam = render.setup(samples=samples, res=(900, 1000))
    name = lambda v: os.path.join(out, f"char-{variant}-{v}.png")
    wing.hide_render = True
    _pose(arm, "idle", 0)
    for view, az in (("front", -18), ("back", 162), ("3q", 42)):
        render.aim(cam, az)
        render.shot(name(view))
    wing.hide_render = False
    _pose(arm, "glide", 12)
    # Scarf transforms into wings during glide: collapse scarf tail when wings are out!
    sb = arm.pose.bones.get("scarf.01")
    if sb:
        sb.scale = (0.001, 0.001, 0.001)
        bpy.context.view_layer.update()
    render.aim(cam, -22, dist=5.0, height=1.2, target=Vector((0, 0, 0.95)))
    render.shot(name("glide"))
    if sb:
        sb.scale = (1.0, 1.0, 1.0)
        bpy.context.view_layer.update()
    wing.hide_render = True
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = 420, 560
    frames = []
    for i, f in enumerate((0, 3, 6, 9, 12, 15)):
        _pose(arm, "run", f)
        render.aim(cam, 90, dist=4.4, height=0.95, target=Vector((0, 0, 0.78)))
        p = os.path.join(out, f".run{i}.png")
        render.shot(p)
        frames.append(p)
    render.strip(frames, name("run"))
    ref = os.path.join(root, "docs", "ref", f"char-{variant}-sheet.png")
    render.compare(ref, [name("front"), name("back"), name("glide")], name("compare"))
