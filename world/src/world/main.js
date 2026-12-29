import './game/chester-bus.css';
import { settleChesterBus } from './game/chester-bus-service.js';
import { applyExtendedPilotEvent, completeExtendedCourtReceipt, extendedPilotPlan, extendedPilotProgress } from './game/extended-carolinas-cast-pilot.js';
import { applyPilotCastEvent } from './game/carolinas-cast-pilot.js';
import { applyProAmGame, startNextProAmSeason } from './pro-am-league.js';
import { keepChesterRehearsal } from './life/chester-rehearsal.js';
import { applyActionOpening } from './action-opening.js';
import { settleLiveCityEvent } from './live-city-events.js';
import './game/live-city-event-overlay.css';
import { isChesterWalkInOrder } from './life/chester-walk-in-shops.js';
import { applyChesterErrand } from './life/chester-main-street-errand.js';
import { doActivity } from './life/city-activities.js';
import { commitChesterCareerStep } from './chester-career-route.js';
import './game/chester-career-route.css';
import { commitChesterRefuel } from './life/chester-fuel-bay.js';
import './game/crew-meet-panel.css';
import { settleCrewMeetRace } from './crew-night-meets.js';
import { chooseLifetimeAspiration, refreshMastery } from './life/mastery.js';
import { applyProceduralStory, settleProceduralStory } from './procedural-stories.js';
import { applyNextAlbums } from './story/next-albums-chapters.js';
import { advanceCustomMusicRollout, trackCustomMusicRollout } from './story/custom-music-rollout.js';
import { applyDarkDays } from './story/dark-days.js';
import { finishChesterCooking } from './life/home-cooking.js';
import './game/world-radio.css';
import { worldRadioStation } from './game/world-radio-program.js';
import { applyCrewHangout } from './crew-hangouts.js';
import { addWorldReaction, recordReleasedTracks, recordCypherWin, recordPickupWin, recordI77Milestone } from './life/world-reactions.js';
import { mountUnrealExport } from './ui/unreal-export.js';
import { FAMILY_FOYER_ENTRY } from './life/chester-property-layout.js';
import { applySeatedActivity } from './life/seated-activities.js';
import { settleResidencyShow } from './uptown-residency.js';
import { applyMogulAction, readMogul } from './mogul-empire.js';
import { applyStorefrontAction, storefrontIdFromUnit } from './storefront-empire.js';
import { completeBatchBConvoy } from './batch-b-convoy.js';
import { reserveStreetballStake, settleStreetballGame, tickStreetballCarryover } from './streetball.js';
import { equipStreetballGear, unequipStreetballGear } from './streetball-merch.js';
import "../act2-director.css";
import "../act2-gram.css";
import "../act2-radio.css";
import "../act2-cypher-battle.css";
import { settleCypherBattle } from '../act2-cypher-battle-state.js';
import './ui/streetball-court.css';
import './ui/streetball-boutique.css';
import { mountMindset } from './game/digital-mindset-panel.js';
import { advanceMindset } from './digital-mindset.js';
const mindsetPreview = new URLSearchParams(location.search).get('mission-preview') === 'digital-mindset';
import './game/coop-panel.css';
import { mountCoopPanel } from './game/coop-session.js';
import { mountGameplayCapture } from './game/gameplay-capture.js';
import { awaitingStarterGarageDeparture, recordStarterGarageDeparture } from './entry.js';
/**
 * TGG World — application bootstrap.
 *
 * A separate page inside the TGG Creative Universe app. It owns its project
 * document and career saves and never touches the studio scene, the frozen RC
 * or any release artifact.
 */
import './world.css';
import './visual-2027.css';
import './ui/tgg-theme.css';
import './ui/menu-2027.css';
import './ui/game-shell-2027.css';
// Browser-only stylesheets. They live here, in the single application entry,
// rather than inside gameplay modules: the session and its overlays are loaded
// directly by the Node test runner, which cannot resolve a `.css` import.
import './ui/cinematics-2027.css';
import './ui/mystic-2027.css';
import './game/studio-2027.css';
import './game/surreal-video.css';
import './ui/stadium-director.css';
import './game/mogul-panel.css';
import { app, loadPrefs } from '../core/state.js';
import { bootstrapWorldProject } from './bootstrap.js';
import { saveWorldProject, worldSummary } from './schema.js';
import { addRelease, applyMissionResult, careerSummary, createCareerSave, deleteSave, loadSave, writeSave } from './save.js';
import { transactSideHustle } from './side-hustles.js';
import { applyAdrenalineWallet } from './adrenaline-open-road.js';
import { beginRivalRace, readRivalBackup, rivalRaceOffers, settleRivalRace } from './act2-rival-race.js';
import {
  clearAlerts,
  ensurePhone,
  logCall,
  markAlertRead,
  markAlertsRead,
  markThreadRead,
  pushAlert,
  receiveMessage,
  sendMessage,
} from './phone.js';
import { VENUES, venueById } from './venues.js';
import { checkFollowUp, readMusic, settleReleaseDay } from './releases.js';
import { CROWN_GUARANTEE } from './crown-show.js';
import { acceptSupportOffer, declineSupportOffer, ensureSupportOffers } from './support-slots.js';
import { promoterStandings } from './live-circuit-state.js';
import { NORTHSIDE_LABEL } from './label-deal.js';
import { promotionReaction, resolvePromotionDay } from './press-house.js';
import { SECOND_SINGLE, SECOND_SINGLE_ID, advanceSecondSingle, startSecondSingle } from './second-single.js';
import { applyDecision } from './day4-missions.js';
import { applyCareerWork, applySideWork, careerWork, switchCareer } from './careers.js';
import { applyCareerActivity } from './career-loops.js';
import {
  acceptBooking,
  bookingNight,
  completeBooking,
  declineBooking,
  ensureBookings,
  greetBookingArrival,
} from './bookings.js';
import { applyProFitment } from './pro-tuning.js';
import { activeVehicleId, addWear, applyRefuel, applyRepair, burnFuel, impactWear, installGarageRim, installGarageTune, paintVehicle } from './garage.js';
import { dealershipAction } from './dealer-actions.js';
import {
  acceptRequest as acceptRideRequest,
  startAirportHustle,
  readRide,
  arrivePickup,
  settleCabinFare,
  cancelActive as cancelActiveRide,
  completeActiveRide,
  refreshBoard as refreshRideBoard,
  setOnline as setRideOnline,
} from './tgg-ride.js';
import { endRush, readRush, recordRushFare, startRush } from './city-rush.js';
import {
  acceptContract,
  assignDriver,
  buyVehicle as buyTransportVehicle,
  chargeVehicle as chargeTransportVehicle,
  completeContract,
  foundCompany,
  readEmpire,
  recruitDriver,
  runPayroll,
  serviceVehicle as serviceTransportVehicle,
} from './transport-empire.js';
import { applyAvatarToSave, levelForXp } from './avatar-config.js';
import { playChesterHaircut } from './game/chester-haircut.js';
import { isHomeWardrobeOutfit, nextHomeOutfit } from './game/home-physical-controls.js';
import {
  acceptOpportunity,
  declineOpportunity,
  ensureOpportunities,
  settleOpportunityAfterVenueWork,
} from './opportunities.js';
import { createHud } from './game/hud.js';
import { createPlaytestRecorder } from './game/playtest-recorder.js';
import { mountPlaytestStudio } from './ui/playtest-studio.js';
import { createSession } from './game/session.js';
import { createAudio } from './game/audio.js';
import { detectProfile, webglSupported } from './game/engine.js';
import { effectiveDisplayProfile, normalizeDisplayProfile, uiScaleFor } from './display.js';
import { enterFullscreen } from './fullscreen.js';
import { isFullscreenLaunch, launchMissionId } from './launch.js';
import { buildAutoRoute } from './auto-route.js';
import { missionAvailable } from './progression.js';
import { mountMenu } from './ui/menu.js';
import { downloadUniverseProfile } from './universe-profile-export.js';
import { confirmNewLife } from './ui/new-life-confirm.js';
import { openMysticAdventure } from './ui/mystic.js';
// The story's own cutscenes are the session's (`cinematic-sequences.js`); this
// module is the authoring engine behind the timeline editor and its previews.
import { createTimeline, creditsTimeline } from './ui/cinematics.js';
import { openLifeHub } from './ui/life-hub.js';
import { advanceNeeds } from './life/needs.js';
import { finishBodyCare } from './life/body-care.js';
import { laundryMenu, useLaundry } from './life/apartment-laundry.js';
import { buyChesterGrocery, CHESTER_GROCERIES, eatChesterGrocery, eatHomeGrocery, isChesterMarketOpen, readChesterGroceries } from './life/chester-market.js';
import { eatFamilyMeal, FAMILY_MOTHER, finishFamilySupper, finishFamilyTv, talkToFamily } from './life/family-visits.js';
import { buyUptownPlaza } from './life/uptown-plaza.js';
import { buyRoadsideFood } from './life/roadside-food.js';
import { buyRestaurantMeal } from './life/restaurant-meals.js';
import {
  defaultWildRun,
  activatePedestal as wildActivatePedestal,
  encounter as wildEncounter,
  openChest as wildOpenChest,
  takeSeal as wildTakeSeal,
} from './mystic/wild3d.js';
import { markDiscovered as markMysticDiscovered, recordClear as recordMysticClear } from './mystic/save.js';
import {
  collectKeys as apartmentCollectKeys,
  moveInStep as apartmentMoveInStep,
  readApartment,
  setupStudio as apartmentSetupStudio,
  signLease as apartmentSignLease,
} from './life/apartments.js';
import { playApartmentSound } from './life/apartment-sound.js';
import { finishFirstNight, firstNightArrival, firstNightClosureStatus } from './life/apartment-first-night.js';
import { changeFamilyFixtures } from './life/family-fixtures.js';
import { changeRoom, ownsBuildZone } from './life/furniture-room.js';
import { useBuiltObject } from './game/tgg-built-object-use.js';
import { completeTrip, createTrip, runTrip } from './life/travel.js';
import { greetApartmentNeighbor, inviteApartmentNeighbor, adventureReturnScene } from './life-interactions.js';
import { continueDecision } from './entry.js';
import { readWorldPosition, withWorldPosition } from './world-position.js';
import { applyWorldTour } from './world-tour.js';
import { roadLinksFor } from './world-road-links.js';
import { applyLiveSetting, syncInterfaceSave } from './interface-live-state.js';
import { recordStoryStart, recordStoryCompletion, storyFreeRoam, storyOffer } from './story-journey.js';
import { installGateHooks } from './gate-hooks.js';
import { mountVehiclePicker } from './ui/vehicle-picker.js';
import {
  chooseVehicle,
  collectOpeningKit,
  recordStarterPorchDeparture,
  completeMovingDay,
  enterCampaign,
  enterFreeRoam,
  isNewLife,
  leaveParentsHouse,
  movingDayState,
  readEntry,
  skipMovingDay,
} from './entry.js';
import { recoveryState, restartTarget, resumeMission, suspendMission } from './mission-recovery.js';
import { mountCreation } from './ui/creation.js';
import { openWorldMap } from './ui/world-map.js';
import { openInventory } from './ui/inventory.js';
import { openCareerSelect } from './ui/career-select.js';
import { openSettings } from './ui/settings-2027.js';
import { attachMenuAudio, leaveMenuPlaylist, menuScore, mountMenuPlaylist } from './ui/menu-score.js';
import './ui/cinematic-2027.css';
import './ui/cinematic-timeline.css';
import { isTimelinePreviewing, openTimelineEditor, starterTimeline } from './ui/cinematic-timeline.js';
import { replaceSequenceLiteral, sequenceToTimeline, toSequenceSource } from './ui/cinematic-authoring.js';
import './ui/photo-2027.css';
import { CINEMATIC_SEQUENCES, identSequenceFor } from './game/cinematic-sequences.js';
import { installController } from './game/controller.js';
import { openPhotoMode } from './ui/photo-mode.js';
import { openAvatarStudio } from './ui/avatar-studio.js';
import { openAssetLibrary } from './ui/asset-library.js';
import { wardrobeToSave } from './avatar/wardrobe.js';
import { mountDashboard } from './ui/dashboard.js';
import { mountAgency } from '../agency/ui/hq.js';
import { loadAgency, resetAgency, saveAgency } from '../agency/store.js';
import {
  cancelProject as cancelAgencyProject,
  checkpoint as checkpointAgencyProject,
  createProject as createAgencyProject,
  deliverProject as deliverAgencyProject,
  dispatch as dispatchAgencyTasks,
  executeTask as executeAgencyTask,
  integrateProject as integrateAgencyProject,
  reassignTask as reassignAgencyTask,
  resumeProject as resumeAgencyProject,
  reviewTask as reviewAgencyTask,
  runProject as runAgencyProject,
} from '../agency/workflow.js';
import * as ClientOps from '../agency/clients.js';
import {
  approveGate,
  refineStageWithProvider,
  requestRevision,
  runReadyStages,
  runStage,
  withdrawGate,
} from './director.js';
import { artifactToText } from './pipeline.js';
import { missionById, MISSIONS } from './data/story.js';
import { resetWorldProduction } from './bootstrap.js';
import { completeJSON, providerReady, providerStatus, setProvider } from '../ai/providers.js';
import {
  createRunController,
  executeTaskWithProvider,
  providerReady as agencyProviderReady,
  providerRoute,
  runProjectWithProvider,
  syncProviders,
} from '../agency/provider.js';
import { executionMode } from '../agency/workflow.js';
import { h } from '../ui/dom.js';

const root = document.getElementById('world-root');
const RUNTIME = {
  project: null,
  save: null,
  session: null,
  hud: null,
  audio: null,
  dash: null,
  agency: null,
  agencyView: null,
  clients: null,
  agencyMessage: '',
  agencyBusy: false,
  agencyRun: createRunController(),
  lastMission: 'free-roam',
  staleWarned: false,
  lifeHub: null,
  wild: null,
  wildReturn: null,
  photo: null,
  playtest: null,
  controller: null,
};

import { recordMayaTerms, MAYA_TAKE_MISSION_ID } from './maya-story.js';
import { validFirstTakeProof } from './game/sequencer.js';
import { CHAPTER_EIGHT_DECISIONS, CHAPTER_EIGHT_PRODUCER_MISSION, PRODUCER_CREDIT_CHOICES, recordChapterEightChoice } from './chapter-eight.js';
import { CHAPTER_NINE_DECISIONS, CHAPTER_NINE_PRODUCER_MISSION, EXECUTIVE_ROOM_CHOICES, recordChapterNineChoice } from './chapter-nine.js';
import { publishConsoleMaster } from './releases.js';
import { settleSurrealVideo } from './surreal-video.js';
import { saveStudioSession } from './studio-sessions.js';
import { syncMayaThread } from './maya-phone.js';

function withStoryFlags(save, flags) {
  if (!save) return save;
  return {
    ...save,
    world: {
      ...(save.world || {}),
      story: {
        ...(save.world?.story || {}),
        flags: { ...(save.world?.story?.flags || {}), ...flags },
      },
    },
  };
}

function persistSave({ force = false, positionOverride, storageOverride, clockOverride } = {}) {
  if (!RUNTIME.save) return { ok: false };
  const worldBeforeMastery=RUNTIME.save.world;
  const mastery=refreshMastery(RUNTIME.save);
  const creditedMastery=mastery!==RUNTIME.save;
  if(creditedMastery)RUNTIME.save.world=mastery.world;
  // The live clock is the truth, not the hour the last write happened to catch.
  // Stamp it before writing so a reload, and the opportunity board, restart from
  // the hour the player actually reached.
  const clock = clockOverride ?? RUNTIME.session?.clock?.();
  if (clock && Number.isFinite(clock.hour) && Number.isFinite(clock.day)) {
    RUNTIME.save.world = { ...(RUNTIME.save.world || {}), hour: clock.hour, day: clock.day };
  }
  if (!force && RUNTIME.session) {
    const position = positionOverride === undefined ? RUNTIME.session.worldPosition?.() : positionOverride;
    if (position !== undefined && !(position === null && mindsetPreview && RUNTIME.session.digitalMindsetContext?.().insideStudio)) RUNTIME.save.world = withWorldPosition(RUNTIME.save,position).world;
  }
  const result = writeSave(RUNTIME.save, storageOverride, { force });
  if (result.ok) {
    // Adopt the slot's revision in place so this tab's next write is not stale
    // and the save object every open panel holds stays current.
    RUNTIME.save.revision = result.save.revision;
    RUNTIME.staleWarned = false;
    return result;
  }
  if (creditedMastery)RUNTIME.save.world=worldBeforeMastery;
  if (!result.stale) {
    console.warn('[TGG World] save failed', result.message);
    return result;
  }
  if (!RUNTIME.staleWarned) {
    RUNTIME.staleWarned = true;
    console.warn('[TGG World] save refused: this tab holds older progress', result.message);
    RUNTIME.hud?.showToast?.(result.message, 5);
  }
  return result;
}

function withCityCallBonus(save,event,context) {
  if(!context || context.free!==true || !event) return save;
  const win=settleProceduralStory(save,event,context);
  return win.ok?pushAlert(win.save,{kind:'job',title:'City Call complete',body:win.line,section:'cityCalls'}):save;
}

function persistProject() {
  if (!RUNTIME.project) return { ok: false };
  const result = saveWorldProject(RUNTIME.project);
  if (!result.ok) console.warn('[TGG World] production save failed', result.message);
  return result;
}

function clearRoot() {
  leaveMenuPlaylist();
  menuScore.stop();
  teardownGame();
  root.querySelectorAll('.w-fullscreen-btn').forEach((button) => button.destroy?.());
  root.innerHTML = '';
}

let disposeCoopPanel;
let disposeGameplayCapture;
let couchSession=null,couchLoad=0;
let disposeMindset;
function teardownGame() {
  couchLoad++;
  couchSession?.destroy();
  couchSession=null;
  RUNTIME.playtest?.destroy();
  RUNTIME.playtest = null;
  disposeMindset?.();
  disposeMindset = null;
  disposeGameplayCapture?.();
  disposeGameplayCapture = null;
  disposeCoopPanel?.();
  disposeCoopPanel = null;
  if (RUNTIME.session) {
    try {
      RUNTIME.session.destroy();
    } catch (error) {
      console.warn('[TGG World] session teardown', error);
    }
    RUNTIME.session = null;
  }
  if (RUNTIME.hud) {
    RUNTIME.hud.destroy();
    RUNTIME.hud = null;
  }
  if (RUNTIME.audio) {
    RUNTIME.audio.dispose();
    RUNTIME.audio = null;
  }
  const existing = document.querySelector('.w-game');
  if (existing) existing.remove();
  document.body.classList.remove('world-playing');
}

function applyAccessibility() {
  const settings = RUNTIME.save?.settings || {};
  document.body.classList.toggle('w-large-text', !!settings.largeText);
  document.body.classList.toggle('w-subtitles-off', settings.subtitles === false);
  document.documentElement.classList.toggle('w-reduced-motion', !!settings.reducedMotion);
  window.dispatchEvent(new CustomEvent('tgg:motionchange', { detail: { reduced: !!settings.reducedMotion } }));
}

/**
 * Make a settings change reach the running game, not only the save.
 *
 * The settings panel writes the value; this function is the one place that
 * applies it to the live audio bus, the weather system, the renderer profile,
 * the session's copy of the save and the document's accessibility classes.
 */
function applyRuntimeSetting(id, value) {
  if (id === '__save') return;
  if (id === 'sound') {
    RUNTIME.audio?.setMuted(!value);
    menuScore.setEnabled(!!value);
  }
  if (id === 'reducedMotion' || id === 'largeText' || id === 'subtitles') applyAccessibility();
  if (id === 'weatherFx' && RUNTIME.session?.setWeatherFx) RUNTIME.session.setWeatherFx(!!value);
  if (RUNTIME.session?.syncSave) RUNTIME.session.syncSave(RUNTIME.save);
  if (id === 'displayProfile' || id === 'uiScale') {
    RUNTIME.session?.applyDisplayProfile?.(normalizeDisplayProfile(RUNTIME.save?.settings?.displayProfile), { silent: true });
  }
}

function applyDisplaySettings(settings = RUNTIME.save?.settings || {}) {
  const chosen = normalizeDisplayProfile(settings.displayProfile);
  const display = effectiveDisplayProfile(chosen);
  document.body.dataset.worldDisplay = display;
  document.documentElement.style.setProperty('--w-ui-scale', String(uiScaleFor(display, settings.uiScale)));
  return chosen;
}

/**
 * Where Continue Your Story goes.
 *
 * A life resumes as a life. Only a save that is deliberately inside the
 * campaign resumes into a mission — a new career is never handed to Gate 9 by
 * the Continue button.
 */
function continueTarget(save) {
  if (!save) return 'free-roam';
  return continueDecision(save, { nextMissionId: launchMissionId(save, MISSIONS) }).target || 'free-roam';
}

/** Which Moving Day objective a home interaction completes. */
const HOME_ACTION_OBJECTIVE = Object.freeze({
  bed: 'wake',
  dress: 'dress',
  pack: 'pack',
  gear: 'gear',
  family: 'family',
  breakfast: 'breakfast',
  load: 'load',
  leave: 'leave',
});

/**
 * An interaction inside the family home.
 *
 * The house is ordinary life: this only ticks the optional Moving Day list and,
 * when you walk out of the front door, records that the life has left home so
 * Continue resumes on the street instead of back in the bedroom.
 */
