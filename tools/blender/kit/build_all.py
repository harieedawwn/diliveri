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
    # Obstacles v2 (caps x1.5 from v1; OBS_WIRES replaced by OBS_GATE)
    ("OBS_MANHOLE",   "obstacles", "obstacles", 1800, obstacles.build_obs_manhole, None, "Open manhole + 4 tall cones + hazard board + amber beacons (low)"),
    ("OBS_BARRIER",   "obstacles", "obstacles", 1800, obstacles.build_obs_barrier, None, "Bold red/white sawhorse hurdle + yellow rail + 2 amber lamps (low)"),
    ("OBS_AWNING",    "obstacles", "obstacles", 1200, obstacles.build_obs_awning, None, "1-lane bold blue/white overhead tarp, bottom >= 1.38m"),
    ("OBS_AWNING_2L", "obstacles", "obstacles", 1200, obstacles.build_obs_awning_2l, None, "2-lane bold blue/white overhead tarp, bottom >= 1.38m"),
    ("OBS_GATE",      "obstacles", "obstacles", 1200, obstacles.build_obs_gate, None, "1-lane red/white steel height-limit gate + 2,0m sign, bottom 1.25m"),
    ("OBS_GATE_2L",   "obstacles", "obstacles", 1200, obstacles.build_obs_gate_2l, None, "2-lane red/white steel height-limit gate + 2,0m signs, bottom 1.25m"),
    ("OBS_CART",      "obstacles", "obstacles", 2250, obstacles.build_obs_cart, None, "Chunky fruit vendor cart + wide red umbrella (full)"),
    ("OBS_TRUCK",     "obstacles", "obstacles", 3750, obstacles.build_obs_truck, None, "Bold light-blue/white 5.7m flatbed + hazard bumpers + tarp crates (full)"),
    ("OBS_MOTO",      "obstacles", "obstacles", 3000, obstacles.build_obs_moto, None, "Chunky oncoming scooter + delivery box + rider + emissive headlight (full)"),
    # Pickups v2 (+ COIN_TIP)
    ("PU_SHIELD", "pickups", "pickups", 600, pickups.build_pu_shield, None, "Gold shield with teal emissive trim (spins at y=1.0m)"),
    ("PU_FLASH",  "pickups", "pickups", 600, pickups.build_pu_flash, None, "Faceted glowing gold lightning bolt (spins at y=1.0m)"),
    ("PU_SLOWMO", "pickups", "pickups", 600, pickups.build_pu_slowmo, None, "Teal/brass hourglass with sand (spins at y=1.0m)"),
    ("COIN_TIP",  "pickups", "pickups", 120, pickups.build_coin_tip, None, "Gold tip coin 0.5m diameter with embossed parcel icon, pivot centre"),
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
            json.dump({"version": 2, "modules": manifest}, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"[manifest] wrote {manifest_path} ({len(manifest)} modules)")

    if not do_previews:
        return over_caps

    # Hide master objects while staging preview sheets
    for obj in built.values():
        obj.hide_render = True
        obj.hide_viewport = True

    cam = lib.setup_studio_render(res=(1400, 820), bg_color=(0.82, 0.81, 0.79), warm_sun=True)

    # 1. Obstacles v2 sheet (all 7 + 2L variants: OBS_GATE replaces OBS_WIRES)
    _render_family_sheet(cam, [
        (built["OBS_MANHOLE"],   (-6.5, -4.0, 0.0), 0.0, (1, 1, 1)),
        (built["OBS_BARRIER"],   (-1.5, -4.0, 0.0), 0.0, (1, 1, 1)),
        (built["OBS_AWNING"],    ( 3.5, -4.0, 0.0), 0.0, (1, 1, 1)),
        (built["OBS_GATE"],      ( 8.5, -4.0, 0.0), 0.0, (1, 1, 1)),
        (built["OBS_CART"],      (-6.5,  3.5, 0.0), 0.0, (1, 1, 1)),
        (built["OBS_TRUCK"],     (-0.5,  3.5, 0.0), math.radians(-20), (1, 1, 1)),
        (built["OBS_MOTO"],      ( 5.0,  3.5, 0.0), math.radians(-20), (1, 1, 1)),
        (built["OBS_AWNING_2L"], ( 0.0, 10.5, 0.0), 0.0, (1, 1, 1)),
        (built["OBS_GATE_2L"],   ( 7.5, 10.5, 0.0), 0.0, (1, 1, 1)),
    ], cam_pos=(-14.5, -24.0, 13.5), cam_target=(0.5, 2.2, 1.2), lens=42.0,
       out_name="kit-obstacles-v2.png")

    # 2. Pickups v2 sheet (PU_SHIELD, PU_FLASH, PU_SLOWMO, COIN_TIP)
    _render_family_sheet(cam, [
        (built["PU_SHIELD"], (-1.85, 0.0, 0.0), math.radians(15), (1, 1, 1)),
        (built["PU_FLASH"],  (-0.62, 0.0, 0.0), math.radians(15), (1, 1, 1)),
        (built["PU_SLOWMO"], ( 0.62, 0.0, 0.0), math.radians(15), (1, 1, 1)),
        (built["COIN_TIP"],  ( 1.85, 0.0, 1.0), math.radians(20), (1, 1, 1)),
    ], cam_pos=(0.0, -6.8, 1.35), cam_target=(0.0, 0.0, 1.0), lens=46.0,
       out_name="kit-pickups-v2.png", res=(1280, 560))

    # 3. In-game style 9:16 frame with 3 obstacle rows + tip coin arc + courier
    cam = lib.setup_studio_render(res=(720, 1280), bg_color=(0.95, 0.78, 0.54), warm_sun=True)
    _setup_golden_hour_world()
    sun = bpy.data.objects.get("KeySun")
    if sun:
        sun.data.energy = 4.2
        sun.data.color = (1.0, 0.80, 0.54)
        sun.rotation_euler = (math.radians(66), math.radians(8), math.radians(-52))

    street_coll = bpy.data.collections.new("FullTestStreetV2")
    bpy.context.scene.collection.children.link(street_coll)
    street_tris = 0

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

    for li, ly in enumerate((26.0, 44.0, 62.0)):
        _inst(built["LANTERN_STRING"], f"lantern_{li}", (0.0, ly, 5.6), coll=street_coll)
        street_tris += lib.tri_count(built["LANTERN_STRING"])

    # 3 distinct obstacle rows down the 3 lanes (x = -3, 0, +3) so 60m readability is unmistakable!
    # Row 1 (y = 21m): OBS_BARRIER (left), OBS_GATE (centre), OBS_MANHOLE (right)
    _inst(built["OBS_BARRIER"], "obs_r1_l", (-3.0, 21.0, 0.0), coll=street_coll)
    _inst(built["OBS_GATE"],    "obs_r1_c", ( 0.0, 21.0, 0.0), coll=street_coll)
    _inst(built["OBS_MANHOLE"], "obs_r1_r", ( 3.0, 21.0, 0.0), coll=street_coll)
    # Row 2 (y = 35m): OBS_TRUCK (left), OBS_AWNING_2L (centre+right)
    _inst(built["OBS_TRUCK"],     "obs_r2_l",  (-3.0, 35.0, 0.0), coll=street_coll)
    _inst(built["OBS_AWNING_2L"], "obs_r2_cr", ( 1.5, 35.0, 0.0), coll=street_coll)
    # Row 3 (y = 50m): OBS_CART (left), OBS_MOTO (centre), OBS_GATE (right)
    _inst(built["OBS_CART"], "obs_r3_l", (-3.0, 50.0, 0.0), coll=street_coll)
    _inst(built["OBS_MOTO"], "obs_r3_c", ( 0.0, 50.0, 0.0), coll=street_coll)
    _inst(built["OBS_GATE"], "obs_r3_r", ( 3.0, 50.0, 0.0), coll=street_coll)

    # Tip coin trail leading into the centre lane + jump arc over left barrier
    for ci, cy in enumerate((15.0, 16.5, 18.0, 24.5, 26.5, 28.5)):
        _inst(built["COIN_TIP"], f"coin_{ci}", (0.0, cy, 0.85), rot_z=math.radians(ci * 25), coll=street_coll)

    # Courier running down centre lane
    courier_glb = os.path.join(ROOT, "public", "assets", "characters", "courier_female.glb")
    if os.path.exists(courier_glb):
        bpy.ops.import_scene.gltf(filepath=courier_glb)
        for o in list(bpy.context.selected_objects):
            if "wing" in o.name.lower():
                o.hide_render = True
                o.hide_viewport = True
            if o.type == "ARMATURE" and o.animation_data:
                o.animation_data.use_nla = False
                act = bpy.data.actions.get("run")
                if act:
                    o.animation_data.action = act
                    if hasattr(o.animation_data, "action_slot") and len(act.slots) > 0:
                        o.animation_data.action_slot = act.slots[0]
                    bpy.context.scene.frame_set(4)
            if o.parent is None:
                o.rotation_mode = "XYZ"
                o.location = Vector((0.0, 12.0, 0.0))
                o.rotation_euler = (0.0, 0.0, math.radians(180))

    print(f"=== FULL 75M TEST STREET V2 TOTAL: {street_tris:,} tris (cap <= 120,000) ===")
    lib.aim_camera(cam, pos=(0.0, 7.2, 2.75), target=(0.0, 32.0, 2.2), lens=28.0)
    lib.render_to(os.path.join(lib.PREVIEW_DIR, "kit-obstacles-ingame-v2.png"))
    return over_caps


if __name__ == "__main__":
    run(bake_ao=True, ao_samples=12, do_export=True, do_previews=True)
