import bpy,sys,json,math,hashlib,random
from pathlib import Path
from mathutils import Vector
from bisect import bisect_left
import numpy as np
root=Path(sys.argv[sys.argv.index("--")+1]).resolve()
candidate=sys.argv[sys.argv.index("--")+2]
config={
 "Jordan":("short04",7000,.012,.023,20271231,"133f1ec14c30390dd208cb409b487f274080e20b702c501f72e209a966970937"),
 "Ray":("short01",6500,.009,.021,20280101,"93e571a59bdd576c1fd19afa6c337e7d26c2d4b46767c565f18866f68261c912"),
 "Denise":("bob02",4500,.016,.038,20280102,"fb709022eed916488d0bbdda48e231422d9494da56ef249726b3dbf7dfff8be7"),
 "Nia":("braid01",4500,.014,.034,20280103,"f849ae54a02ab46be6b37aa7a889185cb754d1540f0697e605a03fab3859884f"),
}
hair_key,count,minlen,maxlen,seed,expected=config[candidate];rng=random.Random(seed)
low=candidate.lower();source=root/(low+"-motion-detail-v1")/(candidate+"-walk-review.glb")
assert hashlib.sha256(source.read_bytes()).hexdigest()==expected
out=root/(low+"-motion-hair-v2");out.mkdir(exist_ok=False)
bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(source))
scene=bpy.context.scene
rig=next(o for o in scene.objects if o.type=="ARMATURE")
parts=[o for o in scene.objects if o.type=="MESH" and any(m.type=="ARMATURE" and m.object==rig for m in o.modifiers)]
assert len(parts)==7
hair=next(o for o in parts if hair_key in o.name)
head_name="mixamorig:Head";assert head_name in rig.data.bones
scene.frame_set(0)
# Use rest geometry only; the existing action is retained for export and playback.
rig.data.pose_position="REST";bpy.context.view_layer.update()
mesh=hair.data;mesh.calc_loop_triangles()
uv=mesh.uv_layers.active.data
mat=hair.data.materials[0]
nodes=mat.node_tree.nodes
imgnode=next(n for n in nodes if n.type=="TEX_IMAGE" and n.image and "diffuse" in n.image.name.lower())
srcimg=imgnode.image;w,h=srcimg.size
pixels=np.empty(w*h*4,dtype=np.float32);srcimg.pixels.foreach_get(pixels);pixels=pixels.reshape((h,w,4))
# A dark, softly varying strand color map; preserve the authored alpha cutout.
gray=.2126*pixels[:,:,0]+.7152*pixels[:,:,1]+.0722*pixels[:,:,2]
# Directional strand pattern follows the source UV flow instead of a flat painted cap.
g=np.random.default_rng(seed)
width_noise=g.uniform(.0,1.,w).astype(np.float32)
width_smooth=(width_noise+np.roll(width_noise,1)+np.roll(width_noise,-1))/3
strand=np.tile(width_smooth[None,:],(h,1))
# A small shifting waviness prevents parallel ruler-straight lines.
for yy in range(h):
 strand[yy,:]=np.roll(strand[yy,:],int(3*math.sin(yy*.025)+2*math.sin(yy*.067)))
surface=pixels.copy()
for k,(base,amp) in enumerate(((.009,.045),(.006,.033),(.004,.024))):
 surface[:,:,k]=base+amp*(.24*gray+.76*strand)

