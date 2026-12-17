"""Stage 1 preview & verification script (runnable via Blender MCP or headless).

Builds ROAD_15, SHP_A, SHP_B, POLE_WIRES, WIRE_SPAN, checks tri caps,
bakes vertex-color AO (COLOR_0), renders 3/4 family sheets and the 75m
in-game 9:16 test street with the courier.
"""
import math
import os
import sys
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS_BLENDER = os.path.abspath(os.path.join(HERE, ".."))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
if TOOLS_BLENDER not in sys.path:
    sys.path.insert(0, TOOLS_BLENDER)

from kit import lib, road, shophouses, poles  # noqa: E402

CAPS = {
    "ROAD_15": 400,
    "SHP_A": 1500,
    "SHP_B": 1500,
    "POLE_WIRES": 600,
    "WIRE_SPAN": 200,
}


def _instance(src_obj, name, loc, rot_z=0.0, scale=(1.0, 1.0, 1.0), coll=None):
    inst = bpy.data.objects.new(name, src_obj.data)
    inst.location = Vector(loc)
    inst.rotation_euler = (0.0, 0.0, rot_z)
    inst.scale = Vector(scale)
    (coll or bpy.context.scene.collection).objects.link(inst)
    return inst


def _setup_golden_hour_world():
    sc = bpy.context.scene
    w = bpy.data.worlds.new("GoldenHourWorld")
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.65

    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.0
    mr.inputs["From Max"].default_value = 0.35
    mr.clamp = True

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    elts = ramp.color_ramp.elements
    # Warm golden-apricot horizon -> peach mid sky -> soft amber zenith (linear RGB)
    elts[0].position = 0.0
    elts[0].color = (1.0, 0.56, 0.22, 1.0)
    elts[1].position = 1.0
    elts[1].color = (0.88, 0.52, 0.26, 1.0)
    mid = elts.new(0.40)
    mid.color = (1.0, 0.72, 0.38, 1.0)

    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    sc.world = w


