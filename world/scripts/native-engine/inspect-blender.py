"""Inspect the imported geometry of a TGG World GLB in a clean Blender scene."""
import json
import sys

import bpy

asset = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=asset)
meshes = [item for item in bpy.context.scene.objects if item.type == "MESH"]
for item in meshes:
    item.data.calc_loop_triangles()
print("TGG_ASSET_CHECK " + json.dumps({
    "version": bpy.app.version_string,
    "meshes": len(meshes),
    "triangles": sum(len(item.data.loop_triangles) for item in meshes),
}))
