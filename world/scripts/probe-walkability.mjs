import { buildFamilyHome } from '../src/world/game/family-home.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { auditWalkability } from '../src/world/game/walkability.js';

for (const [label, scene, rooms] of [
  ['family-home', buildFamilyHome({ settings: { dynamicLights: 0 } }), null],
  ['apartments', buildApartments({ settings: { dynamicLights: 0 } }), null],
]) {
  const roomList = rooms || scene.rooms || scene.apartmentRooms || [];
  const report = auditWalkability({
    colliders: scene.colliders,
    grounds: scene.grounds,
    spawn: scene.spawn,
    rooms: roomList,
  });
  console.log(`\n== ${label} ==`);
  console.log('spawn', report.spawn);
  console.log('doors', report.doorways.doors.map((d) => `${d.room}@${d.axis}${d.at}:${d.from.toFixed(1)}-${d.to.toFixed(1)}=${d.width}${d.passable ? '' : ' NARROW'}`).join(' | '));
  console.log('walks', report.walks);
  console.log('findings', report.findings);
}
