"""Menu & character-select clips (walk_phone, pose_evan, pose_navy) built in bpy."""
import math
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector
from anim import retarget

FPS = 30
SOLE_Z_REST = retarget.SOLE_Z_REST


def _smoothstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


def _pose_world_rot(arm, bone_name):
    pb = arm.pose.bones[bone_name]
    return (arm.matrix_world.to_3x3() @ pb.matrix.to_3x3()).normalized()


def _rest_world_rot(arm, bone_name):
    b = arm.data.bones[bone_name]
    return (arm.matrix_world.to_3x3() @ b.matrix_local.to_3x3()).normalized()


def _set_bone_world_rot(arm, bone_name, r_des, rest_rots):
    """Set pose bone rotation_euler so its world rotation equals r_des."""
    pb = arm.pose.bones[bone_name]
    par = pb.parent
    if par and par.name in rest_rots:
        r_par_pose = _pose_world_rot(arm, par.name)
        r_par_delta = r_par_pose @ rest_rots[par.name].inverted()
    else:
        r_par_delta = Matrix.Identity(3)
    r_local = rest_rots[bone_name].inverted() @ r_par_delta.inverted() @ r_des
    e = r_local.to_euler(pb.rotation_mode if pb.rotation_mode != "QUATERNION" else "XYZ")
    if pb.rotation_mode == "QUATERNION":
        pb.rotation_quaternion = r_local.to_quaternion()
    else:
        pb.rotation_euler = e


def _solve_two_bone_ik(arm, upper_name, lower_name, target_wrist, pole_hint, rest_rots, roll_twist_deg=0.0):
    """Analytical 2-bone IK in world space, preserving minimal twist."""
    pb_u = arm.pose.bones[upper_name]
    pb_l = arm.pose.bones[lower_name]
    S = arm.matrix_world @ pb_u.head
    L1 = pb_u.bone.length
    L2 = pb_l.bone.length

    v = target_wrist - S
    d = max(abs(L1 - L2) + 0.004, min(v.length, (L1 + L2) - 0.004))
    dir_sw = v.normalized()

    cos_a = max(-1.0, min(1.0, (L1 * L1 + d * d - L2 * L2) / (2.0 * L1 * d)))
    sin_a = math.sqrt(max(0.0, 1.0 - cos_a * cos_a))

    bend_raw = (pole_hint - S) - dir_sw * (pole_hint - S).dot(dir_sw)
    bend_dir = bend_raw.normalized() if bend_raw.length > 1e-5 else Vector((0.0, 1.0, 0.0))

    E = S + dir_sw * (L1 * cos_a) + bend_dir * (L1 * sin_a)
    u_dir = (E - S).normalized()
    f_dir = (target_wrist - E).normalized()

    # Minimal-twist swing from rest direction to target direction for upper arm
    u_rest_dir = (rest_rots[upper_name] @ Vector((0.0, 1.0, 0.0))).normalized()
    q_u = u_rest_dir.rotation_difference(u_dir)
    if abs(roll_twist_deg) > 1e-4:
        q_u = Quaternion(u_dir, math.radians(roll_twist_deg)) @ q_u
    r_u = q_u.to_matrix() @ rest_rots[upper_name]
    _set_bone_world_rot(arm, upper_name, r_u, rest_rots)
    bpy.context.view_layer.update()

    # Forearm: minimal-twist swing from its rest direction, then align Z gently toward elbow crease
    f_rest_dir = (rest_rots[lower_name] @ Vector((0.0, 1.0, 0.0))).normalized()
    q_f = f_rest_dir.rotation_difference(f_dir)
    r_f = q_f.to_matrix() @ rest_rots[lower_name]
    _set_bone_world_rot(arm, lower_name, r_f, rest_rots)
    bpy.context.view_layer.update()
    return E


def _aim_bone_mat(dir_y, z_hint):
    """Build 3x3 world matrix with +Y = dir_y and +Z aligned near z_hint."""
    y = dir_y.normalized()
    z = (z_hint - y * z_hint.dot(y))
    z = z.normalized() if z.length > 1e-5 else Vector((0.0, -1.0, 0.0))
    x = y.cross(z).normalized()
    z = x.cross(y).normalized()
    return Matrix((x, y, z)).transposed()


