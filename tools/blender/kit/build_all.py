"""Master build, AO bake, GLB export + gltf-transform optimize, manifest & §7 previews.

Run via Blender MCP or headless:
    blender --background --python tools/blender/kit/build_all.py
"""
import json
import math
import os
import subprocess
import sys
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS_BLENDER = os.path.abspath(os.path.join(HERE, ".."))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
if TOOLS_BLENDER not in sys.path:
    sys.path.insert(0, TOOLS_BLENDER)

from kit import lib, road, shophouses, buildings_special, poles, props, obstacles, pickups  # noqa: E402

GT = ["npx", "-y", "@gltf-transform/cli@4.5.1"]

# Registry: (name, pack, family, cap, builder_fn, sockets, notes)
MODULES = [
    # Street kit: buildings
    ("SHP_A",        "street", "buildings", 1500, shophouses.build_shp_a, None, "Ochre 3-floor shophouse, tiled eave, vertical tank, Phở Bà Tư"),
    ("SHP_B",        "street", "buildings", 1500, shophouses.build_shp_b, None, "Terracotta 3-floor shophouse, laundry line, horiz tank, Bánh Mì 37"),
    ("SHP_C",        "street", "buildings", 1500, shophouses.build_shp_c, None, "Mint 2-floor colonial shophouse, pitched tiled roof, Tạp Hóa Minh Châu"),
    ("SHP_D",        "street", "buildings", 1500, shophouses.build_shp_d, None, "Cream 3-floor shophouse, concrete balustrades, Cà Phê Gió"),
    ("SHP_E",        "street", "buildings", 1500, shophouses.build_shp_e, None, "Peach 3-floor shophouse, green shutters, rooftop shed, Cơm Tấm Cô Ba"),
    ("SHP_F",        "street", "buildings", 1500, shophouses.build_shp_f, None, "Sage 2-floor workshop shophouse, wide shutter, Sửa Xe Hùng"),
    ("SHP_HALF_A",   "street", "buildings",  900, buildings_special.build_shp_half_a, None, "2.5m cream narrow filler, Trà Đá"),
    ("SHP_HALF_B",   "street", "buildings",  900, buildings_special.build_shp_half_b, None, "2.5m ochre narrow filler"),
    ("ALLEY_GAP",    "street", "buildings",  300, buildings_special.build_alley_gap, None, "2.5m dark alley mouth with overhead wires"),
    ("SHP_CORNER",   "street", "buildings", 2500, buildings_special.build_shp_corner, None, "7x7m junction corner building, two frontages"),
    ("WALL_CLOSED",  "street", "buildings",  800, buildings_special.build_wall_closed, None, "14m T-junction closed frontage wall"),
    ("CULDESAC_END", "street", "buildings",  600, buildings_special.build_culdesac_end, None, "14m dead-end wall + barrier + Đường Cụt sign"),
    # Street kit: ground & junction
    ("ROAD_15",      "street", "ground",     400, road.build_road_15, None, "14x15m 3-lane road + sidewalks + curbs + drains"),
    ("JUNCTION_X",   "street", "ground",     400, road.build_junction_x, None, "14x14m intersection box + 4 crosswalks"),
    # Street kit: poles & sidewalk props
    ("POLE_WIRES",      "street", "props",   600, poles.build_pole_wires, poles.POLE_SOCKETS, "9m concrete power pole + streetlamp + meter boxes + wire coils"),
    ("WIRE_SPAN",       "street", "props",   200, poles.build_wire_span, None, "25m catenary bundle of 5 sagging wires"),
    ("LAMP",            "street", "props",   600, props.build_lamp, None, "Standalone streetlamp post"),
    ("TREE_PLANTER",    "street", "props",   600, props.build_tree_planter, None, "Sidewalk planter box + branching tree"),
    ("SCOOTERS_PARKED", "street", "props",   600, props.build_scooters_parked, None, "3 parked vintage scooters (red, cream, mint)"),
    ("PLANTS_POTS",     "street", "props",   600, props.build_plants_pots, None, "Cluster of terracotta pots + bougainvillea"),
    ("STALL_SIDE",      "street", "props",   600, props.build_stall_side, None, "Sidewalk wooden fruit stall + striped awning"),
    ("LANTERN_STRING",  "street", "props",   300, props.build_lantern_string, None, "14m cross-street catenary + 7 red lanterns"),
    ("AWNING_SIDE",     "street", "props",   200, props.build_awning_side, None, "5x2.5m striped market awning"),
    # Obstacles
    ("OBS_MANHOLE",   "obstacles", "obstacles", 1200, obstacles.build_obs_manhole, None, "Open manhole + 4 cones + hazard tape (low)"),
    ("OBS_BARRIER",   "obstacles", "obstacles", 1200, obstacles.build_obs_barrier, None, "Yellow/black sawhorse + 2 amber lamps (low)"),
    ("OBS_AWNING",    "obstacles", "obstacles",  800, obstacles.build_obs_awning, None, "1-lane blue/white overhead tarp, bottom >= 1.45m"),
    ("OBS_AWNING_2L", "obstacles", "obstacles",  800, obstacles.build_obs_awning_2l, None, "2-lane blue/white overhead tarp, bottom >= 1.45m"),
    ("OBS_WIRES",     "obstacles", "obstacles",  800, obstacles.build_obs_wires, None, "1-lane sagging wires + laundry line, bottom >= 1.40m"),
    ("OBS_WIRES_2L",  "obstacles", "obstacles",  800, obstacles.build_obs_wires_2l, None, "2-lane sagging wires + laundry line, bottom >= 1.40m"),
    ("OBS_CART",      "obstacles", "obstacles", 1500, obstacles.build_obs_cart, None, "Fruit vendor cart + tilted umbrella (full)"),
    ("OBS_TRUCK",     "obstacles", "obstacles", 2500, obstacles.build_obs_truck, None, "Light-blue/white mini flatbed + crates (full)"),
    ("OBS_MOTO",      "obstacles", "obstacles", 2000, obstacles.build_obs_moto, None, "Oncoming scooter + rider + emissive headlight (full)"),
    # Pickups
    ("PU_SHIELD", "pickups", "pickups", 600, pickups.build_pu_shield, None, "Gold shield with teal emissive trim (spins at y=1.0m)"),
    ("PU_FLASH",  "pickups", "pickups", 600, pickups.build_pu_flash, None, "Faceted glowing gold lightning bolt (spins at y=1.0m)"),
    ("PU_SLOWMO", "pickups", "pickups", 600, pickups.build_pu_slowmo, None, "Teal/brass hourglass with sand (spins at y=1.0m)"),
]


