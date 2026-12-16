/**
 * Hooks for the browser gates in `scripts/`.
 *
 * Seeding a career goes through the game's own save writer, which is safe
 * because a gate runs in a throwaway Playwright browser context, never in the
 * player's profile. When the gate loads this module it refuses to boot a second
 * copy of `main.js`: the copy that boots is the page's own, and only that copy
 * can install the screen hook.
 */
import { createCareerSave, loadSave, writeSave } from './save.js';

export { createCareerSave, loadSave, writeSave };

const main = { openCollection: null, adoptSave: null };

export function installGateHooks(hooks) {
  Object.assign(main, hooks);
}

export const gate = {
  /** Write a disposable career into this browser profile, with one garage car. */
  seedCareer(profile = { id: 'phase6-gate', name: 'Phase 6 Gate', careerId: 'music', districtId: 'runway', vehicleId: 'family-sedan' }) {
    const created = createCareerSave({ profile, vehicleId: profile.vehicleId });
    if (!created.ok) return { ok: false, message: created.message };
    const written = writeSave(created.save, undefined, { force: true });
    return written.ok ? { ok: true, revision: written.save.revision, slot: written.save.slot } : written;
  },

  /** What the profile holds right now, for the gate's report. */
  careerOnScreen() {
    const loaded = loadSave('slot-1');
    if (!loaded.save) return null;
    return {
      slot: loaded.save.slot,
      name: loaded.save.profile?.name ?? null,
      vehicle: loaded.save.world?.garage?.activeVehicleId ?? null,
    };
  },

    /** True once main.js has booted and installed its screen hook. */
  get ready() {
    return !!main.openCollection;
  },

  /** The Vehicle Collection screen, exactly as the main menu opens it. */
  openCollection(mode = 'change') {
    if (!main.openCollection) throw new Error('main.js has not installed its gate hooks');
    return main.openCollection(mode);
  },

  /**
   * Continue, exactly as the main menu's Continue button calls it. A production
   * build has no `#debug` surface, so a gate that needs the live game (the drive
   * gate) starts it the way a player does instead of relying on menu DOM.
   */
  continueLife() {
    if (!main.continueLife) throw new Error('main.js has not installed its gate hooks');
    return main.continueLife();
  },
};

export default gate;
/**
 * The save module's own read and write, for a gate that has to seed a career
 * with a specific car and then confirm what the game will load.
 */
gate.saves = { loadSave, writeSave, SAVE_KEY: 'tgg-world:saves:v1' };

if (typeof window !== 'undefined') window.__TGG_GATE__ = gate;
