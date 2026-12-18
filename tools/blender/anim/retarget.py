"""Deterministic headless bpy quaternion-delta retargeting from CC0 UAL rigs to CourierRig.

Usage (imported by build_courier.py or preview_stage1.py):
    from anim import retarget
    meta = retarget.retarget_clips(tgt_arm, clip_names=["run", "jump_start", "air", "land"])
"""
import json
import math
import os
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
ANIM_SRC_DIR = os.path.join(ROOT, "art-src", "anim")
BONEMAP_PATH = os.path.join(HERE, "bonemap.json")

FPS = 30
# Sole thickness below ball/toe bone head on CourierRig (shoe sole touches z=0 at rest)
SOLE_Z_REST = 0.024


def load_bonemap(path=BONEMAP_PATH):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _import_source(glb_filename):
    """Import a UAL GLB into a temporary collection at 30 fps and return (armature, objects, actions)."""
    sc = bpy.context.scene
    prev_fps = sc.render.fps
    sc.render.fps = FPS
    before_objs = set(bpy.data.objects)
    before_acts = set(bpy.data.actions)
    path = os.path.join(ANIM_SRC_DIR, glb_filename)
    if not os.path.exists(path):
        raise FileNotFoundError(f"Missing CC0 animation source: {path}")
    bpy.ops.import_scene.gltf(filepath=path)
    new_objs = [o for o in bpy.data.objects if o not in before_objs]
    new_acts = [a for a in bpy.data.actions if a not in before_acts]
    arms = [o for o in new_objs if o.type == "ARMATURE"]
    if not arms:
        raise RuntimeError(f"No armature found in {path}")
    src_arm = arms[0]
    # Hide source meshes from renders (never hide_viewport on src_arm or depsgraph skips evaluating it!)
    for o in new_objs:
        o.hide_render = True
        if o.type != "ARMATURE":
            o.hide_viewport = True
    sc.render.fps = prev_fps
    return src_arm, new_objs, new_acts


def _cleanup_source(objs, acts):
    for o in objs:
        data = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        if data and data.users == 0:
            if isinstance(data, bpy.types.Mesh):
                bpy.data.meshes.remove(data)
            elif isinstance(data, bpy.types.Armature):
                bpy.data.armatures.remove(data)
    for a in acts:
        if a.users == 0:
            bpy.data.actions.remove(a)


def _bone_world_rest_rot(arm, bone_name):
    """3x3 world-space rotation matrix of a bone in rest pose."""
    b = arm.data.bones[bone_name]
    return (arm.matrix_world.to_3x3() @ b.matrix_local.to_3x3()).normalized()


def _bone_world_rest_dir(arm, bone_name):
    b = arm.data.bones[bone_name]
    h = arm.matrix_world @ b.head_local
    t = arm.matrix_world @ b.tail_local
    return (t - h).normalized()


def _bone_world_pose_rot(arm, bone_name):
    pb = arm.pose.bones[bone_name]
    return (arm.matrix_world.to_3x3() @ pb.matrix.to_3x3()).normalized()


def _topo_sort_bones(arm, bone_names):
    """Sort target bone names from root to leaves so parents are always updated before children."""
    name_set = set(bone_names)
    depth_cache = {}

    def depth(n):
        if n in depth_cache:
            return depth_cache[n]
        b = arm.data.bones.get(n)
        d = 0
        while b and b.parent:
            d += 1
            b = b.parent
        depth_cache[n] = d
        return d

    return sorted([n for n in bone_names if n in arm.data.bones], key=depth)


def _compute_leg_ratio(src_arm, tgt_arm):
    """Ratio of target leg length to source leg length for scaling hips translation."""
    s_hip = (src_arm.matrix_world @ src_arm.data.bones["thigh_l"].head_local).z
    s_ball = (src_arm.matrix_world @ src_arm.data.bones["ball_l"].head_local).z
    t_hip = (tgt_arm.matrix_world @ tgt_arm.data.bones["thigh_L"].head_local).z
    t_ball = (tgt_arm.matrix_world @ tgt_arm.data.bones["toe_L"].head_local).z
    return (t_hip - t_ball) / max(s_hip - s_ball, 1e-4)


