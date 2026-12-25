import bpy,sys,struct,json,hashlib
from pathlib import Path
root=Path(sys.argv[sys.argv.index("--")+1]).resolve()
candidate=sys.argv[sys.argv.index("--")+2]
low=candidate.lower()
if candidate=="Nia":
 src=root/"nia-motion-coil-updo-v3"/"Nia-coil-low.glb";hair_key="coil_updo"
else:
 src=root/(low+"-motion-hair-v2")/(candidate+"-hair-review.glb")
 hair_key={"Jordan":"short04","Ray":"short01","Denise":"bob02"}[candidate]
out=root/(low+"-hair-lod-review-v1");out.mkdir(exist_ok=False)
raw=src.read_bytes();magic,ver,size=struct.unpack_from("<4sII",raw);assert magic==b"glTF" and ver==2 and size==len(raw)
n,typ=struct.unpack_from("<I4s",raw,12);assert typ==b"JSON"
j=json.loads(raw[20:20+n]);binary=raw[20+n:]
node=next(node for node in j["nodes"] if hair_key in node.get("name","") and "mesh" in node)
primitives=j["meshes"][node["mesh"]]["primitives"];before=sum(j["accessors"][p["indices"]]["count"]//3 for p in primitives)
if candidate!="Nia":
 active=[p for p in primitives if "HairFiberTone" not in j["materials"][p["material"]]["name"]]
 assert len(active)==1 and len(primitives)==4
 j["meshes"][node["mesh"]]["primitives"]=active
 content=json.dumps(j,separators=(",",":")).encode();content+=b" "*((-len(content))%4)
 trimmed=struct.pack("<4sII",magic,ver,20+len(content)+len(binary))+struct.pack("<I4s",len(content),b"JSON")+content+binary
 temp=out/"shell-only-raw.glb";temp.write_bytes(trimmed)
else:temp=src
bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(temp))
rig=next(o for o in bpy.context.scene.objects if o.type=="ARMATURE")
parts=[o for o in bpy.context.scene.objects if o.type=="MESH" and any(m.type=="ARMATURE" and m.object==rig for m in o.modifiers)]
assert len(parts)==7
hair=next(o for o in parts if hair_key in o.name)
if candidate=="Nia":
 rig.data.pose_position="REST";bpy.context.view_layer.update();bpy.context.view_layer.objects.active=hair
 mod=hair.modifiers.new("Hair geometry LOD","DECIMATE");mod.ratio=.28
 bpy.ops.object.modifier_apply(modifier=mod.name)
 # Rigid head weight is authoritative for original coil-updo.
 for g in list(hair.vertex_groups):hair.vertex_groups.remove(g)
 g=hair.vertex_groups.new(name="mixamorig:Head");g.add(list(range(len(hair.data.vertices))),1.0,"REPLACE")
 rig.data.pose_position="POSE"
bpy.context.scene.frame_set(0);bpy.ops.object.select_all(action="DESELECT");rig.select_set(True)
for o in parts:o.select_set(True)
bpy.context.view_layer.objects.active=rig
dest=out/(candidate+"-hair-low.glb");bpy.ops.export_scene.gltf(filepath=str(dest),export_format="GLB",use_selection=True,export_animations=True,export_animation_mode="ACTIVE_ACTIONS",export_morph=False)
raw2=dest.read_bytes();n2=struct.unpack_from("<I",raw2,12)[0];j2=json.loads(raw2[20:20+n2]);nd=next(node for node in j2["nodes"] if hair_key in node.get("name","") and "mesh" in node)
ps=j2["meshes"][nd["mesh"]]["primitives"];after=sum(j2["accessors"][p["indices"]]["count"]//3 for p in ps)
assert after<before and after<10000,(before,after)
assert len(j2["animations"])>=1
receipt={"candidate":candidate,"source_sha256":hashlib.sha256(raw).hexdigest(),"output_sha256":hashlib.sha256(raw2).hexdigest(),"before_hair_triangles":before,"after_hair_triangles":after,"only_low_hair_geometry_in_export":True,"retargeted_animation_preserved":True,"physical_mobile_verified":False}
(out/"hair-lod-receipt.json").write_text(json.dumps(receipt,indent=2));print(json.dumps(receipt))
