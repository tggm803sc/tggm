import bpy,sys,json,os
from pathlib import Path
root=Path(sys.argv[sys.argv.index("--")+1]).resolve()
def in_root(p):
 try: Path(p).resolve().relative_to(root);return True
 except ValueError:return False
for kind in ("CONFIG","SCRIPTS","EXTENSIONS"):
 p=bpy.utils.user_resource(kind);assert in_root(p),(kind,p)
repo_dir=root/"extensions"
repos=bpy.context.preferences.extensions.repos
repo=repos.new(name="TGG isolated human QA",module="tgg_qa",custom_directory=str(repo_dir),source="USER")
assert Path(repo.directory).resolve()==repo_dir
module="bl_ext.tgg_qa.mpfb"
result=bpy.ops.preferences.addon_enable(module=module)
assert "FINISHED" in result and module in bpy.context.preferences.addons,result
pref=bpy.context.preferences.addons[module].preferences
pref.mh_auto_user_data=False
from bl_ext.tgg_qa.mpfb.services.locationservice import LocationService
home=LocationService.get_user_home();data=LocationService.get_user_data()
assert in_root(home) and in_root(data),(home,data)
from bl_ext.tgg_qa.mpfb.services.humanservice import HumanService
from bl_ext.tgg_qa.mpfb.services.targetservice import TargetService
body=HumanService.create_human()
assert body.type=="MESH" and len(body.data.vertices)>10000
receipt={"extension_enabled":True,"version":"2.0.18","blender":bpy.app.version_string,"isolated_resources":True,"user_home":str(home),"data_root":str(data),"base_mesh_vertices":len(body.data.vertices),"base_mesh_polygons":len(body.data.polygons),"base_mesh_uv_layers":len(body.data.uv_layers),"actual_clothed_character":False}
(root/"mpfb-isolation-preflight.json").write_text(json.dumps(receipt,indent=2),encoding="utf8")
print("TGG_MPFb_ISOLATION="+json.dumps(receipt))
