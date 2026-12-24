"""Blender batch validation and original-GLB -> candidate FBX export (no gameplay writes)."""
import argparse
import hashlib
import json
import math
import re
import stat
import shutil
import sys
from pathlib import Path

import bpy

def require(ok, message):
    if not ok:
        raise RuntimeError(message)

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def safe_path(path):
    p = path.absolute()
    for entry in (p, *p.parents):
        require(not entry.is_symlink() and not getattr(entry, "is_junction", lambda: False)()
                and not (getattr(entry.lstat(), "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0) if entry.exists() else False),
                f"Redirected path rejected: {entry}")
    return p

def inspect_scene():
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    require(meshes, "No mesh objects")
    triangles = 0
    missing_uv = []
    collision = []
    points = []
    for obj in meshes:
        obj.data.calc_loop_triangles()
        if obj.name.startswith("UCX_"):
            collision.append(obj.name)
            continue
        triangles += len(obj.data.loop_triangles)
        if not obj.data.uv_layers:
            missing_uv.append(obj.name)
        for corner in obj.bound_box:
            from mathutils import Vector
            pos = obj.matrix_world @ Vector(corner)
            require(all(math.isfinite(v) for v in pos), "Non-finite world bounds")
            points.append(tuple(pos))
    require(points, "No render mesh")
    images = []
    for image in bpy.data.images:
        if image.source in ("VIEWER", "GENERATED") and not image.has_data:
            continue
        if image.users == 0 or image.name in ("Render Result", "Viewer Node"):
            continue
        if image.source == "FILE":
            require(image.packed_file is not None, "External texture path is not allowed")
        size = list(image.size)  # Access dimensions first to load packed image data lazily.
        require(min(size) > 0 and len(image.pixels) > 0 and image.has_data, f"Unreadable image: {image.name} ({image.source}, users={image.users})")
        images.append({"name": image.name, "size": size, "packed": bool(image.packed_file)})
    return {
        "render_meshes": len(meshes) - len(collision),
        "triangles": triangles, "materials": len([m for m in bpy.data.materials if m.users]),
        "missing_uv": sorted(missing_uv), "ucx_meshes": sorted(collision), "images": images,
        "bounds_m": {"min": [min(p[i] for p in points) for i in range(3)],
                     "max": [max(p[i] for p in points) for i in range(3)]}
    }

def run(args):
    require(re.fullmatch(r"[a-f0-9]{32}", args.run_id), "Run ID must be 32 lowercase hex digits")
    root = safe_path(args.qa_root)
    require(root.name == "isolated_qa", "Output root must be isolated_qa")
    require(not any(p.lower() in ("saved", "savegames", "saves", "live", "..") for p in root.parts),
            "Output cannot be inside save paths")
    registry = json.loads(args.manifest.read_text(encoding="utf-8"))
    require(registry["format"] == "tgg.studio.production-manifest.v1", "Wrong registry format")
    asset, = [a for a in registry["assets"] if a["asset_id"] == args.asset_id]
    source = asset["source"]
    require(source is not None, "No original source registered")
    src = safe_path(args.source)
    require(src.name == source["glb_path"] and src.is_file() and sha(src) == source["sha256"],
            "Original GLB name or digest mismatch")
    require(src.suffix.lower() == ".glb", "Only pinned original GLB input supported")
    # Reject external resources before Blender imports the verified bytes.
    import struct
    data = src.read_bytes()
    require(len(data) >= 20 and struct.unpack_from("<4sII", data) == (b"glTF", 2, len(data)), "Bad GLB")
    length, chunk = struct.unpack_from("<II", data, 12)
    require(chunk == 0x4E4F534A and 20 + length <= len(data), "Bad GLB JSON")
    info = json.loads(data[20:20+length])
    require(not any(x.get("uri") for x in info.get("buffers", []) + info.get("images", [])),
            "External GLB resources")
    require(not info.get("animations") and not info.get("skins"), "Static export only; rigged assets need a separate path")
    out = safe_path(root / args.run_id / args.asset_id)
    require(not out.exists(), "Refusing to overwrite previous candidate")
    out.mkdir(parents=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1.0
    require("FINISHED" in bpy.ops.import_scene.gltf(filepath=str(src)), "GLB import failed")
    before = inspect_scene()
    # Preserve original bytes and node hierarchy. FBX materials can differ from glTF;
    # no claims about lighting, PBR appearance or native collision are made.
    glb = out / src.name
    shutil.copyfile(src, glb)
    require(sha(glb) == source["sha256"], "Original copy mismatch")
    fbx = out / (args.asset_id + ".fbx")
    require("FINISHED" in bpy.ops.export_scene.fbx(
        filepath=str(fbx), check_existing=True, use_selection=False,
        object_types={"MESH", "EMPTY"}, axis_forward="X", axis_up="Z",
        apply_unit_scale=True, apply_scale_options="FBX_SCALE_UNITS",
        use_mesh_modifiers=True, mesh_smooth_type="FACE", path_mode="COPY",
        embed_textures=True, bake_anim=False, add_leaf_bones=False), "FBX export failed")
    require(fbx.is_file() and fbx.stat().st_size > 0, "Missing FBX output")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    require("FINISHED" in bpy.ops.import_scene.fbx(filepath=str(fbx)), "FBX reimport failed")
    after = inspect_scene()
    delta = max(abs(before["bounds_m"][end][i] - after["bounds_m"][end][i])
                for end in ("min", "max") for i in range(3))
    roundtrip = (before["render_meshes"] == after["render_meshes"] and
                 before["triangles"] == after["triangles"] and delta <= 0.01)
    budget = asset["budget"]
    blockers = ["native_import_not_run", "visual_material_parity_not_verified",
                "browser_playtest_not_run", "native_gameplay_not_run"]
    if before["triangles"] > budget["mobile_triangles"]: blockers.append("mobile_triangle_budget_exceeded")
    if before["triangles"] > budget["pc_triangles"]: blockers.append("pc_triangle_budget_exceeded")
    if before["missing_uv"]: blockers.append("missing_uv_review_required")
    if not before["images"]: blockers.append("no_image_textures_in_source")
    if len(before["images"]) != len(after["images"]): blockers.append("fbx_image_count_mismatch")
    if before["materials"] != after["materials"]: blockers.append("fbx_material_count_mismatch")
    if not before["ucx_meshes"]: blockers.append("no_authored_ucx_collision")
    if any(max(i["size"]) > budget["max_texture_dimension"] for i in before["images"]):
        blockers.append("texture_budget_exceeded")
    if not roundtrip: blockers.append("fbx_roundtrip_geometry_mismatch")
    receipt = {
        "format": "tgg.studio.blender-candidate.v1", "asset_id": args.asset_id, "run_id": args.run_id,
        "source_commit": source["commit"], "source_sha256": source["sha256"],
        "blender_version": bpy.app.version_string,
        "files": [{"path": p.name, "bytes": p.stat().st_size, "sha256": sha(p)} for p in (glb, fbx)],
        "original": before, "fbx_reimport": after, "bounds_max_delta_m": delta,
        "roundtrip_geometry_pass": roundtrip, "blockers": blockers,
        "status": "BLENDER_CANDIDATE" if roundtrip else "REJECTED", "play_tested": False
    }
    with (out / "blender-receipt.json").open("x", encoding="utf-8") as stream:
        json.dump(receipt, stream, indent=2)
    print("TGG_BLENDER_RESULT " + json.dumps(receipt))
    require(roundtrip, "FBX reimport geometry mismatch; candidate rejected")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--asset-id", required=True)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--qa-root", required=True, type=Path)
    parser.add_argument("--run-id", required=True)
    run(parser.parse_args(sys.argv[sys.argv.index("--") + 1:]))
