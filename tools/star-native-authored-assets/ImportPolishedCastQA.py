"""Import four exact native cast derivatives only into a fresh review folder."""
import os,hashlib,json,re
from pathlib import Path
import unreal
EXPECTED={
"denise-household-polished":"d2053a97632f43c2a011704531d357caf36b448afd1873acf25a70cd6ab6a3c8",
"ray-household-polished":"1c8cb85df4f375898ef2e84a5228d7ac74f88823544388fc1abbbe026187fae5",
"nia-household-polished":"ee756274a3e1c666da248d24191eccc72992c4cdddf51e3f2ed67941b91c0dce",
"city-suit-candidate-polished":"38c226af890cc8b77af74160a2b465ebf5c6a99c702cff5c2c9d5eea56c7acf0"}
RUN=os.environ.get("TGG_CAST_QA_RUN","")
def require(expr,msg):
 if not expr:raise RuntimeError(msg)
def main():
 require(re.fullmatch("[0-9a-f]{32}",RUN) and os.environ.get("TGG_CAST_QA_CONFIRM")=="isolated_qa","QA confirmation required")
 require("-TGGNativeQA" in unreal.SystemLibrary.get_command_line(),"QA flag required")
 project=Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())).resolve()
 require(project.name=="TGGWorldReboot" and project.parents[3].name=="worktrees","Unexpected project")
 src=Path(r"D:\TGG\NativeQA\isolated_qa\visual-review-07b2493b680e47258b54403717524980\native-cast-polished-20261225")
 for name,sha in EXPECTED.items():
  require(hashlib.sha256((src/(name+".glb")).read_bytes()).hexdigest()==sha,"Hash mismatch "+name)
 out=project/"Saved"/"TGGQA"/RUN;require(not out.exists(),"Receipt exists");out.mkdir(parents=True)
 root="/Game/TGGWorld/IsolatedImport/CastReview_"+RUN
 lib=unreal.EditorAssetLibrary;require(not lib.does_directory_exist(root),"Destination exists")
 results={}
 for name,sha in EXPECTED.items():
  row={"sha":sha,"status":"FAILED","appearance":"NOT_VERIFIED","gameplay":"NOT_VERIFIED"};results[name]=row
  try:
   dest=root+"/"+name
   manager=unreal.InterchangeManager.get_interchange_manager_scripted()
   require(manager and not manager.is_interchange_active(),"Manager active")
   params=unreal.ImportAssetParameters()
   params.set_editor_property("is_automated",True);params.set_editor_property("replace_existing",False)
   data=manager.create_source_data(str(src/(name+".glb")))
   require(data and manager.import_asset(dest,data,params),"Import failed")
   require(not manager.is_interchange_active(),"Import not complete")
   paths=lib.list_assets(dest,recursive=True,include_folder=False)
   assets=[]
   for path in paths:
    asset=lib.load_asset(path);require(asset is not None,"Unloaded asset")
    assets.append({"path":str(path),"class":asset.get_class().get_name()})
   row["assets"]=assets
   classes=[a["class"] for a in assets];require("SkeletalMesh" in classes and "Skeleton" in classes and classes.count("AnimSequence")>=7,"Skeletal mesh or seven clips missing")
   require(lib.save_directory(dest,only_if_is_dirty=True,recursive=True),"Save failed")
   row["status"]="SKELETAL_IMPORT_SAVED"
  except Exception as e:row["error"]=str(e);unreal.log_warning(name+": "+str(e))
  (out/"cast-import-receipt.json").write_text(json.dumps({"schema":"tgg.native.cast-import.v1","root":root,"results":results},indent=2),encoding="utf8")
 require(all(row["status"]=="SKELETAL_IMPORT_SAVED" for row in results.values()),"One or more cast imports incomplete; inspect receipt")
if __name__=="__main__":main()
