"""Shared helpers for the headless Blender feasibility experiment (Blender 5.2)."""
import bpy
import bmesh
import math
import time


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, base_color, metallic=0.0, roughness=0.5, **inputs):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    for key, value in inputs.items():
        if key not in bsdf.inputs:
            raise KeyError(f"Principled BSDF has no input {key!r}")
        sock = bsdf.inputs[key]
        if isinstance(value, (int, float)) and hasattr(sock.default_value, "__len__"):
            sock.default_value = (value, value, value, 1.0) if len(sock.default_value) == 4 else (value,) * len(sock.default_value)
        else:
            sock.default_value = value
    return mat


def link_object(obj, mat, smooth=True, angle_deg=42.0):
    if mat is not None:
        obj.data.materials.append(mat)
    if smooth and obj.type == "MESH":
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        try:
            obj.data.set_sharp_from_angle(angle=math.radians(angle_deg))
        except Exception as exc:  # pragma: no cover
            print("set_sharp_from_angle unavailable:", exc)
        obj.data.update()
    return obj


def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def apply_scale(obj):
    activate(obj)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)


def mesh_stats():
    verts = tris = faces = 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        verts += len(mesh.vertices)
        tris += len(mesh.loop_triangles)
        faces += len(mesh.polygons)
        evaluated.to_mesh_clear()
    return verts, faces, tris


def export_glb(path, **overrides):
    t0 = time.time()
    activate_kwargs = dict(
        filepath=path,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_animations=False,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_tangents=False,
        export_extras=False,
    )
    activate_kwargs.update(overrides)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(**activate_kwargs)
    return time.time() - t0
