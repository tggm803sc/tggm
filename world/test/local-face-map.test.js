import assert from 'node:assert/strict';
import test from 'node:test';
import { FACE_RIG_CONTROLS } from '../src/world/avatar-config.js';
import { scanFaceRig, SCAN_RIG_KEYS } from '../src/world/avatar/local-face-map.js';

function synthetic() {
 const rows = Array.from({ length:468 },()=>({x:.5,y:.5}));
 const pts = {10:[.5,.24],152:[.5,.76],234:[.28,.5],454:[.72,.5],172:[.33,.62],397:[.67,.62],
  127:[.28,.35],356:[.72,.35],9:[.50,.34],149:[.41,.7],378:[.59,.70],17:[.5,.64],
  33:[.36,.43],133:[.44,.43],362:[.56,.43],263:[.64,.43],1:[.5,.54],168:[.5,.39],2:[.5,.55],
  98:[.46,.54],327:[.54,.54],193:[.48,.43],417:[.52,.43],49:[.453,.54],279:[.547,.54],97:[.483,.56],326:[.517,.56],
  61:[.43,.61],291:[.57,.61],0:[.5,.594],13:[.5,.61],14:[.5,.615]};
 for (const [id,[x,y]] of Object.entries(pts)) rows[id] = {x,y};
 return rows;
}
test('measured proportions map to bounded allowed sculpt sliders, not image data',()=>{
 const original = synthetic(), wide = synthetic();
 wide[172].x -= .035; wide[397].x += .035;
 const a = scanFaceRig([original],600,600).rig;
 const b = scanFaceRig([wide],600,600).rig;
 assert.deepEqual(Object.keys(a),SCAN_RIG_KEYS);
 assert.ok(b.jawWidth>a.jawWidth);
 assert.equal(b.noseWidth,a.noseWidth);
 for (const [key,v] of Object.entries(b)) assert.ok(v >= FACE_RIG_CONTROLS[key].min && v <= FACE_RIG_CONTROLS[key].max);
 assert.deepEqual(Object.keys(scanFaceRig([wide],600,600)),['rig']);
});
test('no face, multiple faces, head tilt, and unusable frames fail closed',()=>{
 assert.match(scanFaceRig([],600,600).reason,/exactly one/);
 assert.match(scanFaceRig([synthetic(),synthetic()],600,600).reason,/exactly one/);
 const tilt = synthetic(); tilt[362].y -= .10; tilt[263].y -= .10;
 assert.match(scanFaceRig([tilt],600,600).reason,/straight ahead/);
 assert.match(scanFaceRig([[{x:.1,y:.1}]],600,600).reason,/reliable/);
});