def _footprint_gltf(obj):
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    return {
        "w": round(max(xs) - min(xs), 3),
        "d": round(max(ys) - min(ys), 3),
        "h": round(max(zs) - min(zs), 3),
    }


def _export_pack(objs, out_glb):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.hide_viewport = False
        o.hide_render = False
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]

    raw = out_glb.replace(".glb", ".raw.glb")
    bpy.ops.export_scene.gltf(
        filepath=raw,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_animations=False,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_vertex_color="MATERIAL",
        export_all_vertex_colors=False,
        export_extras=False,
    )
    subprocess.run(
        GT + ["optimize", raw, out_glb, "--join", "false", "--compress", "meshopt", "--texture-compress", "webp"],
        check=True,
        shell=(os.name == "nt"),
    )
    if os.path.exists(raw):
        os.remove(raw)
    kb = os.path.getsize(out_glb) / 1024.0
    print(f"[export] {os.path.basename(out_glb)}: {kb:.1f} KB ({len(objs)} meshes)")


def _inst(src, name, loc, rot_z=0.0, scale=(1.0, 1.0, 1.0), coll=None):
    o = bpy.data.objects.new(name, src.data)
    o.location = Vector(loc)
    o.rotation_euler = (0.0, 0.0, rot_z)
    o.scale = Vector(scale)
    (coll or bpy.context.scene.collection).objects.link(o)
    return o


def _render_family_sheet(cam, items, cam_pos, cam_target, lens, out_name, res=(1400, 820)):
    bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y = res
    staged = []
    for src, loc, rot_z, sc in items:
        staged.append(_inst(src, f"_sh_{src.name}", loc, rot_z=rot_z, scale=sc))
    lib.aim_camera(cam, cam_pos, cam_target, lens=lens)
    lib.render_to(os.path.join(lib.PREVIEW_DIR, out_name))
    for o in staged:
        bpy.data.objects.remove(o, do_unlink=True)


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


