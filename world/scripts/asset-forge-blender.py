"""TGG 3D Asset Studio offline finishing bridge.
blender -b --python-exit-code 1 --python scripts/asset-forge-blender.py -- input.glb output_dir --target-triangles 10000 --uv --rig-root
Works on approved local self-contained GLB assets; does not upload or run a model.
"""
import argparse, hashlib, json, math, pathlib, sys
import bpy
from mathutils import Vector
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=pathlib.Path)
    parser.add_argument('output',type=pathlib.Path)
    parser.add_argument('--target-triangles',type=int,default=12000)
    parser.add_argument('--uv',action='store_true',help='smart UV only for meshes without UVs')
    parser.add_argument('--rig-root',action='store_true',help='single rigid root skeleton for prop motion; not humanoid auto rigging')
    parser.add_argument('--formats',default='glb,fbx,obj,stl,blend,usd')
    a=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    source=a.source.resolve(); out=a.output.resolve()
    if source.suffix.lower()!='.glb' or not source.is_file() or source.stat().st_size>150*1024*1024:raise SystemExit('Choose a verified self-contained GLB < 150 MB.')
    if not 100<=a.target_triangles<=500000:raise SystemExit('Triangle target 100 to 500000.')
    if out.exists() and any(out.iterdir()):raise SystemExit('Output must be a new or empty directory.')
    formats=a.formats.lower().split(',')
    if not formats or set(formats)-{'glb','fbx','obj','stl','blend','usd'}:raise SystemExit('Unsupported format.')
    out.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
    if not meshes:raise SystemExit('No mesh found.')
    def triangles(obj):
        obj.data.calc_loop_triangles();return len(obj.data.loop_triangles)
    def total():return sum(triangles(o) for o in meshes)
    initial=total();warnings=[]
    ratio=min(1,a.target_triangles/max(1,initial))
    for obj in meshes:
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True);bpy.context.view_layer.objects.active=obj
        if ratio<1:
            if any(m.type=='ARMATURE' for m in obj.modifiers) or obj.data.shape_keys:
                warnings.append('Skipped decimation on rigged/morph mesh '+obj.name)
            else:
                m=obj.modifiers.new('TGG triangle budget','DECIMATE');m.ratio=ratio
                bpy.ops.object.modifier_apply(modifier=m.name)
        if a.uv and not obj.data.uv_layers:
            bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.02)
            bpy.ops.object.mode_set(mode='OBJECT')
    if a.rig_root:
        if any(o.type=='ARMATURE' for o in bpy.context.scene.objects):raise SystemExit('Existing skeleton; do not replace it.')
        arm=bpy.data.armatures.new('TGG_Prop_Root');rig=bpy.data.objects.new('TGG_Prop_Rig',arm)
        bpy.context.collection.objects.link(rig)
        bpy.ops.object.select_all(action='DESELECT');rig.select_set(True);bpy.context.view_layer.objects.active=rig
        bpy.ops.object.mode_set(mode='EDIT')
        bone=arm.edit_bones.new('TGG_Root');bone.head=(0,0,0);bone.tail=(0,0,1)
        bpy.ops.object.mode_set(mode='OBJECT')
        for obj in meshes:
            world=obj.matrix_world.copy();obj.parent=rig;obj.matrix_world=world
            group=obj.vertex_groups.new(name='TGG_Root');group.add(list(range(len(obj.data.vertices))),1.0,'REPLACE')
            m=obj.modifiers.new('TGG rigid prop rig','ARMATURE');m.object=rig
        warnings.append('Rigid one-bone prop rig only; human/vehicle articulation not generated.')
    bpy.ops.object.select_all(action='SELECT')
    name='TGG-Asset';files=[]
    def geometry_usda(path):
        # Portable text geometry fallback when Blender was built without USD.
        lines=['#usda 1.0','(', '    upAxis = "Z"', '    metersPerUnit = 1',')','def Xform "TGGAsset" {']
        for i,obj in enumerate(meshes):
            mesh=obj.data;coords=[obj.matrix_world@v.co for v in mesh.vertices]
            def fmt(v):return '('+', '.join(format(float(x),'.7g') for x in v)+')'
            lines += ['    def Mesh "Mesh_'+str(i)+'" {',
                      '        point3f[] points = ['+', '.join(fmt(v) for v in coords)+']',
                      '        int[] faceVertexCounts = ['+', '.join(str(len(p.vertices)) for p in mesh.polygons)+']',
                      '        int[] faceVertexIndices = ['+', '.join(str(v) for p in mesh.polygons for v in p.vertices)+']',
                      '        uniform token subdivisionScheme = "none"']
            uv=mesh.uv_layers.active
            if uv:
                lines+=['        texCoord2f[] primvars:st = ['+', '.join(fmt(uv.data[j].uv) for p in mesh.polygons for j in p.loop_indices)+'] (','            interpolation = "faceVarying"', '        )']
            lines += ['    }']
        lines += ['}']
        path.write_text('\n'.join(lines)+'\n')
    for ext in formats:
        path=out/(name+'.'+ext)
        if ext=='glb':bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB')
        elif ext=='fbx':bpy.ops.export_scene.fbx(filepath=str(path),use_selection=True,add_leaf_bones=False,path_mode='COPY',embed_textures=True)
        elif ext=='obj':bpy.ops.wm.obj_export(filepath=str(path),export_materials=True)
        elif ext=='stl':bpy.ops.wm.stl_export(filepath=str(path))
        elif ext=='blend':bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(path))
        elif ext=='usd':
            try:
                bpy.ops.wm.usd_export(filepath=str(path),export_materials=True)
            except (AttributeError,RuntimeError):
                path=out/(name+'.usda');geometry_usda(path)
                warnings.append('Blender USD exporter unavailable; static USDA geometry/UV fallback only, not USDZ, PBR, or rig certification.')
        if not path.is_file() or path.stat().st_size==0:raise RuntimeError('Export failed: '+ext)
        files.append({'name':path.name,'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
    coords=[obj.matrix_world@Vector(corner) for obj in meshes for corner in obj.bound_box]
    bounds={'min':[min(c[i] for c in coords) for i in range(3)],'max':[max(c[i] for c in coords) for i in range(3)]}
    report={'schema':'tgg.asset-forge.blender.v1','source':source.name,'sourceSHA256':hashlib.sha256(source.read_bytes()).hexdigest(),
            'blender':bpy.app.version_string,'trianglesBefore':initial,'trianglesAfter':total(),'targetTriangles':a.target_triangles,
            'meshCount':len(meshes),'uvMeshCount':sum(bool(o.data.uv_layers) for o in meshes),'armatureCount':sum(o.type=='ARMATURE' for o in bpy.context.scene.objects),
            'boundsMetersZUp':bounds,'files':files,'warnings':warnings,'scope':'Native format exports and mesh preprocessing, not Unreal import or automatic character rigging.'}
    (out/'TGG-Asset-receipt.json').write_text(json.dumps(report,indent=2))
    print('TGG_ASSET_FORGE_OK',json.dumps(report))
main()
