import bpy,sys,json,math
from pathlib import Path
from mathutils import Vector
root=Path(sys.argv[sys.argv.index("--")+1]).resolve()
def in_root(p):
    try: Path(p).resolve().relative_to(root);return True
    except ValueError:return False
for kind in ("CONFIG","SCRIPTS","EXTENSIONS"):
    assert in_root(bpy.utils.user_resource(kind))
repo=bpy.context.preferences.extensions.repos.new(name="TGG isolated human QA",module="tgg_qa",custom_directory=str(root/"extensions"),source="USER")
assert Path(repo.directory).resolve()==root/"extensions"
module="bl_ext.tgg_qa.mpfb"
assert "FINISHED" in bpy.ops.preferences.addon_enable(module=module)
bpy.context.preferences.addons[module].preferences.mh_auto_user_data=False
from bl_ext.tgg_qa.mpfb.services.locationservice import LocationService
from bl_ext.tgg_qa.mpfb.services.humanservice import HumanService
from bl_ext.tgg_qa.mpfb.services.targetservice import TargetService
from bl_ext.tgg_qa.mpfb.services.exportservice import ExportService
from bl_ext.tgg_qa.mpfb.services.objectservice import ObjectService
data=Path(LocationService.get_user_data());assert in_root(data)
out=root/"denise-prototype-v4";out.mkdir(exist_ok=True)
assert not (out/"Denise-editable.blend").exists()
bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
macro=TargetService.get_default_macro_info_dict()
macro.update(gender=0.0,age=0.61,weight=0.57,muscle=0.40,height=0.50,proportions=0.52)
body=HumanService.create_human(macro_detail_dict=macro)
body.name="Denise_Review_Body"
skin=data/"skins/middleage_african_female/middleage_african_female.mhmat"
assert skin.is_file()
HumanService.set_character_skin(str(skin),body,skin_type="GAMEENGINE")
rig=HumanService.add_builtin_rig(body,"mixamo",import_weights=True)
assert rig and len(rig.data.bones)>40
rig.name="Denise_Review_Rig"
items=[("clothes/female_casualsuit01/female_casualsuit01.mhclo","Clothes"),("clothes/shoes01/shoes01.mhclo","Clothes"),("hair/bob01/bob01.mhclo","Hair"),("eyes/high-poly/high-poly.mhclo","Eyes"),("eyebrows/eyebrow001/eyebrow001.mhclo","Eyebrows"),("eyelashes/eyelashes01/eyelashes01.mhclo","Eyelashes")]
parts=[body]
for rel,kind in items:
    p=data/rel;assert p.is_file(),rel
    obj=HumanService.add_mhclo_asset(str(p),body,asset_type=kind,subdiv_levels=1,material_type="GAMEENGINE")
    assert obj and obj.type=="MESH" and len(obj.data.vertices)>0,rel
    parts.append(obj)
    print("TGG_PART",rel,len(obj.data.vertices),flush=True)
bpy.context.view_layer.update()
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(out/"Denise-editable.blend"))
(out/"design-preset.json").write_text(json.dumps({"candidate":"Denise","identity_final":False,"macro":macro,"skin":str(skin.relative_to(data)),"assets":[p for p,k in items],"rig":"mixamo","source":"official CC0 system assets","material":"GAMEENGINE"},indent=2),encoding="utf8")
# Render the editable original; separate export is produced from copies only.
scene=bpy.context.scene
coords=[o.matrix_world@Vector(c) for o in parts for c in o.bound_box]
zmin=min(v.z for v in coords);zmax=max(v.z for v in coords);h=zmax-zmin
assert 1.3<h<2.2,(zmin,zmax,h)
def aim(o,point):o.rotation_euler=(Vector(point)-o.location).to_track_quat("-Z","Y").to_euler()
def area(name,loc,power,size,color):
    d=bpy.data.lights.new(name,"AREA");o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=loc;d.energy=power;d.shape="DISK";d.size=size;d.color=color;aim(o,(0,0,zmin+h*.59))
area("Warm key",(2,-3,3),650,3,(1,.84,.72));area("Soft fill",(-3,-1,2),420,3,(.75,.85,1));area("Rim",(1,2,3),550,2,(1,.91,.78))
scene.world.color=(.22,.22,.22)
camdata=bpy.data.cameras.new("Review camera");cam=bpy.data.objects.new("Review camera",camdata);scene.collection.objects.link(cam);scene.camera=cam
scene.render.engine="CYCLES"
scene.cycles.samples=16;scene.cycles.use_denoising=True
scene.render.resolution_x=800;scene.render.resolution_y=900;scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
camdata.type="ORTHO";camdata.ortho_scale=h*1.37
cam.location=(0,-4,zmin+h*.52);aim(cam,(0,0,zmin+h*.52))
scene.render.filepath=str(out/"denise-fullbody.png");bpy.ops.render.render(write_still=True)
camdata.ortho_scale=h*.36
cam.location=(.22,-3,zmin+h*.86);aim(cam,(0,0,zmin+h*.86))
scene.render.filepath=str(out/"denise-face.png");bpy.ops.render.render(write_still=True)
# Export using a separate copy and masks baked; editable source remains untouched.
copyrig=ExportService.create_character_copy(rig,name_suffix="_Game")
copybody=ObjectService.find_object_of_type_amongst_nearest_relatives(copyrig)
assert copybody and copybody!=body
# Unreal may ignore glTF default macro morph weights: bake the selected identity into the export copy.
for export_obj in copyrig.children_recursive:
    if export_obj.type=="MESH" and export_obj.data.shape_keys:
        bpy.context.view_layer.objects.active=export_obj
        export_obj.select_set(True)
        bpy.ops.object.shape_key_remove(all=True,apply_mix=True)
        assert export_obj.data.shape_keys is None
        export_obj.select_set(False)
ExportService.bake_modifiers_remove_helpers(copybody,bake_masks=True,bake_subdiv=False,remove_helpers=True)
bpy.ops.object.select_all(action="DESELECT")
copyrig.select_set(True)
for obj in copyrig.children_recursive:
    obj.select_set(True)
bpy.context.view_layer.objects.active=copyrig
bpy.ops.export_scene.gltf(filepath=str(out/"Denise-review.glb"),export_format="GLB",use_selection=True,export_apply=True,export_animations=False,export_morph=False)
assert (out/"Denise-review.glb").stat().st_size>100000
receipt={"candidate":"Denise","final_identity":False,"source":"MPFB 2.0.18 / CC0 core","height_m":h,"bones":len(rig.data.bones),"parts":[{"name":o.name,"vertices":len(o.data.vertices),"material_count":len(o.data.materials)} for o in parts],"real_native_unreal_render":False,"animation_retarget_verified":False,"editable":True,"exported_bytes":(out/"Denise-review.glb").stat().st_size}
(out/"denise-receipt.json").write_text(json.dumps(receipt,indent=2),encoding="utf8")
print("TGG_DENISE="+json.dumps(receipt),flush=True)