def _hand_r_phone_basis(arm):
    """Orthonormal basis in world space for hand_R rest pose matching PROP_PHONE."""
    from .skeleton import joints
    wr, tip = joints()["hand.R"]
    d = (tip - wr).normalized()
    inward = Vector((0.82, -0.57, 0.0)).normalized()
    fwd = (d.cross(inward).normalized()) * (-1.0)
    z_ax = inward
    y_ax = (fwd - z_ax * fwd.dot(z_ax)).normalized()
    x_ax = y_ax.cross(z_ax).normalized()
    return Matrix((x_ax, y_ax, z_ax)).transposed()


def _key_all_bones(arm, frame):
    for pb in arm.pose.bones:
        retarget._key_rot(pb, frame)
        if pb.name == "hips":
            pb.keyframe_insert("location", frame=frame)


def _reset_pose(arm):
    for pb in arm.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
        if pb.rotation_mode == "QUATERNION":
            pb.rotation_quaternion = Quaternion((1.0, 0.0, 0.0, 0.0))
        else:
            pb.rotation_euler = Euler((0.0, 0.0, 0.0), pb.rotation_mode)


def _ground_clamp_action(arm, act, frames):
    """Shift hips Z across the whole action so the lowest foot rests at SOLE_Z_REST."""
    sc = bpy.context.scene
    retarget._bind_action(arm, act)
    foot_mins = []
    hips_locs = []
    for f in range(frames + 1):
        sc.frame_set(f)
        bpy.context.view_layer.update()
        foot_mins.append(retarget._lowest_foot_z(arm))
        hips_locs.append(arm.pose.bones["hips"].location.copy())

    min_cycle = min(foot_mins)
    const_dz = SOLE_Z_REST - min_cycle
    hips_local_mat = arm.data.bones["hips"].matrix_local.to_3x3()
    hips_pb = arm.pose.bones["hips"]
    for f in range(frames + 1):
        adj = const_dz
        if foot_mins[f] + adj < SOLE_Z_REST - 0.003:
            adj = SOLE_Z_REST - foot_mins[f]
        delta_local = hips_local_mat.inverted() @ Vector((0.0, 0.0, adj))
        hips_pb.location = hips_locs[f] + delta_local
        hips_pb.keyframe_insert("location", frame=f)


def _aim_y_with_z(dir_y, z_hint):
    """Build 3x3 world matrix with +Y along dir_y and +Z aligned near z_hint (zero twist)."""
    y = dir_y.normalized()
    z = z_hint - y * z_hint.dot(y)
    z = z.normalized() if z.length > 1e-5 else Vector((0.0, -1.0, 0.0))
    x = y.cross(z).normalized()
    z = x.cross(y).normalized()
    return Matrix((x, y, z)).transposed()


def _pose_walk_phone_left_arm(arm, rest_rots, t, side_deg=14.5, swing_deg=12.0, elb_base=11.0, elb_sw=4.0):
    """Relaxed straight-hanging left arm, close outside the coat, gentle +/-12 deg walk swing, zero wrist twist."""
    # Walk_Loop has 2 cycles in 72 frames; -cos peaks -1 at f=0 (left leg forward -> left arm swings back)
    sw = -math.cos(math.tau * 2.0 * t)
    pitch = math.radians(swing_deg * sw)
    abduct = math.radians(side_deg)

    # Keep left shoulder riding smoothly with the chest (prevents strap pinch / awkward flare)
    r_chest_delta = _pose_world_rot(arm, "chest") @ rest_rots["chest"].inverted()
    _set_bone_world_rot(arm, "shoulder_L", r_chest_delta @ rest_rots["shoulder_L"], rest_rots)
    bpy.context.view_layer.update()

    # Upper arm: straight down (-Z), angled outward (+X) by side_deg, swinging fwd/back (-Y/+Y) by pitch
    u_dir = (Matrix.Rotation(-pitch, 3, "X") @ Matrix.Rotation(-abduct, 3, "Y") @ Vector((0.0, 0.0, -1.0))).normalized()
    fwd_u = (Matrix.Rotation(-pitch, 3, "X") @ Vector((0.0, -1.0, 0.0))).normalized()
    _set_bone_world_rot(arm, "upper_arm_L", _aim_y_with_z(u_dir, fwd_u), rest_rots)
    bpy.context.view_layer.update()

    # Forearm: gentle 11..15 deg forward elbow bend, aligned to the same plane (no sideways flare, no twist)
    elb = math.radians(elb_base + elb_sw * 0.5 * (sw + 1.0))
    f_dir = (Matrix.Rotation(-pitch - elb, 3, "X") @ Matrix.Rotation(-abduct, 3, "Y") @ Vector((0.0, 0.0, -1.0))).normalized()
    fwd_f = (Matrix.Rotation(-pitch - elb, 3, "X") @ Vector((0.0, -1.0, 0.0))).normalized()
    r_f = _aim_y_with_z(f_dir, fwd_f)
    _set_bone_world_rot(arm, "forearm_L", r_f, rest_rots)
    bpy.context.view_layer.update()

    # Hand follows forearm directly (zero wrist twist; fingers already sculpted loosely curled inward)
    _set_bone_world_rot(arm, "hand_L", r_f, rest_rots)
    bpy.context.view_layer.update()


