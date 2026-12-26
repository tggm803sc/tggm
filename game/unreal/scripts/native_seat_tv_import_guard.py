"""Portable path/manifest guards for isolated native seat/TV import.
No Unreal import, writes or success simulation from this module."""
import json, pathlib, re, hashlib
from native_seat_tv_preflight import require,check_inputs,load_plan,pinned_file
ROOT="/Game/TGGWorld/IsolatedImport/"
def guard_run(run_id, confirmation, project, expected, world):
    require(re.fullmatch(r"[0-9a-f]{32}",run_id or "") is not None,"Unique run ID required")
    require(confirmation=="import_disposable_seat_tv_only","Explicit disposable import confirmation required")
    project=pathlib.Path(project).resolve(strict=True)
    expected=pathlib.Path(expected).resolve(strict=True)
    require(project==expected and project.name=="SeatRemoteReview_"+run_id,"Wrong isolated project")
    marker=project/(".tgg-seat-review-"+run_id)
    require(marker.is_file() and not marker.is_symlink() and marker.read_text().strip()==run_id,"Missing disposable marker")
    ns=ROOT+"SeatRemoteReview_"+run_id+"/"
    require(world==ns+"Map/SeatRemoteReview.SeatRemoteReview","Wrong actual editor map")
    require(not (project/"Content"/"TGGWorld"/"IsolatedImport"/("SeatRemoteReview_"+run_id)/"Imported").exists(),"Import output already exists")
    return project, ns
def asset_record(project,ns,record,area="Binding"):
    require(isinstance(record,dict) and set(record)=={"path","sha256"},"Asset mapping must contain actual object path and file hash")
    path=record["path"]
    require(isinstance(path,str) and path.startswith(ns+area+"/") and re.fullmatch(r"/Game/[A-Za-z0-9_/]+\.[A-Za-z0-9_]+",path),"Asset outside run binding namespace")
    pkg,obj=path.rsplit(".",1)
    require(pkg.rsplit("/",1)[-1]==obj,"Object/package mismatch")
    require(re.fullmatch("[0-9a-f]{64}",record["sha256"] or "") is not None,"Explicit file SHA required")
    p=project/"Content"/(pkg[len("/Game/"):]+".uasset")
    require(p.is_file() and not p.is_symlink() and p.resolve()==p,"Missing or redirected selected asset")
    require(hashlib.sha256(p.read_bytes()).hexdigest()==record["sha256"],"Selected asset byte hash mismatch")
    return path
def validate_selection(project,ns,selection):
    require(isinstance(selection,dict) and set(selection)=={"schema","skeleton","parts","animation_pipeline","audio_pipeline"} and selection["schema"]=="tgg.seat-tv.selected-binding.v1","Invalid explicit selected binding format")
    require(isinstance(selection["parts"],list) and len(selection["parts"])==7,"Seven selected actual meshes required")
    paths={k:asset_record(project,ns,selection[k]) for k in ["skeleton","animation_pipeline","audio_pipeline"]}
    paths["parts"]=[asset_record(project,ns,x) for x in selection["parts"]]
    require(len(set([paths["skeleton"],paths["animation_pipeline"],paths["audio_pipeline"],*paths["parts"]]))==10,"Duplicate selected assets")
    return paths
def source_bone_map(p):
    import struct
    with p.open("rb") as f:
        f.read(12);n,kind=struct.unpack("<I4s",f.read(8));require(kind==b"JSON" and 0<n<32*1024*1024,"Invalid GLB JSON");data=json.loads(f.read(n))
    nodes=data["nodes"]; parents={}
    for i,node in enumerate(nodes):
        for child in node.get("children",[]):
            require(child not in parents,"Ambiguous GLB node parent");parents[child]=i
    maps=[]
    for skin in data.get("skins",[]):
        j=skin["joints"];require(len(j)==52 and len(set(j))==52,"Expected 52 unique joints")
        names={i:nodes[i]["name"] for i in j};require(len(set(names.values()))==52,"Duplicate joint names")
        m={names[i]:names.get(parents.get(i),"") for i in j};maps.append(m)
    require(maps and all(m==maps[0] for m in maps),"Inconsistent source skin hierarchies")
    return maps[0]
def checked_sources(clips,audio):
    check_inputs(clips,audio)
    plan=load_plan()
    maps=[source_bone_map(pinned_file(clips,c["file"],c["sha256"])) for c in plan["clips"]]
    require(all(m==maps[0] for m in maps),"Clip source joint maps differ")
    return plan,maps[0]
