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


def _load_rgba(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size[0], img.size[1]
    import numpy as np
    arr = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    bpy.data.images.remove(img)
    # Blender image pixels are bottom-to-top linear/sRGB floats depending on colorspace; PNG loads as sRGB->linear, convert back or use PIL if available
    return w, h, arr.reshape(h, w, 4)


def _save_rgb_np(srgb_hw3, path):
    import numpy as np
    h, w, _ = srgb_hw3.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    # Blender Image.pixels stores scene-linear floats and converts to sRGB on PNG save
    rgba[..., :3] = _srgb_to_lin(srgb_hw3)
    img = bpy.data.images.new("_tmp_out", width=w, height=h, alpha=False)
    img.colorspace_settings.name = "sRGB"
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def _lin_to_srgb(x):
    import numpy as np
    x = np.clip(x, 0.0, 1.0)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1.0 / 2.4) - 0.055)


def _srgb_to_lin(x):
    import numpy as np
    x = np.clip(x, 0.0, 1.0)
    return np.where(x <= 0.04045, x / 12.92, np.power((x + 0.055) / 1.055, 2.4))


def _composite(path):
    try:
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
    except ImportError:
        import numpy as np
        w, h, fg = _load_rgba(path)
        fg_srgb = _lin_to_srgb(fg[..., :3])
        alpha = fg[..., 3:4]
        # Note: row 0 in Blender pixels is bottom of image
        ys = np.linspace(1.0, 0.0, h, dtype=np.float32)[:, None, None]
        top = np.array([196, 214, 228], dtype=np.float32) / 255.0
        mid = np.array([226, 230, 228], dtype=np.float32) / 255.0
        bot = np.array([240, 232, 218], dtype=np.float32) / 255.0
        bg = np.where(ys < 0.55, top + (mid - top) * (ys / 0.55), mid + (bot - mid) * ((ys - 0.55) / 0.45))
        out = fg_srgb * alpha + bg * (1.0 - alpha)
        _save_rgb_np(out, path)


def strip(paths, out):
    try:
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
    except ImportError:
        import numpy as np
        arrs = [_lin_to_srgb(_load_rgba(p)[2][..., :3]) for p in paths]
        _save_rgb_np(np.concatenate(arrs, axis=1), out)
    for p in paths:
        os.remove(p)


def compare(ref, renders, out):
    """Reference sheet on top, our renders scaled into one row below."""
    try:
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
    except ImportError:
        import numpy as np
        rw, rh, r_arr = _load_rgba(ref)
        r_rgb = _lin_to_srgb(r_arr[..., :3])
        row_arrs = []
        for p in renders:
            iw, ih, ia = _load_rgba(p)
            irgb = _lin_to_srgb(ia[..., :3])
            nw = max(1, int(iw * rh / ih))
            yi = (np.linspace(0, ih - 1, rh)).astype(np.int32)
            xi = (np.linspace(0, iw - 1, nw)).astype(np.int32)
            row_arrs.append(irgb[yi][:, xi])
        bot_row = np.concatenate(row_arrs, axis=1)
        W = max(rw, bot_row.shape[1])
        sheet = np.ones((rh * 2, W, 3), dtype=np.float32)
        sheet[rh:, :rw] = r_rgb
        sheet[:rh, :bot_row.shape[1]] = bot_row
        _save_rgb_np(sheet, out)
