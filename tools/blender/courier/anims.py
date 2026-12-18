"""Bake key poses into one Blender action per clip and measure gait strides."""
import math
import bpy
from . import anim_poses as P

FPS = 30


def smooth(a):
    return a * a * (3 - 2 * a)


def blend(seq, f):
    """seq: [(frame, (pose, loc))] — smoothstep between neighbouring key poses."""
    for (f0, a), (f1, b) in zip(seq, seq[1:]):
        if f0 <= f <= f1:
            t = smooth((f - f0) / max(f1 - f0, 1e-6))
            return _lerp(a, b, t)
    return seq[-1][1]


def _lerp(a, b, t):
    pose = {}
    for k in set(a[0]) | set(b[0]):
        x, y = a[0].get(k, (0, 0, 0)), b[0].get(k, (0, 0, 0))
        pose[k] = tuple(x[i] + (y[i] - x[i]) * t for i in range(3))
    loc = {}
    for k in set(a[1]) | set(b[1]):
        x, y = a[1].get(k, (0, 0, 0)), b[1].get(k, (0, 0, 0))
        loc[k] = tuple(x[i] + (y[i] - x[i]) * t for i in range(3))
    return pose, loc


def _jump_seq():
    rest = P.idle(0.0)
    return [(0, rest), (5, P.crouch(0.75, 1.0)), (9, P.launch()), (12, P.launch())]


def _land_seq():
    a = P.air(0.0)
    ext = ({k: (v[0] * 0.4, v[1], v[2]) for k, v in a[0].items()}, a[1])
    return [(0, ext), (3, P.crouch(0.9, -0.3)), (8, P.crouch(0.35, -0.1)), (16, P.idle(0.0))]


def _slide_pose(f):
    """0.6s (18f @ 30fps) baseball slide with loop-holdable middle frames [4, 14]."""
    if f <= 4:
        return blend([(0, P.crouch(0.55, 0.5)), (4, P.slide_hold(0.0))], f)
    if f <= 14:
        return P.slide_hold((f - 4) / 10.0)
    return blend([(14, P.slide_hold(1.0)), (18, P.crouch(0.45, 0.2))], f)


# name: (frames, loop, pose_fn(frame) -> (pose, loc))
CLIPS = {
    "idle": (72, True, lambda f: P.idle(f / 72)),
    "walk": (32, True, lambda f: P.gait("walk", f / 32)),
    "jog": (24, True, lambda f: P.gait("jog", f / 24)),
    "run": (18, True, lambda f: P.gait("run", f / 18)),
    "turn_lean": (18, True, lambda f: P.gait("run", f / 18, lean_side=-12.0)),
    "jump_start": (12, False, lambda f: blend(_jump_seq(), f)),
    "air": (24, True, lambda f: P.air(f / 24)),
    "land": (16, False, lambda f: blend(_land_seq(), f)),
    "carry_idle": (72, True, lambda f: P.idle(f / 72, carry=True)),
    "glide": (48, True, lambda f: P.glide(f / 48)),
    "slide": (18, False, _slide_pose),
}
GAIT_CLIPS = ("walk", "jog", "run", "turn_lean")


def apply_pose(arm, pose_loc):
    pose, loc = pose_loc
    pose = {k.replace(".", "_"): v for k, v in pose.items()}
    loc = {k.replace(".", "_"): v for k, v in loc.items()}
    for pb in arm.pose.bones:
        r = pose.get(pb.name, (0, 0, 0))
        pb.rotation_euler = tuple(math.radians(v) for v in r)
        pb.location = loc.get(pb.name, (0, 0, 0))


def key_clip(arm, name):
    frames, loop, fn = CLIPS[name]
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data_create()
    arm.animation_data.action = act
    for f in range(frames + 1):
        apply_pose(arm, fn(f % frames if loop else f))
        for pb in arm.pose.bones:
            pb.keyframe_insert("rotation_euler", frame=f)
            if pb.name == "hips":
                pb.keyframe_insert("location", frame=f)
    act.frame_range = (0, frames)
    act.use_frame_range = True
    return act


def stride(arm, name):
    sc = bpy.context.scene
    arm.animation_data.action = bpy.data.actions[name]
    sc.frame_set(0)
    bpy.context.view_layer.update()
    yl = arm.pose.bones["foot_L"].head.y
    yr = arm.pose.bones["foot_R"].head.y
    return round(2 * abs(yl - yr), 4)


def build_all(arm, variant):
    from anim import retarget

    meta = {}
    # Procedural clips kept unchanged (custom parcel/wings/slide/walk)
    kept = ("walk", "carry_idle", "glide", "slide")
    for name in kept:
        key_clip(arm, name)
        frames, loop, _ = CLIPS[name]
        m = {"frames": frames, "fps": FPS, "duration": round(frames / FPS, 4), "loop": loop}
        if name in GAIT_CLIPS:
            s = stride(arm, name)
            m["stride_m"] = s
            m["speed_mps"] = round(s / (frames / FPS), 3)
            m["contact_frames"] = {"L": 0, "R": frames // 2}
        if name == "slide":
            m["hold_frames"] = [4, 14]
        meta[name] = m

    # Retargeted CC0 UAL 1 & 2 clips (run, turn_lean, jog, idle, jump_start, air, land, toss, stumble, fall, cheer, walk_phone)
    retargeted = retarget.retarget_clips(arm)
    meta.update(retargeted)

    # Layer walk_phone arm/head/thumb pose and build pose_evan / pose_navy
    from . import menu_clips
    menu_clips.build_menu_clips(arm, variant, meta)

    retarget._bind_action(arm, bpy.data.actions["idle"])
    bpy.context.scene.frame_set(0)
    return meta
