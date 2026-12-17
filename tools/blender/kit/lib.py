"""Shared Blender 5.x utilities for Diliveri art kit modules.

Conventions (see docs/spec/art-kit.md):
- Blender +Z up, -Y front -> glTF export_yup=True maps to +Y up, +Z front.
- Buildings: front face at y=0 (facing -Y), body extends toward +Y (depth d).
- Ground tiles: centred at (0, 0, 0).
- Props / obstacles: bottom-centre at (0, 0, 0).
- One material for static kit pieces: MI_Kit (kit_atlas.png * COLOR_0).
  Shop signboards use MI_Sign (sign_atlas.png * COLOR_0).
"""
import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

from . import atlas

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
ASSET_DIR = os.path.join(ROOT, "public", "assets", "runner")
PREVIEW_DIR = os.path.join(ROOT, "docs", "preview")


# ---------------------------------------------------------------------------
# Scene housekeeping
# ---------------------------------------------------------------------------
def clear_scene():
    sc = bpy.context.scene
    sc.world = None
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (
        bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras,
        bpy.data.curves, bpy.data.worlds, bpy.data.collections, bpy.data.node_groups,
        bpy.data.images,
    ):
        for b in list(coll):
            try:
                coll.remove(b)
            except Exception:
                pass


def tryset(obj, attr, val):
    try:
        setattr(obj, attr, val)
        return True
    except Exception:
        return False


def sock(node, *names):
    for n in names:
        if n in node.inputs:
            return node.inputs[n]
    return None


