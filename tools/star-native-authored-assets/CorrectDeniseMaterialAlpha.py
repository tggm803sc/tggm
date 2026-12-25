import struct,json,hashlib,sys
from pathlib import Path
root=Path(sys.argv[1]).resolve()
src=root/"denise-prototype-v4"/"Denise-review.glb"
assert hashlib.sha256(src.read_bytes()).hexdigest()=="452ddb1047a1ce023d9c194bab73b280f7f7df37d81d9c8a2dfeb1425cd5fc02"
raw=src.read_bytes();magic,ver,size=struct.unpack_from("<4sII",raw);assert magic==b"glTF" and ver==2 and size==len(raw)
n,typ=struct.unpack_from("<I4s",raw,12); assert typ==b"JSON"
j=json.loads(raw[20:20+n]);binary=raw[20+n:]
alpha_parts={"bob01","eyebrow001","eyelashes01"}
opaque_parts={"body","female_casualsuit01","high-poly","shoes01"}
changes=[]
for m in j["materials"]:
    part=m["name"].split(".")[-1]
    assert m.get("alphaMode")=="BLEND" and part in alpha_parts|opaque_parts,part
    m["alphaMode"]="MASK" if part in alpha_parts else "OPAQUE"
    if part in alpha_parts:m["alphaCutoff"]=0.25
    else:m.pop("alphaCutoff",None)
    changes.append([part,m["alphaMode"]])
assert len(changes)==7
content=json.dumps(j,separators=(",",":")).encode();content+=b" "*((-len(content))%4)
result=struct.pack("<4sII",magic,ver,12+8+len(content)+len(binary))+struct.pack("<I4s",len(content),b"JSON")+content+binary
out=root/"denise-prototype-v5";out.mkdir(exist_ok=False)
p=out/"Denise-review.glb";p.write_bytes(result)
receipt={"source_sha256":hashlib.sha256(raw).hexdigest(),"output_sha256":hashlib.sha256(result).hexdigest(),"material_changes":changes,"binary_payload_unchanged":True}
(out/"alpha-receipt.json").write_text(json.dumps(receipt,indent=2))
print(json.dumps(receipt))
