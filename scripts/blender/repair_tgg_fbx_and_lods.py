"""Build isolated geometry, exact texture sidecar, LODs and separate UCX candidates."""
import argparse
import copy
import json
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from phase72_assets import (preflight, require, sha, parse_glb, make_glb,
                            image_payloads, material_sidecar, house_wall_bounds, texture_refs)

def write_json(path, value):
    with path.open("x",encoding="utf-8") as out:
        json.dump(value,out,indent=2)

def new_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system="METRIC"
    bpy.context.scene.unit_settings.scale_length=1.0

def mesh_objects():
    return [o for o in bpy.context.scene.objects if o.type=="MESH"]

def bounds(objects):
    pts=[o.matrix_world @ Vector(v) for o in objects for v in o.bound_box]
    require(bool(pts),"No mesh bounds")
    return {"min":[min(p[i] for p in pts) for i in range(3)],"max":[max(p[i] for p in pts) for i in range(3)]}

def metrics():
    bpy.context.view_layer.update()
    objs=mesh_objects()
    for o in objs: o.data.calc_loop_triangles()
    return {"mesh_count":len(objs),"triangles":sum(len(o.data.loop_triangles) for o in objs),
            "bounds_m":bounds(objs),"missing_uv_meshes":sum(not o.data.uv_layers for o in objs)}

def delta(a,b):
    return max(abs(a[k][i]-b[k][i]) for k in ("min","max") for i in range(3))

def load_glb(path):
    new_scene()
    require("FINISHED" in bpy.ops.import_scene.gltf(filepath=str(path)),"GLB import failed")
    return metrics()

def export_fbx(path):
    require("FINISHED" in bpy.ops.export_scene.fbx(filepath=str(path),object_types={"MESH","EMPTY"},
        axis_forward="X",axis_up="Z",apply_unit_scale=True,apply_scale_options="FBX_SCALE_UNITS",
        use_mesh_modifiers=True,mesh_smooth_type="FACE",path_mode="COPY",embed_textures=True,
        bake_anim=False,add_leaf_bones=False),"FBX export failed")

def load_fbx(path):
    new_scene()
    require("FINISHED" in bpy.ops.import_scene.fbx(filepath=str(path)),"FBX import failed")
    return metrics()

def same_geometry(a,b,tol=0.01):
    return a["mesh_count"]==b["mesh_count"] and a["triangles"]==b["triangles"] and delta(a["bounds_m"],b["bounds_m"])<=tol

def lod(staging, output, ratio, original, budget):
    load_glb(staging)
    # Each LOD starts from pristine source. Keep tiny structural pieces intact.
    for obj in mesh_objects():
        if len(obj.data.polygons)<=12:
            continue
        if obj.data.users>1:
            obj.data=obj.data.copy()
        bpy.context.view_layer.objects.active=obj
        mod=obj.modifiers.new("TGG_LOD", "DECIMATE")
        mod.ratio=ratio
        mod.use_collapse_triangulate=True
        require("FINISHED" in bpy.ops.object.modifier_apply(modifier=mod.name),"Decimation failed")
    before=metrics()
    require(before["mesh_count"]==original["mesh_count"],"LOD lost mesh objects")
    require(before["triangles"]<original["triangles"],"LOD did not reduce triangles")
    drift=delta(before["bounds_m"],original["bounds_m"])
    require(drift<=0.15,"LOD scene bounds drift beyond 15cm candidate limit")
    require("FINISHED" in bpy.ops.export_scene.gltf(filepath=str(output),export_format="GLB",
             export_materials="EXPORT",export_extras=True),"LOD export failed")
    # Prove UV requirements on the exported GLB, not just Blender state.
    data,binary=parse_glb(output.read_bytes())
    sidecar=material_sidecar(data,[p for p,_ in image_payloads(data,binary)])
    require(not sidecar["missing_required_uv"],"LOD removed required material UV")
    after=load_glb(output)
    require(same_geometry(before,after),"LOD GLB reimport geometry mismatch")
    return {"ratio":ratio,"triangles":after["triangles"],"mesh_count":after["mesh_count"],
            "bounds_delta_from_original_m":drift,"roundtrip_pass":True,"required_uv_pass":True,
            "mobile_budget_met":after["triangles"]<=budget,
            "image_count":len(data.get("images",[])),"material_count":len(data.get("materials",[]))}

def from_bounds(name, box, source, min_height=None):
    b=copy.deepcopy(box)
    if min_height is not None:
        b["min"][2]=b["max"][2]-min_height
    return {"name":name,**b,"source":source,"height_provisional":True}

def collision_specs(asset_id, layout):
    objs=mesh_objects()
    # Staging names carry authentic source node labels after a stable prefix.
    if asset_id=="chester-family-house":
        specs=house_wall_bounds(layout)
        for label in ("floor-continuous-home","floor-garage"):
            matches=[o for o in objs if o.name.endswith("_"+label)]
            require(len(matches)==1,"Missing authored floor: "+label)
            specs.append(from_bounds("UCX_TGGFamilyHouse_"+label.replace("-","_"),bounds(matches),label,0.12))
        return specs
    specs=[]
    for suffix, labels in [
        ("Front",("horizon-rounded-front-quarters","horizon-sculpted-bonnet")),
        ("Cabin",("horizon-sculpted-door-skin",)),
        ("Rear",("horizon-rear-quarter",)),
    ]:
        matches=[o for o in objs if any(o.name.endswith("_"+label) for label in labels)]
        require(bool(matches),"Missing chassis authored geometry")
        specs.append(from_bounds("UCX_TGGMrdHorizon_"+suffix,bounds(matches),"/".join(labels)))
    return specs

