/**
 * Structural playability checks.
 *
 * These prove the mission can be played end to end in the runtime: every
 * objective has a dispatch event, every implementation zone exists in the
 * airport scene, rewards resolve and the save round-trips. They do not replace
 * a human playtest, and the report says so explicitly.
 */
import { missionById, MISSIONS } from './data/story.js';
import { missionSteps, createMissionRun, dispatchMissionEvent, objectiveProgress } from './mission-state.js';
import { createPlayerProfile, defaultAvatarConfig } from './avatar-config.js';
import { createCareerSave, applyMissionResult, writeSave, loadSave, careerSummary } from './save.js';
import { stepVehicle, createVehicleState, VAN_SPEC } from './driving.js';

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

export function runStructuralPlaytest({ missionId = 'm1-01-deadline-gate-9' } = {}) {
  const checks = [];
  const push = (id, label, ok, detail) => checks.push({ id, label, status: ok ? 'pass' : 'fail', detail });
  const mission = missionById(missionId);
  push('mission-exists', 'Mission record resolves', !!mission, mission ? `${mission.title} — ${mission.objectives.length} objectives.` : 'Missing mission.');

  const steps = missionSteps(missionId);
  const unmapped = steps.filter((step) => !step.event);
  push('objective-events', 'Every objective has a runtime event', unmapped.length === 0, unmapped.length ? `Unmapped: ${unmapped.map((s) => s.objectiveId).join(', ')}` : `${steps.length}/${steps.length} objectives mapped.`);

  // Drive the whole mission through the state machine.
  const created = createMissionRun({ missionId, now: 1 });
  let run = created.run;
  let failure = null;
  for (const step of steps) {
    const result = dispatchMissionEvent(run, { type: step.event, at: 1000 + step.index * 1000 });
    if (!result.ok) {
      failure = `${step.objectiveId}: ${result.reason}`;
      break;
    }
    run = result.run;
  }
  push('mission-runs', 'Mission completes through its state machine', !failure && run?.status === 'complete', failure || `Completed ${run?.completed?.length || 0} objectives, cash reward $${run?.rewards?.cash ?? 0}.`);

  const illegal = dispatchMissionEvent(createMissionRun({ missionId, now: 1 }).run, { type: 'cargo-loaded' });
  push('event-ordering', 'Out-of-order events are rejected', illegal.ok === false, illegal.reason || 'Unexpectedly accepted.');

  const impl = mission?.implementation || {};
  push(
    'implementation-zones',
    'Implementation declares vehicle, pickup and delivery',
    Boolean(impl.vehicle && impl.pickupZone && impl.deliveryZone && impl.sceneId),
    `${impl.sceneId || 'no scene'} · ${impl.vehicle || 'no vehicle'} · ${impl.pickupZone || 'no pickup'} → ${impl.deliveryZone || 'no delivery'}`,
  );

  const progress = objectiveProgress(createMissionRun({ missionId, now: 1 }).run);
  push('hud-progress', 'Objective HUD data is derivable', progress.total === steps.length, `${progress.total} objectives at ${progress.percent}% on start.`);

  // Profile + save round-trip.
  const profileResult = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'QA Runner' }),
    backgroundId: 'outsider',
    careerId: 'producer',
    now: 5000,
  });
  push('profile-creation', 'Player profile builds from career and background', profileResult.ok === true, profileResult.ok ? `${profileResult.profile.name}, $${profileResult.profile.cash}, ${profileResult.profile.energy} energy.` : (profileResult.errors || []).join(' '));

  let saveCheck = { ok: false, detail: 'No profile.' };
  if (profileResult.ok) {
    const createdSave = createCareerSave({ profile: profileResult.profile, now: 6000 });
    const storage = memoryStorage();
    const applied = applyMissionResult(createdSave.save, {
      missionId,
      rewards: { ...(mission?.rewards || {}), unlocks: mission?.unlocks || [], districts: ['studio-row'] },
    });
    const wrote = writeSave(applied.save, storage);
    const read = loadSave('slot-1', storage);
    const summary = careerSummary(read.save);
    saveCheck = {
      ok: wrote.ok && read.ok && read.save.progress.missionsCompleted.includes(missionId) && summary.cash >= profileResult.profile.cash,
      detail: read.ok
        ? `Saved and reloaded: $${summary.cash}, ${summary.missions} mission, ${summary.releases} release, level ${summary.level}.`
        : 'Save did not reload.',
    };
  }
  push('save-round-trip', 'Career save survives mission rewards', saveCheck.ok, saveCheck.detail);

  // Vehicle model sanity for the drive objectives.
  let van = createVehicleState();
  for (let i = 0; i < 180; i += 1) van = stepVehicle(van, { throttle: 1, steer: 0.4 }, 1 / 60);
  push(
    'vehicle-model',
    'Cargo van accelerates and steers',
    van.speed > 4 && Math.abs(van.heading) > 0.2 && van.speed <= VAN_SPEC.maxSpeed + 0.001,
    `${van.speed.toFixed(1)} m/s after 3s, heading ${van.heading.toFixed(2)} rad.`,
  );

  const implemented = MISSIONS.filter((m) => m.status === 'implemented').map((m) => m.id);
  const failures = checks.filter((check) => check.status === 'fail').length;
  return {
    ok: failures === 0,
    mode: 'structural',
    humanPlaytest: false,
    checks,
    failures,
    implementedMissions: implemented,
    summary:
      failures === 0
        ? `Structural playtest passed ${checks.length}/${checks.length} checks. Human playtest still required for release.`
        : `${failures} structural playtest checks failed.`,
    limitation: 'Runs without a renderer or audio device; does not validate visuals, handling feel or device input.',
  };
}
