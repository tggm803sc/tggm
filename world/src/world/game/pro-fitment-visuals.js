import * as THREE from 'three';
import { PRO_FINISHES, PRO_NITROUS, PRO_SPRINGS } from '../pro-tuning.js';

function paintFinish(mesh,finish) {
  const old=mesh.userData.paint;
  if(!old?.color)return;
  if(!mesh.userData.proStockPaint) {
    if(!finish)return;
    // Preserve the builder's textures/UVs and all references to shared paint.
    // The old paint object is detached after replacement, not retained as GPU state.
    const physical=old.isMeshPhysicalMaterial?old:new THREE.MeshPhysicalMaterial();
    if(physical!==old){
      THREE.MeshStandardMaterial.prototype.copy.call(physical,old);
      physical.defines={STANDARD:'',PHYSICAL:''};
      mesh.traverse(node=>{
        if(Array.isArray(node.material))node.material=node.material.map(mat=>mat===old?physical:mat);
        else if(node.material===old)node.material=physical;
      });
      old.dispose();
      mesh.userData.paint=physical;
    }
    mesh.userData.proStockPaint={metalness:physical.metalness,roughness:physical.roughness,clearcoat:physical.clearcoat,
      clearcoatRoughness:physical.clearcoatRoughness,iridescence:physical.iridescence};
  }
  const material=mesh.userData.paint,stock=mesh.userData.proStockPaint;
  material.setValues(stock);
  if(finish)material.setValues({color:finish.color,metalness:finish.metalness,roughness:finish.roughness,
    clearcoat:finish.coat,clearcoatRoughness:Math.max(.12,finish.roughness*.67),iridescence:finish.pearl||0});
  material.needsUpdate=true;
}

export function applyProFitmentVisual(mesh,tune,config) {
  const rig=mesh?.userData?.motionRig;
  if(!mesh?.userData?.paint)return;
  const finish=PRO_FINISHES[tune?.finish];
  paintFinish(mesh,finish);
  const prior=mesh.userData.proFx;
  if(prior){ prior.root.removeFromParent(); prior.root.traverse(node=>{node.geometry?.dispose();node.material?.dispose();}); }
  mesh.userData.proFx=null;
  if(rig){
    const suspension=PRO_SPRINGS[tune?.spring]||PRO_SPRINGS.stock;
    rig.proFitment={camber:tune?.camber||0,rideDrop:Math.min(.05,suspension.drop+(tune?.rideDrop||0)/1000),rate:suspension.rate};
    mesh.userData.motionState?.apply(rig);
  }
  const shot=PRO_NITROUS[tune?.nitrous];
  if(!finish?.neon&&!shot)return;
  const {width,length,height}=config.dimensions;
  const root=new THREE.Group();root.name='tgg-pro-fitment-fx';(rig?.body||mesh).add(root);
  const add=(geometry,material,x,y,z)=>{
    const effect=new THREE.Mesh(geometry,material);effect.position.set(x,y,z);root.add(effect);return effect;
  };
  if(finish?.neon){
    const mat=new THREE.MeshBasicMaterial({color:finish.neon,transparent:true,opacity:.30,depthWrite:false,
      toneMapped:false,blending:THREE.AdditiveBlending});
    const pool=add(new THREE.PlaneGeometry(width*1.10,length*.69),mat,0,.055,-.1);
    pool.rotation.x=-Math.PI/2;pool.name='signal-jade-underglow';
  }
  const flames=[],purges=[];
  if(shot)for(const side of [-1,1]){
    const gradient=new THREE.MeshBasicMaterial({color:shot.color,transparent:true,opacity:.88,
      toneMapped:false,depthWrite:false,blending:THREE.AdditiveBlending});
    const plume=add(new THREE.ConeGeometry(.09,.58,9),gradient,side*width*.29,.31,-length*.5-.24);
    plume.rotation.x=-Math.PI/2;plume.visible=false;plume.name='nitrous-exhaust-'+side;flames.push(plume);
    const vapor=add(new THREE.SphereGeometry(.22,8,5),gradient.clone(),side*width*.37,height*.65,length*.28);
    vapor.visible=false;vapor.name='nitrous-purge-'+side;purges.push(vapor);
  }
  mesh.userData.proFx={root,flames,purges};
}

export function showProNitrousFx(mesh,state,time=0,reducedMotion=false) {
  const fx=mesh?.userData?.proFx;
  if(!fx)return;
  for(const flame of fx.flames){
    flame.visible=!!state?.boosting;
    const flicker=reducedMotion?1:.92+.17*Math.sin(time*29+flame.position.x*7);
    flame.scale.set(.92,flicker,.92);
  }
  for(const vapor of fx.purges){
    vapor.visible=(state?.puff||0)>0;
    const phase=Math.max(0,1-(state?.puff||0)/.28);
    vapor.scale.set(.65+phase,1+phase,1);
    vapor.material.opacity=.58*(1-phase);
  }
}
