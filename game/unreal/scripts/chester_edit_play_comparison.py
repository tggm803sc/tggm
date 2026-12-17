"""Create a disposable Chester dining-corner comparison in Unreal Editor 5.4.

Use a clean checkout of the separate TggWorld.uproject, with Python Editor
Script Plugin enabled. In the editor's Output Log with the input mode set to Cmd, run:
    py "<checkout>/game/unreal/scripts/chester_edit_play_comparison.py"

Generation is not part of the timed test. Stop any running Play session and
save other edits before starting. This script does not overwrite an existing
comparison, change the default map, edit a save game, or run at startup.

In the resulting map, run the same task as in TGG Game Studio:
1. Start timing when you select TGG Chair. Move it +100 cm in Y (100 to 200).
2. Set TGG Warm Lamp Intensity from 450 to 1350 (25% to 75% of 1800).
3. Press Play in the viewport. Stop timing on the first responsive frame.
4. Verify the full chair and brighter lamp in Play, Stop, then confirm the
   editor still shows the edits. Don't save over the baseline between trials;
   undo both edits or reload the baseline map. Run three warm trials per tool
   on the same computer; keep first-launch, setup and packaging time separate.
   Compare editing time, Play wait, and total time. These are not FPS tests.
"""

import unreal

MAP = "/Game/TGGComparison/ChesterDiningEditPlay"
CUBE = "/Engine/BasicShapes/Cube.Cube"


def create_comparison():
    if unreal.EditorLoadingAndSavingUtils.get_dirty_map_packages():
        raise RuntimeError("Save or close dirty maps before creating the comparison.")
    level = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actor = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    editor = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
    if editor.get_game_world() is not None:
        raise RuntimeError("Stop Play before opening a comparison map.")
    registry = unreal.AssetRegistryHelpers.get_asset_registry()
    if registry.k2_get_asset_by_object_path(unreal.SoftObjectPath(MAP + ".ChesterDiningEditPlay")).is_valid():
        raise RuntimeError("This comparison map already exists. Open it from the Content Browser.")
    mesh = unreal.load_asset(CUBE)
    if mesh is None:
        raise RuntimeError("Unreal's built-in cube was not available.")
    if not level.new_level(MAP):
        raise RuntimeError("Unreal could not create the isolated comparison map.")

    def place(cls, name, xyz, heading=None):
        obj = actor.spawn_actor_from_class(cls, unreal.Vector(*xyz), heading or unreal.Rotator())
        if obj is None:
            raise RuntimeError("Could not place " + name)
        obj.set_actor_label(name)
        return obj

    def box(name, xyz, dimensions, movable=False):
        obj = place(unreal.StaticMeshActor, name, xyz)
        component = obj.get_editor_property("static_mesh_component")
        if movable:
            component.set_mobility(unreal.ComponentMobility.MOVABLE)
        if not component.set_static_mesh(mesh):
            raise RuntimeError("Could not set mesh for " + name)
        obj.set_actor_scale3d(unreal.Vector(*(size / 100 for size in dimensions)))
        return obj

    world = editor.get_editor_world()
    settings = unreal.GameplayStatics.get_actor_of_class(world, unreal.WorldSettings)
    if settings is None:
        raise RuntimeError("Could not isolate the comparison map's game mode.")
    settings.set_editor_property("default_game_mode", unreal.GameModeBase.static_class())

    box("TGG Floor", (0, 0, -10), (600, 500, 20))
    box("TGG Back Wall", (295, 0, 140), (10, 500, 280))
    box("TGG Side Wall", (0, -245, 140), (600, 10, 280))
    box("TGG Dining Table", (95, -10, 75), (140, 100, 7))
    for x in (35, 155):
        for y in (-48, 28):
            box("TGG Table Leg", (x, y, 36), (7, 7, 72))

    chair = box("TGG Chair", (72, 100, 46), (48, 48, 5), movable=True)
    chair_parts = [box("TGG Chair Back", (72, 122, 66), (48, 5, 40), movable=True)]
    for x in (53, 91):
        for y in (81, 119):
            chair_parts.append(box("TGG Chair Leg", (x, y, 22), (5, 5, 44), movable=True))
    keep = unreal.AttachmentRule.KEEP_WORLD
    for part in chair_parts:
        if not part.attach_to_actor(chair, "", keep, keep, keep, False):
            raise RuntimeError("Chair part could not attach; do not time an incomplete map.")

    def lamp(name, xyz, lumens, color):
        obj = place(unreal.PointLight, name, xyz)
        component = obj.get_component_by_class(unreal.PointLightComponent)
        if component is None:
            raise RuntimeError("Could not configure " + name)
        component.set_mobility(unreal.ComponentMobility.MOVABLE)
        component.set_editor_property("intensity_units", unreal.LightUnits.LUMENS)
        component.set_intensity(lumens)
        component.set_attenuation_radius(480)
        component.set_light_color(unreal.LinearColor(*color, 1.0))

    lamp("TGG Warm Lamp", (82, 40, 184), 450, (1.0, 0.54, 0.22))
    lamp("TGG Cool Fill", (190, -190, 220), 700, (0.48, 0.67, 1.0))
    view = unreal.Rotator(pitch=-12, yaw=10, roll=0)
    place(unreal.PlayerStart, "TGG Play Start", (-205, -55, 120), view)
    editor.set_level_viewport_camera_info(unreal.Vector(-220, -60, 145), view)
    actor.clear_actor_selection_set()
    if not level.save_current_level():
        raise RuntimeError("The comparison map was not saved.")
    unreal.log("TGG Chester comparison ready. Runtime and edit timings are not measured yet.")


if __name__ == "__main__":
    create_comparison()
