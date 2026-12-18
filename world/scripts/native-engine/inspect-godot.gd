extends SceneTree
## Inspect imported geometry without saving the generated Godot scene.

func _initialize() -> void:
    var asset: String = OS.get_cmdline_user_args()[0]
    var document := GLTFDocument.new()
    var state := GLTFState.new()
    var status := document.append_from_file(asset, state)
    if status != OK:
        push_error("GLB import failed with code %s" % status)
        quit(1)
        return
    var scene := document.generate_scene(state)
    if not is_instance_valid(scene):
        push_error("GLB import did not generate a scene")
        quit(1)
        return
    var meshes := scene.find_children("*", "MeshInstance3D", true, false)
    var triangles := 0
    for node in meshes:
        for surface in node.mesh.get_surface_count():
            var arrays: Array = node.mesh.surface_get_arrays(surface)
            var indices: PackedInt32Array = arrays[Mesh.ARRAY_INDEX] if arrays[Mesh.ARRAY_INDEX] != null else PackedInt32Array()
            var vertices: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
            triangles += int((indices.size() if not indices.is_empty() else vertices.size()) / 3.0)
    print("TGG_ASSET_CHECK " + JSON.stringify({
        "version": Engine.get_version_info().string,
        "meshes": meshes.size(),
        "triangles": triangles,
    }))
    scene.free()
    quit()
