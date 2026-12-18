import bpy, math, os, json, struct, sys
from mathutils import Vector

out=os.path.abspath(sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else '.')
os.makedirs(out,exist_ok=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
parts=[]
def mat(name, rgba, rough, metal=0, light=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=rgba
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=rgba;p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    if light:
        p.inputs['Emission Color'].default_value=rgba;p.inputs['Emission Strength'].default_value=light
    return m
wood=mat('Muted walnut',(.22,.105,.047,1),.47)
steel=mat('Powder-coated steel',(.065,.071,.075,1),.5,.35)
dark=mat('Charcoal equipment',(.025,.032,.035,1),.53)
display=mat('Muted blue display',(.026,.084,.12,1),.41,0,.45)
key=mat('Ivory keycaps',(.72,.68,.57,1),.46)
trim=mat('Warm aluminum and speaker',(.44,.29,.11,1),.52,.2)
def box(name,xyz,size,m,bevel=.004,asset=True):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz)
    o=bpy.context.object;o.name=name;o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        b=o.modifiers.new('Soft manufactured edges','BEVEL');b.width=bevel;b.segments=1
        bpy.ops.object.modifier_apply(modifier=b.name)
        for p in o.data.polygons:p.use_smooth=False
    o.data.materials.append(m)
    if asset:parts.append(o)
    return o
def cylinder(name,xyz,r,depth,m,angle=0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=18,radius=r,depth=depth,location=xyz,rotation=(angle,0,0))
    o=bpy.context.object;o.name=name;o.data.materials.append(m);parts.append(o)
    for p in o.data.polygons:p.use_smooth=(len(p.vertices)==4)
    return o
# Desk 1.18 m by 0.56 m, top surface 0.75 m above floor.
box('Walnut desktop',(0,0,.727),(1.18,.56,.046),wood,.008)
box('Front edge band',(0,-.273,.727),(1.15,.017,.031),wood,.003)
for x in (-.548,.548):
    for y in (-.239,.239):
        box('Leg',(x,y,.349),(.033,.033,.698),steel,.003)
        box('Glide',(x,y,.013),(.043,.043,.026),dark,.002)
    box('Lower side brace',(x,0,.15),(.028,.47,.023),steel)
box('Back rail',(0,.235,.63),(1.09,.024,.033),steel)
box('Display base',(0,.161,.764),(.208,.13,.024),steel)
box('Display stem',(0,.192,.849),(.045,.034,.158),steel)
box('Display shell',(0,.194,.989),(.485,.060,.277),dark,.011)
box('Display glass',(0,.160,.989),(.449,.006,.239),display,.004)
for i,w in enumerate((.12,.105,.165,.075)):
    box('Abstract meters',(-.17+w/2,.155,1.052-.026*i),(w,.002,.007),trim,0)
for x in (-.425,.425):
    box('Speaker enclosure',(x,.165,.872),(.142,.148,.244),dark,.009)
    for z,r in ((.854,.047),(.945,.019)):
        cylinder('Speaker cone trim',(x,.087,z),r,.008,trim,math.pi/2)
        cylinder('Speaker cone',(x,.082,z),r*.71,.006,steel,math.pi/2)
box('MIDI controller',(0,-.131,.773),(.395,.151,.042),dark,.007)
for i in range(12):
    box('Keybed',(-.166+i*.030,-.151,.800),(.027,.091,.011),key,.002)
    if i%7 in (0,1,3,4,5):
        box('Raised black key',(-.152+i*.030,-.123,.811),(.014,.052,.012),dark,.0015)
box('Interface',(.343,-.085,.776),(.129,.091,.046),steel,.004)
for x in (.308,.341,.376):
    cylinder('Interface knob',(x,-.134,.781),.010,.010,trim,math.pi/2)
# Merge opaque parts by material for at most six primitives. Preserve origin on floor center.
groups={}
for o in parts: groups.setdefault(o.data.materials[0].name,[]).append(o)
models=[]
for name,objects in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    if len(objects)>1:bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active;o.name='2B Desk | '+name
    bpy.context.scene.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    models.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in models:o.select_set(True);o.data.calc_loop_triangles()
bpy.context.view_layer.objects.active=models[0]
triangles=sum(len(o.data.loop_triangles) for o in models)
gpath=os.path.join(out,'tgg-2b-recording-desk.glb')
bpy.ops.export_scene.gltf(filepath=gpath,export_format='GLB',use_selection=True,export_apply=True)
assert len(models)<=6 and triangles<=4500,(len(models),triangles)
with open(gpath,'rb') as f:
    magic,version,length=struct.unpack('<III',f.read(12)); block,kind=struct.unpack('<II',f.read(8))
    data=json.loads(f.read(block))
assert magic==0x46546C67 and version==2 and length==os.path.getsize(gpath)
assert len(data['meshes'])==len(models) and not data.get('images')
values=dict(asset='NEW-2B-DESK-01',units='meters',table=[1.18,.56,.75],triangles=triangles,
    material_groups=len(models),glb_bytes=length,embedded_textures=0,stage='visual prototype, not installed in game')
with open(os.path.join(out,'tgg-2b-recording-desk.json'),'w') as f:json.dump(values,f,indent=2);f.write('\n')
# Lighting and background are render-only, never exported with the model.
floor=mat('Stage gray',(.066,.082,.094,1),.8)
box('Render stage',(0,0,-.04),(200,200,.08),floor,0,False)
def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def area(name,xyz,target,power,color,size):
    bpy.ops.object.light_add(type='AREA',location=xyz)
    o=bpy.context.object;o.name=name;o.data.energy=power;o.data.color=color;o.data.shape='DISK';o.data.size=size;aim(o,target)
area('Soft amber key',(-2.2,-2.3,3.2),(0,0,.6),380,(1,.78,.56),2.5)
area('Cool window bounce',(1.7,.9,2.5),(0,0,.7),260,(.55,.74,1),1.8)
area('Front bounce',(-.3,-3.2,1.8),(0,0,.7),75,(.82,.91,1),2.3)
bpy.ops.object.camera_add(location=(1.72,-2.46,1.6))
cam=bpy.context.object;aim(cam,(0,0,.58));cam.data.type='ORTHO';cam.data.ortho_scale=1.88;scene.camera=cam
scene.render.engine='CYCLES';scene.cycles.samples=36;scene.cycles.use_denoising=False
scene.world.color=(.23,.25,.28)
scene.render.resolution_x=1120;scene.render.resolution_y=900;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.filepath=os.path.join(out,'tgg-2b-recording-desk-render.png')
bpy.ops.render.render(write_still=True)
print('TGG_ASSET',json.dumps(values))
