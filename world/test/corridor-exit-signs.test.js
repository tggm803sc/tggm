import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Matrix4 } from 'three';
import { buildCorridor, CORRIDOR_LANDMARKS } from '../src/world/game/corridor-scene.js';

test('a driver sees one advance sign followed by one shoulder-mounted Exit 78 marker',()=>{
  const {root, grounds}=buildCorridor();
  root.updateMatrixWorld(true);
  const signs=[];
  root.traverse(node=>{if(/^EXIT 78/.test(node.userData.tggSignText||''))signs.push(node);});
  assert.equal(signs.length,2);
  const notice=root.getObjectByName('chester-exit-78-advance');
  const exit=root.getObjectByName('chester-exit-78-exit');
  assert.ok(notice && exit);
  assert.match(notice.userData.tggSignText,/^EXIT 78 AHEAD/);
  assert.equal(exit.userData.tggSignText,'EXIT 78\nChester · SC-9');
  assert.equal(exit.position.z,CORRIDOR_LANDMARKS.exit84.z);
  assert.ok(notice.position.z-exit.position.z>=50,'advance sign encountered first when driving south');
  assert.match(CORRIDOR_LANDMARKS.exit84.label,/^Exit 78/);
  // Check the last 24m of readable approach ahead of the board. A canopy
  // in this band masked the right-hand half of the first browser capture.
  const crowns=root.getObjectByName('i77-verge-crowns');
  assert.ok(crowns);
  const placement=new Matrix4();
  for(let i=0;i<crowns.count;i++){
    crowns.getMatrixAt(i,placement);
    const [x,,z]=placement.elements.slice(12,15);
    assert.ok(!(x>32&&x<45&&z>notice.position.z&&z<notice.position.z+24),
      'verge crown must not obscure the advance notice');
  }
  const drivableShoulder=grounds.find(surface=>surface.tag==='i77-south').maxX;
  for (const sign of signs) {
    const panelBox=new Box3().setFromObject(sign);
    assert.ok(panelBox.min.x>drivableShoulder,'panel does not hang across traveled shoulder');
    for (const side of ['west','east']) {
      const post=root.getObjectByName(sign.name+'-post-'+side);
      assert.ok(post,side+' support missing');
      const postBox=new Box3().setFromObject(post);
      assert.ok(postBox.min.x>drivableShoulder,'post is outside the drivable shoulder');
      assert.ok(postBox.max.y>panelBox.min.y,'support reaches the panel');
    }
  }
});
