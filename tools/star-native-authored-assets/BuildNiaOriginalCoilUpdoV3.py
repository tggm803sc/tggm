import bpy,sys,math,random,json,hashlib
from pathlib import Path
from mathutils import Vector
root=Path(sys.argv[sys.argv.index("--")+1]).resolve()
source=root/"nia-motion-detail-v1"/"Nia-walk-review.glb"
expected="f849ae54a02ab46be6b37aa7a889185cb754d1540f0697e605a03fab3859884f"
assert hashlib.sha256(source.read_bytes()).hexdigest()==expected
out=root/"nia-motion-coil-updo-v3";out.mkdir(exist_ok=False)
bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(source))
scene=bpy.context.scene;rig=next(o for o in scene.objects if o.type=="ARMATURE")
parts=[o for o in scene.objects if o.type=="MESH" and any(m.type=="ARMATURE" and m.object==rig for m in o.modifiers)]
assert len(parts)==7
old=next(o for o in parts if "braid01" in o.name);body=next(o for o in parts if o.name=="Nia_Review_Body_Game")
rig.data.pose_position="REST";scene.frame_set(0);bpy.context.view_layer.update()
head=rig.data.bones["mixamorig:Head"].head_local
coords=[body.matrix_world@v.co for v in body.data.vertices if (body.matrix_world@v.co).z>head.z+.035]
assert len(coords)>400
top=max(v.z for v in coords)
# Local head bounding box, existing head width retained. The coil arrangement follows shipped TGG #451 (cap, outer 14 coils, top eight, raised bun).
near=[v for v in coords if v.z>top-.17]
xmin,xmax=min(v.x for v in near),max(v.x for v in near);ymin,ymax=min(v.y for v in near),max(v.y for v in near)
cx=(xmin+xmax)/2;cy=(ymin+ymax)/2+.006;rx=(xmax-xmin)/2-.004;ry=(ymax-ymin)/2-.001
assert .065<rx<.15 and .065<ry<.15,(rx,ry,top,head)
# Compact, head-attached coil silhouette (Z up, +Y towards back).
cz=top-.063
verts=[];faces=[];mats=[]
rng=random.Random(20271225);palette=((.010,.006,.004,1),(.014,.008,.005,1),(.023,.013,.009,1),(.034,.020,.012,1))
def addv(v):verts.append(tuple(v));return len(verts)-1
def face(a,b,c,mi):faces.append((a,b,c));mats.append(mi)
def ring_mesh(center,scale,nx,ny,cap=False):
 base=len(verts)
 for j in range(ny+1):
  for i in range(nx):
   a=math.tau*i/nx;frontness=(1-math.sin(a))/2
   limit=(1.95-.48*frontness) if cap else math.pi
   theta=limit*j/ny
   ripple=1+.018*math.sin(7*a+5*theta)+.012*math.cos(17*a-9*theta)
   addv(Vector((center.x+scale.x*math.sin(theta)*math.cos(a)*ripple,center.y+scale.y*math.sin(theta)*math.sin(a)*ripple,center.z+scale.z*math.cos(theta))))
 for j in range(ny):
  for i in range(nx):
   a=base+j*nx+i;b=base+j*nx+(i+1)%nx;c=base+(j+1)*nx+(i+1)%nx;d=base+(j+1)*nx+i;mi=0
   face(a,d,b,mi);face(b,d,c,mi)
def tube(points,rad,mi,sides=4):
 base=len(verts)
 for k,p in enumerate(points):
  t=(points[min(k+1,len(points)-1)]-points[max(k-1,0)]).normalized()
  a=t.cross(Vector((0,0,1)))
  if a.length<.05:a=t.cross(Vector((0,1,0)))
  a.normalize();b=t.cross(a).normalized()
  for q in range(sides):
   th=math.tau*q/sides;addv(p+(a*math.cos(th)+b*math.sin(th))*rad)
 for k in range(len(points)-1):
  for j in range(sides):
   a=base+k*sides+j;b=base+k*sides+(j+1)%sides;c=base+(k+1)*sides+(j+1)%sides;d=base+(k+1)*sides+j
   face(a,b,c,mi);face(a,c,d,mi)
