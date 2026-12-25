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
out=root/"denise-prototype-detail-v1";out.mkdir(exist_ok=True)
assert not (out/"Denise-editable.blend").exists()
bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
macro=TargetService.get_default_macro_info_dict()
macro.update(gender=0.0,age=0.61,weight=0.57,muscle=0.4,height=0.5,proportions=0.52)
body=HumanService.create_human(macro_detail_dict=macro)
body.name="Denise_Review_Body"
# Original identity refinement, using authored MakeHuman detail morphs, not a copied likeness.
detail_specs={"head/head-round.target.gz":0.18,"chin/chin-width-decr.target.gz":0.12,"cheek/l-cheek-volume-incr.target.gz":0.15,"cheek/r-cheek-volume-incr.target.gz":0.15,"mouth/mouth-laugh-lines-out.target.gz":0.19,"nose/nose-scale-horiz-incr.target.gz":0.1,"mouth/mouth-cupidsbow-incr.target.gz":0.12,"forehead/forehead-scale-vert-incr.target.gz":0.08}
target_dir=Path(LocationService.get_mpfb_data("targets"))
for rel,weight in detail_specs.items():
    p=target_dir/rel;assert p.is_file(),rel
    TargetService.load_target(body,str(p),weight=weight)
bpy.context.view_layer.update()
skin=data/"skins/middleage_african_female/middleage_african_female.mhmat"
assert skin.is_file()
HumanService.set_character_skin(str(skin),body,skin_type="GAMEENGINE")
# Seeded, original UV-space micro surface textures. These are procedural, not a scan.
import numpy as np
rng=np.random.default_rng(20271226);size=2048
noise=rng.standard_normal((size,size),dtype=np.float32)
smooth=(noise+np.roll(noise,1,0)+np.roll(noise,-1,0)+np.roll(noise,1,1)+np.roll(noise,-1,1))/5.0
micro=(noise*.28+smooth*.72)
gx=(np.roll(micro,-1,1)-np.roll(micro,1,1))*.065
gy=(np.roll(micro,-1,0)-np.roll(micro,1,0))*.065
nn=np.sqrt(1+gx*gx+gy*gy)
norm=np.stack((.5-.5*gx/nn,.5-.5*gy/nn,.5+.5/nn,np.ones_like(nn)),axis=-1).astype(np.float32)
rough=np.clip(.65+smooth*.045,.52,.78).astype(np.float32)
def make_image(name,pixels):
    img=bpy.data.images.new(name,width=size,height=size,alpha=True,float_buffer=False)
    img.colorspace_settings.name="Non-Color";img.pixels.foreach_set(pixels.ravel());img.update()
    img.filepath_raw=str(out/(name+".png"));img.file_format="PNG";img.save()
    return img
normal_image=make_image("TGG_Denise_SkinMicroNormal",norm)
rough_image=make_image("TGG_Denise_SkinMicroRoughness",np.stack((rough,rough,rough,np.ones_like(rough)),axis=-1))
mat=body.data.materials[0];nodes=mat.node_tree.nodes;links=mat.node_tree.links
bsdf=next(n for n in nodes if n.type=="BSDF_PRINCIPLED")
for field in ("Normal","Roughness"):
    for link in list(bsdf.inputs[field].links):links.remove(link)
tex=nodes.new("ShaderNodeTexImage");tex.image=normal_image;normal=nodes.new("ShaderNodeNormalMap");normal.inputs["Strength"].default_value=.22;links.new(tex.outputs["Color"],normal.inputs["Color"]);links.new(normal.outputs["Normal"],bsdf.inputs["Normal"])
texr=nodes.new("ShaderNodeTexImage");texr.image=rough_image;links.new(texr.outputs["Color"],bsdf.inputs["Roughness"])
bsdf.inputs["Metallic"].default_value=0.0
rig=HumanService.add_builtin_rig(body,"mixamo",import_weights=True)
assert rig and len(rig.data.bones)>40
rig.name="Denise_Review_Rig"
items=[("clothes/female_elegantsuit01/female_elegantsuit01.mhclo","Clothes"),("clothes/shoes04/shoes04.mhclo","Clothes"),("hair/bob02/bob02.mhclo","Hair"),("eyes/high-poly/high-poly.mhclo","Eyes"),("eyebrows/eyebrow001/eyebrow001.mhclo","Eyebrows"),("eyelashes/eyelashes01/eyelashes01.mhclo","Eyelashes")]
parts=[body]
for rel,kind in items:
    p=data/rel;assert p.is_file(),rel
    obj=HumanService.add_mhclo_asset(str(p),body,asset_type=kind,subdiv_levels=1,material_type="GAMEENGINE")
    assert obj and obj.type=="MESH" and len(obj.data.vertices)>0,rel
    parts.append(obj)
    print("TGG_PART",rel,len(obj.data.vertices),flush=True)
# Keep a higher-resolution skin surface in the editable rig; the final copy is baked separately.
sub=body.modifiers.new("TGG review detail subdivision","SUBSURF");sub.levels=1;sub.render_levels=1
bpy.context.view_layer.update()
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(out/"Denise-editable.blend"))
(out/"design-preset.json").write_text(json.dumps({"candidate":"Denise","identity_final":False,"macro":macro,"skin":str(skin.relative_to(data)),"assets":[p for p,k in items],"rig":"mixamo","detail_targets":detail_specs,"micro_surface":"procedural 2048 normal and roughness","source":"official CC0 system assets","material":"GAMEENGINE"},indent=2),encoding="utf8")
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
scene.cycles.samples=32;scene.cycles.use_denoising=True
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
ExportService.bake_modifiers_remove_helpers(copybody,bake_masks=True,bake_subdiv=True,remove_helpers=True)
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
