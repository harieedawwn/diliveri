"""Source materials used for baking, and the final exported materials."""
import bpy

_cache = {}


def _principled(mat):
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    return nt, bsdf


def flat(key, color, rough=0.78, fabric=0.0, color2=None, emit=0.0, spec=0.35):
    """Flat-colour source material. fabric>0 adds a woven bump; color2 = gradient along 'grad' attr."""
    name = f"src_{key}"
    if name in _cache:
        return _cache[name]
    mat = bpy.data.materials.new(name)
    nt, bsdf = _principled(mat)
    bsdf.inputs["Roughness"].default_value = rough
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec
    if color2:
        attr = nt.nodes.new("ShaderNodeAttribute")
        attr.attribute_name = "grad"
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = color
        ramp.color_ramp.elements[1].color = color2
        ramp.color_ramp.elements[0].position = 0.35
        nt.links.new(attr.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = color
    if fabric > 0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        wave1 = nt.nodes.new("ShaderNodeTexWave")
        wave1.inputs["Scale"].default_value = 140.0
        wave1.inputs["Distortion"].default_value = 1.5
        wave2 = nt.nodes.new("ShaderNodeTexWave")
        wave2.bands_direction = "Y"
        wave2.inputs["Scale"].default_value = 140.0
        wave2.inputs["Distortion"].default_value = 1.5
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 18.0
        mix = nt.nodes.new("ShaderNodeMath")
        mix.operation = "ADD"
        mix2 = nt.nodes.new("ShaderNodeMath")
        mix2.operation = "ADD"
        for w in (wave1, wave2, noise):
            nt.links.new(tc.outputs["Object"], w.inputs["Vector"])
        nt.links.new(wave1.outputs["Fac"], mix.inputs[0])
        nt.links.new(wave2.outputs["Fac"], mix.inputs[1])
        nt.links.new(mix.outputs[0], mix2.inputs[0])
        nt.links.new(noise.outputs["Fac"], mix2.inputs[1])
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = fabric
        bump.inputs["Distance"].default_value = 0.002
        nt.links.new(mix2.outputs[0], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    if emit > 0:
        bsdf.inputs["Emission Color"].default_value = color
        bsdf.inputs["Emission Strength"].default_value = emit
    _cache[name] = mat
    return mat


def eye_mat(color, name="EyeMat"):
    """Crisp warm-cream matte eye material with ZERO emissive glow (never blooms!)."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    nt, bsdf = _principled(mat)
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Emission Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.65
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.2
    return mat


def glow(color, strength=1.1, name="Glow"):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    nt, bsdf = _principled(mat)
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Emission Color"].default_value = color
    bsdf.inputs["Emission Strength"].default_value = strength
    bsdf.inputs["Roughness"].default_value = 0.45
    return mat


def wing(color):
    """Plush warm coral-to-cream feather wing material driven by 'Col' vertex colours."""
    mat = bpy.data.materials.new("WingGlow")
    nt, bsdf = _principled(mat)
    ca = nt.nodes.new("ShaderNodeVertexColor")
    ca.layer_name = "Col"
    nt.links.new(ca.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ca.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(ca.outputs["Alpha"], bsdf.inputs["Alpha"])
    bsdf.inputs["Emission Strength"].default_value = 0.55
    bsdf.inputs["Roughness"].default_value = 0.58
    mat.surface_render_method = "BLENDED"
    mat.use_backface_culling = False
    return mat


def _gltf_output_group():
    name = "glTF Material Output"
    if name in bpy.data.node_groups:
        return bpy.data.node_groups[name]
    g = bpy.data.node_groups.new(name, "ShaderNodeTree")
    g.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    return g


def atlas(base_img, orm_img, nrm_img):
    """Final exported material: base colour + ORM + normal atlas."""
    mat = bpy.data.materials.new("CourierAtlas")
    nt, bsdf = _principled(mat)
    tb = nt.nodes.new("ShaderNodeTexImage")
    tb.image = base_img
    to = nt.nodes.new("ShaderNodeTexImage")
    to.image = orm_img
    to.image.colorspace_settings.name = "Non-Color"
    tn = nt.nodes.new("ShaderNodeTexImage")
    tn.image = nrm_img
    tn.image.colorspace_settings.name = "Non-Color"
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tb.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(to.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.3
    grp = nt.nodes.new("ShaderNodeGroup")
    grp.node_tree = _gltf_output_group()
    nt.links.new(sep.outputs["Red"], grp.inputs["Occlusion"])
    return mat
