import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { DARK_DAYS_UNDERTOW_SPAN } from '../story/dark-days-drive.js';
import { RICHBURG_NORTH_SERVICE_WIDTH } from './corridor-service-layout.js';
import { readableSignMaterial } from './meshes.js';

/** Fictional, route-only dressing on top of an existing drivable open lane.
 * This mount does not change road decks, collision, traffic, or real signage.
 */
export function mountDarkDaysUndertow(root, {mobile=false}={}) {
  if(!root?.isObject3D)return null;
  const group=new Group();
  group.name='dark-days-fictional-undertow';
  group.userData.fictionalSet=true;
  const {x,fromZ,toZ}=DARK_DAYS_UNDERTOW_SPAN;
  const mid=(fromZ+toZ)/2,depth=toZ-fromZ;
  const side=RICHBURG_NORTH_SERVICE_WIDTH/2+.42;
  const cube=new BoxGeometry(1,1,1);
  const concrete=new MeshStandardMaterial({color:'#405052',roughness:.92});
  const coping=new MeshStandardMaterial({color:'#233438',roughness:.9});
  const stripe=new MeshStandardMaterial({color:'#566663',roughness:.82});
  const lamp=new MeshBasicMaterial({color:'#d8a65c'});
  const reflector=new MeshBasicMaterial({color:'#8fbeab'});
  const sign=readableSignMaterial('THE UNDERTOW\nFICTIONAL TGG ROUTE',{bg:'#273d3c'});
  function part(name,mat,px,py,pz,w,h,d){
    const mesh=new Mesh(cube,mat);
    mesh.name=name;
    mesh.position.set(px,py,pz);
    mesh.scale.set(w,h,d);
    group.add(mesh);
    return mesh;
  }
  for(const signum of [-1,1]){
    part('undertow-wall',concrete,x+signum*side,2.9,mid,.56,5.8,depth);
    part('undertow-base-trim',coping,x+signum*(side-.3),.38,mid,.12,.65,depth);
    part('undertow-lane-reflectors',reflector,x+signum*(side-.305),.96,mid,.027,.055,depth-.75);
  }
  part('undertow-covered-span',concrete,x,5.92,mid,side*2+.56,.36,depth);
  for(const z of [fromZ,toZ]){
    part('undertow-portal-beam',coping,x,5.68,z,side*2+.84,.56,1.03);
    for(const signum of [-1,1])
      part('undertow-portal-pier',stripe,x+signum*(side+.10),2.8,z,.76,5.6,1.14);
  }
  part('undertow-fictional-route-sign',[coping,coping,coping,coping,sign,sign],x,
    5.82,fromZ-.55,3.7,.52,.07);
  const lamps=mobile?4:7;
  for(let i=0;i<lamps;i++){
    const z=fromZ+2.9+i*(depth-5.8)/(lamps-1);
    part('undertow-ceiling-practical',lamp,x,5.713,z,1.83,.06,.20);
  }
  root.add(group);
  let removed=false;
  function dispose(){
    if(removed)return;
    removed=true;
    group.removeFromParent();
    cube.dispose();
    for(const mat of [concrete,coping,stripe,lamp,reflector,sign]){
      if(mat===sign)mat.map?.dispose();
      mat.dispose?.();
    }
  }
  return {group,dispose};
}