function handleHomeAction(action, context = {}) {
  if (!RUNTIME.save) return;
  const sceneId = context.sceneId || 'scene-family-home';
  if (sceneId === 'scene-family-home' && (action === 'chapter-one-kit' || action === 'porch-departure')) {
    const takingKit = action === 'chapter-one-kit';
    const before = RUNTIME.save;
    const result = takingKit ? collectOpeningKit(before) : recordStarterPorchDeparture(before);
    if (!result.ok) return;
    RUNTIME.save = result.save;
    if (!persistSave({ positionOverride: takingKit ? undefined : context.position })?.ok) {
      RUNTIME.save = before;
      RUNTIME.hud?.showToast?.('Could not save. Try again before leaving.', 4);
      return;
    }
    RUNTIME.hud?.setSave?.(RUNTIME.save);
    if (takingKit) RUNTIME.hud?.showToast?.('Notebook and keys packed. Take the front porch to your car.', 4);
    return;
  }
  if (action === 'garage-departure') {
    const departed = recordStarterGarageDeparture(RUNTIME.save);
    if (!departed.ok) return;
    RUNTIME.save = departed.save;
    persistSave();
    RUNTIME.hud?.setSave?.(RUNTIME.save);
    RUNTIME.session?.syncSave?.(RUNTIME.save);
    if (departed.line) RUNTIME.hud?.showToast?.(departed.line, 3.6);
    return;
  }
  if (action === 'leave' && awaitingStarterGarageDeparture(RUNTIME.save)) return;
  if (action === 'road-link') {
    const link = roadLinksFor(sceneId).find(row => row.id === context.linkId);
    if (!link) return;
    const entry = readEntry(RUNTIME.save);
    RUNTIME.save = { ...RUNTIME.save, world: { ...RUNTIME.save.world, entry: { ...entry, stage: link.stage } } };
    persistSave();
    RUNTIME.session?.syncSave?.(RUNTIME.save);
    return;
  }

  // --- Manually driven I-77 corridor -----------------------------------------
  if (sceneId === 'scene-corridor') {
    if (action === 'drive-car') {
      RUNTIME.session?.getInVehicle?.('driver');
      RUNTIME.hud?.showTutorial?.('I-77 North · W/S accelerate and reverse · A/D steer · Space brake · C camera · E to get out', 7);
      return;
    }
    if (action === 'fuel-stop') {
      RUNTIME.hud?.showToast?.('Rock Hill Fuel & Go · pull in with the car to refuel.', 4);
      return;
    }
    if (action === 'refuel-corridor') {
      const vehicleId = activeVehicleId(RUNTIME.save);
      const refuelled = applyRefuel(RUNTIME.save, vehicleId);
      if (!refuelled) {
        RUNTIME.hud?.showToast?.('The tank is already full.', 3);
        return;
      }
      // Mutate the live save rather than swapping its object: the session holds
      // this reference too, and a replacement can be overwritten by its next write.
      Object.assign(RUNTIME.save, refuelled.save);
      persistSave();
      RUNTIME.hud?.setSave?.(RUNTIME.save);
      RUNTIME.session?.syncSave?.(RUNTIME.save);
      RUNTIME.hud?.showToast?.(refuelled.line, 4);
      return;
    }
    if (action === 'arrive-charlotte') {
      const started = createTrip(RUNTIME.save, { mode: 'drive' });
      if (!started.ok) {
        RUNTIME.hud?.showToast?.(started.reason || 'The drive could not start.', 4);
        return;
      }
      const traveled = runTrip(started.trip, { stopAtFuel: false });
      const done = completeTrip(RUNTIME.save, traveled);
      if (!done.ok) {
        RUNTIME.hud?.showToast?.(done.reason || 'The arrival could not be saved.', 4);
        return;
      }
      applyLifeAction(done);
      RUNTIME.session?.syncSave?.(RUNTIME.save);
      const arrived = RUNTIME.session?.enterCharlotteArrival();
      RUNTIME.hud?.showTutorial?.(arrived?.driving
        ? '721 East Apartments · drive into the lot, brake, then step out'
        : '721 East Apartments · walk north through the courtyard to the lobby', 7);
      return;
    }
    return;
  }

  // --- Chester neighbourhood -------------------------------------------------
  if (action === 'porch-walk-checkpoint') {
    // Persist the actual continuous pose. In particular do not respawn the
    // starter on the other side of the wall while Jordan is on foot.
    if (context.position?.mode==='foot' &&
        ['scene-family-home','scene-neighborhood'].includes(context.position.sceneId)) {
      persistSave({positionOverride:context.position});
    }
    return;
  }
  if (sceneId === 'scene-neighborhood') {
    if (action === 'home-door') {
      // Back in through the front door, not into the bedroom: the door opens from
      // the living room, so that is where stepping inside puts you.
      RUNTIME.session?.enterScene('scene-family-home', { spawn: FAMILY_FOYER_ENTRY });
      return;
    }
    if (action === 'drive') {
      // E at the driveway is the car, not a travel form. Loading the car only
      // counts once the boxes and the music gear are actually packed.
      const moving = movingDayState(RUNTIME.save);
      const packed = moving.done.includes('pack') && moving.done.includes('gear');
      if (packed) markMovingDay('load');
      else RUNTIME.hud?.showToast?.('Pack the boxes and the music gear before you load the car.', 4);
      const seated = RUNTIME.session?.getInVehicle?.('driver');
      if (seated) {
        RUNTIME.hud?.showTutorial?.('Main Street · W/S accelerate · A/D steer · Space brake · drive east out of Chester', 7);
      }
      return;
    }
    if (['bus-stop', 'fuel'].includes(action)) {
      showLifeHub('travel');
      return;
    }
    if (action === 'market') {
      void openChesterMarket(context);
      return;
    }
    if (['diner', 'hardware', 'records', 'park'].includes(action)) {
      showLifeHub('city');
      return;
    }
  }

  // --- 721 East Apartments ---------------------------------------------------
  if (sceneId === 'scene-apartments') {
    if (action.startsWith('neighbor:')) {
      const id = action.slice('neighbor:'.length);
      const greeted = greetApartmentNeighbor(RUNTIME.save, id);
      if (!greeted.ok) { applyLifeAction(greeted); return; }
      applyLifeAction(greeted);
      RUNTIME.session?.syncSave?.(RUNTIME.save);
      RUNTIME.session?.syncPhone?.();
      if (!RUNTIME.session?.presentConversation?.({npcId:id,speaker:greeted.person.name,line:greeted.line,duration:5}))
        RUNTIME.hud?.showSubtitle?.(greeted.person.name, greeted.line, 5);
      if (greeted.already && greeted.apartment.studio) {
        const session = RUNTIME.session;
        void RUNTIME.hud?.choose?.({
          speaker: greeted.person.name,
          line: greeted.person.lines.studio,
          options: [{ id: 'invite', label: 'Invite to a recording session' }, { id: 'leave', label: 'Talk later' }],
        }).then(choice => {
          if (choice !== 'invite' || RUNTIME.session !== session || session?.sceneName !== 'apartments') return;
          applyLifeAction(inviteApartmentNeighbor(RUNTIME.save, id));
          session.syncSave(RUNTIME.save);
          session.syncPhone();
        });
      }
      return;
    }
    if (action === 'office') {
      // The leasing office is where the story's 2B becomes real. A new life with
      // no lease signs under the first-key programme and collects the keys here;
      // an existing tenant gets the full home hub instead.
      const apartment = readApartment(RUNTIME.save);
      if (!apartment.lease) {
        const signed = apartmentSignLease(RUNTIME.save, { unitId: '2b', firstKey: true });
        if (!signed.ok) {
          applyLifeAction(signed);
          return;
        }
        applyLifeAction(signed);
        applyLifeAction(apartmentCollectKeys(RUNTIME.save));
        return;
      }
      if (!apartment.keys) {
        applyLifeAction(apartmentCollectKeys(RUNTIME.save));
        return;
      }
      showLifeHub('home');
      return;
    }
    if (action === 'unit') {
      const apartment = readApartment(RUNTIME.save);
      if (!apartment.lease || !apartment.keys) {
        RUNTIME.hud?.showToast?.('2B is locked. Sign the lease and collect the keys in the office.', 4);
        return;
      }
      // Opening 2B is also carrying the two boxes in; the move-in checklist then
      // has what it needs for the recording corner without a separate fetch trip.
      if (apartment.movedIn.includes('boxes')) return;
      const before = RUNTIME.save;
      const result = applyApartmentMove('boxes');
      const arrival = firstNightArrival(before, result, context);
      if (arrival) RUNTIME.hud?.showToast?.(arrival, 6.5);
      return;
    }
    if (action === 'first-night-close') {
      if (RUNTIME.session?.sceneName !== 'apartments') return;
      const previous = RUNTIME.save;
      const result = finishFirstNight(previous, { position: context.position });
      if (!result.ok || result.already) return;
      RUNTIME.save = result.save;
      if (!persistSave()?.ok) {
        RUNTIME.save = previous;
        RUNTIME.hud?.showToast?.('Moving Day has not closed. The game could not save your choice.', 5);
        return;
      }
      RUNTIME.hud?.setSave?.(RUNTIME.save);
      syncInterfaceSave(RUNTIME.session, RUNTIME.save);
      RUNTIME.hud?.showToast?.(result.line, 6);
      return;
    }
    if (['boxes', 'bed', 'kitchen'].includes(action)) {
      const result = applyApartmentMove(action);
      if (action === 'bed' && result.ok && !result.already && firstNightClosureStatus(RUNTIME.save) === 'ready') {
        RUNTIME.hud?.showToast?.('The bed is ready. Rest here, or finish Moving Day by the 2B entry when you choose.', 5);
      }
      return;
    }
    if (action === 'studio') {
      if (readApartment(RUNTIME.save).studio) {
        RUNTIME.session?.syncSave?.(RUNTIME.save);
        void RUNTIME.session?.openStudioConsole?.();
        return;
      }
      const setup = applyApartmentMove('studio');
      RUNTIME.session?.syncSave?.(RUNTIME.save);
      if (setup.ok && storyOffer(RUNTIME.save)) {
        RUNTIME.hud?.showToast?.('Your Meridian opportunity is ready · Phone → Missions → Continue Story', 6);
      }
      if (setup.ok) RUNTIME.hud?.showToast?.(firstNightClosureStatus(RUNTIME.save) === 'ready'
        ? 'Open your studio for a take, or finish Moving Day by the 2B entry when you choose.'
        : 'Interact with the recording corner again to open your studio.', 5);
      return;
    }
    if (action === 'laundry') {
      void openApartmentLaundry(context);
      return;
    }
    if (['courtyard', 'roof', 'parking'].includes(action)) {
      showLifeHub('city');
      return;
    }
    if (action === 'exit') {
      // The lobby and courtyard are already in one scene. Never send the
      // player back to Chester just for interacting with the front path.
      RUNTIME.session?.navigateTo?.('road:apartments-meridian');
      RUNTIME.hud?.showToast?.('Walk to your car in the parking lot. Drive east to Meridian Main City.', 6);
      return;
    }
  }

  // --- Wild Kingdom, 3D ------------------------------------------------------
  if (sceneId === 'scene-wild-kingdom' && RUNTIME.wild) {
    if (action.startsWith('wild-')) {
      const id = action.slice('wild-'.length);
      if (id === 'chest') {
        const result = wildOpenChest(RUNTIME.wild);
        RUNTIME.wild = result.run;
        if (result.opened) {
          RUNTIME.save = {
            ...RUNTIME.save,
            profile: { ...RUNTIME.save.profile, cash: Math.round(Number(RUNTIME.save.profile?.cash) || 0) + result.cash },
            modified: Date.now(),
          };
          persistSave();
          RUNTIME.hud?.setSave?.(RUNTIME.save);
        }
        RUNTIME.hud?.showToast?.(result.text, 4);
        RUNTIME.session?.applyWildState?.(RUNTIME.wild);
        return;
      }
      if (id === 'shrine') {
        const result = wildTakeSeal(RUNTIME.wild);
        RUNTIME.wild = result.run;
        if (result.taken) {
          const cleared = recordMysticClear(RUNTIME.save, {
            realmId: 'wild-kingdom',
            sealId: 'seal-wild',
            seed: RUNTIME.wild.seed,
            characterId: 'warden',
            threat: RUNTIME.wild.threat,
            steps: 0,
            assists: 0,
          });
          RUNTIME.save = cleared.save;
          persistSave();
          RUNTIME.hud?.setSave?.(RUNTIME.save);
        }
        RUNTIME.hud?.showToast?.(result.text, 5);
        RUNTIME.session?.applyWildState?.(RUNTIME.wild);
        return;
      }
      if (id === 'portal') {
        if (!RUNTIME.wild.seal.taken) {
          RUNTIME.hud?.showToast?.('The portal stays dark until the seal leaves with you.', 4);
          return;
        }
        RUNTIME.wild = null;
        const destination = adventureReturnScene(RUNTIME.save, RUNTIME.wildReturn);
        RUNTIME.wildReturn = null;
        RUNTIME.session?.syncSave?.(RUNTIME.save);
        RUNTIME.session?.enterScene(destination);
        RUNTIME.hud?.showToast?.('Back in your world. Your adventure seal is saved.', 5);
        return;
      }
      const result = wildActivatePedestal(RUNTIME.wild, id);
      RUNTIME.wild = result.run;
      RUNTIME.hud?.showToast?.(result.text, 4);
      RUNTIME.session?.applyWildState?.(RUNTIME.wild);
      return;
    }
  }

  // --- The family home -------------------------------------------------------
  if (sceneId === 'scene-family-home' && action === 'watch-family-tv') {
    const viewing = finishFamilyTv(RUNTIME.save, { day: context.day });
    if (viewing && !viewing.already) applyLifeAction(viewing);
    return;
  }
  if (action === 'atlas') {
    openAtlasInWorld();
    return;
  }
  // A returning player's plate is settled by the physical chair controller.
  if (sceneId === 'scene-family-home' && action === 'breakfast' && readEntry(RUNTIME.save).stage !== 'family-home') return;
  const objective = HOME_ACTION_OBJECTIVE[action];
  if (objective) markMovingDay(objective);
  if (action === 'leave') {
    const entry = readEntry(RUNTIME.save);
    // Visiting again must not rewind a completed Charlotte arrival.
    if (entry.stage !== 'family-home') return;
    RUNTIME.save = {
      ...RUNTIME.save,
      world: { ...RUNTIME.save.world, entry: { ...entry, stage: 'chester' } },
      modified: Date.now(),
    };
    persistSave();
    RUNTIME.hud?.setSave?.(RUNTIME.save);
    return;
  }
  if (sceneId === 'scene-family-home' &&
      (action === 'family' || action === 'breakfast' || action.startsWith('family-talk:'))) {
    const { day, hour } = context;
    const visit = action === 'breakfast'
      ? eatFamilyMeal(RUNTIME.save, { day })
      : talkToFamily(RUNTIME.save, action === 'family' ? FAMILY_MOTHER : action.slice('family-talk:'.length), {
          day, hour, opening: readEntry(RUNTIME.save).stage === 'family-home',
        });
    if (!visit) return;
    if (!visit.already) applyLifeAction({ save: visit.save });
    const speakerId = action === 'family' ? FAMILY_MOTHER : action.startsWith('family-talk:') ? action.slice('family-talk:'.length) : null;
    if (!speakerId || !RUNTIME.session?.presentConversation?.({npcId:speakerId,speaker:visit.speaker,line:visit.line}))
      RUNTIME.hud?.showSubtitle?.(visit.speaker, visit.line, 4.4);
    return;
  }
  if (action === 'gear' && RUNTIME.save.world?.entry?.movingDay?.done?.includes('gear')) {
    RUNTIME.hud?.showToast?.('Interface, monitors and headphones boxed. One car load.', 3.4);
  }
}

const laundryPanels = new WeakSet();
async function openApartmentLaundry(context) {
  const session = RUNTIME.session;
  const hud = RUNTIME.hud;
  if (!session || !hud?.choose || !RUNTIME.save || laundryPanels.has(session)) return;
  const clock = () => session.clock?.() ?? context;
  laundryPanels.add(session);
  try {
    const choice = await hud.choose(laundryMenu(RUNTIME.save, clock()));
    if (!choice || choice === 'leave' || RUNTIME.session !== session || session.sceneName !== 'apartments' || !RUNTIME.save) return;
    const previous = RUNTIME.save;
    const result = useLaundry(previous, choice, clock());
    if (!result.ok) {
      hud.showToast?.(result.reason, 4);
      return;
    }
    RUNTIME.save = result.save;
    if (!persistSave()?.ok) {
      RUNTIME.save = previous;
      hud.showToast?.('Laundry transaction cancelled: the game could not save it.', 4);
      return;
    }
    hud.setSave?.(RUNTIME.save);
    syncInterfaceSave(session, RUNTIME.save);
    hud.showToast?.(result.line, 4);
  } finally {
    laundryPanels.delete(session);
  }
}

const marketCheckouts = new WeakSet();
async function openChesterMarket({ hour } = {}) {
  const session = RUNTIME.session;
  const hud = RUNTIME.hud;
  if (!session || !hud?.choose || !RUNTIME.save || marketCheckouts.has(session)) return;
  const clockHour = () => session.clock?.()?.hour ?? hour;
  if (!isChesterMarketOpen(clockHour())) {
    hud.showToast?.('Chester Market is open from 7 AM to 9 PM.', 4);
    return;
  }
  marketCheckouts.add(session);
  try {
    const held = readChesterGroceries(RUNTIME.save);
    const choice = await hud.choose({
      speaker: 'Chester Market',
      line: 'Buy groceries or eat what you’re carrying.',
      checkout: { cash: RUNTIME.save.profile.cash },
      options: [
        ...CHESTER_GROCERIES.map(item => ({ id: 'buy:' + item.id, label: item.name, amount: '$' + item.price, kind: 'buy' })),
        ...held.map(item => ({ id: 'eat:' + item.id, label: 'Eat ' + item.name, amount: item.count + ' held', kind: 'eat' })),
        { id: 'leave', label: 'Leave the counter', kind: 'close' },
      ],
    });
    if (!choice || choice === 'leave' || RUNTIME.session !== session || session.sceneName !== 'neighborhood' || !RUNTIME.save) return;
    if (!isChesterMarketOpen(clockHour())) {
      hud.showToast?.('The cashier closed the register at 9 PM.', 4);
      return;
    }
    const previous = RUNTIME.save;
    const [action, item] = choice.split(':');
    const result = action === 'buy' ? buyChesterGrocery(previous, item, { hour: clockHour() })
      : action === 'eat' ? eatChesterGrocery(previous, item) : null;
    if (!result) return;
    if (!result.ok) {
      hud.showToast?.(result.reason, 4);
      return;
    }
    RUNTIME.save = result.save;
    const stored = persistSave();
    if (!stored?.ok) {
      RUNTIME.save = previous;
      hud.showToast?.('Transaction cancelled: the game could not save it.', 4);
      return;
    }
    hud.setSave?.(RUNTIME.save);
    syncInterfaceSave(session, RUNTIME.save);
    hud.showToast?.(result.line, 4);
  } finally {
    marketCheckouts.delete(session);
  }
}

function applyApartmentMove(action) {
  const before = RUNTIME.save;
  const result = action === 'studio' ? apartmentSetupStudio(before) : apartmentMoveInStep(before, action);
  applyLifeAction(result);
  playApartmentSound(RUNTIME.audio, before, result, action);
  return result;
}

/** Tick a Moving Day objective, once, and say so. */
function applyLifeAction(result) {
  if (!result) return;
  if (result.ok === false) {
    RUNTIME.hud?.showToast?.(result.reason || 'That did not work.', 4);
    return;
  }
  if (result.save) {
    RUNTIME.save = result.save;
    persistSave();
    RUNTIME.hud?.setSave?.(RUNTIME.save);
  }
  if (result.save) syncInterfaceSave(RUNTIME.session, RUNTIME.save);
  if (result.line) RUNTIME.hud?.showToast?.(result.line, 4);
}

/** The Atlas, opened from the pause menu or from the book in the living room. */
function openAtlasInWorld() {
  if (!RUNTIME.save) return;
  openMysticAdventure({
    save: RUNTIME.save,
    hud: RUNTIME.hud,
    onSave: (next) => {
      RUNTIME.save = next;
      persistSave();
      RUNTIME.hud?.setSave?.(next);
      return next;
    },
    onEnter3D: () => enterWildKingdom(),
  });
}

/** Enter Wild Kingdom as a real 3D place, with its own adventure run. */
function enterWildKingdom() {
  if (!RUNTIME.save) return;
  if (RUNTIME.session?.missionId) {
    RUNTIME.hud?.showToast?.('Finish or leave your current mission before entering the Atlas.', 4);
    return;
  }
  RUNTIME.wildReturn = adventureReturnScene(RUNTIME.save, RUNTIME.session ? 'scene-' + RUNTIME.session.sceneName : null);
  RUNTIME.save = markMysticDiscovered(RUNTIME.save);
  RUNTIME.wild = defaultWildRun();
  persistSave();
  RUNTIME.hud?.setSave?.(RUNTIME.save);
  if (RUNTIME.session) {
    RUNTIME.hud?.setPaused?.(false);
    RUNTIME.session.syncSave(RUNTIME.save);
    RUNTIME.session.enterScene('scene-wild-kingdom');
    RUNTIME.session.applyWildState?.(RUNTIME.wild);
  } else {
    startGame('scene-wild-kingdom');
  }
  RUNTIME.hud?.showToast?.('Wild Kingdom · three runes light the shrine · E to interact', 6);
}

/** Wildlife is proximity, not collision: the session reports who you walked past. */
function handleWildTick({ player } = {}) {
  if (!RUNTIME.wild || !player) return;
  const result = wildEncounter(RUNTIME.wild, player);
  RUNTIME.wild = result.run;
  for (const animal of result.fired) {
    RUNTIME.hud?.showSubtitle?.('Wild Kingdom', animal.text, 4.2);
  }
}

/** Life & World: one hub over the apartment, travel, atlas, school, career and city. */
function showLifeHub(initialTab = 'home') {
  if (!RUNTIME.save) {
    showCreation();
    return;
  }
  RUNTIME.lifeHub?.root?.remove?.();
  RUNTIME.lifeHub = openLifeHub({
    save: RUNTIME.save,
    initialTab,
    onSave: (next) => {
      RUNTIME.save = next;
      persistSave();
      RUNTIME.hud?.setSave?.(next);
      syncInterfaceSave(RUNTIME.session, RUNTIME.save);
      return next;
    },
    onClose: () => {
      RUNTIME.lifeHub = null;
      // Opened from the menu, closing returns to the menu; opened in the world,
      // closing simply hands the player back to the world.
      if (!RUNTIME.session) showMenu();
      else RUNTIME.hud?.setPaused?.(false);
    },
    onEnterScene: (sceneId) => {
      if (RUNTIME.session?.missionId) {
        RUNTIME.hud?.showToast?.('Finish or leave the current mission before travelling.', 4);
        return;
      }
      const hub = RUNTIME.lifeHub;
      RUNTIME.lifeHub = null;
      hub?.root?.remove?.();
      if (RUNTIME.session) {
        RUNTIME.hud?.setPaused?.(false);
        RUNTIME.session.enterScene(sceneId);
      } else {
        startGame(sceneId);
      }
    },
    onOpenAtlas: () => openAtlasInWorld(),
    onPlayWild3D: () => {
      const hub = RUNTIME.lifeHub;
      RUNTIME.lifeHub = null;
      hub?.root?.remove?.();
      enterWildKingdom();
    },
  });
}

