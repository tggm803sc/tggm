import { advanceCargoMission, cargoMissionObjective } from './cargo-mission.js';

/**
 * Resolve one proximity interaction for the Salt Flats cargo mission.
 *
 * Gameplay owns the vehicle and HQ checks; this adapter only accepts the
 * cargo van, preventing the ordinary Act I coupe from completing freight work.
 * It returns a new state and never mutates the caller's mission state.
 */
export function interactWithCargoMission({
  state,
  position,
  zones,
  vehicleType,
  atTggHq = false,
}) {
  if (vehicleType !== 'cargo-van') {
    return {
      changed: false,
      state,
      event: null,
      reason: 'cargo-van-required',
      objective: cargoMissionObjective(state),
    };
  }

  let event = null;
  if (
    state?.stage === 'load-cargo' &&
    zones?.cargoPickup?.contains?.(position)
  ) {
    event = 'cargo-loaded';
  } else if (
    state?.stage === 'deliver-to-airport' &&
    zones?.freightHandoff?.contains?.(position)
  ) {
    event = 'cargo-delivered';
  } else if (state?.stage === 'return-van' && atTggHq === true) {
    event = 'van-returned';
  }

  if (!event) {
    return {
      changed: false,
      state,
      event: null,
      reason: 'no-interaction',
      objective: cargoMissionObjective(state),
    };
  }

  const result = advanceCargoMission(state, event);
  return {
    ...result,
    event: result.changed ? event : null,
    objective: cargoMissionObjective(result.state),
  };
}
