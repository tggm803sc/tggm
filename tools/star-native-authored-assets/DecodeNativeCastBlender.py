"""Decode the four derived quantized cast GLBs through the installed Blender GLTF exporter.
No source overwrite, no new art claims, license stays with original TGG sources.
"""
import bpy,sys,hashlib,json
from pathlib import Path
from mathutils import Vector
EXPECTED={"denise-household":"aeaf2410c1a8d54d3004f12671c853ded8bc759843cfbb6c9075b5b7f87522e5","ray-household":"4cdf7c247f53073e494954bb077743dd40a15d78fb410b9f9514b37e933d7e07","nia-household":"8a32607a913335c2122ea070f4585c7a847cb65106e1a453d70469a57a08e72b","city-suit-candidate":"745fe6f1ec1b4e2fe7a778cee00084c5eaa13ba4b8f982e0d8d2c66d9165162a"}
src,dst=map(Path,sys.argv[sys.argv.index("--")+1:])
assert dst.is_dir()
results=[]
for name,expected in EXPECTED.items():
 source=src/(name+".glb");target=dst/(name+"-decoded.glb")
 assert hashlib.sha256(source.read_bytes()).hexdigest()==expected and not target.exists()
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(source))
 meshes=[o for o in bpy.context.scene.objects if o.type=="MESH" and any(m.type=="ARMATURE" for m in o.modifiers)]
 rigs=[o for o in bpy.context.scene.objects if o.type=="ARMATURE"]
 assert len(meshes)==4 and len(rigs)==1 and len(rigs[0].data.bones)==62,(name,len(meshes),len(rigs))
 rig=rigs[0];rig.data.pose_position="REST";bpy.context.view_layer.update()
 coords=[o.matrix_world@Vector(corner) for o in meshes for corner in o.bound_box]
 height=max(p.z for p in coords)-min(p.z for p in coords)
 assert 1.3<height<2.1,(name,height)
 rig.data.pose_position="POSE";bpy.context.view_layer.update()
 actions=[a.name for a in bpy.data.actions]
 assert len(actions)>=7,(name,actions)
 # Smooth surface shading for review, retain all geometry, weights, and authored colors.
 for o in meshes:
  for polygon in o.data.polygons:polygon.use_smooth=True
 bpy.ops.object.select_all(action="DESELECT")
 for o in [rig]+meshes:o.select_set(True)
 bpy.context.view_layer.objects.active=rig
 bpy.ops.export_scene.gltf(filepath=str(target),use_selection=True,export_format="GLB",export_animations=True,export_animation_mode="ACTIONS",export_force_sampling=True,export_all_influences=True)
 assert target.is_file()
 results.append({"candidate":name,"height_m":height,"bone_count":len(rig.data.bones),"source_sha256":expected,"output_sha256":hashlib.sha256(target.read_bytes()).hexdigest(),"actions":actions,"geometry":"source mesh smooth shaded; final art still pending"})
print("TGG_CAST_BLENDER_RECEIPT="+json.dumps(results))
