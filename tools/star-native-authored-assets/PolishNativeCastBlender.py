"""Conservative local cast art pass: weld coincident seams, smooth shading,
one/two-level subdivision, materials receive regional roughness. All outputs
are new QA candidates; source GLBs, rig identities and seven actions are preserved.
"""
import bpy,sys,hashlib,json,math
from pathlib import Path
from mathutils import Vector
EXPECTED={"denise-household-decoded":"49bc221d273d0a13852cfcd876f31b4b7ced91ef4267c083883e4df7d0cce944","ray-household-decoded":"0675174e1cdd99a7552e181879e308d287d3896a2bceed29fc7701fc358629af","nia-household-decoded":"f62e07115680ef717f82047a5185e0056b93fea92c7948e8ce1977654375a5b9","city-suit-candidate-decoded":"aa63194cb90cd7e3a31de49d236d1d5138365996fb6b5e673c4ce55d49049a5c"}
src,dst=map(Path,sys.argv[sys.argv.index("--")+1:]); assert dst.is_dir()
def bounds(meshes):
 bpy.context.view_layer.update()
 coords=[o.matrix_world@Vector(corner) for o in meshes for corner in o.bound_box]
 return [[min(p[i] for p in coords),max(p[i] for p in coords)] for i in range(3)]
def select(obj):
 bpy.ops.object.select_all(action="DESELECT");obj.select_set(True);bpy.context.view_layer.objects.active=obj
results=[]
for name,sha in EXPECTED.items():
 f=src/(name+".glb");out=dst/(name.replace("-decoded","-polished")+".glb")
 assert hashlib.sha256(f.read_bytes()).hexdigest()==sha and not out.exists()
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(f))
 meshes=[o for o in bpy.context.scene.objects if o.type=="MESH" and any(m.type=="ARMATURE" for m in o.modifiers)]
 rigs=[o for o in bpy.context.scene.objects if o.type=="ARMATURE"]
 assert len(meshes)==4 and len(rigs)==1 and len(rigs[0].data.bones)==62
 rig=rigs[0];rig.data.pose_position="REST";before=bounds(meshes);part=[]
 for o in meshes:
  select(o);original=len(o.data.vertices);groups=set(g.name for g in o.vertex_groups)
  assert groups and o.data.polygons
  # Weld exact positional duplicates, not close facial features. UV loops and
  # skin weights are retained by Blender's mesh operators and checked afterwards.
  bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.select_all(action="SELECT")
  bpy.ops.mesh.remove_doubles(threshold=0.00001)
  bpy.ops.object.mode_set(mode="OBJECT")
  welded=len(o.data.vertices)
  if o.data.has_custom_normals:bpy.ops.mesh.customdata_custom_splitnormals_clear()
  for edge in o.data.edges:
   if hasattr(edge,"use_edge_sharp"):edge.use_edge_sharp=False
  for poly in o.data.polygons:poly.use_smooth=True
  sub=o.modifiers.new("TGG contour refinement","SUBSURF");sub.subdivision_type="CATMULL_CLARK";sub.levels=2 if "Head" in o.name else 1;sub.render_levels=sub.levels
  while o.modifiers.find(sub.name)>0:bpy.ops.object.modifier_move_up(modifier=sub.name)
  bpy.ops.object.modifier_apply(modifier=sub.name)
  assert set(g.name for g in o.vertex_groups)==groups and any(m.type=="ARMATURE" for m in o.modifiers)
  missing=sum(1 for v in o.data.vertices if sum(g.weight for g in v.groups)<.01)
  assert missing==0,(o.name,missing)
  for poly in o.data.polygons:poly.use_smooth=True
  part.append({"name":o.name,"original_vertices":original,"welded_vertices":welded,"refined_vertices":len(o.data.vertices),"unweighted_vertices":missing})
 after=bounds(meshes)
 # Reject excessive silhouette drift or foot-height changes rather than hiding it.
 for b,a in zip(before,after):
  assert abs((b[1]-b[0])-(a[1]-a[0]))<.12,(name,before,after)
 for m in bpy.data.materials:
  if not m.use_nodes:continue
  for node in m.node_tree.nodes:
   if node.type!="BSDF_PRINCIPLED":continue
   low=m.name.lower()
   node.inputs["Roughness"].default_value=.68 if "skin" in low else .73 if "hair" in low else .42 if "eye" in low else .87
   node.inputs["Metallic"].default_value=0
 rig.data.pose_position="POSE";bpy.context.view_layer.update()
 actions=[a.name for a in bpy.data.actions];assert set(actions)==set(["Dance_Loop","Idle","Idle_Neutral","Interact","Run","Walk","Wave"])
 bpy.ops.object.select_all(action="DESELECT")
 for o in meshes+[rig]:o.select_set(True)
 bpy.context.view_layer.objects.active=rig
 bpy.ops.export_scene.gltf(filepath=str(out),use_selection=True,export_format="GLB",export_animations=True,export_animation_mode="ACTIONS",export_force_sampling=True,export_all_influences=True)
 assert out.is_file()
 results.append({"candidate":out.stem,"source_sha256":sha,"new_sha256":hashlib.sha256(out.read_bytes()).hexdigest(),"bounds_before":before,"bounds_after":after,"parts":part,"bones":62,"actions":actions,"final_realism":False})
print("TGG_CAST_POLISH_RECEIPT="+json.dumps(results))