def _secondary_pose(tgt_arm, style, t_norm, hips_dz):
    """Procedural follow-through for scarf, backpack, satchel, and hair buns (negative X lifts scarf tail back)."""
    out = {}
    tau = math.tau
    if style == "run":
        lift, swing, k, bounce = -40.0, 15.0, 2.0, 1.9
    elif style == "jog":
        lift, swing, k, bounce = -24.0, 10.0, 2.0, 1.3
    elif style == "idle":
        lift, swing, k, bounce = -4.0, 3.0, 1.0, 0.3
    elif style == "toss":
        lift, swing, k, bounce = -18.0 * math.sin(t_norm * math.pi) - 6.0, 8.0, 1.0, 1.1
    elif style == "jump":
        lift, swing, k, bounce = -20.0 - 22.0 * t_norm, 9.0, 1.0, 1.2
    elif style == "air":
        lift, swing, k, bounce = -44.0, 12.0, 1.0, 0.8
    elif style == "land":
        lift, swing, k, bounce = -12.0 - 18.0 * (1.0 - t_norm), 7.0, 1.0, 1.4
    elif style == "walk_phone":
        lift, swing, k, bounce = -5.0, 4.0, 2.0, 0.5
    else:
        return out

    for i in range(5):
        w = math.sin(tau * (k * t_norm) - i * 0.9)
        v = math.cos(tau * (k * t_norm) - i * 1.1)
        rx = lift * (1.0 if i == 0 else 0.35) + swing * w
        ry = swing * 0.4 * v
        rz = swing * 0.6 * v
        out[f"scarf_{i + 1:02d}"] = Quaternion(Euler((math.radians(rx), math.radians(ry), math.radians(rz)), "XYZ"))

    out["pack"] = Quaternion(Euler((math.radians(1.8 * bounce * math.sin(tau * 2.0 * t_norm - 0.8)), 0.0, 0.0), "XYZ"))
    out["satchel"] = Quaternion(Euler((
        math.radians(6.0 * bounce * math.sin(tau * k * t_norm - 0.6)),
        0.0,
        math.radians(5.0 * bounce * math.sin(tau * k * t_norm)),
    ), "XYZ"))
    for s in ("L", "R"):
        ph = 0.4 if s == "L" else 0.0
        out[f"bun_{s}"] = Quaternion(Euler((0.0, 0.0, math.radians(3.5 * bounce * math.sin(tau * 2.0 * t_norm + ph))), "XYZ"))
    return out


def _apply_local_rot(pb, q, prev_state):
    """Apply quaternion rotation to pose bone respecting its rotation_mode with continuity."""
    if pb.rotation_mode == "QUATERNION":
        if pb.name in prev_state:
            q = q.copy()
            q.make_compatible(prev_state[pb.name])
        pb.rotation_quaternion = q
        prev_state[pb.name] = q.copy()
    else:
        prev_e = prev_state.get(pb.name)
        e = q.to_euler(pb.rotation_mode, prev_e) if prev_e is not None else q.to_euler(pb.rotation_mode)
        pb.rotation_euler = e
        prev_state[pb.name] = e.copy()


def _key_rot(pb, frame):
    if pb.rotation_mode == "QUATERNION":
        pb.keyframe_insert("rotation_quaternion", frame=frame)
    else:
        pb.keyframe_insert("rotation_euler", frame=frame)


def _lowest_foot_z(tgt_arm):
    """World-space minimum Z across both feet (ankle, ball/toe head, toe tail)."""
    zs = []
    for side in ("L", "R"):
        for bn in (f"foot_{side}", f"toe_{side}"):
            pb = tgt_arm.pose.bones.get(bn)
            if pb:
                zs.append((tgt_arm.matrix_world @ pb.head).z)
                zs.append((tgt_arm.matrix_world @ pb.tail).z)
    return min(zs) if zs else SOLE_Z_REST


def _bind_action(arm, act):
    """Bind an action to an armature safely in Blender 5.x (disable NLA, assign slot)."""
    arm.animation_data_create()
    arm.animation_data.use_nla = False
    arm.animation_data.action = act
    if act is not None and hasattr(arm.animation_data, "action_slot") and hasattr(act, "slots") and len(act.slots) > 0:
        arm.animation_data.action_slot = act.slots[0]


