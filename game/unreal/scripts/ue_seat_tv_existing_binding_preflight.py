"""Explicit read-only Unreal editor binding preflight, NOT an import script.
Never run inside the current live house editor. Requires a separately prepared
disposable project/map, actual pinned local files and operator mapping.
"""
import json, os, pathlib, re, sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from native_seat_tv_preflight import check_inputs, load_plan, require
def run():
    import unreal
    run_id=os.environ.get("TGG_SEAT_REVIEW_RUN_ID","")
    require(re.fullmatch("[0-9a-f]{32}",run_id) is not None,"Explicit isolated run id required")
    require(os.environ.get("TGG_SEAT_REVIEW_CONFIRM")=="read_only_disposable_binding","Explicit review opt-in required")
    project=pathlib.Path(unreal.Paths.project_dir()).resolve()
    expected=pathlib.Path(os.environ["TGG_SEAT_REVIEW_PROJECT"]).resolve(strict=True)
    require(project==expected and project.name=="SeatRemoteReview_"+run_id,"Wrong project; refuse existing house/editor")
    marker=project/(".tgg-seat-review-"+run_id)
    require(marker.is_file() and not marker.is_symlink() and marker.read_text().strip()==run_id,"Disposable project marker missing")
    namespace="/Game/TGGWorld/IsolatedImport/SeatRemoteReview_"+run_id+"/"
    world=unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    require(world and world.get_path_name().startswith(namespace),"Wrong isolated map")
    check_inputs(os.environ["TGG_SEAT_REVIEW_CLIPS"],os.environ["TGG_SEAT_REVIEW_AUDIO"])
    plan=load_plan()
    mapping=json.loads(pathlib.Path(os.environ["TGG_SEAT_REVIEW_MAP_JSON"]).read_text(encoding="utf-8"))
    require(set(mapping)=={"skeleton","parts","clips","audio"},"Unexpected mapping keys")
    def actual(path,cls):
        require(isinstance(path,str) and path.startswith(namespace) and ".." not in path and not any(c.isspace() for c in path),"Asset outside disposable namespace")
        obj=unreal.EditorAssetLibrary.load_asset(path)
        require(isinstance(obj,cls),"Missing or wrong asset class: "+path)
        return obj
    skeleton=actual(mapping["skeleton"],unreal.Skeleton)
    require(isinstance(mapping["parts"],list) and len(mapping["parts"])==7 and len(set(mapping["parts"]))==7,"Exactly seven unique mapped existing Jordan parts required")
    for path in mapping["parts"]:
        part=actual(path,unreal.SkeletalMesh)
        require(part.get_editor_property("skeleton")==skeleton,"Mesh skeleton mismatch: "+path)
    require(set(mapping["clips"])=={c["id"] for c in plan["clips"]} and len(set(mapping["clips"].values()))==4,"Explicit unique clip mapping needed")
    for clip in plan["clips"]:
        seq=actual(mapping["clips"][clip["id"]],unreal.AnimSequence)
        require(seq.get_editor_property("skeleton")==skeleton,"Sequence skeleton mismatch")
        length=seq.get_play_length()
        # Imported frame/sample conventions may differ by one frame.
        require(abs(length-(clip["frames"]-1)/plan["fps"])<=2/plan["fps"],"Clip duration mismatch")
    require(set(mapping["audio"])=={c["id"] for c in plan["audio"]} and len(set(mapping["audio"].values()))==5,"Explicit unique audio mapping needed")
    for clip in plan["audio"]:
        sound=actual(mapping["audio"][clip["id"]],unreal.SoundWave)
        require(abs(sound.get_duration()-clip["duration_seconds"])<.1,"Dialogue duration mismatch")
    # Asset references and durations alone cannot attest imported bone count/pose,
    # material fidelity, source provenance, seat/socket/physical playback.
    unreal.log("TGG_SEAT_BINDING_PREFLIGHT: existing asset class/skeleton reference/duration checks only; HOLD actual provenance, 52-bone mapping, collision, remote socket, transitions, playback, lip sync. No writes.")
if __name__=="__main__":
    try: run()
    except Exception as e:
        # Never produce a success receipt on missing UE API or failed guard.
        print("TGG_SEAT_BINDING_HOLD:",str(e))
        raise
