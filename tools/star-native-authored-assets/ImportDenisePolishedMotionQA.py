import unreal,os,hashlib,json,uuid
from pathlib import Path
root=Path(os.environ["TGG_MPFb_QA_ROOT"]).resolve()
src=root/"denise-motion-v2"/"Denise-walk-review.glb"
expected="e889414721e3b07fdba2a68874ec16d2986a7a67d66c0363b3bd1e0af858e4dd"
assert hashlib.sha256(src.read_bytes()).hexdigest()==expected
run=os.environ["TGG_DENISE_RUN"];assert len(run)==32 and all(c in "0123456789abcdef" for c in run)
dest="/Game/TGGWorld/IsolatedImport/DeniseReview_"+run
assert not unreal.EditorAssetLibrary.does_directory_exist(dest)
assert "TGGNativeQA" in unreal.SystemLibrary.get_command_line()
manager=unreal.InterchangeManager.get_interchange_manager_scripted()
source=unreal.InterchangeManager.create_source_data(str(src))
params=unreal.ImportAssetParameters()
params.is_automated=True
params.replace_existing=False
ok=manager.import_asset(dest,source,params)
assert ok,"Interchange failed"
paths=unreal.EditorAssetLibrary.list_assets(dest,recursive=True,include_folder=False)
assets=[]
for path in paths:
    a=unreal.EditorAssetLibrary.load_asset(path)
    if a:
        cls=a.get_class().get_name()
        assets.append({"path":path,"class":cls})
assert any(x["class"]=="SkeletalMesh" for x in assets),assets
assert any(x["class"]=="AnimSequence" for x in assets),assets
assert unreal.EditorAssetLibrary.save_directory(dest,only_if_is_dirty=False,recursive=True)
receipt={"run_id":run,"source_sha256":expected,"asset_destination":dest,"assets":assets,"actual_native_import":True,"visual_verified":False,"retarget_verified":False}
(root/("denise-native-import-"+run+".json")).write_text(json.dumps(receipt,indent=2),encoding="utf8")
unreal.log("TGG_DENISE_IMPORT_OK "+run)
