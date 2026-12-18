/**
 * Production acceptance gate: exits non-zero if any shipping environment cannot
 * stand the player up, reach a room, or pass a doorway.
 *
 * `npm run gate:walkability`
 */
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildWildKingdom } from '../src/world/game/wild-kingdom-3d.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { auditEnvironment } from '../src/world/game/walkability-gate.js';

const entries = [
  ['family-home', buildFamilyHome({ settings: { dynamicLights: 0 } })],
  ['apartments', buildApartments({ settings: { dynamicLights: 0 } })],
  ['chester', buildNeighbourhood({ settings: { dynamicLights: 0 } })],
  ['wild-kingdom', buildWildKingdom({ settings: { dynamicLights: 0 } })],
  ['i77-corridor', buildCorridor({ settings: { dynamicLights: 0 } })],
];

let failed = 0;
for (const [name, scene] of entries) {
  const result = auditEnvironment(name, scene);
  const rooms = result.report?.walks?.length ?? 0;
  const doors = result.report?.doorways?.doors?.length ?? 0;
  console.log(`${result.ok ? 'PASS' : 'FAIL'} ${name} · ${scene.colliders?.length ?? 0} solids · ${scene.grounds?.length ?? 0} floors · ${rooms} room walks · ${doors} doorways`);
  for (const finding of result.findings) console.log(`  - ${finding}`);
  if (!result.ok) failed += 1;
}
if (failed) {
  console.error(`\n${failed} environment(s) failed the walkability gate.`);
  process.exitCode = 1;
} else {
  console.log('\nWalkability gate passed: every environment is standable, reachable and clear.');
}