clusters=[(Vector((cx,cy+.023,top+.010)),Vector((.078,.073,.050)))]
for i in range(14):
 a=math.tau*i/14
 clusters.append((Vector((cx+rx*.58*math.cos(a),cy+ry*.58*math.sin(a),top-.018+.009*math.sin(a))),Vector((.020+rng.random()*.005,.020+rng.random()*.005,.020+rng.random()*.005))))
for i in range(8):
 a=math.tau*i/8
 clusters.append((Vector((cx+.006+.039*math.cos(a),cy+.022+.039*math.sin(a),top+.020+.005*math.sin(a))),Vector((.025,.025,.022))))
clusters.append((Vector((cx+.009,cy+.033,top+.037)),Vector((.036,.036,.021))))
# Create the hair underlay by following actual scalp polygon normals.
body.data.calc_loop_triangles()
scalp_faces=[]
for tri in body.data.loop_triangles:
 ps=[body.matrix_world@body.data.vertices[k].co for k in tri.vertices]
 center=sum(ps,Vector((0,0,0)))/3
 back=max(0,min(1,(center.y-(cy-ry))/(2*ry)))
 limit=top-(.065+.065*back)
 if center.z<limit or abs(center.x-cx)>rx*.98:continue
 ns=[(body.matrix_world.to_3x3()@body.data.vertices[k].normal).normalized() for k in tri.vertices]
 if sum(n.z for n in ns)/3<-.22:continue
 scalp_faces.append([p+n*.0015 for p,n in zip(ps,ns)])
assert len(scalp_faces)>100,len(scalp_faces)
def build_hair(tier):
 global verts,faces,mats
 verts=[];faces=[];mats=[]
 high=tier=="high"
 # Weld the scalp-derived underlay for smooth normals and add pulled-back strand tufts.
 weld={}
 for points in scalp_faces:
  ids=[]
  for p in points:
   key=tuple(round(c,6) for c in p)
   if key not in weld:weld[key]=addv(p)
   ids.append(weld[key])
  if len(set(ids))==3:face(*ids,0)
 scalp_count=2200 if high else 220
 for k in range(scalp_count):
  points=scalp_faces[rng.randrange(len(scalp_faces))]
  a=math.sqrt(rng.random());b=rng.random();weights=(1-a,a*(1-b),a*b)
  p=sum((points[i]*weights[i] for i in range(3)),Vector((0,0,0)))
  normal=(points[1]-points[0]).cross(points[2]-points[0]).normalized()
  if normal.dot(p-Vector((cx,cy,top-.09)))<0:normal=-normal
  guide=Vector((cx,cy+.035,top+.015))-p;guide-=normal*guide.dot(normal)
  if guide.length<.001:continue
  guide.normalize();side=normal.cross(guide).normalized();length=rng.uniform(.009,.021);centers=[]
  for si in range(7):
   t=si/6;centers.append(p+guide*length*t+normal*(.0006+math.sin(math.pi*t)*.0022)+side*(math.sin(t*math.tau*1.3)*.0014))
  tube(centers,.00025 if high else .00050,1+k%3,3)
 for idx,(center,scale) in enumerate(clusters):
  ring_mesh(center,scale,14 if high else 8,9 if high else 6)
  # Individual small coiled tufts, rooted on the exposed clump surface.
  loops=(1500 if idx==0 else 200) if high else (120 if idx==0 else 13)
  for k in range(loops):
   a=k*2.399963+rng.uniform(-.18,.18);zpick=1-1.65*(k+.5)/loops;theta=math.acos(max(-1,min(1,zpick)))
   outward=Vector((math.sin(theta)*math.cos(a),math.sin(theta)*math.sin(a),math.cos(theta))).normalized()
   p=center+Vector((scale.x*outward.x,scale.y*outward.y,scale.z*outward.z))
   tangent=outward.cross(Vector((0,0,1)))
   if tangent.length<.09:tangent=outward.cross(Vector((0,1,0)))
   tangent.normalize();side=outward.cross(tangent).normalized()
   rr=rng.uniform(.0025,.0048);length=rng.uniform(.003,.006)
   phase=rng.uniform(0,math.tau);steps=11 if high else 6
   points=[]
   for si in range(steps+1):
    t=si/steps;ang=phase+math.tau*t*(1.6 if high else 1.1);envelope=.5+.5*math.sin(math.pi*t)
    points.append(p+outward*(length*t*.6+.0010)+tangent*(rr*math.cos(ang)*envelope)+side*(rr*math.sin(ang)*envelope))
   tube(points,.00029 if high else .00055,1+k%3,3)
 m=bpy.data.meshes.new("Nia_original_coil_updo_"+tier);m.from_pydata(verts,[],faces);m.update()
 o=bpy.data.objects.new("Nia_Review_Body_coil_updo_Game",m);scene.collection.objects.link(o)
 o.parent=rig;o.matrix_parent_inverse=rig.matrix_world.inverted();o.matrix_world=rig.matrix_world
 for k,color in enumerate(palette):
  mat=bpy.data.materials.new("Nia_coil_"+tier+"_"+str(k));mat.use_nodes=True;pr=mat.node_tree.nodes.get("Principled BSDF");pr.inputs["Base Color"].default_value=color;pr.inputs["Roughness"].default_value=.66+.06*k
  if "Specular IOR Level" in pr.inputs:pr.inputs["Specular IOR Level"].default_value=.22
  m.materials.append(mat)
 for poly,mi in zip(m.polygons,mats):poly.material_index=mi;poly.use_smooth=True
 vg=o.vertex_groups.new(name="mixamorig:Head");vg.add(list(range(len(verts))),1.0,"REPLACE")
 mod=o.modifiers.new("Armature","ARMATURE");mod.object=rig
 return o,len(verts),len(faces)