def run(bake_ao=True, ao_samples=12, do_export=True, do_previews=True):
    lib.clear_scene()

    built = {}
    packs = {"street": [], "obstacles": [], "pickups": []}
    manifest = []
    over_caps = []

    print("=== BUILDING ALL ART KIT MODULES ===")
    for name, pack, family, cap, fn, sockets, notes in MODULES:
        obj = fn()
        tris = lib.tri_count(obj)
        built[name] = obj
        packs[pack].append(obj)
        status = "OK" if tris <= cap else "OVER CAP!"
        if tris > cap:
            over_caps.append((name, tris, cap))
        print(f"  {name:16s}: {tris:5d} / {cap:5d} tris  [{status}]")
        entry = {
            "name": name,
            "family": family,
            "pack": f"kit_{pack}.glb",
            "footprint": _footprint_gltf(obj),
            "tris": tris,
            "cap": cap,
            "notes": notes,
        }
        if sockets:
            entry["sockets"] = sockets
        manifest.append(entry)

    if over_caps:
        print("WARNING - MODULES OVER CAP:", over_caps)

    if bake_ao:
        print(f"=== BAKING VERTEX AO (samples={ao_samples}) ===")
        for name, pack, family, cap, fn, sockets, notes in MODULES:
            obj = built[name]
            if family in ("pickups",) or name in ("WIRE_SPAN", "LANTERN_STRING", "AWNING_SIDE"):
                lib.ensure_color_attr(obj, default=(1.0, 1.0, 1.0, 1.0))
                continue
            gh = 0.35 if family == "ground" else (1.2 if family in ("obstacles", "props") else 2.2)
            gmin = 0.94 if family == "ground" else 0.82
            lib.bake_vertex_ao(obj, samples=ao_samples, ground_height=gh, ground_min=gmin)
        print("  AO bake complete for all modules.")

    if do_export:
        os.makedirs(lib.ASSET_DIR, exist_ok=True)
        for pack_name, objs in packs.items():
            _export_pack(objs, os.path.join(lib.ASSET_DIR, f"kit_{pack_name}.glb"))
        manifest_path = os.path.join(lib.ASSET_DIR, "kit_manifest.json")
        with open(manifest_path, "w", encoding="utf-8") as f:
            json.dump({"version": 1, "modules": manifest}, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"[manifest] wrote {manifest_path} ({len(manifest)} modules)")

    if not do_previews:
        return over_caps

    # Hide master objects while staging preview sheets
    for obj in built.values():
        obj.hide_render = True
        obj.hide_viewport = True

    cam = lib.setup_studio_render(res=(1400, 820), bg_color=(0.82, 0.81, 0.79), warm_sun=True)

    # 1. Shophouses SHP_A..SHP_F (single wide row so all 6 facades are 100% visible!)
    _render_family_sheet(cam, [
        (built["SHP_A"], (-16.0, 0.0, 0.0), 0.0, (1, 1, 1)),
        (built["SHP_B"], ( -9.6, 0.0, 0.0), 0.0, (1, 1, 1)),
        (built["SHP_C"], ( -3.2, 0.0, 0.0), 0.0, (1, 1, 1)),
        (built["SHP_D"], (  3.2, 0.0, 0.0), 0.0, (1, 1, 1)),
        (built["SHP_E"], (  9.6, 0.0, 0.0), 0.0, (1, 1, 1)),
        (built["SHP_F"], ( 16.0, 0.0, 0.0), 0.0, (1, 1, 1)),
    ], cam_pos=(-14.0, -34.0, 14.5), cam_target=(0.0, 3.0, 5.2), lens=38.0,
       out_name="kit-buildings.png")

    # 2. Special buildings (all 6 arranged cleanly side-by-side)
    _render_family_sheet(cam, [
        (built["SHP_HALF_A"],   (-16.5, 0.0, 0.0), 0.0, (1, 1, 1)),
        (built["ALLEY_GAP"],    (-13.2, 0.0, 0.0), 0.0, (1, 1, 1)),
        (built["SHP_HALF_B"],   ( -9.8, 0.0, 0.0), 0.0, (1, 1, 1)),
        (built["SHP_CORNER"],   ( -3.0, 0.0, 0.0), 0.0, (1, 1, 1)),
        (built["CULDESAC_END"], (  9.5, -2.5, 0.0), 0.0, (1, 1, 1)),
        (built["WALL_CLOSED"],  (  9.5,  8.0, 0.0), 0.0, (1, 1, 1)),
    ], cam_pos=(-16.0, -38.0, 16.5), cam_target=(0.0, 2.5, 4.5), lens=38.0,
       out_name="kit-buildings-special.png")

    # 3. Ground, Junction, Poles & Sidewalk Props
    _render_family_sheet(cam, [
        (built["ROAD_15"],         (-9.0,  0.0, 0.0), 0.0, (1, 1, 1)),
        (built["JUNCTION_X"],      ( 9.0,  0.0, 0.0), 0.0, (1, 1, 1)),
        (built["POLE_WIRES"],      (-8.5, -11.0, 0.0), 0.0, (1, 1, 1)),
        (built["WIRE_SPAN"],       (-4.5, -11.0, 6.5), math.radians(90), (1, 0.30, 1)),
        (built["LAMP"],            (-3.5, -11.0, 0.0), 0.0, (1, 1, 1)),
        (built["TREE_PLANTER"],    ( 0.0, -11.0, 0.0), 0.0, (1, 1, 1)),
        (built["SCOOTERS_PARKED"], ( 4.2, -11.0, 0.0), 0.0, (1, 1, 1)),
        (built["PLANTS_POTS"],     ( 7.6, -11.0, 0.0), 0.0, (1, 1, 1)),
        (built["STALL_SIDE"],      (11.5, -11.0, 0.0), 0.0, (1, 1, 1)),
        (built["LANTERN_STRING"],  ( 0.0, -15.5, 4.8), 0.0, (0.75, 1, 1)),
        (built["AWNING_SIDE"],     (11.5, -14.5, 2.2), 0.0, (1, 1, 1)),
    ], cam_pos=(-18.0, -36.0, 19.0), cam_target=(1.0, -5.0, 2.2), lens=42.0,
       out_name="kit-street-props.png")

    # 4. Obstacles (all 7 + 2L variants)
    _render_family_sheet(cam, [
        (built["OBS_MANHOLE"],   (-6.5, -4.0, 0.0), 0.0, (1, 1, 1)),
        (built["OBS_BARRIER"],   (-1.5, -4.0, 0.0), 0.0, (1, 1, 1)),
        (built["OBS_AWNING"],    ( 3.5, -4.0, 0.0), 0.0, (1, 1, 1)),
        (built["OBS_WIRES"],     ( 8.5, -4.0, 0.0), 0.0, (1, 1, 1)),
        (built["OBS_CART"],      (-6.5,  3.5, 0.0), 0.0, (1, 1, 1)),
        (built["OBS_TRUCK"],     (-0.5,  3.5, 0.0), math.radians(-20), (1, 1, 1)),
        (built["OBS_MOTO"],      ( 5.0,  3.5, 0.0), math.radians(-20), (1, 1, 1)),
        (built["OBS_AWNING_2L"], ( 1.0, 10.5, 0.0), 0.0, (1, 1, 1)),
        (built["OBS_WIRES_2L"],  ( 8.0, 10.5, 0.0), 0.0, (1, 1, 1)),
    ], cam_pos=(-14.5, -24.0, 13.5), cam_target=(0.5, 2.2, 1.2), lens=42.0,
       out_name="kit-obstacles.png")

    # 5. Pickups (PU_SHIELD, PU_FLASH, PU_SLOWMO)
    _render_family_sheet(cam, [
        (built["PU_SHIELD"], (-1.45, 0.0, 0.0), math.radians(15), (1, 1, 1)),
        (built["PU_FLASH"],  ( 0.00, 0.0, 0.0), math.radians(15), (1, 1, 1)),
        (built["PU_SLOWMO"], ( 1.45, 0.0, 0.0), math.radians(15), (1, 1, 1)),
    ], cam_pos=(0.0, -6.4, 1.35), cam_target=(0.0, 0.0, 1.0), lens=46.0,
       out_name="kit-pickups.png", res=(1200, 560))

    # 6. Full 75 m Test Street (9:16 portrait, all 6 shophouses + props + lanterns + courier!)
    cam = lib.setup_studio_render(res=(720, 1280), bg_color=(0.95, 0.78, 0.54), warm_sun=True)
    _setup_golden_hour_world()
    sun = bpy.data.objects.get("KeySun")
    if sun:
        sun.data.energy = 4.2
        sun.data.color = (1.0, 0.80, 0.54)
        sun.rotation_euler = (math.radians(66), math.radians(8), math.radians(-52))

    street_coll = bpy.data.collections.new("FullTestStreet75m")
    bpy.context.scene.collection.children.link(street_coll)
    street_tris = 0

    # Junction at y = 0, then 5x ROAD_15 (75 m), then WALL_CLOSED at far end y = 82
    _inst(built["JUNCTION_X"], "junc_0", (0.0, 0.0, 0.0), coll=street_coll)
    street_tris += lib.tri_count(built["JUNCTION_X"])
    for i in range(5):
        _inst(built["ROAD_15"], f"road_{i}", (0.0, 14.5 + i * 15.0, 0.0), coll=street_coll)
        street_tris += lib.tri_count(built["ROAD_15"])
    _inst(built["WALL_CLOSED"], "end_wall", (0.0, 82.0, 0.15), coll=street_coll)
    street_tris += lib.tri_count(built["WALL_CLOSED"])

    shp_seq_L = ["SHP_A", "SHP_B", "SHP_C", "SHP_D", "SHP_E", "SHP_F"]
    shp_seq_R = ["SHP_C", "SHP_A", "SHP_D", "SHP_B", "SHP_F", "SHP_E"]
    for i in range(15):
        ymid = 9.5 + i * 5.0
        lk = shp_seq_L[i % len(shp_seq_L)]
        rk = shp_seq_R[i % len(shp_seq_R)]
        _inst(built[lk], f"shp_L_{i}", (-7.0, ymid, 0.15), rot_z=math.radians(90), coll=street_coll)
        _inst(built[rk], f"shp_R_{i}", ( 7.0, ymid, 0.15), rot_z=math.radians(-90), coll=street_coll)
        street_tris += lib.tri_count(built[lk]) + lib.tri_count(built[rk])

    # Poles + wire spans + cross-street wires + red lantern strings + sidewalk props!
    for side, rot_z in ((-1.0, 0.0), (1.0, math.pi)):
        px = side * 4.85
        for pi, py in enumerate((14.0, 39.0, 64.0)):
            _inst(built["POLE_WIRES"], f"pole_{side}_{pi}", (px, py, 0.15), rot_z=rot_z, coll=street_coll)
            street_tris += lib.tri_count(built["POLE_WIRES"])
        for si, sy in enumerate((26.5, 51.5)):
            _inst(built["WIRE_SPAN"], f"wire_{side}_{si}", (px, sy, 8.0), coll=street_coll)
            street_tris += lib.tri_count(built["WIRE_SPAN"])

    for ci, cy in enumerate((16.0, 41.0)):
        _inst(built["WIRE_SPAN"], f"xwire_{ci}", (0.0, cy, 8.0),
              rot_z=math.radians(90), scale=(1.0, 9.7 / 25.0, 0.65), coll=street_coll)
        street_tris += lib.tri_count(built["WIRE_SPAN"])

    for li, ly in enumerate((26.0, 42.0, 58.0)):
        _inst(built["LANTERN_STRING"], f"lantern_{li}", (0.0, ly, 5.6), coll=street_coll)
        street_tris += lib.tri_count(built["LANTERN_STRING"])

    # Sidewalk dressing: trees, parked scooters, stalls, potted plants
    prop_placements = [
        ("TREE_PLANTER",    ( 5.4, 24.0, 0.15), 0.0),
        ("TREE_PLANTER",    (-5.4, 34.0, 0.15), 0.0),
        ("SCOOTERS_PARKED", ( 5.7, 17.5, 0.15), math.radians(-80)),
        ("SCOOTERS_PARKED", (-5.7, 29.0, 0.15), math.radians(80)),
        ("STALL_SIDE",      (-5.8, 19.5, 0.15), math.radians(90)),
        ("PLANTS_POTS",     ( 5.9, 13.0, 0.15), 0.0),
    ]
    for idx, (pk, loc, rz) in enumerate(prop_placements):
        _inst(built[pk], f"prop_{idx}", loc, rot_z=rz, coll=street_coll)
        street_tris += lib.tri_count(built[pk])

    # Courier running down centre lane
    courier_glb = os.path.join(ROOT, "public", "assets", "characters", "courier_female.glb")
    if os.path.exists(courier_glb):
        bpy.ops.import_scene.gltf(filepath=courier_glb)
        for o in list(bpy.context.selected_objects):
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
                o.location = Vector((0.0, 12.0, 0.0))
                o.rotation_euler = (0.0, 0.0, math.radians(180))

    print(f"=== FULL 75M TEST STREET TOTAL: {street_tris:,} tris (cap <= 120,000) ===")
    lib.aim_camera(cam, pos=(0.0, 7.2, 2.75), target=(0.0, 32.0, 2.2), lens=28.0)
    lib.render_to(os.path.join(lib.PREVIEW_DIR, "kit-street-test.png"))
    return over_caps


if __name__ == "__main__":
    run(bake_ao=True, ao_samples=12, do_export=True, do_previews=True)
