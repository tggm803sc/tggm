/**
 * Street furniture is placement plus budget, not decoration.
 *
 * The district already has trees, benches, bins, hydrants and crosswalk paint.
 * These checks hold the new dropped-kerb and bike-parking layer to the same
 * rules: every rack is on a footway and out of the road, every ramp belongs to
 * a real junction corner, the profile caps the count, and the whole layer stays
 * a handful of merged, unlit meshes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STREET_FURNITURE_PROFILES,
  bikeRackSites,
  buildStreetFurniture,
  clearOfCarriageway,
  curbRampSpecs,
  onFootway,
  streetFurnitureMaterials,
  subtractRectHoles,
} from '../src/world/game/street-furniture.js';
import { carriagewayRects, footwayRects } from '../src/world/game/city.js';
import { DISTRICT_ROADS, INTERSECTIONS, STREET_TREES } from '../src/world/data/district.js';

// One avenue running north-south, one cross street, and the four footway bands
// around the junction. Dimensions mirror the authored district's 4.5 m walk.
const ROADS_X = [{ x: 0, z: 20, w: 300, d: 16 }];
const ROADS_Z = [{ x: 0, z: 0, w: 18, d: 300 }];
const JUNCTION = [{ x: 0, z: 20 }];
const CARRIAGEWAYS = [
  { x: 0, z: 20, w: 300, d: 16 },
  { x: 0, z: 0, w: 18, d: 300 },
];
const FOOTWAYS = [
  { x: 0, z: 30.25, w: 300, d: 4.5 },
  { x: 0, z: 9.75, w: 300, d: 4.5 },
  { x: 11.25, z: 0, w: 4.5, d: 300 },
  { x: -11.25, z: 0, w: 4.5, d: 300 },
];
const TREES = [
  { x: 30, z: 30.25 },
  { x: -30, z: 30.25 },
  { x: 11.25, z: 60 },
];

function layer(overrides = {}) {
  return buildStreetFurniture({
    intersections: JUNCTION,
    roadsX: ROADS_X,
    roadsZ: ROADS_Z,
    footways: FOOTWAYS,
    carriageways: CARRIAGEWAYS,
    trees: TREES,
    quality: 'pc',
    density: 1,
    roadY: 0.04,
    footwayY: 0.22,
    ...overrides,
  });
}

test('a junction gets two dropped-kerb ramps per corner, all on the footway side', () => {
  const ramps = curbRampSpecs(JUNCTION, ROADS_X, ROADS_Z, { length: 1.15 });
  assert.equal(ramps.length, 8, 'four corners, one ramp for each crossing direction');
  for (const ramp of ramps) {
    assert.equal(ramp.kind, 'ramp');
    assert.ok(
      clearOfCarriageway(CARRIAGEWAYS, ramp.x, ramp.z, 0),
      `ramp centre ${ramp.x.toFixed(2)}, ${ramp.z.toFixed(2)} is inside a carriageway`,
    );
    assert.ok(onFootway(FOOTWAYS, ramp.x, ramp.z, 0.25), 'the high edge belongs on the pavement');
  }
  assert.equal(ramps.filter((ramp) => ramp.crossing === 'x').length, 4);
  assert.equal(ramps.filter((ramp) => ramp.crossing === 'z').length, 4);
});

test('bike racks sit on the footway, clear of road, junction and tree pits', () => {
  const racks = bikeRackSites(FOOTWAYS, {
    carriageways: CARRIAGEWAYS,
    intersections: JUNCTION,
    trees: TREES,
    spacing: 22,
    max: 12,
    clearance: 1.05,
  });
  assert.ok(racks.length > 0, 'the test district has room for at least one rack');
  assert.ok(racks.length <= 12, 'PC cap holds');
  for (const rack of racks) {
    assert.ok(onFootway(FOOTWAYS, rack.x, rack.z, 0.6), `rack ${rack.x}, ${rack.z} is off the footway`);
    assert.ok(clearOfCarriageway(CARRIAGEWAYS, rack.x, rack.z, 1.05), 'rack encroaches on the road');
    assert.ok(Math.hypot(rack.x, rack.z - 20) >= 6.5, 'rack blocks a junction mouth');
    for (const tree of TREES) {
      assert.ok(Math.hypot(rack.x - tree.x, rack.z - tree.z) >= 2.1, 'rack overlaps a tree pit');
    }
  }
});

test('a kerb run stops at each dropped-kerb cut instead of poking through the ramp', () => {
  const kerb = { x: 0, z: 0, w: 0.32, d: 100 };
  const pieces = subtractRectHoles(kerb, [{ x: 0, z: 12, w: 0.58, d: 1.9 }]);
  assert.equal(pieces.length, 2);
  assert.ok(Math.abs((pieces[0].z + pieces[0].d / 2) - 11.05) < 1e-9, 'north run ends at the cut');
  assert.ok(Math.abs((pieces[1].z - pieces[1].d / 2) - 12.95) < 1e-9, 'south run starts after the cut');
  assert.equal(pieces.some((piece) => piece.z - piece.d / 2 < 12 && piece.z + piece.d / 2 > 12), false);

  const horizontal = subtractRectHoles({ x: 0, z: 0, w: 100, d: 0.32 }, [{ x: -20, z: 0, w: 1.9, d: 0.58 }]);
  assert.equal(horizontal.length, 2);
  assert.ok(Math.abs(horizontal[0].x + horizontal[0].w / 2 + 20.95) < 1e-9);
  assert.ok(Math.abs(horizontal[1].x - horizontal[1].w / 2 + 19.05) < 1e-9);
});

test('the mobile profile keeps every ramp but spends fewer draws on racks', () => {
  const pc = layer({ quality: 'pc' });
  const mobile = layer({ quality: 'mobile' });
  assert.equal(mobile.stats.ramps, pc.stats.ramps, 'accessibility does not drop with quality');
  assert.ok(mobile.stats.racks <= pc.stats.racks);
  assert.equal(mobile.stats.racks, STREET_FURNITURE_PROFILES.mobile.maxRacks);
  assert.ok(mobile.stats.meshes <= 3, `expected at most three merged meshes, got ${mobile.stats.meshes}`);
  assert.ok(mobile.stats.triangles < pc.stats.triangles, 'the mobile layer must be cheaper');
});

test('the layer is merged, unlit, deterministic and reuses one material set', () => {
  const first = layer({ quality: 'pc' });
  const second = layer({ quality: 'pc' });

  assert.deepEqual(first.racks, second.racks);
  assert.deepEqual(first.meshes.map((mesh) => mesh.name), ['kerb-ramps', 'bike-racks', 'rack-bollards']);
  assert.deepEqual(first.meshes.map((mesh) => mesh.name), second.meshes.map((mesh) => mesh.name));
  for (const mesh of first.meshes) {
    assert.equal(mesh.isMesh, true);
    assert.equal(mesh.material, first.materials[mesh.name === 'kerb-ramps' ? 'ramp' : mesh.name === 'bike-racks' ? 'rack' : 'bollard']);
    assert.equal(mesh.castShadow, false, 'pavement furniture must not add shadow draws');
    assert.equal(mesh.receiveShadow, true);
  }
  let lights = 0;
  first.group.traverse((node) => { if (node.isLight) lights += 1; });
  assert.equal(lights, 0);
  assert.equal(second.materials.ramp, first.materials.ramp);
  assert.equal(second.materials.rack, first.materials.rack);

  const shared = streetFurnitureMaterials();
  assert.equal(shared.ramp, first.materials.ramp);
  assert.equal(shared.rack, first.materials.rack);
  assert.equal(shared.bollard, first.materials.bollard);
});

test('the authored district gets 48 ramps and three merged draws, not a prop forest', () => {
  const roadsX = DISTRICT_ROADS.filter((road) => road.axis === 'x');
  const roadsZ = DISTRICT_ROADS.filter((road) => road.axis === 'z');
  const carriageways = carriagewayRects();
  const result = buildStreetFurniture({
    intersections: INTERSECTIONS,
    roadsX,
    roadsZ,
    footways: footwayRects(),
    carriageways,
    trees: STREET_TREES,
    quality: 'pc',
    density: 1,
    roadY: 0.04,
    footwayY: 0.22,
  });
  assert.equal(INTERSECTIONS.length, 6);
  assert.equal(result.stats.ramps, 48, 'six junctions × four corners × two crossings');
  assert.equal(result.kerbCutouts.length, 48, 'every ramp gets its own kerb gap');
  assert.equal(result.stats.racks, 12);
  assert.equal(result.stats.drawCalls, 3);
  assert.ok(result.stats.triangles < 10_000, 'the whole layer stays under a small prop budget');
  for (const rack of result.racks) {
    assert.ok(clearOfCarriageway(carriageways, rack.x, rack.z, 1.05), 'authored rack is in a lane');
  }
});

test('a blocked district produces no furniture rather than furniture in the road', () => {
  const none = buildStreetFurniture({
    intersections: [],
    roadsX: [],
    roadsZ: [],
    footways: [],
    carriageways: CARRIAGEWAYS,
    trees: [],
    quality: 'mobile',
  });
  assert.equal(none.stats.ramps, 0);
  assert.equal(none.stats.racks, 0);
  assert.equal(none.meshes.length, 0);
  assert.equal(none.group.children.length, 0);
});