def _measure_gait(tgt_arm, action_name, frames):
    """Measure stride_m, speed_mps, contact_frames, and foot_slide_pct from baked keyframes."""
    sc = bpy.context.scene
    _bind_action(tgt_arm, bpy.data.actions[action_name])
    foot_pos = {"L": [], "R": []}
    for f in range(frames + 1):
        sc.frame_set(f)
        bpy.context.view_layer.update()
        for side in ("L", "R"):
            pb = tgt_arm.pose.bones[f"toe_{side}"]
            p = tgt_arm.matrix_world @ pb.head
            foot_pos[side].append((p.y, p.z))

    dt = 1.0 / FPS
    stance_speeds = []
    contacts = {}
    slide_devs = []

    for side in ("L", "R"):
        pts = foot_pos[side]
        min_z = min(z for _, z in pts[:-1])
        # Stance frames: foot within 7.5 cm of its lowest Z in the cycle (handles fast sprint flight phases)
        stance = [f for f in range(frames) if pts[f][1] <= min_z + 0.075]
        contacts[side] = min(stance, key=lambda f: pts[f][1]) if stance else 0
        # Collect backward (+Y) velocity between consecutive stance frames
        segs = []
        for f in stance:
            if (f + 1) % frames in stance or (f + 1 == frames and 0 in stance):
                dy = pts[f + 1][0] - pts[f][0]
                if dy > 0.0:
                    segs.append(dy / dt)
        if not segs and stance:
            cf = contacts[side]
            dy = pts[(cf + 1) % frames][0] - pts[(cf - 1) % frames][0]
            if dy > 0.0:
                segs.append(dy / (2.0 * dt))
        stance_speeds.extend(segs)

    avg_speed = sum(stance_speeds) / max(len(stance_speeds), 1)
    duration = frames / FPS
    stride_m = avg_speed * duration

    # Compute foot slide %: max deviation of stance speed from avg_speed during stance
    for side in ("L", "R"):
        pts = foot_pos[side]
        min_z = min(z for _, z in pts[:-1])
        stance = [f for f in range(frames) if pts[f][1] <= min_z + 0.075]
        cum_err = 0.0
        for f in stance:
            if (f + 1) % frames in stance or (f + 1 == frames and 0 in stance):
                dy = pts[f + 1][0] - pts[f][0]
                if dy > 0.0:
                    cum_err += abs(dy - avg_speed * dt)
        slide_devs.append(cum_err)

    max_slide_m = max(slide_devs) if slide_devs else 0.0
    slide_pct = (max_slide_m / max(stride_m * 0.5, 1e-4)) * 100.0
    return {
        "stride_m": round(stride_m, 4),
        "speed_mps": round(avg_speed, 3),
        "contact_frames": contacts,
        "foot_slide_pct": round(slide_pct, 2),
    }


