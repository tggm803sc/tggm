"""Read-only preflight for the actual reviewed local clip and dialogue inputs.
No file output, import, editor launch or Unreal/runtime success receipt."""
import argparse, hashlib, json, pathlib, wave, struct, sys
ROOT=pathlib.Path(__file__).resolve().parents[1]
def require(ok,message):
    if not ok: raise ValueError(message)
def read_json(p): return json.loads(p.read_text(encoding="utf-8"))
def load_plan():
    plan=read_json(ROOT/"qa/jordan-seat-tv-binding-plan.json")
    clip=read_json(ROOT/"qa/jordan-seat-clips-review.json")
    audio=read_json(ROOT/"qa/tv-original-dialogue-review.json")
    require(plan["native_verified"] is False and clip["native_unreal_verified"] is False and audio["native_playback_verified"] is False,"Native proof must remain held")
    require(plan["clips"]==[dict(id=x["clip"],file=x["file"],sha256=x["sha256"],frames=x["frame_count"],bones=x["bones"],parts=x["parts"]) for x in clip["clips"]],"Clip receipt mismatch")
    require(plan["audio"]==[dict(id=x["id"],file=x["file"],sha256=x["sha256"].lower(),bytes=x["bytes"],duration_seconds=x["duration_seconds"],caption=x["caption"]) for x in audio["clips"]],"Audio receipt mismatch")
    require([s["channel"] for s in plan["stations"]]==[3,4,5,6],"Native station index mismatch")
    require(sorted(i for s in plan["stations"] for i in s["dialogue"])==sorted(x["id"] for x in plan["audio"]),"Dialogue mapping mismatch")
    return plan
def pinned_file(directory, name, expected):
    d=pathlib.Path(directory).resolve(strict=True)
    require(d.is_dir() and pathlib.Path(name).name==name,"Invalid source directory or filename")
    p=d/name
    require(p.is_file() and not p.is_symlink() and p.resolve().parent==d,"Missing or redirected input: "+name)
    digest=hashlib.sha256()
    with p.open("rb") as f:
        while block:=f.read(1024*1024): digest.update(block)
    require(digest.hexdigest()==expected,"Unapproved input hash: "+name)
    return p
def check_glb(p):
    with p.open("rb") as f:
        magic,version,length=struct.unpack("<4sII",f.read(12))
        require(magic==b"glTF" and version==2 and length==p.stat().st_size,"Invalid GLB container")
        n,kind=struct.unpack("<I4s",f.read(8))
        require(kind==b"JSON" and 0<n<32*1024*1024,"Invalid GLB metadata")
        data=json.loads(f.read(n))
    require(bool(data.get("animations")) and any(len(s.get("joints",[]))==52 for s in data.get("skins",[])),"Reviewed animation/52-joint skin unavailable")
def check_audio(p,expected):
    require(p.stat().st_size==expected["bytes"],"WAV size mismatch")
    with wave.open(str(p),"rb") as w:
        require((w.getnchannels(),w.getframerate(),w.getsampwidth())==(1,22050,2),"Unapproved WAV format")
        require(abs(w.getnframes()/w.getframerate()-expected["duration_seconds"])<.003,"WAV duration mismatch")
        pcm=w.readframes(w.getnframes())
        require(any(pcm),"Silent PCM")
def check_inputs(clips,audio):
    plan=load_plan()
    for item in plan["clips"]: check_glb(pinned_file(clips,item["file"],item["sha256"]))
    for item in plan["audio"]: check_audio(pinned_file(audio,item["file"],item["sha256"]),item)
    return {"schema":"tgg.native-seat-tv-input-preflight.v1","local_input_hashes_verified":True,"clip_count":4,"dialogue_count":5,"native_verified":False,"binding_status":"HOLD","holds":plan["holds"]}
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--clips-dir",required=True);p.add_argument("--audio-dir",required=True);a=p.parse_args()
    try: print(json.dumps(check_inputs(a.clips_dir,a.audio_dir),indent=2))
    except (ValueError,OSError,KeyError,struct.error,wave.Error) as e: print("HOLD:",e,file=sys.stderr);sys.exit(1)
