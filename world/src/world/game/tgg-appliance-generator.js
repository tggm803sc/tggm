import * as THREE from 'three';
import { box, material } from './meshes.js';

export const APPLIANCE_FINISHES = Object.freeze({ steel: 0xadb7bf, ivory: 0xe5decf, graphite:0x38424a });

/** Generate a grounded, forward-facing original model in TGG world meters.
 * The dimensions include the handle, so the placed mesh fits its collider. */
export function generateTggFridge({ w=.5, d=.5, h=.88, finish='steel', split=false } = {}) {
  if (![w,d,h].every(Number.isFinite) || w<.4 || w>1.2 || d<.35 || d>.95 || h<.55 || h>2.3 ||
      !Object.hasOwn(APPLIANCE_FINISHES, finish) || typeof split !== 'boolean') return null;
  const result=new THREE.Group();
  result.name='tgg-generated-fridge';
  result.userData={ generator:'tgg-asset-lab-v1', meters:{w,d,h}, finish, split };
  const shell=material(APPLIANCE_FINISHES[finish],{roughness:.36,metalness:finish==='steel'?.6:.14});
  const trim=material('#242c35',{roughness:.62});
  const grip=material('#697783',{roughness:.29,metalness:.72});
  const badge=material('#667d85',{roughness:.54,emissive:'#26343c',emissiveIntensity:.2});
  const part=(name,w,h,d,mat,x,y,z)=>{
    const mesh=box(w,h,d,mat,[x,y,z]);mesh.name=name;result.add(mesh);
  };
  const toe=.065, bodyDepth=d-.065;
  part('leveling-base',w*.86,toe,d*.82,trim,0,toe/2,-.01);
  part('cabinet',w,h-toe,bodyDepth,shell,0,(h+toe)/2,-.0325);
  part('toe-vent',w*.82,.026,.013,trim,0,.086,d/2-.052);
  const bottom=toe+.028, top=h-.018;
  const doors=split?[[bottom,h*.68-.009],[h*.68+.009,top]]:[[bottom,top]];
  for(const [i,[lo,hi]] of doors.entries()) {
    part('door-gasket-'+i,w*.985,hi-lo,.021,trim,0,(hi+lo)/2,d/2-.052);
    part('door-'+i,w*.965,hi-lo-.014,.026,shell,0,(hi+lo)/2,d/2-.033);
    part('pull-'+i,.027,(hi-lo)*.37,.025,grip,w*.33,(hi+lo)/2,d/2-.013);
  }
  part('status-badge',.055,.025,.007,badge,-w*.29,h-.075,d/2-.014);
  return result;
}
