"""Round-trip GLB/FBX asset exports in Blender; does not certify Unreal."""
import bpy,pathlib,sys,json,hashlib
folder=pathlib.Path(sys.argv[sys.argv.index('--')+1]);record=json.loads((folder/'TGG-Asset-receipt.json').read_text());verified=[]
for item in record['files']:
    path=folder/item['name']
    assert hashlib.sha256(path.read_bytes()).hexdigest()==item['sha256']
    if path.suffix not in ('.glb','.fbx','.stl','.obj','.blend'):continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if path.suffix=='.glb':bpy.ops.import_scene.gltf(filepath=str(path))
    elif path.suffix=='.fbx':bpy.ops.import_scene.fbx(filepath=str(path))
    elif path.suffix=='.stl':bpy.ops.wm.stl_import(filepath=str(path))
    elif path.suffix=='.obj':bpy.ops.wm.obj_import(filepath=str(path))
    elif path.suffix=='.blend':bpy.ops.wm.open_mainfile(filepath=str(path))
    # Blender's glTF importer adds an 80-triangle display-only custom
    # bone widget. Exclude only actual referenced pose widgets.
    widgets={p.custom_shape for o in bpy.context.scene.objects if o.type=='ARMATURE' for p in o.pose.bones if p.custom_shape}
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH' and o not in widgets]
    assert meshes, path.name
    for o in meshes:o.data.calc_loop_triangles()
    tris=sum(len(o.data.loop_triangles) for o in meshes)
    assert tris==record['trianglesAfter'], (path.name,tris,record['trianglesAfter'])
    arms=sum(o.type=='ARMATURE' for o in bpy.context.scene.objects)
    if record['armatureCount'] and path.suffix in ('.glb','.fbx','.blend'):assert arms>=1
    verified.append({'name':path.name,'triangles':tris,'armatures':arms})
(folder/'TGG-Asset-roundtrip.json').write_text(json.dumps({'ok':True,'verified':verified,'scope':'Blender roundtrip only; no Unreal or FBX material equivalence claim'},indent=2))
print('TGG_ASSET_FORGE_ROUNDTRIP_OK',json.dumps(verified))
