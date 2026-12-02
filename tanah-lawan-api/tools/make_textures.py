"""Bake the seamless fire and dust texture tiles with Blender's procedural noise.

  python3 tools/make_textures.py                          # with the bpy module (pip install bpy)
  blender --background --python tools/make_textures.py    # or with a Blender install

Each tile is a 4D noise sampled on a torus, (cos u, sin u, cos v, sin v), so it repeats
with no seam in either direction. Writes assets/tex/fire.png and assets/tex/dust.png
(512 x 512 greyscale). The canvas thresholds them into flat comic tones at load time.
"""
import math
import os

import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "tex")
SIZE = 512


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 8
    sc.cycles.use_denoising = False
    sc.cycles.filter_width = 0.01  # no pixel filter: edge pixels must not sample past the plane, or the tile shows a seam
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    sc.view_settings.view_transform = "Standard"  # values go to the PNG untouched
    sc.view_settings.look = "None"
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "BW"
    sc.render.image_settings.color_depth = "8"
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 2.0
    cam.location = (0, 0, 2)
    sc.collection.objects.link(cam)
    sc.camera = cam
    bpy.ops.mesh.primitive_plane_add(size=2.0)
    return sc, bpy.context.active_object


def torus_coords(nt, rx, ry):
    """node sockets giving (rx cos 2pi u, rx sin 2pi u, ry cos 2pi v) and W = ry sin 2pi v"""
    N, L = nt.nodes, nt.links
    tc = N.new("ShaderNodeTexCoord")
    sep = N.new("ShaderNodeSeparateXYZ")
    L.new(tc.outputs["Generated"], sep.inputs[0])

    def trig(src, fn, r):
        m = N.new("ShaderNodeMath"); m.operation = "MULTIPLY"; m.inputs[1].default_value = 2 * math.pi
        L.new(src, m.inputs[0])
        f = N.new("ShaderNodeMath"); f.operation = fn
        L.new(m.outputs[0], f.inputs[0])
        s = N.new("ShaderNodeMath"); s.operation = "MULTIPLY"; s.inputs[1].default_value = r
        L.new(f.outputs[0], s.inputs[0])
        return s.outputs[0]

    comb = N.new("ShaderNodeCombineXYZ")
    L.new(trig(sep.outputs["X"], "COSINE", rx), comb.inputs[0])
    L.new(trig(sep.outputs["X"], "SINE", rx), comb.inputs[1])
    L.new(trig(sep.outputs["Y"], "COSINE", ry), comb.inputs[2])
    return comb.outputs[0], trig(sep.outputs["Y"], "SINE", ry)


def bake(name, build):
    sc, plane = scene()
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(build(nt), em.inputs["Color"])
    nt.links.new(em.outputs[0], out.inputs[0])
    plane.data.materials.append(mat)
    sc.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
    print("wrote", sc.render.filepath)


def fire(nt):
    # flame streaks: stretched tall (small ry), turbulent, with a second finer layer
    vec, w = torus_coords(nt, 1.3, 0.45)
    n1 = nt.nodes.new("ShaderNodeTexNoise"); n1.noise_dimensions = "4D"
    n1.inputs["Scale"].default_value = 1.6
    n1.inputs["Detail"].default_value = 5.0
    n1.inputs["Roughness"].default_value = 0.58
    n1.inputs["Distortion"].default_value = 1.1
    nt.links.new(vec, n1.inputs["Vector"]); nt.links.new(w, n1.inputs["W"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")  # stretch contrast so thresholds bite
    ramp.color_ramp.elements[0].position = 0.3
    ramp.color_ramp.elements[1].position = 0.7
    nt.links.new(n1.outputs["Fac"], ramp.inputs[0])
    return ramp.outputs[0]


def dust(nt):
    # billows: smooth voronoi cells warped by fbm noise, isotropic
    vec, w = torus_coords(nt, 0.9, 0.9)
    warp = nt.nodes.new("ShaderNodeTexNoise"); warp.noise_dimensions = "4D"
    warp.inputs["Scale"].default_value = 1.4
    warp.inputs["Detail"].default_value = 3.0
    nt.links.new(vec, warp.inputs["Vector"]); nt.links.new(w, warp.inputs["W"])
    mix = nt.nodes.new("ShaderNodeVectorMath"); mix.operation = "MULTIPLY_ADD"
    mix.inputs[1].default_value = (0.55, 0.55, 0.55)
    nt.links.new(warp.outputs["Color"], mix.inputs[0]); nt.links.new(vec, mix.inputs[2])
    vor = nt.nodes.new("ShaderNodeTexVoronoi"); vor.voronoi_dimensions = "4D"; vor.feature = "SMOOTH_F1"
    vor.inputs["Scale"].default_value = 2.2
    vor.inputs["Smoothness"].default_value = 0.6
    nt.links.new(mix.outputs[0], vor.inputs["Vector"]); nt.links.new(w, vor.inputs["W"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.05
    ramp.color_ramp.elements[1].position = 0.75
    nt.links.new(vor.outputs["Distance"], ramp.inputs[0])
    return ramp.outputs[0]


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    bake("fire", fire)
    bake("dust", dust)
