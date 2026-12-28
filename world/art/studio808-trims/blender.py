import bpy, json, sys, math
from pathlib import Path
from mathutils import Vector
root=Path(sys.argv[sys.argv.index("--")+1]).resolve()
m=json.loads((root/"atlas/manifest.json").read_text())
bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
mat=bpy.data.materials.new("TGG Studio 808 · shared PBR trim atlas");mat.use_nodes=True
ns=mat.node_tree.nodes; ls=mat.node_tree.links
bs=ns.get("Principled BSDF")
for name,color,loc in [("basecolor","sRGB",(-600,260)),("normal","Non-Color",(-600,-50)),("orm","Non-Color",(-600,-360))]:
    t=ns.new("ShaderNodeTexImage");t.label=name;t.image=bpy.data.images.load(str(root/"atlas"/(name+".png")));t.image.colorspace_settings.name=color;t.extension="REPEAT";t.location=loc
    if name=="basecolor": ls.new(t.outputs["Color"],bs.inputs["Base Color"])
    elif name=="normal":
        n=ns.new("ShaderNodeNormalMap");n.location=(-280,-40);ls.new(t.outputs["Color"],n.inputs["Color"]);ls.new(n.outputs["Normal"],bs.inputs["Normal"])
    else:
        s=ns.new("ShaderNodeSeparateColor");s.location=(-280,-360);ls.new(t.outputs["Color"],s.inputs["Color"]);ls.new(s.outputs["Green"],bs.inputs["Roughness"]);ls.new(s.outputs["Blue"],bs.inputs["Metallic"])
mat.diffuse_color=(.3,.25,.2,1)
dark=bpy.data.materials.new("TGG swatch backing");dark.diffuse_color=(.025,.03,.04,1)
dark.use_nodes=True;dark.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value=(.025,.03,.04,1)
label=bpy.data.materials.new("TGG labels");label.diffuse_color=(.82,.88,.93,1)
label.use_nodes=True;label.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value=(.82,.88,.93,1)
def text_at(body,x,z,size):
    curve=bpy.data.curves.new(body,"FONT");curve.body=body;curve.size=size
    ob=bpy.data.objects.new(body,curve);bpy.context.collection.objects.link(ob);ob.location=(x,-.15,z);ob.rotation_euler=(math.pi/2,0,0);ob.data.materials.append(label)
for i,band in enumerate(m["strips"]):
    z=3.45-i*.83
    x0,x1=-3.3,1.55;z0,z1=z-.27,z+.27
    mesh=bpy.data.meshes.new(band["id"]+" trim")
    mesh.from_pydata([(x0,-.10,z0),(x1,-.10,z0),(x1,-.10,z1),(x0,-.10,z1)],[],[(0,1,2,3)]);mesh.update()
    ob=bpy.data.objects.new(band["id"],mesh);bpy.context.collection.objects.link(ob);mesh.materials.append(mat)
    uv=mesh.uv_layers.new(name="TGG Trim UV")
    lo,hi=band["uv_min"],band["uv_max"]
    for j,pair in enumerate([(lo[0],lo[1]),(hi[0],lo[1]),(hi[0],hi[1]),(lo[0],hi[1])]):uv.data[j].uv=pair
    text_at(band["id"].upper().replace("-"," "),1.75,z+.02,.14)
    text_at("R %.2f  /  M %d"%(band["roughness"],band["metallic"]),1.75,z-.14,.11)
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,.04,.42));base=bpy.context.object;base.name="Display board";base.dimensions=(7.2,.22,8.0);base.data.materials.append(dark)
text_at("TGG / STUDIO 808", -3.3,4.06,.30)
text_at("ORIGINAL ARCHITECTURAL TRIM ATLAS   /   PBR 01",-3.3,3.79,.14)
scene=bpy.context.scene
scene.render.engine="CYCLES";scene.cycles.samples=32;scene.cycles.use_denoising=False
scene.world.color=(.14,.14,.14)
def point(obj,target):obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()
for name,pos,power,size in [("Key",(-4,-5,7),850,5),("Fill",(4,-4,1),550,4)]:
    d=bpy.data.lights.new(name,"AREA");d.energy=power;d.shape="DISK";d.size=size;ob=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(ob);ob.location=pos;point(ob,(0,0,.5))
bpy.ops.object.camera_add(location=(0,-14,.55));cam=bpy.context.object;point(cam,(0,0,.55));cam.data.type="ORTHO";cam.data.ortho_scale=8.55;scene.camera=cam
scene.render.resolution_x=800;scene.render.resolution_y=900;scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG";scene.render.filepath=str(root/"TGG_Studio808_Trim_Preview.png")
scene.view_settings.view_transform="AgX"
bpy.ops.file.pack_all()
assert len([o for o in bpy.data.objects if o.type=="MESH" and o.data.materials and o.data.materials[0]==mat])==8
assert all(im.packed_file for im in bpy.data.images if im.name in ("basecolor.png","normal.png","orm.png"))
bpy.ops.wm.save_as_mainfile(filepath=str(root/"TGG_Studio808_Trims.blend"))
print("Verified: 8 UV mapped trims, one shared PBR material, 3 packed maps",flush=True)
bpy.ops.render.render(write_still=True)