def run(bake_ao=True, ao_samples=12):
    lib.clear_scene()

    # Build all Stage 1 modules at origin
    mods = {
        "ROAD_15": road.build_road_15(),
        "SHP_A": shophouses.build_shp_a(),
        "SHP_B": shophouses.build_shp_b(),
        "POLE_WIRES": poles.build_pole_wires(),
        "WIRE_SPAN": poles.build_wire_span(),
    }

    print("=== STAGE 1 TRI COUNTS ===")
    all_ok = True
    for name, obj in mods.items():
        tris = lib.tri_count(obj)
        cap = CAPS[name]
        ok = tris <= cap
        all_ok = all_ok and ok
        print(f"  {name:12s}: {tris:5d} / {cap:5d} tris  [{'OK' if ok else 'OVER CAP!'}]")

    if bake_ao:
        print(f"=== BAKING VERTEX AO (samples={ao_samples}) ===")
        for name, obj in mods.items():
            gh = 0.35 if name == "ROAD_15" else (0.1 if name == "WIRE_SPAN" else 2.2)
            gmin = 0.94 if name in ("ROAD_15", "WIRE_SPAN") else 0.76
            lib.bake_vertex_ao(obj, samples=ao_samples, ground_height=gh, ground_min=gmin)
            print(f"  baked COLOR_0 on {name}")

    # Hide master objects while rendering staged sheets
    for obj in mods.values():
        obj.hide_render = True
        obj.hide_viewport = True

    # ------------------------------------------------------------------
    # Sheet 1: SHP_A + SHP_B side-by-side 3/4 view (grey studio bg)
    # ------------------------------------------------------------------
    cam = lib.setup_studio_render(res=(1280, 800), bg_color=(0.82, 0.81, 0.79), warm_sun=True)
    stage_objs = [
        _instance(mods["SHP_A"], "_p_shp_a", (-3.4, 0.0, 0.0)),
        _instance(mods["SHP_B"], "_p_shp_b", (3.4, 0.0, 0.0)),
    ]
    lib.aim_camera(cam, pos=(-16.5, -22.5, 13.5), target=(0.2, 4.0, 5.8), lens=44.0)
    lib.render_to(os.path.join(lib.PREVIEW_DIR, "stage1-shophouses.png"))
    for o in stage_objs:
        bpy.data.objects.remove(o, do_unlink=True)

    # ------------------------------------------------------------------
    # Sheet 2: ROAD_15 + POLE_WIRES + WIRE_SPAN 3/4 view
    # ------------------------------------------------------------------
    stage_objs = [
        _instance(mods["ROAD_15"], "_p_road", (0.0, 0.0, 0.0)),
        _instance(mods["POLE_WIRES"], "_p_pole", (-5.0, -2.0, 0.15)),
        _instance(mods["WIRE_SPAN"], "_p_wire", (-5.0, 10.5, 8.0), scale=(1.0, 0.55, 1.0)),
    ]
    lib.aim_camera(cam, pos=(16.5, -18.5, 11.5), target=(-1.0, 0.5, 4.0), lens=38.0)
    lib.render_to(os.path.join(lib.PREVIEW_DIR, "stage1-road-pole.png"))
    for o in stage_objs:
        bpy.data.objects.remove(o, do_unlink=True)

    # ------------------------------------------------------------------
    # Sheet 3: 75 m test street (9:16 portrait from behind courier)
    # ------------------------------------------------------------------
    cam = lib.setup_studio_render(res=(720, 1280), bg_color=(0.95, 0.78, 0.54), warm_sun=True)
    _setup_golden_hour_world()

    # Low warm late-afternoon sun casting diagonal shadows across the street (like kit-zoom-1c)
    sun = bpy.data.objects.get("KeySun")
    if sun:
        sun.data.energy = 4.2
        sun.data.color = (1.0, 0.80, 0.54)
        sun.rotation_euler = (math.radians(66), math.radians(8), math.radians(-52))

    street_coll = bpy.data.collections.new("TestStreet75m")
    bpy.context.scene.collection.children.link(street_coll)
    street_tris = 0

    # 5 x ROAD_15 along +Y (y = 7.5, 22.5, 37.5, 52.5, 67.5 -> total 75 m)
    for i in range(5):
        _instance(mods["ROAD_15"], f"road_{i}", (0.0, 7.5 + i * 15.0, 0.0), coll=street_coll)
        street_tris += lib.tri_count(mods["ROAD_15"])

    # 15 shophouses per side along 75 m (module width = 5 m, frontage at x = +-7.0 m)
    # Left side (x = -7.0): front faces +X -> rot_z = +90 deg (-Y rotated +90 deg = +X)
    # Right side (x = +7.0): front faces -X -> rot_z = -90 deg (-Y rotated -90 deg = -X)
    for i in range(15):
        ymid = 2.5 + i * 5.0
        left_key = "SHP_A" if (i % 2 == 0) else "SHP_B"
        right_key = "SHP_B" if (i % 2 == 0) else "SHP_A"
        _instance(mods[left_key], f"shp_L_{i}", (-7.0, ymid, 0.15), rot_z=math.radians(90), coll=street_coll)
        _instance(mods[right_key], f"shp_R_{i}", (7.0, ymid, 0.15), rot_z=math.radians(-90), coll=street_coll)
        street_tris += lib.tri_count(mods[left_key]) + lib.tri_count(mods[right_key])

    # Poles every 25 m on both sidewalks (x = +-4.85 m, y = 12, 37, 62) + wire spans
    for side, rot_z in ((-1.0, 0.0), (1.0, math.pi)):
        px = side * 4.85
        for pi, py in enumerate((12.0, 37.0, 62.0)):
            _instance(mods["POLE_WIRES"], f"pole_{side}_{pi}", (px, py, 0.15), rot_z=rot_z, coll=street_coll)
            street_tris += lib.tri_count(mods["POLE_WIRES"])
        for si, sy in enumerate((24.5, 49.5)):
            _instance(mods["WIRE_SPAN"], f"wire_{side}_{si}", (px, sy, 8.0), coll=street_coll)
            street_tris += lib.tri_count(mods["WIRE_SPAN"])

    # Cross-street overhead wires at y = 14 m and y = 39 m (reusing WIRE_SPAN scaled to 9.7m!)
    for ci, cy in enumerate((14.0, 39.0)):
        _instance(mods["WIRE_SPAN"], f"xwire_{ci}", (0.0, cy, 8.0),
                  rot_z=math.radians(90), scale=(1.0, 9.7 / 25.0, 0.65), coll=street_coll)
        street_tris += lib.tri_count(mods["WIRE_SPAN"])

    # Import courier_female.glb at (0, 9.5, 0.0) running down the street (+Y), wings hidden
    courier_glb = os.path.join(ROOT, "public", "assets", "characters", "courier_female.glb")
    if os.path.exists(courier_glb):
        bpy.ops.import_scene.gltf(filepath=courier_glb)
        imported = list(bpy.context.selected_objects)
        for o in imported:
            if "wing" in o.name.lower():
                o.hide_render = True
                o.hide_viewport = True
            if o.type == "ARMATURE" and o.animation_data:
                for act in bpy.data.actions:
                    if act.name == "run":
                        o.animation_data.action = act
                        bpy.context.scene.frame_set(4)
                        break
            if o.parent is None:
                o.rotation_mode = "XYZ"
                o.location = Vector((0.0, 9.5, 0.0))
                # Imported glTF courier faces -Y in Blender; rotate 180 deg so back faces camera!
                o.rotation_euler = (0.0, 0.0, math.radians(180))

    print(f"=== TEST STREET TOTAL: {street_tris:,} tris (cap <= 120,000) ===")

    # In-game portrait camera: behind courier (~4.3 m back), ~2.75 m high, looking down street
    lib.aim_camera(cam, pos=(0.0, 5.2, 2.75), target=(0.0, 28.0, 2.1), lens=28.0)
    lib.render_to(os.path.join(lib.PREVIEW_DIR, "kit-street-test.png"))
    return all_ok


if __name__ == "__main__":
    run(bake_ao=True, ao_samples=12)
