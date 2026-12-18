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
import { buildSeatedCastClip } from './identity-library.js';
import { createOccupantFit } from './occupant-fit.js';
import { passengerVisible } from '../passenger-walk.js';

export function createRidePassengerFigure({ root = null, outfit = 'male-hoodie', seed = 41, seatSupport = false } = {}) {
  let figure = null;
  let loading = null;
  let disposed = false;
  let fit = null;

  function ensure() {
    if (figure || loading || disposed || !root) return;
    loading = loadAuthoredCharacter(outfit)
      .then((resource) => {
        if (disposed) return;
        // The modular pedestrian library ships no seated role. Reuse the
        // player's licensed-rig seated clip on this very same mesh and mixer.
        const seated=seatSupport?buildSeatedCastClip(resource):null;
        if(seatSupport&&!seated)return;
        const fitted=seated?{...resource,roleClip:role=>role==='sit'?seated:resource.roleClip(role)}:resource;
        figure = createAuthoredFigure({ resource:fitted, proxySeed: seed });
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
    if (!passengerVisible(state)&&!(state?.regional&&state.phase!=='gone')) {
      if (figure) figure.lod.visible = false;
      return;
    }
    ensure();
    if (!figure) return;
    figure.lod.visible = true;
    figure.lod.position.set(state.x, state.y||0, state.z);
    // The lower LOD is a standing actor: never swap it into a seat.
    const sits=!!state.regional&&['seating','seated'].includes(state.phase);
    const inCabin=sits||!!state.regional&&state.phase==='stepping-out';
    figure.lod.autoUpdate=!inCabin;
    if(inCabin)for(const level of figure.lod.levels)level.object.visible=level.object===figure.model;
    figure.lod.rotation.x=state.pitch||0;
    figure.lod.rotation.z=state.roll||0;
    figure.lod.rotation.y = state.heading;
    if(!sits&&fit){fit.reset();fit=null;}
    figure.setRole(sits?'sit':state.moving?'walk':'idle',{fade:.18});
    figure.mixer.update(Math.max(0, Math.min(0.1, Number(delta) || 0)));
    if(state.phase==='seated'&&state.fit?.spec){
      fit ||= createOccupantFit({figure,seatFit:state.fit.spec,seatId:state.fit.seat.id});
      fit?.applyPose({footTargets:state.fit.feet,handTargets:state.fit.hands,kneePole:state.fit.pole});
    }
  }

  function dispose() {
    disposed = true;
    figure?.dispose();
    figure = null;
  }

  return {
    ensure,
    apply,
    dispose,
    get visible(){return !!figure?.lod.visible;},
    get role(){return figure?.role??null;},
    get ready() {
      return !!figure;
    },
  };
}
