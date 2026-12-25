"""Detached Blender GLB splitter for the exact reviewed Jordan seat animation.

Run only a fresh background Blender process (never the live Unreal editor):
  blender --background --factory-startup --python-exit-code 1 \
    --python split_jordan_seat_clips.py -- SOURCE_GLB NEW_OUTPUT_DIRECTORY
No GLBs are shipped by this script; provide the already authorized exact
source from #1206. The original is never overwritten or modified.
"""
import hashlib
import json
import math
import re
import sys
from pathlib import Path

SOURCE_SHA = "b5526eb15f1e44e1d5be431ad66a4a5994fb34ffd6db26320f799ba157aebcef"
SCHEMA = "tgg.native-seat-clips.review.v1"
FPS = 30
BONES = 52
PARTS = 7
BONE_NAMES = ("Hips", "LeftFoot", "RightFoot", "RightHand")
CLIPS = (
    ("TGG_Jordan_SitEntry", 1, 36),
    ("TGG_Jordan_SeatedHold", 36, 55),
    ("TGG_Jordan_RemoteGesture", 55, 100),
    ("TGG_Jordan_Stand", 100, 150),
)
TEXTURE_WARNING = (
    "WARNING: More than one shader node tex image used for a texture. "
    "The resulting glTF sampler will behave like the first shader node tex image."
)


class ReviewError(ValueError):
    pass


def require(condition, message):
    if not condition:
        raise ReviewError(message)


