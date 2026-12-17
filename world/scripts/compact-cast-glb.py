#!/usr/bin/env python3
"""Remove unreferenced buffers/accessors from the bundled cast GLBs.

Usage: python3 scripts/compact-cast-glb.py input.glb output.glb
Bails on unsupported structures. Every referenced bufferView is copied byte
for byte; mesh quantization, materials, transforms, rigs and animation remain.
"""
import copy
import json
import struct
import sys
from pathlib import Path

def read_glb(data):
    magic, version, size = struct.unpack_from("<4sII", data)
    assert (magic, version, size) == (b"glTF", 2, len(data)), "expected GLB v2"
    n, kind = struct.unpack_from("<I4s", data, 12)
    assert kind == b"JSON"
    obj = json.loads(data[20:20+n])
    b, kind = struct.unpack_from("<I4s", data, 20+n)
    assert kind == b"BIN\0" and 28+n+b == size
    assert len(obj["buffers"]) == 1 and "uri" not in obj["buffers"][0]
    return obj, data[28+n:]

def links(doc):
    out = []
    for mesh in doc.get("meshes", []):
        for prim in mesh["primitives"]:
            out.extend((prim["attributes"], key) for key in prim["attributes"])
            if "indices" in prim:
                out.append((prim, "indices"))
            for target in prim.get("targets", []):
                out.extend((target, key) for key in target)
    out.extend((skin, "inverseBindMatrices") for skin in doc.get("skins", [])
               if "inverseBindMatrices" in skin)
    for animation in doc.get("animations", []):
        for sampler in animation["samplers"]:
            out.extend((sampler, key) for key in ("input", "output"))
    return out

def compact(source):
    original, binary = read_glb(source)
    assert set(original) <= set("asset accessors bufferViews buffers materials meshes nodes skins scenes scene extensionsUsed extensionsRequired animations".split())
    assert set(original.get("extensionsUsed", [])) <= {"KHR_mesh_quantization"}
    assert all("sparse" not in a and "bufferView" in a for a in original["accessors"])
    assert all(v["buffer"] == 0 and "extensions" not in v for v in original["bufferViews"])
    doc = copy.deepcopy(original)
    refs = links(doc)
    indices = sorted({parent[key] for parent, key in refs})
    accessor_map = {old: new for new, old in enumerate(indices)}
    doc["accessors"] = [doc["accessors"][i] for i in indices]
    for parent, key in refs:
        parent[key] = accessor_map[parent[key]]
    view_indices = sorted({a["bufferView"] for a in doc["accessors"]})
    view_map = {old: new for new, old in enumerate(view_indices)}
    doc["bufferViews"] = [doc["bufferViews"][i] for i in view_indices]
    compacted = bytearray()
    for view in doc["bufferViews"]:
        compacted.extend(b"\0" * (-len(compacted) % 4))
        offset = view.get("byteOffset", 0)
        end = offset + view["byteLength"]
        assert 0 <= offset < end <= len(binary)
        view["byteOffset"] = len(compacted)
        compacted.extend(binary[offset:end])
    for accessor in doc["accessors"]:
        accessor["bufferView"] = view_map[accessor["bufferView"]]
    doc["buffers"][0]["byteLength"] = len(compacted)
    compacted.extend(b"\0" * (-len(compacted) % 4))
    raw = json.dumps(doc, ensure_ascii=True, separators=(",", ":"), allow_nan=False).encode()
    raw += b" " * (-len(raw) % 4)
    result = (struct.pack("<4sII", b"glTF", 2, 28 + len(raw) + len(compacted)) +
              struct.pack("<I4s", len(raw), b"JSON") + raw +
              struct.pack("<I4s", len(compacted), b"BIN\0") + compacted)
    assert len(result) <= len(source)
    # Verify each used accessor points to exactly the original bytes and metadata.
    out, packed = read_glb(result)
    for old_idx, new_idx in accessor_map.items():
        old = dict(original["accessors"][old_idx])
        new = dict(out["accessors"][new_idx])
        old_view = original["bufferViews"][old.pop("bufferView")]
        new_view = out["bufferViews"][new.pop("bufferView")]
        assert old == new
        before = old_view.get("byteOffset", 0)
        after = new_view["byteOffset"]
        span = old_view["byteLength"]
        assert binary[before:before+span] == packed[after:after+span]
        assert {k:v for k,v in old_view.items() if k != "byteOffset"} == {k:v for k,v in new_view.items() if k != "byteOffset"}
    return result

if __name__ == "__main__":
    src, dst = map(Path, sys.argv[1:])
    baseline = src.read_bytes()
    result = compact(baseline)
    dst.write_bytes(result)
    print(f"{src.name}: {len(baseline):,} → {len(result):,} bytes")
