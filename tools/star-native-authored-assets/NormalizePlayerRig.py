"""Normalize the hash-pinned CC0 player rig's centimeter armature to meters.
Keep original mesh/texture bytes, rotations, weights and timestamps untouched.
Only produce a new GLB; never overwrite the source or an existing derivative.
"""
import hashlib,json,struct,sys
from pathlib import Path
EXPECTED="c41f2bfc62b03a8dd8fbae37d201d4c73bba3806678984c6895f59a7cbf22c4f"
def normalize(source, target):
    if target.exists(): raise ValueError("destination exists")
    original=source.read_bytes()
    if hashlib.sha256(original).hexdigest()!=EXPECTED: raise ValueError("source hash mismatch")
    magic,version,total=struct.unpack_from("<4sII",original)
    if (magic,version,total)!=(b"glTF",2,len(original)): raise ValueError("bad GLB")
    size,kind=struct.unpack_from("<I4s",original,12)
    if kind!=b"JSON": raise ValueError("bad JSON chunk")
    doc=json.loads(original[20:20+size]); pos=20+size
    n,kind=struct.unpack_from("<I4s",original,pos)
    if kind!=b"BIN\x00" or pos+8+n!=len(original): raise ValueError("bad BIN chunk")
    data=bytearray(original[pos+8:])
    if len(doc["skins"])!=1 or len(doc["scenes"][0]["nodes"])!=1: raise ValueError("unexpected rig")
    root=doc["nodes"][doc["scenes"][0]["nodes"][0]]
    factor=root["scale"][0]
    if root["name"]!="Armature" or any(abs(v-.01)>1e-7 for v in root["scale"]): raise ValueError("unexpected armature scale")
    joint_ids=set(doc["skins"][0]["joints"])
    if len(joint_ids)!=54: raise ValueError("unexpected bone count")
    if any("matrix" in doc["nodes"][i] for i in joint_ids): raise ValueError("matrix joint unsupported")
    root["scale"]=[1,1,1]
    for i in joint_ids:
        node=doc["nodes"][i]
        if "translation" in node: node["translation"]=[v*factor for v in node["translation"]]
    changed=set()
    def scale_accessor(index, typ, slots):
        if index in changed: return
        acc=doc["accessors"][index]; view=doc["bufferViews"][acc["bufferView"]]
        if acc["type"]!=typ or acc["componentType"]!=5126 or "sparse" in acc or view.get("buffer",0)!=0: raise ValueError("unexpected accessor")
        width={"VEC3":3,"MAT4":16}[typ]
        stride=view.get("byteStride",width*4)
        start=view.get("byteOffset",0)+acc.get("byteOffset",0)
        if stride<width*4 or start+(acc["count"]-1)*stride+width*4>len(data): raise ValueError("accessor out of bounds")
        for i in range(acc["count"]):
            off=start+i*stride
            vals=list(struct.unpack_from("<"+"f"*width,data,off))
            for slot in slots: vals[slot]*=factor
            struct.pack_into("<"+"f"*width,data,off,*vals)
        if typ=="VEC3":
            for key in ("min","max"):
                if key in acc: acc[key]=[v*factor for v in acc[key]]
        changed.add(index)
    # New global joints = old global joints * inverse(scale). Therefore
    # new inverse bind = scale * old inverse bind; glTF matrices are column-major.
    scale_accessor(doc["skins"][0]["inverseBindMatrices"],"MAT4",[0,1,2,4,5,6,8,9,10,12,13,14])
    for anim in doc["animations"]:
        for ch in anim["channels"]:
            if ch["target"]["path"]=="translation":
                if ch["target"]["node"] not in joint_ids: raise ValueError("unexpected nonjoint translation")
                scale_accessor(anim["samplers"][ch["sampler"]]["output"],"VEC3",[0,1,2])
    if sorted(a["name"] for a in doc["animations"])!=["run","walk"]: raise ValueError("unexpected clips")
    # Mesh positions were already authored in meters. Leave all geometry bytes as-is.
    position=doc["accessors"][doc["meshes"][0]["primitives"][0]["attributes"]["POSITION"]]
    if not 1.79<position["max"][1]<1.81: raise ValueError("unexpected mesh height")
    j=json.dumps(doc,separators=(",",":")).encode("utf-8")
    j+=b" "*((-len(j))%4)
    result=struct.pack("<4sII",b"glTF",2,12+8+len(j)+8+len(data))+struct.pack("<I4s",len(j),b"JSON")+j+struct.pack("<I4s",len(data),b"BIN\x00")+data
    target.write_bytes(result)
    return {"source_sha256":EXPECTED,"output_sha256":hashlib.sha256(result).hexdigest(),"changed_accessors":len(changed),"joints":len(joint_ids),"mesh_positions_unchanged":True,"clips":["walk","run"],"factor":factor}
if __name__=="__main__":
    if len(sys.argv)!=3: raise SystemExit("Usage: NormalizePlayerRig.py original.glb new.glb")
    print(json.dumps(normalize(Path(sys.argv[1]),Path(sys.argv[2])),indent=2))
