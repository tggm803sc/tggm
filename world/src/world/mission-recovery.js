/**
 * TGG World — getting out of a mission that will not finish.
 *
 * A player whose fare, crate or checkpoint broke had no exit: the menu's only
 * door led back into the same mission. These are the safe moves, and every one
 * of them is a label change plus a scene choice — none of them edits money,
 * progress, missions completed or the garage.
 *
 * Pure save math. `main.js` performs the scene change the answer asks for.
 */
import { readEntry } from './entry.js';

function withEntry(save, entry, at = Date.now()) {
  return { ...save, world: { ...(save.world || {}), entry }, modified: at };
}

/**
 * What the recovery menu should offer this save.
 *
 * `stuck` is true whenever the save is inside the campaign or a mission, which
 * includes every career created before the entry split existed: those reads
 * come back as `campaign` with Gate 9 attached.
 */
export function recoveryState(save) {
  if (!save) {
    return { stuck: false, missionId: null, suspendedMission: null, mode: null, options: [], line: 'No career loaded.' };
  }
  const entry = readEntry(save);
  const inMission = entry.mode === 'campaign' || entry.mode === 'mission';
  const missionId = entry.missionId || (entry.legacy ? 'm1-01-deadline-gate-9' : null);
  const suspended = entry.suspendedMission || null;
  const options = [
    {
      id: 'suspend',
      label: 'Leave the mission and enter free roam',
      line: 'Nothing is completed and nothing is lost. The mission stays on the board.',
      enabled: inMission,
    },
    {
      id: 'resume',
      label: 'Resume the suspended mission',
      line: suspended ? `Picks up ${suspended}.` : 'No mission is suspended.',
      enabled: !!suspended,
    },
    {
      id: 'restart',
      label: 'Restart the mission from its opening',
      line: missionId ? 'Re-enters the mission from the start. Rewards already earned are not paid twice.' : 'No mission to restart.',
      enabled: !!missionId,
    },
    {
      id: 'menu',
      label: 'Return to the main menu',
      line: 'The career stays exactly as it is.',
      enabled: true,
    },
  ];
  return {
    stuck: inMission,
    mode: entry.mode,
    missionId,
    suspendedMission: suspended,
    options,
    line: inMission
      ? `You are inside ${missionId || 'a mission'}. You can step out into the city without losing anything.`
      : 'No mission is blocking the city.',
  };
}

/** Step out of the mission into the open world. Money and progress untouched. */
export function suspendMission(save, at = Date.now()) {
  const entry = readEntry(save);
  if (entry.mode !== 'campaign' && entry.mode !== 'mission') {
    return { ok: false, reason: 'There is no mission to suspend.', save };
  }
  const missionId = entry.missionId || entry.suspendedMission || null;
  const next = withEntry(
    save,
    {
      ...entry,
      mode: 'free-roam',
      missionId: null,
      suspendedMission: missionId,
      suspendedAt: at,
    },
    at,
  );
  return {
    ok: true,
    save: next,
    missionId,
    line: missionId ? `Mission suspended · ${missionId} is still on the board` : 'Mission suspended · the city is open',
  };
}

/** Put the suspended mission back in the entry block and hand it to the caller. */
export function resumeMission(save, at = Date.now()) {
  const entry = readEntry(save);
  if (!entry.suspendedMission) return { ok: false, reason: 'No mission is suspended.', save };
  const missionId = entry.suspendedMission;
  const next = withEntry(save, { ...entry, mode: 'campaign', missionId, suspendedMission: null }, at);
  return { ok: true, save: next, missionId, line: `Resuming ${missionId}` };
}

/** Which mission a restart means, if any. */
export function restartTarget(save) {
  const entry = readEntry(save);
  return entry.missionId || entry.suspendedMission || null;
}

/**
 * Leave a mission without marking it complete.
 *
 * Deliberately does not touch `progress.missionsCompleted`: a player who steps
 * out of a broken mission has not finished it, and paying them for leaving is
 * the same lie as resetting them.
 */
export function abandonToMenu(save) {
  const entry = readEntry(save);
  return {
    ok: true,
    save: withEntry(save, {
      ...entry,
      missionId: null,
      suspendedMission: entry.suspendedMission || entry.missionId || null,
    }),
    line: 'Returned to the menu · the career is unchanged',
  };
}
