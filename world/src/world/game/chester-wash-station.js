import * as THREE from 'three';

const RINSE_SECONDS=3.5;
const inBay=(p,b)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&
  Math.abs(p.x-b.x)<1.68&&Math.abs(p.z-b.z)<2.25&&Math.abs(p.speed??0)<.55;

export function makeChesterWashStation(root,entrance,{mobile=false}={}){
  if(!root||!entrance)return null;
  const bay={x:entrance.x,z:entrance.z+5.6};
  const spray=new THREE.InstancedMesh(new THREE.BoxGeometry(.02,.53,.02),
    new THREE.MeshBasicMaterial({color:'#acedff',transparent:true,opacity:.66,depthWrite:false}),mobile?12:22);
  spray.name='palmetto-wash-water-jets';spray.visible=false;spray.frustumCulled=false;
  root.add(spray);
  const transform=new THREE.Object3D();
  let age=0,completed=0,original=null,paint=null,touched=null;
  function releasePaint(){
    if(paint&&original!==null)paint.roughness=original;
    paint=null;original=null;touched=null;
  }
  function start(vehicle,mesh){
    if(age>0||!inBay(vehicle,bay))return false;
    releasePaint();
    const surface=mesh?.userData?.paint;
    if(surface?.isMeshStandardMaterial){paint=surface;original=surface.roughness;touched=mesh;}
    age=RINSE_SECONDS;
    spray.visible=true;
    return true;
  }
  function step(delta,{vehicle,mesh}={}){
    if(touched&&mesh&&mesh!==touched)releasePaint();
    if(age<=0)return;
    if(!inBay(vehicle,bay)){age=0;spray.visible=false;return;}
    const dt=Math.min(.12,Math.max(0,Number.isFinite(delta)?delta:0));
    age=Math.max(0,age-dt);
    if(age<.00001){age=0;spray.visible=false;completed++;
      if(paint)paint.roughness=Math.max(.18,original*.70);
      return;
    }
    const elapsed=RINSE_SECONDS-age;
    for(let i=0;i<spray.count;i++){
      const d=i/(spray.count-1);
      transform.position.set(bay.x+(d-.5)*4.9,2.72-(elapsed*5+i*.11)%2.35,bay.z-.92+elapsed*.54);
      transform.rotation.z=(d-.5)*.52;transform.updateMatrix();spray.setMatrixAt(i,transform.matrix);
    }
    spray.instanceMatrix.needsUpdate=true;
  }
  return {bay,start,step,isInBay:p=>inBay(p,bay),releasePaint,
    snapshot:()=>({remaining:age,completed,inBay:!!spray.visible})};
}
