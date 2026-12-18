import { BoxGeometry, Group, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { createCrowd } from './crowd-figures.js';

const patterns = {
  streetball: ['cheer','film','cheer','rhythm'],
  'car-meet': ['film','cheer','film','rhythm'],
  music: ['rhythm','film','rhythm','cheer'],
};
export function responsePose(type, phase, strength, reduced = false) {
  const t = reduced ? 0 : phase;
  const power = Math.max(0, Math.min(1, strength));
  const beat = Math.sin(t * (type === 'rhythm' ? 6 : 9));
  return {
    arm: power * (type === 'film' ? 1.06 : type === 'cheer' ? 1.9 + .24 * beat : .68 + .36 * beat),
    lift: reduced || type === 'film' ? 0 : Math.max(0, beat) * power * (type === 'cheer' ? .15 : .045),
    turn: reduced ? 0 : power * Math.sin(t * 3) * .1,
  };
}

/** Small, scene-owned spectator burst: shared instanced limbs/phones, no audio or second renderer. */
export function createResponsiveNpcCrowd({ root, x, z, forward = 0, kind, mobile = false, reduced = false, ground, dispose } = {}) {
  if (!root?.isObject3D || !Object.hasOwn(patterns,kind) || ![x,z,forward].every(Number.isFinite)) return null;
  const count = mobile ? 3 : 6;
  const group = new Group();
  group.name = 'responsive-npc-crowd-' + kind;
  const bodies = createCrowd({ count, seed: 212, coats: ['#334468','#664561','#35605a','#765957'] });
  bodies.addTo(group);
  bodies.setVisible(count);
  const arms = new InstancedMesh(new BoxGeometry(.085,.35,.085),new MeshStandardMaterial({color:'#657597',roughness:.9}),count*2);
  const phones = new InstancedMesh(new BoxGeometry(.088,.136,.03),new MeshStandardMaterial({color:'#b2defb',emissive:'#81bcf9',emissiveIntensity:.65}),count);
  group.add(arms,phones);
  arms.frustumCulled=phones.frustumCulled=false;
  root.add(group);
  const dummy=new Object3D();
  const side={x:Math.cos(forward),z:-Math.sin(forward)};
  const front={x:Math.sin(forward),z:Math.cos(forward)};
  const points=Array.from({length:count},(_,i)=>{
    const lateral=(i-(count-1)/2)*.78, depth=Math.abs(lateral)*.24;
    const px=x+side.x*lateral+front.x*depth, pz=z+side.z*lateral+front.z*depth;
    return {x:px,z:pz,y:ground?.(px,pz)??0};
  });
  let time=0, energy=0, alive=true, last=-1;
  function stamp(mesh,id,px,py,pz,yaw,rx,scale=1) {
    dummy.position.set(px,py,pz);
    dummy.rotation.set(rx,yaw,0,'YXZ');
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(id,dummy.matrix);
  }
  function render() {
    let raised=0;
    points.forEach((p,i)=>{
      const mode=patterns[kind][i%patterns[kind].length];
      const pose=responsePose(mode,time+i*.32,energy,reduced);
      const facing=forward+pose.turn;
      const dx=Math.cos(facing), dz=-Math.sin(facing), fx=Math.sin(facing), fz=Math.cos(facing);
      bodies.place(i,{x:p.x,z:p.z,heading:facing,lift:p.y+pose.lift});
      const y=p.y+pose.lift+1.30-.16*Math.cos(pose.arm);
      const along=.16*Math.sin(pose.arm);
      for(const hand of [0,1]) {
        const offset=hand===0?-.22:.22;
        stamp(arms,i*2+hand,p.x+dx*offset+fx*along,y,p.z+dz*offset+fz*along,facing,-pose.arm,energy>.03?1:0);
      }
      const recording=mode==='film'&&energy>.17;
      if(recording)raised++;
      stamp(phones,i,p.x+fx*.32,p.y+1.47,p.z+fz*.32,facing,0,recording?1:0);
    });
    bodies.flush();
    arms.instanceMatrix.needsUpdate=phones.instanceMatrix.needsUpdate=true;
    last=raised;
  }
  render();
  return {
    react(strength=1) { if(!alive||!Number.isFinite(strength))return; energy=Math.min(1,Math.max(energy,strength));render(); },
    update(delta=0) {
      if(!alive || energy<=0)return;
      const dt=Number.isFinite(delta)?Math.max(0,Math.min(.12,delta)):0;
      time+=dt;
      energy=Math.max(0,energy-dt*.36);
      render();
    },
    snapshot(){return {kind,count,raisedPhones:last,energy,draws:bodies.meshes.length+2};},
    dispose() {
      if(!alive)return;
      alive=false;group.removeFromParent();
      if(dispose)dispose(group);
      else group.traverse(mesh=>{mesh.geometry?.dispose();mesh.material?.dispose();mesh.dispose?.();});
    },
  };
}
