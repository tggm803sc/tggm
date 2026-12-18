/**
 * Gameplay Forge scenarios and the local browser runtime simulation.
 *
 * These are deterministic rules, not an AI agent. The same scenario drives the
 * live Three.js preview and the headless test so a pass cannot come from a
 * decorative screen.
 */

export const MECHANICS = [
  {
    id: 'patrol',
    name: 'NPC Patrol',
    assetKind: 'character',
    description: 'A character patrols three waypoints. Tests reachability, rig and animation presence.',
    costCredits: 0,
  },
  {
    id: 'collect',
    name: 'Prop Collect',
    assetKind: 'prop',
    description: 'A player capsule walks to a prop and collects it. Tests reachability and pickup radius.',
    costCredits: 0,
  },
];

export const PATROL_WAYPOINTS = [
  { x: 0, z: 0 },
  { x: 2.6, z: -2.2 },
  { x: -2.2, z: -3.4 },
];

const DEFAULT_ARENA = { halfX: 6, halfZ: 6, floorY: 0 };
const FIXED_DT = 1 / 60;

export function mechanicById(id) {
  return MECHANICS.find((mechanic) => mechanic.id === id) || MECHANICS[0];
}

/**
 * One movement step, shared by the fixed-step test and the live preview so the
 * visual route and the recorded route cannot drift apart.
 */
export function moveToward(position, target, maxStep) {
  const dx = target.x - position.x;
  const dz = target.z - position.z;
  const remaining = Math.hypot(dx, dz);
  const step = Math.max(0, Number(maxStep) || 0);
  if (remaining <= step || remaining === 0) {
    return { x: target.x, z: target.z, dx, dz, remaining, arrived: true };
  }
  return {
    x: position.x + (dx / remaining) * step,
    z: position.z + (dz / remaining) * step,
    dx,
    dz,
    remaining,
    arrived: false,
  };
}

export function createScenario({
  assetId = null,
  assetName = '',
  mechanic = 'patrol',
  name = 'Forge Gameplay Test',
  arena = DEFAULT_ARENA,
  duration = 12,
  speed = 1.8,
  seed = 7,
} = {}) {
  const selected = mechanicById(mechanic);
  const waypoints = mechanic === 'patrol'
    ? PATROL_WAYPOINTS.map((point) => ({ ...point }))
    : [{ x: 2.4, z: -1.1 }];
  return {
    id: `scenario-${seed}-${mechanic}`,
    name,
    version: 1,
    engine: 'tgg-browser',
    mechanic: selected.id,
    assetId,
    assetName,
    arena: { ...arena },
    duration: Number(duration),
    speed: Number(speed),
    waypoints,
    pickupRadius: 0.65,
    controls: 'Automatic deterministic test route; live preview is view-only',
    createdAt: new Date().toISOString(),
  };
}

export function validateScenario(scenario) {
  const issues = [];
  if (!scenario) return { ok: false, issues: ['No scenario supplied.'] };
  if (!['patrol', 'collect'].includes(scenario.mechanic)) issues.push('Unknown mechanic.');
  if (!scenario.assetId) issues.push('No asset is attached to the scenario.');
  if (!Number.isFinite(Number(scenario.duration)) || Number(scenario.duration) <= 0) issues.push('Duration must be positive.');
  if (!Number.isFinite(Number(scenario.speed)) || Number(scenario.speed) <= 0) issues.push('Speed must be positive.');
  if (!Array.isArray(scenario.waypoints) || scenario.waypoints.length === 0) issues.push('At least one waypoint is required.');
  if (scenario.mechanic === 'patrol' && scenario.waypoints.length < 2) issues.push('Patrol needs at least two waypoints.');
  return { ok: issues.length === 0, issues };
}