image=bpy.data.images.new(candidate+"_TGG_hair_dark_diffuse",width=w,height=h,alpha=True);image.pixels.foreach_set(surface.ravel());image.update();image.filepath_raw=str(out/(candidate+"_hair_dark_diffuse.png"));image.file_format="PNG";image.save();image.pack()
imgnode.image=image
# Direct linked image retains alpha; neutralize previous color multipliers by replacing base input.
bsdf=next(n for n in nodes if n.type=="BSDF_PRINCIPLED")
for link in list(bsdf.inputs["Base Color"].links):mat.node_tree.links.remove(link)
mat.node_tree.links.new(imgnode.outputs["Color"],bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value=.58
bsdf.inputs["Metallic"].default_value=0
if "Specular IOR Level" in bsdf.inputs:bsdf.inputs["Specular IOR Level"].default_value=.19
# Fine strand normal grooves in original UV space, real texture exported into GLB.
dx=(np.roll(strand,-1,1)-np.roll(strand,1,1))*.52;dy=(np.roll(strand,-1,0)-np.roll(strand,1,0))*.20
norm=np.sqrt(1+dx*dx+dy*dy);normal_pixels=np.stack((.5-.5*dx/norm,.5-.5*dy/norm,.5+.5/norm,np.ones_like(norm)),axis=-1).astype(np.float32)
normal_img=bpy.data.images.new(candidate+"_TGG_hair_strand_normal",width=w,height=h,alpha=True);normal_img.colorspace_settings.name="Non-Color";normal_img.pixels.foreach_set(normal_pixels.ravel());normal_img.update();normal_img.filepath_raw=str(out/(candidate+"_hair_strand_normal.png"));normal_img.file_format="PNG";normal_img.save();normal_img.pack()
for link in list(bsdf.inputs["Normal"].links):mat.node_tree.links.remove(link)
normal_node=nodes.new("ShaderNodeNormalMap");normal_node.inputs["Strength"].default_value=.55;normal_tex=nodes.new("ShaderNodeTexImage");normal_tex.image=normal_img;mat.node_tree.links.new(normal_tex.outputs["Color"],normal_node.inputs["Color"]);mat.node_tree.links.new(normal_node.outputs["Normal"],bsdf.inputs["Normal"])
# Fiber roots are sampled from the artist-authored hair cards, not the face/body.
triangles=[];acc=[];total=0
for tri in mesh.loop_triangles:
 if tri.area<1e-8:continue
 coords=[mesh.vertices[i].co.copy() for i in tri.vertices]
 normals=[mesh.vertices[i].normal.copy() for i in tri.vertices]
 uvs=[uv[i].uv.copy() for i in tri.loops]
 total+=tri.area;acc.append(total);triangles.append((coords,normals,uvs))
assert total>0 and triangles
vertices=[];faces=[];mat_indices=[];actual=0;attempts=0
short=candidate in ("Jordan","Ray")
while actual<count and attempts<count*18:
 attempts+=1
 idx=min(bisect_left(acc,rng.random()*total),len(triangles)-1);co,ns,uvs=triangles[idx]
 aa=math.sqrt(rng.random());bb=rng.random();weights=(1-aa,aa*(1-bb),aa*bb)
 p=sum((co[i]*weights[i] for i in range(3)),Vector((0,0,0)))
 normal=sum((ns[i]*weights[i] for i in range(3)),Vector((0,0,0))).normalized()
 u=sum(uvs[i].x*weights[i] for i in range(3));v=sum(uvs[i].y*weights[i] for i in range(3));alpha=pixels[min(h-1,max(0,int(v*h))),min(w-1,max(0,int(u*w))),3]
 if alpha<.45 or normal.length<.9:continue
 guide=Vector((0,1,0)) if short else Vector((0,0,-1))
 tangent=guide-normal*guide.dot(normal)
 if tangent.length<.15:tangent=Vector((1,0,0))-normal*normal.x
 tangent.normalize();lateral=normal.cross(tangent).normalized()
 angle=(rng.random()-.5)*.70;tangent=(tangent*math.cos(angle)+lateral*math.sin(angle)).normalized();lateral=normal.cross(tangent).normalized()
 length=rng.uniform(minlen,maxlen);radius=rng.uniform(.00020,.00036) if short else rng.uniform(.00012,.00025);phase=rng.uniform(0,math.tau)
 segments=6
 centers=[]
 for k in range(segments+1):
  t=k/segments
  # Very short curled/laid fibers for the two men; straighter flowing wisps for the bob/braid.
  wave=(math.sin(t*math.tau*(1.3 if short else .55)+phase)-math.sin(phase))*(.0032 if short else .0013)
  lift=.0005+math.sin(math.pi*t)*(.0045 if short else .0025)
  centers.append(p+tangent*(length*t)+lateral*(wave*math.sin(math.pi*t))+normal*lift)
 start_index=len(vertices);mat_idx=rng.randrange(3)
 for k,center in enumerate(centers):
  tang=(centers[min(segments,k+1)]-centers[max(0,k-1)]).normalized()
  side=normal.cross(tang)
  if side.length<.01:side=lateral
  side.normalize();up=tang.cross(side).normalized();r=radius*(1-.80*k/segments)
  for j in range(3):
   th=j*math.tau/3;vertices.append(tuple(center+side*(math.cos(th)*r)+up*(math.sin(th)*r)))
 for k in range(segments):
  for j in range(3):
   a=start_index+k*3+j;b=start_index+k*3+(j+1)%3;c=start_index+(k+1)*3+(j+1)%3;d=start_index+(k+1)*3+j
   faces.extend(((a,b,c),(a,c,d)));mat_indices.extend((mat_idx,mat_idx))
 actual+=1
assert actual>=count*.9,actual
fiber_mesh=bpy.data.meshes.new(candidate+"_TGG_HairFibers");fiber_mesh.from_pydata(vertices,[],faces);fiber_mesh.update()
fibers=bpy.data.objects.new(candidate+"_TGG_HairFibers",fiber_mesh);scene.collection.objects.link(fibers);fibers.matrix_world=hair.matrix_world.copy()
for i,color in enumerate(((.010,.006,.004,1),(.016,.010,.006,1),(.025,.016,.010,1))):
 m=bpy.data.materials.new(candidate+"_HairFiberTone"+str(i));m.use_nodes=True;pr=m.node_tree.nodes.get("Principled BSDF");pr.inputs["Base Color"].default_value=color;pr.inputs["Roughness"].default_value=.52+.08*i
 if "Specular IOR Level" in pr.inputs:pr.inputs["Specular IOR Level"].default_value=.23
 if "Anisotropic IOR Level" in pr.inputs:pr.inputs["Anisotropic IOR Level"].default_value=.6
 fiber_mesh.materials.append(m)
for poly,mi in zip(fiber_mesh.polygons,mat_indices):poly.material_index=mi;poly.use_smooth=True
vg=fibers.vertex_groups.new(name=head_name);vg.add(list(range(len(vertices))),1.0,"REPLACE")
# Join into existing skinned hair component, preserving the original seven-mesh runtime contract.
bpy.ops.object.select_all(action="DESELECT");hair.select_set(True);fibers.select_set(True);bpy.context.view_layer.objects.active=hair;bpy.ops.object.join()
assert hair.data.vertices and any(m.type=="ARMATURE" for m in hair.modifiers)
# Export selected animated rig; separate mobile LOD stays the previous hair shell.
rig.data.pose_position="POSE";scene.frame_set(0);bpy.context.view_layer.update()
bpy.ops.object.select_all(action="DESELECT");rig.select_set(True)
for o in parts:o.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(out/(candidate+"-hair-review.glb")),export_format="GLB",use_selection=True,export_animations=True,export_animation_mode="ACTIVE_ACTIONS",export_morph=False)
# Render rest portrait of exported model. Keep action in GLB; portrait simply displays bind geometry.
rig.data.pose_position="REST";bpy.context.view_layer.update()
coords=[o.matrix_world@Vector(c) for o in parts for c in o.bound_box];zmin=min(v.z for v in coords);zmax=max(v.z for v in coords);height=zmax-zmin
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat("-Z","Y").to_euler()
for name,loc,power,color in [("key",(2,-3,3),550,(1,.88,.78)),("fill",(-3,-2,2),450,(.85,.92,1)),("rim",(1,2,3),350,(1,.95,.88))]:
 d=bpy.data.lights.new(name,"AREA");d.energy=power;d.size=2.5;d.color=color;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=loc;aim(o,(0,0,zmin+height*.78))
