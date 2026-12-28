"""Headless Blender preflight: blender -b --python verify-studio-808-glb.py -- <export-folder>."""
import bpy, json, sys, pathlib, hashlib, math
root=pathlib.Path(sys.argv[sys.argv.index('--')+1])
manifest=json.loads((root/'manifest.json').read_text())
receipt=[]
for rec in manifest['records']:
    p=root/rec['filename']
    assert hashlib.sha256(p.read_bytes()).hexdigest()==rec['sha256']
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(p))
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
    assert len(meshes)>=100 and len(meshes)==rec['meshes'], (len(meshes),rec['meshes'])
    assert all(math.isfinite(v) for o in meshes for v in o.dimensions)
    images=[i for i in bpy.data.images if i.size[0]>0 and i.size[1]>0]
    assert len(images)>=8
    receipt.append(dict(variant=rec['variant'],meshes=len(meshes),materials=len(bpy.data.materials),images=len(images),sha256=rec['sha256'],blender=bpy.app.version_string))
(root/'blender-receipt.json').write_text(json.dumps({'ok':True,'scope':'static glTF import only; no Unreal runtime','records':receipt},indent=2))
print('TGG_BLENDER_IMPORT_OK',json.dumps(receipt))
