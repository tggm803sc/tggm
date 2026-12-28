"""Check matching TGG seating LOD exports; standard library only.
Usage: python check-lod.py <full.glb> <lod1.glb> <full.json> <lod1.json>
"""
import json, math, struct, sys
from pathlib import Path

def load_glb(path):
    data = Path(path).read_bytes()
    magic,version,total=struct.unpack_from("<4sII",data)
    assert (magic,version,total)==(b"glTF",2,len(data)), path
    length,kind=struct.unpack_from("<I4s",data,12)
    assert kind==b"JSON"
    doc=json.loads(data[20:20+length])
    binary_offset=20+length
    n,t=struct.unpack_from("<I4s",data,binary_offset)
    assert t==b"BIN\0"
    buf=data[binary_offset+8:binary_offset+8+n]
    return doc,buf

def read_accessor(doc,buf,idx):
    a=doc["accessors"][idx]
    v=doc["bufferViews"][a["bufferView"]]
    assert v.get("buffer",0)==0 and not a.get("sparse")
    code={5121:"B",5123:"H",5125:"I",5126:"f"}[a["componentType"]]
    width={"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4}[a["type"]]
    fmt="<"+code*width
    stride=v.get("byteStride",struct.calcsize(fmt))
    start=v.get("byteOffset",0)+a.get("byteOffset",0)
    return [struct.unpack_from(fmt,buf,start+i*stride) for i in range(a["count"])]

def profile(path):
    d,b=load_glb(path)
    triangles=0; pieces={}; degenerate=0; uv_degenerate=0
    materials=sorted(m["name"] for m in d["materials"])
    anchors={}
    for node in d["nodes"]:
        name=node["name"]
        if "seat_id" in node.get("extras",{}):
            anchors[name]={"translation":node.get("translation",[0,0,0]),"extras":node["extras"]}
        if "mesh" not in node: continue
        boxes=[]; slots=[]; count=0
        for prim in d["meshes"][node["mesh"]]["primitives"]:
            assert prim.get("mode",4)==4
            at=prim["attributes"]
            coords=read_accessor(d,b,at["POSITION"])
            uv=read_accessor(d,b,at["TEXCOORD_0"])
            normal=read_accessor(d,b,at["NORMAL"])
            assert len(coords)==len(uv)==len(normal)
            assert all(math.isfinite(x) for row in coords+uv+normal for x in row)
            assert all(abs(math.hypot(*n)-1)<.001 for n in normal)
            boxes.extend(coords)
            slots.append(d["materials"][prim["material"]]["name"])
            ids=[i[0] for i in read_accessor(d,b,prim["indices"])] if "indices" in prim else list(range(len(coords)))
            assert len(ids)%3==0 and all(0<=i<len(coords) for i in ids)
            count+=len(ids)//3
            for i in range(0,len(ids),3):
                a,c,e=[coords[j] for j in ids[i:i+3]]
                u=tuple(c[k]-a[k] for k in range(3));v=tuple(e[k]-a[k] for k in range(3))
                cross=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
                degenerate+=math.hypot(*cross)<1e-12
                p,q,r=[uv[j] for j in ids[i:i+3]]
                uv_degenerate+=abs((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]))<1e-12
        triangles+=count
        assert name not in pieces
        pieces[name]={"bounds":[[min(p[k] for p in boxes) for k in range(3)],[max(p[k] for p in boxes) for k in range(3)]],
            "transform":{k:node[k] for k in ("translation","rotation","scale","matrix") if k in node},"materials":slots}
    assert degenerate==0, (path,degenerate)
    return {"triangles":triangles,"pieces":pieces,"materials":materials,"anchors":anchors,"degenerate_uv_triangles":uv_degenerate}

def main():
    source,lod,canonical_meta,lod_meta=sys.argv[1:]
    high,low=profile(source),profile(lod)
    assert json.loads(Path(canonical_meta).read_text())==json.loads(Path(lod_meta).read_text()),"interaction manifests differ"
    assert high["anchors"]==low["anchors"],"GLB seat extras mismatch"
    assert high["materials"]==low["materials"],"materials mismatch"
    assert high["pieces"].keys()==low["pieces"].keys(),"pieces missing"
    max_bounds_delta=0
    for k,h in high["pieces"].items():
        l=low["pieces"][k]
        assert h["transform"]==l["transform"] and h["materials"]==l["materials"],k
        max_bounds_delta=max(max_bounds_delta,*[abs(a-b) for row1,row2 in zip(h["bounds"],l["bounds"]) for a,b in zip(row1,row2)])
    assert max_bounds_delta<=.001,max_bounds_delta
    assert low["triangles"]<=high["triangles"]*.5
    print(json.dumps({"asset":Path(source).name,"full_triangles":high["triangles"],"lod1_triangles":low["triangles"],"seat_anchors":len(low["anchors"]),"pieces":len(low["pieces"]),"material_count":len(low["materials"]),"max_bounds_delta_m":max_bounds_delta,"full_uv_degenerate_triangles":high["degenerate_uv_triangles"],"lod1_uv_degenerate_triangles":low["degenerate_uv_triangles"],"note":"UV counts reported, not texture-ready certification; these meshes use solid PBR materials. Bounds and interaction equality do not prove visual equivalence or FPS."},indent=2))
if __name__=="__main__":main()
