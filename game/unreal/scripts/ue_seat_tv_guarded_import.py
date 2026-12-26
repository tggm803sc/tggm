"""Opt-in editor-only import runner. Never starts Unreal or touches live project.
Only a prepared fresh disposable project with explicit verified selection may run."""
import os, sys, pathlib, json, math, re
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from native_seat_tv_import_guard import guard_run,validate_selection,checked_sources
from native_seat_tv_preflight import require,pinned_file
def run():
    import unreal
    run_id=os.environ.get("TGG_SEAT_REVIEW_RUN_ID","")
    flags=unreal.SystemLibrary.get_command_line()
    require(re.search(r"(?:^|\s)-TGGNativeQA(?:\s|$)",flags,re.I),"Native QA command-line flag required")
    require(re.search(r"(?:^|\s)-TGGSeatRemoteImportQA(?:\s|$)",flags,re.I),"Explicit seat import command-line flag required")
    world_sub=unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
    def world_path():
        w=world_sub.get_editor_world();require(w is not None,"No actual editor world");return w.get_path_name()
    project,ns=guard_run(run_id,os.environ.get("TGG_SEAT_REVIEW_CONFIRM"),unreal.Paths.project_dir(),os.environ["TGG_SEAT_REVIEW_PROJECT"],world_path())
    selection=json.loads(pathlib.Path(os.environ["TGG_SEAT_REVIEW_SELECTION_JSON"]).read_text(encoding="utf-8"))
    selected=validate_selection(project,ns,selection)
    clips=os.environ["TGG_SEAT_REVIEW_CLIPS"];audio=os.environ["TGG_SEAT_REVIEW_AUDIO"]
    plan,bones=checked_sources(clips,audio)
    lib=unreal.EditorAssetLibrary
    def actual(path,cls):
        obj=lib.load_asset(path);require(isinstance(obj,cls) and obj.get_path_name()==path,"Missing/mismatched selected asset: "+path);return obj
    skeleton=actual(selected["skeleton"],unreal.Skeleton)
    def mesh_map(mesh):
        component=unreal.SkeletalMeshComponent()
        component.set_skeletal_mesh_asset(mesh)
        require(component.get_num_bones()==52,"Native mesh does not expose exact 52 bones")
        result={}
        for i in range(52):
            name=str(component.get_bone_name(i));parent=str(component.get_parent_bone(name))
            result[name]="" if parent.lower() in ("none","") else parent
        return result
    for path in selected["parts"]:
        part=actual(path,unreal.SkeletalMesh)
        require(part.get_editor_property("skeleton")==skeleton and mesh_map(part)==bones,"Selected actual mesh skeleton hierarchy mismatch: "+path)
    anim=actual(selected["animation_pipeline"],unreal.InterchangeGenericAssetsPipeline)
    common=anim.get_editor_property("common_skeletal_meshes_and_animations_properties")
    require(common.get_editor_property("skeleton")==skeleton,"Selected animation pipeline not bound to verified skeleton")
    require(common.get_editor_property("import_only_animations") and not common.get_editor_property("try_auto_select_skeleton") and not common.get_editor_property("add_curve_metadata_to_skeleton") and not common.get_editor_property("use_t0_as_ref_pose"),"Unsafe animation pipeline settings")
    require(anim.get_editor_property("animation_pipeline").get_editor_property("import_animations"),"Animation import disabled")
    require(not anim.get_editor_property("mesh_pipeline").get_editor_property("update_skeleton_reference_pose"),"Reference pose update prohibited")
    audio_cls=getattr(unreal,"InterchangeGenericAudioPipeline",None)
    require(audio_cls is not None,"Installed UE has no verified generic audio pipeline; HOLD before importing")
    actual(selected["audio_pipeline"],audio_cls)
    getter=getattr(unreal.InterchangeManager,"get_interchange_manager_scripted",None);require(callable(getter),"Required scripted Interchange API missing")
    manager=getter()
    require(manager and all(callable(getattr(manager,k,None)) for k in ("create_source_data","import_asset","is_interchange_active")) and not manager.is_interchange_active(),"Interchange unavailable or busy")
    loading=unreal.EditorLoadingAndSavingUtils
    def dirty():
        return {x.get_path_name() for x in loading.get_dirty_content_packages()}|{x.get_path_name() for x in loading.get_dirty_map_packages()}
    require(not dirty(),"Project contains unsaved changes; HOLD")
    root=ns+"Imported"
    require(not lib.does_directory_exist(root),"Output directory already exists")
    before=set(lib.list_assets("/Game",recursive=True,include_folder=False))
    exact_world=world_path()
    receipt={"schema":"tgg.native-seat-tv-import-review.v1","run_id":run_id,"native_verified":False,"status":"HOLD","source_hashes_verified":True,"selected_mesh_hierarchy_verified":True,"assets":{},"runtime_holds":plan["holds"]}
    def same_world(): require(world_path()==exact_world,"Editor world changed")
    def inspect_one(item,directory,pipeline,cls,source_dir):
        same_world();require(not manager.is_interchange_active(),"Other import is active")
        require(not lib.does_directory_exist(directory),"Destination collision")
        source=pinned_file(source_dir,item["file"],item["sha256"])
        params=unreal.ImportAssetParameters()
        params.set_editor_property("is_automated",True);params.set_editor_property("replace_existing",False)
        params.set_editor_property("force_show_dialog",False)
        params.set_editor_property("override_pipelines",[unreal.SoftObjectPath(pipeline)])
        source_data=manager.create_source_data(str(source));require(source_data is not None,"Missing Interchange source data")
        require(manager.import_asset(directory,source_data,params),"Interchange import failed")
        require(not manager.is_interchange_active(),"Interchange did not finish");same_world()
        paths=lib.list_assets(directory,recursive=True,include_folder=False)
        require(len(paths)==1,"Expected exactly one imported asset; HOLD unexpected output")
        obj=actual(paths[0],cls)
        require(obj.get_path_name().startswith(directory+"/"),"Imported asset outside destination")
        data=obj.get_editor_property("asset_import_data")
        files=data.extract_filenames();require(len(files)==1 and pathlib.Path(files[0]).resolve()==source.resolve(),"Actual imported file provenance mismatch")
        pinned_file(source_dir,item["file"],item["sha256"])
        return obj
    try:
        for c in plan["clips"]:
            seq=inspect_one(c,root+"/Animations/"+c["id"],selected["animation_pipeline"],unreal.AnimSequence,clips)
            require(seq.get_editor_property("skeleton")==skeleton,"Imported sequence uses a different skeleton")
            length=seq.get_play_length()
            require(math.isfinite(length) and abs(length-(c["frames"]-1)/plan["fps"])<=2/plan["fps"],"Imported clip duration mismatch")
            receipt["assets"][c["id"]]={"path":seq.get_path_name(),"length_seconds":length}
        for c in plan["audio"]:
            sound=inspect_one(c,root+"/Dialogue/"+c["id"].replace("-","_"),selected["audio_pipeline"],unreal.SoundWave,audio)
            duration=sound.get_duration();require(math.isfinite(duration) and abs(duration-c["duration_seconds"])<.1,"Imported WAV duration mismatch")
            receipt["assets"][c["id"]]={"path":sound.get_path_name(),"duration_seconds":duration}
        same_world()
        after=set(lib.list_assets("/Game",recursive=True,include_folder=False))
        require(before<=after and all(p.startswith(root+"/") for p in after-before),"Asset registry changed outside new import root")
        require(all(p.startswith(root+"/") for p in dirty()),"Dirty package outside new root; no save")
        require(validate_selection(project,ns,selection)==selected,"Selected asset bytes changed")
        for path in selected["parts"]:require(mesh_map(actual(path,unreal.SkeletalMesh))==bones,"Selected mesh hierarchy changed")
        require(len(receipt["assets"])==9,"Incomplete import")
        require(lib.save_directory(root,only_if_is_dirty=True,recursive=True),"Isolated content save failed")
        require(not dirty(),"Unexpected unsaved packages after isolated save")
        receipt["status"]="IMPORTED_ASSET_BINDING_CHECKED_RUNTIME_HOLD"
    except Exception as e:
        receipt["error"]=str(e);print(json.dumps(receipt));raise
    print(json.dumps(receipt))
if __name__=="__main__":
    try:run()
    except Exception as e:print("TGG_SEAT_TV_IMPORT_HOLD:",str(e));raise
