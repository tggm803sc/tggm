"""Original TGG Studio 808 rear loveseat. Run Blender headless:
blender -b --python rear_loveseat.py -- /path/to/output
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
root=bpy.data.objects.new("TGG_Studio808_RearLoveseat",None);bpy.context.collection.objects.link(root)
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
# Matching 1.65 m rear two-seater, with two independent seat anchors.
box("Rear continuous upholstered plinth",(0,0,.23),(1.65,1.0,.32),leather,.085)
for i,x in enumerate([-.345,.345]):
    box("Rear seat %d"%i,(x,-.08,.46),(.665,.73,.2),cushion,.065)
    box("Rear back %d"%i,(x,.36,.75),(.665,.24,.55),leather,.06)
    box("Rear stitched edge %d"%i,(x,-.448,.47),(.56,.015,.012),piping,.004)
for i,x in enumerate([-.715,.715]):
    box("Rear arm %d"%i,(x,-.02,.62),(.22,.96,.39),leather,.07)
for i,(x,y) in enumerate([(-.68,.35),(.68,.35),(.68,-.35),(-.68,-.35)]):
    box("Rear walnut foot %d"%i,(x,y,.07),(.12,.12,.14),base,.015)
colliders=[{"minX":-.825,"maxX":.825,"minY":-.5,"maxY":.5,"height":1.05}]
seats=[]
for i,x in enumerate([-.345,.345]):
    seats.append({"id":"rear-%d"%i,"hip":[x,-.08,.56],"approach":[x,-1.15,0],"facing":[0,-1,0]})
for s in seats:
    h=bpy.data.objects.new("SEAT_"+s["id"],None);bpy.context.collection.objects.link(h);h.parent=root;h.location=s["hip"];h.empty_display_type="ARROWS";h.empty_display_size=.15
    h["seat_id"]=s["id"];h["approach"]=s["approach"];h["facing"]=s["facing"]
    x,y,_=s["approach"]
    assert all(not(c["minX"]-.42<x<c["maxX"]+.42 and c["minY"]-.42<y<c["maxY"]+.42) for c in colliders),s
meta={"asset":"TGG Studio 808 matching rear loveseat","units":"m","coordinate_system":"Blender Z-up (glTF conversion: X=x,Y=z,Z=-y)","colliders":colliders,"seat_anchors":seats,"required_walkway_clearance_m":.84,"notes":"Matching sectional finishes. Rear wall placement depends on actual game room. No runtime animation, room fit or collision clearance outside this asset is claimed."}
(out/"rear-loveseat-interaction.json").write_text(json.dumps(meta,indent=2)+"\n")
# Export only asset children/anchors, not presentation stage.
bpy.ops.object.select_all(action="DESELECT");root.select_set(True)
for o in root.children_recursive:o.select_set(True)
bpy.context.view_layer.objects.active=root
bpy.ops.export_scene.gltf(filepath=str(out/"TGG_Studio808_RearLoveseat.glb"),export_format="GLB",use_selection=True,export_extras=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out/"TGG_Studio808_RearLoveseat.blend"))
# Preview stage, deliberately not saved to asset file.
box("Preview ground",(0,0,-.06),(8,8,.10),ground,.015,None)
scene=bpy.context.scene;scene.render.engine="CYCLES";scene.cycles.samples=12 if lod1 else 16;scene.cycles.use_denoising=False;scene.world.color=(.24,.24,.24)
def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler()
for name,position,power,size in [("Key",(2,-4,5),700,4),("Rim",(-4,1,3.5),850,3),("Fill",(2,3,2),300,3)]:
    d=bpy.data.lights.new(name,"AREA");d.energy=power;d.size=size;o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=position;aim(o,(0,0,.4))
bpy.ops.object.camera_add(location=(5,-7,4.5));cam=bpy.context.object;aim(cam,(0,0,.42));cam.data.type="ORTHO";cam.data.ortho_scale=3.4;scene.camera=cam
scene.render.resolution_x=840;scene.render.resolution_y=680;scene.render.resolution_percentage=100;scene.render.filepath=str(out/"TGG_Studio808_RearLoveseat_Preview.png");scene.render.image_settings.file_format="PNG";scene.view_settings.view_transform="AgX"
bpy.ops.render.render(write_still=True)
print("VERIFIED: 2 seat anchors, 1 collider footprint, 2 clear capsule approach positions, exported GLB and BLEND")

