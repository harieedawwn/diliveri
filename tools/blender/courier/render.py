"""Preview renders (Cycles CPU) composited on a pale sky gradient like the model sheets."""
import math
import os
import bpy
from mathutils import Vector

TARGET = Vector((0, 0, 0.80))


def setup(samples=48, res=(900, 1000)):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    world = bpy.data.worlds.new("Sky")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.62, 0.72, 0.85, 1)
    bg.inputs["Strength"].default_value = 0.55
    sc.world = world
    _light("key", "SUN", (math.radians(48), 0, math.radians(-28)), 3.2, (1.0, 0.86, 0.70), angle=12)
    _light("rim", "SUN", (math.radians(65), 0, math.radians(160)), 1.6, (1.0, 0.80, 0.62), angle=8)
    _light("fill", "SUN", (math.radians(70), 0, math.radians(60)), 0.5, (0.75, 0.82, 1.0), angle=30)
    bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0))
    ground = bpy.context.object
    ground.name = "ShadowCatcher"
    ground.is_shadow_catcher = True
    cam = bpy.data.cameras.new("Cam")
    cam.sensor_fit = "VERTICAL"
    cam.sensor_height = 24
    cam.lens = 55
    co = bpy.data.objects.new("Cam", cam)
    sc.collection.objects.link(co)
    sc.camera = co
    return co


def _light(name, kind, rot, energy, color, angle=10):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = color
    ld.angle = math.radians(angle)
    o = bpy.data.objects.new(name, ld)
    o.rotation_euler = rot
    bpy.context.scene.collection.objects.link(o)


def aim(cam, az_deg, dist=4.4, height=1.05, target=TARGET):
    a = math.radians(az_deg)
    cam.location = target + Vector((math.sin(a) * dist, -math.cos(a) * dist, height - target.z))
    d = target - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def shot(path):
    sc = bpy.context.scene
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    _composite(path)


def _composite(path):
    from PIL import Image
    fg = Image.open(path).convert("RGBA")
    w, h = fg.size
    bg = Image.new("RGBA", (w, h))
    top, mid, bot = (196, 214, 228), (226, 230, 228), (240, 232, 218)
    px = bg.load()
    for y in range(h):
        t = y / (h - 1)
        a, b, f = (top, mid, t / 0.55) if t < 0.55 else (mid, bot, (t - 0.55) / 0.45)
        c = tuple(int(a[i] + (b[i] - a[i]) * f) for i in range(3)) + (255,)
        for x in range(w):
            px[x, y] = c
    bg.alpha_composite(fg)
    bg.convert("RGB").save(path)


def strip(paths, out):
    from PIL import Image
    ims = [Image.open(p) for p in paths]
    w = sum(i.size[0] for i in ims)
    h = max(i.size[1] for i in ims)
    sheet = Image.new("RGB", (w, h))
    x = 0
    for i in ims:
        sheet.paste(i, (x, 0))
        x += i.size[0]
    sheet.save(out)
    for p in paths:
        os.remove(p)


def compare(ref, renders, out):
    """Reference sheet on top, our renders scaled into one row below."""
    from PIL import Image
    r = Image.open(ref).convert("RGB")
    ims = [Image.open(p).convert("RGB") for p in renders]
    th = r.size[1]
    row = [i.resize((int(i.size[0] * th / i.size[1]), th)) for i in ims]
    rw = sum(i.size[0] for i in row)
    W = max(r.size[0], rw)
    sheet = Image.new("RGB", (W, th * 2), (255, 255, 255))
    sheet.paste(r, (0, 0))
    x = 0
    for i in row:
        sheet.paste(i, (x, th))
        x += i.size[0]
    sheet.save(out)
