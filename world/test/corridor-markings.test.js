import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { buildCorridor, corridorMarkings } from '../src/world/game/corridor-scene.js';
import { clipCorridorPaintOutsideX, CORRIDOR_WHITE, CORRIDOR_YELLOW } from '../src/world/game/corridor-markings.js';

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

// Both approaches point into/out of the carriageway. The same corner boundary
// applies when the authored direction of an edge is reversed.
test('offset service paint clips its complete rectangle in both directions', () => {
  const mouth = { x: 31.6, z: 454, w: 0.22, d: 12, rotation: -Math.PI / 4 };
  const forward = clipCorridorPaintOutsideX(mouth, 31.6);
  const reverse = clipCorridorPaintOutsideX({ ...mouth, rotation: mouth.rotation + Math.PI }, 31.6);
  assert.ok(forward.d > 0 && forward.d < mouth.d);
  assert.ok(Math.abs(forward.d - reverse.d) < 1e-9);
  assert.ok(Math.abs(forward.x - reverse.x) < 1e-9);
  assert.ok(Math.abs(forward.z - reverse.z) < 1e-9);
  const leftCorner = forward.x - Math.abs(Math.sin(forward.rotation)) * forward.d / 2
    - Math.abs(Math.cos(forward.rotation)) * forward.w / 2;
  assert.ok(Math.abs(leftCorner - 31.6) < 1e-9);

  assert.equal(clipCorridorPaintOutsideX({ ...mouth, x: 31.65, rotation: 0 }, 31.6), null);
  assert.equal(clipCorridorPaintOutsideX({ ...mouth, x: 22 }, 31.6), null);
  const offRoad = { ...mouth, x: 40 };
  assert.equal(clipCorridorPaintOutsideX(offRoad, 31.6), offRoad);
});

test('rendered Richburg southbound entry and return stripes stop outside the carriageway', () => {
  const { root } = buildCorridor();
  root.updateMatrixWorld(true);
  const vertex = new Vector3();
  const vertices = { entry: 0, rejoin: 0 };
  root.traverse(mesh => {
    if (!mesh.isMesh || !['f1ecdd', 'eab952'].includes(mesh.material?.color?.getHexString())) return;
    const points = mesh.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i += 1) {
      vertex.fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld);
      // This is the top face of the authored 15 mm service stripe (y=.092),
      // not the lower parking paint, nor the higher main lane markings.
      if (Math.abs(vertex.y - 0.0995) > 0.00002 || vertex.x < 18.4) continue;
      const mouth = vertex.z >= 415 && vertex.z <= 456 ? 'entry'
        : vertex.z >= 225 && vertex.z <= 267 ? 'rejoin' : null;
      if (!mouth) continue;
      vertices[mouth] += 1;
      assert.ok(vertex.x >= 31.6 - 0.0001,
        `Richburg ${mouth} stripe enters the southbound carriageway at ${vertex.x}, ${vertex.z}`);
    }
  });
  assert.ok(vertices.entry > 0 && vertices.rejoin > 0, 'both approaches retain visible service stripes');
});
