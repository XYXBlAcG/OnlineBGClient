"""Low-poly cartoon toy plane for the flight-chess 3D scene, built in headless Blender.

Run: /Applications/Blender.app/Contents/MacOS/Blender -b --python scripts/blender/build_toy_plane.py
then export_plane_joined.py and copy out/toy_plane_joined.glb to
src/assets/scene3d/models/toy_plane.glb.
Nose points to Blender -Y (=> glTF +Z after Y-up export).
"""
import bpy
import bmesh
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_common import reset_scene, make_material, link_object, apply_scale, mesh_stats, export_glb, activate

OUT = os.environ.get("BLENDER_OUT", os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"))
os.makedirs(OUT, exist_ok=True)
t_start = time.time()
reset_scene()

# ---- materials -------------------------------------------------------------
M_PAINT = make_material("M_PlanePaint", (0.72, 0.10, 0.09), metallic=0.0, roughness=0.32, **{"Coat Weight": 0.5, "Coat Roughness": 0.08})
M_CREAM = make_material("M_PlaneCream", (0.90, 0.84, 0.68), metallic=0.0, roughness=0.42)
M_BRASS = make_material("M_MetalBrass", (0.92, 0.66, 0.28), metallic=1.0, roughness=0.22)
M_GLASS = make_material("M_GlassCanopy", (0.55, 0.80, 0.95), metallic=0.0, roughness=0.04, **{"Transmission Weight": 0.92, "IOR": 1.45, "Coat Weight": 0.3})
M_RUBBER = make_material("M_Rubber", (0.035, 0.035, 0.04), metallic=0.0, roughness=0.82)
M_LAMP = make_material("M_NavLight", (1.0, 0.42, 0.25), metallic=0.0, roughness=0.3, **{"Emission Color": (1.0, 0.42, 0.25, 1.0), "Emission Strength": 4.0})


def add_sphere(name, mat, loc, scale, segments=24, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1.0, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    apply_scale(obj)
    return link_object(obj, mat)


def add_cone(name, mat, loc, r1, depth, rot=(0, 0, 0), vertices=16):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=0.0, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    return link_object(obj, mat)


def add_cylinder(name, mat, loc, radius, depth, rot=(0, 0, 0), vertices=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    return link_object(obj, mat)


def add_torus(name, mat, loc, major, minor, rot=(0, 0, 0), major_seg=20, minor_seg=8):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=major_seg, minor_segments=minor_seg, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    return link_object(obj, mat)


def wing_slab(name, mat, outline_xz, thickness, bevel, loc):
    """Extruded flat slab from an outline drawn in the X (span) / Y (chord) plane; thickness on Z."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bottom = [bm.verts.new((x, y, -thickness / 2)) for x, y in outline_xz]
    top = [bm.verts.new((x, y, thickness / 2)) for x, y in outline_xz]
    bm.faces.new(list(reversed(bottom)))
    bm.faces.new(top)
    n = len(outline_xz)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bottom[i], bottom[j], top[j], top[i]))
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = bevel
    mod.segments = 2
    mod.limit_method = "ANGLE"
    return link_object(obj, mat, angle_deg=40)


# ---- fuselage ----------------------------------------------------------------
add_sphere("Fuselage", M_PAINT, (0, 0.02, 0.30), (0.155, 0.42, 0.155), segments=28, rings=14)
add_cone("TailCone", M_PAINT, (0, 0.44, 0.335), 0.105, 0.24, rot=(math.radians(-102), 0, 0))
# canopy: glass bubble sunk into the fuselage top
add_sphere("Canopy", M_GLASS, (0, -0.06, 0.415), (0.085, 0.155, 0.075), segments=20, rings=10)

# ---- main wing (rounded trapezoid, span along X) ------------------------------
wing = wing_slab("Wing", M_CREAM, [
    (-0.68, 0.10), (-0.58, -0.16), (-0.18, -0.22), (0.18, -0.22),
    (0.58, -0.16), (0.68, 0.10), (0.60, 0.22), (0.18, 0.28), (-0.18, 0.28), (-0.60, 0.22),
], 0.05, 0.018, (0.0, 0.05, 0.40))
# tip tanks for a toy-ish silhouette
add_sphere("TipTankL", M_PAINT, (-0.66, 0.02, 0.40), (0.045, 0.16, 0.045), segments=14, rings=8)
add_sphere("TipTankR", M_PAINT, (0.66, 0.02, 0.40), (0.045, 0.16, 0.045), segments=14, rings=8)

# ---- tail surfaces -----------------------------------------------------------
# the fin outline is drawn in the Y/Z plane and extruded along X
mesh = bpy.data.meshes.new("Fin")
bm = bmesh.new()
outline = [(0.30, 0.40), (0.56, 0.42), (0.58, 0.66), (0.46, 0.76), (0.34, 0.58)]  # (y, z), rear of fuselage
half = 0.022
left = [bm.verts.new((-half, y, z)) for y, z in outline]
right = [bm.verts.new((half, y, z)) for y, z in outline]
bm.faces.new(left)
bm.faces.new(list(reversed(right)))
n = len(outline)
for i in range(n):
    j = (i + 1) % n
    bm.faces.new((left[i], right[i], right[j], left[j]))
bm.normal_update()
bm.to_mesh(mesh)
bm.free()
fin = bpy.data.objects.new("Fin", mesh)
bpy.context.scene.collection.objects.link(fin)
bev = fin.modifiers.new("Bevel", "BEVEL")
bev.width = 0.012
bev.segments = 2
bev.limit_method = "ANGLE"
link_object(fin, M_PAINT, angle_deg=40)

tail = wing_slab("Tailplane", M_CREAM, [
    (-0.28, 0.45), (-0.20, 0.40), (0.20, 0.40), (0.28, 0.45),
    (0.28, 0.54), (0.20, 0.58), (-0.20, 0.58), (-0.28, 0.54),
], 0.036, 0.012, (0.0, 0.0, 0.455))

# ---- wing engines + spinners -------------------------------------------------
for side, tag in ((-1, "L"), (1, "R")):
    add_cylinder(f"Engine{tag}", M_BRASS, (side * 0.30, -0.03, 0.365), 0.064, 0.24, rot=(math.radians(90), 0, 0))
    add_cone(f"Spinner{tag}", M_BRASS, (side * 0.30, -0.205, 0.365), 0.064, 0.14, rot=(math.radians(-90), 0, 0))
    # two-blade propeller (flattened spheres, cheap to model)
    for k, ang in enumerate((0.0, math.pi)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6, radius=1.0, location=(side * 0.30, -0.29, 0.365), rotation=(0, ang, 0))
        blade = bpy.context.object
        blade.name = f"Prop{tag}{k}"
        blade.scale = (0.032, 0.012, 0.20)
        apply_scale(blade)
        link_object(blade, M_PAINT)
    add_sphere(f"PropHub{tag}", M_BRASS, (side * 0.30, -0.30, 0.365), (0.035, 0.035, 0.035), segments=12, rings=6)

# ---- landing gear ------------------------------------------------------------
for side, tag in ((-1, "L"), (1, "R")):
    add_cylinder(f"Strut{tag}", M_BRASS, (side * 0.19, -0.06, 0.245), 0.018, 0.18, rot=(0, side * math.radians(18), 0), vertices=10)
    add_torus(f"Wheel{tag}", M_RUBBER, (side * 0.225, -0.06, 0.165), 0.062, 0.032, rot=(0, math.radians(90), 0))
    add_cylinder(f"Hub{tag}", M_BRASS, (side * 0.225, -0.06, 0.165), 0.030, 0.07, rot=(0, math.radians(90), 0), vertices=12)
add_cylinder("TailWheelStrut", M_BRASS, (0.0, 0.48, 0.21), 0.012, 0.12, vertices=8)
add_torus("TailWheel", M_RUBBER, (0.0, 0.48, 0.15), 0.035, 0.018, rot=(0, math.radians(90), 0), major_seg=14, minor_seg=6)

# ---- nav lights --------------------------------------------------------------
add_sphere("NavLightL", M_LAMP, (-0.70, 0.02, 0.40), (0.028, 0.028, 0.028), segments=10, rings=6)
add_sphere("NavLightR", M_LAMP, (0.70, 0.02, 0.40), (0.028, 0.028, 0.028), segments=10, rings=6)

# ---- root empty, join into a few objects? keep separate objects under one empty for inspectability
root = bpy.data.objects.new("ToyPlane", None)
bpy.context.scene.collection.objects.link(root)
for obj in list(bpy.context.scene.objects):
    if obj.type == "MESH" and obj.parent is None:
        obj.parent = root

verts, faces, tris = mesh_stats()
t_build = time.time() - t_start
print(f"[plane] objects={len([o for o in bpy.context.scene.objects if o.type=='MESH'])} materials={len(bpy.data.materials)} verts={verts} faces={faces} tris={tris} build={t_build:.2f}s")

# ---- save .blend -------------------------------------------------------------
blend_path = os.path.join(OUT, "toy_plane.blend")
t0 = time.time()
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
print(f"[plane] saved {blend_path} ({os.path.getsize(blend_path)/1024:.1f} KB) in {time.time()-t0:.2f}s")

# ---- export glb variants -----------------------------------------------------
for name, kwargs in [
    ("toy_plane.glb", {}),
    ("toy_plane_draco.glb", dict(export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)),
    ("toy_plane_meshopt.glb", dict(export_meshopt_compression_enable=True)),
]:
    path = os.path.join(OUT, name)
    dt = export_glb(path, **kwargs)
    print(f"[plane] exported {name}: {os.path.getsize(path)/1024:.1f} KB in {dt:.2f}s")
print(f"[plane] total {time.time()-t_start:.2f}s")
