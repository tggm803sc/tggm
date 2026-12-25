import struct,json,hashlib,sys
from pathlib import Path
root=Path(sys.argv[1]).resolve()
configs={
 "Jordan":("a610b9cd1a9fa5fc12a95a50ab58c313932667dfa95318b5b295fbfceded25f5","short04","male_casualsuit01","shoes05",[.18,.13,.10,1]),
 "Denise":("e1ea876d701349aaf89f5ca6d6fb0250de685c952c37497e933ccbfd8651cac9","bob02","female_elegantsuit01","shoes04",[.22,.15,.10,1]),
 "Ray":("c1f1734fe072fe8b23016b1aa6b8492e2d5a057b35e6374e06eed4bc79146cf9","short01","male_casualsuit05","shoes03",[.16,.12,.10,1]),
 "Nia":("1c61ae9a83de3fef543dbf1a2633e593574b49497a6658c895e3e6e56896b5a3","braid01","female_sportsuit01","shoes05",[.15,.10,.08,1]),
}
for candidate,(expected,hair,suit,shoes,hair_color) in configs.items():
 src=root/(candidate.lower()+"-prototype-detail-v1")/(candidate+"-review.glb")
 dst=root/(candidate.lower()+"-prototype-detail-v2")/(candidate+"-review.glb")
 raw=src.read_bytes();assert hashlib.sha256(raw).hexdigest()==expected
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
  if part in masks:m["alphaCutoff"]=.20 if part=="high-poly" else .25
  else:m.pop("alphaCutoff",None)
  pbr=m.setdefault("pbrMetallicRoughness",{})
  if part==hair:pbr["baseColorFactor"]=hair_color;pbr["roughnessFactor"]=.90
  elif part=="body":assert m.get("normalTexture") and pbr.get("metallicRoughnessTexture"),"missing micro maps"
  elif part==shoes:pbr["roughnessFactor"]=.65
  elif candidate=="Nia" and part==suit:pbr["baseColorFactor"]=[.75,1,.85,1]
  changes.append({"part":part,"alpha":m["alphaMode"]})
 assert len(changes)==7
 body=next(node for node in j["nodes"] if node.get("name")==candidate+"_Review_Body_Game")
 prim=j["meshes"][body["mesh"]]["primitives"][0]
 metrics={"vertices":j["accessors"][prim["attributes"]["POSITION"]]["count"],"triangles":j["accessors"][prim["indices"]]["count"]//3}
 content=json.dumps(j,separators=(",",":")).encode(); content+=b" "*((-len(content))%4)
 new=struct.pack("<4sII",magic,version,20+len(content)+len(binary))+struct.pack("<I4s",len(content),b"JSON")+content+binary
 dst.parent.mkdir(exist_ok=False);dst.write_bytes(new)
 receipt={"candidate":candidate,"source_sha256":expected,"output_sha256":hashlib.sha256(new).hexdigest(),"binary_payload_unchanged":True,"body_export":metrics,"material_changes":changes,"2k_procedural_normal_and_roughness":True}
 (dst.parent/"detail-material-receipt.json").write_text(json.dumps(receipt,indent=2));print(json.dumps(receipt))