function markMovingDay(id) {
  if (!RUNTIME.save || !isNewLife(RUNTIME.save)) return;
  const previous = RUNTIME.save;
  const result = completeMovingDay(previous, id);
  if (!result.ok || result.already) return;
  RUNTIME.save = result.save;
  const receipt=persistSave();
  if (id==='gear' && !receipt?.ok) {
    RUNTIME.save=previous;
    RUNTIME.hud?.showToast?.('Could not save the studio gear pickup. Try again.',3.6);
    return;
  }
  RUNTIME.hud?.setSave?.(RUNTIME.save);
  RUNTIME.session?.syncSave?.(RUNTIME.save);
  RUNTIME.hud?.showToast?.(result.line, 3.6);
}

/**
 * The world map, at every scale.
 *
 * Opened from the menu it replaces the menu; opened from the pause screen it
 * sits over the frozen session, and closing it puts the pause panel back. GPS
 * and 'step inside' go through the session that already owns navigation and
 * scene entry, so the map never invents a position.
 */
function showWorldMap(initialLayer = 'meridian') {
  if (!RUNTIME.save) {
    showCreation();
    return;
  }
  RUNTIME.worldMap?.close?.();
  const inGame = Boolean(RUNTIME.session);
  RUNTIME.worldMap = openWorldMap({
    save: RUNTIME.save,
    initialLayer,
    onClose: () => {
      RUNTIME.worldMap = null;
      if (inGame) RUNTIME.hud?.setPaused?.(true);
      else showMenu();
    },
    onNavigate: (pointId) => {
      if (!RUNTIME.session?.navigateTo(pointId)) return false;
      RUNTIME.worldMap?.close?.();
      RUNTIME.worldMap = null;
      RUNTIME.hud?.setPaused?.(false);
      return true;
    },
    onTravel: () => {
      RUNTIME.worldMap?.close?.();
      RUNTIME.worldMap = null;
      if (inGame) RUNTIME.hud?.setPaused?.(true);
      showLifeHub('travel');
    },
    onEnterScene: (sceneId) => {
      if (RUNTIME.session?.missionId) {
        RUNTIME.hud?.showToast?.('Finish or leave the current mission before travelling.', 4);
        return;
      }
      RUNTIME.worldMap?.close?.();
      RUNTIME.worldMap = null;
      if (RUNTIME.session) {
        RUNTIME.hud?.setPaused?.(false);
        RUNTIME.session.enterScene(sceneId);
      } else {
        startGame(sceneId);
      }
    },
  });
}

/** Inventory, properties and business in one ledger. */
function showInventory(category = 'all') {
  if (!RUNTIME.save) {
    showCreation();
    return;
  }
  RUNTIME.inventory?.close?.();
  const inGame = Boolean(RUNTIME.session);
  RUNTIME.inventory = openInventory({
    save: RUNTIME.save,
    category,
    onClose: () => {
      RUNTIME.inventory = null;
      if (inGame) RUNTIME.hud?.setPaused?.(true);
      else showMenu();
    },
    onSelectVehicle: (id) => {
      const picked = chooseVehicle(RUNTIME.save, id, { purchase: false });
      if (!picked.ok) {
        RUNTIME.hud?.showToast?.(picked.reason, 4);
        return picked;
      }
      RUNTIME.save = picked.save;
      persistSave();
      RUNTIME.hud?.setSave?.(RUNTIME.save);
      // Swap the live car, not just the saved selection: a garage menu that only
      // changes the next start is a menu that does not work.
      RUNTIME.session?.setActiveVehicle?.(id);
      syncInterfaceSave(RUNTIME.session, RUNTIME.save);
      RUNTIME.hud?.showToast?.(picked.line, 3.2);
      RUNTIME.inventory?.close?.();
      RUNTIME.inventory = null;
      showInventory(category);
      return picked;
    },
    onOpenMap: () => {
      RUNTIME.inventory?.close?.();
      RUNTIME.inventory = null;
      showWorldMap('meridian');
    },
  });
}

/** The seven careers as a board; switching is the same save writer as work. */
function showCareerSelect() {
  if (!RUNTIME.save) {
    showCreation();
    return;
  }
  const inGame = Boolean(RUNTIME.session);
  // `close()` already calls this callback. Calling `panel.close()` from inside
  // it was an infinite loop (close → onClose → close), and deferring a second
  // navigation after the close animation would replace the creator with the
  // menu. The intent is remembered here instead.
  let pending = null;
  const panel = openCareerSelect({
    save: RUNTIME.save,
    onClose: () => {
      if (pending === 'create') {
        pending = null;
        showCreation();
        return;
      }
      if (inGame) RUNTIME.hud?.setPaused?.(true);
      else showMenu();
    },
    onCreate: () => {
      pending = 'create';
      panel?.close?.();
    },
    onChoose: (id) => {
      const result = switchCareer(RUNTIME.save, id, { day: RUNTIME.save?.world?.day });
      if (!result.ok) {
        RUNTIME.hud?.showToast?.(result.reason, 4);
        return result;
      }
      RUNTIME.save = result.save;
      persistSave();
      RUNTIME.hud?.setSave?.(RUNTIME.save);
      // The running session holds its own save copy. Without this the board
      // said "now working the … track" while prompts and work still read the
      // old career until a reload.
      syncInterfaceSave(RUNTIME.session, RUNTIME.save);
      RUNTIME.hud?.showToast?.(`Now working the ${result.label} track.`, 3.4);
      panel?.close?.();
      if (inGame) RUNTIME.hud?.setPaused?.(true);
      else showMenu();
      return result;
    },
  });
  return panel;
}

/** Full settings and accessibility, over the menu or the frozen world. */
function showSettingsScreen() {
  if (!RUNTIME.save) {
    showCreation();
    return;
  }
  const inGame = Boolean(RUNTIME.session);
  const panel = openSettings({
    save: RUNTIME.save,
    onChange: (id, value) => {
      if (id === '__save') {
        const result = persistSave();
        RUNTIME.hud?.showToast?.(result.ok ? 'Career saved.' : 'Could not save this career.', 3);
        return;
      }
      RUNTIME.save = {
        ...RUNTIME.save,
        settings: { ...RUNTIME.save.settings, [id]: value },
        modified: Date.now(),
      };
      persistSave();
      applyAccessibility();
      applyDisplaySettings();
      applyRuntimeSetting(id, value);
      RUNTIME.hud?.setSave?.(RUNTIME.save);
      syncInterfaceSave(RUNTIME.session, RUNTIME.save);
      applyLiveSetting({ session: RUNTIME.session, audio: RUNTIME.audio, hud: RUNTIME.hud }, id, value);
    },
    onClose: () => {
      // The panel closes itself before this runs; calling close again re-entered
      // this handler and overflowed the stack.
      if (inGame) RUNTIME.hud?.setPaused?.(true);
      else showMenu();
    },
  });
  return panel;
}

async function openCouchCrew() {
  clearRoot();
  const request=couchLoad;
  root.append(h('section',{class:'w-screen'},h('p',{role:'status',text:'Loading Couch Crew…'}),
    h('button',{type:'button',class:'w-btn',text:'Back to title',onclick:showMenu})));
  try{
    const { mountCouchCrew }=await import('./game/couch-session.js');
    if(request!==couchLoad)return;
    root.replaceChildren();
    couchSession=mountCouchCrew(root,{onExit:showMenu});
  }catch{
    if(request!==couchLoad)return;
    root.replaceChildren(h('section',{class:'w-screen'},
      h('p',{role:'status',text:'Couch Crew could not load. Return to the title to try again.'}),
      h('button',{type:'button',class:'w-btn',text:'Back to title',onclick:showMenu})));
  }
}

function showMenu() {
  clearRoot();
  applyAccessibility();
  applyDisplaySettings();
  const save = RUNTIME.save;
  mountMenu(root, {
    save,
    project: RUNTIME.project,
    onExportAvatar: save ? () => {
      try { downloadUniverseProfile(save); }
      catch {
        const notice=document.createElement('p');
        notice.className='w-save-warning';
        notice.setAttribute('role','status');
        notice.textContent='Could not download this avatar profile.';
        root.append(notice);
      }
    } : null,
    recovery: save ? recoveryState(save) : null,
    onContinue: (target) => startGame(target || continueTarget(save), {resumePosition:true}),
    onCouchCrew: openCouchCrew,
    onNewLife: () => {
      if(save)confirmNewLife(root,showCreation);
      else showCreation();
    },
    onCampaign: (missionId) => {
      if (!save) {
        showCreation();
        return;
      }
      RUNTIME.save = enterCampaign(save, missionId);
      persistSave();
      startGame(missionId);
    },
    onLife: () => showLifeHub('home'),
    onMap: () => showWorldMap('meridian'),
    onInventory: () => showInventory('all'),
    onCareerSelect: () => showCareerSelect(),
    onSettingsScreen: () => showSettingsScreen(),
    onAtlas: () => {
      if (!save) return;
      // The Atlas is read before a life exists in the session, so it persists
      // through the same save writer and redraws the menu when closed.
      RUNTIME.save = save;
      openMysticAdventure({
        save,
        onSave: (next) => {
          RUNTIME.save = next;
          persistSave();
          return next;
        },
        onClose: () => showMenu(),
      });
    },
    onFreeRoam: () => {
      if (!save) {
        showCreation();
        return;
      }
      RUNTIME.save = enterFreeRoam(save);
      persistSave();
      startGame('free-roam');
    },
    onVehicles: () => showVehicleCollection('change'),
    onRecovery: (id) => handleRecovery(id),
    onSettings: (id, value) => {
      if (!RUNTIME.save) return;
      RUNTIME.save = {
        ...RUNTIME.save,
        settings: { ...RUNTIME.save.settings, [id]: value },
        modified: Date.now(),
      };
      persistSave();
      applyAccessibility();
      applyRuntimeSetting(id, value);
      menuScore.setEnabled(RUNTIME.save?.settings?.sound !== false);
    },
    onPlayMission: (missionId) => {
      if (!RUNTIME.save) {
        showCreation();
        return;
      }
      startGame(missionId);
    },
    onNewCareer: () => {
      if (RUNTIME.save && !window.confirm('Start a new career? This replaces your slot-1 save once the new profile is created.')) return;
      showCreation();
    },
    onProduction: () => showDashboard('overview', null, 'menu'),
    onAgency: () => showAgency({ tab: 'command' }),
    onDelete: () => {
      if (!window.confirm('Delete this career save? The TGG World production project stays.')) return;
      deleteSave('slot-1');
      RUNTIME.save = null;
      showMenu();
    },
  });
  attachMenuAudio(root);
  const sound = RUNTIME.save?.settings?.sound !== false;
  menuScore.setEnabled(sound);
  menuScore.start();
  mountMenuPlaylist(root, sound);
}

function showCreation() {
  clearRoot();
  mountCreation(root, {
    onCancel: showMenu,
    onCreate: (profile) => {
      const created = createCareerSave({ profile, origin: profile.origin, stage: profile.startStage });
      if (!created.ok) {
        window.alert(created.message);
        return;
      }
      RUNTIME.save = created.save;
      // Starting this career is a confirmed replacement of slot-1, not a stale write.
      persistSave({ force: true });
      // A new life chooses a car before it chooses a scene. Gate 9 is not in
      // this path at all: the campaign is a deliberate menu choice.
      showVehicleCollection('create');
    },
  });
}

/** The Vehicle Collection screen, for a new life or for changing cars. */
function showVehicleCollection(mode = 'change') {
  if (!RUNTIME.save) {
    showCreation();
    return;
  }
  clearRoot();
  mountVehiclePicker(root, {
    save: RUNTIME.save,
    mode,
    onCancel: () => (mode === 'create' ? showCreation() : showMenu()),
    onSelect: (id) => {
      const picked = chooseVehicle(RUNTIME.save, id, { purchase: true });
      if (!picked.ok) {
        window.alert?.(picked.reason);
        return;
      }
      RUNTIME.save = picked.save;
      persistSave({ force: mode === 'create' });
      markMovingDay('ride');
      if (mode === 'create') {
        // A new life opens inside the family home, in the bedroom. The first
        // Moving Day step (getting out of bed) belongs to the player, not the
        // menu, so nothing is ticked here.
        startGame('family-home', { opening: true });
        return;
      }
      RUNTIME.hud?.showToast?.(picked.line, 3.2);
      showMenu();
    },
  });
}

/** The recovery menu's answers. None of them edits money, progress or missions. */
function handleRecovery(id) {
  if (!RUNTIME.save) {
    showMenu();
    return;
  }
  if (id === 'suspend') {
    const suspended = suspendMission(RUNTIME.save);
    RUNTIME.save = enterFreeRoam(suspended.save || RUNTIME.save);
    persistSave();
    startGame('free-roam');
    return;
  }
  if (id === 'resume') {
    const resumed = resumeMission(RUNTIME.save);
    if (!resumed.ok) {
      window.alert?.(resumed.reason);
      showMenu();
      return;
    }
    RUNTIME.save = resumed.save;
    persistSave();
    startGame(resumed.missionId);
    return;
  }
  if (id === 'restart') {
    const missionId = restartTarget(RUNTIME.save);
    if (missionId) startGame(missionId);
    return;
  }
  showMenu();
}

/** Photo mode over the live renderer, from the pause menu, V or a controller. */
function openPhotoModeInGame() {
  if (!RUNTIME.session) return null;
  if (RUNTIME.photo) return RUNTIME.photo;
  // The timeline editor owns the screen (and may be previewing a shot).
  if (isTimelinePreviewing() || document.querySelector('.tgg-timeline')) {
    RUNTIME.hud?.showToast?.('Close the cinematic timeline first.', 3);
    return null;
  }
  if (RUNTIME.session.cinematicActive) {
    RUNTIME.hud?.showToast?.('Let the scene finish before taking a photo.', 3);
    return null;
  }
  RUNTIME.hud?.setPaused?.(false);
  RUNTIME.photo = openPhotoMode({
    session: RUNTIME.session,
    hud: RUNTIME.hud,
    onClose: () => {
      RUNTIME.photo = null;
      RUNTIME.hud?.setPaused?.(false);
    },
  });
  return RUNTIME.photo;
}

