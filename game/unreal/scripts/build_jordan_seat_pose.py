import bpy, math, json, hashlib, sys
from pathlib import Path
from mathutils import Vector, Matrix
# Run Blender in background on original approved assets only:
# blender --background --factory-startup --python build_jordan_seat_pose.py -- JORDAN_HAIR_GLB FAMILY_HOUSE_GLB NEW_REVIEW_OUTPUT
args=sys.argv[sys.argv.index('--')+1:]
if len(args)!=3:raise SystemExit('Expected approved Jordan GLB, family house GLB, and new review output directory')
src,house,root=(Path(value).resolve() for value in args)
if not src.is_file() or not house.is_file():raise SystemExit('Required original approved assets missing')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
if sha(src)!='28155ee1cd1b65e036b01d3d9f447b96fc49120d43896e227f511169ccd2cac3':raise SystemExit('Jordan source hash mismatch')
if sha(house)!='beb38029a2398659ef21d2292765850efa635713f2c84d70a5e8917ce3912779':raise SystemExit('Family House source hash mismatch')
if root.exists():raise SystemExit('Output directory already exists; never overwrite a review')
root.mkdir(parents=True,exist_ok=False)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(src))
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
parts=[o for o in bpy.context.scene.objects if o.type=='MESH' and any(m.type=='ARMATURE' and m.object==rig for m in o.modifiers)]
assert len(parts)==7
rig.animation_data_clear()
prefix='mixamorig:'
def bone(name): return rig.pose.bones[prefix+name]
def aim(name,target):
 p=bone(name);bpy.context.view_layer.update()
 d=(p.tail-p.head).normalized();q=d.rotation_difference(Vector(target).normalized())
 m=q.to_matrix().to_4x4()@p.matrix.copy();m.translation=p.head.copy();p.matrix=m
 bpy.context.view_layer.update()
def reset():
 for p in rig.pose.bones:p.matrix_basis=Matrix.Identity(4);p.rotation_mode='QUATERNION'
 bpy.context.view_layer.update()
def pose(s, remote=0):
 reset()
 for side,sign in [('Left',1),('Right',-1)]:
  aim(side+'UpLeg',(sign*.10,-.97*s,-max(.16,1-s)))
  aim(side+'Leg',(sign*.035,.055*s,-1))
  aim(side+'Foot',(0,-.96,-.24))
  aim(side+'ToeBase',(0,-.97,-.13))
  aim(side+'Arm',(sign*(.14+.14*(1-s)),-.14-.14*s,-.93))
  if side=='Right':
   aim(side+'ForeArm',(sign*.06,-.62-.33*remote,-.40+.72*remote))
   aim(side+'Hand',(sign*.025,-.95,-.18+.30*remote))
   if remote:
    for digit in ('Index','Middle','Ring','Pinky'):
     for joint,amount in [(1,.25),(2,.7),(3,.7)]:
      name='RightHand'+digit+str(joint);p=bone(name);d=(p.tail-p.head).normalized()
      aim(name,d+Vector((0,0,-amount*remote)))
  else:
   aim(side+'ForeArm',(sign*.03,-.73*s-.20,-.86+.42*s))
   aim(side+'Hand',(sign*.02,-.93,-.23))
 h=bone('Hips');m=h.matrix.copy()
 # Keep the ankle joint at the rig's original floor clearance.
 ankle=min(bone('LeftFoot').head.z,bone('RightFoot').head.z)
 m.translation.z+=.0714-ankle;h.matrix=m
 bpy.context.view_layer.update()
for frame,s,remote in [(1,0,0),(14,.24,0),(24,.65,0),(36,1,0),(55,1,0),(68,1,1),(86,1,1),(100,1,0),(120,.65,0),(135,.24,0),(150,0,0)]:
 bpy.context.scene.frame_set(frame);pose(s,remote)
 for p in rig.pose.bones:
  p.keyframe_insert(data_path='location',frame=frame,group=p.name);p.keyframe_insert(data_path='rotation_quaternion',frame=frame,group=p.name);p.keyframe_insert(data_path='scale',frame=frame,group=p.name)
