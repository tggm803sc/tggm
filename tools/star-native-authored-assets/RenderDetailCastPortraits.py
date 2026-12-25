import bpy,sys,json
from pathlib import Path
from mathutils import Vector
root=Path(sys.argv[sys.argv.index("--")+1]).resolve()
scene=bpy.context.scene
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat("-Z","Y").to_euler()
for candidate in ("Jordan","Denise","Ray","Nia"):
 bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
 out=root/(candidate.lower()+"-prototype-detail-v2");src=out/(candidate+"-review.glb")
 assert bpy.ops.import_scene.gltf(filepath=str(src))=={"FINISHED"}
 parts=[o for o in scene.objects if o.type=="MESH" and any(m.type=="ARMATURE" for m in o.modifiers)]
 assert len(parts)==7
 coords=[o.matrix_world@Vector(c) for o in parts for c in o.bound_box]
 zmin=min(v.z for v in coords);zmax=max(v.z for v in coords);h=zmax-zmin
 assert 1.3<h<2.2,(candidate,h)
 for name,loc,power,color in [("key",(2,-3,3),550,(1,.88,.78)),("fill",(-3,-2,2),450,(.85,.92,1)),("rim",(1,2,3),350,(1,.95,.88))]:
  d=bpy.data.lights.new(candidate+name,"AREA");d.energy=power;d.size=3;d.color=color;o=bpy.data.objects.new(candidate+name,d);scene.collection.objects.link(o);o.location=loc;aim(o,(0,0,zmin+h*.78))
 cam=bpy.data.objects.new(candidate+" camera",bpy.data.cameras.new(candidate+" camera"));scene.collection.objects.link(cam);scene.camera=cam;cam.data.type="ORTHO";cam.data.ortho_scale=h*.32;cam.location=(.10,-3,zmin+h*.86);aim(cam,(0,0,zmin+h*.86))
 scene.world.color=(.22,.22,.22);scene.render.engine="CYCLES";scene.cycles.samples=32;scene.cycles.use_denoising=True;scene.render.resolution_x=900;scene.render.resolution_y=1000;scene.render.resolution_percentage=100
 scene.render.filepath=str(out/(candidate.lower()+"-detail-portrait.png"));bpy.ops.render.render(write_still=True)
 print("TGG_DETAIL_PORTRAIT",candidate,h,flush=True)
