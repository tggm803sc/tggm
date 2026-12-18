import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3,Matrix4,Vector3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import {
  buildChesterSidewalkLife,CHESTER_PARKED_CARS,CHESTER_SIDEWALK_WALKERS,sampleChesterWalker,
  CHESTER_YARD_PLAY,sampleChesterDog,sampleChesterYardPlay,
} from '../src/world/game/chester-sidewalk-life.js';
import { HOUSES,STREETS,chesterResidentialLot } from '../src/world/life/neighborhood.js';

test('each ambient walker stays on one actual sidewalk segment throughout a whole lap',()=>{
  const setting={mobile:true,quality:'low'};
  const {root}=buildNeighbourhood({settings:setting});
  root.updateMatrixWorld(true);
  const mesh=root.getObjectByName('chester-cut-sidewalks');
  assert.ok(mesh?.isInstancedMesh);
  const m=new Matrix4();mesh.geometry.computeBoundingBox();
  const bounds=Array.from({length:mesh.count},(_,i)=>{
    mesh.getMatrixAt(i,m);
    return mesh.geometry.boundingBox.clone().applyMatrix4(m.premultiply(mesh.matrixWorld));
  });
  const main=STREETS.find(r=>r.id==='main'),south=main.from.z+main.width/2,north=main.from.z-main.width/2;
  const roadBounds=STREETS.map(s=>({
    minX:Math.min(s.from.x,s.to.x)-(s.from.x===s.to.x?s.width/2:0),
    maxX:Math.max(s.from.x,s.to.x)+(s.from.x===s.to.x?s.width/2:0),
    minZ:Math.min(s.from.z,s.to.z)-(s.from.z===s.to.z?s.width/2:0),
    maxZ:Math.max(s.from.z,s.to.z)+(s.from.z===s.to.z?s.width/2:0),
  }));
  const names=new Set();
  for(const w of CHESTER_SIDEWALK_WALKERS){
    names.add(w.id);
    const compatible=bounds.find(b=>[w.from,w.to].every(p=>p.x>=b.min.x+.2 && p.x<=b.max.x-.2 &&
      p.z>=b.min.z+.22 && p.z<=b.max.z-.22));
    assert.ok(compatible,w.label+' has continuous authored concrete');
    let prior=null;
    const states=new Set();
    for(let i=0;i<240;i++){
      const p=sampleChesterWalker(w,i*.25);
      assert.ok(compatible.containsPoint(new Vector3(p.x,.06,p.z)));
      assert.ok(p.z<north-.5||p.z>south+.5,'keep traffic shoulders clear');
      assert.ok(roadBounds.every(b=>p.x<b.minX-.25||p.x>b.maxX+.25||p.z<b.minZ-.25||p.z>b.maxZ+.25));
      assert.ok(w.sidewalk!=='main-north'||Math.abs(p.x)>17,'no family curb cut or garage approach');
      if(prior)assert.ok(Math.hypot(p.x-prior.x,p.z-prior.z)<Math.max(.43,w.speed*.30),'authored walk or jog pace, no teleport');
      states.add(p.turning?'turn':'walk');prior=p;
    }
    assert.deepEqual([...states].sort(),['turn','walk']);
  }
  assert.equal(names.size,CHESTER_SIDEWALK_WALKERS.length);
});

test('parking fits the curb-separated stripes or driveway and never occupies Main',()=>{
  const fixture=buildChesterSidewalkLife({settings:{quality:'high'}});
  const bays=fixture.parkedRoot.children;
  assert.equal(bays.length,CHESTER_PARKED_CARS.length);
  fixture.root.updateMatrixWorld(true);
  let fullDraws=0;
  for(const [i,car] of CHESTER_PARKED_CARS.entries()){
    const body=bays[i];
    body.traverse(obj=>{if(obj.isMesh)fullDraws++});
    const b=new Box3().setFromObject(body);
    assert.equal(body.name,car.id);
    assert.equal(body.userData.ambientParking.interactive,false);
    assert.equal(body.userData.chesterFleetLampState.night,false,'parked lenses remain off');
    for(const k of ['x','z'])assert.ok(Math.abs(b.getCenter(new Vector3())[k]-car[k])<.16);
    assert.ok(b.max.z<7.18||b.min.z>16.82);
    if(i<2){
      assert.ok(b.min.x>=10.48 && b.max.x<=20.24);
      assert.ok(b.min.z>=27.1 && b.max.z<31.58,'parking access stays open');
    }else{
      const row=HOUSES.find(h=>car.label.startsWith(h.label));
      const {drive}=chesterResidentialLot(row);
      assert.ok(b.min.x>=drive.x-drive.width/2 && b.max.x<=drive.x+drive.width/2);
      assert.ok(b.min.z>=drive.minZ && b.max.z<=drive.maxZ);
    }
  }
  assert.ok(fullDraws<58);
});

