import * as THREE from 'three';
import { buildVehicle } from '../../src/world/game/vehicle-factory.js';
import { PAINT_VEHICLE,paintDraft,applyPaintDraft,PAINT_VIEWS } from './paint-reflection-domain.js';

const VIEW_POSITIONS={
  'front-quarter':[3.7,1.95,4.1],
  'side':[5.0,1.75,.1],
  'rear-quarter':[-3.85,1.95,-4.15],
};
const LIGHTS={
  studio:{background:'#1e2228',floor:'#222832',key:'#fff4dd',ambient:'#c2d4ee',power:3.25,panels:[
    [0,5,1,6,.12,2,'#ffffff',5.5],[0,2.6,-4,7,1.2,.1,'#e4eeff',3.5],
    [4.4,2,0,.1,2,5,'#ffffff',4],[-4.5,2,0,.1,1.25,6,'#eab76f',2.6]]},
  daylight:{background:'#647f9b',floor:'#777e82',key:'#ffc68b',ambient:'#b5d5ff',power:3.9,panels:[
    [0,5,0,11,.12,11,'#b9d7ff',2.4],[-4,5,4,3,.1,3,'#fff0ba',6.5],
    [0,1,-5,11,1.5,.1,'#b4d5e6',1.4],[5,1.5,0,.1,2,8,'#eacb9d',1.8]]},
  night:{background:'#141b32',floor:'#252c43',key:'#6bbaff',ambient:'#a0b3e3',power:2.8,panels:[
    [0,4.7,0,5,.12,1.4,'#729dff',3.8],[4.1,1.4,0,.1,.75,5,'#39c9ec',5.5],
    [-4,2.1,0,.1,.4,6,'#df4b6b',4.2],[0,2,-4,6,.65,.1,'#ffcb68',3.5]]},
};
function panelProbe(renderer,settings){
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(settings.background);
  const group=new THREE.Group();scene.add(group);
  for(const [x,y,z,w,h,d,hex,power] of settings.panels){
    const material=new THREE.MeshBasicMaterial({color:new THREE.Color(hex).multiplyScalar(power),toneMapped:false});
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z);group.add(mesh);
  }
  const generator=new THREE.PMREMGenerator(renderer);
  const target=generator.fromScene(scene,.035,.1,24);
  group.traverse(mesh=>{if(mesh.isMesh){mesh.geometry.dispose();mesh.material.dispose();}});
  generator.dispose();return target;
}
export function createPaintPreview(container){
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(1.6,window.devicePixelRatio||1));
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-label','Three-dimensional Meridian Horizon material preview');
  container.replaceChildren(renderer.domElement);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(39,1,.08,55);
  const car=buildVehicle(PAINT_VEHICLE);
  scene.add(car);car.traverse(obj=>{if(obj.isMesh){obj.castShadow=true;obj.receiveShadow=true;}});
  const paint=car.userData.paint;
  const floorMat=new THREE.MeshStandardMaterial({color:'#373b40',roughness:.68,metalness:.18});
  const floor=new THREE.Mesh(new THREE.CircleGeometry(34,64),floorMat);floor.rotation.x=-Math.PI/2;floor.position.y=-.025;floor.receiveShadow=true;scene.add(floor);
  const key=new THREE.DirectionalLight(0xfff4dd,3.25);key.position.set(4,7,5);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-5;key.shadow.camera.right=5;
  key.shadow.camera.top=5;key.shadow.camera.bottom=-5;key.shadow.bias=-.0004;scene.add(key);
  const ambient=new THREE.HemisphereLight(0xc2d4ee,0x35313a,1.3);scene.add(ambient);
  const fill=new THREE.DirectionalLight(0xd8e7ff,1.3);fill.position.set(-5,2,-4);scene.add(fill);
  let environment=null,light=null,view='front-quarter',values=paintDraft(),disposed=false,draws=0;
  function setLight(id){
    if(light===id)return;
    light=id;const rig=LIGHTS[id];environment?.dispose();environment=panelProbe(renderer,rig);
    scene.environment=environment.texture;scene.background=new THREE.Color(rig.background);
    floorMat.color.set(rig.floor);key.color.set(rig.key);key.intensity=rig.power;ambient.color.set(rig.ambient);
  }
  function frame(){
    if(disposed)return null;
    const width=Math.max(240,container.clientWidth),height=Math.max(210,Math.round(width*.57));
    renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
    camera.position.set(...VIEW_POSITIONS[view]);camera.lookAt(0,.73,.03);
    renderer.render(scene,camera);draws++;
    return snapshot();
  }
  function snapshot(){
    const meshCount=(()=>{let n=0;car.traverse(o=>{if(o.isMesh&&o.material===paint)n++;});return n;})();
    return {vehicle:car.userData.vehicleId,meshName:car.name,paintMeshes:meshCount,physicalPaint:paint.isMeshPhysicalMaterial,
      color:'#'+paint.color.getHexString(),metalness:paint.metalness,roughness:paint.roughness,
      clearcoat:paint.clearcoat,clearcoatRoughness:paint.clearcoatRoughness,envMapIntensity:paint.envMapIntensity,
      light,view,hasEnvironment:!!scene.environment,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,frames:draws};
  }
  const onResize=new ResizeObserver(()=>frame());onResize.observe(container);
  function apply(input){values=applyPaintDraft(paint,input);setLight(values.light);return frame();}
  function setView(id){if(PAINT_VIEWS.includes(id))view=id;return frame();}
  apply(values);
  return {apply,setView,snapshot,dispose(){
    if(disposed)return;disposed=true;onResize.disconnect();environment?.dispose();floor.geometry.dispose();floorMat.dispose();
    key.shadow.map?.dispose();renderer.dispose();renderer.domElement.remove();
  }};
}
