import assert from 'node:assert/strict';
import test from 'node:test';
import { MeshStandardMaterial } from 'three';
import { VENUES } from '../src/world/venues.js';
import { DRIP_CATALOG } from '../src/world/avatar/drip.js';
import { AUTHORED_CHARACTERS, CAST_CLIPS } from '../src/world/game/character-catalog.js';
import { STREETBALL_COURTS } from '../src/world/streetball.js';
import { CHESTER_MOTORS_YARD } from '../src/world/life/chester-motors-yard-layout.js';
import { CHESTER_HIGH_CAMPUS } from '../src/world/game/chester-high-campus.js';
import { CHESTER_ARCH_RECORDS, CHESTER_ARCH_STUDIO, buildChesterArchitectureInterior } from '../src/world/game/chester-architecture-interiors.js';
import { buildChesterCivicLandmarks } from '../src/world/game/chester-civic-landmarks.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { OLD_TOWN_ROCK_HILL } from '../src/world/game/rock-hill-old-town.js';
import { buildChesterBypass } from '../src/world/game/chester-bypass.js';
import { installDom } from './fixtures/headless-dom.js';
import {
  EXTENDED_CAROLINAS_CAST as cast, EXTENDED_CAST_GROUPS as groups, EXTENDED_CAST_ANCHORS as anchors,
  EXTENDED_CAST_DIALOGUE_CONTROLS, extendedCastById, extendedCastForScene,
} from '../src/world/game/extended-carolinas-cast.js';

test('all 36 exact issue #1087 names are assigned once across three labeled groups', () => {
  const expected = {
    'music-nightlife': 'Damon Crown Sterling|Vickie Vinyl|Lil Kairo|Sasha Monet|Big Tone|DJ Reckless|Mona Lisa|Preacher 808 Jacobs|Rico Suave|Kendra Keys|Devon Mix|T-Rex',
    'motorsport-highway': 'Turbo Tim|Elena Apex Cruz|Poppa Joe|Nitro Nate|Brianna Wrap|Slick Rick|Hank Tow|Maya Wrench|Diesel Dan|Cousin Trey-Bo|Vanessa V8|Officer Miller',
    'campus-sports-film-civic': 'Jalen Buckets|Andre Rim-Wrecker|Chloe Lens|Marcus Gaffer|Prof Evelyn Grant|Tyler Skates|Pastor Thomas|Mrs Gable|Chef Antoine|Kiki Style|Sammy Strings|Mayor Patricia Caldwell',
  };
  assert.deepEqual(Object.keys(groups), Object.keys(expected));
  assert.equal(cast.length, 36);
  assert.equal(new Set(cast.map(row => row.id)).size, 36);
  assert.deepEqual([...new Set(cast.map(row => row.anchorId))].sort(), Object.keys(anchors).sort());
  for (const [group, names] of Object.entries(expected)) {
    const rows = cast.filter(row => row.group === group);
    assert.deepEqual(rows.map(row => row.name), names.split('|'));
    assert.deepEqual([...new Set(rows.map(row => row.district))].sort(), ['charlotte', 'chester', 'rock-hill']);
  }
  assert.equal(extendedCastById('not-an-npc'), null);
  assert.equal(extendedCastById('maya-wrench').existingNpcId, null, 'not the existing Studio Maya');
  assert.deepEqual(extendedCastForScene(null), []);
  assert.deepEqual(extendedCastForScene('scene-chester-second-spin').map(row => row.id), ['vickie-vinyl', 'sammy-strings']);
});

