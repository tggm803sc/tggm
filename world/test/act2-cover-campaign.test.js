import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { chartCoverCampaign } from '../src/world/act2-cover-campaign.js';
import { createCoverArtLayer } from '../src/world/game/act2-cover-art.js';

function track(overrides = {}) {
  return { id:'master-001', title:'City After Dark', status:'released', percent:96, release:{ at:100, day:3, hour:18.4 }, ...overrides };
}
const career = (...tracks) => ({ profile:{ name:'Jordan', cash:120 }, world:{ music:{ tracks } } });

test('Only #1 qualifying released career single enters the next city hour campaign', () => {
  const save = career(track());
  const original = JSON.stringify(save);
  assert.equal(chartCoverCampaign(save, { day:3, hour:18.95 }), null);
  const cover = chartCoverCampaign(save, { day:3, hour:19 });
  assert.deepEqual(cover, { id:'career:master-001', title:'City After Dark', artist:'Jordan', motif:cover?.motif });
  assert.ok(['glass','rail','soft'].includes(cover.motif));
  assert.deepEqual(chartCoverCampaign(JSON.parse(original), { day:15, hour:0 }), cover);
  assert.equal(JSON.stringify(save), original, 'presentational, not a transaction');
});
test('Campaign ignores unfinished, weak, future, and malformed releases; a new leader replaces one', () => {
  const now = {day:4, hour:9};
  assert.equal(chartCoverCampaign(career(track({status:'unreleased'})), now), null);
  assert.equal(chartCoverCampaign(career(track({percent:70})), now), null);
  assert.equal(chartCoverCampaign(career(track({release:{day:5,hour:1,at:1}})), now), null);
  assert.equal(chartCoverCampaign(career(track({release:{day:3,hour:-1,at:1}})), now), null);
  const second = track({id:'master-002',title:'Second Light',percent:100,release:{day:4,hour:7,at:101}});
  assert.equal(chartCoverCampaign(career(track(), second), now).title, 'Second Light');
});
test('A billboard and two transit faces cost no textures before a campaign and share one on change', () => {
  const doc = globalThis.document;
  const a = new THREE.Group(), b = new THREE.Group();
  let canvases=0, textPaints=0;
  const ctx = {
    fillRect(){}, fillText(){textPaints++;}, beginPath(){}, ellipse(){}, stroke(){},
    createRadialGradient(){return {addColorStop(){}};},
  };
  globalThis.document={createElement(tag){ assert.equal(tag,'canvas');canvases++;return {getContext(){return ctx;}};}};
  try {
    const panel = (parent, name) => ({parent,name, at:[0,0,0],yaw:0,width:2,height:1});
    const set = createCoverArtLayer([panel(a,'board'),panel(b,'bus-near'),panel(b,'bus-far')]);
    set(null); assert.equal(canvases,0); assert.equal(a.children.length,0);
    const cover={id:'one',title:'Original',artist:'Jordan',motif:'glass'};
    set(cover);set({...cover});
    assert.equal(textPaints,3); assert.equal(canvases,1);
    const faces=[...a.children,...b.children]; assert.equal(faces.length,3);
    assert.equal(new Set(faces.map(mesh=>mesh.material.map)).size,1);
    set(null); assert.ok(faces.every(mesh=>!mesh.visible));
    set({...cover,id:'two',title:'New title'});
    assert.ok(faces.every(mesh=>mesh.visible && mesh.userData.tggSignText.includes('New title')));
    assert.equal(canvases,1); assert.equal(textPaints,6);
  } finally {
    if(doc) globalThis.document=doc; else delete globalThis.document;
  }
});

test('A legitimate video cut can change chart placement without changing royalties', () => {
  const other = track({ id:'master-002', title:'Rival', percent:96 });
  const mine = track({ title:'Final Cut', grade:'A', percent:90, release:{ at:105, day:3, hour:18.4 } });
  const now = {day:3,hour:20};
  assert.equal(chartCoverCampaign(career(mine,other),now).title,'Rival');
  const video = {stageId:'neon-highway', hits:[2,2,2,2,2,2,2,2]};
  assert.equal(chartCoverCampaign(career({...mine,video},other),now).title,'Final Cut');
  assert.equal(chartCoverCampaign(career({...mine,video:{...video,hits:[9]}},other),now).title,'Rival');
});