# ---------------------------------------------------------------------------
# Materials (MI_Kit, MI_Sign)
# ---------------------------------------------------------------------------
def _make_atlas_material(mat_name, img_filename, roughness=0.86, spec=0.22):
    existing = bpy.data.materials.get(mat_name)
    if existing:
        return existing
    mat = bpy.data.materials.new(mat_name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    sp = sock(bsdf, "Specular IOR Level", "Specular")
    if sp:
        sp.default_value = spec

    tex = nt.nodes.new("ShaderNodeTexImage")
    img_path = os.path.join(ASSET_DIR, img_filename)
    img = bpy.data.images.load(img_path, check_existing=True)
    img.colorspace_settings.name = "sRGB"
    tex.image = img
    tex.interpolation = "Linear"

    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "COLOR_0"

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0

    nt.links.new(tex.outputs["Color"], mix.inputs["A"])
    nt.links.new(vcol.outputs["Color"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def get_kit_material():
    return _make_atlas_material("MI_Kit", "kit_atlas.png", roughness=0.86, spec=0.22)


def get_sign_material():
    return _make_atlas_material("MI_Sign", "sign_atlas.png", roughness=0.72, spec=0.28)


def get_emissive_material(name, color_rgb, strength=2.6):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*color_rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.25
    em = sock(bsdf, "Emission Color", "Emission")
    if em:
        em.default_value = (*color_rgb, 1.0)
    es = sock(bsdf, "Emission Strength")
    if es:
        es.default_value = strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


# ---------------------------------------------------------------------------
# BMesh Kit Builder
# ---------------------------------------------------------------------------
class KitBuilder:
    """Procedural bmesh builder that maps every face directly into kit_atlas or sign_atlas."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")
        self.uses_sign = False
        self.extra_mats = []

    def register_emissive(self, name, color_rgb, strength=2.6):
        """Register an extra emissive material slot and return its material_index."""
        mat = get_emissive_material(name, color_rgb, strength=strength)
        if mat in self.extra_mats:
            return 2 + self.extra_mats.index(mat)
        self.extra_mats.append(mat)
        return 2 + len(self.extra_mats) - 1

    def _assign_uv_box(self, faces, uv_rect, mode="swatch", z_range=None, mat_idx=0):
        u0, v0, u1, v1 = uv_rect
        for f in faces:
            f.normal_update()
            f.material_index = mat_idx
            if mode == "swatch":
                # Planar project each face onto swatch interior
                n = f.normal
                ax = abs(n.x)
                ay = abs(n.y)
                az = abs(n.z)
                coords = []
                for loop in f.loops:
                    co = loop.vert.co
                    if az >= ax and az >= ay:
                        coords.append((co.x, co.y))
                    elif ax >= ay:
                        coords.append((co.y, co.z))
                    else:
                        coords.append((co.x, co.z))
                xs = [c[0] for c in coords]
                ys = [c[1] for c in coords]
                minx, maxx = min(xs), max(xs)
                miny, maxy = min(ys), max(ys)
                dx = max(maxx - minx, 1e-4)
                dy = max(maxy - miny, 1e-4)
                for loop, (px, py) in zip(f.loops, coords):
                    tx = (px - minx) / dx
                    ty = (py - miny) / dy
                    loop[self.uv_layer].uv = (u0 + tx * (u1 - u0), v0 + ty * (v1 - v0))
            elif mode == "strip_z":
                # Vertical gradient along Z (z0 -> v0 bottom, z1 -> v1 top)
                z0, z1 = z_range if z_range else (0.0, 10.0)
                dz = max(z1 - z0, 1e-4)
                n = f.normal
                for loop in f.loops:
                    co = loop.vert.co
                    tv = max(0.0, min(1.0, (co.z - z0) / dz))
                    # Horizontal U wraps smoothly along X or Y
                    hcoord = co.x if abs(n.y) >= abs(n.x) else co.y
                    tu = (hcoord * 0.25) % 1.0
                    loop[self.uv_layer].uv = (u0 + tu * (u1 - u0), v0 + tv * (v1 - v0))
            elif mode == "strip_planar_xy":
                # Horizontal road / sidewalk strip (X maps across strip U, Y maps along strip V)
                xs = [l.vert.co.x for l in f.loops]
                ys = [l.vert.co.y for l in f.loops]
                minx, maxx = min(xs), max(xs)
                miny, maxy = min(ys), max(ys)
                dx = max(maxx - minx, 1e-4)
                dy = max(maxy - miny, 1e-4)
                for loop in f.loops:
                    co = loop.vert.co
                    tu = (co.x - minx) / dx
                    tv = (co.y - miny) / dy
                    loop[self.uv_layer].uv = (u0 + tu * (u1 - u0), v0 + tv * (v1 - v0))
            elif mode == "strip_slope":
                # Sloped roof / awning: local X across strip U, local Y/Z along strip V
                n = f.normal
                xs = [l.vert.co.x for l in f.loops]
                zs = [l.vert.co.z for l in f.loops]
                minx, maxx = min(xs), max(xs)
                minz, maxz = min(zs), max(zs)
                dx = max(maxx - minx, 1e-4)
                dz = max(maxz - minz, 1e-4)
                for loop in f.loops:
                    co = loop.vert.co
                    tu = (co.x - minx) / dx
                    tv = (co.z - minz) / dz
                    loop[self.uv_layer].uv = (u0 + tu * (u1 - u0), v0 + tv * (v1 - v0))

    def _resolve_uv(self, uv_name, kind="swatch"):
        if isinstance(uv_name, tuple):
            return uv_name
        if kind == "strip":
            return atlas.strip_uv(uv_name)
        if kind == "sign":
            self.uses_sign = True
            return atlas.sign_uv(uv_name)
        return atlas.swatch_uv(uv_name)

    def box(self, center, size, uv, kind="swatch", mode=None, z_range=None,
            bevel=0.0, bevel_segs=1, rot_euler=None, mat_idx=0):
        """Add a box centred at `center` with full dimensions `size=(sx, sy, sz)`."""
        sx, sy, sz = size
        mat = Matrix.Translation(Vector(center))
        if rot_euler:
            mat = mat @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
        mat = mat @ Matrix.Diagonal((sx, sy, sz, 1.0))

        before_faces = set(self.bm.faces)
        ret = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        verts = ret["verts"]
        faces = list({f for v in verts for f in v.link_faces})
        if bevel > 0.0:
            edges = list({e for f in faces for e in f.edges})
            bmesh.ops.bevel(
                self.bm, geom=edges, offset=bevel, segments=bevel_segs,
                affect="EDGES", clamp_overlap=True,
            )
        faces = [f for f in self.bm.faces if f not in before_faces]

        uv_rect = self._resolve_uv(uv, kind)
        if mode is None:
            mode = "strip_z" if kind == "strip" else "swatch"
        if kind == "sign":
            mat_idx = 1
        self._assign_uv_box(faces, uv_rect, mode=mode, z_range=z_range, mat_idx=mat_idx)
        return faces

    def quad(self, v0, v1, v2, v3, uv, kind="swatch", mat_idx=0):
        """Add a single oriented quad with exact (0,0)-(1,1) UV mapping."""
        verts = [self.bm.verts.new(Vector(p)) for p in (v0, v1, v2, v3)]
        f = self.bm.faces.new(verts)
        uv_rect = self._resolve_uv(uv, kind)
        if kind == "sign":
            mat_idx = 1
        f.material_index = mat_idx
        u0, v0_uv, u1, v1_uv = uv_rect
        uvs = [(u0, v0_uv), (u1, v0_uv), (u1, v1_uv), (u0, v1_uv)]
        for loop, uv_co in zip(f.loops, uvs):
            loop[self.uv_layer].uv = uv_co
        return f

    def cyl(self, p0, p1, r0, r1=None, segs=8, uv="iron_dark", kind="swatch", cap=True):
        """Add a tapered cylinder/tube from p0 to p1."""
        if r1 is None:
            r1 = r0
        v0, v1 = Vector(p0), Vector(p1)
        delta = v1 - v0
        length = delta.length
        if length < 1e-5:
            return []
        mid = (v0 + v1) * 0.5
        q = Vector((0, 0, 1)).rotation_difference(delta.normalized())
        mat = Matrix.Translation(mid) @ q.to_matrix().to_4x4()
        try:
            ret = bmesh.ops.create_cone(
                self.bm, cap_ends=cap, cap_tris=False, segments=segs,
                radius1=r0, radius2=r1, depth=length, matrix=mat,
            )
        except TypeError:
            ret = bmesh.ops.create_cone(
                self.bm, cap_ends=cap, cap_tris=False, segments=segs,
                diameter1=r0, diameter2=r1, depth=length, matrix=mat,
            )
        verts = ret["verts"]
        faces = list({f for v in verts for f in v.link_faces})
        uv_rect = self._resolve_uv(uv, kind)
        mode = "strip_z" if kind == "strip" else "swatch"
        z_range = (min(v0.z, v1.z), max(v0.z, v1.z))
        self._assign_uv_box(faces, uv_rect, mode=mode, z_range=z_range)
        return faces

    def catenary(self, p0, p1, sag, radius=0.018, segs_len=8, segs_rad=4, uv="wire_black"):
        """Add a sagging wire tube between p0 and p1."""
        v0, v1 = Vector(p0), Vector(p1)
        pts = []
        for i in range(segs_len + 1):
            t = i / segs_len
            p = v0.lerp(v1, t)
            p.z -= sag * 4.0 * t * (1.0 - t)
            pts.append(p)
        return self.tube_path(pts, radius=radius, segs_rad=segs_rad, uv=uv)

    def tube_path(self, pts, radius=0.02, segs_rad=4, uv="wire_black", closed=False):
        """Extrude a low-poly tube along a polyline of 3D points."""
        if len(pts) < 2:
            return []
        vecs = [Vector(p) for p in pts]
        rings = []
        up_ref = Vector((0, 0, 1))
        for i, p in enumerate(vecs):
            if i == 0:
                tang = (vecs[1] - vecs[0]).normalized()
            elif i == len(vecs) - 1:
                tang = (vecs[-1] - vecs[-2]).normalized()
            else:
                tang = ((vecs[i] - vecs[i - 1]).normalized() + (vecs[i + 1] - vecs[i]).normalized())
                if tang.length < 1e-5:
                    tang = (vecs[i + 1] - vecs[i]).normalized()
                else:
                    tang.normalize()
            ref = up_ref if abs(tang.dot(up_ref)) < 0.92 else Vector((1, 0, 0))
            side = tang.cross(ref).normalized()
            up = side.cross(tang).normalized()
            ring = []
            for k in range(segs_rad):
                ang = (2.0 * math.pi * k) / segs_rad
                co = p + (side * math.cos(ang) + up * math.sin(ang)) * radius
                ring.append(self.bm.verts.new(co))
            rings.append(ring)

        faces = []
        n_seg = len(rings) if closed else len(rings) - 1
        for i in range(n_seg):
            rA = rings[i]
            rB = rings[(i + 1) % len(rings)]
            for k in range(segs_rad):
                k2 = (k + 1) % segs_rad
                faces.append(self.bm.faces.new((rA[k], rA[k2], rB[k2], rB[k])))
        uv_rect = self._resolve_uv(uv, "swatch")
        self._assign_uv_box(faces, uv_rect, mode="swatch")
        return faces

    def foliage_puff(self, center, rx, ry, rz, uv="leaf_mid", seed=0, count=3):
        """Add stylized low-poly foliage puffs (chunky icospheres)."""
        rng = random.Random(seed)
        c = Vector(center)
        all_faces = []
        for i in range(count):
            off = Vector((
                rng.uniform(-rx * 0.45, rx * 0.45),
                rng.uniform(-ry * 0.45, ry * 0.45),
                rng.uniform(-rz * 0.25, rz * 0.40),
            )) if i > 0 else Vector((0, 0, 0))
            sc = rng.uniform(0.65, 1.0) if i > 0 else 1.0
            mat = (
                Matrix.Translation(c + off)
                @ Euler((rng.uniform(0, 6), rng.uniform(0, 6), rng.uniform(0, 6)), "XYZ").to_matrix().to_4x4()
                @ Matrix.Diagonal((rx * sc, ry * sc, rz * sc, 1.0))
            )
            try:
                ret = bmesh.ops.create_icosphere(self.bm, subdivisions=1, radius=1.0, matrix=mat)
            except TypeError:
                ret = bmesh.ops.create_icosphere(self.bm, subdivisions=1, diameter=1.0, matrix=mat)
            faces = list({f for v in ret["verts"] for f in v.link_faces})
            uv_choice = uv[i % len(uv)] if isinstance(uv, (list, tuple)) else uv
            self._assign_uv_box(faces, self._resolve_uv(uv_choice, "swatch"), mode="swatch")
            all_faces.extend(faces)
        return all_faces

    def sloped_roof_eave(self, x0, x1, y_back, y_front, z_top, z_bot, thick=0.14,
                         uv="roof_tile", kind="strip", ribs=0):
        """Build a sloped terracotta roof eave or awning slab facing -Y."""
        # Profile points in YZ: top-back, top-front, bot-front, bot-back
        pts_l = [
            Vector((x0, y_back, z_top)),
            Vector((x0, y_front, z_bot)),
            Vector((x0, y_front, z_bot - thick)),
            Vector((x0, y_back, z_top - thick)),
        ]
        pts_r = [
            Vector((x1, y_back, z_top)),
            Vector((x1, y_front, z_bot)),
            Vector((x1, y_front, z_bot - thick)),
            Vector((x1, y_back, z_top - thick)),
        ]
        vl = [self.bm.verts.new(p) for p in pts_l]
        vr = [self.bm.verts.new(p) for p in pts_r]
        faces = [
            self.bm.faces.new((vl[0], vr[0], vr[1], vl[1])),  # top slope
            self.bm.faces.new((vl[1], vr[1], vr[2], vl[2])),  # front fascia
            self.bm.faces.new((vl[2], vr[2], vr[3], vl[3])),  # underside
            self.bm.faces.new((vl[3], vr[3], vr[0], vl[0])),  # back
            self.bm.faces.new((vl[0], vl[1], vl[2], vl[3])),  # left cap
            self.bm.faces.new((vr[3], vr[2], vr[1], vr[0])),  # right cap
        ]
        uv_rect = self._resolve_uv(uv, kind)
        self._assign_uv_box(faces, uv_rect, mode="strip_slope" if kind == "strip" else "swatch")

        # Optional 3D terracotta tile ridges on top slope
        if ribs > 0:
            step = (x1 - x0) / ribs
            for i in range(ribs + 1):
                rx = x0 + i * step
                self.cyl(
                    (rx, y_back - 0.02, z_top + 0.03),
                    (rx, y_front + 0.02, z_bot + 0.03),
                    0.042, 0.042, segs=5, uv="roof_ridge", cap=True,
                )
        return faces

    def finish(self, collection=None, smooth_angle_deg=35.0, weighted_normals=True):
        """Finalize bmesh into a Blender object with materials and clean normals."""
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()

        me.materials.append(get_kit_material())
        if self.uses_sign or self.extra_mats:
            me.materials.append(get_sign_material())
        for em in self.extra_mats:
            me.materials.append(em)

        obj = bpy.data.objects.new(self.name, me)
        target_coll = collection or bpy.context.scene.collection
        target_coll.objects.link(obj)

        # Ensure COLOR_0 exists (default white before AO bake)
        ensure_color_attr(obj, default=(1.0, 1.0, 1.0, 1.0))

        # Apply subtle weighted normals for crisp light-catching bevels
        if weighted_normals:
            try:
                mod = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
                mod.keep_sharp = True
                bpy.context.view_layer.objects.active = obj
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except Exception:
                pass

        return obj


def tri_count(obj):
    me = obj.data
    return sum(max(0, len(p.vertices) - 2) for p in me.polygons)


# ---------------------------------------------------------------------------
# Vertex-color AO baking (COLOR_0) + warm height grounding
# ---------------------------------------------------------------------------
def ensure_color_attr(obj, default=(1.0, 1.0, 1.0, 1.0)):
    me = obj.data
    ca = me.color_attributes.get("COLOR_0")
    if ca is None:
        ca = me.color_attributes.new(name="COLOR_0", type="BYTE_COLOR", domain="CORNER")
        n = len(me.loops)
        vals = list(default) * n
        ca.data.foreach_set("color", vals)
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = me.color_attributes.find("COLOR_0")
    return ca


def bake_vertex_ao(obj, samples=16, ground_height=2.2, ground_min=0.82, ao_floor=0.58):
    """Bake omni Cycles AO into COLOR_0 + warm ground-proximity darkening (no directional sun)."""
    sc = bpy.context.scene
    prev_engine = sc.render.engine
    prev_samples = sc.cycles.samples if hasattr(sc, "cycles") else 16
    prev_world = sc.world

    # Hide other objects so AO is self-contained per module (safe for rotation/instancing)
    hidden = []
    for o in sc.objects:
        if o != obj and o.type == "MESH" and not o.hide_render:
            o.hide_render = True
            hidden.append(o)

    # Temporary ground plane at z=0 so bottom of buildings/poles catches contact AO
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=30.0)
    gme = bpy.data.meshes.new("_tmp_ao_ground")
    bm.to_mesh(gme)
    bm.free()
    ground = bpy.data.objects.new("_tmp_ao_ground", gme)
    sc.collection.objects.link(ground)

    try:
        sc.render.engine = "CYCLES"
        sc.cycles.device = "CPU"
        sc.cycles.samples = samples
        if not sc.world:
            sc.world = bpy.data.worlds.new("_tmp_ao_world")
        tryset(sc.world.light_settings, "distance", 2.5)

        ca = ensure_color_attr(obj)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj

        sc.render.bake.target = "VERTEX_COLORS"
        bpy.ops.object.bake(type="AO", use_clear=True)

        # Post-process COLOR_0: lift AO floor, add warm tint, apply gentle y=0 grounding
        me = obj.data
        n_loops = len(me.loops)
        raw = [0.0] * (n_loops * 4)
        ca.data.foreach_get("color", raw)

        verts = me.vertices
        v_indices = [0] * n_loops
        me.loops.foreach_get("vertex_index", v_indices)

        out = [0.0] * (n_loops * 4)
        for i in range(n_loops):
            ao = raw[i * 4]
            ao_lifted = ao_floor + (1.0 - ao_floor) * ao
            z = verts[v_indices[i]].co.z
            t = max(0.0, min(1.0, z / max(ground_height, 0.01)))
            g_fac = ground_min + (1.0 - ground_min) * (t * t * (3.0 - 2.0 * t))
            v = max(0.0, min(1.0, ao_lifted * g_fac))
            # Subtle warm shadow tint in crevices
            warm = 1.0 - v
            out[i * 4 + 0] = min(1.0, v * (1.0 + 0.04 * warm))
            out[i * 4 + 1] = min(1.0, v * (1.0 - 0.02 * warm))
            out[i * 4 + 2] = min(1.0, v * (1.0 - 0.08 * warm))
            out[i * 4 + 3] = 1.0
        ca.data.foreach_set("color", out)
        me.update()
    finally:
        bpy.data.objects.remove(ground, do_unlink=True)
        bpy.data.meshes.remove(gme)
        for o in hidden:
            o.hide_render = False
        sc.render.engine = prev_engine
        if hasattr(sc, "cycles"):
            sc.cycles.samples = prev_samples
        sc.world = prev_world


# ---------------------------------------------------------------------------
# Preview lighting & rendering (EEVEE 5.2 fast preview)
# ---------------------------------------------------------------------------
def setup_studio_render(res=(1280, 720), bg_color=(0.82, 0.81, 0.79), warm_sun=True):
    sc = bpy.context.scene
    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "CYCLES"):
        try:
            sc.render.engine = eng
            break
        except Exception:
            pass
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "PNG"
    tryset(sc.eevee, "taa_render_samples", 32)

    # Color management
    for vt in ("AgX", "Filmic", "Standard"):
        if tryset(sc.view_settings, "view_transform", vt):
            break
    for lk in ("AgX - Medium High Contrast", "Medium High Contrast", "None"):
        if tryset(sc.view_settings, "look", lk):
            break
    tryset(sc.view_settings, "exposure", 0.0)

    # World
    w = bpy.data.worlds.new("StudioWorld")
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (*bg_color, 1.0)
        bg.inputs["Strength"].default_value = 0.85
    sc.world = w

    # Key sun (warm late-afternoon)
    sun_d = bpy.data.lights.new("KeySun", "SUN")
    sun_d.energy = 3.2 if warm_sun else 2.6
    sun_d.color = (1.0, 0.86, 0.68) if warm_sun else (1.0, 0.95, 0.88)
    sun_d.angle = math.radians(3.5)
    sun = bpy.data.objects.new("KeySun", sun_d)
    sun.rotation_euler = (math.radians(48), math.radians(12), math.radians(-38))
    sc.collection.objects.link(sun)

    # Cool-warm fill sun from opposite side (no shadow)
    fill_d = bpy.data.lights.new("FillSun", "SUN")
    fill_d.energy = 0.75
    fill_d.color = (0.76, 0.84, 1.0)
    tryset(fill_d, "use_shadow", False)
    fill = bpy.data.objects.new("FillSun", fill_d)
    fill.rotation_euler = (math.radians(55), 0.0, math.radians(140))
    sc.collection.objects.link(fill)

    # Camera
    cam_d = bpy.data.cameras.new("PreviewCam")
    cam_d.lens = 45.0
    cam_d.clip_end = 500.0
    cam = bpy.data.objects.new("PreviewCam", cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam
    return cam


def aim_camera(cam, pos, target, lens=45.0):
    cam.data.lens = lens
    cam.location = Vector(pos)
    direction = Vector(target) - Vector(pos)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def render_to(filepath):
    sc = bpy.context.scene
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    sc.render.filepath = filepath
    bpy.ops.render.render(write_still=True)
    print(f"[render] saved {filepath}")
