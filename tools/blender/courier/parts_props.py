"""Handheld props (smartphone PROP_PHONE) parented to CourierRig bones."""
import math
import bpy
import bmesh
from mathutils import Matrix, Vector
from .materials import flat, glow
from .skeleton import joints


def _rounded_rect_pts(hw, hl, r, corner_segs=2):
    """2D rounded rectangle perimeter points in XY plane."""
    pts = []
    corners = [
        (hw - r, hl - r, 0.0),
        (-hw + r, hl - r, math.pi * 0.5),
        (-hw + r, -hl + r, math.pi),
        (hw - r, -hl + r, math.pi * 1.5),
    ]
    for cx, cy, a0 in corners:
        for i in range(corner_segs + 1):
            a = a0 + (math.pi * 0.5) * (i / corner_segs)
            pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return pts


def build_phone(arm):
    """Modern rounded smartphone (~240 tris) parented to hand_R, hidden by default in renders."""
    W, L, T = 0.072, 0.144, 0.011
    body_mat = flat("phone_body", (0.045, 0.048, 0.058, 1.0), rough=0.38, spec=0.45)
    body_mat.name = "PhoneBody"
    scr_mat = glow((0.08, 0.22, 0.32, 1.0), strength=0.75, name="PhoneScreen")
    scr_mat.name = "PhoneScreen"
    card_mat = glow((0.45, 0.78, 0.85, 1.0), strength=0.95, name="PhoneAccent")

    bm = bmesh.new()

    # 1. Rounded smartphone slab chassis
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(W, L, T), verts=bm.verts)
    bm.edges.ensure_lookup_table()
    # Bevel the 4 vertical corner edges for rounded silhouette
    corner_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > T * 0.5]
    bmesh.ops.bevel(
        bm, geom=corner_edges, offset=0.009, segments=4,
        affect="EDGES", clamp_overlap=True,
    )
    # Subtle rim chamfer on top/bottom edges
    bm.edges.ensure_lookup_table()
    rim_edges = [
        e for e in bm.edges
        if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4
        and abs(e.verts[0].co.z) > T * 0.4
    ]
    bmesh.ops.bevel(
        bm, geom=rim_edges, offset=0.0018, segments=2,
        affect="EDGES", clamp_overlap=True,
    )
    for f in bm.faces:
        f.material_index = 0
        f.smooth = True

    # 2. Slightly proud dark-teal glowing screen plate on +Z face
    scr_pts = _rounded_rect_pts(W * 0.5 - 0.0045, L * 0.5 - 0.006, 0.005, corner_segs=3)
    z_scr = T * 0.5 + 0.0005
    scr_verts = [bm.verts.new((x, y, z_scr)) for x, y in scr_pts]
    f_scr = bm.faces.new(scr_verts)
    f_scr.material_index = 1
    f_scr.smooth = False

    # 3. Tiny UI header card accent on upper screen so screen reads at menu distance
    z_card = z_scr + 0.0004
    cw, ch, cy_off = W * 0.34, L * 0.14, L * 0.16
    card_pts = _rounded_rect_pts(cw, ch, 0.003, corner_segs=2)
    card_verts = [bm.verts.new((x, y + cy_off, z_card)) for x, y in card_pts]
    f_card = bm.faces.new(card_verts)
    f_card.material_index = 2
    f_card.smooth = False

    bmesh.ops.triangulate(bm, faces=bm.faces)

    me = bpy.data.meshes.new("PROP_PHONE")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(body_mat)
    me.materials.append(scr_mat)
    me.materials.append(card_mat)

    phone = bpy.data.objects.new("PROP_PHONE", me)
    bpy.context.scene.collection.objects.link(phone)

    # Align phone cleanly into right palm at rest pose, then parent to hand_R bone
    J = joints()
    wr, tip = J["hand.R"]
    d = (tip - wr).normalized()
    inward = Vector((0.82, -0.57, 0.0)).normalized()
    fwd = (d.cross(inward).normalized()) * (-1.0)

    z_ax = inward.normalized()
    y_ax = (fwd - z_ax * fwd.dot(z_ax)).normalized()
    x_ax = y_ax.cross(z_ax).normalized()
    pos = wr + d * 0.038 + z_ax * 0.030 + y_ax * 0.048

    rot_mat = Matrix((x_ax, y_ax, z_ax)).transposed().to_4x4()
    target_world = Matrix.Translation(pos) @ rot_mat

    phone.parent = arm
    phone.parent_type = "BONE"
    phone.parent_bone = "hand_R"
    bone = arm.data.bones["hand_R"]
    bone_tail_mat = arm.matrix_world @ bone.matrix_local @ Matrix.Translation((0.0, bone.length, 0.0))
    phone.matrix_parent_inverse.identity()
    phone.matrix_basis = bone_tail_mat.inverted() @ target_world

    # Hidden by default in Blender renders (game toggles node visibility when playing walk_phone)
    phone.hide_render = True
    return phone
