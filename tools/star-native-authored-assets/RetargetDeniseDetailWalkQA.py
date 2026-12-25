import bpy,sys,json,hashlib,math
from pathlib import Path
from mathutils import Vector,Quaternion
root=Path(sys.argv[sys.argv.index("--")+1]).resolve()
out=root/"denise-motion-detail-v1";out.mkdir(exist_ok=False)
src=root.parent/"visual-review-07b2493b680e47258b54403717524980"/"casual-man-normalized.glb"
target=root/"denise-prototype-detail-v2"/"Denise-review.glb"
assert hashlib.sha256(target.read_bytes()).hexdigest()=="757a8f92aa413c7d899d4d2a69f8bd46ba233b9b37c0b90eb0a694e0f4ef01eb"
bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(src))
source=next(o for o in bpy.data.objects if o.type=="ARMATURE")
source_objects=set(bpy.data.objects)
walk=bpy.data.actions.get("walk");assert walk
for track in source.animation_data.nla_tracks:track.mute=True
source.animation_data.action=walk
bpy.ops.import_scene.gltf(filepath=str(target))
created=set(bpy.data.objects)-source_objects
rig=next(o for o in created if o.type=="ARMATURE")
parts=[o for o in created if o.type=="MESH" and any(m.type=="ARMATURE" and m.object==rig for m in o.modifiers)]
assert len(parts)==7
for o in source_objects:o.hide_render=True
mapping={}
for pb in rig.pose.bones:
 name=pb.name.split(":")[-1]; source_name={"Spine":"Spine02","Spine1":"Spine01","Spine2":"Spine","Neck":"neck"}.get(name,name)
 assert source_name in source.pose.bones,(name,source_name)
 mapping[pb.name]=source_name;pb.rotation_mode="QUATERNION"
def depth(b):
 n=0
 while b.parent:n+=1;b=b.parent
 return n
ordered=sorted(rig.pose.bones,key=depth)
fps=bpy.context.scene.render.fps
start,end=[int(x) for x in walk.frame_range]
assert end-start>=12
source_h=source.data.bones["Head"].head_local.z-source.data.bones["LeftFoot"].head_local.z
target_h=rig.data.bones["mixamorig:Head"].head_local.z-rig.data.bones["mixamorig:LeftFoot"].head_local.z
ratio=target_h/source_h;assert .5<ratio<1.5
scene=bpy.context.scene
source_rot_prev={}
for frame in range(start,end+1):
 scene.frame_set(frame);bpy.context.view_layer.update()
 # The source's rest-to-pose deltas, multiplied onto target bind orientations.
 desired={}
 for pb in ordered:
  sp=source.pose.bones[mapping[pb.name]]
  delta=sp.matrix.to_quaternion() @ sp.bone.matrix_local.to_quaternion().inverted()
  goal=delta @ pb.bone.matrix_local.to_quaternion()
  if pb.parent:
   relrest=pb.parent.bone.matrix_local.to_quaternion().inverted() @ pb.bone.matrix_local.to_quaternion()
   basis=(desired[pb.parent.name] @ relrest).inverted() @ goal
  else:
   basis=pb.bone.matrix_local.to_quaternion().inverted() @ goal
   travel=sp.matrix.translation-sp.bone.matrix_local.translation
   # Preserve vertical motion, no horizontal movement. Character movement owns world XY.
   pb.location=pb.bone.matrix_local.to_quaternion().inverted() @ Vector((0,0,travel.z*ratio))
   pb.keyframe_insert(data_path="location",frame=frame,group=pb.name)
  if pb.name in source_rot_prev and basis.dot(source_rot_prev[pb.name])<0:basis.negate()
  source_rot_prev[pb.name]=basis.copy();pb.rotation_quaternion=basis;desired[pb.name]=goal
  pb.keyframe_insert(data_path="rotation_quaternion",frame=frame,group=pb.name)
scene.frame_start=start;scene.frame_end=end
action=rig.animation_data.action;assert action;action.name="Denise_Walk_QA"
# Validate posed bounds and foot motion without claiming animation quality.
samples=[]
for frame in (start,(start+end)//2,end):
 scene.frame_set(frame);bpy.context.view_layer.update()
 feet=[list(rig.pose.bones["mixamorig:"+n].matrix.translation) for n in ("LeftFoot","RightFoot")]
 samples.append({"frame":frame,"feet":feet})
assert max(abs(samples[0]["feet"][0][i]-samples[1]["feet"][0][i]) for i in range(3))>.01
scene.frame_set(start)
bpy.ops.object.select_all(action="DESELECT");rig.select_set(True)
for o in parts:o.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(out/"Denise-walk-review.glb"),export_format="GLB",use_selection=True,export_animations=True,export_animation_mode="ACTIVE_ACTIONS",export_morph=False)
assert (out/"Denise-walk-review.glb").stat().st_size>100000
# Camera validation of animation stills at different phases.
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat("-Z","Y").to_euler()
for name,loc,power in [("key",(2,-3,3),650),("fill",(-3,-2,2),420),("rim",(1,2,3),500)]:
 d=bpy.data.lights.new(name,"AREA");d.energy=power;d.size=3;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=loc;aim(o,(0,0,.9))
camera=bpy.data.objects.new("review",bpy.data.cameras.new("review"));scene.collection.objects.link(camera);scene.camera=camera;camera.data.type="ORTHO";camera.data.ortho_scale=2.5;camera.location=(2,-4,.95);aim(camera,(0,0,.95))
scene.world.color=(.22,.22,.22);scene.render.engine="CYCLES";scene.cycles.samples=16;scene.cycles.use_denoising=True;scene.render.resolution_x=720;scene.render.resolution_y=900;scene.render.resolution_percentage=100
for idx,frame in enumerate([start,start+(end-start)//4,(start+end)//2]):
 scene.frame_set(frame);scene.render.filepath=str(out/("walk-pose-"+str(idx)+".png"));bpy.ops.render.render(write_still=True)
receipt={"mapped_bones":len(mapping),"source_animation":"walk","source_sha256":hashlib.sha256(src.read_bytes()).hexdigest(),"target_sha256":hashlib.sha256(target.read_bytes()).hexdigest(),"output_sha256":hashlib.sha256((out/"Denise-walk-review.glb").read_bytes()).hexdigest(),"duration_frames":end-start,"fps":fps,"samples":samples,"native_retarget_verified":False}
(out/"walk-retarget-receipt.json").write_text(json.dumps(receipt,indent=2))
print("TGG_RETARGET="+json.dumps(receipt))