action=rig.animation_data.action;action.name='TGG_Jordan_SitRemoteStand'
scene=bpy.context.scene;scene.frame_start=1;scene.frame_end=150;scene.render.fps=30
scene.frame_set(68);bpy.context.view_layer.update()
details={k:[round(x,4) for x in bone(k).head] for k in ['Hips','LeftLeg','LeftFoot','RightLeg','RightFoot','RightHand']}
assert .45<details['Hips'][2]<.75 and .03<details['LeftFoot'][2]<.14 and .03<details['RightFoot'][2]<.14,details
# Preserve original meshes, skeleton and existing material assets. Export only animated rig and seven skinned parts.
scene.frame_set(1);bpy.ops.object.select_all(action='DESELECT');rig.select_set(True)
for obj in parts:obj.select_set(True)
bpy.context.view_layer.objects.active=rig
dest=root/'Jordan-sit-remote-stand.glb'
bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='ACTIVE_ACTIONS',export_morph=False)
raw=dest.read_bytes();import struct
n=struct.unpack_from('<I',raw,12)[0];gltf=json.loads(raw[20:20+n]);assert len(gltf.get('animations',[]))==1
# Visual review on actual original family sofa geometry only.
before=set(bpy.context.scene.objects)
bpy.ops.import_scene.gltf(filepath=str(house))
new=[o for o in bpy.context.scene.objects if o not in before]
sofas=[]
for obj in new:
 if obj.type!='MESH':continue
 coords=[obj.matrix_world@Vector(c) for c in obj.bound_box]
 mi=Vector((min(v.x for v in coords),min(v.y for v in coords),min(v.z for v in coords)))
 ma=Vector((max(v.x for v in coords),max(v.y for v in coords),max(v.z for v in coords)))
 if mi.x>=-8.85 and ma.x<=-4.4 and mi.y>=-5.82 and ma.y<=-3.98 and mi.z>=-.08 and ma.z<=1.45 and (mi.y>=-5.08 or ma.x<=-7.38):
  sofas.append(obj)
 else:obj.hide_render=True
assert sofas, 'actual sofa candidate missing'
# Keep model at origin (seat shifted from original family house coordinates), no change to original house file.
for obj in sofas:
 mw=obj.matrix_world.copy();mw.translation+=Vector((6,4.72,0));obj.matrix_world=mw
# Make a small original black remote as a new, separate review prop, positioned to the hand at the held frame.
scene.frame_set(68);bpy.context.view_layer.update()
hand=bone('RightHand');hand_dir=(hand.tail-hand.head).normalized()
loc=hand.head+hand_dir*.075+Vector((0,-.01,.017))
bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
remote=bpy.context.object;remote.name='TGG_Remote_Review';remote.dimensions=(.044,.145,.019)
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
bev=remote.modifiers.new('Soft molded edge','BEVEL');bev.width=.005;bev.segments=3
mat=bpy.data.materials.new('Remote black polymer');mat.diffuse_color=(.025,.028,.035,1);mat.use_nodes=True;mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.009,.012,.018,1);mat.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.46;remote.data.materials.append(mat)
remote.rotation_euler=Vector((0,-1,0)).rotation_difference(hand_dir).to_euler()
# Original remote power button, separate prop geometry for review.
bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=6,radius=.007,location=loc+Vector((0,-.038,.015)));button=bpy.context.object;button.name='TGG_Remote_Power';button.scale.z=.35;bm=bpy.data.materials.new('Power button');bm.use_nodes=True;bm.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.72,.11,.06,1);button.data.materials.append(bm)
# Ground and studio lighting.
bpy.ops.mesh.primitive_plane_add(size=5,location=(0,0,-.015));plane=bpy.context.object;mat=bpy.data.materials.new('Review floor');mat.diffuse_color=(.32,.25,.19,1);plane.data.materials.append(mat)
def aim_obj(obj,pt):obj.rotation_euler=(Vector(pt)-obj.location).to_track_quat('-Z','Y').to_euler()
for i,(loc,power,size) in enumerate([((2,-3,4),700,3),((-3,-1,2),400,3),((1,3,4),450,2)]):
 data=bpy.data.lights.new('QA light '+str(i),'AREA');data.energy=power;data.shape='DISK';data.size=size;obj=bpy.data.objects.new(data.name,data);scene.collection.objects.link(obj);obj.location=loc;aim_obj(obj,(0,-.1,.7))
cd=bpy.data.cameras.new('QA review camera');cam=bpy.data.objects.new('QA review camera',cd);scene.collection.objects.link(cam);cam.location=(2.7,-3.8,1.95);aim_obj(cam,(0,-.03,.8));cd.type='ORTHO';cd.ortho_scale=3.4;scene.camera=cam
scene.world.color=(.16,.16,.16);scene.render.engine='CYCLES';scene.cycles.samples=16;scene.render.resolution_x=960;scene.render.resolution_y=720;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.filepath=str(root/'Jordan-seated-remote-review.png')
bpy.ops.render.render(write_still=True)
receipt={'source_sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'output_sha256':hashlib.sha256(raw).hexdigest(),'animation':action.name,'frame_range':[1,150],'bones':len(rig.data.bones),'mesh_parts':len(parts),'pose_joints':details,'sofa_meshes':len(sofas),'original_house_mesh_preview':True,'remote_prop_review_only':True,'native_import_verified':False,'visual_review_needed':True}
(root/'seat-pose-receipt.json').write_text(json.dumps(receipt,indent=2))
print('TGG_SEAT_POSE '+json.dumps(receipt))
