"""Build four isolated native cast candidates from existing CC0 TGG source assets.
Attaches existing shared clips by joint name, applies existing household color palette.
No original GLB or save changes. Not a final realism certification.
"""
import hashlib,json,struct,copy,sys
from pathlib import Path
CLIP_SHA="9d657f265a63ba779591c1db879cdb264170c306a8c42ec6b434cf5236198980"
SPECS={
 "female-suit":("denise-household","fff8138998536be5b96db6de911292590ec421a7ae6df9bde4da13c01f9c391b",{"Skin":"#925e46","Hair_Brown":"#38241c","Hair_Blond":"#38241c","Black":"#545363","White":"#d6bf9e"},[.0544,.0521,.0567,.0493,.0559,.0559,.012]),
 "male-hoodie":("ray-household","15f2f9d0d45c8644f4643d0cb0c31ff3d79dd370e4dec4770bee493d7adf40ac",{"Skin":"#80513e","Hair":"#332b23","Eyebrows":"#332b23","Purple":"#526a57","LightBlue":"#3c5069"},[.0001,0,.0004,.0016,.0144,.0003,.0135]),
 "female-punk":("nia-household","09500f4da9180c56720b447e821bce3cd8204c8739a4888a4dd323710e1002d4",{"Skin":"#a87151","Hair_Brown":"#2c1b17","Pink":"#367977","Grey":"#525572"},[.0612,.0594,.0641,.0559,.0636,.0632,.0121]),
 "male-suit":("city-suit-candidate","5a82339d6e7442cc44a60fb201544bf7cc8821f20f9e38f720daaa00c7124edb",{},[.0015,.0011,.0018,.0032,.0164,.0017,.0149]),
}
CLIPS=["Idle","Idle_Neutral","Interact","Run","Walk","Wave","Dance_Loop"]
def check(ok,msg):
 if not ok: raise ValueError(msg)
def read(path,sha):
 b=path.read_bytes(); check(hashlib.sha256(b).hexdigest()==sha,"hash mismatch: "+path.name)
 magic,version,total=struct.unpack_from("<4sII",b); check((magic,version,total)==(b"glTF",2,len(b)),"bad GLB")
 n,t=struct.unpack_from("<I4s",b,12); check(t==b"JSON","bad JSON")
 doc=json.loads(b[20:20+n]); start=20+n; size,kind=struct.unpack_from("<I4s",b,start)
 check(kind==b"BIN\x00" and start+8+size==len(b),"bad BIN")
 check(len(doc["buffers"])==1 and "uri" not in doc["buffers"][0],"external buffer")
 return doc,bytearray(b[start+8:])
def linear(hex_color):
 v=[int(hex_color[i:i+2],16)/255 for i in (1,3,5)]
 return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in v]+[1]
def acc(doc,data,values,typ):
 while len(data)%4:data.append(0)
 offset=len(data); data.extend(struct.pack("<"+"f"*len(values),*values))
 doc["bufferViews"].append({"buffer":0,"byteOffset":offset,"byteLength":len(values)*4})
 width={"SCALAR":1,"VEC3":3}[typ]
 a={"bufferView":len(doc["bufferViews"])-1,"componentType":5126,"count":len(values)//width,"type":typ}
 if typ=="SCALAR":a.update(min=[min(values)],max=[max(values)])
 doc["accessors"].append(a)
 return len(doc["accessors"])-1
def create(src, dest):
 check(dest.is_dir(),"output folder missing")
 clips,clipdata=read(src/"cast-clips.glb",CLIP_SHA)
 check([a["name"] for a in clips["animations"]]==CLIPS,"clip order changed")
 cn=[n["name"] for n in clips["nodes"]]; check(len(set(cn))==len(cn),"duplicate clip node")
 results=[]
 for outfit,(name,sha,colors,lifts) in SPECS.items():
  d,data=read(src/(outfit+".glb"),sha); target=dest/(name+".glb"); check(not target.exists(),"output exists")
  names=[n["name"] for n in d["nodes"]]; check(len(set(names))==len(names),"duplicate outfit node")
  mapping={name:i for i,name in enumerate(names)}
  check(all(len(s["joints"])==62 for s in d["skins"]),"unexpected rig")
  check(all(set(names[i] for i in s["joints"])==set(cn[i] for i in clips["skins"][0]["joints"]) for s in d["skins"]),"incompatible joint names")
  while len(data)%4:data.append(0)
  off=len(data); viewoff=len(d["bufferViews"]); accessoff=len(d["accessors"])
  data.extend(clipdata)
  for v in clips["bufferViews"]:
   v=copy.deepcopy(v); v["byteOffset"]=v.get("byteOffset",0)+off; d["bufferViews"].append(v)
  for a in clips["accessors"]:
   a=copy.deepcopy(a); check("sparse" not in a,"sparse clip unsupported"); a["bufferView"]+=viewoff; d["accessors"].append(a)
  d["animations"]=[]
  root=mapping["Root"]; rest=d["nodes"][root].get("translation",[0,0,0])
  for ai,a in enumerate(clips["animations"]):
   a=copy.deepcopy(a)
   for samp in a["samplers"]:
    samp["input"]+=accessoff;samp["output"]+=accessoff
   for ch in a["channels"]:
    ch["target"]["node"]=mapping[cn[ch["target"]["node"]]]
   check(not any(ch["target"]["node"]==root and ch["target"]["path"]=="translation" for ch in a["channels"]),"root already animated")
   lift=lifts[ai]
   if lift>0:
    end=max(d["accessors"][s["input"]]["max"][0] for s in a["samplers"])
    t=acc(d,data,[0,end],"SCALAR"); v=[rest[0],rest[1]+lift,rest[2]]
    p=acc(d,data,v+v,"VEC3")
    a["channels"].append({"sampler":len(a["samplers"]),"target":{"node":root,"path":"translation"}})
    a["samplers"].append({"input":t,"output":p,"interpolation":"LINEAR"})
   d["animations"].append(a)
  for m in d.get("materials",[]):
   p=m.setdefault("pbrMetallicRoughness",{})
   if m["name"] in colors:p["baseColorFactor"]=linear(colors[m["name"]])
   p["metallicFactor"]=0;p["roughnessFactor"]=max(.82,p.get("roughnessFactor",1))
  d["buffers"][0]["byteLength"]=len(data)
  j=json.dumps(d,separators=(",",":")).encode();j+=b" "*((-len(j))%4)
  result=struct.pack("<4sII",b"glTF",2,12+8+len(j)+8+len(data))+struct.pack("<I4s",len(j),b"JSON")+j+struct.pack("<I4s",len(data),b"BIN\x00")+data
  target.write_bytes(result)
  results.append({"source":outfit,"source_sha256":sha,"candidate":name,"output_sha256":hashlib.sha256(result).hexdigest(),"clips":CLIPS,"joints":62,"material_palette":colors,"geometry_preserved":True,"final_appearance":False})
 return results
if __name__=="__main__":
 if len(sys.argv)!=3: raise SystemExit("Usage: PrepareNativeCast.py existing-cast-folder new-output-folder")
 print(json.dumps(create(Path(sys.argv[1]),Path(sys.argv[2])),indent=2))
