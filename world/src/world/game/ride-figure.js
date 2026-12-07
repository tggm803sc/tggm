/**
 * The fare's passenger, drawn.
 *
 * `passenger-walk.js` decides where the person is; this file only puts an
 * authored figure there and plays the right clip. The figure is one of the
 * licensed cast outfits the district already uses, loaded once and parented to
 * the street root, so a passenger costs no new asset and stands in the same
 * light as everyone else on the pavement.
 */
import { createAuthoredFigure, loadAuthoredCharacter } from './characters.js';
import { passengerVisible } from '../passenger-walk.js';

export function createRidePassengerFigure({ root = null, outfit = 'male-hoodie', seed = 41 } = {}) {
  let figure = null;
  let loading = null;
  let disposed = false;

  function ensure() {
    if (figure || loading || disposed || !root) return;
    loading = loadAuthoredCharacter(outfit)
      .then((resource) => {
        if (disposed) return;
        figure = createAuthoredFigure({ resource, proxySeed: seed });
        figure.lod.visible = false;
        root.add(figure.lod);
      })
      .catch((error) => console.warn('[TGG World] ride passenger', error));
  }

  /**
   * Point the figure at the walk state. A passenger who is seated or gone is
   * not drawn at all rather than parked in the road, and a missing asset never
   * stalls the fare.
   */
  function apply(state, delta = 0) {
    if (!passengerVisible(state)) {
      if (figure) figure.lod.visible = false;
      return;
    }
    ensure();
    if (!figure) return;
    figure.lod.visible = true;
    figure.lod.position.set(state.x, 0, state.z);
    figure.lod.rotation.y = state.heading;
    figure.setRole(state.moving ? 'walk' : 'idle');
    figure.mixer.update(Math.max(0, Math.min(0.1, Number(delta) || 0)));
  }

  function dispose() {
    disposed = true;
    if (figure && root) root.remove(figure.lod);
    figure = null;
  }

  return {
    apply,
    dispose,
    get ready() {
      return !!figure;
    },
  };
}