def layer_walk_phone(arm, meta, variant="female"):
    """Layer right-hand phone hold, thumb tap, look-down head, and relaxed left arm onto walk_phone."""
    act = bpy.data.actions["walk_phone"]
    frames = int(meta["walk_phone"]["frames"])
    sc = bpy.context.scene
    retarget._bind_action(arm, act)
    side_deg = 14.5 if variant == "female" else 16.0

    rest_rots = {pb.name: _rest_world_rot(arm, pb.name) for pb in arm.pose.bones}
    hand_r_rest_basis = _hand_r_phone_basis(arm)
    r_hand_r_rest = rest_rots["hand_R"]

    # Pre-read chest height across frames so phone target stays locked to the torso bob
    samples = []
    for f in range(frames + 1):
        sc.frame_set(f)
        bpy.context.view_layer.update()
        samples.append({
            "chest_z": (arm.matrix_world @ arm.pose.bones["chest"].head).z,
        })

    for f in range(frames + 1):
        t = 0.0 if f == frames else f / frames
        sc.frame_set(f)
        bpy.context.view_layer.update()
        s = samples[f]

        # 1. Relaxed straight-hanging left arm close outside coat (14.5/16 deg out for zero hem clip, 11..15 deg elbow, +/-12 deg swing)
        _pose_walk_phone_left_arm(arm, rest_rots, t, side_deg=side_deg)

        # 2. Thumb tap pulse twice per 2.4 s loop (t = 0.24 and t = 0.68)
        tap1 = math.exp(-((t - 0.24) / 0.042) ** 2)
        tap2 = math.exp(-((t - 0.68) / 0.042) ** 2)
        tap = min(1.0, tap1 + tap2)

        # 3. Head & neck: look down toward the phone at chest height, slight right glance + tap micro-nod
        pitch_n = math.radians(7.0 + 0.8 * tap)
        yaw_n = math.radians(-3.0)
        r_neck = Matrix.Rotation(yaw_n, 3, "Z") @ Matrix.Rotation(pitch_n, 3, "X") @ rest_rots["neck"]
        _set_bone_world_rot(arm, "neck", r_neck, rest_rots)
        bpy.context.view_layer.update()

        pitch_h = math.radians(15.0 + 1.5 * tap)
        yaw_h = math.radians(-5.0)
        r_head = Matrix.Rotation(yaw_h, 3, "Z") @ Matrix.Rotation(pitch_h, 3, "X") @ rest_rots["head"]
        _set_bone_world_rot(arm, "head", r_head, rest_rots)
        bpy.context.view_layer.update()

        # 4. Right shoulder slight forward protraction + 2-bone IK to hold phone at chest height
        r_sh_r = Matrix.Rotation(math.radians(8.0), 3, "Z") @ Matrix.Rotation(math.radians(-4.0), 3, "Y") @ rest_rots["shoulder_R"]
        _set_bone_world_rot(arm, "shoulder_R", r_sh_r, rest_rots)
        bpy.context.view_layer.update()

        bob = 0.006 * math.sin(math.tau * 2.0 * t)
        wrist_target = Vector((-0.125, -0.285, s["chest_z"] - 0.015 + bob - 0.004 * tap))
        elbow_pole = Vector((-0.28, -0.02, 0.80))
        _solve_two_bone_ik(arm, "upper_arm_R", "forearm_R", wrist_target, elbow_pole, rest_rots, roll_twist_deg=-15.0)

        # 5. Orient hand_R so PROP_PHONE screen faces smoothly up/back toward eyes
        eye_pos = (arm.matrix_world @ arm.pose.bones["head"].head) + Vector((0.0, -0.06, 0.12))
        scr_normal = (eye_pos - wrist_target).normalized()
        scr_normal = (scr_normal * 0.72 + Vector((0.08, 0.56, 0.36))).normalized()
        scr_normal = (Matrix.Rotation(math.radians(3.5 * tap), 3, "X") @ scr_normal).normalized()
        up_hint = Vector((-0.12, 0.25, 1.0)).normalized()
        y_phone = (up_hint - scr_normal * up_hint.dot(scr_normal)).normalized()
        x_phone = y_phone.cross(scr_normal).normalized()
        r_phone_world = Matrix((x_phone, y_phone, scr_normal)).transposed()

        r_hand_des = r_phone_world @ hand_r_rest_basis.inverted() @ r_hand_r_rest
        _set_bone_world_rot(arm, "hand_R", r_hand_des, rest_rots)

        # 6. Thumb tap motion on thumb_R bone
        tb = arm.pose.bones.get("thumb_R")
        if tb:
            tb.rotation_euler = Euler((math.radians(-14.0 * tap), 0.0, math.radians(-10.0 * tap)), "XYZ")

        for bn in ("shoulder_R", "upper_arm_R", "forearm_R", "hand_R", "thumb_R",
                   "shoulder_L", "upper_arm_L", "forearm_L", "hand_L", "neck", "head"):
            pb = arm.pose.bones.get(bn)
            if pb:
                retarget._key_rot(pb, f)