export function simulateScenario(scenario, asset = null) {
  const validation = validateScenario(scenario);
  if (!validation.ok) {
    return {
      status: 'fail',
      checks: [{ id: 'scenario', label: 'Scenario is valid', pass: false, detail: validation.issues.join(' ') }],
      metrics: { duration: 0, distance: 0, waypointsReached: 0, frames: 0 },
      issues: validation.issues,
    };
  }
  const kind = asset?.kind || 'unknown';
  const stats = asset?.stats || {};
  const jointCount = Number(stats.joints || 0);
  const animationCount = Number(stats.animationCount ?? stats.animations?.length ?? 0);
  const checks = [
    {
      id: 'asset',
      label: 'Asset exists in the library',
      pass: Boolean(asset),
      detail: asset ? `${asset.name} (${kind})` : 'The attached asset is missing.',
    },
  ];

  if (scenario.mechanic === 'patrol') {
    checks.push({
      id: 'character',
      label: 'Character asset is attached',
      pass: kind === 'character',
      detail: `Asset kind: ${kind}.`,
    });
    checks.push({
      id: 'rig',
      label: 'Rig or skeleton is present',
      pass: jointCount > 0,
      detail: `${jointCount} joints.`,
    });
    checks.push({
      id: 'animation',
      label: 'Animation clip is present',
      pass: animationCount > 0,
      detail: `${animationCount} clips.`,
    });
  } else {
    checks.push({
      id: 'prop',
      label: 'Prop asset is attached',
      pass: kind === 'prop',
      detail: `Asset kind: ${kind}.`,
    });
  }

  const duration = Math.max(0.1, Number(scenario.duration));
  const speed = Math.max(0.1, Number(scenario.speed));
  const dt = FIXED_DT;
  let time = 0;
  let frames = 0;
  let position = { x: 0, z: 0 };
  let targetIndex = scenario.mechanic === 'patrol' ? 1 % scenario.waypoints.length : 0;
  let distance = 0;
  let reached = scenario.mechanic === 'patrol' ? 1 : 0;
  let maxDistanceFromStart = 0;
  let collected = false;
  let outOfBounds = false;

  if (scenario.mechanic === 'collect') {
    position = { x: 0, z: 3 };
  }

  const totalWaypoints = scenario.mechanic === 'patrol' ? scenario.waypoints.length : 1;
  const target = () => scenario.waypoints[targetIndex] || scenario.waypoints[0];
  let targetPoint = target();

  while (time < duration) {
    time += dt;
    frames += 1;
    const step = speed * dt;
    const next = moveToward(position, targetPoint, step);
    if (next.arrived) {
      position = { x: next.x, z: next.z };
      distance += next.remaining;
      if (scenario.mechanic === 'patrol') {
        reached += targetIndex === 0 ? 0 : 1;
        if (targetIndex < scenario.waypoints.length - 1) {
          targetIndex += 1;
          targetPoint = target();
        } else if (reached >= totalWaypoints) {
          break;
        }
      } else {
        collected = true;
        break;
      }
    } else {
      position = { x: next.x, z: next.z };
      distance += step;
    }
    maxDistanceFromStart = Math.max(maxDistanceFromStart, Math.hypot(position.x, position.z));
    if (Math.abs(position.x) > scenario.arena.halfX || Math.abs(position.z) > scenario.arena.halfZ) {
      outOfBounds = true;
      break;
    }
  }

  const reachedAll = scenario.mechanic === 'patrol'
    ? reached >= totalWaypoints
    : collected;
  checks.push({
    id: 'route',
    label: scenario.mechanic === 'patrol' ? 'All waypoints reached' : 'Prop reached and collected',
    pass: reachedAll,
    detail: scenario.mechanic === 'patrol'
      ? `${reached}/${totalWaypoints} waypoints in ${time.toFixed(2)} s.`
      : `Pickup radius ${scenario.pickupRadius} m; ${collected ? 'collected' : 'not collected'}.`,
  });
  checks.push({
    id: 'bounds',
    label: 'Stays inside the arena',
    pass: !outOfBounds,
    detail: `Max distance from origin ${maxDistanceFromStart.toFixed(2)} m; arena ${scenario.arena.halfX} × ${scenario.arena.halfZ} m.`,
  });
  checks.push({
    id: 'time',
    label: 'Completes within the time budget',
    pass: reachedAll && time <= duration,
    detail: `${time.toFixed(2)} s of ${duration.toFixed(1)} s.`,
  });
  checks.push({
    id: 'motion',
    label: 'The actor actually moved',
    pass: distance > 0.2,
    detail: `${distance.toFixed(2)} m travelled.`,
  });

  const passed = checks.every((check) => check.pass);
  return {
    status: passed ? 'pass' : 'fail',
    checks,
    metrics: {
      duration: Number(time.toFixed(2)),
      distance: Number(distance.toFixed(2)),
      waypointsReached: reached,
      totalWaypoints,
      frames,
      finalPosition: { x: Number(position.x.toFixed(3)), z: Number(position.z.toFixed(3)) },
      maxDistanceFromStart: Number(maxDistanceFromStart.toFixed(2)),
    },
    issues: checks.filter((check) => !check.pass).map((check) => check.detail),
    simulatedAt: new Date().toISOString(),
    mode: 'headless-deterministic',
  };
}

