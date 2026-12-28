"""Open toy_plane.blend, collapse all mesh objects into one mesh (6 material slots => 6 primitives), re-export."""
import bpy, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_common import export_glb, mesh_stats

OUT = os.environ.get("BLENDER_OUT", os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"))
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUT, "toy_plane.blend"))
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
# apply bevel modifiers before joining so the joined source stays faithful
for o in meshes:
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=m.name)
        except Exception as exc:
            print("modifier apply failed", o.name, m.name, exc)
bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.join()
joined = bpy.context.object
joined.name = "ToyPlane"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
# drop unused TEXCOORD to measure UV-free payload
v, f, t = mesh_stats()
print(f"[joined] objects=1 materials={len(joined.data.materials)} verts={v} faces={f} tris={t}")
for name, kw in [("toy_plane_joined.glb", {}), ("toy_plane_joined_draco.glb", dict(export_draco_mesh_compression_enable=True))]:
    p = os.path.join(OUT, name)
    dt = export_glb(p, **kw)
    print(f"[joined] {name}: {os.path.getsize(p)/1024:.1f} KB in {dt:.2f}s")
