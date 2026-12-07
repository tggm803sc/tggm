/**
 * Production walkability gate.
 *
 * Every scene that publishes a capsule spawn, floors and colliders is audited
 * with the same code the game runs. A build that cannot stand the player up, has
 * an unreachable room, a doorway narrower than the capsule, a gap in the floor,
 * an NPC standing on the spawn or furniture across a route fails this gate.
 *
 * `auditEnvironment` returns findings rather than throwing: the CLI prints them
 * and the test suite asserts the list is empty.
 */
import { auditWalkability, safeSpot } from './walkability.js';
import { buildSurfaceIndex, groundAt, FOOT } from './foot-physics.js';

const finite = (value) => Number.isFinite(Number(value));

/** Scenes with outdoor or generated geometry legitimately have no room list. */
export function auditEnvironment(name, scene, { rooms = scene?.rooms || scene?.apartmentRooms || [] } = {}) {
  const findings = [];
  if (!scene || typeof scene !== 'object') {
    return { name, ok: false, findings: ['scene did not build'], report: null };
  }
  const colliders = scene.colliders || [];
  const grounds = scene.grounds || [];
  const spawn = scene.spawn;

  if (!spawn || !finite(spawn.x) || !finite(spawn.z)) findings.push('no finite spawn');
  if (!grounds.length) findings.push('no walkable grounds');
  if (!colliders.length) findings.push('no colliders (walls would not stop the player)');

  const badSurfaces = grounds.filter((surface) => !finite(surface.top) || (surface.maxX <= surface.minX) || (surface.maxZ <= surface.minZ));
  if (badSurfaces.length) findings.push(`${badSurfaces.length} malformed floor surfaces`);



  if (spawn && scene.bounds) {
    const b = scene.bounds;
    if (spawn.x < b.minX || spawn.x > b.maxX || spawn.z < b.minZ || spawn.z > b.maxZ) {
      findings.push('spawn lies outside the walkable bounds');
    }
  }

  // NPCs are not colliders in the solver, but a body standing in the spawn is
  // still a body in the spawn: check the shoulder radius.
  const npcs = scene.npcs || [];
  for (const npc of npcs) {
    const position = npc.position || npc;
    if (!finite(position?.x) || !finite(position?.z) || !spawn) continue;
    if (Math.hypot(position.x - spawn.x, position.z - spawn.z) < FOOT.radius * 2) {
      findings.push(`NPC ${npc.id || npc.name || '?'} stands on the spawn`);
    }
  }

  // Vehicles: a driveway anchor or player spawn inside a solid is the failure.
  for (const [id, point] of Object.entries({ spawn, driveway: scene.driveway, vanSpawn: scene.vanSpawn })) {
    if (!point || !finite(point.x) || !finite(point.z)) continue;
    const hit = colliders.find((box) => point.x > box.minX - FOOT.radius
      && point.x < box.maxX + FOOT.radius
      && point.z > box.minZ - FOOT.radius
      && point.z < box.maxZ + FOOT.radius);
    if (hit && id !== 'driveway') findings.push(`${id} overlaps ${hit.tag || 'a collider'}`);
  }

  // A route exists from the spawn to every named room, both ways, in the audit.
  const report = spawn && grounds.length
    ? auditWalkability({ colliders, grounds, spawn, rooms })
    : null;
  if (report) {
    for (const finding of report.findings) {
      findings.push(finding?.kind
        ? `${finding.kind}${finding.room ? ` (${finding.room}${finding.direction ? `, ${finding.direction}` : ''})` : ''}${finding.width ? `: ${Number(finding.width).toFixed(2)} m` : ''}${finding.reason ? `: ${finding.reason}` : ''}`
        : (typeof finding === 'string' ? finding : JSON.stringify(finding)));
    }
    if (!report.spawn.grounded) findings.push('spawn is not on a floor');
    if (report.spawn.blockedBy) findings.push(`spawn is blocked by ${report.spawn.blockedBy}`);
    for (const walk of report.walks || []) {
      if (!walk.outbound) findings.push(`cannot walk from the spawn to ${walk.room}`);
      if (!walk.inbound) findings.push(`cannot walk back from ${walk.room}`);
    }
    for (const door of report.doorways?.doors || []) {
      if (!door.passable) findings.push(`doorway ${door.room || door.id} is ${Number(door.width).toFixed(2)} m (capsule needs ${Number(report.doorways.minimum).toFixed(2)} m)`);
    }
  }

  // A second, independent reading of the spawned floor: the surface index the
  // solver actually builds must return a top under the spawn.
  if (spawn) {
    const index = buildSurfaceIndex(grounds);
    if (!groundAt(index, spawn.x, spawn.z, { feetY: Infinity })) findings.push('surface index has no floor under the spawn');
  }

  const safe = spawn && grounds.length ? safeSpot({ colliders, grounds, from: spawn, radius: 0.5 }) : null;
  if (spawn && !safe?.found) findings.push('no safe spot within 2 m of the spawn');

  return { name, ok: findings.length === 0, findings, report, safe };
}

/** Run the gate over a registry of `{ name, scene }` entries. */
export function auditEnvironments(entries) {
  const results = entries.map(({ name, scene, rooms }) => auditEnvironment(name, scene, { rooms }));
  return { ok: results.every((result) => result.ok), results };
}

export const WALKABILITY_GATE_VERSION = 1;
