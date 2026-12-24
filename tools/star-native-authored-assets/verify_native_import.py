"""Read-only verification for the original PR #1175 native asset handoff."""
import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

COMMIT = "815ade86bd2d09410bfad70dec081d3f0f85b259"
HASHES = {
    "chester-family-house.glb": "beb38029a2398659ef21d2292765850efa635713f2c84d70a5e8917ce3912779",
    "meridian-horizon.glb": "ce22e90065ba8be36eb7ced8f3bdf3bea9ffdb90b5afb9ecf4b40e1e504107d3",
    "chester-family-house-layout.json": "60618f410b03df47b798049a5b6c5c6386427bf4a3b0ebcad21cb3cbd5b5bd4b",
    "export-receipt.json": "808c494822c946ce3a3aea4d39fde5ff85d2b32101ffd9d3b6e4e3421f0d0b69",
}

def require(condition, message):
    if not condition:
        raise ValueError(message)

def number(value):
    return type(value) in (int, float) and math.isfinite(value)

def inspect_glb(path):
    data = path.read_bytes()
    require(len(data) >= 20, "Truncated GLB")
    magic, version, length = struct.unpack_from("<4sII", data)
    require((magic, version, length) == (b"glTF", 2, len(data)), "Invalid GLB header")
    size, chunk = struct.unpack_from("<II", data, 12)
    require(chunk == 0x4E4F534A and size > 0 and size % 4 == 0
            and 20 + size <= len(data), "Invalid GLB JSON chunk")
    doc = json.loads(data[20:20 + size])
    require(doc["asset"]["version"] == "2.0", "Unexpected GLB asset version")
    require(not any(x.get("uri") for x in doc.get("buffers", []) + doc.get("images", [])),
            "GLB uses external resources")
    nodes = doc["nodes"]
    roots = doc["scenes"][doc.get("scene", 0)]["nodes"]
    require(bool(roots), "Empty scene")
    visited = set()
    def visit(index):
        require(type(index) is int and 0 <= index < len(nodes), "Invalid node index")
        require(index not in visited, "Repeated or cyclic node")
        visited.add(index)
        node = nodes[index]
        if "mesh" in node:
            require(type(node["mesh"]) is int and 0 <= node["mesh"] < len(doc["meshes"]),
                    "Invalid mesh index")
        for key, length in (("matrix", 16), ("translation", 3), ("rotation", 4), ("scale", 3)):
            if key in node:
                require(len(node[key]) == length and all(number(v) for v in node[key]),
                        "Invalid transform")
        for child in node.get("children", []):
            visit(child)
    for root in roots:
        visit(root)
    require(len(visited) == len(nodes), "Unreachable scene node")
    mesh_instances = sum("mesh" in node for node in nodes)
    require(mesh_instances > 0, "No scene mesh instances")
    return {
        "nodes": len(nodes), "mesh_instances": mesh_instances, "meshes": len(doc["meshes"]),
        "materials": len(doc.get("materials", [])),
        "transformed_nodes": sum(any(k in n for k in ("matrix", "translation", "rotation", "scale")) for n in nodes),
        "root_names": [nodes[i].get("name") for i in roots],
        "extensions": doc.get("extensionsUsed", []),
    }

def spawn_reference(layout):
    require(layout.get("schema") == 1 and layout.get("commit") == COMMIT, "Wrong layout revision")
    require(layout.get("units") == "metres" and layout.get("axes") == {"x": "east", "y": "up", "z": "south"},
            "Unexpected layout coordinate system")
    spawn = layout["spawn"]
    require(all(number(spawn.get(k)) for k in ("x", "z", "heading")), "Invalid authored spawn")
    bounds = layout["bounds"]
    require(bounds["minX"] <= spawn["x"] <= bounds["maxX"] and bounds["minZ"] <= spawn["z"] <= bounds["maxZ"],
            "Spawn outside authored bounds")
    return {
        "x_cm": -spawn["z"] * 100.0, "y_cm": spawn["x"] * 100.0,
        "yaw_deg": math.degrees(spawn["heading"]),
        "z_cm": None, "height_status": "native_floor_and_capsule_clearance_required",
    }

def verify(directory):
    directory = Path(directory)
    for filename, expected in HASHES.items():
        path = directory / filename
        require(path.is_file() and not path.is_symlink(), f"Missing or linked input: {filename}")
        require(hashlib.sha256(path.read_bytes()).hexdigest() == expected, f"SHA-256 mismatch: {filename}")
    layout = json.loads((directory / "chester-family-house-layout.json").read_text(encoding="utf-8"))
    receipt = json.loads((directory / "export-receipt.json").read_text(encoding="utf-8"))
    require(receipt["commit"] == COMMIT and receipt["unchangedQaSave"] is True
            and receipt["unchangedRegularSave"] is True and receipt["browserErrors"] == [],
            "Invalid export receipt")
    house = inspect_glb(directory / "chester-family-house.glb")
    car = inspect_glb(directory / "meridian-horizon.glb")
    require(house["root_names"] == ["Chester Family House"], "Unexpected house root")
    require(car["root_names"] == ["family-sedan"], "Unexpected car root")
    return {
        "schema": "tgg.native-import-preflight.v1", "source_commit": COMMIT,
        "asset_sha256": HASHES, "house": house, "car": car,
        "layout": {k: len(layout[k]) for k in ("rooms", "anchors", "colliders", "cameraBlockers")},
        "spawn_reference_ue": spawn_reference(layout), "native_import": "NOT_RUN",
        "native_gameplay": "NOT_RUN",
    }

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.directory), indent=2))
