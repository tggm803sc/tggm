"""UE editor-only import. Invoke via the isolated Windows runner after UBT success."""
import json
import os
import re
import sys
from pathlib import Path

# This file is executed by Unreal's Python plugin, not stock Python.
import unreal

sys.path.insert(0, str(Path(__file__).resolve().parent))
from verify_native_import import verify

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

def get_scene_import_manager():
    manager_class = getattr(unreal, "InterchangeManager", None)
    getter = getattr(manager_class, "get_interchange_manager_scripted", None)
    require(callable(getter),
            "Installed Unreal Python does not expose InterchangeManager.get_interchange_manager_scripted")
    manager = getter()
    require(manager is not None, "Interchange manager is unavailable")
    require(all(callable(getattr(manager, m, None)) for m in ("create_source_data", "import_scene", "is_interchange_active")),
            "Installed Unreal version does not expose required scene import API")
    require(not manager.is_interchange_active(), "Other import already in progress")
    return manager

def import_scene(manager, level_editor, editor_world, actors, library, root, name, source):
    destination = root + "/" + name
    map_name = destination + "/" + name + "_Preview"
    require(not library.does_directory_exist(destination), "Destination already exists")
    require(level_editor.new_level(map_name), "Cannot create isolated level " + map_name)
    def check_world():
        world = editor_world.get_editor_world()
        require(world is not None and world.get_path_name().split(".")[0] == map_name,
                "Unexpected active editor world")
    check_world()
    before = {actor.get_path_name() for actor in actors.get_all_level_actors()}
    parameters = unreal.ImportAssetParameters()
    parameters.set_editor_property("is_automated", True)
    parameters.set_editor_property("replace_existing", False)
    source_data = manager.create_source_data(str(source))
    require(source_data is not None, "Missing Interchange source data")
    require(manager.import_scene(destination + "/Assets", source_data, parameters),
            "Interchange scene import failed: " + str(source))
    require(not manager.is_interchange_active(), "Interchange did not finish")
    check_world()
    new_actors = [actor for actor in actors.get_all_level_actors() if actor.get_path_name() not in before]
    mesh_components = []
    for actor in new_actors:
        for component in actor.get_components_by_class(unreal.StaticMeshComponent):
            mesh = component.get_editor_property("static_mesh")
            if mesh is not None:
                require(mesh.get_path_name().startswith(destination + "/"),
                        "Imported scene refers to a mesh outside the isolated destination")
                mesh_components.append(component.get_path_name())
    require(new_actors and mesh_components, "No imported scene actors or static mesh components")
    require(library.save_directory(destination, only_if_is_dirty=True, recursive=True),
            "Isolated content save failed")
    require(level_editor.save_current_level(), "Isolated map save failed")
    return {"map": map_name, "new_actors": len(new_actors),
            "static_mesh_components": len(mesh_components),
            "transform_parity": "NOT_VERIFIED", "collision": "NOT_VERIFIED"}

def main():
    run_id = os.environ.get("TGG_NATIVE_IMPORT_RUN_ID", "")
    require(re.fullmatch(r"[0-9a-f]{32}", run_id), "Missing unique QA run ID")
    require(os.environ.get("TGG_NATIVE_IMPORT_CONFIRM") == "isolated_qa", "Explicit QA consent required")
    command = unreal.SystemLibrary.get_command_line()
    require(re.search(r"(?:^|\s)-TGGNativeQA(?:\s|$)", command, re.I), "Native QA flag required")
    saved = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_saved_dir())).resolve()
    qa = saved / "TGGQA" / run_id
    build = json.loads((qa / "ubt-build-receipt.json").read_text(encoding="utf-8-sig"))
    require(build["run_id"] == run_id and build["exit_code"] == 0 and build["plugin_rebuild_exit_code"] == 0,
            "Successful native build and plugin rebuild receipts required")
    require(not (qa / "native-import-receipt.json").exists(), "QA receipt already exists")
    source = saved / "TGGQA" / "authored-assets"
    preflight = verify(source)
    root = "/Game/TGGWorld/IsolatedImport/QA_" + run_id
    library = unreal.EditorAssetLibrary
    require(not library.does_directory_exist(root), "QA content directory collision")
    level_editor = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    editor_world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
    actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    receipt = {"schema": "tgg.native-import-receipt.v1", "run_id": run_id,
               "preflight": preflight, "content_root": root, "native_import": "IN_PROGRESS"}
    try:
        manager = get_scene_import_manager()
        receipt["house"] = import_scene(manager, level_editor, editor_world, actors, library,
                                        root, "FamilyHouse", source / "chester-family-house.glb")
        receipt["car"] = import_scene(manager, level_editor, editor_world, actors, library,
                                      root, "MeridianHorizon", source / "meridian-horizon.glb")
        receipt.update(native_import="SCENE_IMPORT_SAVED", native_gameplay="NOT_VERIFIED",
                       player_start="NOT_PLACED_PENDING_FLOOR_CAPSULE_AND_COLLISION_PROOF")
    except Exception as exc:
        receipt["native_import"] = "FAILED"
        receipt["error"] = str(exc)
        raise
    finally:
        with (qa / "native-import-receipt.json").open("x", encoding="utf-8") as handle:
            json.dump(receipt, handle, indent=2)
    unreal.log("TGG isolated scene import saved; native parity/gameplay not verified.")

if __name__ == "__main__":
    main()