def create_box(s):
    lo,hi=s["min"],s["max"]
    require(all(hi[i]>lo[i] for i in range(3)),"Degenerate convex box")
    bpy.ops.mesh.primitive_cube_add(size=1,location=[(lo[i]+hi[i])/2 for i in range(3)])
    obj=bpy.context.object
    obj.name=s["name"]; obj.data.name=s["name"]
    obj.scale=[hi[i]-lo[i] for i in range(3)]
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)

def verify_boxes(specs):
    actual={o.name:bounds([o]) for o in mesh_objects()}
    require(len(actual)==len(specs),"Collision box count mismatch")
    for s in specs:
        require(s["name"] in actual and delta(actual[s["name"]],s)<=0.001,"Collision box bounds mismatch")
    return True

def run(args):
    asset, raw, info, binary, layout, out=preflight(args.manifest,args.source,args.asset_id,args.layout,args.qa_root,args.run_id)
    out.mkdir(parents=True,exist_ok=False)
    (out/"textures").mkdir()
    payloads=[]
    for record,data in image_payloads(info,binary):
        (out/record["path"]).write_bytes(data)
        require(sha((out/record["path"]).read_bytes())==record["sha256"],"Image digest drift")
        payloads.append(record)
    material=material_sidecar(info,payloads)
    require(not material["missing_required_uv"],"Original has missing required texture UV")
    write_json(out/"material-sidecar.json",material)
    original_file=out/asset["source"]["glb_path"]
    original_file.write_bytes(raw)
    original=load_glb(original_file)
    # Keep canonical bytes untouched; names only changed in a staging copy to pin material identity.
    staging=out/"staging-named.glb"
    named=copy.deepcopy(info)
    for i,m in enumerate(named["materials"]): m["name"]=f"TGG_MAT_{i:03d}"
    for i,n in enumerate(named["nodes"]): n["name"]=f"TGG_NODE_{i:03d}_"+n.get("name","unnamed")
    staging.write_bytes(make_glb(named,binary))
    stage=load_glb(staging)
    require(same_geometry(original,stage),"Named staging geometry changed")
    specs=collision_specs(args.asset_id,layout)
    render_fbx=out/(args.asset_id+"-material-candidate.fbx")
    export_fbx(render_fbx)
    after_fbx=load_fbx(render_fbx)
    require(same_geometry(original,after_fbx),"Render FBX geometry changed")
    # Count stable material identity, including materials whose image bindings FBX cannot carry.
    fbx_names={m.name for m in bpy.data.materials if m.users}
    material_names={m["candidate_name"] for m in material["materials"]}
    missing_names=sorted(material_names-fbx_names)
    # FBX can lose texture maps, particularly AO/unlit/clearcoat. Store all exact source data separately.
    fbx_images=sum(1 for im in bpy.data.images if im.users>0 and im.source=="FILE")
    budget=asset["budget"]["mobile_triangles"]
    results={}
    for name,ratio in (("lod1",0.5),("lod2",0.25)):
        results[name]=lod(staging,out/(args.asset_id+"-"+name+".glb"),ratio,original,budget)
    require(results["lod2"]["mobile_budget_met"],"LOD2 outside mobile budget")
    new_scene()
    for spec in specs: create_box(spec)
    bpy.context.view_layer.update()
    verify_boxes(specs)
    collision=out/(args.asset_id+"-collision-candidates.fbx")
    export_fbx(collision)
    load_fbx(collision)
    verify_boxes(specs)
    write_json(out/"collision-specs.json",{"format":"tgg.phase72.collision-candidates.v1",
        "coordinate_system":"Blender metres: X, -ThreeZ, ThreeY",
        "specs":specs,"native_association":"MANUAL_REQUIRED","native_clearance":"NOT_TESTED",
        "note":"Separate draft convex boxes, not native UCX binding or physics. Wall footprints preserve authored gaps; heights and chassis envelopes provisional. Furniture, wheel physics, roof and actual capsule clearance not certified."})
    staging.unlink()
    files=[{"path":p.relative_to(out).as_posix(),"bytes":p.stat().st_size,"sha256":sha(p.read_bytes())}
           for p in sorted(out.rglob("*")) if p.is_file()]
    receipt={"format":"tgg.phase72.asset-repair.v1","asset_id":args.asset_id,"run_id":args.run_id,
        "source_commit":asset["source"]["commit"],"source_sha256":asset["source"]["sha256"],
        "blender_version":bpy.app.version_string,"original":original,"render_fbx_roundtrip_pass":True,
        "source_images_preserved":len(payloads),"fbx_image_count":fbx_images,"source_materials":len(material_names),
        "missing_fbx_material_names":missing_names,"required_uv_missing":0,
        "lods":results,"mobile_budget":budget,"collision_count":len(specs),
        "collision_fbx_roundtrip_pass":True,"collision_native_binding":"NOT_TESTED",
        "status":"GEOMETRY_LODS_TEXTURE_SIDECAR_CANDIDATE","play_tested":False,
        "blockers":["native_import_not_run","material_visual_parity_not_run","fbx_material_reconnection_required",
                    "native_collision_association_and_walkability_not_run","mobile_runtime_not_run","native_gameplay_not_run"],
        "files":files}
    write_json(out/"phase72-repair-receipt.json",receipt)
    print("TGG_PHASE72_RESULT",args.asset_id,results, "collision",len(specs),"image_count",len(payloads),"fbx_image_count",fbx_images)

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--manifest",type=Path,required=True)
    parser.add_argument("--source",type=Path,required=True)
    parser.add_argument("--layout",type=Path)
    parser.add_argument("--asset-id",required=True)
    parser.add_argument("--qa-root",type=Path,required=True)
    parser.add_argument("--run-id",required=True)
    run(parser.parse_args(sys.argv[sys.argv.index("--")+1:]))
