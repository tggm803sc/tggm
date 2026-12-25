"""Import only the existing licensed player candidate into a fresh isolated QA folder."""
import hashlib,json,os,re,sys,traceback
from pathlib import Path
import unreal
RUN=os.environ.get("TGG_AVATAR_QA_RUN","")
CONFIRM=os.environ.get("TGG_AVATAR_QA_CONFIRM","")
EXPECTED="c41f2bfc62b03a8dd8fbae37d201d4c73bba3806678984c6895f59a7cbf22c4f"
def require(condition,message):
    if not condition: raise RuntimeError(message)
def main():
    require(re.fullmatch(r"[0-9a-f]{32}",RUN) and CONFIRM=="isolated_qa","Explicit QA confirmation required")
    require(unreal.SystemLibrary.get_command_line().find("-TGGNativeQA")>=0,"QA engine flag required")
    project=Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())).resolve()
    require(project.name=="TGGWorldReboot" and project.parents[3].name=="worktrees","Unexpected project location")
    repo=project.parents[2]
    source=repo/"world/src/world/assets/characters/identity/casual-man-rigged.glb"
    require(source.is_file() and hashlib.sha256(source.read_bytes()).hexdigest()==EXPECTED,"Player source hash mismatch")
    receipt_dir=project/"Saved"/"TGGQA"/RUN
    require(not receipt_dir.exists(),"Receipt directory already exists")
    receipt_dir.mkdir(parents=True)
    dest="/Game/TGGWorld/IsolatedImport/AvatarReview_"+RUN
    library=unreal.EditorAssetLibrary
    receipt={"schema":"tgg.native.avatar-import.v1","source_sha256":EXPECTED,"destination":dest,"status":"IN_PROGRESS","appearance":"NOT_VERIFIED","gameplay":"NOT_VERIFIED"}
    try:
        require(not library.does_directory_exist(dest),"Destination exists")
        manager=unreal.InterchangeManager.get_interchange_manager_scripted()
        require(manager is not None and not manager.is_interchange_active(),"Import manager unavailable")
        params=unreal.ImportAssetParameters()
        params.set_editor_property("is_automated",True)
        params.set_editor_property("replace_existing",False)
        data=manager.create_source_data(str(source))
        require(data is not None and manager.import_asset(dest,data,params),"Interchange import_asset failed")
        require(not manager.is_interchange_active(),"Import did not finish")
        paths=library.list_assets(dest,recursive=True,include_folder=False)
        assets=[]
        for path in paths:
            asset=library.load_asset(path)
            require(asset is not None,"Failed to load imported object")
            assets.append({"path":str(path),"class":asset.get_class().get_name()})
        receipt["assets"]=assets
        classes=[a["class"] for a in assets]
        require("SkeletalMesh" in classes and "Skeleton" in classes and classes.count("AnimSequence")>=2,"Expected skeletal mesh, skeleton and two animation sequences absent")
        require(library.save_directory(dest,only_if_is_dirty=True,recursive=True),"Could not save isolated packages")
        receipt["status"]="SKELETAL_IMPORT_SAVED"
    except Exception as exc:
        receipt["status"]="FAILED"
        receipt["error"]=str(exc)
        raise
    finally:
        (receipt_dir/"avatar-import-receipt.json").write_text(json.dumps(receipt,indent=2),encoding="utf-8")
if __name__=="__main__":
    main()
