"""Offline native look-development of the actual exported studio geometry.
Not a gameplay screenshot or an Unreal render. No external images or textures.
blender -b --python-exit-code 1 --python scripts/studio-808-blender-lookdev.py -- venue.glb out_dir
"""
import sys,pathlib,bpy,math
from mathutils import Vector
src,out=map(pathlib.Path,sys.argv[sys.argv.index('--')+1:]);out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(src))
scene=bpy.context.scene
def point(obj,target):obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def area(name,loc,target,power,color,size,shape='DISK'):
    data=bpy.data.lights.new(name,'AREA');data.energy=power;data.color=color;data.shape=shape;data.size=size
    o=bpy.data.objects.new(name,data);scene.collection.objects.link(o);o.location=loc;point(o,target)
    return o
# Physically based offline lighting; native engine still requires recreation.
area('Warm desk key',(1.7,3.5,4.4),(0,6.1,1.0),980,(1,.73,.46),4.0)
area('Soft operator fill',(-2.8,1.0,3.3),(0,6.0,1.5),330,(.82,.92,1),3.0)
area('Booth practical',(-9.5,6.2,3.1),(-9.4,6.0,1.2),260,(1,.62,.32),1.1)
area('Control wall accent',(2.8,7.8,4.5),(2.8,8.6,2.5),250,(1,.62,.32),1.4)
area('Teal overhead bounce',(-3,6.0,4.75),(-3,6.0,2),90,(.38,.95,.83),3.0)
area('Rack practical',(6.3,5.3,3.6),(6.5,7.4,1.4),120,(1,.66,.4),1.2)
for o in scene.objects:
 if o.type=='MESH' and 'booth-glass' in o.name.lower():
  for mat in o.data.materials:
   if mat and mat.use_nodes:
    for n in mat.node_tree.nodes:
     if n.type=='BSDF_PRINCIPLED':
      n.inputs['Alpha'].default_value=1;n.inputs['Transmission Weight'].default_value=.87;n.inputs['Roughness'].default_value=.12;n.inputs['IOR'].default_value=1.45
      n.inputs['Base Color'].default_value=(.77,.86,.81,1)
scene.world=bpy.data.worlds.new('Midnight ambient');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.085,.105,.13,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.35
cam_data=bpy.data.cameras.new('Studio 808 review camera');cam=bpy.data.objects.new('Studio 808 review camera',cam_data);scene.collection.objects.link(cam)
cam.location=(-4.2,-1.2,2.35);point(cam,(-2.1,6.45,1.80));cam_data.lens=23;scene.camera=cam
scene.render.engine='CYCLES';scene.cycles.samples=32;scene.cycles.use_denoising=False;scene.cycles.max_bounces=6
scene.render.resolution_x=1120;scene.render.resolution_y=630;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX';scene.view_settings.exposure=.45
scene.render.image_settings.file_format='PNG';scene.render.filepath=str(out/'Studio808-native-lookdev.png')
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(out/'Studio808-native-lookdev.blend'))
bpy.ops.render.render(write_still=True)
print('TGG_LOOKDEV_RENDER_COMPLETE',scene.render.filepath)