test('location IDs refer to built places and scene IDs are consistent with each anchor', () => {
  const dom = installDom();
  window.__TGG_GEO__ = false;
  try {
    const corridor = buildCorridor({settings:{detail:'low',mobile:true}});
    const bypass = buildChesterBypass(new MeshStandardMaterial({color:0x303039}), {mobile:true});
    const civic = buildChesterCivicLandmarks();
    for (const npc of cast) {
      const anchor = anchors[npc.anchorId];
      assert.equal(npc.sceneId, anchor.sceneId);
      assert.equal(npc.district, anchor.district);
      assert.equal(npc.encounter.venueId, anchor.sourceId);
      assert.ok(npc.station);
      switch (anchor.source) {
        case 'venue': {
          const venue = VENUES.find(row => row.id === anchor.sourceId);
          assert.ok(venue?.entrance);
          assert.equal(anchor.label.toLowerCase(), venue.name.toLowerCase());
          assert.ok([ 'scene-district', 'scene-venue-' + venue.id ].includes(anchor.sceneId));
          break;
        }
        case 'chester-architecture': {
          assert.ok([CHESTER_ARCH_RECORDS, CHESTER_ARCH_STUDIO].includes(anchor.sceneId));
          const info = buildChesterArchitectureInterior(anchor.sceneId, {mobile:true});
          assert.equal(info.chesterArchitectureInterior.id, anchor.sourceId);
          assert.equal(info.chesterArchitectureInterior.label, anchor.label);
          break;
        }
        case 'chester-motors-yard':
          assert.equal(CHESTER_MOTORS_YARD.id, anchor.sourceId);
          break;
        case 'chester-bypass':
          assert.ok(bypass.landmarks.some(row => row.id === anchor.sourceId));
          break;
        case 'streetball':
          assert.equal(STREETBALL_COURTS[anchor.sourceId].label, anchor.label);
          break;
        case 'chester-high':
          assert.equal(CHESTER_HIGH_CAMPUS.id, anchor.sourceId);
          break;
        case 'chester-civic':
          assert.ok(civic.buildings.some(row => row.label.startsWith('City Hall / Opera House')));
          break;
        case 'corridor':
          assert.ok(corridor.homeAnchors.some(row => row.id === anchor.sourceId));
          break;
        case 'rock-hill-old-town':
          assert.ok(OLD_TOWN_ROCK_HILL[anchor.sourceId]);
          break;
        default:
          assert.fail('Unknown game anchor source: ' + anchor.source);
      }
    }
  } finally {
    dom.restore();
  }
});

test('distinct outfit profiles reference existing rig, hair, wardrobe and idle IDs', () => {
  const hairstyles = new Set(DRIP_CATALOG.hair.map(row => row.id));
  const jackets = new Set(DRIP_CATALOG.top.map(row => row.id));
  const looks = new Set();
  const idles = new Set();
  for (const {appearance, idle, idleActivity} of cast) {
    const {bodyPreset, hairstyle, outerwear, accent} = appearance;
    assert.ok(Object.hasOwn(AUTHORED_CHARACTERS, bodyPreset));
    assert.ok(hairstyles.has(hairstyle), hairstyle);
    assert.ok(jackets.has(outerwear), outerwear);
    assert.match(accent, /^#[a-f0-9]{6}$/);
    assert.ok(Object.hasOwn(CAST_CLIPS, idle));
    assert.ok(idleActivity);
    looks.add(JSON.stringify(appearance));
    idles.add(idle);
  }
  assert.equal(looks.size, 36);
  assert.ok(idles.size >= 4);
});

test('each authored Xbox conversation opens one unique optional mission offer or cleanly exits', () => {
  assert.deepEqual(EXTENDED_CAST_DIALOGUE_CONTROLS, {interact:'X',back:'B'});
  const greetings = new Set();
  const encounterIds = new Set();
  const outcomes = new Set();
  for (const npc of cast) {
    assert.match(npc.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(extendedCastById(npc.id), npc);
    assert.ok(npc.dialogue.greeting.length > 20);
    assert.ok(npc.dialogue.leave.length > 10);
    const [offer, leave] = npc.dialogue.choices;
    assert.deepEqual(offer.action, {type:'offer',targetId:npc.encounter.id});
    assert.deepEqual(leave.action, {type:'close',targetId:null});
    assert.ok(npc.encounter.id.startsWith(`extended:${npc.id}:`));
    assert.ok(npc.encounter.objective.length > 20);
    assert.ok(npc.encounter.reward.xp > 0 && npc.encounter.reward.reputation > 0);
    assert.ok(Object.isFrozen(npc) && Object.isFrozen(offer.action) && Object.isFrozen(npc.encounter.reward));
    greetings.add(npc.dialogue.greeting);
    encounterIds.add(npc.encounter.id);
    outcomes.add(npc.encounter.completionActivity);
  }
  assert.equal(greetings.size, 36);
  assert.equal(encounterIds.size, 36);
  assert.ok(outcomes.size >= 10);
});
