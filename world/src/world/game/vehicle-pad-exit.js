/** One B/Y request owns braking until stop, never a repeated exit command.
 * The latch continues sampling while menus/doors own input, so a held menu
 * button cannot become a fresh driving command when gameplay resumes.
 */
export function createVehiclePadExit() {
  let exitHeld = false;
  let cameraHeld = false;
  let stopping = false;
  return {
    sample(pad, { driving = false, blocked = false, entering = false, exiting = false } = {}) {
      const exitDown = Boolean(pad?.leaveVehicle);
      const cameraDown = Boolean(pad?.vehicleCamera);
      const exitEdge = exitDown && !exitHeld;
      const cameraEdge = cameraDown && !cameraHeld;
      exitHeld = exitDown;
      cameraHeld = cameraDown;
      if (!pad || !driving || blocked || exiting) {
        stopping = false;
        return false;
      }
      if (exitEdge) stopping = true;
      return !entering && !stopping && cameraEdge;
    },
    get stopping() { return stopping; },
    cancel() { stopping = false; },
    takeAtStop(speed, { entering = false, exiting = false } = {}) {
      if (!stopping || entering || exiting || !Number.isFinite(speed) || Math.abs(speed) > 0.02) return false;
      stopping = false;
      return true;
    },
  };
}

/** Keep existing route/objective text, but don't advertise the desktop exit
 * binding over the controller's corner prompt. */
export function vehiclePadPrompt(text, stopping = false) {
  if (stopping) return 'Stopping to exit';
  const before = String(text || '')
    .replace(/(?: · )?(?:Press )?E to get out(?: · )?/i, ' · ')
    .replace(/^(?: · )+|(?: · )+$/g, '');
  return [before, 'B / Y Exit', 'RS Camera'].filter(Boolean).join(' · ');
}
