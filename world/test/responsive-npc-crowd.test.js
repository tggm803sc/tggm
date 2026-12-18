import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Matrix4 } from 'three';
import { createResponsiveNpcCrowd, responsePose } from '../src/world/game/responsive-npc-crowd.js';

test('reactions have separate silent gestures and respect reduced motion',()=>{
  const pose=responsePose('film',1,1);
  assert.equal(pose.lift,0);
  assert.notEqual(responsePose('rhythm',1,1).arm,responsePose('cheer',1,1).arm);
  assert.deepEqual(responsePose('rhythm',1,1,true),responsePose('rhythm',4,1,true));
});
test('mobile reactive crowd uses three figures and two extra batches, raises phones, settles and cleans up',()=>{
  for(const kind of ['streetball','car-meet','music']){
    const root=new Group();
    const c=createResponsiveNpcCrowd({root,x:10,z:10,kind,mobile:true,ground:()=>1});
    assert.equal(c.snapshot().count,3);
    assert.ok(c.snapshot().draws<=12);
    assert.equal(c.snapshot().raisedPhones,0);
    c.react();
    assert.ok(c.snapshot().raisedPhones>0);
    const phoneMesh=root.children[0].children.at(-1);
    const matrix=new Matrix4();
    phoneMesh.getMatrixAt(1,matrix);
    assert.ok(matrix.elements.every(Number.isFinite));
    for(let i=0;i<35;i++)c.update(.12);
    assert.equal(c.snapshot().raisedPhones,0);
    c.dispose();
    c.dispose();
    assert.equal(root.children.length,0);
  }
  assert.equal(createResponsiveNpcCrowd({root:new Group(),x:0,z:0,kind:'unknown'}),null);
});
