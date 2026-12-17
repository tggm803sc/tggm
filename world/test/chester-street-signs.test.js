import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Quaternion, Vector3 } from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { auditSceneSigns } from '../src/world/reality/graphics-supervisor.js';
import { createCoverArtLayer } from '../src/world/game/act2-cover-art.js';
import { buildChesterStreetSigns,CHESTER_BILLBOARD_COPY,CHESTER_TRANSIT_COPY } from '../src/world/game/chester-street-signs.js';
const dom=installDom();
after(()=>dom.restore());

test('both sides of the blue stop display complete, non-mirrored type with mast behind both faces',()=>{
 const {root}=buildChesterStreetSigns();root.updateMatrixWorld(true);
 const west=root.getObjectByName('chester-sign-bus-stop'),east=root.getObjectByName('chester-sign-bus-stop-reverse');
 const main=new Vector3(-4,1.6,10.05), opposite=new Vector3(20,1.6,21);
 const normal=m=>new Vector3(0,0,1).applyQuaternion(m.getWorldQuaternion(new Quaternion()));
 assert.ok(normal(west).dot(main.sub(west.getWorldPosition(new Vector3())).normalize())>.6);
 assert.ok(normal(east).dot(opposite.sub(east.getWorldPosition(new Vector3())).normalize())>.5);
 const mast=new Box3().setFromObject(root.getObjectByName('chester-transit-mast'));
 for(const p of [west,east]){
  assert.equal(p.userData.tggSignText,CHESTER_TRANSIT_COPY);
  assert.deepEqual(p.material.map.userData.tggSign.text.split('\n'),['BUS STOP','77X CHARLOTTE']);
  assert.ok(p.material.map.userData.tggSign.minFontPx>=54);
  const n=normal(p),center=p.getWorldPosition(new Vector3());
  const corners=[mast.min.x,mast.max.x].flatMap(x=>[mast.min.z,mast.max.z].map(z=>new Vector3(x,center.y,z)));
  assert.ok(mast.max.y < center.y-p.geometry.parameters.height/2 || Math.max(...corners.map(v=>n.dot(v.sub(center))))<-.005,'mast remains below or behind the face');
  assert.ok(center.y-p.geometry.parameters.height/2>2.1,'clear headroom');
 }
 assert.deepEqual(auditSceneSigns(root,{required:[west.name,east.name]}).issues,[]);
});

test('a new career sees finished artwork, temporary chart overlay never replaces its fallback',()=>{
 const {root,chartCover}=buildChesterStreetSigns();
 const billboard=root.getObjectByName('chester-local-art-billboard');
 const back=root.getObjectByName('chester-local-art-billboard-reverse');
 assert.equal(billboard.userData.tggSignText,CHESTER_BILLBOARD_COPY);
 assert.equal(billboard.material.map,back.material.map);
 assert.deepEqual(auditSceneSigns(root,{required:[billboard.name,back.name]}).issues,[]);
 const layer=createCoverArtLayer([chartCover]);layer(null);
 assert.ok(billboard.visible);assert.equal(root.getObjectByName(chartCover.name),undefined);
 layer({id:'current',title:'A Test Cover',artist:'Test Musician',motif:'glass'});
 const cover=root.getObjectByName(chartCover.name);root.updateMatrixWorld(true);
 assert.ok(cover.visible && billboard.visible);
 assert.ok(cover.getWorldPosition(new Vector3()).z<billboard.getWorldPosition(new Vector3()).z-.015);
 layer(null);assert.ok(!cover.visible && billboard.visible);
});