def build_pose_evan(arm):
    """Evan menu pose (6 s loop): weight on left leg, left hand in pocket, right casual wave."""
    frames = 180
    name = "pose_evan"
    if name in bpy.data.actions:
        bpy.data.actions.remove(bpy.data.actions[name])
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    retarget._bind_action(arm, act)

    rest_rots = {pb.name: _rest_world_rot(arm, pb.name) for pb in arm.pose.bones}
    hips_local_mat = arm.data.bones["hips"].matrix_local.to_3x3()
    hand_r_rest_basis = _hand_r_phone_basis(arm)
    r_hand_r_rest = rest_rots["hand_R"]

    for f in range(frames + 1):
        t = 0.0 if f == frames else f / frames
        _reset_pose(arm)
        bpy.context.view_layer.update()

        br = math.sin(math.tau * 2.0 * t)
        sway = math.sin(math.tau * t)

        # Wave envelope: rests 0..0.42 & 0.82..1.00, waves casually 0.42..0.82
        if t < 0.42 or t >= 0.82:
            w_raise = 0.0
            wave_osc = 0.0
        elif t < 0.52:
            w_raise = _smoothstep((t - 0.42) / 0.10)
            wave_osc = 0.0
        elif t < 0.72:
            w_raise = 1.0
            u = (t - 0.52) / 0.20
            env = math.sin(math.pi * u)
            wave_osc = env * math.sin(math.tau * 2.0 * u)
        else:
            w_raise = 1.0 - _smoothstep((t - 0.72) / 0.10)
            wave_osc = 0.0

        # 1. Hips: weight shifted onto left leg (+X), relaxed cool hip yaw/roll
        hips_dp = Vector((0.028 + 0.004 * sway, 0.0, 0.002 * br))
        arm.pose.bones["hips"].location = hips_local_mat.inverted() @ hips_dp
        r_hips = Matrix.Rotation(math.radians(5.0), 3, "Z") @ Matrix.Rotation(math.radians(3.5), 3, "Y") @ rest_rots["hips"]
        _set_bone_world_rot(arm, "hips", r_hips, rest_rots)
        bpy.context.view_layer.update()

        # 2. Legs: wider cool stance; left planted firm, right relaxed slightly forward & out
        _set_bone_world_rot(arm, "thigh_L", Matrix.Rotation(math.radians(2.0), 3, "X") @ Matrix.Rotation(math.radians(2.5), 3, "Y") @ rest_rots["thigh_L"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "shin_L", Matrix.Rotation(math.radians(-4.0), 3, "X") @ rest_rots["shin_L"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "foot_L", Matrix.Rotation(math.radians(2.0), 3, "X") @ rest_rots["foot_L"], rest_rots)

        _set_bone_world_rot(arm, "thigh_R", Matrix.Rotation(math.radians(11.0), 3, "X") @ Matrix.Rotation(math.radians(-7.5), 3, "Y") @ Matrix.Rotation(math.radians(-6.0), 3, "Z") @ rest_rots["thigh_R"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "shin_R", Matrix.Rotation(math.radians(-18.0), 3, "X") @ rest_rots["shin_R"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "foot_R", Matrix.Rotation(math.radians(7.0), 3, "X") @ rest_rots["foot_R"], rest_rots)

        # 3. Spine / Chest / Neck / Head: relaxed upright counter-tilt, facing camera (-Y)
        _set_bone_world_rot(arm, "spine", Matrix.Rotation(math.radians(-2.5), 3, "Y") @ Matrix.Rotation(math.radians(-1.5 + 0.8 * br), 3, "X") @ rest_rots["spine"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "chest", Matrix.Rotation(math.radians(-3.5), 3, "Z") @ Matrix.Rotation(math.radians(-1.5 + 1.0 * br), 3, "X") @ rest_rots["chest"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "neck", Matrix.Rotation(math.radians(-2.0), 3, "Z") @ Matrix.Rotation(math.radians(-1.0 * br), 3, "X") @ rest_rots["neck"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "head", Matrix.Rotation(math.radians(3.5 * w_raise), 3, "Y") @ Matrix.Rotation(math.radians(-2.5 * w_raise), 3, "X") @ rest_rots["head"], rest_rots)
        bpy.context.view_layer.update()

        # 4. Left arm: wrist at angled front-left pocket welt, hand tucked inside pocket
        _set_bone_world_rot(arm, "shoulder_L", Matrix.Rotation(math.radians(6.0), 3, "Z") @ rest_rots["shoulder_L"], rest_rots)
        bpy.context.view_layer.update()
        pocket_wrist = Vector((0.122, -0.104, 0.732))
        pocket_elbow = Vector((0.265, 0.055, 0.878))
        _solve_two_bone_ik(arm, "upper_arm_L", "forearm_L", pocket_wrist, pocket_elbow, rest_rots, roll_twist_deg=12.0)
        # Tuck hand_L neatly back/down inside the pocket interior (hidden behind pocket welt)
        r_hand_l = _aim_bone_mat(Vector((-0.20, 0.72, -0.66)), Vector((-0.85, -0.45, 0.0)))
        _set_bone_world_rot(arm, "hand_L", r_hand_l, rest_rots)

        # 5. Right arm: relaxed hang -> natural close-to-body diagonal wave -> relaxed hang
        _set_bone_world_rot(arm, "shoulder_R", Matrix.Rotation(math.radians(3.0 * w_raise), 3, "Y") @ Matrix.Rotation(math.radians(6.0 * w_raise), 3, "Z") @ rest_rots["shoulder_R"], rest_rots)
        bpy.context.view_layer.update()

        rest_wrist = Vector((-0.242, -0.025 + 0.005 * sway, 0.675 + 0.004 * br))
        rest_elbow = Vector((-0.275, 0.045, 0.89))
        # Natural human wave: upper arm hugs closer beside torso, elbow softly lowered,
        # forearm angles up & inward toward the head (diagonal \), wrist near cheek/temple height!
        wave_wrist = Vector((-0.245 + 0.032 * wave_osc, -0.155, 1.258 + 0.010 * abs(wave_osc)))
        wave_elbow = Vector((-0.305 + 0.008 * wave_osc, -0.045, 0.960))

        w_r = rest_wrist.lerp(wave_wrist, w_raise)
        p_r = rest_elbow.lerp(wave_elbow, w_raise)
        _solve_two_bone_ik(arm, "upper_arm_R", "forearm_R", w_r, p_r, rest_rots)

        # Hand orientation: relaxed inward at rest -> friendly open palm facing camera (-Y), angled slightly inward
        r_hand_rest = _aim_bone_mat(Vector((-0.22, -0.18, -0.95)), Vector((0.40, -0.90, 0.0)))
        z_palm = Vector((0.18, -0.97, 0.14)).normalized()
        x_fing = Vector((0.12 + 0.28 * wave_osc, -0.04, 0.98)).normalized()
        x_fing = (x_fing - z_palm * x_fing.dot(z_palm)).normalized()
        y_thumb = z_palm.cross(x_fing).normalized()
        r_palm_wave = Matrix((x_fing, y_thumb, z_palm)).transposed()
        r_hand_wave = r_palm_wave @ hand_r_rest_basis.inverted() @ r_hand_r_rest
        q_hr = r_hand_rest.to_quaternion().slerp(r_hand_wave.to_quaternion(), w_raise)
        _set_bone_world_rot(arm, "hand_R", q_hr.to_matrix(), rest_rots)

        # Secondary scarf/pack subtle breath
        sec = retarget._secondary_pose(arm, "idle", t, 0.0)
        for sname, sq in sec.items():
            spb = arm.pose.bones.get(sname)
            if spb:
                spb.rotation_euler = sq.to_euler("XYZ")

        _key_all_bones(arm, f)

    act.frame_range = (0, frames)
    act.use_frame_range = True
    _ground_clamp_action(arm, act, frames)
    return {"frames": frames, "fps": FPS, "duration": round(frames / FPS, 4), "loop": True}


def build_pose_navy(arm):
    """Navy menu pose (6 s loop): confident stance, arms crossed tucked neatly, chin +9 deg, facing +Z."""
    frames = 180
    name = "pose_navy"
    if name in bpy.data.actions:
        bpy.data.actions.remove(bpy.data.actions[name])
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    retarget._bind_action(arm, act)

    rest_rots = {pb.name: _rest_world_rot(arm, pb.name) for pb in arm.pose.bones}
    hips_local_mat = arm.data.bones["hips"].matrix_local.to_3x3()

    for f in range(frames + 1):
        t = 0.0 if f == frames else f / frames
        _reset_pose(arm)
        bpy.context.view_layer.update()

        br = math.sin(math.tau * 2.0 * t)
        sway = math.sin(math.tau * t)

        # 1. Hips: subtle confident weight shift over 6 s loop
        hips_dp = Vector((0.008 * sway, 0.0, 0.002 * br))
        arm.pose.bones["hips"].location = hips_local_mat.inverted() @ hips_dp
        r_hips = Matrix.Rotation(math.radians(1.2 * sway), 3, "Y") @ rest_rots["hips"]
        _set_bone_world_rot(arm, "hips", r_hips, rest_rots)
        bpy.context.view_layer.update()

        # 2. Legs: wider confident A-frame stance with flat planted boots (-Y abducts L outward +X, +Y abducts R outward -X)
        _set_bone_world_rot(arm, "thigh_L", Matrix.Rotation(math.radians(-11.5 - 0.8 * sway), 3, "Y") @ Matrix.Rotation(math.radians(8.0), 3, "Z") @ rest_rots["thigh_L"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "shin_L", Matrix.Rotation(math.radians(-2.0), 3, "X") @ rest_rots["shin_L"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "foot_L", Matrix.Rotation(math.radians(11.5 + 0.8 * sway), 3, "Y") @ Matrix.Rotation(math.radians(2.0), 3, "X") @ Matrix.Rotation(math.radians(8.0), 3, "Z") @ rest_rots["foot_L"], rest_rots)

        _set_bone_world_rot(arm, "thigh_R", Matrix.Rotation(math.radians(11.5 - 0.8 * sway), 3, "Y") @ Matrix.Rotation(math.radians(-8.0), 3, "Z") @ rest_rots["thigh_R"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "shin_R", Matrix.Rotation(math.radians(-2.0), 3, "X") @ rest_rots["shin_R"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "foot_R", Matrix.Rotation(math.radians(-11.5 + 0.8 * sway), 3, "Y") @ Matrix.Rotation(math.radians(2.0), 3, "X") @ Matrix.Rotation(math.radians(-8.0), 3, "Z") @ rest_rots["foot_R"], rest_rots)

        # 3. Torso: confident upright posture; head faces camera (-Y/+Z) with chin lifted ~9 deg (-9 deg X)
        _set_bone_world_rot(arm, "spine", Matrix.Rotation(math.radians(-1.2 * sway), 3, "Y") @ Matrix.Rotation(math.radians(-1.5 + 0.8 * br), 3, "X") @ rest_rots["spine"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "chest", Matrix.Rotation(math.radians(-2.0 + 1.0 * br), 3, "X") @ rest_rots["chest"], rest_rots)
        bpy.context.view_layer.update()

        _set_bone_world_rot(arm, "neck", Matrix.Rotation(math.radians(-3.0), 3, "X") @ rest_rots["neck"], rest_rots)
        bpy.context.view_layer.update()
        _set_bone_world_rot(arm, "head", Matrix.Rotation(math.radians(-9.0 - 0.8 * br), 3, "X") @ rest_rots["head"], rest_rots)
        bpy.context.view_layer.update()

        # 4. Arms crossed neatly over chest matching ref:
        #    Right arm (front/lower) crosses cleanly in front with glove resting on left bicep;
        #    Left arm passes behind right forearm with glove resting on front of right bicep.
        _set_bone_world_rot(arm, "shoulder_L", Matrix.Rotation(math.radians(-12.0), 3, "Z") @ Matrix.Rotation(math.radians(4.0), 3, "Y") @ rest_rots["shoulder_L"], rest_rots)
        _set_bone_world_rot(arm, "shoulder_R", Matrix.Rotation(math.radians(12.0), 3, "Z") @ Matrix.Rotation(math.radians(-4.0), 3, "Y") @ rest_rots["shoulder_R"], rest_rots)
        bpy.context.view_layer.update()

        # Left arm (passes behind right forearm, hand rests cleanly on upper front of right bicep)
        w_l = Vector((-0.095, -0.155, 0.968 + 0.004 * br))
        p_l = Vector((0.220, -0.090, 0.885))
        _solve_two_bone_ik(arm, "upper_arm_L", "forearm_L", w_l, p_l, rest_rots, roll_twist_deg=14.0)
        r_hand_l = _aim_bone_mat(Vector((-0.86, 0.48, 0.16)), Vector((0.0, -0.65, 0.75)))
        _set_bone_world_rot(arm, "hand_L", r_hand_l, rest_rots)

        # Right arm (crosses in front of left forearm, glove rests softly against left bicep)
        w_r = Vector((0.072, -0.220, 0.925 + 0.004 * br))
        p_r = Vector((-0.220, -0.115, 0.885))
        _solve_two_bone_ik(arm, "upper_arm_R", "forearm_R", w_r, p_r, rest_rots, roll_twist_deg=-14.0)
        r_hand_r = _aim_bone_mat(Vector((0.82, 0.52, 0.10)), Vector((0.0, -0.65, 0.75)))
        _set_bone_world_rot(arm, "hand_R", r_hand_r, rest_rots)

        sec = retarget._secondary_pose(arm, "idle", t, 0.0)
        for sname, sq in sec.items():
            spb = arm.pose.bones.get(sname)
            if spb:
                spb.rotation_euler = sq.to_euler("XYZ")

        _key_all_bones(arm, f)

    act.frame_range = (0, frames)
    act.use_frame_range = True
    _ground_clamp_action(arm, act, frames)
    return {"frames": frames, "fps": FPS, "duration": round(frames / FPS, 4), "loop": True}


def build_menu_clips(arm, variant, meta):
    """Apply walk_phone layering and build variant-specific menu pose clip."""
    layer_walk_phone(arm, meta, variant=variant)
    if variant == "male":
        meta["pose_evan"] = build_pose_evan(arm)
        print(f"[menu] pose_evan: {meta['pose_evan']}", flush=True)
    else:
        meta["pose_navy"] = build_pose_navy(arm)
        print(f"[menu] pose_navy: {meta['pose_navy']}", flush=True)