test('Mobile Low walks at 15 Hz in seven instanced draws, with static distinct parked cars',()=>{
  const first=buildChesterSidewalkLife({settings:{mobile:true}}),second=buildChesterSidewalkLife({settings:{quality:'low'}});
  assert.equal(first.walkers.length,5);
  assert.equal(first.parkedCars.length,2);
  const walk=first.root.getObjectByName('chester-sidewalk-ambient-walkers');
  const bodies=walk.children;
  assert.equal(bodies.length,7);
  assert.ok(bodies.every(mesh=>mesh.isInstancedMesh));
  assert.ok(new Set(bodies[0].instanceColor.array).size>10,'five visually distinct tops');
  const original=bodies[0].instanceMatrix.array.slice();
  const parked=first.parkedRoot.children.map(g=>g.position.toArray());
  const before=first.snapshot();
  for(let i=0;i<120;i++){first.update(1/60);second.update(1/60);}
  const after=first.snapshot();
  assert.ok(after.updates>=29 && after.updates<=32);
  assert.deepEqual(after,second.snapshot(),'reproducible animation');
  assert.notDeepEqual(bodies[0].instanceMatrix.array,original);
  assert.ok(after.walkers.every((w,i)=>Math.hypot(w.x-before.walkers[i].x,w.z-before.walkers[i].z)>.11));
  assert.deepEqual(first.parkedRoot.children.map(g=>g.position.toArray()),parked);
  assert.ok(bodies.reduce((n,m)=>n+m.geometry.index.count*m.count/3,0)<19000);
  first.update(-19);first.update(NaN);
  assert.deepEqual(first.snapshot(),after);
});


test('leashed dogs stay together with their adults and within real, continuous pavement',()=>{
  const fixture=buildNeighbourhood({settings:{quality:'high'}});
  const walk=fixture.root.getObjectByName('chester-cut-sidewalks');
  const m=new Matrix4();fixture.root.updateMatrixWorld(true);walk.geometry.computeBoundingBox();
  const bounds=Array.from({length:walk.count},(_,i)=>{
    walk.getMatrixAt(i,m);
    return walk.geometry.boundingBox.clone().applyMatrix4(m.premultiply(walk.matrixWorld));
  });
  const people=CHESTER_SIDEWALK_WALKERS.filter(w=>/walker-(rowan|pierre)$/.test(w.id));
  assert.equal(people.length,2);
  const life=fixture.sidewalkLife;
  for(const who of people)for(let i=0;i<210;i++){
    const a=sampleChesterWalker(who,i*.16),d=sampleChesterDog(who,i*.16);
    assert.ok(Math.hypot(a.x-d.x,a.z-d.z)<.67);
    assert.ok(bounds.some(b=>d.x>=b.min.x+.56&&d.x<=b.max.x-.56&&d.z>=b.min.z+.45&&d.z<=b.max.z-.45),who.id+' dog clearance');
  }
  const before=life.snapshot();
  const first=life.root.getObjectByName('chester-sidewalk-dog-rowan-dog');
  const leash=life.root.getObjectByName('chester-sidewalk-dog-rowan-dog-leash');
  assert.equal(first.children.length,8);assert.ok(leash.isLine);
  const joints=leash.geometry.attributes.position.array.slice();
  for(let i=0;i<90;i++)life.update(1/60);
  assert.notDeepEqual(before.dogs,life.snapshot().dogs);
  assert.notDeepEqual(joints,leash.geometry.attributes.position.array);
});

test('children and ball animate inside two front lawns, with driveway and solid clearance',()=>{
  const {sidewalkLife:life,colliders}=buildNeighbourhood({settings:{quality:'high'}});
  const mobile=buildChesterSidewalkLife({settings:{mobile:true}});
  assert.equal(life.snapshot().yardPlay.length,2);assert.equal(mobile.snapshot().yardPlay.length,1);
  for(const patch of CHESTER_YARD_PLAY){
    const {front,lot,drive}=chesterResidentialLot(HOUSES.find(r=>r.id===patch.house));
    let first=null;
    for(let i=0;i<200;i++){
      const f=sampleChesterYardPlay(patch,i*.17);
      for(const p of [f.ball,...f.kids]){
        assert.ok(p.x>lot.minX+.31&&p.x<lot.maxX-.31);
        assert.ok(p.z>front+1.35&&p.z<lot.maxZ-1.7);
        assert.ok(Math.abs(p.x-drive.x)>drive.width*.5+.65);
        assert.ok(colliders.every(c=>c.minX===undefined||p.x+.34<=c.minX||p.x-.34>=c.maxX||p.z+.34<=c.minZ||p.z-.34>=c.maxZ),patch.id+' avoids static obstacles');
      }
      assert.ok(Math.hypot(f.kids[0].x-f.kids[1].x,f.kids[0].z-f.kids[1].z)>2.20);
      assert.ok(f.kids.every(k=>Math.hypot(k.x-f.ball.x,k.z-f.ball.z)>.43));
      if(i===0)first=f;
      if(i===13)assert.notDeepEqual(f,first);
    }
  }
});