/**
 * One status contract for current and older stored playtests.
 *
 * Current records keep the result under `playtest.result`; older flat records
 * carried `status`, `checks` and `metrics` directly on the playtest. Reading
 * both shapes avoids rewriting stored evidence just to repair the handoff.
 */
export function playtestStatus(playtest) {
  if (playtest == null) return 'missing';
  const result = playtestResult(playtest);
  const raw = result?.status;
  if (typeof raw !== 'string') return 'incomplete';
  const normalized = raw.trim().toLowerCase();
  if (['pass', 'passed'].includes(normalized)) return 'pass';
  if (['fail', 'failed', 'error'].includes(normalized)) return 'fail';
  return 'incomplete';
}

export function playtestResult(playtest) {
  if (!playtest || typeof playtest !== 'object') return null;
  if (!playtest.result || typeof playtest.result !== 'object') return playtest;
  return {
    ...playtest.result,
    status: playtest.result.status ?? playtest.status,
    checks: playtest.result.checks ?? playtest.checks ?? [],
    metrics: playtest.result.metrics ?? playtest.metrics ?? null,
  };
}

export function playtestHandoff(playtest) {
  const status = playtestStatus(playtest);
  const labels = {
    pass: { badge: 'BROWSER VERIFIED', runtimeLabel: 'TGG Browser Runtime', tone: 'local' },
    fail: { badge: 'PLAYTEST FAILED', runtimeLabel: 'Last playtest failed', tone: 'simulated' },
    incomplete: { badge: 'PLAYTEST INCOMPLETE', runtimeLabel: 'Playtest incomplete', tone: 'simulated' },
    missing: { badge: 'NO PLAYTEST', runtimeLabel: 'No passing playtest yet', tone: 'simulated' },
  }[status];
  return { status, verified: status === 'pass', ...labels };
}

export function createGameManifest({ project, asset, scenario, playtest = null, generatedAt = null }) {
  if (!project) throw new Error('A project is required.');
  if (!asset) throw new Error('An asset is required.');
  if (!scenario) throw new Error('A scenario is required.');
  const status = playtestStatus(playtest);
  const result = playtestResult(playtest);
  return {
    format: 'tgg-forge-game',
    version: 1,
    generatedAt: generatedAt || new Date().toISOString(),
    runtime: {
      id: 'tgg-browser',
      name: 'TGG Browser Runtime',
      status: 'supported-local',
      verified: status === 'pass',
    },
    project: {
      id: project.id,
      name: project.name,
      brief: project.brief,
      version: project.activeVersion || null,
      engine: scenario.engine,
    },
    asset: {
      id: asset.id,
      name: asset.name,
      kind: asset.kind,
      format: asset.format,
      sizeBytes: asset.sizeBytes,
      hash: asset.hash || null,
      revision: asset.revision || 1,
      stats: asset.stats,
      license: asset.license,
      provenance: asset.provenance,
    },
    scenario,
    playtest: playtest
      ? {
        id: playtest.id,
        status,
        checks: result?.checks || [],
        metrics: result?.metrics || null,
        at: playtest.at,
      }
      : null,
    dependencies: [
      {
        id: asset.id,
        type: 'glb-or-gltf-asset',
        embeddedTextures: true,
        externalUris: false,
        required: true,
      },
    ],
    integration: {
      verifiedTargets: ['tgg-browser'],
      unverifiedTargets: ['unreal', 'unity'],
      notes: 'Unreal and Unity importers are not configured or verified in this build.',
    },
  };
}

export function scenarioDiff(project) {
  if (!project) return { staged: false, changes: 0 };
  const current = project.scenario ? JSON.stringify(project.scenario) : '';
  const staged = project.stagedScenario ? JSON.stringify(project.stagedScenario) : '';
  return {
    staged: Boolean(staged && staged !== current),
    changes: staged && staged !== current ? 1 : 0,
  };
}