cam=bpy.data.objects.new("camera",bpy.data.cameras.new("camera"));scene.collection.objects.link(cam);scene.camera=cam;cam.data.type="ORTHO";cam.data.ortho_scale=height*.32;cam.location=(.1,-3,zmin+height*.86);aim(cam,(0,0,zmin+height*.86))
scene.world.color=(.22,.22,.22);scene.render.engine="CYCLES";scene.cycles.samples=32;scene.cycles.use_denoising=True;scene.render.resolution_x=900;scene.render.resolution_y=1000;scene.render.resolution_percentage=100
scene.render.filepath=str(out/(low+"-hair-portrait.png"));bpy.ops.render.render(write_still=True)
receipt={"candidate":candidate,"original_hair_asset":hair_key,"strand_count":actual,"generated_fiber_vertices":len(vertices),"generated_fiber_triangles":len(faces),"source_sha256":expected,"output_sha256":hashlib.sha256((out/(candidate+"-hair-review.glb")).read_bytes()).hexdigest(),"animated_export":True,"previous_mobile_shell_preserved":True,"native_unreal_verified":False,"strand_normal_map":True,"detail_tier":"cinematic hair clumps; prior lower-detail shell retained"}
(out/"hair-receipt.json").write_text(json.dumps(receipt,indent=2));print(json.dumps(receipt))
