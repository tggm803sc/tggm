"""Pure preflight/material/collision helpers for pinned TGG assets."""
import hashlib
import json
import math
import re
import stat
import struct
from pathlib import Path

LAYOUT_SHA = "60618f410b03df47b798049a5b6c5c6386427bf4a3b0ebcad21cb3cbd5b5bd4b"
ASSETS = {"chester-family-house", "meridian-horizon"}

def require(ok, why):
    if not ok:
        raise ValueError(why)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def guarded_path(path):
    p = Path(path).absolute()
    require(".." not in p.parts, "Traversal path")
    for entry in (p, *p.parents):
        require(not entry.is_symlink(), "Redirected path: " + str(entry))
        if entry.exists():
            require(not (getattr(entry.lstat(), "st_file_attributes", 0) &
                         getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0)), "Reparse path")
    return p

def preflight(manifest, source, asset_id, layout, qa_root, run_id):
    require(asset_id in ASSETS and re.fullmatch("[0-9a-f]{32}", run_id), "Invalid asset/run")
    root = guarded_path(qa_root)
    require(root.name == "isolated_qa" and not any(x.lower() in
            {"saved", "savegames", "saves", "live"} for x in root.parts), "Invalid QA root")
    m = json.loads(guarded_path(manifest).read_text(encoding="utf-8"))
    require(m["format"] == "tgg.studio.production-manifest.v1", "Invalid manifest")
    asset, = [a for a in m["assets"] if a["asset_id"] == asset_id]
    p = guarded_path(source)
    source_bytes = p.read_bytes()
    require(p.name == asset["source"]["glb_path"] and sha(source_bytes) == asset["source"]["sha256"], "Source digest/name mismatch")
    data, binary = parse_glb(source_bytes)
    layout_data = None
    if asset_id == "chester-family-house":
        require(layout is not None, "Pinned layout required for house colliders")
        lb = guarded_path(layout).read_bytes()
        require(sha(lb) == LAYOUT_SHA, "Layout digest mismatch")
        layout_data = json.loads(lb)
        require(layout_data["units"] == "metres" and layout_data["commit"] == asset["source"]["commit"], "Layout units/commit mismatch")
    else:
        require(layout is None, "Layout is only for house")
    output = guarded_path(root / run_id / asset_id)
    require(not output.exists(), "Refusing to overwrite candidate")
    return asset, source_bytes, data, binary, layout_data, output

def parse_glb(raw):
    require(len(raw) >= 28 and struct.unpack_from("<4sII", raw) == (b"glTF",2,len(raw)), "Invalid GLB")
    n, typ = struct.unpack_from("<II",raw,12)
    require(typ == 0x4E4F534A and n % 4 == 0 and 20+n+8 <= len(raw), "Invalid GLB JSON chunk")
    info = json.loads(raw[20:20+n])
    size, typ = struct.unpack_from("<II",raw,20+n)
    binary = raw[28+n:]
    require(typ == 0x004E4942 and size == len(binary) and size % 4 == 0, "Invalid binary chunk")
    require(len(info.get("buffers",[])) == 1 and info["buffers"][0]["byteLength"] <= len(binary), "Bad GLB buffer")
    require(not any("uri" in o for o in info.get("buffers",[])+info.get("images",[])), "External resources forbidden")
    require(not info.get("skins") and not info.get("animations"), "Static assets only")
    return info, binary

def make_glb(info, binary):
    data = json.dumps(info, separators=(",",":"), ensure_ascii=False).encode()
    data += b" " * ((-len(data)) % 4)
    binary += b"\0" * ((-len(binary)) % 4)
    return struct.pack("<4sII",b"glTF",2,28+len(data)+len(binary))+struct.pack("<II",len(data),0x4E4F534A)+data+struct.pack("<II",len(binary),0x004E4942)+binary

def texture_refs(value, path=""):
    if isinstance(value, dict):
        for key, child in value.items():
            name = f"{path}.{key}" if path else key
            if key.endswith("Texture") and isinstance(child,dict) and "index" in child:
                yield name, child
            else:
                yield from texture_refs(child,name)
    elif isinstance(value,list):
        for i, child in enumerate(value):
            yield from texture_refs(child,f"{path}[{i}]")

def image_payloads(info, binary):
    for i, image in enumerate(info.get("images", [])):
        ext = {"image/png": ".png", "image/jpeg": ".jpg"}.get(image.get("mimeType"))
        require(ext is not None, "Unsupported embedded image encoding")
        view = info["bufferViews"][image["bufferView"]]
        offset, n = view.get("byteOffset",0),view["byteLength"]
        require(view["buffer"]==0 and isinstance(offset,int) and isinstance(n,int) and 0<=offset<offset+n<=len(binary),"Invalid image bufferView")
        data = binary[offset:offset+n]
        require(data.startswith(b"\x89PNG\r\n\x1a\n") if ext==".png" else data.startswith(b"\xff\xd8"), "Image signature mismatch")
        yield {"index":i,"path":f"textures/image-{i:03d}{ext}","bytes":n,"sha256":sha(data)}, data

def material_sidecar(info, payloads):
    textures = info.get("textures",[])
    materials = []
    missing = []
    for i, material in enumerate(info["materials"]):
        refs = []
        for role, ref in texture_refs(material):
            t = textures[ref["index"]]
            image = payloads[t["source"]]
            uv = ref.get("extensions",{}).get("KHR_texture_transform",{}).get("texCoord", ref.get("texCoord",0))
            refs.append({"role":role,"texCoord":uv,"image":image["path"],"image_sha256":image["sha256"],"texture":t,"binding":ref})
        materials.append({"source_index":i,"candidate_name":f"TGG_MAT_{i:03d}","source_material":material,"bindings":refs})
    for mesh_index, mesh in enumerate(info["meshes"]):
        for primitive_index, p in enumerate(mesh["primitives"]):
            if "material" in p:
                for r in materials[p["material"]]["bindings"]:
                    if "TEXCOORD_"+str(r["texCoord"]) not in p["attributes"]:
                        missing.append([mesh_index, primitive_index,r["role"],r["texCoord"]])
    return {"format":"tgg.phase72.material-sidecar.v1","images":payloads,"materials":materials,
            "textures":textures,"samplers":info.get("samplers",[]),"extensions_used":info.get("extensionsUsed",[]),
            "missing_required_uv":missing,
            "note":"Exact embedded PBR texture bytes, factors, UV indices and texture transforms. Not a baked FBX material or visual parity guarantee. AO stays on authored UV channel; no invented normals/ORM maps."}

def house_wall_bounds(layout):
    result = []
    for c in layout["colliders"]:
        if c["tag"] != "wall":
            continue
        x0,x1,z0,z1 = (c[k] for k in ("minX","maxX","minZ","maxZ"))
        require(all(math.isfinite(x) for x in [x0,x1,z0,z1]) and x0<x1 and z0<z1,"Malformed wall footprint")
        # glTF Three metres (X,Y,Z) -> Blender metres (X,-Z,Y).
        result.append({"name":f"UCX_TGGFamilyHouse_Wall_{c['id']:03d}","min":[x0,-z1,0.03],"max":[x1,-z0,2.6],
                       "source":"layout wall footprint","source_id":c["id"],"height_provisional":True})
    require(result and len({x["name"] for x in result})==len(result),"Invalid wall IDs")
    return result