function startGame(missionId, options = {}) {
  if (!RUNTIME.save) {
    showCreation();
    return;
  }
  const checkpoint = options.resumePosition ? readWorldPosition(RUNTIME.save) : null;
  if (checkpoint) missionId = checkpoint.sceneId;
  // Defence in depth: the menu and phone already hide locked missions, but a
  // direct startGame call must not bypass the same rule.
  const requestedMission = MISSIONS.find((entry) => entry.id === missionId) || null;
  // `bypassAvailability` is only ever passed by the #debug acceptance hook.
  if (requestedMission && !options.bypassAvailability) {
    const access = missionAvailable(RUNTIME.save, requestedMission, MISSIONS);
    if (!access.available) {
      showMenu();
      window.alert?.(access.reason || 'That mission is locked.');
      return;
    }
  }
  if (!webglSupported()) {
    clearRoot();
    root.appendChild(
      h(
        'div',
        { class: 'w-fallback' },
        h('h1', { text: 'Graphics not available' }),
        h('p', { text: 'TGG World needs WebGL 2 or WebGL 1. Enable hardware acceleration or try another browser, then reload.' }),
        h('button', { class: 'w-btn primary', type: 'button', text: 'Reload', onclick: () => location.reload() }),
      ),
    );
    return;
  }
  clearRoot();
  RUNTIME.lastMission = missionId;
  document.body.classList.add('world-playing');
  const gameRoot = h('div', { class: 'w-game' });
  const canvasHost = h('div', { class: 'w-canvas-host' });
  gameRoot.appendChild(canvasHost);
  root.appendChild(gameRoot);

  const hud = createHud({
    root: gameRoot,
    touch: detectProfile() === 'mobile' || RUNTIME.save.settings?.touchControls === true,
    reducedMotion: !!RUNTIME.save.settings?.reducedMotion,
  });
  RUNTIME.save = ensurePhone(RUNTIME.save);
  // Maya's thread is read off the save, not fired once: a reload, a replay or a
  // hand-broken phone block restores exactly the messages the missions earned.
  RUNTIME.save = syncMayaThread(RUNTIME.save);
  applyAccessibility();
  const audio = createAudio({ enabled: RUNTIME.save.settings?.sound !== false, deferUntilGesture: true });
  // Start/Continue can carry the active click into this synchronous session.
  // A stored save or async boot alone never counts as permission to play sound.
  if (navigator.userActivation?.isActive) audio.unlock();
  RUNTIME.hud = hud;
  RUNTIME.audio = audio;
  hud.setSave(RUNTIME.save);
  // Normal play begins in the live world. Film sequences remain explicit
  // Studio previews and never seize the camera on scene entry.
  const display = applyDisplaySettings();
  const recorder = createPlaytestRecorder();
  const session = createSession({
    recorder,
    container: canvasHost,
    hud,
    audio,
    save: RUNTIME.save,
    displayProfile: display,
    callbacks: {
      onMissionComplete: ({ missionId: completedId, rewards }) => {
        const mission = missionById(completedId);
        const applied = applyMissionResult(RUNTIME.save, {
          missionId: completedId,
          rewards: {
            ...rewards,
            unlocks: mission?.unlocks || [],
            // D2: story districts are the eight LORE ids. Studio Row is the only
            // district m1-01 opens; m1-03's destination is already Studio Row,
            // so it must not grant its own way in.
            districts: completedId === 'm1-01-deadline-gate-9' ? ['studio-row'] : [],
          },
        });
        if (applied.ok) {
          RUNTIME.save = pushAlert(applied.save, {
            kind: 'mission',
            title: `${mission?.title || 'Mission'} complete`,
            body: `Paid $${Math.round(rewards?.cash || 0)} · +${rewards?.reputation || 0} rep · +${rewards?.xp || 0} XP`,
            section: 'missions',
          });
          // The thread reads the clear that was just written, so a finished
          // chapter leaves its message waiting in the phone.
          RUNTIME.save = syncMayaThread(recordStoryCompletion(RUNTIME.save, completedId));
          persistSave();
          hud.setSave(RUNTIME.save);
          hud.refreshPhone();
        }
        return RUNTIME.save;
      },
      onMissionStart: ({ missionId: startedId, save: startedSave }) => {
        // The session's start path writes nothing; this only persists the save
        // it hands back.
        if (!startedSave) return RUNTIME.save;
        RUNTIME.save = recordStoryStart(startedSave, startedId);
        persistSave();
        hud.setSave(RUNTIME.save);
        return RUNTIME.save;
      },
      onGate9Decision: (next, { deferred } = {}) => {
        // Act 1.5.3: the player answered Tariq. Persist the handoff before the
        // mission loads (or before the deferral returns to the menu).
        if (!next) return RUNTIME.save;
        const decisionSave = deferred && ['campaign', 'mission'].includes(readEntry(next).mode)
          ? storyFreeRoam(next) : next;
        RUNTIME.save = pushAlert(decisionSave, {
          kind: 'mission',
          title: deferred ? 'Gate 9 deferred' : 'Gate 9 accepted',
          body: deferred
            ? 'You told Tariq not tonight. Crate 808 is still on the board when you are ready.'
            : 'You took the call. Crate 808 is waiting at Gate 9.',
          section: 'missions',
        });
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onMissionDecision: ({ missionId: decisionMissionId, choiceId, effects }) => {
        const next = applyDecision(RUNTIME.save, decisionMissionId, choiceId);
        if (next) {
          const mission = missionById(decisionMissionId);
          RUNTIME.save = pushAlert(next, {
            kind: 'mission',
            title: `Decision · ${mission?.title || decisionMissionId}`,
            body: effects?.note || 'Your answer is in the save.',
            section: 'missions',
          });
          persistSave();
          hud.setSave(RUNTIME.save);
        }
        return RUNTIME.save;
      },
      onMayaTerms: (choiceId) => {
        // Chapter 7's invitation. The flag is the agreement, not a key: the
        // chapter is opened by the saved completion list, never by this.
        RUNTIME.save = recordMayaTerms(RUNTIME.save, choiceId);
        RUNTIME.save = syncMayaThread(RUNTIME.save);
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onChapterChoice: ({ missionId, choiceId }) => {
        // The poster, the producer line, the festival door and the desk are the
        // chapters' consequences. Completion and pay stay with the mission
        // runtime; this only records the answer, and answering again changes
        // nothing.
        const ninth = typeof missionId === 'string' && missionId.startsWith('m9-');
        const decisions = ninth ? CHAPTER_NINE_DECISIONS : CHAPTER_EIGHT_DECISIONS;
        const choice = decisions.find((entry) => entry.id === choiceId) || null;
        RUNTIME.save = ninth
          ? recordChapterNineChoice(RUNTIME.save, choiceId)
          : recordChapterEightChoice(RUNTIME.save, choiceId);
        if (choice) {
          RUNTIME.save = pushAlert(RUNTIME.save, {
            kind: 'mission',
            title: `${ninth ? 'The Headline' : 'Name on It'} · ${choice.label}`,
            body: choice.line,
            section: 'missions',
          });
        }
        RUNTIME.save = syncMayaThread(RUNTIME.save);
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onCustomMusic: (operation, payload, context) => {
        const previous = RUNTIME.save;
        const next = operation === 'track' ? trackCustomMusicRollout(previous, payload, context)
          : operation === 'advance' ? advanceCustomMusicRollout(previous, payload, context) : null;
        if (!next || next === previous) return next;
        RUNTIME.save = next;
        if (!persistSave().ok) { RUNTIME.save = previous; return null; }
        return RUNTIME.save;
      },
      onVenue: ({ venueId, state, cash = 0, reputation = 0, xp = 0 }) => {
        const save = RUNTIME.save;
        const profile = save.profile;
        const nextXp = Math.max(0, (profile.xp || 0) + (Number(xp) || 0));
        RUNTIME.save = {
          ...save,
          world: {
            ...(save.world || {}),
            venues: { ...(save.world?.venues || {}), [venueId]: state },
          },
          profile: {
            ...profile,
            cash: Math.max(0, (profile.cash || 0) + (Number(cash) || 0)),
            reputation: Math.max(0, (profile.reputation || 0) + (Number(reputation) || 0)),
            xp: nextXp,
          },
          progress: { ...save.progress, level: levelForXp(nextXp).level, xp: nextXp },
          modified: Date.now(),
        };
        RUNTIME.save = pushAlert(RUNTIME.save, {
          kind: 'venue',
          title: `${venueById(venueId)?.name || 'Midtown'} paid out`,
          body: `${cash ? `$${cash} · ` : ''}${reputation ? `+${reputation} rep · ` : ''}${xp ? `+${xp} XP` : 'Noted in your file.'}`,
          section: 'jobs',
        });
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onStudioBooking: ({ save: next, booking } = {}) => {
        // The desk already produced the next save (cash, XP, venue block); the
        // host only records it and tells the phone, exactly like a venue payout.
        if (!next) return RUNTIME.save;
        RUNTIME.save = pushAlert(next, {
          kind: 'venue',
          title: `Studio 808 booked · ${booking?.label || 'session'}`,
          body: `${booking?.line || 'Your name is on the room sheet.'}`,
          section: 'jobs',
        });
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onLabelOffer: ({ save: next, take } = {}) => {
        // The take qualified; the label's meeting is on the phone before the
        // player walks next door.
        if (!next) return RUNTIME.save;
        RUNTIME.save = pushAlert(next, {
          kind: 'venue',
          title: 'Northside heard the take',
          body: `${take?.gradeLabel || 'Clean take'}${take?.percent != null ? ` · ${take.percent}%` : ''} · the label office on Studio Row has a meeting for you.`,
          section: 'messages',
        });
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onLabelDeal: ({ save: next, result, choice } = {}) => {
        if (!next) return RUNTIME.save;
        RUNTIME.save = pushAlert(next, {
          kind: 'venue',
          title: choice === 'sign' ? `Signed to Northside · $${result?.cash ?? 0} advance` : 'Passed on Northside',
          body: result?.line || 'The label remembers the meeting.',
          section: 'jobs',
        });
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onSecondSingleComplete: ({ save: next, title } = {}) => {
        // The last objective is paid through the same career reward path as a
        // story mission: once, idempotently, and in the existing wallet.
        if (!next) return RUNTIME.save;
        const applied = applyMissionResult(next, {
          missionId: SECOND_SINGLE_ID,
          rewards: SECOND_SINGLE.rewards,
        });
        if (!applied.ok) {
          RUNTIME.save = next;
          persistSave();
          hud.setSave(RUNTIME.save);
          return RUNTIME.save;
        }
        const gained = applied.duplicate ? { cash: 0, reputation: 0, xp: 0 } : applied.granted;
        RUNTIME.save = pushAlert(applied.save, {
          kind: 'venue',
          title: applied.duplicate ? 'Second Door · already paid' : 'Second Door · mission complete',
          body: `“${title || 'Second Door'}” is in Records · +$${gained.cash} · +${gained.reputation} rep · +${gained.xp} XP`,
          section: 'jobs',
        });
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onCityCall: (action,payload,context) => {
        const previous=RUNTIME.save;
        const result=applyProceduralStory(previous,action,payload,context);
        if(!result.ok || result.save===previous)return result;
        RUNTIME.save=result.save;
        const written=persistSave();
        if(!written?.ok){
          RUNTIME.save=previous;
          return {ok:false,reason:written?.message||'City Call choice could not be saved.'};
        }
        return {...result,save:RUNTIME.save};
      },
      onMusic: ({ save: next, title, body, section = 'jobs', cityCallEvent, cityCallContext } = {}) => {
        // The portfolio, the release desk and the release itself all produce a
        // whole save; the host only records it, tells the phone and persists.
        if (!next) return RUNTIME.save;
        const reacted = withCityCallBonus(recordReleasedTracks(RUNTIME.save, next),cityCallEvent,cityCallContext);
        const previous=RUNTIME.save;
        RUNTIME.save = title ? pushAlert(reacted, { kind: 'venue', title, body: body || '', section }) : reacted;
        const written=persistSave();
        if(!written?.ok){RUNTIME.save=previous;return previous;}
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onReleaseDay: ({ day }) => {
        // Imani's second brief follows the first record that actually earned:
        // the mission is armed once, from the settlement, and its own note is
        // the introduction. Nothing is paid until the take exists.
        const second = startSecondSingle(RUNTIME.save, { day });
        if (second.ok) {
          RUNTIME.save = receiveMessage(second.save, NORTHSIDE_LABEL.contactId, second.line);
          hud.showToast('Imani · a second single is waiting in Messages', 5.4);
        }
        // PRESS HOUSE campaigns advance on the same midnight clock that pays
        // royalties, and each campaign night is written once.
        const promotion = resolvePromotionDay(RUNTIME.save, { day });
        if (promotion.changed) {
          RUNTIME.save = promotion.save;
          promotion.finished.forEach((campaign) => {
            RUNTIME.save = receiveMessage(RUNTIME.save, NORTHSIDE_LABEL.contactId, promotionReaction(campaign));
          });
          if (promotion.finished.length) {
            const gained = promotion.finished.reduce((sum, campaign) => sum + (campaign.results?.followers || 0), 0);
            hud.showToast(`PRESS HOUSE · campaign finished · +${gained} followers`, 5.2);
          } else if (promotion.entries.length) {
            hud.showToast(`PRESS HOUSE · +${promotion.following} followers tonight`, 4.4);
          }
        }
        // The first released master opens both rooms that work it: PRESS HOUSE
        // on Studio Row and The Crown's stage. Imani says it once, in her own
        // thread, and the flags make both introductions survive a reload.
        const released = readMusic(RUNTIME.save).tracks.filter((track) => track.status === 'released');
        if (released.length) {
          // Imani points at the strongest released master, not the newest file.
          const lead = released.slice().sort((a, b) => (b.percent || 0) - (a.percent || 0))[0];
          const flags = RUNTIME.save.world?.story?.flags || {};
          if (!flags['press-house-introduced']) {
            RUNTIME.save = withStoryFlags(
              receiveMessage(
                RUNTIME.save,
                NORTHSIDE_LABEL.contactId,
                `PRESS HOUSE is on Studio Row, between the label office and Vinyl & Tape. They work campaigns by the night — take them “${lead.title}” and let the city hear it.`,
              ),
              { 'press-house-introduced': true },
            );
            hud.showToast('Imani · PRESS HOUSE is on Studio Row', 5.2);
          }
          if (!flags['crown-invited']) {
            RUNTIME.save = withStoryFlags(
              receiveMessage(
                RUNTIME.save,
                NORTHSIDE_LABEL.contactId,
                `THE CROWN has a Tuesday slot with your name on it. Bring released songs — a set is three at most — and hit the drops. A real room remembers a real set.`,
              ),
              { 'crown-invited': true },
            );
            hud.showToast('Imani · THE CROWN has a slot for you', 5.4);
          }
        }
        // The game-day royalty settlement: every released master pays its
        // agreement once, and the ledger is what makes a reload a no-op.
        const result = settleReleaseDay(RUNTIME.save, { day });
        if (result.entries.length) {
          RUNTIME.save = pushAlert(result.save, {
            kind: 'venue',
            title: `Royalties · night ${day}`,
            body: `$${result.paid} from ${result.entries.length} record${result.entries.length === 1 ? '' : 's'} · settled once in the ledger.`,
            section: 'jobs',
          });
          // How the record performed is what earns the second chance: the offer
          // is written once, from the ledger that just paid.
          const followUp = checkFollowUp(RUNTIME.save, { day });
          if (followUp.ok) {
            // The message carries its own alert; a second one would just repeat it.
            RUNTIME.save = receiveMessage(followUp.save, NORTHSIDE_LABEL.contactId, followUp.line);
            hud.showToast(`Northside wants a follow-up · ${followUp.followUp.rate}% and a covered room`, 5.2);
          }
        }
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        if (result.entries.length) {
          hud.showToast(`Royalties · +$${result.paid} from ${result.entries.length} record${result.entries.length === 1 ? '' : 's'}`, 4.6);
        }
        return RUNTIME.save;
      },
      onPromotion: ({ save: next, campaign = null, line = '' } = {}) => {
        // PRESS HOUSE writes the campaign or the remembered selection; the host
        // persists it and tells the phone. The wallet was already debited.
        if (!next) return RUNTIME.save;
        RUNTIME.save = campaign
          ? pushAlert(next, {
              kind: 'venue',
              title: `PRESS HOUSE · ${campaign.name}`,
              body: `${line} $${campaign.cost} · ${campaign.nights} nights · “${campaign.title}”`,
              section: 'jobs',
            })
          : next;
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onCrownShow: ({ save: next, result, cityCallContext }) => {
        if (!next || !result) return RUNTIME.save;
        const previous=RUNTIME.save;
        next=withCityCallBonus(next,{family:'concert',site:'the-crown',score:result.quality,success:true,key:'crown:'+result.id},cityCallContext);
        const set = (result.setlist || []).map((track) => `“${track.title}”`).join(' · ');
        RUNTIME.save = pushAlert(next, {
          kind: 'show',
          title: `THE CROWN · ${result.format.title}`,
          body: `${set ? `${set} · ` : ''}${result.sold}/${result.capacity} in · ${result.crowd?.label || 'Room'} crowd · score ${result.quality} · $${result.cash}${
            result.guarantee ? ` (incl. $${result.guarantee} guarantee)` : ''
          } · +${result.reputation} rep · career +${result.careerXp} XP · +${result.following} followers${
            result.headliner ? ' · HEADLINER UNLOCKED' : ''
          }`,
          section: 'jobs',
        });
        // Imani reads the room back: a strong set earns the return slot, a weak
        // one is named plainly. Both are consequences, not consolation prizes.
        const line =
          result.quality >= 70
            ? `That Crown set moved ${result.following} people onto the list. Ivy wants you back — the return slot carries a $${CROWN_GUARANTEE} guarantee if the room holds. Do not waste it.`
            : result.quality >= 42
              ? `A ${result.crowd?.label?.toLowerCase() || 'warm'} room, ${result.sold} in. Nothing broke and nothing broke out. Play the next set like the last song matters.`
              : `That was a polite room, not a Crown room. The stage stays yours, but the door will be lighter next time — bring a set worth the walk.`;
        RUNTIME.save = receiveMessage(RUNTIME.save, NORTHSIDE_LABEL.contactId, line);
        const written=persistSave();
        if(!written?.ok){RUNTIME.save=previous;return previous;}
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onUptownShow: (show) => {
        const previous=RUNTIME.save;
        const settled=settleResidencyShow(previous,show);
        if (!settled.ok) return settled;
        const result=settled.result;
        RUNTIME.save=pushAlert(settled.save,{
          kind:'venue',title:`${venueById(result.venueId)?.name} · ${result.title}`,
          body:`${result.promoter} · ${result.score}/100 · ${result.success?'$'+result.cash+' paid':'No payout'}${result.earnedVIP?' · VIP backstage unlocked':''}`,
          section:'map',
        });
        const receipt=persistSave();
        if (!receipt.ok) {
          RUNTIME.save=previous;
          return {ok:false,reason:receipt.message||'Set could not be saved. Nothing was paid.'};
        }
        return {...settled,save:RUNTIME.save};
      },
      onCircuitShow: ({ save: next, result, cityCallContext }) => {
        if (!next || !result) return RUNTIME.save;
        const previous=RUNTIME.save;
        next=withCityCallBonus(next,{family:'concert',site:result.venueId,score:result.score,success:result.success===true,
          key:'circuit:'+result.id},cityCallContext);
        RUNTIME.save = pushAlert(next, {
          kind: 'booking',
          title: `${result.support ? `${result.headliner} · support` : result.venueName} · ${result.title}`,
          body: `${result.support ? `${result.venueName} · ` : ''}${result.promoter} · ${result.crowd.label} crowd · score ${result.score}/${result.threshold} · ${
            result.success ? `$${result.cash} guarantee + share` : 'guarantee withheld'
          }${result.followers ? ` · +${result.followers} followers` : ''} · +${result.reputation} rep · ${result.scene.label}`,
          section: 'bookings',
        });
        // The promoter remembers the room in their own thread, not a popup.
        const line = result.support
          ? result.success
            ? `${result.headliner} kept you on the bill: ${result.score} on the room's card, ${result.followers} of their crowd on your list. The scene noticed. ${result.headliner} will ask again if the room stays yours.`
            : `${result.headliner}'s crowd did not come with you — ${result.score} against the ${result.threshold} the bill needed. No guarantee, but the room is still there. Play it again before you ask for a bigger slot.`
          : result.success
            ? `${result.venueName} set landed: ${result.score} on the room's card, ${result.followers} new names on the list. I will put you on the next board.`
            : `That set did not clear the room — ${result.score} against the ${result.threshold} I needed. The guarantee stays with the house. Play the next one like it costs you something.`;
        RUNTIME.save = receiveMessage(RUNTIME.save, result.promoterId, line);
        const written=persistSave();
        if(!written?.ok){RUNTIME.save=previous;return previous;}
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onBookingSync: ({ day, hour }) => {
        const result = ensureBookings(RUNTIME.save, { day, hour });
        let next = result.changed ? result.save : RUNTIME.save;
        // The support bill rolls with the same night: scenes that cleared their
        // gates put a headliner's slot on the phone, and an old slot expires.
        const support = ensureSupportOffers(next, { day, hour, standing: promoterStandings(next) });
        if (support.changed) next = support.save;
        if (!result.changed && !support.changed) return RUNTIME.save;
        RUNTIME.save = next;
        persistSave();
        hud.setSave(RUNTIME.save);
        return RUNTIME.save;
      },
      onOpportunitySync: ({ day, hour }) => {
        const result = ensureOpportunities(RUNTIME.save, { day, hour });
        if (!result.changed) return RUNTIME.save;
        RUNTIME.save = result.save;
        if (result.offers?.length) {
          // The board is a phone notification, not a silent table refresh.
          RUNTIME.save = pushAlert(RUNTIME.save, {
            kind: 'opportunity',
            title: 'Opportunity board · new posts',
            body: result.offers.map((offer) => `${offer.title} ($${offer.pay})`).join(' · '),
            section: 'jobs',
          });
        }
        if (result.missed?.length) {
          RUNTIME.save = pushAlert(RUNTIME.save, {
            kind: 'opportunity',
            title: 'Missed work',
            body: `${result.missed.map((entry) => entry.title).join(' · ')} · the hosts noticed.`,
            section: 'jobs',
          });
        }
        persistSave();
        hud.setSave(RUNTIME.save);
        return RUNTIME.save;
      },
      onOpportunityWork: ({ venueId, day, hour }) => {
        const result = settleOpportunityAfterVenueWork(RUNTIME.save, { venueId, day, hour });
        if (!result?.save) return null;
        if (!result.ok) {
          RUNTIME.save = result.save;
          persistSave();
          hud.setSave(RUNTIME.save);
          return null;
        }
        RUNTIME.save = pushAlert(result.save, {
          kind: 'opportunity',
          title: `Job done · ${result.offer.title}`,
          body: `$${result.reward.cash} · +${result.reward.reputation} rep · +${result.reward.xp} XP · career +${result.reward.careerXp} XP · +${result.reward.followers} followers`,
          section: 'jobs',
        });
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.showToast(
          `${result.offer.title} · $${result.reward.cash} · +${result.reward.reputation} rep · +${result.reward.followers} followers`,
          5,
        );
        audio.success();
        return result;
      },
      onBookingArrival: ({ venueId, day, hour }) => {
        const arrival = greetBookingArrival(RUNTIME.save, { venueId, day, hour });
        if (!arrival?.save) return null;
        if (arrival.line) {
          RUNTIME.save = arrival.save;
          persistSave();
          hud.setSave(RUNTIME.save);
        }
        return arrival;
      },
      onBookingComplete: ({ venueId, action, day, hour, success, result: activity }) => {
        const result = completeBooking(RUNTIME.save, { venueId, action, day, hour, success, result: activity });
        if (!result?.save) return null;
        RUNTIME.save = result.save;
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return result;
      },
      onCrewMeetSettle: (run) => {
        const previous=RUNTIME.save;
        const result=settleCrewMeetRace(previous,run);
        if(!result.ok||result.save===previous)return result;
        try {
          const storageOverride=globalThis.localStorage;
          if(!storageOverride)return {ok:false,reason:'No durable save available.'};
          RUNTIME.save=result.save;
          const receipt=persistSave({storageOverride});
          if(receipt.ok){
            hud.setSave(RUNTIME.save);hud.refreshPhone();
            return {...result,save:RUNTIME.save};
          }
        } catch {}
        RUNTIME.save=previous;
        return {ok:false,reason:'Could not save the race result. No payout changed.'};
      },
      onGarageValet: (next, position) => {
        // Commit the ledger and spawn checkpoint together in browser storage
        // before altering the local vehicle mesh. Never use volatile fallback.
        const prior=RUNTIME.save;
        try {
          const storageOverride=globalThis.localStorage;
          if (!storageOverride) return null;
          RUNTIME.save=next;
          if (persistSave({positionOverride:position,storageOverride}).ok) return RUNTIME.save;
        } catch {
          // The localStorage accessor itself can throw in restricted browsers.
        }
        RUNTIME.save=prior;
        return null;
      },
      onSideHustle: (request, context) => {
        const previous=RUNTIME.save;
        const result=transactSideHustle(previous,request,context);
        if(!result.ok)return result;
        RUNTIME.save=withCityCallBonus(result.save,{family:'escort',site:result.job?.id,success:result.action==='deliver',
          key:'hustle:'+request.receipt},{free:context.freeRoam,day:context.day});
        const written=persistSave();
        if(!written?.ok){
          RUNTIME.save=previous;
          return {ok:false,reason:written?.message || 'The contract was not saved or paid.'};
        }
        return {...result,save:RUNTIME.save};
      },
      onProFitment: ({id,fitment}) => {
        const prior=RUNTIME.save;
        const result=applyProFitment(prior,id,fitment);
        if(!result.ok) return result;
        try {
          const storageOverride=globalThis.localStorage;
          if(storageOverride){
            RUNTIME.save=result.save;
            const written=persistSave({storageOverride});
            if(written.ok)return {...result,save:RUNTIME.save};
            RUNTIME.save=prior;
            return {ok:false,reason:written.message || 'Fitment could not be saved. Nothing was changed.'};
          }
        }catch{}
        RUNTIME.save=prior;
        return {ok:false,reason:'Fitment could not be saved. Nothing was changed.'};
      },
      onDebugSave: (next) => {
        if (!next) return RUNTIME.save;
        RUNTIME.save = next;
        persistSave();
        return RUNTIME.save;
      },
      onCareerActivity: ({ venueId, action, day, success }) => {
        const result = applyCareerActivity(RUNTIME.save, { venueId, action, day, success });
        if (!result?.save) return null;
        RUNTIME.save = pushAlert(result.save, {
          kind: 'career',
          title: result.success ? `Career gig · ${result.gig.title}` : `Career setback · ${result.gig.title}`,
          body: result.success
            ? `$${result.cash} · +${result.careerXp} career XP · +${result.reputation} rep${
                result.milestones.length ? ` · ${result.milestones.length} milestone unlocked` : ''
              }`
            : result.line,
          section: 'jobs',
        });
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return result;
      },
      onCareerWork: ({ venueId, hour, day, sideId }) => {
        // The night, not the calendar day: a shift worked after midnight
        // belongs to the night the booking board is still on.
        const night = bookingNight(day, hour);
        const result = sideId
          ? applySideWork(RUNTIME.save, { sideId, venueId, hour, day, night })
          : applyCareerWork(RUNTIME.save, { venueId, hour, day, night });
        if (!result) return null;
        const nextXp = result.save.profile?.xp || 0;
        RUNTIME.save = {
          ...result.save,
          progress: { ...result.save.progress, level: levelForXp(nextXp).level, xp: nextXp },
        };
        RUNTIME.save = pushAlert(RUNTIME.save, {
          kind: 'job',
          title: `${careerWork(RUNTIME.save, { hour }).label} · ${result.rank}`,
          body: `$${result.cash} · +${result.reputation} rep · career +${result.careerXp} XP${
            result.tierUp ? ' · RANK UP' : ''
          }`,
          section: 'jobs',
        });
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return result;
      },
      onRadioStation: id => {
        if(!worldRadioStation(id))return {ok:false};
        const previous=RUNTIME.save;
        RUNTIME.save={...previous,settings:{...previous.settings,worldRadioStation:id}};
        const written=persistSave();
        if(!written?.ok){RUNTIME.save=previous;return written||{ok:false};}
        return {ok:true,save:RUNTIME.save};
      },
      onAct2CultureSave: (key, value) => {
        if (!['act2Gram', 'act2Radio'].includes(key)) return { ok: false };
        const previous = RUNTIME.save;
        RUNTIME.save = { ...previous, world: { ...previous.world, [key]: value }, modified: Date.now() };
        if (key === 'act2Radio') RUNTIME.save = recordCypherWin(previous, RUNTIME.save, value);
        const receipt = persistSave();
        if (!receipt.ok) {
          RUNTIME.save = previous;
          return receipt;
        }
        return { ok: true, save: RUNTIME.save };
      },
      onCypherDuelFinish: (battle,cityCallContext) => {
        const previous=RUNTIME.save;
        const result=settleCypherBattle(previous,battle);
        if(!result.ok)return result;
        RUNTIME.save=withCityCallBonus(result.save,{family:'cypher',site:cityCallContext?.site,success:result.verdict==='win',
          key:'cypher:'+result.receipt?.id},cityCallContext);
        const receipt=persistSave();
        if(!receipt.ok){
          RUNTIME.save=previous;
          return {ok:false,reason:receipt.message};
        }
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return {...result,save:RUNTIME.save};
      },
      onI77Milestone: (event) => {
        const previous = RUNTIME.save;
        const next = recordI77Milestone(previous, event);
        if (next === previous) return {ok:false};
        RUNTIME.save = next;
        if (!persistSave().ok) { RUNTIME.save = previous; return {ok:false}; }
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return {ok:true,save:RUNTIME.save};
      },
      onStreetballCooldown: (seconds) => {
        RUNTIME.save = tickStreetballCarryover(RUNTIME.save, seconds);
        return RUNTIME.save;
      },
      onAdrenalineWallet: (action) => {
        const previous=RUNTIME.save;
        const result=applyAdrenalineWallet(previous,action);
        if(!result.ok||result.save===previous)return result;
        RUNTIME.save=result.save;
        const receipt=persistSave();
        if(!receipt.ok){
          RUNTIME.save=previous;
          return {ok:false,reason:receipt.message||'Game cash stake could not be saved.'};
        }
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onStreetballStake: (game) => {
        const previous = RUNTIME.save;
        const result = reserveStreetballStake(previous, game);
        if (!result.ok || result.save === previous) return result;
        RUNTIME.save = result.save;
        const receipt = persistSave();
        if (!receipt.ok) {
          RUNTIME.save = previous;
          return {ok:false,reason:receipt.message || 'Entry could not be saved.'};
        }
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onLifetimeAspiration: id=>{
        const prior=RUNTIME.save, result=chooseLifetimeAspiration(prior,id);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        const stored=persistSave();
        if(!stored.ok){RUNTIME.save=prior;return {ok:false};}
        hud.setSave(RUNTIME.save);
        return {ok:true,save:RUNTIME.save};
      },
      onCrewHangout: (action,payload,context) => {
        const previous=RUNTIME.save;
        const result=applyCrewHangout(previous,action,payload,context);
        if(!result.ok) return result;
        RUNTIME.save=result.save;
        const receipt=persistSave();
        if(!receipt?.ok){
          RUNTIME.save=previous;
          return {ok:false,reason:receipt?.message || 'The meetup could not be saved.'};
        }
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onProAmRestart: () => {
        const previous=RUNTIME.save;
        const result=startNextProAmSeason(previous);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        if(persistSave().ok)return {...result,save:RUNTIME.save};
        RUNTIME.save=previous;
        return {ok:false,reason:'The new Pro-Am season could not be saved.'};
      },
      onStreetballFinish: (game,cityCallContext) => {
        const previous = RUNTIME.save;
        const result = settleStreetballGame(previous, game);
        if (!result.ok || result.already) return result;
        const league=game.proAmFixtureId ? applyProAmGame(result.save,game) : null;
        if(league&&!league.ok)return {...league,save:previous};
        const matchSave=league?.save || result.save;
        const planId=game.crewGuest?.id;
        const social=planId ? applyCrewHangout(matchSave,'pickupDone',{id:planId,game},{free:true}) : null;
        const won=(Number(result.save.world.streetball?.wins)||0)>(Number(previous.world?.streetball?.wins)||0);
        RUNTIME.save = withCityCallBonus(recordPickupWin(social?.ok ? social.save : matchSave, game),
          {family:'court',site:game.courtId,success:won,key:'court:'+game.id},cityCallContext);
        const extendedCast=completeExtendedCourtReceipt(previous,RUNTIME.save,game,cityCallContext);
        if(extendedCast)RUNTIME.save=extendedCast.save;
        const receipt = persistSave();
        if (!receipt.ok) {
          RUNTIME.save = previous;
          return { ok:false, reason: receipt.message || 'Match wasn’t saved. Try saving the result again.' };
        }
        return { ...result, save: RUNTIME.save,extendedCastCompleted:extendedCast?.completed===true };
      },
      onStreetballGear: (action, value) => {
        const previous = RUNTIME.save;
        const result = action === 'equip' ? equipStreetballGear(previous,value) : unequipStreetballGear(previous,value);
        if (!result.ok) return result;
        RUNTIME.save = result.save;
        const receipt = persistSave();
        if (!receipt.ok) {
          RUNTIME.save = previous;
          return { ok:false, message: receipt.message || 'Gear wasn’t saved.' };
        }
        return { ...result, save:RUNTIME.save };
      },
      onChesterBusSettlement: (ride) => {
        const previous = RUNTIME.save;
        if (ride?.role === 'passenger-arrival') return { ok:!!persistSave()?.ok, save:RUNTIME.save };
        const fare = settleChesterBus(previous, ride);
        if (!fare.ok || !fare.amount) return fare;
        RUNTIME.save = fare.save;
        const receipt = persistSave();
        if (!receipt?.ok) {
          RUNTIME.save = previous;
          return { ok:false };
        }
        return { ...fare, save:RUNTIME.save };
      },
      onWorldClock: ({ hour, day, activeMinutes, seatedMinutes }) => {
        RUNTIME.save = advanceNeeds(RUNTIME.save, { activeMinutes, seatedMinutes, hour, day });
        RUNTIME.save = { ...RUNTIME.save, world: { ...(RUNTIME.save.world || {}), hour, day } };
        persistSave();
        hud.setSave(RUNTIME.save);
        return RUNTIME.save;
      },
      onBatchBConvoy: (runReceipt) => {
        const previous = RUNTIME.save;
        const result = completeBatchBConvoy(previous, runReceipt);
        if (!result.ok) return result;
        RUNTIME.save = result.save;
        const receipt = persistSave();
        if (!receipt.ok) {
          RUNTIME.save = previous;
          return { ok: false, reason: receipt.message || 'The convoy result could not be saved.' };
        }
        return { ...result, save: RUNTIME.save };
      },
      onLiveCityEvent: (proof) => {
        const previous=RUNTIME.save;
        const result=settleLiveCityEvent(previous,proof);
        if(!result.ok||result.already)return result;
        RUNTIME.save=result.save;
        const written=persistSave();
        if(!written?.ok) {
          RUNTIME.save=previous;
          return {ok:false,reason:written?.message || 'Pop-up reward could not be saved.'};
        }
        return {...result,save:RUNTIME.save};
      },
      onChesterCareerStep: (proof, context) => {
        const previous=RUNTIME.save;
        const result=commitChesterCareerStep(previous,proof,context);
        if(!result.ok||result.already)return result;
        RUNTIME.save=result.save;
        const written=persistSave();
        if(!written?.ok) {
          RUNTIME.save=previous;
          return {ok:false,reason:written?.message || 'This Chester step could not be saved.'};
        }
        return {...result,save:RUNTIME.save};
      },
      onNextAlbums: (action,payload,context) => {
        const previous=RUNTIME.save;
        const result=applyNextAlbums(previous,action,payload,context);
        if(!result.ok||result.save===previous)return result;
        RUNTIME.save=result.save;
        const written=persistSave();
        if(!written?.ok){
          RUNTIME.save=previous;
          return {ok:false,reason:written?.message||'The chapter could not be saved; nothing changed.'};
        }
        return {...result,save:RUNTIME.save};
      },
      onDarkDays: (action,payload,context) => {
        const previous=RUNTIME.save;
        const result=applyDarkDays(previous,action,payload,context);
        if(!result.ok||result.save===previous)return result;
        RUNTIME.save=result.save;
        const written=persistSave();
        if(!written?.ok){
          RUNTIME.save=previous;
          return {ok:false,reason:written?.message||'Dark Days could not save; nothing changed.'};
        }
        return {...result,save:RUNTIME.save};
      },
      onWorldTour: (action,payload,context) => {
        const previous=RUNTIME.save;
        const result=applyWorldTour(previous,action,payload,context);
        if (!result.ok) return result;
        RUNTIME.save=result.save;
        const written=persistSave({positionOverride:result.position});
        if (!written?.ok) {
          RUNTIME.save=previous;
          return {ok:false,reason:written?.message || 'Tour progress could not be saved; nothing moved.'};
        }
        return {...result,save:RUNTIME.save};
      },
      onPhone: (action, payload = {}) => {
        if (action === 'exit78Trial') {
          const session = RUNTIME.session;
          const focus = document.activeElement;
          import('./game/exit78-panel.js').then(({ openExit78Trial }) => {
            if (session !== RUNTIME.session || !hud.phoneOpen || document.querySelector('.w-exit78')) return;
            session.suspendForRace(true);
            const raceStorage = () => {
              try { return window.localStorage; } catch { return null; }
            };
            openExit78Trial({
              graphics: {
                profile:session.graphics?.().profile,
                realisticLighting:RUNTIME.save.settings?.realisticLighting === true,
                bloom:RUNTIME.save.settings?.nextgenBloom !== false,
                reducedMotion:RUNTIME.save.settings?.reducedMotion === true,
              },
              getRivalOffers: () => rivalRaceOffers(RUNTIME.save),
              getRivalBackup: () => readRivalBackup(RUNTIME.save, raceStorage()),
              onRivalBegin: (request) => {
                if (session !== RUNTIME.session || !globalThis.crypto?.randomUUID)
                  return { ok: false, reason: 'A protected career session is required for this wager.' };
                return beginRivalRace(RUNTIME.save, request, {
                  storage: raceStorage(), id: globalThis.crypto.randomUUID(),
                });
              },
              onRivalSettle: (ticket, race) => {
                if (session !== RUNTIME.session)
                  return { ok: false, reason: 'The career session changed. No transfer was made.' };
                const previous = RUNTIME.save;
                const result = settleRivalRace(previous, ticket, race);
                if (!result.ok || result.already) return result;
                RUNTIME.save = result.save;
                const receipt = persistSave();
                if (!receipt.ok) {
                  RUNTIME.save = previous;
                  return { ok: false, reason: receipt.message || 'Race result was not saved; no stake was transferred.' };
                }
                // The suspended play session still references the old object.
                // Adopt the verified save without swapping that object out under it.
                Object.assign(previous, RUNTIME.save);
                RUNTIME.save = previous;
                hud.setSave(previous);
                return { ...result, save: previous };
              },
              onClose: () => {
                session.suspendForRace(false);
                session.syncPhone?.();
                if (focus?.isConnected) focus.focus();
              },
            });
          }).catch(() => {
            session?.suspendForRace(false);
            hud.showToast('Exit 78 could not open on this device. Your career is unchanged.', 4);
          });
          return RUNTIME.save;
        }
        // Moving Day: using the phone is the second thing a new life does.
        markMovingDay('phone');
        const save = RUNTIME.save;
        let next = save;
        if (action === 'save' || action === 'saveSettings') {
          persistSave();
          hud.showToast(action === 'save' ? 'Career saved.' : 'Settings saved.', 2.4);
          return RUNTIME.save;
        }
        if (action === 'send') {
          next = sendMessage(save, payload.contactId, payload.text).save;
        } else if (action === 'call') {
          const result = logCall(save, payload.contactId);
          next = result.save;
          if (result.line) hud.showToast(`Call · ${result.line}`, 4);
        } else if (action === 'readThread') {
          next = markThreadRead(save, payload.contactId);
          // The brief's first objective is the phone: reading Imani's note is
          // the decision to take the record on. No other thread counts.
          if (payload.contactId === NORTHSIDE_LABEL.contactId) {
            const stepped = advanceSecondSingle(next, 'message-read');
            if (stepped.ok) {
              next = stepped.save;
              hud.showToast(`Objective: ${stepped.stepLabel}`, 3.6);
            }
          }
        } else if (action === 'readAlerts') {
          next = markAlertsRead(save);
        } else if (action === 'readAlert') {
          next = markAlertRead(save, payload.id);
        } else if (action === 'clearAlerts') {
          next = clearAlerts(save);
        } else if (action === 'acceptBooking') {
          const night = bookingNight(payload.day ?? save.world?.day, payload.hour ?? save.world?.hour);
          const slots = save.world?.supportSlots;
          if (slots?.day === night && slots.offers?.some((offer) => offer.status === 'accepted')) {
            hud.showToast('You already have a support slot tonight. One bill a night.', 3.6);
            return RUNTIME.save;
          }
          const result = acceptBooking(save, {
            id: payload.id,
            day: payload.day ?? save.world?.day,
            hour: payload.hour ?? save.world?.hour,
          });
          if (result.ok) {
            next = result.save;
            hud.showToast(`${result.offer.npcName} · ${result.offer.venueName} booked.`, 3.4);
          } else {
            hud.showToast(result.reason, 3.4);
          }
        } else if (action === 'declineBooking') {
          const result = declineBooking(save, {
            id: payload.id,
            day: payload.day ?? save.world?.day,
            hour: payload.hour ?? save.world?.hour,
          });
          if (result.ok) {
            next = result.save;
            hud.showToast(`${result.offer.npcName} · offer passed.`, 3.4);
          } else {
            hud.showToast(result.reason, 3.4);
          }
        } else if (action === 'acceptSupport') {
          const result = acceptSupportOffer(save, {
            id: payload.id,
            day: payload.day ?? save.world?.day,
            hour: payload.hour ?? save.world?.hour,
            standing: promoterStandings(save),
          });
          if (result.ok) {
            next = result.save;
            hud.showToast(
              `${result.offer.artistName} · support at ${result.offer.venueName} · $${result.offer.guarantee} guarantee.`,
              4,
            );
          } else {
            hud.showToast(result.reason, 3.6);
          }
        } else if (action === 'declineSupport') {
          const result = declineSupportOffer(save, {
            id: payload.id,
            day: payload.day ?? save.world?.day,
            hour: payload.hour ?? save.world?.hour,
          });
          if (result.ok) {
            next = result.save;
            hud.showToast(`${result.offer.artistName} · slot passed.`, 3.4);
          } else {
            hud.showToast(result.reason, 3.4);
          }
        } else if (action === 'acceptOpportunity') {
          const result = acceptOpportunity(save, {
            id: payload.id,
            day: payload.day ?? save.world?.day,
            hour: payload.hour ?? save.world?.hour,
          });
          if (result.ok) {
            next = pushAlert(result.save, {
              kind: 'opportunity',
              title: `Taken · ${result.offer.title}`,
              body: `${result.offer.hostName} · $${result.offer.pay} on completion · ${venueById(result.offer.venueId)?.name || result.offer.venueId}`,
              section: 'jobs',
            }) || result.save;
            hud.showToast(result.line, 3.8);
          } else {
            hud.showToast(result.message, 3.4);
          }
        } else if (action === 'declineOpportunity') {
          const result = declineOpportunity(save, { id: payload.id });
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 3.4);
          } else {
            hud.showToast(result.message, 3);
          }
        } else if (action === 'switchCareer') {
          const result = switchCareer(save, payload.careerId, { day: payload.day ?? save.world?.day });
          if (result.ok) {
            next = result.save;
            hud.showToast(
              `${result.label} · work at ${venueById(result.venueId)?.name || 'Midtown'} · cash, reputation and contacts carry over.`,
              5,
            );
          } else {
            hud.showToast(result.reason, 3.4);
          }
        } else if (action === 'shift') {
          next = pushAlert(save, {
            kind: 'job',
            title: 'Shift paid',
            body: `${venueById(payload.venueId)?.name || 'Midtown'} · $${payload.pay}`,
            section: 'jobs',
          });
        } else if (action === 'buyVehicle' || action === 'sellVehicle') {
          const result = dealershipAction(save, action, payload.id, { missionId: session.missionId });
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 4);
          } else hud.showToast(result.reason, 4);
        } else if (action === 'repairVehicle' || action === 'refuelVehicle') {
          const result = action === 'repairVehicle' ? applyRepair(save, payload.id) : applyRefuel(save, payload.id);
          if (!result) {hud.showToast('That service is not available right now.',3); return save;}
          RUNTIME.save = result.save;
          const written = persistSave();
          if (!written.ok) RUNTIME.save = save;
          hud.setSave(RUNTIME.save);
          hud.refreshPhone();
          hud.showToast(written.ok ? result.line : 'Service not saved. No cash was charged.',3.4);
          return RUNTIME.save;
        } else if (action === 'installGarageRim') {
          const result = installGarageRim(save, payload.id, payload.rim);
          if (!result.ok) {hud.showToast(result.reason,3.4); return RUNTIME.save;}
          if (result.unchanged) return RUNTIME.save;
          RUNTIME.save = result.save;
          const saved = persistSave();
          if (!saved.ok) RUNTIME.save = save;
          else session.setVehicleRim(payload.id, payload.rim);
          hud.setSave(RUNTIME.save);
          hud.refreshPhone();
          hud.showToast(saved.ok ? result.line : 'Rims were not saved; no cash was charged.',4);
          return RUNTIME.save;
        } else if (action === 'installGarageTune') {
          const result = installGarageTune(save, payload.id, payload.tune);
          if (!result.ok) {
            hud.showToast(result.reason, 3.4);
            return RUNTIME.save;
          }
          RUNTIME.save = result.save;
          const saved = persistSave();
          if (!saved?.ok) RUNTIME.save = save;
          hud.setSave(RUNTIME.save);
          hud.refreshPhone();
          hud.showToast(saved?.ok ? result.line : 'Tune was not saved; no cash was charged.', 4);
          return RUNTIME.save;
        } else if (action === 'paintVehicle') {
          const result = paintVehicle(save, payload.id, payload.paint);
          if (result) {
            next = result.save;
            session.setVehiclePaint(result.paint.hex);
            hud.showToast(`Van painted ${result.paint.label.toLowerCase()}.`, 2.6);
          }
        } else if (action === 'rideOnline') {
          const result = setRideOnline(save, !!payload.online, { day: save.world?.day ?? 1, hour: save.world?.hour ?? 12 });
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 3.6);
          }
        } else if (action === 'rideRefresh') {
          const result = refreshRideBoard(save, { day: save.world?.day ?? 1, hour: save.world?.hour ?? 12 });
          if (result.ok) {
            next = result.save;
            hud.showToast(`${result.board.length} request${result.board.length === 1 ? '' : 's'} on the board.`, 2.6);
          } else {
            hud.showToast(result.reason, 3);
          }
        } else if (action === 'airportHustleStart') {
          const result = startAirportHustle(save, {
            ready: session.canStartAirportHustle?.() === true && !readRush(save).active,
            day: save.world?.day ?? 1, hour: save.world?.hour ?? 12,
          });
          if (result.ok) next = result.save;
          hud.showToast(result.line || result.reason, 4);
        } else if (action === 'rideAccept') {
          const result = acceptRideRequest(save, payload.id, { day: save.world?.day ?? 1, hour: save.world?.hour ?? 12 });
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 4);
          } else {
            hud.showToast(result.reason, 3.4);
          }
        } else if (action === 'rideCancel') {
          const result = cancelActiveRide(save, { reason: 'Cancelled by driver', day: save.world?.day ?? 1 });
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 3.4);
          } else {
            hud.showToast(result.reason, 3);
          }
        } else if (action === 'rideArrive') {
          const result = arrivePickup(save);
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 4);
          }
        } else if (action === 'rideComplete') {
          const elapsedSeconds = Math.max(0, Number(payload.elapsedSeconds) || 0);
          const collisions = Math.max(0, Number(payload.collisions) || 0);
          const result = completeActiveRide(save, { elapsedSeconds,collisions,day:save.world?.day ?? 1 });
          if (!result.ok) {hud.showToast(result.reason,3); return save;}
          next = result.save;
          // One revision contains both the fare and its optional arcade bonus.
          const scored = readRush(next).active ? recordRushFare(next, {
            elapsedSeconds, collisions, estimateSeconds: Math.round((result.row?.minutes || 1) * 60),
            satisfaction:result.satisfaction, drivingCombo:payload.drivingCombo,
          }) : null;
          if (scored?.ok) next = scored.save;
          RUNTIME.save = next;
          const receipt = persistSave();
          if (!receipt.ok) {
            RUNTIME.save = save;
            hud.showToast('Fare not saved yet. No payout was added.',3);
            return save;
          }
          hud.setSave(RUNTIME.save);
          hud.refreshPhone();
          hud.showToast(scored?.ok ? scored.line : result.line,4.4);
          return RUNTIME.save;
        } else if (action === 'rideCabinCheckpoint') {
          return persistSave().ok ? save : null;
        } else if (action === 'rideCabinSettle') {
          const result=settleCabinFare(save,session.cabinReceipt?.(payload.id));
          if(!result.ok){hud.showToast(result.reason+' No fare was charged.',4);return save;}
          if(!result.charged)return save;
          RUNTIME.save=result.save;
          if(!persistSave().ok){
            RUNTIME.save=save;hud.showToast('Could not save this ride. No fare was charged.',4);return save;
          }
          hud.setSave(RUNTIME.save);hud.refreshPhone();
          hud.showToast('TGG Ride complete · $'+result.trip.fare+' paid.',4);
          return RUNTIME.save;
        } else if (action === 'rushStart') {
          const result = readRide(save).active?.request?.airportHustle
            ? { ok: false, reason: 'Complete the Airport Hustle fare before starting City Rush.' }
            : startRush(save, { day: save.world?.day ?? 1, hour: save.world?.hour ?? 12 });
          if (result.ok) {
            next = result.save;
            hud.showToast('City Rush live · five fares on the clock.', 3.4);
          } else {
            hud.showToast(result.reason, 3.4);
          }
        } else if (action === 'rushEnd') {
          const result = endRush(save, { reason: 'Ended from the phone' });
          if (result.ok) {
            next = result.save;
            hud.showToast(`Run banked · ${Math.round(result.score).toLocaleString('en-US')} pts.`, 3.4);
          } else {
            hud.showToast(result.reason, 3);
          }
        } else if (action === 'empireFound') {
          const result = foundCompany(save, { name: payload.name || `${save.profile?.name || 'TGG'} Transportation` });
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 4);
          } else {
            hud.showToast(result.reason, 3.6);
          }
        } else if (action === 'empireBuy') {
          const result = buyTransportVehicle(save, payload.classId);
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 3.6);
          } else {
            hud.showToast(result.reason, 3.6);
          }
        } else if (action === 'empireHire') {
          const result = recruitDriver(save);
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 3.6);
          } else {
            hud.showToast(result.reason, 3.6);
          }
        } else if (action === 'empireAssign') {
          const empire = readEmpire(save);
          const freeDriver = empire.drivers.find((entry) => !entry.vehicleId);
          const freeCar = empire.fleet.find((entry) => !entry.driverId);
          if (!freeDriver) hud.showToast('Every driver already has a car.', 3);
          else if (!freeCar) hud.showToast('No unassigned vehicle in the fleet.', 3);
          else {
            const result = assignDriver(save, freeDriver.id, freeCar.id);
            if (result.ok) {
              next = result.save;
              hud.showToast(result.line, 3.4);
            } else {
              hud.showToast(result.reason, 3);
            }
          }
        } else if (action === 'empireService') {
          const result = serviceTransportVehicle(save, payload.id);
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 3.4);
          } else {
            hud.showToast(result.reason, 3.4);
          }
        } else if (action === 'empireCharge') {
          const result = chargeTransportVehicle(save, payload.id);
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 3.4);
          } else {
            hud.showToast(result.reason, 3.4);
          }
        } else if (action === 'empirePayroll') {
          const result = runPayroll(save, { day: save.world?.day ?? 1 });
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 4.4);
          } else {
            hud.showToast(result.reason, 3.4);
          }
        } else if (action === 'empireContract') {
          const result = acceptContract(save, payload.id, { day: save.world?.day ?? 1 });
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 3.8);
          } else {
            hud.showToast(result.reason, 3.6);
          }
        } else if (action === 'empireDeliver') {
          const result = completeContract(save, payload.id, { day: save.world?.day ?? 1 });
          if (result.ok) {
            next = result.save;
            hud.showToast(result.line, 4);
          } else {
            hud.showToast(result.reason, 3.6);
          }
        } else if (action === 'setting') {
          next = { ...save, settings: { ...(save.settings || {}), [payload.key]: payload.value } };
          if (payload.key === 'sound') audio.setMuted(!payload.value);
          if (payload.key === 'profile') session.applyProfile(payload.value);
          if (payload.key === 'displayProfile') {
            applyDisplaySettings(next.settings);
            session.applyDisplayProfile(payload.value);
          }
          if (payload.key === 'uiScale') {
            applyDisplaySettings(next.settings);
            hud.showToast(`UI scale: ${Math.round(uiScaleFor(next.settings.displayProfile, next.settings.uiScale) * 100)}%.`, 2.6);
          }
          if (payload.key === 'timeOfDay') session.setTimeOfDay(payload.value);
          if (payload.key === 'realisticLighting') session.setRealisticLighting?.(payload.value === true);
          if (payload.key === 'weatherFx') session.setWeatherFx(payload.value);
          if (payload.key === 'reducedMotion') hud.showToast('Reduced motion applies to the next launch.', 3);
        } else if (action === 'openAssetLibrary') {
          // Delivered assets are world content. This overlay edits the placement
          // document only; no career field is read or written by it.
          openAssetLibrary({ session });
        } else if (action === 'openAvatarStudio') {
          // The creator saves parameters, never a baked mesh: only
          // `profile.avatar` changes, and the revision guard still applies.
          openAvatarStudio({
            avatar: save.profile?.avatar,
            playableOnly: true,
            wardrobe: save.profile?.wardrobe,
            // Saved looks live on the same save as the avatar and are written
            // through the same revision guard: a look can never cost cash,
            // reputation or a mission, and a stale save is still rejected.
            onWardrobe: (wardrobe) => {
              RUNTIME.save = wardrobeToSave(RUNTIME.save, wardrobe);
              persistSave();
              hud.setSave(RUNTIME.save);
            },
            onSave: (avatar) => {
              const applied = applyAvatarToSave(RUNTIME.save, avatar);
              if (!applied.ok) {
                hud.showToast(applied.errors?.[0] || 'That look could not be saved.', 3.4);
                return;
              }
              RUNTIME.save = applied.save;
              persistSave();
              hud.setSave(RUNTIME.save);
              hud.refreshPhone();
              session.setAvatar(RUNTIME.save.profile.avatar);
              hud.showToast('Look updated.', 2.4);
            },
          });
          return RUNTIME.save;
        }
        RUNTIME.save = next;
        persistSave();
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return RUNTIME.save;
      },
      onViolation: ({ fine }) => {
        const cash = Math.max(0, (RUNTIME.save.profile?.cash || 0) - (Number(fine) || 0));
        const base = {
          ...RUNTIME.save,
          profile: { ...RUNTIME.save.profile, cash },
          modified: Date.now(),
        };
        RUNTIME.save = pushAlert(
          addWear(base, activeVehicleId(base), 2) || base,
          { kind: 'fine', title: 'Traffic violation', body: `Fined $${fine}. Drive it clean or pay it twice.`, section: 'alerts' },
        );
        persistSave();
        hud.setSave(RUNTIME.save);
        return RUNTIME.save;
      },
      onFamilyFixtures: draft => {
        if(!RUNTIME.save||!['family-home','neighborhood'].includes(RUNTIME.session?.sceneName))return {ok:false,reason:'Visit the family house first.'};
        const previous=RUNTIME.save;
        const result=changeFamilyFixtures(previous,draft);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        const written=persistSave();
        if(!written?.ok){RUNTIME.save=previous;return {ok:false,reason:written?.message||'Design was not saved.'};}
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onFurnitureRoom: (draft, colliders, unit='2b',player,livingMinX) => {
        const scene=unit==='808'?'venue-studio-808':unit==='2b'?'apartments':['family-living','family-yard'].includes(unit)?RUNTIME.session?.sceneName:storefrontIdFromUnit(unit)?unit:null;
        if(!RUNTIME.save||!scene||RUNTIME.session?.sceneName!==scene||(['family-living','family-yard'].includes(unit)&&!['family-home','neighborhood'].includes(scene))) return {ok:false,reason:'Visit the furnishing area first.'};
        const previous=RUNTIME.save;
        const result=changeRoom(previous,draft,{colliders,unit,player,livingMinX});
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        const written=persistSave();
        if(!written?.ok){RUNTIME.save=previous;return {ok:false,reason:written?.message||'Save failed; no purchase made.'};}
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onSeatedActivity: kind => {
        const old=RUNTIME.save;
        const result=applySeatedActivity(old,kind);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        if(!persistSave()?.ok){
          RUNTIME.save=old;
          return {ok:false,message:'Could not save the seated activity.'};
        }
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onEatApartmentGrocery: itemId => {
        const before=RUNTIME.save;
        if(RUNTIME.session?.sceneName!=='apartments'||!ownsBuildZone(before))
          return {ok:false,reason:'Use your own Apartment 2B dining table.'};
        const result=eatHomeGrocery(before,'2b',itemId);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        if(!persistSave()?.ok){
          RUNTIME.save=before;
          return {ok:false,reason:'Your meal was canceled because the game could not save it.'};
        }
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onHomeBodyCare: context => {
        const old=RUNTIME.save;
        const sceneName=RUNTIME.session?.sceneName;
        if(context.place==='chester-family-home'&&!['family-home','neighborhood'].includes(sceneName)||
            context.place==='apartment-2b'&&sceneName!=='apartments')return {ok:false};
        const result=finishBodyCare(old,context);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        // The session keeps its pre-rest time until the combined care and clock
        // transaction succeeds. Normal saves continue to use the live clock.
        if(!persistSave({clockOverride:result.napClock})?.ok){
          RUNTIME.save=old;
          return {ok:false,reason:'The activity could not be saved.'};
        }
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onFinishFamilySupper: context => {
        const before=RUNTIME.save;
        if(!['family-home','neighborhood'].includes(RUNTIME.session?.sceneName))
          return {ok:false,reason:'Finish this meal at the Chester family table.'};
        const result=finishFamilySupper(before,context);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        if(!persistSave()?.ok){
          RUNTIME.save=before;
          return {ok:false,reason:'The family meal could not be saved.'};
        }
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onFinishChesterCooking: context => {
        const before=RUNTIME.save;
        if(!['family-home','neighborhood'].includes(RUNTIME.session?.sceneName))
          return {ok:false,reason:'Finish this meal in the Chester family kitchen.'};
        const result=finishChesterCooking(before,context);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        if(!persistSave()?.ok){
          RUNTIME.save=before;
          return {ok:false,reason:'The meal finished but its save was not written.'};
        }
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onUptownPlazaPurchase: (id,context) => {
        if(RUNTIME.session?.sceneName!=='district')
          return {ok:false,reason:'Visit the Uptown Arena plaza to buy this.'};
        const before=RUNTIME.save;
        const result=buyUptownPlaza(before,id,context);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        if(!persistSave()?.ok){RUNTIME.save=before;return {ok:false,reason:'Purchase canceled: the game could not save it.'};}
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onPurchaseRoadsideFood: offerId => {
        const before=RUNTIME.save;
        const result=buyRoadsideFood(before,offerId,RUNTIME.session?.roadsideFoodContext?.());
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        if(!persistSave()?.ok){
          RUNTIME.save=before;
          return {ok:false,message:'Your order was canceled because the game could not save it.'};
        }
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onPurchaseRestaurantMeal: (offerId,context) => {
        if(RUNTIME.session?.sceneName!==`venue-${context.venueId}`)
          return {ok:false,message:'Order this plate at the diner.'};
        const before=RUNTIME.save;
        const result=buyRestaurantMeal(before,offerId,context);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        if(!persistSave()?.ok){
          RUNTIME.save=before;
          return {ok:false,message:'Your order was canceled because the game could not save it.'};
        }
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onBuiltObjectUse: selected => {
        const old=RUNTIME.save;
        const result=useBuiltObject(old,selected);
        if(!result.ok||result.inspectOnly)return result;
        RUNTIME.save=result.save;
        const receipt=persistSave();
        if(!receipt?.ok){RUNTIME.save=old;return {ok:false,message:'Could not save the furniture activity.'};}
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onChesterHaircut: (choice, context) => {
        const old=RUNTIME.save;
        if(RUNTIME.session?.sceneName!=='neighborhood')return {ok:false,reason:'Visit Chester Barbershop to use this service.'};
        const result=playChesterHaircut(old,choice,context);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        if(!persistSave()?.ok){RUNTIME.save=old;return {ok:false,reason:'The haircut could not be saved.'};}
        hud.setSave(RUNTIME.save);
        return {...result,save:RUNTIME.save};
      },
      onHomeWardrobe: (outfit) => {
        const old=RUNTIME.save;
        const look=nextHomeOutfit(old?.profile?.avatar);
        if(!isHomeWardrobeOutfit(outfit)||outfit!==look?.id||!old?.profile?.avatar)
          return {ok:false,message:'This look is no longer available.'};
        const result=applyAvatarToSave(old,{...old.profile.avatar,outfit});
        if(!result.ok)return {ok:false,message:result.errors?.[0]||'This look could not be applied.'};
        RUNTIME.save=result.save;
        if(!persistSave()?.ok){RUNTIME.save=old;return {ok:false,message:'Could not save the new outfit.'};}
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        return {ok:true,save:RUNTIME.save,message:'Now wearing '+look.label+'.'};
      },
      onWardrobe: (onClose,barberPreview=null) => openAvatarStudio({
        avatar: RUNTIME.save?.profile?.avatar,
        playableOnly: true,
        wardrobeOnly: true,
        wardrobe: RUNTIME.save?.profile?.wardrobe,
        onClose,
        barberPreview,
        onWardrobe: barberPreview ? null : (wardrobe) => {
          const previous = RUNTIME.save;
          RUNTIME.save = wardrobeToSave(previous, wardrobe);
          const receipt = persistSave();
          if (!receipt?.ok) { RUNTIME.save = previous; return receipt; }
          session.syncSave(RUNTIME.save);
          hud.setSave(RUNTIME.save);
          return receipt;
        },
        onSave: barberPreview ? null : (avatar) => {
          const previous = RUNTIME.save;
          // Only wardrobe fields change; keep the career name and every
          // previously saved body and identity choice intact.
          const applied = applyAvatarToSave(previous, {
            ...avatar, ...previous.profile.avatar, outfit: avatar.outfit, drip: avatar.drip,
          });
          if (!applied.ok) return { ok:false, message:applied.errors?.[0] || 'That look could not be saved.' };
          RUNTIME.save = applied.save;
          const receipt = persistSave();
          if (!receipt?.ok) {
            RUNTIME.save = previous;
            return { ok:false, message:receipt?.message || 'The wardrobe could not be saved.' };
          }
          session.syncSave(RUNTIME.save);
          session.setAvatar(RUNTIME.save.profile.avatar);
          hud.setSave(RUNTIME.save);
          hud.refreshPhone();
          hud.showToast('Outfit saved.', 2.4);
          return receipt;
        },
      }),
      onActionOpening: (kind,payload={}) => {
        const previous=RUNTIME.save;
        const result=applyActionOpening(previous,kind,payload);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        const written=persistSave({positionOverride:payload.position??undefined});
        if(!written?.ok) {
          RUNTIME.save=previous;
          return {ok:false,save:previous,reason:written?.message||'The curb invitation could not be saved.'};
        }
        return {ok:true,save:RUNTIME.save};
      },
      onCarolinasCastEvent:(id,event,context)=>{
        const before=RUNTIME.save;
        if(event?.type==='offer'&&extendedPilotProgress(before).active)return {ok:false,reason:'unavailable'};
        const result=extendedPilotPlan(id)?applyExtendedPilotEvent(before,id,event,context):applyPilotCastEvent(before,id,event,context);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        let written;
        try {written=persistSave();}
        finally {if(!written?.ok)RUNTIME.save=before;}
        if(!written?.ok){
          hud.showToast('Cast practice could not be saved. Try again.',3);
          return {ok:false};
        }
        return {...result,save:RUNTIME.save};
      },
      onChesterRehearsal:payload=>{
        const before=RUNTIME.save;
        const result=keepChesterRehearsal(before,payload);
        if(!result.ok||result.already)return result;
        RUNTIME.save=result.save;
        let written;
        try { written=persistSave(); }
        finally { if(!written?.ok)RUNTIME.save=before; }
        if(!written?.ok)return {ok:false,save:before,reason:written?.message||'Practice was not saved. Try again.'};
        return {...result,save:RUNTIME.save};
      },
      onChesterErrand: action => {
        const before=RUNTIME.save;
        const result=applyChesterErrand(before,action,RUNTIME.session?.chesterErrandContext?.());
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        let written;
        try { written=persistSave(); }
        finally { if(!written?.ok)RUNTIME.save=before; }
        if(!written?.ok)return {ok:false,reason:written?.message||'The local errand was not saved; no payment applied.'};
        return {...result,save:RUNTIME.save};
      },
      onChesterShopOrder: (id,clock) => {
        const before=RUNTIME.save;
        if(!isChesterWalkInOrder(id))return {ok:false,reason:'That local order is not available.'};
        const result=doActivity(before,id,clock);
        if(!result.ok)return result;
        RUNTIME.save=result.save;
        const written=persistSave();
        if(!written?.ok){
          RUNTIME.save=before;
          return {ok:false,reason:written?.message||'No order was placed; the career could not be saved.'};
        }
        return {...result,save:RUNTIME.save};
      },
      onChesterFuel:quote=>{
        const prior=RUNTIME.save;
        const result=commitChesterRefuel(prior,quote,RUNTIME.session?.chesterFuelContext?.(),next=>{
          RUNTIME.save=next;
          let written;
          try{
            written=persistSave();
            return written?.ok?{ok:true,save:RUNTIME.save}:written;
          }finally{
            if(!written?.ok)RUNTIME.save=prior;
          }
        });
        if(result.ok)hud.setSave(RUNTIME.save);
        return result;
      },
      onHomeAction: (action, context) => {
        handleHomeAction(action, context);
        // Life interactions replace the immutable save. Update the running
        // scene before refreshing its next-objective map.
        RUNTIME.session?.syncSave?.(RUNTIME.save);
        RUNTIME.session?.syncPhone?.();
      },
      onWildTick: (payload) => handleWildTick(payload),
      onVehicle: ({ vehicleId, meters }) => {
        // Moving Day: the first metres on the road finish the chapter.
        if (meters > 0 && !awaitingStarterGarageDeparture(RUNTIME.save)) markMovingDay('leave');
        const next = burnFuel(RUNTIME.save, vehicleId, meters);
        if (!next) return null;
        RUNTIME.save = next;
        persistSave();
        hud.setSave(next);
        return next;
      },
      onImpact: ({ vehicleId, impact }) => {
        // A hard collision dents the body. Severity scales with the speed lost.
        const damage = impactWear(impact);
        const next = addWear(RUNTIME.save, vehicleId, damage);
        if (!next) return null;
        RUNTIME.save = next;
        persistSave();
        hud.setSave(next);
        const condition = (next.world?.garage?.vehicles || []).find((entry) => entry.id === vehicleId)?.condition ?? 100;
        hud.showToast(
          condition < 25
            ? `Hard impact — bodywork at ${condition}%. Get it to a garage.`
            : `Hard impact — bodywork lost ${damage}% condition.`,
          2.8,
        );
        return next;
      },
      onProducerCreditComplete: ({payload,run,choiceId}) => {
        const previous=RUNTIME.save,executive=run?.missionId===CHAPTER_NINE_PRODUCER_MISSION;
        const mission=missionById(executive?CHAPTER_NINE_PRODUCER_MISSION:CHAPTER_EIGHT_PRODUCER_MISSION);
        const choice=(executive?EXECUTIVE_ROOM_CHOICES:PRODUCER_CREDIT_CHOICES).find(row=>row.id===choiceId);
        if(!choice||!validFirstTakeProof(payload)||RUNTIME.session?.debugState?.missionId!==mission.id||
           run?.missionId!==mission.id||run.status!=='complete'||run.choiceId!==choiceId||
           !mission.objectives.every(step=>run.completed?.includes(step.id))||
           !missionAvailable(previous,mission,MISSIONS).available)
          return {ok:false,reason:'Finish the side, hear the review and confirm the producer line.'};
        if(previous.progress.missionsCompleted.includes(mission.id))return {ok:true,already:true,save:previous};
        // Keep the existing private master and producer-credit flags, with the
        // original authored mission payout in one durable transaction.
        const signed=executive?recordChapterNineChoice(previous,choiceId):recordChapterEightChoice(previous,choiceId);
        if(!signed.world?.story?.flags?.[choice.flag||choice.id])return {ok:false,reason:'The selected story decision could not be recorded.'};
        const master=addRelease(signed,payload);
        if(!master.ok)return {ok:false,reason:master.message||'Side could not be saved.'};
        const applied=applyMissionResult(master.save,{missionId:mission.id,rewards:{...mission.rewards,unlocks:mission.unlocks||[]}});
        if(!applied.ok)return {ok:false,reason:applied.message||'Credit could not be recorded.'};
        const choiceAlert=pushAlert(applied.save,{kind:'mission',title:(executive?'The Headline':'Name on It')+' · '+choice.label,body:choice.line,section:'missions'});
        const next=pushAlert(choiceAlert,{kind:'mission',title:mission.title+' complete',
          body:'Paid $'+mission.rewards.cash+' · private side master saved.',section:'missions'});
        RUNTIME.save=syncMayaThread(recordStoryCompletion(next,mission.id));
        let written;
        try{written=persistSave();}finally{if(!written?.ok)RUNTIME.save=previous;}
        if(!written?.ok)return {ok:false,reason:written?.message||'Credit was not saved; no reward applied.'};
        hud.setSave(RUNTIME.save);hud.refreshPhone();
        return {ok:true,already:false,save:RUNTIME.save};
      },
      onFirstTakeComplete: ({payload,run}) => {
        const previous=RUNTIME.save,mission=missionById(MAYA_TAKE_MISSION_ID);
        if(!validFirstTakeProof(payload)||RUNTIME.session?.debugState?.missionId!==MAYA_TAKE_MISSION_ID||
           run?.missionId!==MAYA_TAKE_MISSION_ID||run.status!=='complete'||
           !mission.objectives.every(step=>run.completed?.includes(step.id))||
           !missionAvailable(previous,mission,MISSIONS).available)
          return {ok:false,reason:'Finish the approved First Take at Studio 808.'};
        const already=previous.progress.missionsCompleted.includes(MAYA_TAKE_MISSION_ID);
        if(already)return {ok:true,already:true,save:previous};
        const master=addRelease(previous,payload);
        if(!master.ok)return {ok:false,reason:master.message||'Master could not be saved.'};
        const applied=applyMissionResult(master.save,{missionId:MAYA_TAKE_MISSION_ID,
          rewards:{...mission.rewards,unlocks:mission.unlocks||[]}});
        if(!applied.ok)return {ok:false,reason:applied.message||'Mission could not be recorded.'};
        const next=pushAlert(applied.save,{kind:'mission',title:mission.title+' complete',
          body:'Paid $'+mission.rewards.cash+' · First Take master saved privately.',section:'missions'});
        RUNTIME.save=syncMayaThread(recordStoryCompletion(next,MAYA_TAKE_MISSION_ID));
        let written;
        try{written=persistSave();}finally{if(!written?.ok)RUNTIME.save=previous;}
        if(!written?.ok)return {ok:false,reason:written?.message||'First Take was not saved; no reward applied.'};
        hud.setSave(RUNTIME.save);hud.refreshPhone();
        return {ok:true,already:false,save:RUNTIME.save};
      },
      onRelease: (payload) => {
        // A replayed mission may reach the console again, but it must not bank
        // another release or its reputation/XP: first-clear rewards stay first-clear.
        const activeMissionId = RUNTIME.session?.debugState?.missionId;
        const replaying =
          activeMissionId && RUNTIME.save?.progress?.missionsCompleted?.includes(activeMissionId);
        if (replaying) return;
        const result = addRelease(RUNTIME.save, payload);
        if (result.ok) {
          RUNTIME.save = result.save;
          persistSave();
          hud.setSave(RUNTIME.save);
          hud.refreshPhone();
        }
      },
      onStorefrontAction: (action, options, context) => {
        const previous = RUNTIME.save;
        const result = applyStorefrontAction(previous, action, options, context);
        if (!result.ok) return result;
        RUNTIME.save = result.save;
        const receipt = persistSave();
        if (!receipt.ok) {
          RUNTIME.save = previous;
          return { ok: false, reason: receipt.message || 'The storefront action could not be saved.' };
        }
        return { ...result, save: RUNTIME.save };
      },
      onMogulAction: (action, options, context) => {
        const previous = RUNTIME.save;
        const result = applyMogulAction(previous, action, options, context);
        if (!result.ok) return result;
        RUNTIME.save = result.save;
        const releasedBefore = new Set(readMogul(previous).releases.map(track=>track.id));
        for (const track of readMogul(result.save).releases) {
          if (!releasedBefore.has(track.id)) RUNTIME.save = addWorldReaction(RUNTIME.save,{
            kind:'release',id:'label:'+track.id,detail:track.title,
          });
        }
        const receipt = persistSave();
        if (!receipt.ok) {
          RUNTIME.save = previous;
          return { ok: false, reason: receipt.message || 'Could not save the label action.' };
        }
        return { ...result, save: RUNTIME.save };
      },
      onStudioSession: (record, context) => {
        // Desk state and the optional earned duet credit commit together. No
        // raw take or microphone metadata is persisted in the career.
        const previous=RUNTIME.save;
        const result=saveStudioSession(previous,record,context);
        if (!result.ok) return result;
        RUNTIME.save=result.save;
        const receipt=persistSave();
        if (!receipt?.ok) {
          RUNTIME.save=previous;
          return {ok:false,reason:receipt?.message || 'The desk session could not be kept.'};
        }
        hud.setSave?.(RUNTIME.save);
        if (result.duoXp) hud.showToast('Studio duo · +' + result.duoXp + ' producer XP',3);
        else if (result.moodletXp) hud.showToast('Moodlets · +' + result.moodletXp + ' studio XP',3);
        return {ok:true,session:result.session,save:RUNTIME.save};
      },
      onSurrealVideo: (entry) => {
        const previous = RUNTIME.save;
        const outcome = settleSurrealVideo(previous, entry);
        if (!outcome.ok) return outcome;
        RUNTIME.save = pushAlert(outcome.save, { kind:'venue', title:'Studio 808 · music video', body:outcome.message, section:'jobs' });
        const receipt = persistSave();
        if (!receipt.ok) {
          RUNTIME.save = previous;
          return { ok:false, message:receipt.message || 'The video cut could not be saved.' };
        }
        hud.refreshPhone();
        return { ...outcome, save:RUNTIME.save };
      },
      onStudioRelease: (payload) => {
        // A bounced console session is a record: it joins the same portfolio and
        // the same royalty ledger as everything else, and pays nothing until the
        // city day turns.
        const previous = RUNTIME.save;
        const result = publishConsoleMaster(previous, {
          title: payload?.title,
          genre: payload?.genre,
          channel: payload?.channel,
          signature: payload?.signature,
          day: payload?.day ?? RUNTIME.save?.world?.day ?? 1,
          hour: payload?.hour ?? RUNTIME.save?.world?.hour ?? null,
        });
        if (!result.ok) return { ok: false, reason: result.reason };
        RUNTIME.save = recordReleasedTracks(previous, result.save);
        const receipt = persistSave();
        if (!receipt.ok) {
          RUNTIME.save = previous;
          return { ok:false, reason:receipt.message || 'The release could not be saved.' };
        }
        hud.setSave(RUNTIME.save);
        hud.refreshPhone();
        hud.showToast(result.line, 5);
        return { ok: true, line: result.line, track: result.track, save:RUNTIME.save };
      },
      onContinueStory: (nextMission) => RUNTIME.session?.start(nextMission),
      onStoryFreeRoam: (nextSave) => {
        RUNTIME.save = storyFreeRoam(nextSave || RUNTIME.save);
        persistSave();
        hud.setSave(RUNTIME.save);
        return RUNTIME.save;
      },
      onExit: showMenu,
      onPhotoMode: () => openPhotoModeInGame(),
      onPlaytest: () => openPlaytest(),
      onPlaytestFrame: () => RUNTIME.playtest?.heartbeat(),
    },
  });
  RUNTIME.session = session;
  RUNTIME.playtest = mountPlaytestStudio({
    host: gameRoot, recorder,
    snapshot: () => ({
      ...session.playtestContext(),
      build: import.meta.env.VITE_TGG_BUILD_SHA || 'dev',
      width: gameRoot.clientWidth, height: gameRoot.clientHeight,
    }),
    captureFrame: (copy) => session.captureFrame(copy),
    onClose: () => {
      session.setPlaytestReview(false);
      hud.setPaused(false);
    },
  });
  function openPlaytest() {
    if (RUNTIME.photo || !RUNTIME.playtest || RUNTIME.playtest.open) return;
    hud.setPaused(true);
    session.setPlaytestReview(true);
    RUNTIME.playtest.show();
  }
  disposeGameplayCapture = mountGameplayCapture(hud.el.querySelector('.w-hud-buttons') || root,canvasHost);
  if (typeof __TGG_COOP__ !== 'undefined' && __TGG_COOP__) {
    disposeCoopPanel = mountCoopPanel(hud.el.querySelector('.w-hud-buttons') || root, session);
  }

  hud.bind({
    phoneAction: (action, payload) => session.phoneAction(action, payload),
    continueStory: () => session.phoneAction('continueStory'),
    phoneNav: (pointId) => session.navigateTo(pointId),
    phoneRead: (contactId) => session.phoneAction('readThread', { contactId }),
    promptTap: () => session.tapInteract(),
    decorateHouse: () => session.openDecorateHome(),
    camera: () => session.cycleVehicleCamera(),
    drivingView: (active) => session.setDrivingView(active),
    save: () => {
      const result = persistSave();
      hud.showToast(result.ok ? 'Career saved.' : 'Could not save this career.', 3);
    },
    atlas: () => openAtlasInWorld(),
    studio: () => session.openStudioConsole(),
    life: () => showLifeHub('home'),
    map: () => showWorldMap('meridian'),
    inventory: () => showInventory('all'),
    properties: () => showInventory('properties'),
    garage: () => showInventory('garage'),
    career: () => showCareerSelect(),
    settings: () => showSettingsScreen(),
    photo: () => openPhotoModeInGame(),
    playtest: () => openPlaytest(),
    // Permanent recovery. Each of these leaves money, career, garage, seals and
    // profile untouched; only the entry stage or the checklist changes.
    unstuck: () => session.unstuck(),
    leaveParentsHouse: () => {
      const result = leaveParentsHouse(RUNTIME.save);
      if (result.ok) {
        RUNTIME.save = result.save;
        persistSave();
      }
      session.leaveParentsHouse();
      hud.showToast(result.ok ? result.line : 'Left the house', 4);
    },
    skipMovingDay: () => {
      const result = skipMovingDay(RUNTIME.save);
      if (!result.ok) {
        hud.showToast(result.reason, 4);
        return;
      }
      RUNTIME.save = result.save;
      persistSave();
      session.enterScene('scene-neighborhood');
      hud.showToast(result.line, 5);
    },
    freeRoam: () => {
      RUNTIME.save = enterFreeRoam(RUNTIME.save);
      persistSave();
      session.enterFreeRoam();
    },
    dashboard: () => showDashboard('overview', null, 'game'),
    menu: () => showMenu(),
    phoneOpen: () => {
      // Opening the phone is checking it. Waiting for a tap inside the app made
      // the Moving Day step look broken to anyone who just read their messages.
      markMovingDay('phone');
      session.syncPhone();
      hud.refreshPhone();
    },
    phoneClose: () => {
      hud.refreshPhone();
    },
    choice: () => {
      // Choices are recorded on the mission run; effects surface in later missions.
    },
  });

  if (checkpoint) session.restoreWorldPosition(checkpoint);
  else session.start(missionId, options);
  if (mindsetPreview) {
    disposeMindset = mountMindset({
      root, getSave: () => RUNTIME.save, place: () => session.digitalMindsetContext(),
      route: () => session.navigateTo('venue:studio-808'),
      transition: (action) => {
        const previous = RUNTIME.save;
        const next = advanceMindset(previous, action, session.digitalMindsetContext());
        if (!next) return false;
        RUNTIME.save = next;
        if (!persistSave()?.ok) { RUNTIME.save = previous; return false; }
        session.syncSave(next);
        session.syncPhone();
        hud.setSave(next);
        return true;
      },
    });
  }


  // An authored timeline plays through the session's own player.
  const previewTimelineInWorld = (timeline, options = {}) => session.previewTimeline(timeline, options);

  // The shipped file's own text, compiled in by vite.config.js. Without it (a
  // test, a worker) the editor still exports the literal, just not a patched file.
  const sequencesSource = typeof __TGG_CINEMATIC_SEQUENCES_SOURCE__ === 'string'
    ? __TGG_CINEMATIC_SEQUENCES_SOURCE__
    : '';

  /** A real sequence by id, with the source its entry lives in. */
  function loadSequencesForEditor(id) {
    // Computed ids (`intro-<mission>`) are built from mission data at play
    // time; only the authored entries can be edited as a file literal.
    const sequence = CINEMATIC_SEQUENCES[id] || null;
    if (!sequence) return null;
    return {
      sequence,
      source: sequencesSource ? { source: sequencesSource } : null,
    };
  }

  function openTimelineEditorInWorld(timeline = null) {
    return openTimelineEditor({
      timeline: timeline || starterTimeline(),
      sequences: Object.keys(CINEMATIC_SEQUENCES),
      loadSequence: (id) => {
        const loaded = loadSequencesForEditor(id);
        if (!loaded) return null;
        // A raw source is only useful next to the replacement it enables; build
        // the pair once so the editor's export always has somewhere to land.
        return {
          sequence: loaded.sequence,
          source: loaded.source
            ? {
                source: loaded.source.source,
                replace: (literalSource) => replaceSequenceLiteral(loaded.source.source, id, literalSource),
              }
            : null,
        };
      },
      onPreview: previewTimelineInWorld,
      onSaved: () => hud.showToast?.('Timeline ready to copy.', 2),
    });
  }

  window.__TGG_WORLD__ = {
    session,
    hud,
    get save() {
      return RUNTIME.save;
    },
    get project() {
      return RUNTIME.project;
    },
    graphics: () => RUNTIME.session?.graphics?.() || null,
    startGame,
    cinematics: Object.keys(CINEMATIC_SEQUENCES),
    playCinematic: (id) => session.playCinematicById(id),
    skipCinematic: () => session.skipCinematic(),
    seekCinematic: (seconds) => session.seekCinematic(seconds),
    get controllerDebug() {
      return RUNTIME.controller?.debug || null;
    },
    photo: () => openPhotoModeInGame(),
    // Acceptance routes: the same functions the menu, pause menu and Atlas use.
    life: (tab) => showLifeHub(tab || 'home'),
    atlas: () => openAtlasInWorld(),
    wild: () => enterWildKingdom(),
    enterScene: (sceneId) => RUNTIME.session?.enterScene?.(sceneId) || startGame(sceneId),
    playOpening: () => session.playCinematic(identSequenceFor(RUNTIME.save)),
    studio: (options = {}) => session.openStudioConsole(options),
    // One editor, one player: previews are the session's cinematic.
    previewCinematic: (timeline, options = {}) => previewTimelineInWorld(timeline, options),
    previewCinematicTimeline: (timeline, options = {}) => previewTimelineInWorld(timeline, options),
    openCinematicEditor: (timeline = null) => openTimelineEditorInWorld(timeline),
    // Authoring round-trip: open a shipped sequence, and export it back as source.
    editSequence: (id) => openTimelineEditorInWorld(loadSequencesForEditor(id) ? sequenceToTimeline(CINEMATIC_SEQUENCES[id]) : null),
    sequenceSource: (id) => {
      const sequence = CINEMATIC_SEQUENCES[id];
      return sequence ? toSequenceSource(sequenceToTimeline(sequence)) : null;
    },
    homeAction: (id, sceneId) => handleHomeAction(id, { sceneId }),
    perf: () => RUNTIME.session?.debugFrameStats?.() || null,
    pose: () => RUNTIME.session?.debugPose?.() || null,
    unstuck: () => RUNTIME.session?.unstuck?.() || null,
    walkability: () => RUNTIME.session?.debugWalkability?.() || null,
    collision: (on) => RUNTIME.session?.debugCollision?.(on) || null,
    showMenu,
    showCreation,
    showDashboard,
    // Browser gates (scripts/) drive the same screens the menu opens.
    showVehicleCollection,
    showAgency,
    missions: MISSIONS,
    persistSave,
    get agency() {
      return RUNTIME.agency;
    },
    get clients() {
      return RUNTIME.clients;
    },
    get agencyBusy() {
      return RUNTIME.agencyBusy;
    },
    get ai() {
      return { provider: app.ai.provider, model: app.ai.model, baseUrl: app.ai.baseUrl, proxyUrl: app.ai.proxyUrl, keySet: !!app.ai.apiKey };
    },
    // Acceptance hook, present only on a #debug URL. It skips mission locks so
    // a late chapter can be played without a finished Act 4; everything else
    // (scene, beats, decisions, rewards, save) is the normal path.
    ...(location.hash === '#debug' ? {
      // Opens the studio console with the synthetic-device self-test queued,
      // so the record path can be proven where no microphone exists.
      debugStudioConsole: (options = {}) => {
        RUNTIME.session?.openStudioConsole(options);
        return true;
      },
      // Publishes a verified `.tggworld` package from the Builder into the running
      // session and mounts it. A QA surface for the creation-to-game pipeline.
      debugDeliverWorldPackage: (text) =>
        RUNTIME.session?.debugDeliverWorldPackage?.(text) ??
        Promise.resolve({ ok: false, errors: [{ id: 'no_session', message: 'No World session is running.' }] }),
      debugDeliveredAssets: () => RUNTIME.session?.debugDeliveredAssets?.() ?? [],
      debugStartMission: (id) => {
        // In a live game this is the same path the phone uses to switch
        // missions; startGame() is the menu entry point and rebuilds the whole
        // HUD and scene, which acceptance runs do not need between missions.
        if (RUNTIME.session) RUNTIME.session.start(id, { bypassAvailability: true });
        else startGame(id, { bypassAvailability: true });
        return { missionId: id };
      },
    } : {}),
  };
}

function persistAgency() {
  if (!RUNTIME.agency) return { ok: false };
  const result = saveAgency(RUNTIME.agency);
  if (!result.ok) console.warn('[TGG Agency] save failed', result.message);
  return result;
}

function persistClients() {
  if (!RUNTIME.clients) return { ok: false };
  const result = ClientOps.saveClients(RUNTIME.clients);
  if (!result.ok) console.warn('[TGG Agency] client save failed', result.message);
  return result;
}

function showAgency(view = {}) {
  clearRoot();
  if (!RUNTIME.agency) {
    const loaded = loadAgency();
    RUNTIME.agency = loaded.state;
    if (loaded.message) RUNTIME.agencyMessage = loaded.message;
  }
  if (!RUNTIME.clients) {
    const loaded = ClientOps.loadClients();
    RUNTIME.clients = loaded.registry;
    if (loaded.message) RUNTIME.agencyMessage = loaded.message;
  }
  syncProviders(RUNTIME.agency, app.ai);
  RUNTIME.agencyView = { ...(RUNTIME.agencyView || {}), ...view };
  mountAgency(root, {
    state: RUNTIME.agency,
    view: RUNTIME.agencyView,
    busy: RUNTIME.agencyBusy,
    aiConfig: {
      provider: app.ai.provider,
      model: app.ai.model,
      baseUrl: app.ai.baseUrl,
      proxyUrl: app.ai.proxyUrl,
      hasKey: !!app.ai.apiKey,
    },
    message: RUNTIME.agencyMessage,
    clients: RUNTIME.clients,
    onBack: () => {
      RUNTIME.agencyView = null;
      RUNTIME.agencyMessage = '';
      showMenu();
    },
    onAction: handleAgencyAction,
    onClientAction: handleClientAction,
  });
}

function agencyRunNote(state) {
  const run = state.usage.run || {};
  const tokens = (run.promptTokens || 0) + (run.completionTokens || 0);
  const cost = Number(state.usage.costUsd || 0).toFixed(4);
  return `${run.modelCalls || 0} model call(s) this run · ${tokens} token(s) · $${cost} recorded cost`;
}

async function runAgencyProjectInMode(state, projectId) {
  const mode = executionMode(state);
  if (mode === 'local') {
    return runAgencyProject(state, projectId);
  }
  const ready = agencyProviderReady(state);
  if (!ready.ok) return { ok: false, message: ready.message };
  const signal = RUNTIME.agencyRun.begin();
  RUNTIME.agencyBusy = true;
  try {
    return await runProjectWithProvider(state, projectId, { config: { ...app.ai }, signal });
  } catch (error) {
    return { ok: false, message: `Provider run failed: ${error?.message || error}` };
  } finally {
    RUNTIME.agencyBusy = false;
  }
}

async function withAgencyBusy(work) {
  RUNTIME.agencyBusy = true;
  showAgency();
  try {
    return await work();
  } finally {
    RUNTIME.agencyBusy = false;
  }
}

async function executeAgencyTaskInMode(state, taskId) {
  if (executionMode(state) === 'local') return executeAgencyTask(state, taskId);
  const ready = agencyProviderReady(state);
  if (!ready.ok) return { ok: false, message: ready.message };
  const signal = RUNTIME.agencyRun.begin();
  RUNTIME.agencyBusy = true;
  try {
    return await executeTaskWithProvider(state, taskId, { config: { ...app.ai }, signal });
  } catch (error) {
    return { ok: false, message: `Provider call failed: ${error?.message || error}` };
  } finally {
    RUNTIME.agencyBusy = false;
  }
}

async function handleAgencyAction(type, payload = {}) {
  const state = RUNTIME.agency;
  if (!state) return;
  RUNTIME.agencyMessage = '';
  const view = RUNTIME.agencyView || { tab: 'command' };

  if (type === 'navigate') {
    RUNTIME.agencyView = { ...view, ...payload };
    showAgency();
    return;
  }
  if (type === 'reset') {
    if (!window.confirm('Reset the TGG AI Production Agency? Projects, tasks and evidence are removed. Client records, TGG World saves and studio projects are not touched.')) return;
    RUNTIME.agency = resetAgency();
    syncProviders(RUNTIME.agency, app.ai);
    RUNTIME.agencyView = { tab: 'command' };
    RUNTIME.agencyMessage = 'Agency reset. The 1,107 agent configurations are still registered; project history was cleared. Client records are kept.';
    showAgency();
    return;
  }
  if (type === 'saveProvider') {
    const patch = {};
    if (payload.provider) patch.provider = payload.provider;
    if (typeof payload.model === 'string' && payload.model.trim()) patch.model = payload.model.trim();
    if (typeof payload.baseUrl === 'string') patch.baseUrl = payload.baseUrl.trim();
    if (typeof payload.proxyUrl === 'string') patch.proxyUrl = payload.proxyUrl.trim();
    if (typeof payload.apiKey === 'string' && payload.apiKey.trim()) patch.apiKey = payload.apiKey.trim();
    if (typeof payload.clearKey === 'boolean' && payload.clearKey) patch.apiKey = '';
    setProvider(patch);
    syncProviders(state, app.ai);
    persistAgency();
    const route = providerRoute(app.ai);
    RUNTIME.agencyMessage = route.available
      ? `Provider settings saved for ${route.label} · ${route.model}. The key is stored only in this browser and is never written into agency state.`
      : `Provider settings saved, but model calls are still unavailable: ${route.reason}`;
    showAgency();
    return;
  }
  if (type === 'setMode') {
    state.execution.mode = payload.mode === 'provider' ? 'provider' : 'local';
    syncProviders(state, app.ai);
    persistAgency();
    if (state.execution.mode === 'provider') {
      const ready = agencyProviderReady(state);
      RUNTIME.agencyMessage = ready.ok
        ? `Provider mode active: ${ready.label} · ${ready.model}. Every task will make a real model call and be reviewed by a second model call.`
        : `Provider mode selected but no route is configured: ${ready.message}`;
    } else {
      RUNTIME.agencyMessage = 'Local deterministic mode active. No model calls are made and no cost is recorded.';
    }
    showAgency();
    return;
  }
  if (type === 'saveExecution') {
    const execution = state.execution;
    if (payload.timeoutMs != null) execution.timeoutMs = Math.max(5_000, Math.min(300_000, Number(payload.timeoutMs) || 60_000));
    if (payload.retryAttempts != null) execution.retryAttempts = Math.max(0, Math.min(5, Number(payload.retryAttempts) || 0));
    if (payload.maxCallsPerRun != null) state.usage.budget.maxCallsPerRun = Math.max(1, Math.min(200, Number(payload.maxCallsPerRun) || 24));
    const input = Number(payload.inputPerMTok);
    const output = Number(payload.outputPerMTok);
    execution.pricing = {
      inputPerMTok: Number.isFinite(input) && input >= 0 ? input : null,
      outputPerMTok: Number.isFinite(output) && output >= 0 ? output : null,
    };
    if (typeof payload.model === 'string') execution.models = { ...(execution.models || {}), '*': payload.model.trim() };
    ['research', 'design', 'build', 'test', 'review', 'integrate', 'docs', 'delivery'].forEach((kind) => {
      if (typeof payload[`model_${kind}`] === 'string' && payload[`model_${kind}`].trim()) {
        execution.models[kind] = payload[`model_${kind}`].trim();
      } else if (payload[`model_${kind}`] === '') {
        delete execution.models[kind];
      }
    });
    persistAgency();
    RUNTIME.agencyMessage = 'Execution settings saved. Per-call cost is only estimated when both token prices are set.';
    showAgency();
    return;
  }
  if (type === 'cancelRun') {
    const cancelled = RUNTIME.agencyRun.abort();
    RUNTIME.agencyMessage = cancelled ? 'Cancellation requested. The in-flight provider call was aborted and the task returned to its owner.' : 'No provider run is active.';
    showAgency();
    return;
  }
  if (type === 'createProject') {
    const result = createAgencyProject(state, payload);
    if (!result.ok) {
      RUNTIME.agencyMessage = result.message;
      showAgency();
      return;
    }
    persistAgency();
    RUNTIME.agencyView = { ...view, tab: 'projects', projectId: result.project.id };
    RUNTIME.agencyMessage = `${result.project.name} planned: ${result.tasks.length} work packages across ${result.project.plan.departments.length} departments.`;
    showAgency();
    return;
  }
  if (type === 'runExample') {
    if (RUNTIME.agencyBusy) {
      RUNTIME.agencyMessage = 'A run is already active. Wait for it or cancel it first.';
      showAgency();
      return;
    }
    const exampleId = `proj-example-${Date.now().toString(36)}`;
    const code = payload.kind === 'code';
    const created = createAgencyProject(state, {
      id: exampleId,
      name: code ? 'Midnight Arcade · runnable web build' : 'Studio 808 Artist Onboarding Kit',
      kind: code ? 'web' : 'document',
      client: 'Studio 808',
      brief: code
        ? 'Build a working browser arcade board for Studio 808. It must run from index.html, keep its state in a small pure module, and ship with tests that execute. Deliver the source files, a passing test report and a short handover note.'
        : 'Create an artist onboarding kit for new artists joining Studio 808 in Meridian. The kit must include a first-week checklist, studio etiquette, payment terms and a contacts sheet. Keep the language plain and avoid jargon. Deliver a checklist, a contacts sheet and a short guide. Do not include legal advice.',
    });
    if (!created.ok) {
      RUNTIME.agencyMessage = created.message;
      showAgency();
      return;
    }
    const result = await withAgencyBusy(() => runAgencyProjectInMode(state, exampleId));
    persistAgency();
    RUNTIME.agencyView = { ...view, tab: 'projects', projectId: exampleId };
    RUNTIME.agencyMessage = result.ok
      ? `${result.message} ${created.tasks.length} work packages executed and reviewed. ${agencyRunNote(state)}.`
      : `Example stopped: ${result.message}`;
    showAgency();
    return;
  }
  if (type === 'runProject') {
    if (RUNTIME.agencyBusy) {
      RUNTIME.agencyMessage = 'A run is already active. Wait for it or cancel it first.';
      showAgency();
      return;
    }
    const result = await withAgencyBusy(() => runAgencyProjectInMode(state, payload.projectId));
    persistAgency();
    RUNTIME.agencyView = { ...view, tab: 'projects', projectId: payload.projectId };
    RUNTIME.agencyMessage = result.ok
      ? `${result.message} ${agencyRunNote(state)}.`
      : `Project stopped: ${result.message}`;
    showAgency();
    return;
  }
  if (type === 'dispatch') {
    const ready = dispatchAgencyTasks(state, { projectId: payload.projectId });
    persistAgency();
    RUNTIME.agencyMessage = ready.length ? `${ready.length} task(s) dispatched.` : 'No task is ready: dependencies or agents are not available.';
    showAgency();
    return;
  }
  if (type === 'executeTask') {
    const task = state.tasks.find((entry) => entry.id === payload.taskId);
    if (!task) return;
    if (task.status === 'assigned') {
      const ready = dispatchAgencyTasks(state, { projectId: task.projectId });
      if (!ready.some((entry) => entry.id === task.id)) {
        RUNTIME.agencyMessage = `${task.title} is waiting on a dependency or an available agent.`;
        showAgency();
        return;
      }
    }
    const result = await withAgencyBusy(() => executeAgencyTaskInMode(state, task.id));
    persistAgency();
    const mode = executionMode(state);
    RUNTIME.agencyMessage = result.ok
      ? `${task.title}: artifact produced (${result.artifact.quality}% checks, ${mode === 'provider' ? result.artifact.execution?.model || 'provider' : 'local engine'}) and is awaiting review.`
      : result.message;
    showAgency();
    return;
  }
  if (type === 'reassign') {
    const result = reassignAgencyTask(state, payload.taskId);
    persistAgency();
    RUNTIME.agencyMessage = result.message;
    showAgency();
    return;
  }
  if (type === 'reviewTask') {
    const result = reviewAgencyTask(state, payload.taskId, { decision: payload.decision || null, approve: !!payload.approve, notes: payload.notes || '' });
    persistAgency();
    RUNTIME.agencyMessage = result.message;
    showAgency();
    return;
  }
  if (type === 'cancelProject') {
    if (!window.confirm('Cancel this project? Open tasks stop, agents are released and every completed artifact is kept.')) return;
    const result = cancelAgencyProject(state, payload.projectId, { reason: 'Cancelled by the operator.' });
    persistAgency();
    RUNTIME.agencyMessage = result.message;
    showAgency();
    return;
  }
  if (type === 'resumeProject') {
    const result = resumeAgencyProject(state, payload.projectId);
    persistAgency();
    RUNTIME.agencyMessage = result.message;
    showAgency();
    return;
  }
  if (type === 'integrate') {
    const result = integrateAgencyProject(state, payload.projectId);
    persistAgency();
    RUNTIME.agencyMessage = result.message;
    showAgency();
    return;
  }
  if (type === 'deliver') {
    const result = deliverAgencyProject(state, payload.projectId);
    persistAgency();
    RUNTIME.agencyMessage = result.message;
    showAgency();
    return;
  }
  if (type === 'checkpoint') {
    const entry = checkpointAgencyProject(state, payload.projectId, { label: 'Manual checkpoint' });
    persistAgency();
    RUNTIME.agencyMessage = entry ? `Checkpoint saved: ${entry.completed}/${entry.total} tasks complete.` : 'No project to checkpoint.';
    showAgency();
  }
}

/** Client operations run on their own records and never mutate a project. */
function handleClientAction(type, payload = {}) {
  const registry = RUNTIME.clients;
  if (!registry) return;
  const state = RUNTIME.agency;
  const view = RUNTIME.agencyView || { tab: 'clients' };
  const clientId = payload.clientId || view.clientId || null;
  const actor = String(payload.actor || '').trim();
  const authorized = payload.authorized === true;

  const finish = (result) => {
    persistClients();
    RUNTIME.agencyMessage = result.message || '';
    RUNTIME.agencyView = { ...view, tab: 'clients', clientId: result.client?.id || clientId };
    showAgency();
  };

  if (type === 'selectClient') {
    RUNTIME.agencyView = { ...view, tab: 'clients', clientId: payload.clientId };
    RUNTIME.agencyMessage = '';
    showAgency();
    return;
  }
  if (type === 'createClient') {
    const result = ClientOps.createClient(registry, {
      name: payload.name,
      company: payload.company,
      email: payload.email,
      source: payload.source,
      projectId: payload.projectId || null,
    });
    persistClients();
    RUNTIME.agencyView = { ...view, tab: 'clients', clientId: result.client?.id || view.clientId || null };
    RUNTIME.agencyMessage = result.message;
    showAgency();
    return;
  }
  if (!clientId) {
    RUNTIME.agencyMessage = 'Select a client first.';
    showAgency();
    return;
  }
  if (type === 'saveIntake') return finish(ClientOps.updateIntake(registry, clientId, { notes: payload.notes, checklist: payload.checklist }));
  if (type === 'completeOnboarding') return finish(ClientOps.completeOnboarding(registry, clientId, { actor: actor || 'Producer' }));
  if (type === 'saveRequirements') return finish(ClientOps.setRequirements(registry, clientId, { summary: payload.summary, scope: payload.scope, nonGoals: payload.nonGoals, acceptance: payload.acceptance }));
  if (type === 'addEstimate') return finish(ClientOps.createEstimate(registry, clientId, { lines: [{ label: payload.label, quantity: payload.quantity, unitPrice: payload.unitPrice }], contingencyPct: payload.contingencyPct }));
  if (type === 'createQuote') return finish(ClientOps.createQuote(registry, clientId, {}));
  if (type === 'approveQuote') return finish(ClientOps.approveQuote(registry, clientId, payload.quoteId, { authorized, actor }));
  if (type === 'addChangeRequest') return finish(ClientOps.createChangeRequest(registry, clientId, { title: payload.title, requestedBy: 'Client' }));
  if (type === 'decideChange') return finish(ClientOps.decideChangeRequest(registry, clientId, payload.requestId, { decision: payload.decision, authorized, actor }));
  if (type === 'addMilestone') return finish(ClientOps.addMilestone(registry, clientId, { title: payload.title }));
  if (type === 'updateMilestone') return finish(ClientOps.updateMilestone(registry, clientId, payload.milestoneId, { status: payload.status }));
  if (type === 'createInvoice') return finish(ClientOps.createInvoice(registry, clientId, { amount: payload.amount, dueDate: payload.dueDate }));
  if (type === 'setInvoiceStatus') return finish(ClientOps.setInvoiceStatus(registry, clientId, payload.invoiceId, payload.status, { authorized, actor }));
  if (type === 'openTicket') return finish(ClientOps.openTicket(registry, clientId, { subject: payload.subject }));
  if (type === 'updateTicket') return finish(ClientOps.updateTicket(registry, clientId, payload.ticketId, { status: payload.status }));
  if (type === 'recordDelivery') {
    const project = state?.projects.find((entry) => entry.id === payload.projectId) || null;
    return finish(ClientOps.recordDelivery(registry, clientId, { project, authorized, actor }));
  }
  RUNTIME.agencyMessage = `Unknown client action ${type}.`;
  showAgency();
}

function aiStatus() {
  const provider = app.ai?.provider || 'local';
  return {
    provider,
    ready: providerReady(),
    label: providerStatus(),
    detail: provider === 'local' ? 'Deterministic local generators. Configure a provider in the studio settings.' : 'External provider configured; refinements require review.',
  };
}

function showDashboard(tab = 'overview', artifact = null, origin = 'menu', message = '') {
  const existing = root.querySelector('.w-dash');
  if (existing) existing.remove();
  if (RUNTIME.dash?.origin === 'game' && origin === 'game' && RUNTIME.hud) {
    RUNTIME.hud.setPaused(true);
  }
  const previousGame = root.querySelector('.w-game');
  if (origin === 'game' && previousGame) {
    previousGame.style.display = 'none';
    if (RUNTIME.hud) RUNTIME.hud.setPaused(true);
  }
  if (origin === 'menu') clearRoot();

  const navigate = (nextTab, nextArtifact) => {
    RUNTIME.dash = { tab: nextTab, artifact: nextArtifact, origin, message: '' };
    showDashboard(nextTab, nextArtifact, origin, '');
  };

  const remount = (nextMessage = '') => {
    showDashboard(RUNTIME.dash?.tab || tab, RUNTIME.dash?.artifact || artifact, origin, nextMessage);
  };

  const actions = {
    back: () => {
      if (origin === 'game') {
        root.querySelector('.w-dash')?.remove();
        const game = root.querySelector('.w-game');
        if (game) game.style.display = '';
        if (RUNTIME.hud) RUNTIME.hud.setPaused(false);
        RUNTIME.dash = null;
      } else {
        RUNTIME.dash = null;
        showMenu();
      }
    },
    navigate,
    runStage: (stageId) => {
      const result = runStage(RUNTIME.project, stageId);
      persistProject();
      remount(result.message || result.error || 'Stage updated.');
    },
    runReady: () => {
      const result = runReadyStages(RUNTIME.project, { max: 8 });
      persistProject();
      remount(result.message || 'No stage is ready.');
    },
    approve: (gateId) => {
      const result = approveGate(RUNTIME.project, gateId, { by: 'Producer', notes: 'Approved in the production dashboard.' });
      persistProject();
      remount(result.message || 'Gate updated.');
    },
    withdraw: (gateId) => {
      const result = withdrawGate(RUNTIME.project, gateId);
      persistProject();
      remount(result.message || 'Gate updated.');
    },
    revise: (stageId, notes) => {
      const result = requestRevision(RUNTIME.project, stageId, notes);
      persistProject();
      remount(result.message || 'Revision failed.');
    },
    refine: async (stageId) => {
      const status = aiStatus();
      if (!status.ready || status.provider === 'local') {
        remount('Configure Google AI Studio or TGG AI in studio settings first.');
        return;
      }
      remount('Refining with AI — this can take a moment.');
      const result = await refineStageWithProvider(RUNTIME.project, stageId, {
        completeFn: (prompt, opts) => completeJSON(prompt, opts),
        providerLabel: `${status.provider} · ${app.ai.model || 'default model'}`,
        actor: 'AI refinement',
      });
      persistProject();
      showDashboard(RUNTIME.dash?.tab || 'pipeline', RUNTIME.dash?.artifact || null, origin, result.message);
    },
    reset: () => {
      if (!window.confirm('Reset the TGG World production project? The founding pass will regenerate all sixteen deliverables. Career saves are not touched.')) return;
      const result = resetWorldProduction({ storage: localStorage });
      if (result.project) RUNTIME.project = result.project;
      showDashboard('overview', null, origin, result.message || 'Production reset.');
    },
    copy: async (text) => {
      try {
        await navigator.clipboard.writeText(text);
        remount('Deliverable copied to the clipboard.');
      } catch {
        remount('Clipboard unavailable in this browser.');
      }
    },
    download: (artifact) => {
      const blob = new Blob([artifactToText(artifact)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `tgg-world-${artifact.stageId}.json`;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      remount('Deliverable downloaded.');
    },
  };

  RUNTIME.dash = { tab, artifact, origin, message };
  mountDashboard(root, {
    project: RUNTIME.project,
    aiStatus: aiStatus(),
    initialTab: tab,
    initialArtifact: artifact,
    actions,
    message,
  });
}

function showLaunch() {
  clearRoot();
  applyAccessibility();
  applyDisplaySettings();
  const save = RUNTIME.save;
  const summary = save ? careerSummary(save) : null;
  const careerLine = summary
    ? `${summary.name} · ${summary.career} · $${Math.max(0, Math.round(summary.cash)).toLocaleString('en-US')}`
    : 'No career on this screen yet. Start one and Meridian opens with you.';
  const hour = save?.world?.hour ?? 23;
  const career = save ? careerWork(save, { hour, day: save?.world?.day ?? 1 }) : null;
  const route = save ? buildAutoRoute({ save, missions: MISSIONS, venues: VENUES, career, hour }) : null;
  const resumeMission = route?.resumeId ? missionById(route.resumeId) : null;

  const enter = h('button', {
    class: 'w-btn primary large w-launch-enter',
    type: 'button',
    text: save ? 'ENTER FREE ROAM' : 'START CAREER IN FULL SCREEN',
  });
  const choose = h('button', { class: 'w-btn w-launch-secondary', type: 'button', text: 'CHOOSE DESTINATION' });
  const explore = h('button', { class: 'w-btn w-launch-secondary', type: 'button', text: 'EXPLORE MIDTOWN' });
  const destinations = h('div', { class: 'w-launch-destinations hidden' });
  const openDestination = async (target, trigger = enter) => {
    const destination = typeof target === 'string' ? { missionId: target } : target;
    if ((!destination?.missionId && !destination?.venueId) || trigger.disabled) return;
    trigger.disabled = true;
    const label = trigger.textContent;
    if (trigger === enter) trigger.textContent = 'OPENING…';
    const fullscreen = await enterFullscreen(document.documentElement);
    if (!RUNTIME.save) {
      showCreation();
      return;
    }
    startGame(destination.missionId || 'free-roam', { venueId: destination.venueId || null, focus: destination.focus || null });
    if (!fullscreen.ok) {
      setTimeout(() => RUNTIME.hud?.showToast('Full screen was blocked — running windowed. Use pause → full screen anytime.', 4), 700);
    }
    trigger.textContent = label;
  };
  enter.addEventListener('click', async () => {
    if (!RUNTIME.save) {
      await enterFullscreen(document.documentElement);
      showCreation();
      return;
    }
    openDestination('free-roam');
  });
  if (route?.explore) explore.addEventListener('click', () => openDestination(route.explore, explore));
  else explore.disabled = true;
  if (!route) choose.disabled = true;

  choose.addEventListener('click', () => {
    destinations.classList.toggle('hidden');
    if (!destinations.childElementCount) {
      for (const option of route?.options || []) {
        const card = h(
          'button',
          {
            class: `w-launch-dest ${option.completed ? 'done' : ''} ${option.current ? 'current' : ''}`,
            type: 'button',
            disabled: !option.available || (!option.missionId && !option.venueId),
          },
          h('span', { class: 'w-launch-dest-cat', text: option.categoryLabel }),
          h('strong', { text: option.title }),
          h('span', { class: 'w-launch-dest-sub', text: option.subtitle }),
          option.reason ? h('em', { text: option.reason }) : null,
        );
        card.addEventListener('click', () => openDestination(option, card));
        destinations.appendChild(card);
      }
    }
  });

  const screen = h(
    'div',
    { class: 'w-screen w-launch' },
    h('div', { class: 'w-launch-sky', 'aria-hidden': 'true' }),
    h(
      'header',
      { class: 'w-launch-top' },
      h('div', { class: 'w-brand' }, h('span', { class: 'w-brand-mark', text: 'TGG' }), h('span', { class: 'w-brand-text' }, 'CREATIVE UNIVERSE ', h('em', { text: '·' }), ' WORLD')),
      h('span', { class: 'w-launch-route', text: 'AUTO-ROUTE DIRECTOR · TV / BIG SCREEN' }),
    ),
    h(
      'main',
      { class: 'w-launch-main' },
      h('span', { class: 'w-kicker', text: 'TGG WORLD · FULL SCREEN' }),
      h('h1', { class: 'w-launch-title' }, 'TGG ', h('span', { text: 'WORLD' })),
      h('p', { class: 'w-launch-copy', text: 'Enter the city in free roam, or choose a story mission from destinations.' }),
      h('div', { class: 'w-launch-career' }, h('span', { text: save ? 'CONTINUE AS' : 'CAREER' }), h('strong', { text: careerLine })),
      save && resumeMission
        ? h('p', { class: 'w-launch-resume' }, h('span', { text: 'OPTIONAL STORY' }), h('strong', { text: resumeMission.title }), h('em', { text: resumeMission.chapterId }))
        : null,
      h('div', { class: 'w-launch-actions' }, enter, choose, explore),
      h('p', { class: 'w-launch-note', text: 'Full screen needs one tap. If the browser blocks it, the game opens windowed and stays playable.' }),
      destinations,
    ),
    h('footer', { class: 'w-launch-foot' }, h('span', { text: 'ESC EXITS FULL SCREEN' }), h('span', { text: 'PAUSE → EXIT FULL SCREEN' })),
  );
  root.appendChild(screen);
}

function boot() {
  const url = new URL(location.href);
  if (url.searchParams.get('unrealExport') === '1') {
    // The desktop launcher opens this read-only workshop without entering
    // Live Mode or changing the existing career.
    const { save } = loadSave('slot-1');
    mountUnrealExport({ host: root, getSource: () => ({ save }),
      note: save ? undefined : 'No career is saved on this local preview. Exports use the original house and starter paint.' });
    url.searchParams.delete('unrealExport');
    root.append(h('a', { class: 'w-unreal-export-back', href: url.href, text: 'Back to TGG World' }));
    return;
  }
  loadPrefs();
  const booted = bootstrapWorldProject({ storage: localStorage });
  RUNTIME.project = booted.project;
  if (!booted.ok && !booted.project) {
    root.appendChild(
      h(
        'div',
        { class: 'w-fallback' },
        h('h1', { text: 'TGG World could not start' }),
        h('p', { text: booted.message || 'The production project could not be created.' }),
        h('button', { class: 'w-btn primary', type: 'button', text: 'Reload', onclick: () => location.reload() }),
      ),
    );
    return;
  }
  const saved = loadSave('slot-1');
  RUNTIME.save = saved.save || null;
  if (saved.errors?.length) console.warn('[TGG World] save errors', saved.errors);
  if (!webglSupported()) {
    showMenu();
    return;
  }
  document.documentElement.dataset.tggWorld = booted.restored ? 'restored' : 'created';
  // Browser gates (scripts/) drive the screens the menu opens.
  installGateHooks({ openCollection: (mode) => showVehicleCollection(mode) });
  if (isFullscreenLaunch(location.pathname, location.search)) {
    showLaunch();
    return;
  }
  RUNTIME.controller = installController({
    onPhoto: () => openPhotoModeInGame(),
    onMap: () => {
      if(couchSession)return;
      if (RUNTIME.save) showWorldMap('meridian');
      else RUNTIME.hud?.showToast?.('Start a life before opening the map.', 3);
    },
    onInteract: () => RUNTIME.session?.tapInteract?.(),
    ownsButtons: () => Boolean(couchSession?.playing||RUNTIME.session?.sparringActive),
    onConnect: () => RUNTIME.hud?.showToast?.('Controller connected · A select · B back · Y photo · Start pause', 4),
  });
  showMenu();
  console.info('[TGG World]', booted.message, worldSummary(RUNTIME.project));
}

try {
  boot();
} catch (error) {
  console.error('[TGG World] boot failed', error);
  root.innerHTML = '';
  root.appendChild(
    h(
      'div',
      { class: 'w-fallback' },
      h('h1', { text: 'TGG World boot failed' }),
      h('p', { text: String(error?.message || error) }),
      h('button', { class: 'w-btn primary', type: 'button', text: 'Reload', onclick: () => location.reload() }),
    ),
  );
}

let displayResizeTimer = null;
window.addEventListener('resize', () => {
  // UI class and scale are cheap and must follow the viewport immediately.
  const chosen = applyDisplaySettings();
  // The renderer profile can wait for the resize to settle.
  if (displayResizeTimer) clearTimeout(displayResizeTimer);
  displayResizeTimer = setTimeout(() => {
    displayResizeTimer = null;
    RUNTIME.session?.applyDisplayProfile?.(chosen, { silent: true });
  }, 180);
});

// Mobile browsers can suspend the page without firing beforeunload.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && RUNTIME.session && RUNTIME.save) persistSave();
});

window.addEventListener('beforeunload', () => {
  try {
    if (RUNTIME.save) {
      // Never force here: an unload is exactly where a stale tab used to
      // overwrite newer progress, so the revision guard is the last word.
      const result = persistSave();
      if (!result.ok) console.warn('[TGG World] unload save skipped', result.message);
    }
    if (RUNTIME.project) saveWorldProject(RUNTIME.project);
  } catch {
    // storage can be blocked
  }
});

