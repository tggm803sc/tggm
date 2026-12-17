import unreal

MAP_PATH = "/Game/Maps/TGG_RuntimeTest"

unreal.log("TGG_R6_MAP_CREATE_BEGIN")

# Ensure folder exists in the asset registry/content browser.
if not unreal.EditorAssetLibrary.does_directory_exist("/Game/Maps"):
    unreal.EditorAssetLibrary.make_directory("/Game/Maps")

# Do not overwrite a valid existing test map.
if unreal.EditorAssetLibrary.does_asset_exist(MAP_PATH):
    unreal.log("TGG_R6_MAP_ALREADY_EXISTS")
else:
    ok = unreal.EditorLevelLibrary.new_level(MAP_PATH)
    if not ok:
        raise RuntimeError("Failed to create TGG runtime test map")
    unreal.log("TGG_R6_MAP_CREATED")

# Add two PlayerStarts if the level does not already contain enough.
actors = unreal.EditorLevelLibrary.get_all_level_actors()
starts = [a for a in actors if isinstance(a, unreal.PlayerStart)]
needed = max(0, 2 - len(starts))
locations = [unreal.Vector(0,0,100), unreal.Vector(500,0,100)]
for i in range(needed):
    unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.PlayerStart,
        locations[len(starts)+i],
        unreal.Rotator(0,0,0)
    )

unreal.EditorLevelLibrary.save_current_level()
unreal.log("TGG_R6_MAP_READY")