def retarget_clips(tgt_arm, clip_names=None, bonemap_path=BONEMAP_PATH):
    """Retarget configured clips onto tgt_arm. Returns metadata dict keyed by clip name."""
    cfg = load_bonemap(bonemap_path)
    clips_cfg = cfg["clips"]
    if clip_names is None:
        clip_names = list(clips_cfg.keys())

    # Group requested clips by source GLB file so each GLB is imported only once
    by_src = {}
    for cname in clip_names:
        c = clips_cfg[cname]
        by_src.setdefault(c["source_file"], []).append(cname)

    bone_entries = cfg["bones"]
    tgt_to_entry = {e["target"]: e for e in bone_entries}
    ordered_targets = _topo_sort_bones(tgt_arm, list(tgt_to_entry.keys()))

    sc = bpy.context.scene
    sc.render.fps = FPS
    tgt_arm.animation_data_create()

    # Precompute target rest rotations
    tgt_rest_rot = {tn: _bone_world_rest_rot(tgt_arm, tn) for tn in ordered_targets}
    tgt_hips_rest_pos = tgt_arm.matrix_world @ tgt_arm.data.bones["hips"].head_local
    tgt_hips_parent = tgt_arm.data.bones["hips"].parent
    tgt_hips_local_mat = tgt_arm.data.bones["hips"].matrix_local.to_3x3()

    results = {}

    for src_file, cnames in by_src.items():
        src_arm, src_objs, src_acts = _import_source(src_file)
        try:
            leg_ratio = _compute_leg_ratio(src_arm, tgt_arm)
            src_rest_rot = {}
            align_rot = {}
            for tn in ordered_targets:
                e = tgt_to_entry[tn]
                sn = e["source"]
                src_rest_rot[tn] = _bone_world_rest_rot(src_arm, sn)
                if e.get("align_rest", False):
                    t_dir = _bone_world_rest_dir(tgt_arm, tn)
                    s_dir = _bone_world_rest_dir(src_arm, sn)
                    align_rot[tn] = t_dir.rotation_difference(s_dir).to_matrix()
                else:
                    align_rot[tn] = Matrix.Identity(3)

            src_hips_name = cfg["hips"]["source"]
            src_hips_rest_pos = src_arm.matrix_world @ src_arm.data.bones[src_hips_name].head_local

            for cname in cnames:
                c = clips_cfg[cname]
                src_act = bpy.data.actions.get(c["source_action"])
                if src_act is None:
                    raise KeyError(f"Action '{c['source_action']}' not found in {src_file}")

                _bind_action(src_arm, src_act)
                f0_raw, f1_raw = src_act.frame_range
                if c.get("src_range"):
                    sf0, sf1 = float(c["src_range"][0]), float(c["src_range"][1])
                else:
                    sf0, sf1 = float(f0_raw), float(f1_raw)

                out_frames = int(c["out_frames"])
                cycles = int(c.get("cycles", 1))
                loop = bool(c["loop"])
                arm_out_rad = math.radians(float(c.get("arm_out_deg", 0.0)))
                lean_extra_rad = math.radians(float(c.get("lean_extra_deg", 0.0)))
                lean_side_rad = math.radians(float(c.get("lean_side_deg", 0.0)))
                head_pitch_rad = math.radians(float(c.get("head_pitch_deg", 0.0)))
                punch = float(c.get("punch", 1.0))
                hips_z_offset = float(c.get("hips_z_offset", 0.0))

                # Remove existing action with same name if present
                old_act = bpy.data.actions.get(cname)
                if old_act is not None:
                    bpy.data.actions.remove(old_act)

                act = bpy.data.actions.new(cname)
                act.use_fake_user = True
                _bind_action(tgt_arm, act)

                # Reset all target pose bones to rest first
                for pb in tgt_arm.pose.bones:
                    pb.location = (0.0, 0.0, 0.0)
                    pb.scale = (1.0, 1.0, 1.0)
                    if pb.rotation_mode == "QUATERNION":
                        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
                    else:
                        pb.rotation_euler = Euler((0, 0, 0), pb.rotation_mode)

                # Pass 1: sample source frames, compute target rotations and raw hips translation
                frame_data = []
                for f in range(out_frames + 1):
                    if loop and f == out_frames:
                        t_norm = 0.0
                    else:
                        t_norm = f / max(out_frames, 1)
                    src_t = (t_norm * cycles) % 1.0 if loop else t_norm
                    src_f = sf0 + src_t * (sf1 - sf0)
                    sc.frame_set(int(math.floor(src_f)), subframe=src_f - math.floor(src_f))
                    bpy.context.view_layer.update()

                    # Hips world delta
                    src_p = src_arm.matrix_world @ src_arm.pose.bones[src_hips_name].head
                    dp = (src_p - src_hips_rest_pos) * leg_ratio
                    # Keep in-place: zero horizontal drift on looping clips (keep tiny sway on X)
                    dp_world = Vector((dp.x * 0.5, 0.0 if loop else dp.y * 0.35, dp.z + hips_z_offset))

                    # Desired world rotations for each mapped bone
                    desired_world = {}
                    for tn in ordered_targets:
                        e = tgt_to_entry[tn]
                        sn = e["source"]
                        w = float(e.get("weight", 1.0))
                        r_pose = _bone_world_pose_rot(src_arm, sn)
                        delta = r_pose @ src_rest_rot[tn].inverted()
                        # Optional punch amplification on upper body & arms for crisp athletic drive
                        eff_w = w * (punch if (punch > 1.0 and tn in ("chest", "upper_arm_L", "upper_arm_R", "thigh_L", "thigh_R")) else 1.0)
                        if abs(eff_w - 1.0) > 1e-3:
                            dq = delta.to_quaternion()
                            axis, angle = dq.to_axis_angle()
                            delta = Quaternion(axis, angle * eff_w).to_matrix()
                        r_des = delta @ align_rot[tn] @ tgt_rest_rot[tn]

                        # Optional extra outward arm clearance around world -Y axis (forward)
                        if arm_out_rad != 0.0 and tn in ("upper_arm_L", "upper_arm_R"):
                            sign = -1.0 if tn.endswith("_L") else 1.0
                            r_out = Matrix.Rotation(sign * arm_out_rad, 3, "Y")
                            r_des = r_out @ r_des

                        # Optional extra forward lean on spine/chest around world +X axis
                        if lean_extra_rad != 0.0 and tn in ("spine", "chest"):
                            r_lean = Matrix.Rotation(-lean_extra_rad * 0.5, 3, "X")
                            r_des = r_lean @ r_des

                        # Optional side bank lean for turn_lean around world -Y axis
                        if lean_side_rad != 0.0 and tn in ("hips", "spine"):
                            r_side = Matrix.Rotation(lean_side_rad * 0.5, 3, "Y")
                            r_des = r_side @ r_des

                        # Optional head look-ahead pitch up around world +X axis
                        if head_pitch_rad != 0.0 and tn == "head":
                            r_head = Matrix.Rotation(head_pitch_rad, 3, "X")
                            r_des = r_head @ r_des

                        desired_world[tn] = r_des

                    frame_data.append((f, t_norm, dp_world, desired_world))

                # Pass 2: evaluate target poses & optionally compute ground clamp offset
                z_corr_per_frame = [0.0] * len(frame_data)
                prev_state = {}

                # First apply poses to measure lowest foot Z per frame
                foot_mins = []
                for idx, (f, t_norm, dp_world, desired_world) in enumerate(frame_data):
                    # Convert dp_world to hips local space
                    hips_pb = tgt_arm.pose.bones["hips"]
                    hips_pb.location = tgt_hips_local_mat.inverted() @ dp_world

                    pose_world_rot = {}
                    for tn in ordered_targets:
                        pb = tgt_arm.pose.bones[tn]
                        r_des = desired_world[tn]
                        par = pb.parent
                        if par and par.name in pose_world_rot:
                            r_par_delta = pose_world_rot[par.name] @ tgt_rest_rot[par.name].inverted()
                        else:
                            r_par_delta = Matrix.Identity(3)
                        r_local = tgt_rest_rot[tn].inverted() @ r_par_delta.inverted() @ r_des
                        _apply_local_rot(pb, r_local.to_quaternion(), prev_state)
                        pose_world_rot[tn] = r_des

                    bpy.context.view_layer.update()
                    foot_mins.append(_lowest_foot_z(tgt_arm))

                if c.get("ground_clamp", False):
                    # Shift entire clip vertically by a constant so the lowest ground-contact foot sits at SOLE_Z_REST
                    # (preserves natural vertical bounce without flattening flight phase!)
                    min_foot_cycle = min(foot_mins)
                    const_dz = SOLE_Z_REST - min_foot_cycle
                    # Also gently lift any individual frame that dips below SOLE_Z_REST - 0.004
                    for idx, fz in enumerate(foot_mins):
                        adj = const_dz
                        if fz + adj < SOLE_Z_REST - 0.004:
                            adj = SOLE_Z_REST - fz
                        z_corr_per_frame[idx] = adj
                elif c.get("ground_clamp_start_only", False):
                    # Ground-align based on frame 0 (crouch before jump takeoff)
                    const_dz = SOLE_Z_REST - foot_mins[0]
                    for idx in range(len(foot_mins)):
                        z_corr_per_frame[idx] = const_dz

                # Pass 3: write keyframes cleanly with continuity
                prev_state = {}
                for idx, (f, t_norm, dp_world, desired_world) in enumerate(frame_data):
                    dp_adj = dp_world + Vector((0.0, 0.0, z_corr_per_frame[idx]))
                    hips_pb = tgt_arm.pose.bones["hips"]
                    hips_pb.location = tgt_hips_local_mat.inverted() @ dp_adj
                    hips_pb.keyframe_insert("location", frame=f)

                    pose_world_rot = {}
                    for tn in ordered_targets:
                        pb = tgt_arm.pose.bones[tn]
                        r_des = desired_world[tn]
                        par = pb.parent
                        if par and par.name in pose_world_rot:
                            r_par_delta = pose_world_rot[par.name] @ tgt_rest_rot[par.name].inverted()
                        else:
                            r_par_delta = Matrix.Identity(3)
                        r_local = tgt_rest_rot[tn].inverted() @ r_par_delta.inverted() @ r_des
                        _apply_local_rot(pb, r_local.to_quaternion(), prev_state)
                        _key_rot(pb, f)
                        pose_world_rot[tn] = r_des

                    # Secondary procedural follow-through
                    sec = _secondary_pose(tgt_arm, c.get("scarf_style", ""), t_norm, dp_adj.z)
                    for sname, sq in sec.items():
                        spb = tgt_arm.pose.bones.get(sname)
                        if spb:
                            _apply_local_rot(spb, sq, prev_state)
                            _key_rot(spb, f)

                act.frame_range = (0, out_frames)
                act.use_frame_range = True

                m = {
                    "frames": out_frames,
                    "fps": FPS,
                    "duration": round(out_frames / FPS, 4),
                    "loop": loop,
                    "source": f"{src_file}:{c['source_action']}",
                }
                if cname in ("run", "jog", "walk", "walk_phone", "turn_lean"):
                    m.update(_measure_gait(tgt_arm, cname, out_frames))
                results[cname] = m
                print(f"[retarget] {cname}: {m}", flush=True)
        finally:
            _cleanup_source(src_objs, src_acts)

    return results
