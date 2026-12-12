/** Built-scene inventory, not a declaration of visual or gameplay acceptance. */
import { readFile, writeFile } from 'node:fs/promises';
import { installDom } from '../test/fixtures/headless-dom.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { buildDistrict } from '../src/world/game/city.js';
import { buildAirport } from '../src/world/game/airport.js';
import { ROAD_LINKS } from '../src/world/world-road-links.js';
import { SCENE_GATES } from '../src/world/geo/guidance.js';
import { GEO_PLACES, validateGeoDataset } from '../src/world/geo/dataset.js';

const settings = { detail: 'low', mobile: true, dynamicLights: 0, propDensity: 0.35 };
const builders = [
  ['scene-family-home', buildFamilyHome], ['scene-neighborhood', buildNeighbourhood],
  ['scene-corridor', buildCorridor], ['scene-apartments', buildApartments],
  ['scene-district', buildDistrict], ['scene-airport', buildAirport],
];
const point = x => Object.fromEntries(['x','z'].filter(k => Number.isFinite(x?.[k])).map(k => [k, x[k]]));
const compact = (x, fields) => Object.fromEntries(fields.filter(k => x?.[k] !== undefined).map(k => [k, x[k]]));
const dom = installDom();
window.__TGG_GEO__ = false; // Inventory the authored shell; list dataset provenance separately.
const scenes = builders.map(([id, build]) => {
  const scene = build({ settings, quality: 'mobile-low' });
  let sceneMeshes = 0;
  scene.root.traverse(node => { if (node.isMesh) sceneMeshes += 1; });
  return {
    id, sceneMeshes, collisionSolids: scene.colliders?.length || 0,
    rooms: (scene.rooms || scene.apartmentRooms || []).map(x => compact(x,['id','label','minX','maxX','minZ','maxZ'])),
    doors: (scene.doors || []).map(x => compact(x,['id','x','z','width','auto'])),
    walkingExits: scene.doorExit ? [compact(scene.doorExit,['to','event','label'])] : [],
    interactions: (scene.homeAnchors || []).map(x => ({ ...compact(x,['id','label']), ...point(x) })),
    seats: (scene.furnitureSeats || []).map(x => ({ ...compact(x,['id','label']), ...point(x) })),
    landmarks: (scene.map?.zones || []).filter(x => x.label).map(x => ({ label:x.label, ...point(x) })),
    roads: (scene.map?.roads || []).map(x => x.from && x.to
      ? { ...compact(x,['label','width']), from:point(x.from), to:point(x.to) }
      : compact(x,['label','x','z','w','d'])),
    buildings: (scene.map?.buildings || []).map(x => compact(x,['label','x','z','w','d'])),
  };
});
dom.restore();
const geographicSources = await Promise.all(Object.entries(GEO_PLACES).map(async ([id, place]) => {
  const data = validateGeoDataset(JSON.parse(await readFile(new URL('../public/' + place.file, import.meta.url), 'utf8')));
  return { id, label:place.label, ...compact(data.provenance,['source','license','attribution']) };
}));
const report = {
  format:'tgg.regional-world.inventory.v1',
  basis:'Mobile Low scene-builder output; not runtime draw calls, camera inspection, or physical Android evidence.',
  scenes,
  geographicSources,
  physicalRoadLinks: ROAD_LINKS.map(x => compact(x,['id','from','to','label','axis','edge','direction'])),
  guidanceGates: SCENE_GATES,
  evidenceAndOpenWork: 'world/docs/TGG-WORLD-2027-COMPLETION.md',
};
const text = JSON.stringify(report, null, 2) + '\n';
if (process.argv[2]) await writeFile(process.argv[2], text);
else process.stdout.write(text);