# Remove only the temporary braid from the disposable imported scene; no source file edited.
parts.remove(old);bpy.data.objects.remove(old,do_unlink=True)
metrics={}
for tier in ("low","high"):
 hair,nv,nt=build_hair(tier)
 rig.data.pose_position="POSE";scene.frame_set(0);bpy.context.view_layer.update()
 bpy.ops.object.select_all(action="DESELECT");rig.select_set(True)
 for o in parts+[hair]:o.select_set(True)
 bpy.context.view_layer.objects.active=rig
 dest=out/("Nia-coil-"+tier+".glb");bpy.ops.export_scene.gltf(filepath=str(dest),export_format="GLB",use_selection=True,export_animations=True,export_animation_mode="ACTIVE_ACTIONS",export_morph=False)
 metrics[tier]={"hair_vertices":nv,"hair_triangles":nt,"sha256":hashlib.sha256(dest.read_bytes()).hexdigest(),"head_bone_weighted":True}
 if tier=="low":bpy.data.objects.remove(hair,do_unlink=True);rig.data.pose_position="REST"
 else:parts.append(hair)
assert metrics["low"]["hair_triangles"]<metrics["high"]["hair_triangles"]
rig.data.pose_position="REST";bpy.context.view_layer.update()
height=max((o.matrix_world@Vector(c)).z for o in parts for c in o.bound_box)
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat("-Z","Y").to_euler()
for name,loc,power,color in [("key",(2,-3,3),550,(1,.88,.78)),("fill",(-3,-2,2),450,(.85,.92,1)),("rim",(1,2,3),350,(1,.95,.88))]:
 d=bpy.data.lights.new(name,"AREA");d.energy=power;d.size=2.5;d.color=color;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=loc;aim(o,(0,0,top-.10))
cam=bpy.data.objects.new("camera",bpy.data.cameras.new("camera"));scene.collection.objects.link(cam);scene.camera=cam;cam.data.type="ORTHO";cam.data.ortho_scale=.52
scene.world.color=(.22,.22,.22);scene.render.engine="CYCLES";scene.cycles.samples=32;scene.cycles.use_denoising=True;scene.render.resolution_x=900;scene.render.resolution_y=1000;scene.render.resolution_percentage=100
for tag,loc in [("front",(.10,-3,top-.08)),("rear-three-quarter",(2,2.7,top-.03))]:
 cam.location=loc;aim(cam,(0,0,top-.085));scene.render.filepath=str(out/("nia-coil-"+tag+".png"));bpy.ops.render.render(write_still=True)
receipt={"candidate":"Nia","style":"original TGG #451 compact 3D coil updo, adapted to detailed MPFB head","source_sha256":expected,"hair_tiers_exported_separately":True,"metrics":metrics,"cast_face_body_preserved":True,"native_verified":False}
(out/"coil-updo-receipt.json").write_text(json.dumps(receipt,indent=2));print(json.dumps(receipt))
