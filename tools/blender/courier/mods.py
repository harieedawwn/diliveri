"""Modifier helpers (all applied before rigging)."""
import bpy


def solidify(obj, thick, offset=0.0):
    m = obj.modifiers.new("solid", "SOLIDIFY")
    m.thickness = thick
    m.offset = offset
    m.use_even_offset = False
    return m


def subsurf(obj, levels=1):
    m = obj.modifiers.new("subd", "SUBSURF")
    m.levels = levels
    m.render_levels = levels
    return m


def apply_all(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    old = obj.data
    obj.modifiers.clear()
    obj.data = me
    bpy.data.meshes.remove(old)


def finish(objs, levels=1):
    """Subdivide + apply every part. Parts flagged obj['nosub'] skip subdivision."""
    for o in objs:
        if not o.get("nosub"):
            subsurf(o, o.get("sub", levels))
        if o.modifiers or not o.get("nosub"):
            apply_all(o)


def tri_count(objs):
    n = 0
    for o in objs:
        for p in o.data.polygons:
            n += len(p.vertices) - 2
    return n
