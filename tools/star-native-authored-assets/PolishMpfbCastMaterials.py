import struct,json,hashlib,sys
from pathlib import Path
root=Path(sys.argv[1]).resolve()
configs={
 "Jordan":("jordan-prototype-v1/Jordan-review.glb","jordan-prototype-v2/Jordan-review.glb","1c28bb5710aa6604cf524eeda55253c159f9e00bc459e8ac0bd7ed0f53c23979","short04","male_casualsuit01","shoes05"),
 "Denise":("denise-motion-v1/Denise-walk-review.glb","denise-motion-v2/Denise-walk-review.glb","0c32d7c877fd3d79439112cab0af64cb7162b2bf8db504c844504840a0122f3c","bob01","female_casualsuit01","shoes01"),
 "Ray":("ray-motion-v1/Ray-walk-review.glb","ray-motion-v2/Ray-walk-review.glb","2646884688656f03a1f7fd245521502097e1daa765be55812239332dd2272d71","short01","male_casualsuit05","shoes03"),
 "Nia":("nia-motion-v1/Nia-walk-review.glb","nia-motion-v2/Nia-walk-review.glb","98bd07477038a504830e8c6b9665e7824f78a143fd1b55646c4a6b1fceaff5a1","braid01","female_sportsuit01","shoes05"),
}
for candidate,(srcname,dstname,expected,hair,suit,shoes) in configs.items():
 src=root/srcname;dst=root/dstname;raw=src.read_bytes();assert hashlib.sha256(raw).hexdigest()==expected
 magic,version,size=struct.unpack_from("<4sII",raw);assert magic==b"glTF" and version==2 and size==len(raw)
 n,typ=struct.unpack_from("<I4s",raw,12);assert typ==b"JSON"
 j=json.loads(raw[20:20+n]);binary=raw[20+n:]
 changes=[]
 for m in j["materials"]:
  part=m["name"].split(".")[-1]
  masks={hair,"eyebrow001","eyelashes01","high-poly"}
  opaque={suit,shoes,"body"}
  assert part in masks|opaque,part
  m["alphaMode"]="MASK" if part in masks else "OPAQUE"
  if part in masks:m["alphaCutoff"]=0.20 if part=="high-poly" else .25
  else:m.pop("alphaCutoff",None)
  pbr=m.setdefault("pbrMetallicRoughness",{})
  if part==hair:pbr["baseColorFactor"]=[.22,.16,.12,1.0];pbr["roughnessFactor"]=.85
  elif part=="body":pbr["roughnessFactor"]=.72
  elif part==shoes:pbr["roughnessFactor"]=.65
  elif candidate=="Nia" and part==suit:pbr["baseColorFactor"]=[.75,1.0,.85,1.0]
  changes.append({"part":part,"alpha":m["alphaMode"],"roughness":pbr.get("roughnessFactor"),"base_color":pbr.get("baseColorFactor")})
 assert len(changes)==7
 content=json.dumps(j,separators=(",",":")).encode();content+=b" "*((-len(content))%4)
 new=struct.pack("<4sII",magic,version,20+len(content)+len(binary))+struct.pack("<I4s",len(content),b"JSON")+content+binary
 dst.parent.mkdir(exist_ok=False);dst.write_bytes(new)
 receipt={"candidate":candidate,"source_sha256":expected,"output_sha256":hashlib.sha256(new).hexdigest(),"binary_payload_unchanged":True,"material_changes":changes}
 (dst.parent/"material-polish-receipt.json").write_text(json.dumps(receipt,indent=2));print(json.dumps(receipt))