def sha256_file(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def prepare_paths(source, output):
    """Validate exact source, explicit new sibling/output path; no writes."""
    src = Path(source).expanduser().resolve(strict=True)
    require(src.is_file() and src.suffix.lower() == ".glb", "Source must be an approved GLB file.")
    require(sha256_file(src) == SOURCE_SHA, "Approved #1206 source SHA-256 mismatch.")
    output_arg = Path(output).expanduser()
    require(not output_arg.exists() and not output_arg.is_symlink(), "Output directory must be unused; no overwrite.")
    root = output_arg.resolve(strict=False)
    require(not root.exists() and root.parent.is_dir(), "Choose a new directory under an existing parent.")
    require(root != src and src not in root.parents, "Output cannot be the source.")
    return src, root


def finite_number(value):
    return type(value) in (int, float) and math.isfinite(value)


def validate_receipt(receipt):
    """Pure static contract for Blender export/reimport review, not Unreal proof."""
    require(isinstance(receipt, dict) and receipt.get("schema") == SCHEMA, "Unknown review receipt schema.")
    require(receipt.get("source_sha256") == SOURCE_SHA, "Wrong source checksum.")
    for key in ("native_unreal_verified", "remote_prop_bound", "physical_seating_verified", "material_texture_fidelity_verified"):
        require(receipt.get(key) is False, "Unsupported native/physical/material verification claim: " + key)
    require(receipt.get("hold_loop_requires_runtime") is True, "Hold looping remains a runtime gate.")
    require(receipt.get("observed_texture_warning") == TEXTURE_WARNING, "Prior exporter warning must stay visible.")
    entries = receipt.get("clips")
    require(isinstance(entries, list) and len(entries) == len(CLIPS), "Exactly four clipped actions required.")
    hashes = set()
    for entry, (name, start, end) in zip(entries, CLIPS):
        require(isinstance(entry, dict), "Clip row must be an object.")
        count = end - start + 1
        require(entry.get("clip") == name and entry.get("file") == name + ".glb", "File/clip mapping mismatch.")
        require(entry.get("source_frames") == [start, end] and entry.get("frame_count") == count, "Wrong source segment.")
        digest = entry.get("sha256")
        require(isinstance(digest, str) and re.fullmatch(r"[0-9a-f]{64}", digest) and digest not in hashes, "Invalid or repeated clip hash.")
        hashes.add(digest)
        require(entry.get("bones") == BONES and entry.get("parts") == PARTS and entry.get("reimport_pass") is True, "Unverified Blender skeleton or mesh count.")
        action = entry.get("reimport_action")
        require(isinstance(action, str) and 0 < len(action) <= 200, "Observed Blender action name required, not an assumed native name.")
        frame_range = entry.get("reimport_range")
        require(isinstance(frame_range, list) and len(frame_range) == 2 and all(finite_number(x) for x in frame_range), "Invalid reimport frame range.")
        lo, hi = frame_range
        require(lo >= 0 and abs((hi - lo) - (count - 1)) <= 1, "Reimported clip range differs.")
        checks = entry.get("checks")
        expected_frames = sorted(set([round(lo), round((lo + hi) / 2), round(hi)]))
        require(isinstance(checks, list) and len(checks) == len(expected_frames), "Reimport samples incomplete.")
        for sample, frame in zip(checks, expected_frames):
            require(isinstance(sample, dict) and sample.get("frame") == frame, "Sample frame mismatch.")
            for bone in BONE_NAMES:
                xyz = sample.get(bone)
                require(isinstance(xyz, list) and len(xyz) == 3 and all(finite_number(v) for v in xyz), "Invalid bone coordinates.")
            require(.02 < sample["LeftFoot"][2] < .15 and .02 < sample["RightFoot"][2] < .15, "Foot height outside review tolerance.")
        hips = [sample["Hips"][2] for sample in checks]
        hands = [sample["RightHand"][2] for sample in checks]
        if name.endswith("SitEntry"):
            require(hips[0] > .85 and .55 < hips[-1] < .7, "Sit Entry must lower to seated pose.")
        elif name.endswith("SeatedHold"):
            require(all(.55 < h < .7 for h in hips) and max(hips)-min(hips)<.005, "Seated Hold must not auto-stand.")
        elif name.endswith("RemoteGesture"):
            require(all(.55 < h < .7 for h in hips) and hands[1] > hands[0]+.08 and abs(hands[-1]-hands[0]) < .005, "Gesture must stay seated and return hand height.")
        elif name.endswith("Stand"):
            require(.55 < hips[0] < .7 and hips[-1] > .85, "Stand must rise from seated pose.")
    for left, right in zip(entries, entries[1:]):
        for bone in BONE_NAMES:
            require(all(abs(a-b) <= .005 for a,b in zip(left["checks"][-1][bone],right["checks"][0][bone])), "Shared segment endpoint discontinuity.")
    return receipt


def review_metadata(entries):
    return {
        "schema": SCHEMA, "source_sha256": SOURCE_SHA, "clips": entries,
        "native_unreal_verified": False, "remote_prop_bound": False,
        "physical_seating_verified": False, "hold_loop_requires_runtime": True,
        "material_texture_fidelity_verified": False,
        "observed_texture_warning": TEXTURE_WARNING,
        "binding_note": "Use explicit clip filename mapping. Blender reimport action names may differ; Unreal sequence names, skeleton binding, material fidelity, seat collision, remote socket and runtime transitions remain unverified."
    }


def checked_operator(result, label):
    require("FINISHED" in result, label + " did not finish.")


def split_in_background(src, root):
    import bpy
    require(bpy.app.background, "Refuse to modify an interactive Blender session.")
    # The command line is required to start an isolated factory background file;
    # a named currently-loaded project must never be cleared.
    require(not bpy.data.filepath, "Refuse to operate on an open Blender project.")
    require(not root.exists(), "Output already exists.")
    root.mkdir(parents=False, exist_ok=False)
    scene = bpy.context.scene

    def clear_scene():
        checked_operator(bpy.ops.object.select_all(action="SELECT"), "Select isolated scene objects")
        checked_operator(bpy.ops.object.delete(use_global=False), "Clear isolated scene objects")
        scene.render.fps = FPS
        scene.render.fps_base = 1.0

    def import_rig(path):
        checked_operator(bpy.ops.import_scene.gltf(filepath=str(path)), "GLB import")
        rigs = [o for o in scene.objects if o.type == "ARMATURE"]
        require(len(rigs) == 1, "Expected one skeleton.")
        rig = rigs[0]
        parts = [o for o in scene.objects if o.type == "MESH" and any(m.type == "ARMATURE" and m.object == rig for m in o.modifiers)]
        require(len(rig.data.bones) == BONES and len(parts) == PARTS, "Expected pinned rig and seven skinned parts.")
        require(rig.animation_data is not None and rig.animation_data.action is not None, "Missing active imported action.")
        require(all("mixamorig:" + name in rig.pose.bones for name in BONE_NAMES), "Required review bones missing.")
        return rig, parts

    clear_scene()
    rig, parts = import_rig(src)
    source_action = rig.animation_data.action
    require(tuple(round(x) for x in source_action.frame_range) == (1, 150), "Expected source frame range 1–150.")
    samples = {}
    for frame in range(1, 151):
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        samples[frame] = {p.name:(p.location.copy(),p.rotation_quaternion.copy(),p.scale.copy()) for p in rig.pose.bones}
    report = []
    for name, start, end in CLIPS:
        rig.animation_data_clear()
        for fi, frame in enumerate(range(start, end+1), 1):
            scene.frame_set(fi)
            for bone in rig.pose.bones:
                loc, quat, scale = samples[frame][bone.name]
                bone.rotation_mode = "QUATERNION"
                bone.location, bone.rotation_quaternion, bone.scale = loc, quat, scale
                for prop in ("location", "rotation_quaternion", "scale"):
                    bone.keyframe_insert(data_path=prop, frame=fi, group=bone.name)
        action = rig.animation_data.action
        require(action is not None, "Missing independently authored clip action.")
        action.name = name
        scene.frame_start, scene.frame_end = 1, end-start+1
        scene.frame_set(1)
        bpy.ops.object.select_all(action="DESELECT")
        rig.select_set(True)
        for part in parts:
            part.select_set(True)
        bpy.context.view_layer.objects.active = rig
        path = root/(name+".glb")
        require(not path.exists(), "Refuse to overwrite clip.")
        checked_operator(bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, export_animations=True,
                         export_animation_mode="ACTIVE_ACTIONS", export_force_sampling=True, export_frame_range=True), "GLB export")
        require(path.is_file() and path.stat().st_size > 0, "Missing exported clip.")
        report.append({"clip":name,"source_frames":[start,end],"frame_count":end-start+1,"sha256":sha256_file(path),"file":path.name})
        print("EXPORTED",name,flush=True)

    # Fresh scene import of each output, not a claim about Unreal import.
    for entry in report:
        clear_scene()
        rr, _ = import_rig(root/entry["file"])
        aa = rr.animation_data.action
        lo, hi = aa.frame_range
        checks = []
        for frame in sorted(set([round(lo),round((lo+hi)/2),round(hi)])):
            scene.frame_set(frame)
            bpy.context.view_layer.update()
            coords = {n:[round(v,4) for v in rr.matrix_world@rr.pose.bones["mixamorig:"+n].head] for n in BONE_NAMES}
            checks.append({"frame":frame,**coords})
        entry.update({"reimport_action":aa.name,"reimport_range":[float(lo),float(hi)],"bones":BONES,"parts":PARTS,"checks":checks,"reimport_pass":True})
    require(sha256_file(src) == SOURCE_SHA, "Original source checksum changed; do not publish a pass receipt.")
    receipt = validate_receipt(review_metadata(report))
    with (root/"seat-clips-receipt.json").open("x", encoding="utf-8") as dest:
        json.dump(receipt,dest,indent=2)
        dest.write("\n")
    print("TGG_SEAT_CLIPS_PASS",json.dumps(receipt),flush=True)


def main(argv=None):
    argv = sys.argv if argv is None else argv
    require("--" in argv, "Supply source GLB and new output directory after --.")
    args = argv[argv.index("--")+1:]
    require(len(args) == 2, "Expected exact source GLB and new output directory.")
    src, root = prepare_paths(*args)
    split_in_background(src, root)


if __name__ == "__main__":
    main()
