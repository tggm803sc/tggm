"""Create a lighting-only QA copy of the already-imported Family House.
Run once in the isolated editor, never in Master or during gameplay.
"""
import hashlib
import json
import math
import os
import re
from pathlib import Path

ROOMS = ("bedroom", "bathroom", "hall", "living", "kitchen",
         "parents-bedroom", "utility", "garage")

def require(ok, why):
    if not ok:
        raise RuntimeError(why)

def light_plan(floors, ceiling_bottom):
    """Actual native world-space bounds in cm, not guessed browser coordinates."""
    result = []
    for name in ROOMS:
        center, extent = floors[name]
        x, y, z = center
        ex, ey, ez = extent
        require(all(math.isfinite(v) for v in (*center, *extent)), "Invalid bounds")
        require(50 <= ex <= 2000 and 50 <= ey <= 2000 and 0 <= ez < 100,
                "Unverified floor scale: " + name)
        top = z + ez
        gap = ceiling_bottom - top
        require(180 <= gap <= 650, "Unverified ceiling clearance: " + name)
        result.append({"room": name, "location": [x, y, top + min(210, gap - 35)],
                       "radius": min(900, max(250, math.hypot(ex, ey) + 130)),
                       "lumens": 1800 if name in ("living", "garage", "kitchen") else 1100})
    return result

def save_area_empty(p):
    if not p.exists():
        return not p.is_symlink()
    st = p.lstat()
    # An empty ordinary directory can be created during editor shutdown. Never read or remove saves.
    return p.is_dir() and not p.is_symlink() and not (getattr(st, 'st_file_attributes', 0) & 0x400) and not any(p.iterdir())


def sha(p):
    with p.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def main():
    import unreal
    token = os.environ.get("TGG_VISUAL_REVIEW_ID", "")
    run = os.environ.get("TGG_NATIVE_IMPORT_RUN_ID", "")
    require(re.fullmatch("[0-9a-f]{32}", token) and re.fullmatch("[0-9a-f]{32}", run),
            "Unique review and import IDs required")
    require(os.environ.get("TGG_NATIVE_IMPORT_CONFIRM") == "isolated_qa", "QA opt-in required")
    require(re.search(r"(?:^|\s)-TGGNativeQA(?:\s|$)", unreal.SystemLibrary.get_command_line(), re.I),
            "Native QA flag required")
    project = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())).resolve()
    require(project.name == "TGGWorldReboot" and "worktrees" in [p.lower() for p in project.parts],
            "Dedicated native QA worktree required")
    saved = project / "Saved"
    require(save_area_empty(saved / "SaveGames"), "Nonempty or redirected save directory refused")
    source_receipt = json.loads((saved / "TGGQA" / run / "native-import-receipt.json").read_text(encoding="utf-8-sig"))
    root = "/Game/TGGWorld/IsolatedImport/QA_" + run
    source = root + "/FamilyHouse/FamilyHouse_Preview"
    dest = root + "/FamilyHouseReview_" + token + "/FamilyHouse_LitReview"
    require(source_receipt["run_id"] == run and source_receipt["native_import"] == "SCENE_IMPORT_SAVED"
            and source_receipt["house"]["map"] == source, "Original receipt mismatch")
    def map_file(path):
        return project / "Content" / (path.removeprefix("/Game/") + ".umap")
    before = sha(map_file(source))
    require(not map_file(dest).exists(), "Review destination exists")
    receipt_dir = saved / "TGGQA" / ("visual-review-" + token)
    require(not receipt_dir.exists(), "Review receipt exists")
    level = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
    actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    def active(path):
        w = world.get_editor_world()
        require(w and w.get_path_name().split(".")[0] == path, "Unexpected active map")
    def meshes():
        return {a.get_actor_label().casefold().replace("_", "-"): a
                for a in actors.get_all_level_actors()
                if a.get_components_by_class(unreal.StaticMeshComponent)}
    def bounds(a):
        c, e = a.get_actor_bounds(False, False)
        return (c.x, c.y, c.z), (e.x, e.y, e.z)
    require(not level.is_in_play_in_editor(), "PIE is active")
    require(level.load_level(source), "Original level load failed")
    active(source)
    named = meshes()
    require(all("floor-"+n in named for n in ROOMS), "Required named floors missing")
    require("family-build-ceiling" in named, "Named ceiling missing")
    c, e = bounds(named["family-build-ceiling"])
    plan = light_plan({n: bounds(named["floor-"+n]) for n in ROOMS}, c[2] - e[2])
    before_count = len(actors.get_all_level_actors())
    receipt_dir.mkdir(exist_ok=False)
    evidence = {"schema":"tgg.native.visual-review.v1", "import_run_id":run, "review_id":token,
                "source_map":source, "review_map":dest, "source_map_sha256_before":before,
                "original_actor_count":before_count, "lighting_plan":plan,
                "rendered":"NOT_VERIFIED", "collision":"NOT_VERIFIED", "gameplay":"NOT_VERIFIED",
                "status":"HOLD"}
    try:
        require(level.new_level_from_template(dest, source), "Unable to create separate review level")
        active(dest)
        require(len(actors.get_all_level_actors()) == before_count, "Template actor count changed")
        for spec in plan:
            light = actors.spawn_actor_from_class(unreal.PointLight, unreal.Vector(*spec["location"]))
            require(light is not None, "Failed to spawn review light")
            light.set_actor_label("TGG QA Review Light " + spec["room"])
            comp = light.get_component_by_class(unreal.PointLightComponent)
            require(comp is not None, "Point-light component missing")
            comp.set_editor_property("mobility", unreal.ComponentMobility.MOVABLE)
            comp.set_editor_property("intensity_units", unreal.LightUnits.LUMENS)
            comp.set_editor_property("intensity", spec["lumens"])
            comp.set_editor_property("attenuation_radius", spec["radius"])
            comp.set_editor_property("use_temperature", True)
            comp.set_editor_property("temperature", 3800.0)
        active(dest)
        require(level.save_current_level(), "Review level save failed")
        require(map_file(dest).exists(), "Review file missing")
        require(len(actors.get_all_level_actors()) == before_count + len(plan), "Review actor count changed")
        evidence.update(status="LIT_REVIEW_SAVED", review_map_sha256=sha(map_file(dest)), lights=len(plan))
    except Exception as exc:
        evidence["error"] = str(exc)
        raise
    finally:
        evidence["source_map_sha256_after"] = sha(map_file(source))
        if evidence["source_map_sha256_after"] != before or not save_area_empty(saved / "SaveGames"):
            evidence["status"] = "HOLD_SOURCE_OR_SAVE_CHANGED"
        (receipt_dir / "visual-review-receipt.json").write_text(json.dumps(evidence, indent=2), encoding="utf-8")
    require(evidence["status"] == "LIT_REVIEW_SAVED", "Review safety check failed")
    unreal.log("TGG isolated lighting review saved; rendered/gameplay not verified.")

if __name__ == "__main__":
    main()
