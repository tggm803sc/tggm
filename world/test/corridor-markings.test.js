import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { buildCorridor, corridorMarkings } from '../src/world/game/corridor-scene.js';
import { CORRIDOR_WHITE, CORRIDOR_YELLOW } from '../src/world/game/corridor-markings.js';

const stripes = corridorMarkings();
const laneXs = kind => [...new Set(stripes.filter(mark => mark.kind===kind).map(p=>p.from.x))].map(n=>Number(n.toFixed(2)));
test('same-direction white dashes are at true traffic-lane midpoints in both carriageways',()=>{
  assert.deepEqual(laneXs('i77-north-lane-dash'),[4.6,8.6]);
  assert.deepEqual(laneXs('i77-south-lane-dash'),[23.4,27.4]);
  for (const mark of stripes.filter(s=>s.kind.endsWith('-lane-dash'))) {
    assert.equal(mark.color,CORRIDOR_WHITE);
    assert.ok(Math.abs(mark.to.z-mark.from.z-3)<.00001);
  }
  assert.equal(stripes.find(mark=>mark.kind==='i77-south-edge-yellow').color,CORRIDOR_YELLOW);
  assert.equal(stripes.find(mark=>mark.kind==='i77-north-edge-white').color,CORRIDOR_WHITE);
  assert.equal(stripes.find(mark=>mark.kind==='sc9-two-way-centre').color,CORRIDOR_YELLOW);
});
test('every approach and through-lane stripe lies on a rendered asphalt deck',()=>{
  const world=buildCorridor();
  const asphalt=[];
  world.root.updateMatrixWorld(true);
  world.root.traverse(node=>{
    if(node.isMesh && node.geometry.type==='BoxGeometry' && world.roads.includes(node.material)) asphalt.push(node);
  });
  const inside = (x,z)=>asphalt.some(deck=>{
    const local=deck.worldToLocal(new Vector3(x,deck.position.y,z));
    return Math.abs(local.x)<=deck.geometry.parameters.width/2+.001 &&
      Math.abs(local.z)<=deck.geometry.parameters.depth/2+.001;
  });
  for (const {kind,from,to,width} of stripes) {
    const dx=to.x-from.x,dz=to.z-from.z,len=Math.hypot(dx,dz);
    for(let i=0;i<=Math.ceil(len);i++){
      const t=i/Math.ceil(len);
      for(const side of [-1,1]){
        const x=from.x+dx*t+side*dz/len*width/2;
        const z=from.z+dz*t-side*dx/len*width/2;
        assert.ok(inside(x,z),`${kind} at ${x.toFixed(2)},${z.toFixed(2)} must be on asphalt`);
      }
    }
  }
});
test('exit paint stays out of live lane axes and leaves the signed service openings',()=>{
  const southAxis=[21.4,25.4,29.4];
  for (const m of stripes.filter(s=>s.kind.startsWith('exit-shared-'))) {
    assert.ok(Math.max(m.from.x,m.to.x)<southAxis[0]-.25,`${m.kind} reaches a travel lane`);
  }
  for (const [name,sample] of [['i77-north-edge-white',241],['i77-north-edge-white',457],['i77-south-edge-white',454]]){
    assert.ok(!stripes.some(s=>s.kind===name && s.from.z<sample && s.to.z>sample),'continuous shoulder line must open for access roads');
    assert.ok(stripes.some(s=>s.kind===name+'-opening'&&Math.abs(s.from.z-sample)<4));
  }
});
