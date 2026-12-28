"""Original TGG Studio 808 sectional. Run Blender headless:
blender -b --python sectional.py -- /path/to/output
"""
import bpy, sys, math, json
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index("--")+1:]
out=Path(args[0])
# Keep editable full-detail export separate from the game LOD. The same authored
# dimensions and interaction anchor construction are used for both.
lod1="--lod1" in args[1:]
if lod1: out=out/"LOD1"
out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def material(name,c,r,m=0):
    a=bpy.data.materials.new(name);a.diffuse_color=(*c,1);a.use_nodes=True
    p=a.node_tree.nodes.get("Principled BSDF");p.inputs["Base Color"].default_value=(*c,1);p.inputs["Roughness"].default_value=r;p.inputs["Metallic"].default_value=m
    return a
leather=material("TGG Charcoal leather",(.055,.047,.04),.58)
cushion=material("TGG Warm graphite upholstery",(.09,.077,.063),.65)
piping=material("TGG Sand saddle seam",(.23,.15,.077),.55)
base=material("TGG Dark walnut feet",(.055,.028,.014),.55)
ground=material("TGG Studio neutral floor",(.13,.15,.16),.82)
root=bpy.data.objects.new("TGG_Studio808_Sectional",None);bpy.context.collection.objects.link(root)
root["units"]="metres"; root["orientation"]="Blender Z up, rear +Y"
def box(name,pos,size,mat,bevel=.04,parent=root):
    bpy.ops.mesh.primitive_cube_add(size=1,location=pos);o=bpy.context.object;o.name=name;o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(mat);o.parent=parent
    if bevel:
        mod=o.modifiers.new("Soft upholstered edges","BEVEL");mod.width=bevel;mod.segments=1 if lod1 else 3
        bpy.ops.object.modifier_apply(modifier=mod.name)
        mod=o.modifiers.new("Weighted smooth normals","WEIGHTED_NORMAL");bpy.ops.object.modifier_apply(modifier=mod.name)
    return o
# Two connected bases share the same joint; no overlap or gap.
box("Main continuous upholstered plinth",(0,0,.23),(3.6,1.0,.32),leather,.085)
box("Return continuous upholstered plinth",(-1.3,-1.4,.23),(1.0,1.8,.32),leather,.085)
for i,x in enumerate([-1.2,-.4,.4,1.2]):
    box("Main seat %d"%i,(x,-.08,.46),(.77,.73,.2),cushion,.07)
    box("Main back %d"%i,(x,.36,.75),(.77,.24,.55),leather,.065)
    box("Main stitched edge %d"%i,(x,-.448,.47),(.66,.015,.012),piping,.004)
for i,y in enumerate([-.95,-1.82]):
    box("Return seat %d"%i,(-1.23,y,.46),(.73,.83,.20),cushion,.07)
    box("Return back %d"%i,(-1.66,y,.75),(.24,.83,.55),leather,.065)
    box("Return stitched edge %d"%i,(-.856,y,.47),(.015,.72,.012),piping,.004)
box("Corner back continuity",(-1.66,-.02,.75),(.24,.92,.55),leather,.06)
box("Right arm",(1.68,-.02,.62),(.22,.96,.39),leather,.07)
box("Return end arm",(-1.3,-2.18,.62),(.96,.22,.39),leather,.07)
for i,(x,y) in enumerate([(-1.6,.35),(1.6,.35),(1.6,-.35),(-.95,-.35),(-1.6,-2.15),(-1,-2.15)]):
    box("Walnut foot %d"%i,(x,y,.07),(.12,.12,.14),base,.015)
colliders=[{"minX":-1.8,"maxX":1.8,"minY":-.5,"maxY":.5,"height":1.05},{"minX":-1.8,"maxX":-.8,"minY":-2.3,"maxY":-.5,"height":1.05}]
seats=[]
for i,x in enumerate([-.4,.4,1.2]):
    seats.append({"id":"main-%d"%i,"hip":[x,-.08,.56],"approach":[x+.08 if i==0 else x,-1.15,0],"facing":[0,-1,0]})
for i,y in enumerate([-.95,-1.82]):
    seats.append({"id":"return-%d"%i,"hip":[-1.23,y,.56],"approach":[.05,y,0],"facing":[1,0,0]})
for s in seats:
    h=bpy.data.objects.new("SEAT_"+s["id"],None);bpy.context.collection.objects.link(h);h.parent=root;h.location=s["hip"];h.empty_display_type="ARROWS";h.empty_display_size=.15
    h["seat_id"]=s["id"];h["approach"]=s["approach"];h["facing"]=s["facing"]
    # Standing capsule margin 0.42m outside both blockers.
    x,y,_=s["approach"]
    assert all(not(c["minX"]-.42<x<c["maxX"]+.42 and c["minY"]-.42<y<c["maxY"]+.42) for c in colliders),s
meta={"asset":"TGG Studio 808 wraparound sectional","units":"m","coordinate_system":"Blender Z-up (glTF conversion: X=x,Y=z,Z=-y)","colliders":colliders,"seat_anchors":seats,"required_walkway_clearance_m":.84,"notes":"Seat anchors are data for runtime sit/stand controllers. No runtime animation, collision or room fit claimed. Position/rotate whole root together; validate each standing approach against real room furniture."}
(out/"sectional-interaction.json").write_text(json.dumps(meta,indent=2)+"\n")
# Export only asset children/anchors, not presentation stage.
bpy.ops.object.select_all(action="DESELECT");root.select_set(True)
for o in root.children_recursive:o.select_set(True)
bpy.context.view_layer.objects.active=root
bpy.ops.export_scene.gltf(filepath=str(out/"TGG_Studio808_Sectional.glb"),export_format="GLB",use_selection=True,export_extras=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out/"TGG_Studio808_Sectional.blend"))
# Preview stage, deliberately not saved to asset file.
box("Preview ground",(0,-.85,-.06),(8,8,.10),ground,.015,None)
scene=bpy.context.scene;scene.render.engine="CYCLES";scene.cycles.samples=12 if lod1 else 24;scene.cycles.use_denoising=False;scene.world.color=(.24,.24,.24)
def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler()
for name,position,power,size in [("Key",(2,-4,5),700,4),("Rim",(-4,1,3.5),850,3),("Fill",(2,3,2),300,3)]:
    d=bpy.data.lights.new(name,"AREA");d.energy=power;d.size=size;o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=position;aim(o,(0,-.8,.4))
bpy.ops.object.camera_add(location=(5,-7,4.5));cam=bpy.context.object;aim(cam,(-.1,-.80,.42));cam.data.type="ORTHO";cam.data.ortho_scale=5.7;scene.camera=cam
scene.render.resolution_x=840;scene.render.resolution_y=680;scene.render.resolution_percentage=100;scene.render.filepath=str(out/"TGG_Studio808_Sectional_Preview.png");scene.render.image_settings.file_format="PNG";scene.view_settings.view_transform="AgX"
bpy.ops.render.render(write_still=True)
print("VERIFIED: 5 seat anchors, 2 collider footprints, 5 clear capsule approach positions, exported GLB and BLEND")

