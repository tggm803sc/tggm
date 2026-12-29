import { SOUTHERN_I77 } from '../data/i77-southern.js';
import { buildSouthernI77 } from './i77-southern.js';
import { I85_SCENE } from '../data/exit13-i85.js';
import { buildI85Exit13 } from './exit13-i85.js';
import { i277Unlocked } from '../data/i277-connector.js';
import { i77TouchLaneSteer } from './i77-touch-lane-assist.js';
import { groundedDriveSpeedProfile } from './grounded-drive-speed-profile.js';
import { EXIT65_LANES } from './exit65-interchange.js';
import { buildRailRideView, mountRailPlatforms, nearRailDoors, RAIL_STOPS, railService, railStopsIn, requestRailExit, startRailRide, stepRailRide } from './passenger-rail.js';
import { prepareRockHillReturnHandoff, ROCK_RETURN_ARRIVAL, ROCK_RETURN_CHARLOTTE, ROCK_RETURN_GATE,
  ROCK_RETURN_LINE, rockReturnFootprint, rockReturnStandableCurb } from './rock-hill-return-frontage.js';
import { boardRockHillReturn, carryRockHillReturn, stepRockHillReturn } from './rock-hill-return-service.js';
import { advanceExpress, boardExpress, commitExpressHandoff, disembarkExpress, expressCoachBounds,
  EXPRESS_CHARLOTTE, EXPRESS_LINE, EXPRESS_ROCK_HILL, preflightExpressArrival, requestExpressStop } from './carolinas-express-road.js';
import { localBusRouteForScene } from './carolinas-bus-routes.js';
import { CHESTER_BUS_FARE, CHESTER_BUS_DRIVER_PAY, chesterBusBody, makeChesterBusService, makeGroundBusService } from './chester-bus-service.js';
import { mountChesterBus } from './chester-bus-visual.js';
import { EXTENDED_CAST_PILOTS, EXTENDED_CAST_PILOT_REGISTRY, extendedPilotPlan, extendedPilotProgress, extendedPilotView } from './extended-carolinas-cast-pilot.js';
import { CAROLINAS_CAST_PILOT, pilotCastCheckpointAt, pilotCastPlacements, pilotCastProgress, pilotCastView, pilotKickIndex } from './carolinas-cast-pilot.js';
import { getAuthoredCastNpc } from './carolinas-authored-cast.js';
import { LORD_G_RUN,dressLordGRoute,lordGCheckpoint,lordGDrivingHint,lordGParked } from './lord-g-midnight-run.js';
import { createPilotCastVisual } from './carolinas-cast-pilot-visual.js';
import { applyAuthoredBodySculpt } from './avatar-body-fit.js';
import { controllerPlaytestActions } from './playtest-recorder.js';
import { CHESTER_PRACTICE_MIXES, readChesterRehearsal } from '../life/chester-rehearsal.js';
import { ACTION_OPENING_CHOICES, CHESTER_ACTION_POINT, crossedActionOpening, readActionOpening } from '../action-opening.js';
import { buildChesterActionScene } from './action-opening-scene.js';
import { createLiveCityDirector, liveCityEventSite } from '../live-city-events.js';
import { createLiveEventBeacon, createLiveEventOverlay } from './live-city-event-overlay.js';
import { chesterShopInfo, chesterShopSite, insideChesterShop } from '../life/chester-walk-in-shops.js';
import {shopCameraSite,constrainShopCamera,guardShopCamera} from './chester-storefront-camera.js';
import { chesterErrandChoices,chesterErrandObjective,chesterErrandWaitOffer,chesterErrandWaitHours } from '../life/chester-main-street-errand.js';
import { chesterCareerView, createChesterCareerRoutePlayer } from '../chester-career-route.js';
import { makeChesterRoutePanel, makeChesterRouteVisual } from './chester-career-route-visual.js';
import { chesterCourthouseCypher, CHESTER_CREW_LINES, chesterCrewHangoutSpec } from '../chester-crew.js';
import { chesterFuelQuote, nearChesterFuelBay } from '../life/chester-fuel-bay.js';
import { masteryBrakeForce, masteryPerk, masteryPlan } from '../life/mastery.js';
import { proceduralStoryBoard } from '../procedural-stories.js';
import { nextAlbumsBoard, nextAlbumsCanInteract, nextAlbumsScene } from '../story/next-albums-chapters.js';
import { canRunCustomMusicStage, customMusicActive, customMusicStreetRoute, customMusicView, customMusicTrackReleased } from '../story/custom-music-rollout.js';
import { darkDaysBoard, darkDaysCanInteract, darkDaysScene } from '../story/dark-days.js';
import { beginDarkDaysDrive, darkDaysDriveCue, stepDarkDaysDrive } from '../story/dark-days-drive.js';
import { mountDarkDaysScene } from './dark-days-ui.js';
import { createOpenRoadAdrenaline, createAdrenalineStunts, OPEN_ROAD_PULLS } from '../adrenaline-open-road.js';
import { createArcadePursuit, applyPursuitContact } from './arcade-pursuit.js';
import { mountOpenRoadPresentation } from './open-road-presentation.js';
import { mountDarkDaysUndertow } from './dark-days-undertow.js';
import { createWorldFoley } from './world-foley.js';
import { CREW_HANGOUT_CONTACTS, CREW_HANGOUTS, crewHangoutView, readCrewHangout } from '../crew-hangouts.js';
import { createWorldRadio } from './world-radio.js';
import { openWorldRadio } from './world-radio-ui.js';
import { mountWorldRadioProps } from './world-radio-props.js';
import { DEFAULT_WORLD_RADIO_STATION } from './world-radio-program.js';
import { applyProDrive, gearboxTelemetry, normalizeProTune, stepProNitrous } from '../pro-tuning.js';
import { applyProFitmentVisual, showProNitrousFx } from './pro-fitment-visuals.js';
import { addMotorsYard } from './motors-yard.js';
import { mountChesterMotorsYard } from './chester-motors-yard.js';
import { crewMeetLocation, crewMeetOpen } from '../crew-night-meets.js';
import { mountCrewMeet } from './crew-meet-scene.js';
import { openCrewMeetPanel } from './crew-meet-panel.js';
import { createRushDrivingCombo } from '../rush-driving-combo.js';
import { createStreetActionReactions } from './street-action-reactions.js';
import { mountBlockPartyVignettes } from './block-party-vignettes.js';
import { I77_TREND_MPS, i77VortexTouringSpec, worldTrend } from '../life/world-reactions.js';
import { createAct2Director } from '../../act2-director.js';
import { normalizeDirectorTake } from '../../act2-director-take.js';
import { createAct2Gram } from '../../act2-gram.js';
import { ACT2_CYPHER_SPOTS, openAct2Radio } from '../../act2-radio.js';
import { CUSTOM_MUSIC_TRACKS } from '../story/custom-music-catalog.js';
import { createCustomMusicPlayback, makeCustomMusicControls, linkCatalogToWorldRadio, FAMILY_BOOMBOX } from './custom-music-playback.js';
import { buildAct2CypherMarker } from '../../act2-radio-marker.js';
import { openCypherBattlePanel } from '../../act2-cypher-battle.js';
import { readCypherBattleCareer } from '../../act2-cypher-battle-state.js';
import { mountCypherCrowd } from '../../act2-cypher-crowd.js';
import { chartCoverCampaign } from '../act2-cover-campaign.js';
import { labelStudioConflict, mogulChart, mogulView } from '../mogul-empire.js';
import { stopMogulAudio } from './mogul-panel.js';
import { streetballCarryover } from '../streetball.js';
import { withStreetballGearAppearance } from '../streetball-merch.js';
import { openStreetballCourt } from '../ui/streetball-court.js';
import { openStreetballBoutique } from '../ui/streetball-boutique.js';
import { createCoopGuests } from './coop-session.js';
import { awaitingStarterGarageDeparture, CHAPTER_ONE_KIT, openingKitStatus } from '../entry.js';
import { loadPlayableFigure, resolvePlayableIdentity } from './identity-library.js';
import { createHouseholdVisual } from './household-cast.js';
import { createChesterRowanVisual, ROWAN_ID } from './chester-rowan-visual.js';
/**
 * TGG World playable session.
 *
 * Owns the scene, the player, the van, the mission state machine and the
 * camera. Mission progression only advances through `dispatchMissionEvent`,
 * so the runtime cannot skip an objective.
 */
import * as THREE from 'three';
import { nextgenDesktop } from './nextgen-reflections.js';
import { createEngine, QUALITY_PROFILES } from './engine.js';
import { createWeatherFx } from './weather-fx.js';
import { apartmentListeningRoom, apartmentStudioPrompt, firstNightClosureStatus } from '../life/apartment-first-night.js';
import { sceneRainAmount } from './weather-exclusion.js';
import { weatherOverlayPolicy } from './android-performance.js';
import { applyRoadPbr } from '../upgrade-2027/threejs-3d-adapter.mjs';
import { buildAirport } from './airport.js';
import { buildCltTerminal, buildTourHub } from './world-tour-scenes.js';
import { readBatchBConvoy } from '../batch-b-convoy.js';
import { CLT_SCENE, HUB_SCENE, TOUR_SPOTS, readWorldTour, worldTourView } from '../world-tour.js';
import { buildStudio } from './studio.js';
import { canReachFamilyBreakfast, homeRoomAt as authoredHomeRoomAt, familyRoomAtScene } from './family-home.js';
import { readLivingStructure } from '../life/family-living-structure.js';
import { prepareLivingWidth,applyPreparedLivingWidth } from './family-living-structure-patch.js';
import { buildConnectedChester } from './connected-chester.js';
import { createNearHumanReservation } from './near-human-reservation.js';
import { buildChesterParkForestArchitecture } from './chester-architecture-residential.js';
import { buildChesterKumlerInterior,CHESTER_KUMLER_SCENE,CHESTER_KUMLER_DOOR } from './chester-kumler-hall.js';
import { buildChesterArchitectureInterior,CHESTER_ARCH_RECORDS,CHESTER_ARCH_STUDIO,CHESTER_RECORD_CRATES } from './chester-architecture-interiors.js';
import { buildChesterStatePark,CHESTER_STATE_PARK_SCENE_ID,CHESTER_STATE_PARK_SPAWN } from './chester-state-park.js';
import { CHESTER_PARK_GATE } from './chester-saluda-park-link.js';
import { createChesterParkRun,advanceChesterParkRun } from './chester-park-run.js';

const CHESTER_PARK_RUN_REGISTER=Object.freeze({x:1.45,z:11.1,radius:.56});
import { CHESTER_CUTS,chesterBarberOpen } from './chester-haircut.js';
import { addChapterOneShelf } from './chapter-one-props.js';
import { crossFamilyDriveway, FAMILY_DRIVEWAY, FAMILY_GARAGE_PASSAGE, FAMILY_RETURN_POINTS, familyGarageCamera, familyReturnStage } from './family-driveway-link.js';
import { CHESTER_HOUSE_SETBACK, familyToChester as familyHomeToStreet, chesterToFamily as familyStreetToHome } from '../life/chester-property-layout.js';
const FAMILY_STREET_SHIFT_Z=-CHESTER_HOUSE_SETBACK;
import {createPrivateBathroomRoutine,createPrivateWashPose,isPrivateToiletSeat} from './family-bathroom-routines.js';
import { createHomeDetailEffects, bathControlAt, CHESTER_BATH_FIXTURES, APARTMENT_BATH_FIXTURES,
  CHESTER_BED_REST, CHESTER_TV_SCREEN, SISTER_TV, APARTMENT_TV, createHomeTvPadDial } from './home-detail-effects.js';
import { canReachFamilyTv, canWatchFamilyTv, familySupperStatus, readFamilyVisits, FAMILY_TV } from '../life/family-visits.js';
import { nearbyRoadsideFood } from '../life/roadside-food.js';
import { restaurantMealStatus } from '../life/restaurant-meals.js';
import { buildCorridor } from './corridor-scene.js';
import { buildApartments } from './apartment-scene.js';
import { finishBuildRoom } from './tgg-room-surfaces.js';
import { createApartmentFurnitureGhost, makeFurnitureVisual, refreshApartmentFurniture, noteBuiltObjectUse, updatePlacedObjects, setApartmentFurnitureGhostValidity } from './apartment-furniture.js';
import { readFamilyFixtures, applyFamilyFixtures, findFamilyMirror, readFamilyCoffeeLayout, readFamilySectionalLayout, legacySectionalLayout, validateFamilyFixtures, previewFamilyFixtureColliders } from '../life/family-fixtures.js';
import { ownsBuildZone, BUILD_ZONE, FAMILY_BUILD_UNIT, FAMILY_YARD_UNIT, familyBuildUnitAt, buildZone, furnitureBaseHeight, footprint, readRoom } from '../life/furniture-room.js';
import { availableBuiltObjectUse, builtObjectActionLabel, spectrumOnline } from './tgg-built-object-use.js';
import { createBuildBuyMotion } from './build-buy-motion.js';
import { createLivePickup } from './live-pickup.js';
import { createSeatedTvRemote,isFamilyTvRemoteSeat } from './seated-tv-remote.js';
import { createTvCaptionVoice } from './tv-caption-voice.js';
import { createFamilyMealVisual, isChesterDiningChair, mealPresentationDelta } from './live-family-meal.js';
import { createLiveKitchenProps, createManualFamilyFridge } from './live-kitchen-props.js';
import { createLiveKitchenReach } from './live-kitchen-reach.js';
import {
  CHESTER_COOKING_STATIONS, COOKING_RECIPES, cookingChairSlide, cancelKitchenSequence, fixtureWorldPoint,
  kitchenSequenceView, kitchenStatusLabel, planKitchenWalk, startKitchenSequence, tickKitchenSequence,
} from './live-kitchen-sequence.js';
import { chesterCookStatus } from '../life/home-cooking.js';
import { openFurnitureBuild, prepareFurnitureCatalog } from '../ui/furniture-build.js';
import { ownsStorefront, readStorefronts, storefrontView, storefrontUnit } from '../storefront-empire.js';
import { buildStorefront, storefrontIdFromScene, storefrontSceneId } from './storefront-scene.js';
import { buildWildKingdom } from './wild-kingdom-3d.js';
import { buildDistrict } from './city.js';
import { buildSceneNavigation, corridorMapGoal, localSceneLabel, mapRoadRects, selectRoadExit } from '../world-navigation.js';
import { crossedRoadLink, roadLinksFor, roadLinkPoint, roadLinkPrompt } from '../world-road-links.js';
import { PAD, connectedGamepad, gameplayPad, isMenuSurfaceOpen, menuGamepadButtonHeld, sampleWorldX } from './controller.js';
import { createVehiclePadExit, vehiclePadPrompt } from './vehicle-pad-exit.js';
import { BOXING_ACTIONS, SPARRING_SPOTS, createSparring } from './street-sparring.js';
import { mountSparringPanel } from '../ui/street-sparring-panel.js';
import { touchWalkVector } from './touch-walking.js';
import { VALET_SITES, garageSiteAccess, ownedValetVehicles, readValet, transactValet, valetSitesForScene } from '../garage-valet.js';
import { VALET_NEAR, VALET_PARK_TOLERANCE, addValetBayMark, valetBayClear, valetStation } from './valet-bay.js';
import { normalizeWorldPosition, POSITION_SCENES } from '../world-position.js';
import { dressRoadLinks } from './road-link-dressing.js';
import { DESTINATIONS, createGuidance, createJourney, gateForScene, handoffAt, corridorTravelDestination, milestonesForScene, journeyChoices } from '../geo/guidance.js';
import { createTraffic } from './traffic.js';
import { chesterRivalBox, chesterRaceCue, createChesterRace, nearbyChesterRace, raceStarts, stepChesterRace } from './chester-road-races.js';
import { mountChesterRaceView } from './chester-road-race-view.js';
import { regionalRoadRoute } from '../geo/regional-road-route.js';
import { createRegionalPreloader } from '../geo/regional-preload.js';
import { findPath, navStats, nearestNode, WALKABLE_LAYERS } from './nav-graph.js';
import { buildInterior } from './interiors.js';
import { uptownClub, UPTOWN_PROMOTER_DESK, UPTOWN_VIP_DOOR, UPTOWN_VIP_LOUNGE } from '../uptown-club-catalog.js';
import { residencyBoard, residencyPlan, residencySetlist } from '../uptown-residency.js';
import {
  ARENA_LIFT, ARENA_LIFT_LANDINGS, BUSKER_SEQUENCES, ROOF_HEIGHT, ROOF_LIFT, ROOF_VIEW,
  UPTOWN_PLAZA, plazaOffer, plazaOpen,
} from '../life/uptown-plaza.js';
import { lawViolation } from '../traffic-ai.js';
import { studioInviteDoorActive } from '../digital-mindset.js';
import {
  VENUES,
  applyVenueShift,
  isVenueOpen,
  markVenueVisit,
  readVenueState,
  venueById,
  venueForSet,
  venueHoursLabel,
  venueSceneId,
} from '../venues.js';
import { careerCard, careerRoster, careerWork, sideWork } from '../careers.js';
import { careerIdentity } from '../career-identity.js';
import { careerLoopView } from '../career-loops.js';
import { openingCareerGig } from '../opening-career.js';
import { bookingBoard, bookingNight, districtEvents } from '../bookings.js';
import { createDistrictCast } from './district-cast.js';
import { previewTimelineThrough } from '../ui/cinematic-timeline.js';
import { crowdProfileForQuality, drawnTier, tierName } from './pedestrian-population.js';
import { mountStudioShowcase } from './studio-showcase.js';
import {
  STUDIO_BOOKING_OPTIONS,
  STUDIO_BOOKING_VENUE,
  applyBookedRate,
  bookStudioRoom,
  studioBookingDesk,
  studioBookingOptions,
  studioBookingPrompt,
} from '../studio-booking.js';
import { mountStudioConsole } from './studio-console-ui.js';
import { mountSurrealVideo } from './surreal-video-ui.js';
import { qualifiesForVideo } from '../surreal-video.js';
import { openStadiumDirector } from './stadium-director-panel.js';
import { mountStudioTake } from './studio-take-ui.js';
import { qualifiesForLabel, scoreTake } from '../studio-recording.js';
import { NORTHSIDE_LABEL, labelPrompt, passLabelDeal, readLabelDeal, signLabelDeal, unlockLabelOffer } from '../label-deal.js';
import { readStudioSessions } from '../studio-sessions.js';
import {
  SECOND_SINGLE,
  SECOND_SINGLE_COMPLETE_LINE,
  SECOND_SINGLE_TITLES,
  advanceSecondSingle,
  nameSecondSingleTrack,
  readSecondSingle,
  secondSingleCatalogue,
  secondSingleExpects,
  secondSingleReferenceMaster,
  secondSingleRun,
  secondSingleStatus,
} from '../second-single.js';
import {
  CONSOLE_GENRES,
  addSessionTrack,
  readMusic,
  recordBoard,
  releaseDesk,
  releaseTrack,
} from '../releases.js';
import {
  PRESS_CAMPAIGNS,
  PRESS_HOUSE,
  promotionPrompt,
  promotionSummary,
  promotionTracks,
  runningCampaign,
  selectPromotionTrack,
  startCampaign,
} from '../press-house.js';
import { chainForQuality } from './asset-loader.js';
import { createDeliveryFetch, deliverPackage, deliveryAssets, emptyDelivery, normaliseDelivery } from '../builder/world-delivery.js';
import { createDeliveryStore } from '../builder/delivery-store.js';
import {
  PLACEMENT_KEY,
  addPlacement,
  emptyPlacementState,
  normalisePlacementState,
  persistPlacementState,
  placementById,
  readPlacementState,
  removePlacement,
  replacePlacementAsset,
  updatePlacement,
} from './asset-placement.js';
import { STAGING_ASSET, STAGING_BLOCK, mountStagingAsset, placementFromPlayer } from './asset-staging.js';

/** Serve tree for in-app deliveries: a URL prefix, not a real directory. */
const DELIVERY_BASE = 'tgg-delivery';
import { ASSET_HISTORY_KEY, ROLLED_BACK, createAssetHistory } from './asset-history.js';
import { activeVehicleId } from '../garage.js';
import { dealershipStock } from '../dealership.js';
import {
  QUICK_REPLIES,
  contactRecords,
  garageVehicles,
  mapPoints,
  missionRows,
  profileRows,
  readPhone,
  venueJobs,
} from '../phone.js';
import { DISTRICT_BOUNDS, INTERSECTIONS } from '../data/district.js';
import { animateAvatar, animateVanControls, castAvatarConfig, signBoard } from './meshes.js';
import { applyVehicleShadowPolicy,syncVehicleContactSurface,updateVehicleLighting } from './vehicle-lighting.js';
import { applyVehicleRim, buildVehicle, disposeVehicle } from './vehicle-factory.js';
import { VEHICLE_TYPES, driverSeatFor, isVehicleType, vehicleConfig } from './vehicle-config.js';
import { buildStudioCharacter, setStudioExpression, updateStudioFace } from './character-2026.js';
import { createCinematicPlayer } from './cinematics.js';
import { CINEMATIC_SEQUENCES, missionIntroSequence, bedExitPose, movingDayStreetRevealWeight } from './cinematic-sequences.js';
import { proceduralBedRig, proceduralBedExitPose } from './bed-exit-rig.js';
import {
  createClipPlayer,
  createExpressionDriver,
  createLodController,
  describeCharacterPath,
  validateCharacter,
} from './character-pipeline.js';
import { createLoadingScreen } from '../ui/loading-screen.js';
import { createAuthoredFigure, loadAuthoredCharacter } from './characters.js';
import { loadIdentityFigure, resolvePlayerIdentity } from './identity-library.js';
import { createDrivingAnimator, boneFor, AUTHORED_GROUPS } from './driving-animation.js';
import { createLoveseatFit, standOwnsFurnitureUse, measureLoveseatOccupant } from './furniture-loveseat-fit.js';
import { apartmentBedRest, availableFurnitureSeat, beginFurnitureSeat, requestFurnitureStand, advanceFurnitureSeat, furnitureSeatPose, nearestFurnitureApproach, furniturePathClear, SEAT_DURATION } from './furniture-seating.js';
import { createIndoorSeatingController } from './indoor-npc-seating.js';
import { seatedFurnitureActions } from './furniture-seat-context.js';
import { apartmentDiningServing } from './apartment-dining.js';
import { readChesterFridge, readChesterGroceries } from '../life/chester-market.js';
import { readActivities } from '../life/city-activities.js';
import { createOccupantFit } from './occupant-fit.js';
import { createDriverStateMachine, driveDirection } from './driver-state.js';
import { closeVehicleDoor, openVehicleDoor, updateVehicleDoors, vehicleDoorState } from './vehicle-doors.js';
import { VEHICLE_CAMERA_MODES, vehicleCameraMode, resolveVehicleCamera, resolveCameraCollision } from './vehicle-camera.js';
import { mergeColliders, placementCollider } from './placement-solids.js';
import { resolveFootCamera } from './foot-camera.js';
import {familyDoorView,familyDoorEasedGuard,familyEnsuitePrivateFrame,familyEnsuitePrivateEasedGuard} from './family-door-camera.js';
import { localPorch,porchVisualBoxes,porchLensSafe,porchOuterCorrection,courtScoreboardCorrection } from './chester-local-set-camera.js';
import { dialogueGestures, liveDialogueShot } from './live-dialogue-camera.js';
import { footStride, longitudinalTravel, INITIAL_FOOT_STRIDE } from './foot-stride.js';
import { crossedDoorExit } from './door-exits.js';
import {
  MOUNT_RETRY_AFTER,
  mountFailureMessage,
  placementDistance,
  shouldStream,
  shouldRetryMount,
  streamPlan,
} from './placement-streaming.js';
import { activeOpportunityAt, availableOpportunityAt, opportunityBoard } from '../opportunities.js';
import { hostGreeting } from '../relationships.js';
import { avatarOutfitId } from '../avatar-config.js';
import { mountSequencer,validFirstTakeProof } from './sequencer.js';
import { NYCE_PICKUP,validNycePickupProof } from './nyce-pickup-guide.js';
import { KEON_VAULT,SKYLINE_GUIDE,SKYLINE_PICKUP,completedSkylineAudition } from './keon-skyline-hook.js';
import { TREY_TAKES,completedTreyAudition,treyCheckpoint } from './trey-two-take.js';
import { PACHINO_REFERENCES,completedPachinoAudition } from './pachino-master-print.js';
import { BOWSER_BAY,BOWSER_TONES,BOWSER_TONE_SECONDS,bowserDemoSite,buildBowserTrunkDemo } from './bowser-trunk-test.js';
import { ringPrompt } from './venue-prompt.js';
import { createVehicleState, resolveObstacles, resolveVehicleFootprint, speedKmh, stepVehicle, withinRadius, clampToBounds } from '../driving.js';
import { FOOT, buildSurfaceIndex, blockedByCapsule, groundAt, stepFoot, footAnimationSpeed } from './foot-physics.js';
import { auditWalkability, normaliseGrounds, safeSpot } from './walkability.js';
import { findVehicleRecovery } from './vehicle-recovery.js';
import { auditEnvironment } from './walkability-gate.js';
import { DOOR_SOLID_BELOW, advancePassageLeaf, doorPanels } from './door-collision.js';
import { advanceOverhead, fullTravel, GARAGE_OVERHEAD, overheadBarrier, openClearance, sillOccupied } from './garage-overhead.mjs';
import { DROPOFF_RADIUS, PICKUP_RADIUS, stopById } from '../transport-data.js';
import { showroomRows, transportSummary } from '../transportation.js';
import { RIDE_BOARD_LIMIT, driverFareScene, driverView, readRide, rideSummary } from '../tgg-ride.js';
import { dispatchBoard } from '../transport-ai.js';
import { readRush, rushSummary } from '../city-rush.js';
import { availableContracts, empireSummary } from '../transport-empire.js';
import {
  advancePassenger,
  callPassenger,
  exitPassenger,
  passengerVisible,
  spawnPassenger,
  waitingSpot,
} from '../passenger-walk.js';
import { advanceCurbDistance, planCurbTrips, RIDESHARE_CLASSES, rideshareFare } from './rideshare-route.js';
import { updateVehicleMotion as animateRideshareWheels } from './vehicle-motion.js';
import { createRidePassengerFigure } from './ride-figure.js';
import { activeSideHustle, nearSideHustleBay, sideHustleMarkers, sideHustlePrompt } from '../side-hustles.js';
import { addSideHustleBays } from './side-hustle-bays.js';
import { runQc } from './qc-supervisor.js';
import { act4DecisionOptions, createMissionRun, currentStep, dispatchMissionEvent, objectiveProgress } from '../mission-state.js';
import { missionById, sceneById, MISSIONS } from '../data/story.js';
import { GATE9_MISSION_ID, gate9State, startMission } from '../progression.js';
import { nextStoryMission, storyOffer } from '../story-journey.js';
import { legacyCampaignView } from '../story/legacy-campaign.js';
import { worldMissionRoute } from '../world-mission-route.js';
import { FLATS_INVITE_ID, flatsInvitePoint, flatsTermsAccepted, isFlatsTerms } from '../story/flats-invite-route.js';
import { GATE9_CALL, decideGate9 } from '../gate9-call.js';
import { characterById, CHARACTERS } from '../data/cast.js';
import { INTERIOR_POINTS, day4Beat, day4Choice, day4Completion, day4Mission, isDay4Mission } from '../day4-missions.js';
import { FREIGHT_MISSION_ID, freightCompletion } from '../cargo-freight.js';
import { isChapterFiveStreetMission } from '../street-missions.js';
import { MAYA_INTRO_MISSION_ID, MAYA_TAKE_MISSION_ID, mayaCompletion, mayaInvitation } from '../maya-story.js';
import {
  CHAPTER_EIGHT_ARTIST_MISSION,
  CHAPTER_EIGHT_PRODUCER_MISSION,
  artistBillScript,
  artistPosterScript,
  chapterEightCompletion,
  isChapterEightMission,
  producerBriefScript,
  producerCreditScript,
  producerVerdictScript,
} from '../chapter-eight.js';
import {
  CHAPTER_PERFORM_STEPS,
  CHAPTER_STUDIO_BRIEFS,
  CHAPTER_TALK_STEPS,
} from '../chapter-rooms.js';
import {
  CHAPTER_NINE_ARTIST_MISSION,
  CHAPTER_NINE_PRODUCER_MISSION,
  artistDoorScript as chapterNineDoorScript,
  artistOfferScript as chapterNineOfferScript,
  chapterNineCompletion,
  isChapterNineMission,
  producerCallScript as chapterNineCallScript,
  producerHouseBriefScript,
  producerOfferScript as chapterNineOfferBranch,
} from '../chapter-nine.js';
import { weatherAt, weatherNotice, weatherSummary } from '../weather.js';
import { displayLabel, engineProfileFor, normalizeDisplayProfile } from '../display.js';
import { payVenueActivity, planVenueActivity } from '../venue-activity-run.js';
import { runVenueActivityBranch } from '../venue-activity-branch.js';
import {
  CIRCUIT_VENUE_IDS,
  applyCircuitShow,
  circuitBookingFor,
  circuitGig,
  circuitSetlistCheck,
  circuitSummary,
  isCircuitVenue,
} from '../live-circuit.js';
import { promoterStandings } from '../live-circuit-state.js';
import { acceptSupportOffer, declineSupportOffer, ensureSupportOffers, supportOfferById } from '../support-slots.js';
import {
  CROWN_DOOR_OPTIONS,
  CROWN_SETLIST_MAX,
  CROWN_SET_SECONDS,
  applyCrownShow,
  crownCueAt,
  crownPerformanceTimeline,
  crownSetlistCheck,
  crownSetlistOptions,
  crownShowDoors,
  crownShowPlan,
  crownSongAt,
} from '../crown-show.js';

const FREE_ROAM_MISSION = { id: 'free-roam', title: 'Free Roam', logline: 'No mission running. The street and its venues are yours.', objectives: [], rewards: {} };

const PLAYER_RADIUS = 0.42;
const HOLD_SECONDS = 1.15;
const PAR_SECONDS = 480;
// Radians per second the A/D keys turn the player on foot.
const FOOT_TURN_RATE = 2.4;
// A shorter boom than this behind a player pressed against a wall puts the lens
// inside their head; the camera rises over the wall in that case instead.
const SCENE_FOR_MISSION = {
  'm1-02-the-room': 'scene-studio',
  'm1-03-play-it-for-the-city': 'scene-district',
  'm1-04-first-drop': 'scene-venue-the-vault',
  'm2-01-crown-offer': 'scene-venue-the-vault',
  'm2-02-the-vault-set': 'scene-venue-the-vault',
  'm2-03-harborline-money': 'scene-venue-the-current',
  'm2-05-depot-session': 'scene-venue-west-depot',
  'm3-01-the-split': 'scene-venue-neon-room',
  'm3-02-live-at-the-current': 'scene-venue-the-current',
  'm3-03-meridian-sound': 'scene-venue-neon-room',
  'm3-04-signature': 'scene-venue-harborline',
  'm2-04-flats-invite': 'scene-district',
  'm4-01-the-price-of-a-name': 'scene-venue-the-current',
  'm4-02-the-better-version': 'scene-venue-voss-office',
  'm4-03-the-letter': 'scene-venue-nadine-salon',
  'm4-02-the-second-page': 'scene-venue-the-vault',
  'm4-05-the-four-folders': 'scene-venue-harborline',
  'm4-06-the-thursday': 'scene-venue-the-vault',
  'm4-07-the-room-rate': 'scene-venue-studio-808',
  'm4-08-three-minutes': 'scene-venue-meridian-hall',
  'm4-09-the-block': 'scene-venue-meridian-block',
  'm4-04-meridian-festival': 'scene-venue-meridian-festival',
  'm4-21-artist-headline': 'scene-venue-meridian-festival',
  'm4-22-producer-room': 'scene-venue-crown-records',
  'm4-23-dj-booth': 'scene-venue-the-vault',
  'm4-24-actor-lead': 'scene-venue-vega-casting',
  'm4-25-creator-edit': 'scene-venue-the-current',
  'm4-26-owner-block': 'scene-venue-harborline',
  'm4-27-promoter-gate': 'scene-venue-meridian-festival',
  'm4-28-last-twenty': 'scene-venue-meridian-festival',
};

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** The authored playable scene wins; the old map remains the fallback. */
function sceneForMission(missionId) {
  return missionById(missionId)?.playableSceneId || SCENE_FOR_MISSION[missionId] || 'scene-airport';
}

function speakerName(id) {
  if (!id) return 'You';
  if (id === PRESS_HOUSE.id) return PRESS_HOUSE.name;
  return characterById(id)?.name || VENUES.find((venue) => venue.npc?.id === id)?.npc?.name || 'Unknown';
}

export function createSession({ container, hud, audio, save, displayProfile = 'auto', callbacks = {}, engine: providedEngine = null, recorder = null }) {
  const display = normalizeDisplayProfile(displayProfile || save?.settings?.displayProfile);
  // The browser always builds the real renderer. A headless test may inject an
  // engine so the mission-start path runs without a WebGL context.
  // Headless unit fixtures inject an engine. Every browser session enforces the approved model.
  const approvedOnly = typeof window !== 'undefined' && !providedEngine;
  const engine = providedEngine || createEngine({
    container,
    profile: engineProfileFor(display, save?.settings?.profile),
    timeOfDay: save?.settings?.timeOfDay || 'night',
    realisticLighting: save?.settings?.realisticLighting === true,
    nextgenPreferences: save?.settings,
    onFrame: (frame) => tick(frame),
  });
  const weatherFx = createWeatherFx({ scene: engine.scene, profile: engine.profile });
  /**
   * Boot milestones. The overlay is painted by `world.html` before this module
   * runs, so every stage below is a thing the game genuinely finishes, in
   * order. Nothing here is a timer or a guessed percentage.
   */
  const loadingScreen = createLoadingScreen();
  let firstFrameSeen = false;
  loadingScreen.stage('scene');
  // The character pipeline is only worth having if the player's real model goes
  // through it. `playerCharacter` holds the validated rig, its expression driver
  // and its clip player for the licensed body; it stays null while the
  // procedural placeholder is on the street.
  let playerCharacter = null;

  let sceneInfo = null;
  let passengerRail = null;
  // Scene-local scenery clock is carried across Chester's two coordinate
  // frames in this running session; it is not an ordinary career save field.
  let walnutRailElapsed = 0;
  let railReboardDelay = 0;
  let radioDialog=null,radioSpeakers=[],radioRoads=[],radioTick=0;
  const worldRadio=createWorldRadio({getSave:()=>save,station:save?.settings?.worldRadioStation,
    onStation:id=>{
      const result=callbacks.onRadioStation?.(id);
      if(result?.ok&&result.save){save=result.save;hud.setSave(save);}
      return result?.ok;
    },
  });
  const foley=createWorldFoley((kind,options)=>audio.cue?.(kind,options));
  let mission = null;
  let run = null;
  let currentMissionId = null;
  let playerMesh = null;
  let playerFigure = null;
  let footShoulder = false, footCameraSide = 0, footBodyHidden = false;
  let playerFootStride = INITIAL_FOOT_STRIDE;
  let playerFigureToken = 0;
  let playerSeated = false;
  let furnitureSeat = null;
  let seatedChoices=null;
  let furnitureApproach=null;
  let pendingBuildFromSeat=null;
  const homeDetails=createHomeDetailEffects();
  const privateBathroom=createPrivateBathroomRoutine();
  const privateWashPose=createPrivateWashPose();
  // Independent temporary TV; never shares the living-room power, reward or held remote.
  const sisterTv=createHomeDetailEffects();
  const sampleHomeTvPad=createHomeTvPadDial();
  let familyTv = null;
  let familyTvManual = false;
  let familyFurnitureAttentionUntil = -Infinity;
  // Only unblocked, simulated free-roam time contributes to life needs.
  let needsActiveMinutes = 0;
  let needsSeatedMinutes = 0;
  let chesterHornPending=false,chesterHornAt=-Infinity;
  let arcadeKeyHorn=false,arcadeWasPadX=false,arcadeView=null,arcadeNotice='',arcadeNoticeUntil=-1;
  let arcadeRecover=save?.world?.openRoadPulls?.active?.id??null,arcadeRecoverAt=-1;
  let arcadeFreeRoam=false;
  const arcadePursuit=createArcadePursuit();
  function arcadeSignal({label,amount=.25}){
    arcadeNotice=label;arcadeNoticeUntil=elapsed+2.1;
    if(reducedMotion)return;
    try{
      const effect=connectedGamepad()?.vibrationActuator?.playEffect?.('dual-rumble',{
        duration:Math.round(95+amount*85),strongMagnitude:amount,weakMagnitude:amount*.56,
      });
      effect?.catch?.(()=>{});
    }catch{ /* optional hardware feature */ }
  }
  function arcadeWallet(action){
    const result=callbacks.onAdrenalineWallet?.(action);
    if(result?.ok&&result.save){save=result.save;hud.setSave(save);}
    return result;
  }
  const arcadeRace=createOpenRoadAdrenaline({wallet:arcadeWallet,signal:arcadeSignal});
  const arcadeStunts=createAdrenalineStunts(arcadeSignal);
  function releaseArcadeWorld(){
    arcadeRace.cancel();arcadeStunts.clear();
    arcadeView?.dispose();arcadeView=null;arcadeFreeRoam=false;arcadeKeyHorn=false;
    hud.setAdrenalineReadout?.(null);
  }
  function arcadeReadout(pull,chase){
    const title=pull?.phase==='countdown'?'Heads-up · '+pull.count:
      pull?.phase==='running'?pull.route.label+' · '+pull.gate+'/'+pull.route.gates.length:
      chase.tier?'HEAT '+chase.tier+(chase.active?' · PURSUIT':'') :
      pull?.offer?pull.route.label:'';
    let detail='';
    if(pull?.offer&&pull.phase==='staging')detail=pull.offer.canStake?
      (connectedGamepad()?'X or hold RT + LT':'H to race')+' · $25 game cash':'$25 game cash to race';
    else if(pull?.phase==='running')detail=pull.boost>0?'Nitro pad active':'Follow the flares';
    else if(chase.active)detail=chase.inUndertow?'Undertow':'Lose the chase';
    if(chase.active&&pull?.phase==='running')detail+=' · HEAT '+chase.tier;
    const notice=elapsed<arcadeNoticeUntil?arcadeNotice:'';
    hud.setAdrenalineReadout?.(title||notice?{title,detail,notice,heat:chase.tier}:null);
  }

  let furnitureBuild = null;
  let storefrontReturn = null;
  let chesterParkReturn = null;
  let chesterArchitectureReturn = null;
  let chesterKumlerReturn = null;
  let chesterParkRun = null;
  let streetballPanel = null;
  let sparring = null;
  let wardrobePanel = null;
  let openingDressHeld = false;
  let streetballLiveCourt = null;
  let chesterCourtFrame = null;
  let act2Director;
  let rolloutDirector = null;
  let musicRouteKey = '';
  let musicStreetRoute = null;
  let act2Gram;
  const rushDrivingCombo = createRushDrivingCombo();
  const streetActionReactions = createStreetActionReactions(event => sceneInfo?.blockPartyVignettes?.react?.(event) === true);
  let lastSpeedTrendAttempt = -Infinity;
  let act2Radio, cypherCrowd;
  let actionOpeningScene=null, actionOpeningArrival=false, actionOpeningBusy=false;
  const catalogPlayer = createCustomMusicPlayback({ isMuted: () => !!audio.muted || save?.settings?.sound === false });
  // Keep the owner's catalog priority, but claim it synchronously before
  // HTMLMediaElement.play() instead of waiting for the next speaker poll.
  const unlinkRadioCatalog = linkCatalogToWorldRadio(catalogPlayer, worldRadio);
  const stopOffFrequencyCatalog = worldRadio.subscribe(({id})=>{
    if (id !== DEFAULT_WORLD_RADIO_STATION) catalogPlayer.stop('car');
  });
  const catalogHud = hud.el?.querySelector?.('.w-hud-buttons');
  const catalogControls = catalogHud && makeCustomMusicControls({
    player: catalogPlayer,
    onPlay: source => !destroyed && !document.hidden && source === nearbyCatalogSource(),
  });
  let catalogSource = null;
  let catalogSave = null;
  if (catalogControls) {
    catalogControls.root.hidden = true;
    catalogHud.append(catalogControls.root);
  }
  function catalogTracksFor(source) {
    return ['car', 'station', 'stream', 'stage'].includes(source)
      ? CUSTOM_MUSIC_TRACKS.filter(track => customMusicTrackReleased(save, track.id))
      : CUSTOM_MUSIC_TRACKS;
  }
  function nearbyCatalogSource() {
    if (!player || !sceneInfo || photoMode || furnitureBuild || streetballPanel || wardrobePanel ||
        cultureOpen() || radioDialog || hud.paused || hud.phoneOpen || hud.dialogueOpen || cinematicPlayer?.active ||
        sequencerOpen || studioConsoleOpen || recordingOpen || crownShow || circuitShow ||
        stadiumDirector || completed || seatEntry || seatExit) return null;
    if (mode === 'vehicle') return worldRadio.snapshot().id === DEFAULT_WORLD_RADIO_STATION ? 'car' : null;
    if (mode !== 'foot') return null;
    const venue = sceneInfo.venue;
    if ((venue?.id === 'studio-808' && distance(player, venue.activity) <= venue.activity.radius) ||
        (['scene-studio',CHESTER_ARCH_STUDIO].includes(currentSceneId) && sceneInfo.console && distance(player, sceneInfo.console) <= sceneInfo.console.radius)) {
      return 'studio';
    }
    if ((venue?.activity && ['set', 'perform', 'residency'].includes(venue.activity.id) &&
        distance(player, venue.activity) <= venue.activity.radius) ||
        (currentSceneId === HUB_SCENE && distance(player, TOUR_SPOTS.stage) <= 3)) return 'stage';
    if (onChesterLot()) {
      const localZ = familyLocalZ(player.z);
      const room = homeRoomAt(player.x, localZ);
      if (room?.id === 'living' && Math.hypot(player.x - FAMILY_BOOMBOX.x, localZ - FAMILY_BOOMBOX.z) <= FAMILY_BOOMBOX.radius) {
        return 'boombox';
      }
    }
    return null;
  }
  function syncCatalogPlayback() {
    if ((audio.muted || save?.settings?.sound === false || document.hidden) &&
        ['playing', 'loading'].includes(catalogPlayer.state.state)) catalogPlayer.stop();
    const source = nearbyCatalogSource();
    if (source === catalogSource && catalogSave === save) return;
    catalogSource = source;
    catalogSave = save;
    catalogControls?.setSource(source, source ? catalogTracksFor(source) : []);
  }
  let streetballActiveSeconds = 0;
  const livePickup = createLivePickup();
  const familyMeal = createFamilyMealVisual();
  const seatedTvRemote=createSeatedTvRemote();
  const tvCaptionVoice=createTvCaptionVoice();
  const kitchenReach = createLiveKitchenReach();
  let kitchenRun=null,kitchenProps=null,kitchenRoom=null,kitchenSeat=null,kitchenPath=null,kitchenLastProps=null;
  let kitchenPaintedMeal=false,kitchenSettle=null,kitchenTravelSeconds=0;
  let manualFridge=null;
  const kitchenActive=()=>!!kitchenRun&&kitchenRun.phase!=='done'&&kitchenRun.phase!=='cancelled';
  // An optional in-world pop-up has its own transient clock. The save writer
  // is reached only for a physically completed challenge.
  const liveEventDirector=createLiveCityDirector({
    onJump:()=>{
      // One opt-in, low open-air hop for this camera take. The ordinary
      // capsule solver owns gravity and landing; there is no path or teleport.
      if(!footState.grounded||mode!=='foot')return false;
      footState={...footState,grounded:false,vy:3.5};
      return true;
    },
    onSettle:proof=>{
      const result=callbacks.onLiveCityEvent?.(proof);
      if(result?.ok&&result.save&&result.save!==save) {
        save=result.save;
        hud.setSave(save);
        syncPhone();
      }
      return result;
    },
    onNotice:({text})=>hud.showToast(text,4),
    onCue:(kind,index)=>{
      if(audio.muted||save.settings?.sound===false)return;
      const frequency=kind==='beat'?(index===0?660:550):kind==='finish'?760:kind==='offer'?390:500;
      audio.blip?.(frequency,.065,'sine',kind==='beat'?.05:.035);
    },
  });
  const liveEventBeacon=createLiveEventBeacon();
  const liveEventPanel=createLiveEventOverlay(hud.overlayRoot,action=>{
    if(liveEventDirector.act(action,liveEventContext())) {
      if(action==='accept')engine.renderer.domElement.focus?.();
    }
  });
  const liveEventScreen=new THREE.Vector3();
  let liveEventView=null, liveEventPadBack=false;
  const padBack=()=>Boolean(connectedGamepad()?.buttons?.[PAD.B]?.pressed);
  const hideLiveEvent=()=>{
    liveEventView=null;
    liveEventPadBack=padBack();
    liveEventPanel.update(null);
    liveEventBeacon.hide();
  };
  // Optional Chester loop; neither GPS arrival nor a Phone tap completes a
  // stage. Keep the short live challenges separate from committed checkpoints.
  let chesterRouteCache={}, chesterRouteSceneView=null, chesterRouteLastFoot=null;
  const chesterRoutePlayer=createChesterCareerRoutePlayer({
    onCommit:proof=>{
      const tracked=navTarget?.id?.startsWith('chester-career:')===true;
      const result=callbacks.onChesterCareerStep?.(proof,{sceneId:currentSceneId,stateParkTrail:sceneInfo?.stateParkTrail});
      if(result?.ok&&result.save&&result.save!==save) {
        save=result.save;
        hud.setSave(save);
        if(tracked) {
          navTarget=null;
          const next=readChesterRoute().current;
          if(next?.point&&next.id!=='state-park-trail')setChesterRoutePin(next.id,next.point);
        }
        syncPhone();drawMap();
      }
      return result;
    },
    onCue:(kind,index)=>{
      if(audio.muted||save.settings?.sound===false)return;
      audio.blip?.(kind==='beat'?(index===0?640:510):kind==='done'?780:440,.065,'sine',.04);
    },
    onNotice:line=>hud.showToast(line,4),
  });
  const chesterRouteVisual=makeChesterRouteVisual();
  const chesterRoutePanel=makeChesterRoutePanel(hud.overlayRoot,()=>{
    if(chesterRoutePlayer.use(chesterRouteContext()))engine.renderer.domElement.focus?.();
  });
  function hideChesterRoute({clear=false}={}) {
    chesterRouteSceneView=null;chesterRouteLastFoot=null;
    chesterRoutePanel.render(null);chesterRouteVisual.hide();
    if(clear)chesterRoutePlayer.clear();
  }
  let pendingFamilyMeal = false;
  let familySupper = null;
  let pendingRestaurantMeal = null;
  const indoorSeating=createIndoorSeatingController();
  const freePlayerSeat=chair=>!indoorSeating.isReserved(chair.id);
  const systemItemMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reduceItemMotion = () => !!(save?.settings?.reducedMotion || systemItemMotion?.matches);
  let furnitureMotion = null;
  let furnitureGhost = null;
  let furnitureView = null;
  const furnitureRay = new THREE.Raycaster();
  const furnitureNdc = new THREE.Vector2();
  function clearFurnitureGhost(){
    if(!furnitureGhost)return;
    furnitureMotion?.forget(furnitureGhost.node);
    furnitureGhost.node.removeFromParent();
    engine.disposeScene(furnitureGhost.node);
    furnitureGhost=null;
  }
  let furnitureRig = null;
  let playerSeatId = 'driver';
  let playerAvatar = save?.profile?.avatar || {};
  let playerIdentity = resolvePlayerIdentity(playerAvatar);
  let playerIdentityStatus = approvedOnly ? 'loading' : 'procedural';
  let playerIdentityError = null;
  let player = { x: 0, y: 0, z: 0, heading: 0, speed: 0 };
  // The walker's vertical state. `player` stays the flat XZ transform every other
  // system reads; the capsule owns the height above the surface under it, so a
  // kerb is a step, a forecourt is a step, and a gap is a fall.
  let footState = { x: 0, y: 0, z: 0, vy: 0, grounded: true };
  let footSurfaces = buildSurfaceIndex([]);
  let footLastTick = null;
  // Wildlife encounters are proximity checks, not collision: four times a second
  // is enough for the session to tell the adventure layer who you walked past.
  let wildTickAccumulator = 0;
  // Interior door leaves. Their hinge/width travel with the scene; the session
  // owns the open amount so collision and the visual leaf cannot disagree.
  let interiorDoors = [];
  // The production gate's report for the scene currently attached. Every scene,
  // including ones whose builders need a DOM, is audited on entry.
  let sceneGate = null;
  // Rolling frame times for the QC supervisor. Milliseconds, because that is the
  // unit an acceptance budget is written in.
  const frameSamples = [];
  // The personal car, never a freight vehicle by default: the van is a fleet
  // vehicle or a mission loan. Old saves keep whatever they had selected.
  const proTanks=new Map();
  let livePro=null;
  let activeVehicleType = isVehicleType(activeVehicleId(save))
    ? activeVehicleId(save)
    : VEHICLE_TYPES.FAMILY_SEDAN;
  let vanMesh = null;
  // An authored airport fleet vehicle is not the player's selected garage car.
  let freightLoan=false; // Temporary story fleet vehicle (freight or Chapter 5 street job).
  // The Credit keeps its uncommitted side local until the authored review and confirmed credit.
  let producerSide=null;
  let vanState = createVehicleState();
  // The journey is the chain of scenes a drive passes through. It survives a
  // scene load, so the corridor knows whether it is going to Charlotte or home.
  let journey = createJourney('charlotte');
  let pinnedJourney = null; // selects guidance; never changes the physical driveway gate
  let crewMeetPanel=null;
  function closeCrewMeet(){crewMeetPanel?.close?.();crewMeetPanel=null;}
  function crewMeetObjective(){
    const meet=sceneInfo?.crewMeet;
    const spot=meet?.spot;
    if(!spot||crewMeetPanel||mode!=='foot'||currentMissionId||furnitureSeat||
        !proDriveIsFree()||distance(player,spot)>spot.radius)return false;
    if(!crewMeetOpen(cityHour)){setPrompt(spot.label+' · Opens at 8 PM');return true;}
    setPrompt('Press E · '+spot.label+' · Night Meet');
    if(!interactPressed)return true;
    interactPressed=false;clearCultureInput();
    const boundScene=sceneInfo;
    crewMeetPanel=openCrewMeetPanel({spot,getSave:()=>save,protectedRide:activeVehicleType,
      mobile:engine.settings.mobile===true||engine.profile==='mobile-low',reduced:reducedMotion,
      canStage:()=>!destroyed&&sceneInfo===boundScene&&mode==='foot'&&!currentMissionId&&
        proDriveIsFree()&&crewMeetOpen(cityHour)&&distance(player,spot)<=spot.radius,
      onRaceView:active=>engine.suspendScene?.(active),
      onClose:()=>{
        crewMeetPanel=null;engine.suspendScene?.(false);clearCultureInput();
        if(!destroyed)engine.renderer.domElement.focus?.();
      },
      onSettle:run=>{
        const result=callbacks.onCrewMeetSettle?.(run);
        if(result?.ok&&result.save){save=result.save;hud.setSave(save);syncPhone();}
        return result;
      },
    });
    return true;
  }
  let chesterRace = null;
  let chesterRaceResult = null;
  let chesterRaceView = null;
  let pinnedOpeningVenue = null; // transient first-gig marker beyond the Meridian road leg
  let pinnedValetSite = null; // last-mile garage waypoint after a regional route
  let pinnedMapVenue = null; // explicit venue selected on the world map
  let familyWelcomeShown = false;
  let guidance = null;
  const regionalPreloader = createRegionalPreloader();
  let arrivalCommitted = false;
  let vanDistance = 0;
  let collisionCooldown = 0;
  // TGG RIDE: the live fare, the seconds it has been running and the hard hits
  // it has taken. The world observes all three; the phone only opens the ride.
  let transportRideTick = 0;
  let transportRideElapsed = 0;
  let transportRideCollisions = 0;
  let pendingFareSettlement = null;
  // The person who accepted the fare, on foot: waiting at the pick-up, walking
  // to the car, seated, then walking into the destination. The walk state is the
  // authority; the figure is only how it is drawn.
  let crewGuest=null;
  let crewGuestKey=null;
  let ridePassenger = null;
  let ridePassengerFigure = null;
  let driveWarningShown = false;
  let npcs = [];
  let mode = 'foot';
  // The player's ground facing on foot. Steering keys and scene changes write
  // it; the movement vector never does, so a held key cannot spiral the yaw.
  let footYaw = 0;
  let touchFootFacing = false;
  let orbitYaw = 0;
  let orbitPitch = 0.22;
  let cameraDistance = 5.4;
  // QA-only camera pose. Roof plant sits 10–45 m above the street and the walk
  // camera clamps at 9 m, so a roof cannot be inspected as pixels without an
  // explicit pose. Cleared by teleport and by `debugObserve()`.
  let observePose = null;
  let cameraPosition = new THREE.Vector3(0, 4, 8);
  let cameraTarget = new THREE.Vector3(0, 1.2, 0);
  let vehicleCamera = 'chase';
  let streetRevealStarted = null;
  let streetRevealWeight = 0;
  let drivingViewCameraRestore = null;
  let cameraTransition = 1;
  // Lens target for the eased field of view. Null until the first frame decides
  // one, so a camera that has never been driven keeps its constructed value.
  let cameraFovTarget = null;
  let cameraCollision = null;
  let cameraFovOverride = null;
  let drivingAnimator = null;
  let occupantFit = null;
  let driverMachine = null;
  let seatEntry = null;
  let seatExit = null;
  // Reused every frame: the cluster reads simulation fields, not a new object.
  const instrumentState = { speed: 0, fuel: 0, brake: 0, direction: 'N', engine: 'off' };
  const driverInput = { seated: false, entering: false, exiting: false, speed: 0, throttle: 0, brake: 0, steer: 0, delta: 0 };
  let cameraFallbackToastShown = false;
  let garageMountedCamera = null;
  // Cinematic playback and photo mode own the camera without replacing the
  // session: when they end, the normal follow rig resumes exactly where it was.
  let cinematicPlayer = null;
  let cinematicFrame = null;
  let cinematicShotKey = null;
  let cinematicRestore = null;
  let sleepingRig = null;
  let cinematicTravelRestore = null;
  let cinematicTravelClock = 0;
  let cinematicSpeakerName = null;
  let cinematicExpressions = new Map();
  let cinematicEndCallback = null;
  let liveDialogue = null;
  const liveDialogueHead = new THREE.Vector3();
  let sceneChangeListener = null;
  let photoMode = false;
  let photoPose = null;
  let photoRestorePose = null;
  const cinematicPosition = new THREE.Vector3();
  const cinematicTarget = new THREE.Vector3();
  // Reused every frame so the hand reach does not allocate two vectors at 60 Hz.
  const gripTargetLeft = new THREE.Vector3();
  const gripTargetRight = new THREE.Vector3();
  const gripTargets = [gripTargetLeft, gripTargetRight];
  const footTargetLeft = new THREE.Vector3();
  const footTargetRight = new THREE.Vector3();
  const footTargets = [footTargetLeft, footTargetRight];
  const passengerFootLeft = new THREE.Vector3();
  const passengerFootRight = new THREE.Vector3();
  const passengerFootTargets = [passengerFootLeft, passengerFootRight];
  const passengerHandLeft = new THREE.Vector3();
  const passengerHandRight = new THREE.Vector3();
  const passengerHandTargets = [passengerHandLeft, passengerHandRight];
  const kneePoleWorld = new THREE.Vector3();
  let keys = new Set();
  let elapsed = 0;
  let missionElapsed = 0;
  let holdProgress = 0;
  let cabinRide=null, cabinPadB=false, cabinQuoteCache=null;
  const cabinEye=new THREE.Vector3(), cabinTarget=new THREE.Vector3(), cabinHip=new THREE.Vector3();
  let interactPressed = false;
  let interactHeld = false;
  let keyInteractHeld = false;
  let touchInteractLatch = false;
  let padInteractLatch = false;
  let chesterShopPurchaseOpen = false;
  let chesterErrandWait = null;
  const vehiclePadExit = createVehiclePadExit();
  let livePad = null;
  let liveController = null;
  let gamepadXActFrame = false;
  let localBus = null;
  let localBusView = null;
  let localBusLook = 0;
  let localBusBackHeld = false;
  let localBusAnnouncement = '';
  let localBusOperatorPressed = false;
  let localBusDriveHeld = false;
  let expressRuntime = null;
  let expressBoardPressed = false;
  let southboundStandby = null;
  let dragging = false;
  let lastPointer = { x: 0, y: 0 };
  let sequencerOpen = false;
  let chesterRehearsalPanel = null;
  let studioConsoleOpen = false;
  let recordingOpen = false;
  let surrealVideoAbort = null;
  let stadiumDirector = null;
  let circuitShow = null;
  let uptownSet=null;
  let uptownOfferOpen=false;
  let plazaMelody=null;
  let crownShow = null;
  let crownShowMission = null;
  let crownShowRun = null;
  let crownShowElapsed = 0;
  let crownCueIndex = -1;
  let crownCueHit = false;
  let completed = false;

  function resetCircuitShow() {
    circuitShow = null;
  }

  function resetCrownShow() {
    crownShow = null;
    crownShowMission = null;
    crownShowRun = null;
    crownShowElapsed = 0;
    crownCueIndex = -1;
    crownCueHit = false;
  }
  let hudAccumulator = 0;
  let breathing = 0;
  let lastPrompt = '';
  let promptWrites = 0;
  let introShown = false;
  let beatDialogueShown = new Set();
  let cargoDialogueShown = false;
  let studioDialogueShown = false;
  let districtDialogueShown = false;
  let payDialogueShown = false;
  let traffic = null;
  let currentSceneId = null;
  let outside = null;
  let navTarget = null;
  let pendingWorldMission = null;
  let routedScene = null;
  let nextAlbumsOverlay=null;
  let darkDaysOverlay=null, darkDaysDrive=null, darkDaysTunnel=null, darkDaysHits=0;
  let trafficHits = 0;
  let touchingCar = false;
  let lastTrafficHit = -Infinity;
  let violations = 0;
  let lastViolation = -Infinity;
  let junctionInside = new Set();
  // The clock is seeded from the save once, here, and then only moves forward.
  // Reseeding it on every scene load used to rewind the hour to the last save
  // point whenever the player walked through a door, and the opportunity board
  // then rolled for the night that had already ended.
  let cityHour = ((Number(save?.world?.hour ?? 23) % 24) + 24) % 24;
  let cityDay = Number(save?.world?.day ?? 1) || 1;
  let localCityCalls=false;
  let districtCast = null;

  /**
   * The budget's actor and mixer counts, read from the systems that drive them
   * (the player figure, the district cast, the traffic crowd and the scene's NPC
   * hosts) instead of estimated from the scene graph.
   */
  const nearHumanReservation=createNearHumanReservation();
  const budgetCounts = () => ({
    mixers:
      (playerFigure?.mixer ? 1 : 0) +
      (districtCast?.mixers || 0) + nearHumanReservation.snapshot().mixers +
      npcs.filter((npc) => npc.mixer).length,
    actors:
      (playerFigure ? 1 : 0) +
      (districtCast?.loaded || 0) +
      (traffic?.count?.peds || 0) + (nearHumanReservation.snapshot().owner===ROWAN_ID?0:nearHumanReservation.snapshot().actors) +
      npcs.length,
  });
  let studioShowcase = null;
  // Delivered assets mounted for inspection only: one container per asset id,
  // never part of a mission, never written to a save, and disposed like the
  // showcase on a scene change. The history of what was imported lives in its
  // own storage key, not in a career save.
  const stagingAssets = new Map();
  const assetHistory = createAssetHistory();
  /** Packages published from the Builder; served from memory, stored durably. */
  let worldDelivery = emptyDelivery();
  const deliveryStore = createDeliveryStore();
  /** Placements are world/build state in their own key, never in a career save. */
  let placementState = readPlacementState(globalThis.localStorage?.getItem(PLACEMENT_KEY) ?? null).state;
  /** placement id → mounted staging handle */
  const placedAssets = new Map();
  /** placement id → world-space solid, derived from the mount, never saved */
  const placedColliders = new Map();
  let deliveryNote = null;
  // Assets the player already delivered come back with the world, not with a
  // career: start the restore now, before the first frame asks for the scene.
  setTimeout(() => {
    restoreWorldLibrary().catch((error) => console.warn('[TGG World] world asset restore', error));
  }, 0);
  let weather = weatherAt({ day: cityDay, hour: cityHour, seed: save?.world?.weatherSeed ?? 0 });
  let weatherFxEnabled = save?.settings?.weatherFx !== false;
  let listeningRoom = null;
  // Hysteresis state for the rain overlay: it goes off above one frame time
  // and only comes back well below it, so a phone near the line does not
  // flicker the whole screen pass on and off.
  let weatherOverlayVisible = true;
  let roadMaterials = [];
  let lightingAccumulator = 0;
  let discovered = new Set();
  const ambientTalkAt = new Map();
  let tutorialStage = 0;
  let destroyed = false;
  const clock = new THREE.Clock();
  const reducedMotion = !!save?.settings?.reducedMotion;
  const handlers = [];

  function listen(target, event, fn, options) {
    target.addEventListener(event, fn, options);
    handlers.push([target, event, fn, options]);
  }

  function unbind() {
    handlers.forEach(([target, event, fn, options]) => target.removeEventListener(event, fn, options));
    handlers.length = 0;
  }

  function isTyping(target) {
    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName) || target?.isContentEditable;
  }

  listen(document, 'visibilitychange', () => {
    if (!document.hidden) return;
    worldRadio.setMix({paused:true});
    catalogPlayer.stop();
  });

  // ---------------------------------------------------------------- scene ---

  function clearScene({ keepWalkingRig = false } = {}) {
    const walnutElapsed=sceneInfo?.walnutRailroad?.snapshot?.().elapsedSeconds;
    if(Number.isFinite(walnutElapsed))walnutRailElapsed=walnutElapsed;
    releasePassengerRail();
    releaseSouthboundStandby();
    releaseExpressRuntime();
    clearCabinRide();
    actionOpeningScene=null;
    releaseChesterRace();
    releaseLocalBus();
    sceneInfo?.carWash?.releasePaint?.();
    chesterParkRun=null;
    streetActionReactions.enter(null);
    closeSparring();
    clearCrewGuest();
    worldRadio.setMix({zone:'outside'});
    catalogPlayer.stop();
    catalogSource = null;
    catalogSave = null;
    catalogControls?.setSource(null);
    musicStreetRoute = null;
    closeNextAlbums();
    closeDarkDays();
    darkDaysTunnel?.dispose();
    darkDaysTunnel=null;
    if(darkDaysDrive?.status==='running')darkDaysDrive=null;
    if(kitchenActive())stopKitchenCooking("Left the kitchen");
    sceneInfo?.home?.familyLaundry?.reset();
    manualFridge?.dispose();manualFridge=null;
    homeDetails.reset();sisterTv.reset();privateBathroom.reset();privateWashPose.restore();
    seatedTvRemote.release();tvCaptionVoice.stop();
    hud.setHomeTvRemote?.(null);
    radioDialog?.close?.();
    radioSpeakers=[];radioRoads=[];foley.reset();
    familyMeal.stop();
    familySupper=null;
    pendingFamilyMeal=false;
    pendingRestaurantMeal=null;
    livePickup.cancel();
    indoorSeating.reset();
    furnitureApproach=null;
    pendingBuildFromSeat=null;
    clearFurnitureGhost();
    furnitureBuild?.close();
    furnitureBuild = null;
    navTarget = null;
    resetCrownShow();
    resetCircuitShow();
    districtCast?.dispose?.();
    districtCast = null;
    ridePassengerFigure?.dispose?.();
    ridePassengerFigure = null;
    ridePassenger = null;
    [...stagingAssets.values()].forEach((handle) => handle.dispose?.());
    stagingAssets.clear();
    studioShowcase?.dispose?.();
    studioShowcase = null;
    if (traffic) {
      traffic.dispose();
      traffic = null;
    }
    if (sceneInfo?.root) {
      for (const geo of sceneInfo.geoPlaces || [sceneInfo.geo]) geo?.dispose?.();
      sceneInfo.nextgenDressing?.setState({ enabled:false });
      engine.setNextgenScene?.();
      sceneInfo.chesterSocial?.dispose?.();
      releaseArcadeWorld();
      // Release shared-source character clones before generic scene disposal.
      nearHumanReservation.clear();
      sceneInfo.downtownShoppers?.dispose?.();
      sceneInfo.parkJoggerDetail?.dispose?.();
      engine.scene.remove(sceneInfo.root);
      engine.disposeScene(sceneInfo.root);
    }
    sceneInfo = null;
    npcs.forEach(disposeNpc);
    npcs = [];
    // The van is attached to the scene root, not to sceneInfo.root. Detach the
    // player first (it may be a child of the van while driving), then remove and
    // dispose the van itself or the old vehicle survives every scene swap.
    if (!keepWalkingRig) releasePlayerMesh();
    if (vanMesh) {
      vanMesh.parent?.remove(vanMesh);
      engine.disposeScene(vanMesh);
    }
    vanMesh = null;
    vehicleCamera = 'chase';
    cameraTransition = 0;
    cameraCollision = null;
    garageMountedCamera = null;
    streetRevealStarted = null;
    streetRevealWeight = 0;
    applyCameraFov(null);
    // clearScene has no frame delta (it runs from loadScene and from teardown),
    // so settle the lens here instead of reaching for a variable that only
    // exists inside the frame loop.
    easeCameraFov(1, true);
    applyCameraNear();
    hud.setVehicleCamera?.({ active: false, mode: 'chase', label: 'Chase', short: 'CHASE' });
  }

  /** Remove the player's current body without touching shared authored assets. */
  function releasePlayerMesh() {
    clearFurnitureSeat();
    playerFigureToken += 1;
    playerSeated = false;
    drivingAnimator?.reset();
    drivingAnimator = null;
    driverMachine = null;
    seatEntry = null;
    seatExit = null;
    if (playerFigure) {
      // An authored clone shares geometry and materials with its cached
      // resource, so it is removed, never disposed.
      playerFigure.lod.parent?.remove(playerFigure.lod);
      playerFigure.dispose?.();
    } else if (playerMesh) {
      playerMesh.parent?.remove(playerMesh);
      engine.disposeScene(playerMesh);
    }
    playerFigure = null;
    playerMesh = null;
  }

  function applyFigureLook(figure,config,{seated=false}={}){
    return applyAuthoredBodySculpt(figure,config,{seated});
  }

  /** The active vehicle definition, read from the mesh so a scene swap cannot
   * leave the session using the previous vehicle's dimensions or cameras. */
  function currentVehicleConfig() {
    return vehicleConfig(vanMesh?.userData?.vehicleId || activeVehicleType);
  }

  function currentDriverSeat() {
    return vanMesh?.userData?.driverSeat || driverSeatFor(activeVehicleType);
  }

  /** Resolve a configured seat by id, or null for an unknown id. */
  function seatFor(id) {
    const seats = currentVehicleConfig().seats || [];
    return seats.find((seat) => seat.id === id) || null;
  }

  /** The seat the player is in, with the driver as the safe fallback. */
  function currentSeat() {
    return seatFor(playerSeatId) || seatFor('driver') || currentDriverSeat();
  }

  function seatSide(seat) {
    return Number(seat?.x) < 0 ? -1 : 1;
  }

  /**
   * The body root's seated height. The vehicle owns the fit: the sedan drops
   * the whole body to clear its low roof, while the tall van keeps the authored
   * 2.4 height. Seat.y remains the seat's logical anchor for doors, cameras and
   * exits; only the body transform moves.
   */
  function seatedBodyY(seat) {
    const fit = currentVehicleConfig().seatFit;
    if (!fit) return Number(seat?.y ?? 0);
    // The licensed rig has a fitted low-seat posture; the procedural fallback
    // is taller in the seat and keeps the earlier root drop under the roof.
    const fitted = playerFigure ? fit.bodyY : (fit.proceduralBodyY ?? fit.bodyY);
    return Number(seat?.y ?? 0) + (Number(fitted) || 0);
  }

  /** The knee pole is vehicle-local; the solvers work in world space. */
  function seatKneePole(fit = currentVehicleConfig().seatFit) {
    const pole = fit?.kneePole;
    if (!pole) return null;
    kneePoleWorld.set(Number(pole.x) || 0, Number(pole.y) || 0, Number(pole.z) || 0);
    if (vanMesh) kneePoleWorld.applyQuaternion(vanMesh.quaternion);
    return kneePoleWorld;
  }

  /** Passenger feet land on the footwell at the seat-local fit points. */
  function passengerFootTargetsFor(seat, fit) {
    const spec = fit?.feet?.[seat?.id];
    if (!spec || !vanMesh) return null;
    const side = Math.abs(Number(spec.side) || 0.12);
    const forward = Number(spec.forward) || 0;
    const lift = Number(spec.lift) || 0;
    passengerFootLeft.set(Number(seat.x) - side, lift, Number(seat.z) + forward);
    passengerFootRight.set(Number(seat.x) + side, lift, Number(seat.z) + forward);
    passengerFootLeft.applyMatrix4(vanMesh.matrixWorld);
    passengerFootRight.applyMatrix4(vanMesh.matrixWorld);
    return passengerFootTargets;
  }

  /** Passenger hands rest on the thighs, clear of the bench and floor. */
  function passengerHandTargetsFor(seat, fit) {
    const spec = fit?.hands?.[seat?.id];
    if (!spec || !vanMesh) return null;
    const side = Math.abs(Number(spec.side) || 0.17);
    const forward = Number(spec.forward) || 0;
    const lift = Number(spec.lift) || 0;
    passengerHandLeft.set(Number(seat.x) - side, lift, Number(seat.z) + forward);
    passengerHandRight.set(Number(seat.x) + side, lift, Number(seat.z) + forward);
    passengerHandLeft.applyMatrix4(vanMesh.matrixWorld);
    passengerHandRight.applyMatrix4(vanMesh.matrixWorld);
    return passengerHandTargets;
  }

  /**
   * Pick the seat nearest the player's standing position in vehicle space.
   * Walking to a rear door offers the rear seat, walking to the passenger side
   * offers that seat, and the driver's door stays the common default. This adds
   * no key or button: the existing ACT/E prompt selects the seat, so touch and
   * keyboard use exactly the same path.
   */
  function nearestEntrySeat() {
    const seats = currentVehicleConfig().seats || [];
    if (!seats.length) return null;
    if (!vanState) return seats[0];
    const heading = Number(vanState.heading) || 0;
    const dx = player.x - vanState.x;
    const dz = player.z - vanState.z;
    const localX = dx * Math.cos(heading) - dz * Math.sin(heading);
    const localZ = dx * Math.sin(heading) + dz * Math.cos(heading);
    let best = seats[0];
    let bestDistance = Infinity;
    seats.forEach((seat) => {
      // A small driver bias keeps a walk-up on the centre line a drive rather
      // than a passenger entry.
      const bias = seat.id === 'driver' ? 0.12 : 0;
      const score = Math.hypot(localX - seat.x, localZ - seat.z) + bias;
      if (score < bestDistance) {
        best = seat;
        bestDistance = score;
      }
    });
    return best;
  }

  /**
   * Put the player body in the driver's seat. The vehicle is the parent, so the
   * seat follows every turn and every metre driven without a second transform.
   * The licensed rig plays its generated sit clip; the procedural fallback bends
   * its simple hip/knee pivots so it does not stand through the roof.
   */
  function seatPlayerInVan(seatId = 'driver') {
    if (!playerMesh || !vanMesh) return false;
    const seat = seatFor(seatId) || seatFor('driver') || currentDriverSeat();
    const fitY = seatedBodyY(seat);
    playerSeatId = seat.id || 'driver';
    vanMesh.add(playerMesh);
    playerMesh.position.set(seat.x, fitY, seat.z);
    playerMesh.rotation.set(0, 0, 0);
    occupantFit?.reset();
    occupantFit = null;
    if(playerFigure)applyFigureLook(playerFigure,playerAvatar,{seated:true});
    playerFigure?.setOpeningDetail?.(!engine.settings.mobile, false);
    playerSeated = true;
    // Only the driver gets the driving layer and the state machine. A rear
    // passenger keeps the authored sit clip and never solves for the rim.
    driverMachine = playerSeatId === 'driver' ? createDriverStateMachine() : null;
    if (playerFigure) {
      if (playerFigure.role !== 'sit') playerFigure.setRole('sit', { fade: 0.18 });
      playerFigure.mixer.update(0);
      const fit = currentVehicleConfig().seatFit;
      occupantFit = fit
        ? createOccupantFit({ figure: playerFigure, seatFit: fit, seatId: playerSeatId })
        : null;
      // The body pose is captured by the driving animator below. Legs are not
      // solved here: the driver's feet solve to pedals in the animator, and a
      // passenger's feet solve on the first seated frame once the car matrix is
      // live. Applying the torso first means the arm reach starts from it.
      occupantFit?.applyPose({ weight: 1, legWeight: 0 });
      drivingAnimator?.reset();
      drivingAnimator = playerSeatId === 'driver'
        ? createDrivingAnimator({ figure: playerFigure })
        : null;
      return true;
    }
    occupantFit?.reset();
    occupantFit = null;
    // The procedural fallback has no authored seated clip, so bend its simple
    // hip/knee pivots. It still sits in the same seat instead of standing
    // through the roof while the licensed asset loads or if loading fails.
    const rig = playerMesh.userData?.rig;
    rig?.legs?.forEach((leg) => { leg.rotation.x = -Math.PI / 2; });
    rig?.knees?.forEach((knee) => { knee.rotation.x = Math.PI / 2; });
    if (playerSeatId !== 'driver') {
      // A passenger has no driving animator: settle into the seated pose so
      // the arms rest instead of hanging straight down beside the seat.
      animateAvatar(playerMesh, { speed: 0, time: elapsed, pose: 'sit', poseWeight: 1 });
    }
    drivingAnimator?.reset();
    drivingAnimator = playerSeatId === 'driver' ? createDrivingAnimator({ mesh: playerMesh }) : null;
    return true;
  }

  /** Detach the body from the van and put it back on the street. */
  function standPlayer() {
    if (!playerMesh) return false;
    playerSeatId = 'driver';
    drivingAnimator?.reset();
    drivingAnimator = null;
    occupantFit?.reset();
    occupantFit = null;
    driverMachine = null;
    seatEntry = null;
    seatExit = null;
    playerSeated = false;
    if(playerFigure)applyFigureLook(playerFigure,playerAvatar);
    playerFigure?.setOpeningDetail?.(!engine.settings.mobile, !engine.settings.mobile && openingPlayerSculpt(currentSceneId));
    engine.scene.add(playerMesh);
    playerMesh.position.set(player.x, 0, player.z);
    playerMesh.rotation.set(0, player.heading, 0);
    if (playerFigure) {
      if (playerFigure.role !== 'idle') playerFigure.setRole('idle', { fade: 0.18 });
      playerFigure.mixer.update(0);
    } else {
      const rig = playerMesh.userData?.rig;
      rig?.legs?.forEach((leg) => { leg.rotation.x = 0; });
      rig?.knees?.forEach((knee) => { knee.rotation.x = 0; });
      rig?.arms?.forEach((arm) => { arm.rotation.set(0, 0, arm.rotation.z); });
      rig?.elbows?.forEach((elbow) => { elbow.rotation.x = 0; });
      if (rig?.root) rig.root.rotation.x = 0;
    }
    return true;
  }

  /** One small hero fill, so the face reads when the key light is behind. */
  function addFaceFill(mesh) {
    const faceFill = new THREE.PointLight(0xffe4c8, 1.2, 3.2, 2);
    faceFill.position.set(0, 1.42, -0.62);
    faceFill.name = 'player-face-fill';
    mesh.add(faceFill);
    return faceFill;
  }

  /**
   * Plant the player.
   *
   * The live browser player uses the approved Casual Man rig exclusively.
   * A non-rendering transform holds position while the licensed model loads.
   * Headless physics fixtures retain their old synthetic body for measurement.
   */
  function plantWalkingPlayer(point) {
    player = { x: point.x, y: Number.isFinite(point.y) ? point.y : 0, z: point.z, heading: point.heading, speed: 0 };
    footYaw = player.heading;
    footState = { x: player.x, y: player.y || 0, z: player.z, vy: 0, grounded: true };
    footShoulder = false;
    footCameraSide = 0;
    footBodyHidden = false;
    playerFootStride = INITIAL_FOOT_STRIDE;
    footLastTick = null;
  }

  // The compact rig and the seated body-fit own their original bind geometry.
  // Material detail is independent and can follow Jordan into any district.
  const openingPlayerSculpt = scene => mode !== 'vehicle' &&
    (scene === 'scene-family-home' || scene === 'scene-neighborhood');

  function spawnPlayer(config, start = null) {
    config = withStreetballGearAppearance(config || {}, save);
    plantWalkingPlayer(start || sceneInfo.spawn);
    playerFigure = null;
    playerSeated = false;
    playerFigureToken += 1;
    const token = playerFigureToken;
    playerIdentityError = null;
    playerAvatar = config || {};
    playerIdentity = approvedOnly ? resolvePlayableIdentity() : resolvePlayerIdentity(config);
    playerIdentityStatus = playerIdentity.kind === 'procedural' ? 'procedural' : 'loading';
    playerMesh = approvedOnly ? new THREE.Group() : buildStudioCharacter(config, { scale: 1, detail: engine.settings.mobile ? 'mobile' : 'hero' });
    playerMesh.traverse((node) => {
      if (node.isMesh) node.castShadow = !!engine.settings.shadows;
    });
    engine.scene.add(playerMesh);
    if (!approvedOnly) addFaceFill(playerMesh);
    playerMesh.position.set(player.x, player.y, player.z);
    playerMesh.rotation.y = player.heading;
    if (mode === 'vehicle') seatPlayerInVan();

    if (playerIdentity.kind === 'procedural') {
      loadingScreen.stage('player');
      return;
    }
    const request = approvedOnly
      ? loadPlayableFigure({ avatar: config, mobile: !!engine.settings.mobile })
      : loadIdentityFigure(playerIdentity, { role: 'idle', avatar: config, mobile: !!engine.settings.mobile });
    request.then((figure) => {
        if (destroyed || token !== playerFigureToken || playerFigure) {
          // A scene swap or a second avatar change superseded this load. Drop
          // the mixer now instead of leaving a detached clone alive.
          figure.dispose?.();
          return;
        }
        applyFigureLook(figure, config,{seated:mode==='vehicle'});
        figure.setOpeningDetail?.(!engine.settings.mobile, !engine.settings.mobile && openingPlayerSculpt(currentSceneId));
        figure.lod.traverse((node) => {
          if (node.isMesh) node.castShadow = !!engine.settings.shadows;
        });
        // Swap only after the identity is fully built, so there is never a
        // frame with no player in it.
        // Preserve the staged pose when the detailed identity arrives during a shot.
        const staged = cinematicRestore && cinematicPlayer?.active ? {
          position: playerMesh.position.clone(), quaternion: playerMesh.quaternion.clone(), visible: playerMesh.visible,
        } : null;
        clearFurnitureSeat();
        releaseSleepingRig();
        playerMesh.parent?.remove(playerMesh);
        engine.disposeScene(playerMesh);
        playerFigure = figure;
        playerMesh = figure.lod;
        addFaceFill(playerMesh);
        playerMesh.position.set(player.x, player.y, player.z);
        playerMesh.rotation.y = player.heading;
        if (staged) {
          playerMesh.position.copy(staged.position);
          playerMesh.quaternion.copy(staged.quaternion);
          playerMesh.visible = staged.visible;
        }
        engine.scene.add(playerMesh);
        playerIdentityStatus = 'licensed';
        // The authored rig goes through the character pipeline here: skeleton
        // and skin weights are validated on the model that is actually on the
        // street, and its distance LOD and expression driver are driven from
        // the game loop. A rig that fails validation is still displayed (the
        // identity layer already accepted it) but is recorded as unauthored, so
        // nothing downstream can describe it as production art.
        playerCharacter = registerAuthoredPlayer(playerMesh, figure);
        loadingScreen.stage('player');
        if (mode === 'vehicle') seatPlayerInVan();
      })
      .catch((error) => {
        if (destroyed || token !== playerFigureToken) return;
        playerIdentityStatus = approvedOnly ? 'unavailable' : 'fallback';
        playerIdentityError = error?.message || 'identity failed to load';
        if (approvedOnly) {
          const info = 'The 3D player could not load. Try again; your save is unchanged.';
          loadingScreen.fail(new Error(info), { onRetry: () => {
            if (destroyed || token !== playerFigureToken) return;
            const retrySpot = { ...player };
            releasePlayerMesh();
            spawnPlayer(config, retrySpot);
          } });
          if (firstFrameSeen) hud.showToast(info + ' Reopen the game tab to retry.', 8);
        } else console.warn('[TGG World] licensed identity unavailable in headless fixture', error);
      });
  }

  /**
   * Put a loaded authored rig through the character pipeline.
   *
   * The identity layer owns the mixer and its seated/standing clips, so this
   * deliberately does not advance clips from the same mixer a second time — it
   * validates the rig, records clip coverage, and drives the expression and LOD
   * controllers, which nothing else owns.
   */
  function registerAuthoredPlayer(node, figure) {
    const record = {
      isAuthored: false,
      bones: 0,
      path: 'procedural fallback',
      errors: [],
      warnings: [],
      clips: null,
      update: null,
    };
    try {
      const verdict = validateCharacter(node, { animations: figure?.animations || [] });
      record.isAuthored = !!verdict.ok;
      record.bones = verdict.stats?.boneCount || 0;
      record.errors = [...(verdict.errors || [])];
      record.warnings = [...(verdict.warnings || [])];
      record.path = describeCharacterPath({ isAuthored: record.isAuthored });
      const clips = createClipPlayer({ mixer: figure?.mixer || null, animations: figure?.animations || [] });
      record.clips = clips.stats?.() || null;
      const expressions = createExpressionDriver({ root: node });
      const lod = createLodController({ levels: [node], distances: [14, 34], hysteresis: 1.5 });
      record.expression = expressions.setExpression;
      record.update = (dt = 0, cameraDistance = 0) => {
        expressions.update(dt);
        lod.update(cameraDistance);
      };
    } catch (error) {
      record.errors.push(error?.message || String(error));
      record.path = 'procedural fallback';
    }
    return record;
  }

  /**
   * Read-only snapshot of the active vehicle's suspension and motion model.
   *
   * The QA surface and the debug console read this; nothing writes through it,
   * so telemetry can never move a vehicle. Numbers are clamped to finite values
   * because a paused or freshly spawned vehicle has no motion state yet.
   */
  function vehicleMotionSnapshot() {
    const state = vanMesh?.userData?.motionState;
    const read = state?.read?.();
    const n = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
    if (!read) {
      return {
        source: 'none',
        speed: 0,
        steer: 0,
        spin: 0,
        pitch: 0,
        roll: 0,
        heave: 0,
        acceleration: 0,
        wheelRadius: n(vanMesh?.userData?.motionRig?.wheelRadius),
      };
    }
    return {
      source: 'active',
      speed: n(read.speed),
      steer: n(read.steer),
      spin: n(read.spin),
      pitch: n(read.pitch),
      roll: n(read.roll),
      heave: n(read.heave),
      acceleration: n(read.acceleration ?? read.lastAccel),
      wheelRadius: n(vanMesh?.userData?.motionRig?.wheelRadius),
    };
  }

  /** Which character path is live, for QA and the release notes. */
  function characterSnapshot() {
    if (playerIdentityStatus === 'procedural') {
      return { path: 'procedural (identity is procedural)', isAuthored: false, status: playerIdentityStatus };
    }
    if (!playerCharacter) {
      return {
        path: playerIdentityStatus === 'loading' ? 'loading licensed identity' : approvedOnly ? 'licensed identity unavailable' : 'procedural fallback',
        isAuthored: false,
        status: playerIdentityStatus,
        error: playerIdentityError,
      };
    }
    return {
      path: playerCharacter.path,
      isAuthored: playerCharacter.isAuthored,
      status: playerIdentityStatus,
      bones: playerCharacter.bones,
      clips: playerCharacter.clips,
      wearables: playerFigure?.wearables || [],
      errors: playerCharacter.errors,
      warnings: playerCharacter.warnings,
    };
  }

  function makeNpc(data) {
    // Keep dialogue identity separate from the visual model source.
    const displayId=data.householdId||data.id;
    const character = data.character || characterById(displayId) || characterById(data.castId) || CHARACTERS[(displayId?.length || 0) % CHARACTERS.length] || CHARACTERS[0];
    const config = castAvatarConfig(character);
    const formal = config.outfit === 'suit';
    const castOutfit = character.pronouns === 'she/her'
      ? (formal ? 'female-suit' : 'female-punk')
      : (formal ? 'male-suit' : 'male-hoodie');
    const fallback = buildStudioCharacter({ ...config, castOutfit }, { scale: 0.98, detail: engine.settings.mobile ? 'mobile' : 'hero' });
    const visual = data.pilotNpc ? createPilotCastVisual({npc:data.pilotNpc,fallback,disposeFallback:figure=>engine.disposeScene(figure)})
      : sceneInfo?.home?.npcs?.some(actor=>actor.id===displayId)
      ? createHouseholdVisual(displayId, { fallback, mobile: !!engine.settings.mobile, disposeFallback: figure => engine.disposeScene(figure) })
      : displayId===ROWAN_ID&&sceneInfo?.connectedChester
      ? createChesterRowanVisual({fallback,config,reservation:nearHumanReservation,disposeFallback:figure=>engine.disposeScene(figure)}) : null;
    const mesh = visual?.root || fallback;
    mesh.userData.castCharacterId = character.id;
    const baseY=data.pilotNpc?data.position.y:0;
    mesh.position.set(data.position.x, baseY, data.position.z);
    mesh.rotation.y = data.heading || 0;
    engine.scene.add(mesh);
    return { data, mesh, character, baseY, visual };
  }

  function disposeNpc({ mesh, visual }) {
    if (visual) visual.dispose();
    else {
      mesh.removeFromParent();
      engine.disposeScene(mesh);
    }
  }

  /** The active mission, when it is booked into this room. */
  function bookedMission(venue = sceneInfo?.venue) {
    if (!venue || !isDay4Mission(currentMissionId)) return null;
    const def = day4Mission(currentMissionId);
    return def?.venueId === venue.id ? def : null;
  }

  /**
   * A story mission that stages this room books it too.
   *
   * The Neon Room closes at five; a midnight set told at nine in the morning
   * would have no host, no bills and nobody to answer to. The room's own host
   * stays on the floor for the mission rather than the mission's giver moving
   * in, so the person the player talks to is the person the room already has.
   */
  function stagedMission(venue = sceneInfo?.venue) {
    if (!venue) return null;
    const def = missionById(currentMissionId);
    return def?.implementation?.venue === venue.id ? def : null;
  }

  /**
   * The person hosting the room right now. A booked mission supplies its own
   * host, so the NPC at the host point and the dialogue share a name.
   */
  function roomHost(venue = sceneInfo?.venue) {
    if (!venue?.npc) return null;
    const def = bookedMission(venue);
    if (!def?.giverId || def.giverId === venue.npc.id) return venue.npc;
    const character = characterById(def.giverId);
    if (!character) return venue.npc;
    return { ...venue.npc, id: character.id, name: character.name.split(' ')[0], role: character.role };
  }

  function spawnNpcs() {
    // Venue hosts only work their opening hours; a booked mission host is an
    // appointment, so they are on the floor even when the doors are shut.
    const venue = sceneInfo.venue;
    const host = venue ? roomHost(venue) : null;
    const hostOnShift = !host || host.id !== venue.npc.id || isVenueOpen(venue, cityHour);
    npcs = (sceneInfo.npcs || [])
      .map((npc) => (host && npc.id === venue.npc.id ? host : npc))
      .filter((npc) => hostOnShift || npc.id !== host?.id)
      .map(makeNpc);
  }

  /** Keep the active host on the floor while the doors are open or a mission is booked. */
  function syncVenueHost() {
    const venue = sceneInfo?.venue;
    if (!venue) return;
    const host = roomHost(venue);
    if (!host) return;
    const open = isVenueOpen(venue, cityHour) || Boolean(bookedMission(venue)) || Boolean(stagedMission(venue));
    const current = npcs.find((npc) => npc.data.id === host.id);
    if (!open && current) {
      disposeNpc(current);
      npcs = npcs.filter((npc) => npc !== current);
      hud.showToast(`${venue.name} is closing. The floor empties out.`, 3);
    } else if (open && !current) {
      npcs = [...npcs, makeNpc(host)];
    }
  }

  function defaultFraming(sceneId) {
    const cinematic = engine.profile === 'pc';
    if (storefrontIdFromScene(sceneId)) return { distance: cinematic ? 2.9 : 2.5, pitch: 0.17, yaw: 0 };
    if (sceneId === 'scene-studio') return { distance: 5, pitch: 0.22, yaw: 0 };
    if (sceneId === 'scene-district') {
      return { distance: cinematic ? 7.4 : 5.8, pitch: cinematic ? 0.1 : 0.17, yaw: cinematic ? -0.16 : 0 };
    }
    if (sceneId === 'scene-family-home' || sceneId === 'scene-apartments') {
      // Indoors, so the boom is short and low: a street-length camera puts the
      // lens inside a wall and the room reads as a grey slab.
      return { distance: cinematic ? 2.9 : 2.5, pitch: 0.14, yaw: 0 };
    }
    if (sceneId === 'scene-neighborhood' || sceneId === 'scene-corridor') return { distance: cinematic ? 8.2 : 6.4, pitch: 0.12, yaw: -0.1 };
    if (sceneId === 'scene-wild-kingdom') return { distance: cinematic ? 6.8 : 5.4, pitch: 0.2, yaw: 0 };
    return { distance: cinematic ? 7.6 : 5.8, pitch: cinematic ? 0.08 : 0.16, yaw: cinematic ? 0.24 : 0 };
  }

  function updateNextgenScene() {
    const enabled = nextgenDesktop(engine.settings);
    const wetness = weatherFxEnabled ? weather?.wetness || 0 : 0;
    sceneInfo?.nextgenDressing?.setState({ enabled, wetness, hour:cityHour, camera:engine.camera });
    const source = sceneInfo?.nextgenReflectors;
    const reflectors = !enabled ? [] : typeof source === 'function' ? source(engine.camera) : source;
    const studio = ['scene-studio','scene-venue-studio-808'].includes(currentSceneId);
    const venue = sceneInfo?.venue?.id;
    const stage = ['the-crown','neon-room','afterline','violet-switch'].includes(venue) || currentSceneId === HUB_SCENE;
    const hint = studio ? 'studio' : stage ? 'stage' : mode === 'vehicle' || currentSceneId === 'scene-corridor' ? 'vehicle' : 'default';
    engine.setNextgenScene?.({ reflectors, wetness, indoor:studio, hint });
  }

  /** Wet asphalt is darker, smoother and more reflective. */
  function applyRoadWetness(wetness) {
    applyRoadPbr(roadMaterials, wetness);
  }

  /**
   * Resolve the forecast for the current city clock and push it to the sky,
   * roads and room tone. Called at load, every half-second of clock movement
   * and when the player changes time or graphics settings.
   */
  function refreshWeather({ announce = false } = {}) {
    const next = weatherAt({ day: cityDay, hour: cityHour, seed: save?.world?.weatherSeed ?? 0 });
    const previous = weather;
    weather = next;
    engine.applyWeather?.(next);
    applyRoadWetness(weatherFxEnabled ? next.wetness : 0);
    updateNextgenScene();
    const audioWeather = weatherFxEnabled ? next : { ...next, rain: 0 };
    const room = apartmentListeningRoom({
      save, sceneId: currentSceneId, mode, position: player, rooms: sceneInfo?.apartmentRooms, previous: listeningRoom,
    });
    if (room !== listeningRoom) {
      listeningRoom = room;
      audio.startAmbience?.({ sceneId: currentSceneId, roomId: room, venueId: sceneInfo?.venue?.id || null, weather: audioWeather });
    } else audio.setWeather?.(audioWeather);
    if (announce && previous?.id !== next.id) {
      hud.showToast(weatherNotice(next), 3.2);
    }
    return next;
  }

  function loadScene(sceneId, missionId, { fromChoice = null, freeRoam = false, intro = true, spawn = null, vehicleSpawn = null, checkpoint = null } = {}) {
    wardrobePanel?.close?.();
    chesterRehearsalPanel?.close();
    streetballPanel?.close();
    closeCulture();
    const porchCrossing = freeRoam && mode === 'foot' && (
      (currentSceneId === 'scene-neighborhood' && sceneId === 'scene-family-home') ||
      (currentSceneId === 'scene-family-home' && sceneId === 'scene-neighborhood'));
    // The licensed walking rig belongs to the session, not to either scene.
    // Keep it mounted so the browser never renders a porch handoff without Jordan.
    const keepWalkingRig = Boolean(porchCrossing && playerFigure && playerMesh &&
      playerMesh.parent === engine.scene && !furnitureSeat && !playerSeated && !seatEntry && !seatExit);
    if (porchCrossing) {
      keys.clear();
      dragging = false;
      observePose = null;
      engine.camera.clearViewOffset?.();
      interactPressed = false;
      setPrompt(null);
    }
    clearScene({ keepWalkingRig });
    producerSide=null;chapterBriefed.delete('m8-cut-the-side');chapterBriefed.delete('m9-cut-the-house');
    if(freightLoan){
      activeVehicleType=isVehicleType(activeVehicleId(save))?activeVehicleId(save):VEHICLE_TYPES.FAMILY_SEDAN;
      freightLoan=false;
    }
    freightLoan=!freeRoam&&((sceneId==='scene-airport'&&missionId===FREIGHT_MISSION_ID)||(sceneId==='scene-district'&&isChapterFiveStreetMission(missionId)));
    if(freightLoan)activeVehicleType=VEHICLE_TYPES.CARGO_VAN;
    frameSamples.length = 0;
    completed = false;
    holdProgress = 0;
    introShown = false;
    cargoDialogueShown = false;
    studioDialogueShown = false;
    districtDialogueShown = false;
    payDialogueShown = false;
    beatDialogueShown = new Set();
    discovered = new Set();
    trafficHits = 0;
    touchingCar = false;
    lastTrafficHit = -Infinity;
    violations = 0;
    lastViolation = -Infinity;
    junctionInside = new Set();
    tutorialStage = 0;
    vanDistance = 0;
    mode = 'foot';
    vehicleCamera = 'chase';
    cameraTransition = 0;
    cameraCollision = null;
    lightingAccumulator = 0;
    // Weather follows the same saved clock. Resolve it before the sky is drawn
    // so the first frame already agrees with the forecast.
    refreshWeather();
    engine.applyHour?.(cityHour);
    syncStreetLife();
    const framing = defaultFraming(sceneId);
    orbitYaw = framing.yaw;
    orbitPitch = framing.pitch;
    cameraDistance = framing.distance;
    if (freeRoam && sceneId === 'scene-district') {
      // Open on the gateway vista so the detailed street frontage is the first
      // thing the player sees; mission framing is unchanged.
      orbitPitch = 0.08;
      cameraDistance = engine.profile === 'pc' ? 9.6 : 7.2;
    }

    attachScene(sceneId,{regionalBusEnabled:freeRoam});
    // The mission is known before the room is populated: a booked room staffs
    // the mission's host, not its usual one.
    mission = freeRoam ? FREE_ROAM_MISSION : missionById(missionId);
    currentMissionId = freeRoam ? null : missionId;
    if (freeRoam) addSideHustleBays(sceneInfo.root,currentSceneId);
    // A new life wakes up beside its own car, not forty metres from a fleet
    // parking spot. Free roam in the district parks the personal vehicle on the
    // kerb by the vista and stands the player at its door; missions keep the
    // spawn their scripts expect.
    const activeStored = freeRoam && Boolean(readValet(save).stored[activeVehicleId(save)]);
    const ownCar = freeRoam && !activeStored && sceneId === 'scene-district' ? personalDriveway(sceneInfo) : null;
    const restored = freeRoam && checkpoint?.sceneId === sceneId && safeWorldCheckpoint(checkpoint) ? checkpoint : null;
    if(freightLoan){
      spawnVan(sceneInfo.vanSpawn,VEHICLE_TYPES.CARGO_VAN);
    } else if (restored) {
      spawn = restored.player;
      if (restored.vehicle) spawnVan(restored.vehicle, restored.vehicle.id);
    } else if (vehicleSpawn && !activeStored) spawnVan(vehicleSpawn, activeVehicleType);
    else if (ownCar) spawnVan(ownCar, activeVehicleType);
    else if (awaitingStarterGarageDeparture(save) && sceneInfo.home && sceneInfo.garage?.starterPark) {
      spawnVan(sceneInfo.garage.starterPark, activeVehicleType);
    } else if (!activeStored && sceneInfo.vanSpawn && !(sceneId === 'scene-neighborhood' && awaitingStarterGarageDeparture(save))) {
      spawnVan(sceneInfo.vanSpawn);
    }

    const playerStart = spawn || (ownCar ? doorPoint(ownCar) : freeRoam ? sceneInfo.freeRoamSpawn || sceneInfo.spawn : null);
    if (keepWalkingRig) {
      plantWalkingPlayer(playerStart || sceneInfo.spawn);
      playerMesh.position.set(player.x, 0, player.z);
      playerMesh.rotation.set(0, player.heading, 0);
      playerMesh.visible = true;
      playerFigure.setRole('idle', { fade: 0 });
      playerFigure.action?.setEffectiveTimeScale(1);
      playerFigure.mixer.update(0);
    } else spawnPlayer(save.profile.avatar, playerStart);
    if (restored) {
      player.y = restored.player.y;
      footState = { x:player.x, y:player.y, z:player.z, vy:0, grounded:true };
      playerMesh.position.set(player.x,player.y,player.z);
      orbitYaw = 0;
      if (restored.mode === 'vehicle') enterVehicle(restored.seatId, { continuing:true });
    }
    spawnNpcs();
    // A Day 4 mission starts inside its venue; the street is where stepping
    // out returns you, and the run survives because swapScene keeps it.
    if (isDay4Mission(missionId) && sceneInfo.venue) {
      const venue = sceneInfo.venue;
      outside = {
        sceneId: 'scene-district',
        player: { x: venue.entrance.x, z: venue.entrance.z + 2.2, heading: Math.PI },
        vanState: null,
        missionElapsed: 0,
        cityHour,
        orbitYaw: 0,
      };
    }

    const created = freeRoam ? { run: null } : createMissionRun({ missionId, now: Date.now() });
    run = created.run;
    missionElapsed = 0;
    if (fromChoice && run) run = { ...run, choiceId: fromChoice, branchId: fromChoice };
    hud.setMission(mission, run);
    hud.setSave(save);
    hud.setMissions(MISSIONS);
    hud.setContacts(
      ['maya-osei', 'tariq-vaughn', 'marisol-vega', 'zara-kade']
        .map((id) => characterById(id))
        .filter(Boolean)
        .map((character) => ({ name: character.name, role: character.role })),
    );
    hud.setTimer(0, mission?.timeLimitSeconds || PAR_SECONDS);
    if (freeRoam && pinnedValetSite) {
      const site=valetSitesForScene(sceneId,sceneInfo).find(row=>row.id===pinnedValetSite);
      if (site && !garageSiteAccess(save,site.id)) {
        navTarget={...site.bay,id:'valet:'+site.id,label:site.label,radius:4};
        pinnedJourney=null;
      }
    }
    drawMap();
    if (freeRoam) {
      hud.showTutorial(sceneId===CHESTER_STATE_PARK_SCENE_ID
        ? 'Chester State Park · Follow the signed loop or walk down to the dock.'
        : 'Free roam · your car is at the kerb, E to get in · P for the phone',8);
    } else if (isDay4Mission(missionId)) {
      hud.showTutorial('Mission active · the ring marks your objective · E to interact · P for the phone', 8);
    } else if (sceneId === 'scene-studio') {
      hud.showTutorial('WASD to walk. Approach Maya, then press E to talk.', 7);
    } else if (sceneId === 'scene-district') {
      hud.showTutorial('Walk to the van (WASD, Shift to run) · E to get in · drive to The Neon Room', 8);
    } else {
      hud.showTutorial('WASD / arrows to walk · drag to look · E to interact', 7);
    }
    if (intro && sceneId === 'scene-airport' && !introShown) {
      introShown = true;
      playIntroDialogue();
    }
    placeRings();
    syncPhone();
    if (porchCrossing) updateCamera(1 / 60, true);
    sceneChangeListener?.({ sceneId, missionId: currentMissionId, freeRoam: !!freeRoam });
    // The score follows the place and the mission, not a separate jukebox. A
    // cinematic can change the mood and this restores it when the scene ends.
    audio.setScore?.(scoreForScene(), { intensity: freeRoam ? 0.35 : 0.72 });
    return { restored: Boolean(restored) };
  }

  /**
   * The staging read-back plus the renderer's own counters, so the asset's
   * measured geometry can be compared with what the frame actually drew.
   */
  function stagingRecord(handle) {
    const record = handle.record();
    return record?.mounted ? { ...record, renderer: engine.renderInfo } : record;
  }

  /**
   * Mount one delivered asset in the staging container, replacing that asset's
   * previous mount only. Success and failure are both written to the runtime
   * import history, so the record of an attempt survives the scene.
   */
  async function stageAsset({
    assetId = STAGING_ASSET,
    chain = null,
    version = null,
    rollback = false,
    side = null,
    // A QA delivery can publish under its own base and ledger, so a deliberately
    // broken test asset never enters the World's production delivery record.
    base = null,
    ledgerUrl = null,
    fetchImpl = undefined,
  } = {}) {
    stagingAssets.get(assetId)?.dispose?.();
    stagingAssets.delete(assetId);
    const isBlock = assetId === STAGING_BLOCK;
    const mounted = await mountStagingAsset({
      root: engine.scene,
      camera: engine.camera,
      qualityProfile: engine.profile,
      assetId,
      chain,
      version,
      rollback,
      base: base ?? undefined,
      ledgerUrl: ledgerUrl ?? undefined,
      fetchImpl,
      placement: placementFromPlayer(player, cameraHeading(), {
        distance: isBlock ? 4.5 : 6,
        side: side ?? (isBlock ? 2.8 : 0),
        scale: isBlock ? 1.6 : 1,
      }),
    });
    if (!mounted.ok) {
      assetHistory.reject({
        assetId,
        version: version || null,
        chain,
        profile: engine.profile,
        reason: mounted.errors?.[0]?.id || 'rejected',
        detail: mounted.errors?.[0]?.message || null,
      });
      return { mounted: false, assetId, errors: mounted.errors };
    }
    stagingAssets.set(assetId, mounted);
    assetHistory.record({
      assetId,
      version: mounted.reference.version,
      packageSha256: mounted.reference.provenance.packageSha256,
      manifestSha256: mounted.reference.provenance.manifestSha256,
      profile: engine.profile,
      chain: mounted.chain,
      root: mounted.reference.scene.root,
      levels: mounted.levels.length,
      selection: mounted.selection,
      result: rollback ? ROLLED_BACK : 'imported',
    });
    return stagingRecord(mounted);
  }

  /**
   * Publish a Builder package inside this session and mount it.
   *
   * The package is verified by the handoff importer, then served through the
   * same `loadAssetChain` / `mountStagingAsset` path as a delivered city asset,
   * with the bytes answered from memory instead of a directory. Nothing is
   * written to a save, a district asset or the career; the mount lives in the
   * staging map and is replaced or disposed like any other QA mount.
   */
  async function stageDeliveredPackage(text) {
    const delivered = await deliverPackage(text, { delivery: worldDelivery });
    if (!delivered.ok) {
      return { ok: false, delivered: false, state: delivered.state, errors: delivered.errors, license: delivered.license ?? null };
    }
    worldDelivery = delivered.delivery;
    await persistDelivery();
    const mounted = await stageAsset({
      assetId: delivered.assetId,
      version: delivered.version,
      base: DELIVERY_BASE,
      ledgerUrl: `${DELIVERY_BASE}/asset-ledger.json`,
      fetchImpl: createDeliveryFetch(worldDelivery),
    });
    return {
      ok: mounted.mounted !== false,
      delivered: true,
      state: delivered.state,
      assetId: delivered.assetId,
      version: delivered.version,
      license: delivered.license,
      ...mounted,
    };
  }

  /** Persist the delivery document; a quota failure is surfaced, not swallowed. */
  async function persistDelivery() {
    const saved = await deliveryStore.save(worldDelivery);
    if (saved.ok) deliveryNote = null;
    else {
      deliveryNote = saved.message;
      hud.showToast(saved.message, 5);
    }
    return saved;
  }

  /**
   * Where a placement may stand: the active scene's own footprint plus a small
   * margin, so an asset cannot be dropped into the sea or off the map. Scenes
   * that publish no plan fall back to the placement module's default box.
   */
  function placementBounds() {
    const map = sceneInfo?.map;
    const shapes = [...(map?.buildings || []), ...(map?.roads || [])];
    if (!shapes.length) return null;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    shapes.forEach((shape) => {
      minX = Math.min(minX, shape.x - shape.w / 2);
      maxX = Math.max(maxX, shape.x + shape.w / 2);
      minZ = Math.min(minZ, shape.z - shape.d / 2);
      maxZ = Math.max(maxZ, shape.z + shape.d / 2);
    });
    if (!Number.isFinite(minX)) return null;
    const margin = 12;
    return { minX: minX - margin, maxX: maxX + margin, minZ: minZ - margin, maxZ: maxZ + margin };
  }

  /** Is a spot inside a wall, a counter or other solid geometry? */
  function spotBlocked(x, z, pad = 0.5) {
    // Placed assets count too: a new one should not be dropped inside an older
    // one, or the two solids would share a footprint nothing can stand in.
    const boxes = solidColliders();
    return boxes.some(
      (box) =>
        x > box.minX - pad && x < box.maxX + pad && z > box.minZ - pad && z < box.maxZ + pad,
    );
  }

  /**
   * "Place here" aims six metres ahead, which in a small room lands inside the
   * far wall. Walk the spot back toward the player until it is clear floor, so an
   * asset always lands somewhere a person could actually stand.
   */
  function clearSpot(spot) {
    if (!spotBlocked(spot.x, spot.z)) return { ...spot, moved: false };
    for (let step = 1; step <= 12; step += 1) {
      const t = 1 - step / 12;
      const x = player.x + (spot.x - player.x) * t;
      const z = player.z + (spot.z - player.z) * t;
      if (!spotBlocked(x, z)) {
        return { ...spot, x: Number(x.toFixed(3)), z: Number(z.toFixed(3)), moved: true };
      }
    }
    return { ...spot, blocked: true };
  }

  /** Mount one placement's asset at its stored transform. */
  async function mountPlacement(placement, { silent = true, streamed = false } = {}) {
    if (destroyed) return { cancelled: true };
    const mounted = await mountStagingAsset({
      root: engine.scene,
      camera: engine.camera,
      qualityProfile: engine.profile,
      assetId: placement.assetId,
      version: placement.version || null,
      base: DELIVERY_BASE,
      ledgerUrl: `${DELIVERY_BASE}/asset-ledger.json`,
      fetchImpl: createDeliveryFetch(worldDelivery),
      placement: { x: placement.x, z: placement.z, heading: placement.heading, scale: placement.scale },
      groundAlign: true,
    });
    const current = placementState.placements.find((entry) => entry.id === placement.id);
    const stillNearby = !streamed || shouldStream({
      distance: placementDistance(current, player),
      mounted: true,
    });
    if (destroyed || current?.assetId !== placement.assetId || current?.version !== placement.version || !stillNearby) {
      mounted.dispose?.();
      return { cancelled: true };
    }
    if (!mounted.ok) {
      if (!silent) hud.showToast(`Placed asset failed: ${mounted.errors?.[0]?.message || 'rejected'}`, 4);
      return { ok: false, errors: mounted.errors };
    }
    releasePlacement(placement.id);
    placedAssets.set(placement.id, mounted);
    applyPlacementTransform(current);
    return { ok: true, record: stagingRecord(mounted) };
  }

  /** Re-apply a saved transform to a mounted placement without reloading it. */
  function applyPlacementTransform(placement) {
    const container = placedAssets.get(placement.id)?.container;
    if (!container) return false;
    container.position.set(placement.x, container.position.y, placement.z);
    container.rotation.y = placement.heading;
    container.scale.setScalar(placement.scale);
    container.updateMatrixWorld(true);
    refreshPlacedCollider(placement.id);
    return true;
  }

  /**
   * A placed asset is solid. Its world bounding box joins the colliders that the
   * player, the vehicles and the follow camera resolve against, so a crate is
   * something to walk around rather than something to walk through. The solid is
   * derived from the mounted container and kept beside `sceneInfo` instead of
   * inside it: removing the placement removes the solid, and the staging layout
   * never becomes part of the city's own plan.
   */
  function refreshPlacedCollider(id) {
    const container = placedAssets.get(id)?.container;
    if (!container) {
      placedColliders.delete(id);
      return null;
    }
    container.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(container);
    const collider = box.isEmpty() ? null : placementCollider(box, id);
    if (collider) placedColliders.set(id, collider);
    else placedColliders.delete(id);
    return collider;
  }

  /**
   * Release the render side of a placed asset, keeping its record. The layout
   * document is untouched: the placement keeps its transform, its asset and the
   * version it was pinned to, and mounts again when the player comes back.
   */
  function releasePlacement(id) {
    placedAssets.get(id)?.dispose?.();
    placedAssets.delete(id);
    placedColliders.delete(id);
  }

  /** Distance streaming for placements. See placement-streaming.js for the plan. */
  let streamTimer = 0;
  // Seconds of streamed time, used only to time the retry backoff below.
  let streamClock = 0;
  const streaming = new Set();
  // id -> { attempts, at, message }. A streamed mount used to fail into an empty
  // `catch`, so a missing asset vanished from the world without a word. The
  // failure is remembered, announced once and shown by `debugStreamPlacements()`.
  const streamFailures = new Map();

  function recordStreamFailure(id, placement, errors) {
    const previous = streamFailures.get(id);
    const message = mountFailureMessage(placement?.assetId || id, errors);
    streamFailures.set(id, {
      attempts: (previous?.attempts || 0) + 1,
      at: streamClock,
      message,
    });
    // Announce each distinct failure once: the retry that fails the same way
    // again must not fill the screen with the same line.
    if (previous?.message !== message) hud.showToast(message, 6);
    return message;
  }

  function streamPlacements(delta = 0) {
    const step = Number(delta);
    streamTimer -= Number.isFinite(step) ? step : 0;
    streamClock += Number.isFinite(step) && step > 0 ? step : 0;
    if (streamTimer > 0) return null;
    streamTimer = 0.35;
    // A failure belongs to a placement record: once the record is gone, so is it.
    const live = new Set(placementState.placements.map((placement) => placement.id));
    for (const id of streamFailures.keys()) if (!live.has(id)) streamFailures.delete(id);
    if (!placementState.placements.length && !placedAssets.size) return null;
    const plan = streamPlan(
      placementState.placements,
      player,
      new Set([...placedAssets.keys(), ...streaming]),
    );
    plan.toUnmount.forEach(releasePlacement);
    plan.toMount.forEach((id) => {
      const placement = placementState.placements.find((entry) => entry.id === id);
      if (!placement || streaming.has(id)) return;
      if (engine.settings.mobile && streaming.size >= 2) return;
      const failed = streamFailures.get(id);
      if (
        !shouldRetryMount({
          failures: failed?.attempts || 0,
          sinceAttempt: failed ? streamClock - failed.at : 0,
        })
      ) return;
      streaming.add(id);
      mountPlacement(placement, { streamed: true })
        .then((mounted) => {
          if (mounted?.ok) streamFailures.delete(id);
          else if (!mounted?.cancelled) recordStreamFailure(id, placement, mounted?.errors);
        })
        .catch((error) => {
          recordStreamFailure(id, placement, [{ message: error?.message || 'the mount threw' }]);
        })
        .finally(() => streaming.delete(id));
    });
    return { ...plan, mounted: placedAssets.size, pending: streaming.size, failed: streamFailures.size };
  }

  /**
   * The active vehicle's hinged leaves as solver boxes. The rig already animates
   * them; this reads its openness so a shut door is solid and an open one is not.
   */
  function vehicleDoorBoxes() {
    if (!vanMesh?.userData?.doors) return [];
    const state = vehicleDoorState(vanMesh);
    const box = new THREE.Box3();
    const point = new THREE.Vector3();
    const size = new THREE.Vector3();
    const leaves = [];
    Object.entries(vanMesh.userData.doors).forEach(([id, door]) => {
      if (!door?.group) return;
      door.group.getWorldPosition(point);
      box.setFromObject(door.group).getSize(size);
      leaves.push({
        id: `vehicle-${id}`,
        hingeX: point.x,
        hingeZ: point.z,
        width: Math.max(0.6, size.x, size.z),
        thickness: 0.12,
        heading: -Math.PI / 2 - (Number(vanState.heading) || 0),
        swing: Number(door.openAngle) || Math.PI * 0.55,
        open: state[id]?.open ?? 0,
      });
    });
    return doorPanels(leaves);
  }

  /**
   * The city's solids, plus placed assets, plus every shut door. `doors: false`
   * is for the vehicle itself: a car must not resolve its own doors as walls, or
   * a shut leaf shoves the body sideways the moment it spawns.
   */
  function solidColliders({ doors = true, ownVehicle = true, vehicleClearance = null, pedestrian = false } = {}) {
    const worldSolids=southboundStandby
      ? [...(sceneInfo?.colliders||[]),chesterBusBody({...ROCK_RETURN_CHARLOTTE.coach,routeId:'southbound-standby'})]
      : sceneInfo?.colliders||[];
    const baseWorld=placedColliders.size ? mergeColliders(worldSolids,placedColliders.values()) : worldSolids;
    const railTraffic = sceneInfo?.walnutRailroad?.obstacleBoxes() || [];
    const railFoot = pedestrian ? sceneInfo?.walnutRailroad?.pedestrianObstacleBoxes?.(player) || [] : [];
    const railroad = railFoot.length ? [...railTraffic,...railFoot] : railTraffic;
    const base = railroad.length ? [...baseWorld,...railroad] : baseWorld;
    if (!doors) return base;
    const leaves = [...doorPanels(interiorDoors.filter((door) => door.kind !== 'overhead')),
      ...interiorDoors.filter((door) => door.kind === 'overhead')
        .map((door) => overheadBarrier(door.lift, vehicleClearance ?? FOOT.height)).filter(Boolean),
      ...(ownVehicle ? vehicleDoorBoxes() : [])];
    return leaves.length ? [...base, ...leaves] : base;
  }

  /**
   * Door motion. A venue door opens as the player reaches it and closes behind
   * them; the leaf's rotation is driven from the same number collision reads.
   * Vehicle leaves are animated by their own rig and are read, not written.
   */
  function updateDoors(delta) {
    const step = Math.max(0, Number(delta) || 0) * 3.2;
    interiorDoors.forEach((door) => {
      if (door.kind === 'overhead') {
        const occupants = [];
        if (player && mode !== 'vehicle') occupants.push({ x: player.x, z: player.z, radius: PLAYER_RADIUS });
        if (vanState) {
          const config = currentVehicleConfig();
          occupants.push({ x: vanState.x, z: vanState.z, heading: vanState.heading,
            halfWidth: config.collision.halfWidth ?? config.collision.radius,
            // The vehicle solver uses a three-circle body; include its end caps.
            halfLength: (config.collision.halfLength ?? 1.3) + (config.collision.halfWidth ?? config.collision.radius) });
        }
        const focus = mode === 'vehicle' ? vanState : player;
        const requestedOpen = !!focus && Math.hypot(door.hingeX - focus.x, door.hingeZ - focus.z) < door.autoRadius;
        // Restore a parked/occupied sill with the door already safely overhead.
        const sensor = occupants.length ? occupants : null;
        const initial = door.lift ?? (sillOccupied(sensor) ? fullTravel(GARAGE_OVERHEAD) : 0);
        const next = advanceOverhead(initial, { requestedOpen, occupants: sensor, dt: delta });
        if (next.lift !== door.lift) door.setLift(next.lift);
        door.lift = next.lift;
        door.open = next.lift / fullTravel(GARAGE_OVERHEAD);
        return;
      }
      if(door.walkInShop) {
        const shop=sceneInfo?.chesterShops?.find(site=>site.id===door.walkInShop);
        // Exit is always allowed; occupancy sweep still stops the leaf closing onto Jordan.
        const allowed=mode==='foot'&&shop&&(insideChesterShop(shop,player)||
          (cityHour!=null&&chesterShopInfo(shop,{hour:cityHour,day:cityDay})?.open&&elapsed<(door.walkInUntil??-Infinity)));
        door.open=advancePassageLeaf({...door,autoRadius:allowed?2.5:-1},player,delta,PLAYER_RADIUS);
      } else if (door.auto !== false && door.solidLeaf) {
        door.open=advancePassageLeaf(door,mode==='vehicle'?vanState:player,delta,PLAYER_RADIUS);
      } else if (door.auto !== false) {
        const open = Number(door.open) || 0;
        // A driver opens the garage door: the trigger follows the car when the
        // player is at the wheel, not the body left behind at the doorway.
        const focus = mode === 'vehicle' ? vanState : player;
        const distanceToHinge = Math.hypot((door.hingeX || 0) - focus.x, (door.hingeZ || 0) - focus.z);
        // Carriage doors read the car, so their reach is wider than a room
        // door's. Every other door keeps the close-in rule.
        const reach = door.autoRadius ?? (open > 0 ? 3.2 : 2.8);
        const target = distanceToHinge < reach ? 1 : 0;
        door.open = target > open ? Math.min(target, open + step) : Math.max(target, open - step);
      }
      if (door.setOpen) door.setOpen(door.open);
      else if (door.group) {
        const side = door.hingeSide < 0 ? -1 : 1;
        door.group.rotation.y = (Number(door.open) || 0) * (Number(door.swing) || Math.PI * 0.55) * side;
      }
    });
  }

  function savePlacements(now = null) {
    const saved = persistPlacementState(globalThis.localStorage, placementState, { now });
    if (!saved.ok) hud.showToast(saved.message, 5);
    return saved;
  }

  /**
   * Restore delivered assets and the saved layout when a session starts. The
   * bytes come back from IndexedDB and are still checked against the recorded
   * hashes by `loadAssetChain`, so a corrupted store cannot mount a different
   * mesh under a trusted id.
   */
  async function restoreWorldLibrary() {
    const loaded = await deliveryStore.load();
    if (loaded.ok) {
      worldDelivery = normaliseDelivery(loaded.delivery);
      deliveryNote = null;
      // A placement whose asset is no longer delivered can never mount: it would
      // sit in the library as a row that stands for nothing, and it is invisible
      // in the world. Drop it now instead of restoring a broken row.
      const delivered = new Set(deliveryAssets(worldDelivery).map((asset) => asset.assetId));
      const orphaned = placementState.placements.filter((placement) => !delivered.has(placement.assetId));
      if (orphaned.length) {
        orphaned.forEach((placement) => {
          placementState = removePlacement(placementState, placement.id).state;
        });
        deliveryNote = `${orphaned.length} placement(s) referred to assets that are no longer delivered and were removed.`;
        savePlacements();
      }
    } else if (loaded.reason) {
      deliveryNote = loaded.reason;
    }
    let mounted = 0;
    let failed = 0;
    let repinned = 0;
    const lost = [];
    for (const placement of [...placementState.placements]) {
      const asset = deliveryAssets(worldDelivery).find((entry) => entry.assetId === placement.assetId);
      if (!asset) {
        // No record at all: the prune above already handled the loaded case, and
        // an unreadable store must not quietly delete a layout.
        failed += 1;
        continue;
      }
      let result = await mountPlacement(placement);
      if (!result.ok && placement.version !== asset.version) {
        // The version this placement was pinned to has left the ledger — a newer
        // delivery replaced it, or the store was rebuilt. Stand it on the version
        // that exists now instead of leaving an invisible row in the library.
        placementState = updatePlacement(placementState, placement.id, {
          assetId: asset.assetId,
          version: asset.version,
        }).state;
        const moved = placementState.placements.find((entry) => entry.id === placement.id);
        result = await mountPlacement(moved);
        if (result.ok) repinned += 1;
      }
      if (result.ok) {
        mounted += 1;
      } else {
        failed += 1;
        lost.push(placement.assetId);
      }
    }
    if (lost.length) {
      deliveryNote = `${lost.length} placement(s) could not be rebuilt (${[...new Set(lost)].join(', ')}).`;
    } else if (repinned) {
      deliveryNote = `${repinned} placement(s) moved to the delivered version of their asset.`;
    }
    if (repinned) savePlacements();
    return { delivery: loaded.ok, restored: mounted, failed, repinned };
  }

  /** Keep the pavement in step with the clock, the weather and the profile. */
  function syncStreetLife() {
    sceneInfo?.setStreetLife?.({
      hour: cityHour,
      day: cityDay,
      weather: weatherFxEnabled ? weather : { ...weather, rain: 0 },
      quality: engine.profile,
    });
  }

  /** Build one scene and attach it with its traffic, without touching mission state. */
  function attachScene(sceneId,{regionalBusEnabled=!currentMissionId,preparedExpressScene=null}={}) {
    vehiclePadExit.cancel();
    closeCrewMeet();
    endLiveDialogue();
    if (coopPeers.length) { coopPeers = []; guests.clear(); }
    familyTv = null;
    familyTvManual = false;
    familyFurnitureAttentionUntil = -Infinity;
    currentSceneId = sceneId;
    playerFigure?.setOpeningDetail?.(!engine.settings.mobile, !engine.settings.mobile && openingPlayerSculpt(currentSceneId));
    uptownSet=null;
    plazaMelody=null;
    const storefrontId = storefrontIdFromScene(sceneId);
    if (storefrontId && ownsStorefront(save, storefrontId)) {
      sceneInfo = buildStorefront(storefrontId, readStorefronts(save)[storefrontId].business);
      refreshApartmentFurniture(sceneInfo,save,group=>engine.disposeScene(group),storefrontUnit(storefrontId));
    } else if (venueById(sceneId.replace('scene-venue-', '')) && sceneId.startsWith('scene-venue-')) {
      sceneInfo = buildInterior(venueById(sceneId.replace('scene-venue-', '')), { settings: engine.settings });
      if(sceneInfo.buildBuy) refreshApartmentFurniture(sceneInfo,save,group=>engine.disposeScene(group),'808');
    } else if (sceneId === CLT_SCENE) {
      sceneInfo = buildCltTerminal();
    } else if (sceneId === HUB_SCENE) {
      sceneInfo = buildTourHub(readWorldTour(save)?.hub);
      sceneInfo.setStadiumVisual?.(worldTourView(save, tourContext()).stadium, engine.profile, stageDisplaySettings());
    } else if (sceneId === 'scene-family-home' || sceneId === 'scene-neighborhood') {
      sceneInfo = buildConnectedChester({ settings:engine.settings, streetFrame:sceneId==='scene-neighborhood',nearHumanReservation,livingPreset:readFamilyFixtures(save).livingPreset||'wide' });
      sceneInfo.bypassMotorsCounter=sceneInfo.motorsYard;
      sceneInfo.motorsYard=mountChesterMotorsYard(sceneInfo);
      applyFamilyFixtures(sceneInfo.home.root,readFamilyFixtures(save),sceneInfo);
      refreshApartmentFurniture(sceneInfo,save,group=>engine.disposeScene(group),FAMILY_BUILD_UNIT);
      prepareFurnitureCatalog(FAMILY_BUILD_UNIT);
      refreshApartmentFurniture(sceneInfo,save,group=>engine.disposeScene(group),FAMILY_YARD_UNIT);
      sceneInfo.openingKit = addChapterOneShelf(sceneInfo.home.root, save.world?.entry?.chapterOneKit===true);
      if(sceneInfo.openingStudioGear) sceneInfo.openingStudioGear.visible=!save.world?.entry?.movingDay?.done?.includes('gear');
    } else if (sceneId === 'scene-corridor') {
      sceneInfo = preparedExpressScene || buildCorridor({ settings: engine.settings });
    } else if (sceneId === SOUTHERN_I77) {
      sceneInfo=buildSouthernI77({settings:engine.settings});
    } else if (sceneId === I85_SCENE) {
      sceneInfo = buildI85Exit13({settings:engine.settings});
    } else if (sceneId === 'scene-apartments') {
      sceneInfo = preparedExpressScene || buildApartments({ settings: engine.settings });
      refreshApartmentFurniture(sceneInfo,save,group=>engine.disposeScene(group));
    } else if(sceneId===CHESTER_ARCH_RECORDS||sceneId===CHESTER_ARCH_STUDIO){
      sceneInfo=buildChesterArchitectureInterior(sceneId,engine.settings,{tracks:readMusic(save).tracks});
      syncChesterRehearsalPlaque();
    } else if (sceneId === CHESTER_KUMLER_SCENE) {
      sceneInfo=buildChesterKumlerInterior();
    } else if (sceneId === CHESTER_STATE_PARK_SCENE_ID) {
      sceneInfo=buildChesterStatePark({settings:engine.settings,nearHumanReservation});
      const forest=buildChesterParkForestArchitecture({trail:sceneInfo.trail,keepClear:sceneInfo.colliders,settings:engine.settings});
      sceneInfo.root.add(forest.root);
      sceneInfo.colliders.push(...forest.colliders);
      sceneInfo.stats.lakeshoreTrees=forest.trees.length;
      const register=new THREE.Mesh(new THREE.RingGeometry(.31,.37,24),
        new THREE.MeshBasicMaterial({color:'#e4c580',side:THREE.DoubleSide,toneMapped:false}));
      register.rotation.x=-Math.PI/2;
      register.position.set(CHESTER_PARK_RUN_REGISTER.x,.105,CHESTER_PARK_RUN_REGISTER.z);
      register.name='chester-park-run-register';
      sceneInfo.root.add(register);
    } else if (sceneId === 'scene-wild-kingdom') {
      sceneInfo = buildWildKingdom({ settings: engine.settings });
    } else if (sceneId === 'scene-studio') {
      sceneInfo = buildStudio({ settings: engine.settings });
    } else if (sceneId === 'scene-district') {
      // The street knows what is booked tonight: the district places a queue,
      // marquee and one practical at each booked venue's door.
      sceneInfo = buildDistrict({
        settings: engine.settings,
        events: districtEvents(save, { day: cityDay, hour: cityHour }),
        mogul: mogulChart(save),
        hour: cityHour,
        day: cityDay,
        weather: weatherFxEnabled ? weather : { ...weather, rain: 0 },
        quality: engine.profile,
      });
      sceneInfo.motorsYard = addMotorsYard(sceneInfo);
      // Authored cast: licensed skinned glTF figures walking each venue frontage,
      // with the procedural rig as their middle-distance LOD.
      // Auto may pick Mobile Low even if no explicit display choice was made.
      const castProfile = crowdProfileForQuality(engine.profile);
      districtCast = createDistrictCast({
        root: sceneInfo.root,
        profile: castProfile,
        navGraph: sceneInfo.navGraph ?? null,
      });
      districtCast.setBooked?.(
        districtEvents(save, { day: cityDay, hour: cityHour }).map((event) => event.venueId),
      );
      // The fare's passenger shares the cast's outfits and stands in the same
      // street: one figure, shown only while somebody is on foot for a ride.
      ridePassengerFigure = createRidePassengerFigure({ root: sceneInfo.root });
      // The Graphics Studio's optimized monolith, placed on the Neon Room
      // forecourt. A failed fetch leaves the district intact; the chip is the
      // only thing that goes missing.
      // The chain follows the quality profile the renderer is actually running.
      // `engine.graphics` never carried a `mobile` flag, so this used to load the
      // PC file on a phone profile.
      const showcaseProfile = chainForQuality(engine.profile) === 'android' ? 'mobile' : 'pc';
      mountStudioShowcase({ root: sceneInfo.root, profile: showcaseProfile })
        .then((handle) => {
          if (currentSceneId !== 'scene-district') {
            handle?.dispose?.();
            return;
          }
          studioShowcase = handle;
        })
        .catch((error) => console.warn('[TGG World] studio showcase', error));
    } else {
      sceneInfo = buildAirport({ settings: engine.settings });
    }
    if(!preparedExpressScene) dressRoadLinks(sceneId, sceneInfo);
    for(const spot of sceneCypherSpots())buildAct2CypherMarker(sceneInfo.root,spot);
    const meetSpot=crewMeetLocation(sceneId,sceneInfo);
    if(meetSpot)sceneInfo.crewMeet=mountCrewMeet(sceneInfo,meetSpot,{mobile:engine.settings.mobile===true||engine.profile==='mobile-low',reduced:reducedMotion,initialHour:cityHour});
    radioSpeakers=mountWorldRadioProps(sceneInfo.root,{sceneId,familyZ:sceneInfo.familyPlotOffsetZ||0,courts:sceneInfo.streetballVenues||[]});
    if(sceneInfo.crewMeet?.source)radioSpeakers.push(sceneInfo.crewMeet.source);
    radioRoads=mapRoadRects(sceneInfo.map?.roads||[]);
    engine.scene.add(sceneInfo.root);
    const laneRows=sceneInfo.map?.roads||[];
    const knownRoads=sceneId==='scene-corridor'?
      [...laneRows,{from:{x:-36,z:283},to:{x:-36,z:348},width:8.2}]:laneRows;
    arcadePursuit.setScene(sceneId,knownRoads);
    if(sceneId==='scene-family-home'||OPEN_ROAD_PULLS.some(track=>track.scene===sceneId)){
      arcadeView=mountOpenRoadPresentation(sceneInfo.root,sceneId,{
        reducedMotion,mobile:engine.profile==='mobile-low'||engine.settings.mobile===true,
      });
    }
    streetActionReactions.enter(sceneId);
    sceneInfo.blockPartyVignettes = mountBlockPartyVignettes({
      root:sceneInfo.root, sceneId, settings:engine.settings, colliders:sceneInfo.colliders || [], grounds:sceneInfo.grounds || [],
    });
    sceneInfo.root.userData.refreshNextgenMaterials = group => {
      if (nextgenDesktop(engine.settings)) engine.applyTextureQuality?.(group);
    };
    if (nextgenDesktop(engine.settings)) engine.applyTextureQuality?.(sceneInfo.root);
    engine.setSceneId?.(sceneId);
    if(walnutRailElapsed>0)sceneInfo.walnutRailroad?.update(walnutRailElapsed);
    sceneInfo.passengerRailStops=mountRailPlatforms(sceneInfo,sceneId,{
      offsetZ:chesterStreetOffset(),low:engine.settings.mobile||engine.profile==='mobile-low',
      doc:container.ownerDocument,
    });
    dressLordGRoute(sceneInfo,sceneId);
    // Walkable surfaces belong to the scene that was just attached, so the solver
    // is rebuilt with it: a footway, a venue floor and the airport apron are
    // three different sets of tops.
    footSurfaces = buildSurfaceIndex(sceneInfo.grounds || []);
    if (sceneInfo.connectedChester) chesterRaceView=mountChesterRaceView(sceneInfo.root,
      chesterStreetOffset(),tag=>container.ownerDocument?.createElement(tag),container);
    const regionalBus = regionalBusEnabled && (sceneId!=='scene-district' || sceneInfo.district?.id==='midtown')
      ? localBusRouteForScene(sceneId) : null;
    if (sceneInfo.connectedChester || regionalBus) {
      const offset=sceneInfo.connectedChester?chesterStreetOffset():0;
      localBus = regionalBus ? makeGroundBusService(regionalBus) : makeChesterBusService(offset);
      localBusView = mountChesterBus(sceneInfo.root, offset,
        engine.settings.mobile || engine.settings.quality === 'low',
        (x,z)=>groundAt(footSurfaces,x,z,{feetY:.35})?.top ?? 0, hud.el?.parentElement || container,
        ()=>localBus?.requestStop(),localBus);
      localBusView.sync(localBus.read(), 0);
    }
    if(preparedExpressScene && expressRuntime)mountExpressRuntimeView();
    for (const site of valetSitesForScene(sceneId,sceneInfo)) {
      const level=groundAt(footSurfaces,site.bay.x,site.bay.z,{feetY:0})?.top;
      const station=valetStation(site);
      const stationLevel=groundAt(footSurfaces,station.x,station.z,{feetY:0})?.top;
      addValetBayMark(sceneInfo.root,site,level,stationLevel);
    }
    if (sceneId==='scene-district') mountSparringLandmarks();
    footState = { x: player.x, y: player.y || 0, z: player.z, vy: 0, grounded: true };
    footLastTick = null;
    interiorDoors = (sceneInfo.doors || []).map((door) => ({ ...door, auto: door.auto !== false }));
    sceneGate = auditEnvironment(currentSceneId, sceneInfo);
    if (!sceneGate.ok) {
      console.warn(`[walkability] ${currentSceneId}: ${sceneGate.findings.join('; ')}`);
    }
    // Guidance is rebuilt per leg from the scene's own road polylines, so a
    // prompt can never name a street this scene did not build.
    arrivalCommitted = false;
    guidance = createGuidance({
      sceneId,
      map: sceneInfo.map,
      milestones: milestonesForScene(sceneId, sceneInfo),
      arrival: legArrival(sceneInfo),
      gate: gateForScene(sceneId, { destination: journey?.destination?.id || 'charlotte' }),
      destination: journey?.destination || null,
    });
    syncChartCover();
    roadMaterials = sceneInfo.roads || [];
    applyRoadWetness(weatherFxEnabled ? weather.wetness : 0);
    listeningRoom = null;
    audio.startAmbience?.({
      sceneId,
      venueId: sceneInfo.venue?.id || null,
      weather: weatherFxEnabled ? weather : { ...weather, rain: 0 },
    });
    if (sceneInfo.traffic) {
      traffic = createTraffic({
        scene: engine.scene,
        lanes: sceneInfo.traffic.lanes,
        routes: sceneInfo.traffic.routes,
        // The pavement graph the venue walkers already use, so the crowd walks
        // the same network instead of its authored waypoint loops.
        navGraph: sceneInfo.navGraph || null,
        intersections: sceneInfo.traffic.intersections || [],
        signalHeads: sceneInfo.traffic.signals || [],
        crossings: sceneInfo.traffic.pedestrianCrossings || [],
        density: sceneInfo.traffic.density ?? engine.settings.propDensity,
        hour: cityHour,
      });
    }
    // A new scene is a new baseline: the adaptive path measures this one.
    engine.setBudgetCounts?.(budgetCounts);
    engine.resetBudget?.();
  }

  /** Where a personal car waits for a player who is not on a mission. */
  function personalDriveway(sceneInfo) {
    const base = sceneInfo.freeRoamSpawn || sceneInfo.vanSpawn;
    if (!base) return null;
    return { x: base.x + 4.6, z: base.z, heading: Math.PI / 2 };
  }

  /**
   * The pavement beside the driver's door, at a parked car.
   *
   * Measured from the driver's seat outward, not from the tail, so the nearest
   * seat is the driver's: a new life has to be able to open its own door.
   */
  function doorPoint(parking) {
    const config = currentVehicleConfig();
    const seat = config.driverSeat || { x: -0.55, z: 1.18 };
    const side = Number(config.exit?.x) < 0 ? -1 : 1;
    const localX = seat.x + side * 1.15;
    const localZ = seat.z;
    const cos = Math.cos(parking.heading);
    const sin = Math.sin(parking.heading);
    return {
      x: parking.x + localX * cos + localZ * sin,
      z: parking.z - localX * sin + localZ * cos,
      heading: parking.heading,
    };
  }

  function spawnVan(position, typeId = activeVehicleType, prepared = null) {
    activeVehicleType = isVehicleType(typeId) ? typeId : VEHICLE_TYPES.FAMILY_SEDAN;
    vanMesh = prepared || buildVehicle(activeVehicleType);
    vanMesh.position.set(position.x, 0, position.z);
    vanMesh.rotation.y = position.heading;
    applyVehicleShadowPolicy(vanMesh,engine.settings.shadows);
    syncVehicleContactSurface(vanMesh,groundAt(footSurfaces,position.x,position.z,{feetY:0})?.top);
    engine.scene.add(vanMesh);
    if (nextgenDesktop(engine.settings)) engine.applyTextureQuality?.(vanMesh);
    vanState = createVehicleState({ x: position.x, z: position.z, heading: position.heading });
    applyVehiclePaint();
  }

  function applyVehiclePaint() {
    if (!vanMesh?.userData?.paint) return;
    const config = currentVehicleConfig();
    const vehicles = save?.world?.garage?.vehicles || [];
    // Only a garage entry for this exact vehicle may repaint it: the van's
    // paint must never be applied to the sedan just because the van is active
    // in an older save.
    const vehicle = freightLoan?null:vehicles.find((entry) => entry.id === config.id);
    const paint = vehicle?.paint || config.paint;
    vanMesh.userData.paint.color.set(paint);
    applyVehicleRim(vanMesh,vehicle?.rim);
    if(vehicle?.proTune || vanMesh.userData.proFx || vanMesh.userData.proStockPaint || vanMesh.userData.motionRig?.proFitment)
      applyProFitmentVisual(vanMesh,vehicle?.proTune ? normalizeProTune(config.id,vehicle.proTune) : null,config);
  }

  /**
   * Vehicle switching keeps the save's garage in sync: the first switch to a
   * type adds its garage entry, and the active id follows the vehicle so fuel,
   * condition, paint and the mileage callback all address the right row.
   */
  function writeGarage(garage) {
    save = { ...save, world: { ...save.world, garage: { ...(save.world?.garage || {}), ...garage } } };
    save = callbacks.onDebugSave?.(save) || save;
    hud.setSave?.(save);
  }

  function ensureGarageVehicle(id) {
    const config = vehicleConfig(id);
    const vehicles = garageVehicles(save);
    if (vehicles.some((entry) => entry.id === id)) return;
    const defaults = config.garageDefaults;
    writeGarage({
      vehicles: [
        ...vehicles,
        { id, name: defaults.name, plate: defaults.plate, condition: defaults.condition, fuel: defaults.fuel, paint: config.paint },
      ],
    });
  }

  function setGarageActive(id) {
    ensureGarageVehicle(id);
    writeGarage({ activeVehicleId: id });
  }

  function vehicleMeshCount(mesh = vanMesh) {
    let count = 0;
    mesh?.traverse((node) => {
      if (node.isMesh) count += 1;
    });
    return count;
  }

  function vehicleInfo() {
    const config = currentVehicleConfig();
    return {
      id: activeVehicleType,
      name: config.name,
      style: config.bodyStyle,
      meshName: vanMesh?.name || null,
      seats: vanMesh?.userData?.seatCount ?? config.seats.length,
      doors: vanMesh?.userData?.doorCount ?? null,
      radius: config.collision.radius,
      seat: currentSeat(),
      hasContacts: !!vanMesh?.userData?.pedalContacts,
      hasGrips: !!vanMesh?.userData?.wheelGrips,
      meshCount: vehicleMeshCount(),
      inScene: !!vanMesh?.parent,
    };
  }

  /**
   * Replace the active vehicle in place. The old subtree is detached and
   * disposed before the new one is built, and a seated or exiting body is put
   * on the kerb first, so a switch cannot leave a player parented to a disposed
   * vehicle. The position and heading are preserved for A/B comparisons.
   */
  function switchVehicleType(id) {
    if (!isVehicleType(id)) return { ok: false, error: 'unknown-vehicle', id };
    if (id === activeVehicleType && vanMesh) return { ok: true, changed: false, id };
    const position = vanMesh
      ? { x: vanState.x, z: vanState.z, heading: vanState.heading }
      : { x: player.x, z: player.z, heading: player.heading };
    if (mode === 'vehicle' || playerSeated || seatEntry || seatExit) {
      const config = currentVehicleConfig();
      const exitX = position.x + config.exit.x * Math.cos(position.heading);
      const exitZ = position.z - config.exit.x * Math.sin(position.heading);
      const resolved = resolveObstacles({ x: exitX, z: exitZ, speed: 0 }, solidColliders({ ownVehicle: false }), PLAYER_RADIUS);
      seatEntry = null;
      seatExit = null;
      player = { ...player, x: resolved.x, z: resolved.z, heading: position.heading, speed: 0 };
      mode = 'foot';
      standPlayer();
      audio.door();
      audio.stopEngine();
      cameraDistance = defaultFraming(sceneForMission(currentMissionId)).distance;
      setVehicleCamera('chase', { announce: false });
      if (playerMesh) playerMesh.visible = true;
    }
    const oldPaint = vanMesh?.userData?.paint ? `#${vanMesh.userData.paint.color.getHexString()}` : null;
    disposeVehicle(engine, vanMesh);
    vanMesh = null;
    spawnVan(position, id);
    setGarageActive(id);
    applyVehiclePaint();
    hud.showToast?.(`Vehicle switched · ${currentVehicleConfig().name}`, 2.6);
    return {
      ok: true,
      changed: true,
      id,
      name: currentVehicleConfig().name,
      previousPaint: oldPaint,
      paint: vanMesh?.userData?.paint ? `#${vanMesh.userData.paint.color.getHexString()}` : null,
      vehicle: vehicleInfo(),
    };
  }

  /**
   * Swap the geometry under the same mission: used by doors. Mission run,
   * timer and dialogue guards survive, so walking into a venue is not a restart.
   */
  function swapScene(sceneId, next) {
    releasePassengerRail();
    clearCabinRide();
    releaseSouthboundStandby();
    if(!next.preparedExpressScene)releaseExpressRuntime();
    actionOpeningScene=null;
    hideLiveEvent();
    liveEventDirector.reset();
    hideChesterRoute({clear:true});
    releaseChesterRace();
    releaseLocalBus();
    worldRadio.setMix({zone:'outside'});
    catalogPlayer.stop();
    radioDialog?.close?.();
    radioSpeakers=[];radioRoads=[];foley.reset();
    if (traffic) {
      traffic.dispose();
      traffic = null;
    }
    if (sceneInfo?.root) {
      for (const geo of sceneInfo.geoPlaces || [sceneInfo.geo]) geo?.dispose?.();
      sceneInfo.nextgenDressing?.setState({ enabled:false });
      engine.setNextgenScene?.();
      sceneInfo.chesterSocial?.dispose?.();
      releaseArcadeWorld();
      // Release shared-source character clones before generic scene disposal.
      nearHumanReservation.clear();
      sceneInfo.downtownShoppers?.dispose?.();
      sceneInfo.parkJoggerDetail?.dispose?.();
      engine.scene.remove(sceneInfo.root);
      engine.disposeScene(sceneInfo.root);
    }
    sceneInfo = null;
    npcs.forEach(disposeNpc);
    npcs = [];
    // The van lives on the scene root, not on sceneInfo.root. Dropping the
    // reference alone left the old body in the scene, so a venue round trip
    // spawned a second van on top of it (four duplicate tyres in the QC report).
    releasePlayerMesh();
    if (vanMesh) {
      vanMesh.parent?.remove(vanMesh);
      engine.disposeScene(vanMesh);
    }
    vanMesh = null;
    attachScene(sceneId,{preparedExpressScene:next.preparedExpressScene});
    if (next.vanState) spawnVan(next.vanState);
    spawnPlayer(save.profile.avatar);
    spawnNpcs();
    player = { ...next.player, speed: 0 };
    footYaw = player.heading;
    playerMesh.position.set(player.x, 0, player.z);
    playerMesh.rotation.y = player.heading;
    mode = next.mode || 'foot';
    holdProgress = 0;
    orbitYaw = next.orbitYaw ?? 0;
    cameraDistance = defaultFraming(sceneId).distance;
    updateCamera(1 / 60, true);
    placeRings();
    drawMap();
    navTarget = null;
    syncPhone();
  }

  function nearestVenueDoor() {
    if (!sceneInfo?.landmarks || mode !== 'foot') return null;
    return VENUES.find((venue) => distance(player, venue.entrance) <= 4.2) || null;
  }

  function enterVenue(venueId) {
    const venue = venueById(venueId);
    if (!venue || sceneInfo?.venue || mode !== 'foot' || hud.dialogueOpen) return;
    if (uptownClub(venueId) && !isVenueOpen(venue, cityHour)) return;
    outside = {
      sceneId: currentSceneId,
      player: { ...player },
      vanState: vanMesh ? { ...vanState } : null,
      missionElapsed,
      cityHour,
      orbitYaw,
      mealReturn:venue.id==='meridian-diner'?worldPosition():null,
      musicReturn: CUSTOM_MUSIC_TRACKS.length && customMusicActive(save) ? worldPosition() : null,
    };
    const state = markVenueVisit(readVenueState(save, venueId));
    const updated = callbacks.onVenue?.({ venueId, state });
    if (updated) {
      save = updated;
      hud.setSave(save);
    }
    navTarget = null;
    swapScene(venueSceneId(venueId), { player: venue.spawn, mode: 'foot', orbitYaw: 0 });
    audio.door();
    const storyAppointment = studioInviteDoorActive(save, {
      venueId: venue.id, onFoot: mode === 'foot', inMission: Boolean(currentMissionId),
    });
    hud.showTutorial(storyAppointment
      ? 'Digital Mindset · Walk to the studio desk, then open the Digital Mindset panel.'
      : `${venue.name} — ${venue.blurb}. Walk to the ring, press E.`, 7);
    const host = roomHost(venue);
    const openNow = isVenueOpen(venue, cityHour);
    // The host remembers the last night you worked this room: a new name gets
    // the door list, a trusted one gets the room, a missed booking gets said.
    const greeting = openNow ? hostGreeting(save, { hostId: host?.id, venueId }) : null;
    if (storyAppointment) {
      hud.showSubtitle('Studio 808', 'Maya’s invite is good. The desk is straight ahead.', 4.2);
    } else hud.showSubtitle(
      openNow ? (host?.name || venue.name) : venue.name,
      openNow
        ? greeting?.line || host?.barks?.[0] || venue.blurb
        : `Closed · doors ${venueHoursLabel(venue)}. The floor is dark.`,
      4.2,
    );
    // A booking turns the doorman into a host: the room already knows the name.
    const arrival = callbacks.onBookingArrival?.({ venueId, day: cityDay, hour: cityHour });
    if (arrival?.line) {
      const booked = npcs.find((npc) => npc.data.id === arrival.offer.npcId) || npcs.find((npc) => npc.data.id === host?.id);
      if (booked) {
        booked.mesh.rotation.y = Math.atan2(
          player.x - booked.mesh.position.x,
          player.z - booked.mesh.position.z,
        );
      }
      hud.showSubtitle(arrival.offer.npcName, arrival.line, 6.4);
      hud.showToast(`${arrival.offer.venueName} · ${arrival.offer.role} · night ${arrival.offer.day}`, 5);
    }
    // A support bill is not a board booking, but the door still knows the name.
    if (!arrival?.line) {
      const bill = circuitBookingFor(save, { venueId, day: cityDay, hour: cityHour });
      if (bill?.support) {
        const slot = supportOfferById(save, bill.supportOfferId);
        if (slot) {
          hud.showSubtitle(slot.artistName, slot.line, 6.4);
          hud.showToast(
            `${venue.name} · opening slot · $${slot.guarantee} guarantee · ${slot.threshold}+ to hold their crowd`,
            6,
          );
        }
      }
    }
    // The second single starts in the room it is about: walking in is the
    // travel objective, and a session already on the sheet closes the booking
    // one as well, so the brief cannot stall on an earlier visit.
    if (venueId === STUDIO_BOOKING_VENUE) {
      noteSecondSingle('enter-studio');
      if (studioBookingPrompt(save, { day: cityDay, hour: cityHour }).action === 'booked') {
        noteSecondSingle('room-booked');
      }
    }
  }

  function leaveVenue() {
    if (!sceneInfo?.venue || !outside || hud.dialogueOpen) return;
    if (crownShow || circuitShow || uptownSet) {
      uptownSet=null;
      resetCrownShow();
      resetCircuitShow();
      hud.setMission(mission, run);
      hud.showToast('Show abandoned. The room empties out behind you.', 3.4);
    }
    const venue = sceneInfo.venue;
    const back = outside;
    outside = null;
    const exit = { x: venue.entrance.x, z: venue.entrance.z + 2.2, heading: Math.PI }; // face the street
    swapScene(back.sceneId, { player: exit, vanState: back.vanState, mode: 'foot', orbitYaw: back.orbitYaw });
    missionElapsed = back.missionElapsed;
    if (!uptownClub(venue.id)) cityHour = back.cityHour;
    audio.door();
    hud.showToast(`Left ${venue.name}.`, 2.4);
  }

  function commitVenueOutcome(venueId, result, action = null, success = true, take = null) {
    if (!result) return;
    let masterTrack = null;
    // A take cut in a room the player paid for pays the booked rate. The bonus,
    // the quality of the take and the closed slot all travel inside the venue
    // state, so the save path below persists one result, once.
    if (venueId === STUDIO_BOOKING_VENUE && action === 'session') {
      result = applyBookedRate(result, { day: cityDay, hour: cityHour, take });
    }
    const venue = venueById(venueId);
    const updated = callbacks.onVenue?.({
      venueId,
      state: result.state,
      cash: result.cash,
      reputation: result.reputation,
      xp: result.xp,
    });
    if (updated) {
      save = updated;
      hud.setSave(save);
    }
    hud.showToast(result.line, 4);
    hud.showSubtitle(venue?.npc?.name || venue?.name || 'Midtown', result.line, 4.2);
    if (result.bookedRate) {
      hud.showToast(
        `Booked rate · ${result.bookedRate.label} · ${result.bookedRate.qualityLabel} · +$${result.bookedRate.cash}`,
        4.6,
      );
    }
    audio.success();
    if (action) {
      const career = callbacks.onCareerActivity?.({ venueId, action, day: cityDay, success });
      if (career?.save) {
        save = career.save;
        hud.setSave(save);
        if (career.milestones?.length) {
          hud.showToast(`Career milestone · ${career.milestones.map((item) => item.title).join(' · ')}`, 4.6);
        }
      }
      // The venue has already paid through its existing activity table. The
      // booking only records the commitment and its career consequence.
      const booking = callbacks.onBookingComplete?.({ venueId, action, day: cityDay, hour: cityHour, success, result });
      if (booking?.save) {
        save = booking.save;
        hud.setSave(save);
        if (booking.status === 'completed') {
          hud.showToast(`Booking played · ${booking.offer.venueName}${booking.following ? ` · +${booking.following} followers` : ''}`, 4.4);
        } else if (booking.status === 'failed') {
          hud.showToast('Booking missed. The room will remember.', 4.2);
        }
      }
    }
    // The take becomes a master in the portfolio: one track per settled
    // session, keyed by the session id, so a replay cannot clone it and a
    // reload cannot lose it.
    if (venueId === STUDIO_BOOKING_VENUE && action === 'session' && result.bookedRate) {
      const recorded = addSessionTrack(save, { result, day: cityDay, hour: cityHour });
      if (recorded.ok) {
        masterTrack = recorded.track;
        save =
          callbacks.onMusic?.({
            save: recorded.save,
            title: `Master cut · ${recorded.track.title}`,
            body: `${recorded.track.gradeLabel} · ${recorded.track.percent}% · ${recorded.track.beatLabel} · ${recorded.track.mixLabel}`,
            cityCallEvent:{family:'feature',site:'studio-808',key:'feature:'+recorded.track.id,
              score:recorded.track.percent,success:success===true,hour:cityHour},
            cityCallContext:freeCityCallContext(),
            section: 'jobs',
          }) || recorded.save;
        hud.setSave(save);
        hud.showToast(`Master cut · “${recorded.track.title}” · the release desk is at Northside`, 5);
        // Imani's brief is judged on the scored take, after the master exists:
        // the direction, the difference from the last record, and the quality.
        if (secondSingleExpects(save, 'take-cut')) {
          const stepped = noteSecondSingle('take-cut', {
            take: result.bookedRate.take,
            // The previous released record is what the brief must not repeat;
            // a rough take from last night is not a direction to differ from.
            previous: secondSingleReferenceMaster(save, recorded.track.id),
            trackId: recorded.track.id,
          });
          if (stepped?.ok) {
            // No delayed popup: a dialogue opened by something else would
            // swallow it and leave the mission unnamed forever. The console
            // and the release desk both offer the name on demand instead.
            hud.showToast('Imani is waiting on a name · press E at the console', 5.4);
          }
        }
      }
    }
    // A clean take is what earns the label meeting. The offer is written once,
    // at settlement, from the scored take — never from the phone or the log.
    if (venueId === STUDIO_BOOKING_VENUE && qualifiesForLabel(result.bookedRate?.take)) {
      const opened = unlockLabelOffer(save, { take: result.bookedRate.take, day: cityDay, hour: cityHour });
      if (opened.ok && !opened.already) {
        const persisted = callbacks.onLabelOffer?.({ save: opened.save, take: result.bookedRate.take, day: cityDay, hour: cityHour });
        save = persisted || opened.save;
        hud.setSave(save);
        hud.showToast('Northside heard the take · the label office is next door', 5.4);
      }
    }
    // Any work committed in this room settles a district job accepted for it —
    // an activity that passed an action, and the plain door/console shift,
    // which commits no action at all. The venue has already paid through its
    // own table; this only closes the job, once.
    settleOpportunityHere(venueId);
    syncPhone();
    return masterTrack;
  }

  /**
   * True while the run and scene that opened an async action are still live. A
   * mission start replaces the run; a door or scene swap replaces the scene.
   * Stale continuations must not advance, pay or narrate after either.
   */
  function stillLive(activeRun, activeScene) {
    return run === activeRun && currentSceneId === activeScene;
  }

  /**
   * The booking desk. Two rates, the player's own cash, and one slot a night —
   * the same wallet, career ladder and venue block every other room uses. The
   * outcome is mechanical: the day's session lock is cleared so the console can
   * be cut again, which is what hiring the room buys.
   */
  async function openStudioBooking() {
    if (hud.dialogueOpen) return;
    const sheet = studioBookingPrompt(save, { day: cityDay, hour: cityHour });
    if (sheet.action === 'closed') {
      hud.showToast(`Studio 808 is closed · doors ${sheet.read.hoursLabel}`, 3.4);
      return;
    }
    if (sheet.action === 'played') {
      hud.showToast(`Room played · ${sheet.read.booking.qualityLabel || 'take cut'} · the sheet opens tomorrow`, 3.8);
      hud.showSubtitle('Maya', 'You used the room. Come back when the desk opens.', 3.8);
      return;
    }
    if (sheet.action === 'booked') {
      hud.showToast(`Room booked · ${sheet.read.booking.label}`, 3.6);
      hud.showSubtitle('Maya', 'Your name is on the sheet. Cut the take and the desk pays the booked rate.', 3.8);
      noteSecondSingle('room-booked');
      return;
    }
    if (sheet.action === 'short') {
      hud.showToast(`The desk needs $${STUDIO_BOOKING_OPTIONS[0].cost}. You have $${sheet.read.cash}.`, 3.6);
      return;
    }
    const activeRun = run;
    const activeScene = currentSceneId;
    const choice = await hud.playDialogue({
      lines: [
        {
          speakerId: 'maya-osei',
          line: 'The desk takes the money and the room takes the time. Two hours or the night — the sheet is the same either way.',
        },
        { speakerId: null, line: `Cash on hand: $${sheet.read.cash}. Doors ${sheet.read.hoursLabel}.` },
        {
          speakerId: 'maya-osei',
          line: 'The desk pays the room back on the take. Book it, cut it tonight, and the sheet settles at the console.',
        },
      ],
      branch: {
        id: 'studio-808-booking',
        prompt: 'Studio 808 · booking desk',
        options: studioBookingOptions(save).map((option) => ({ id: option.id, label: option.label, response: option.response })),
      },
      speakerFor: speakerName,
    });
    if (!stillLive(activeRun, activeScene) || !choice) return;
    const booked = bookStudioRoom(save, { optionId: choice, day: cityDay, hour: cityHour });
    if (!booked.ok) {
      hud.showToast(booked.reason, 3.8);
      return;
    }
    const updated = callbacks.onStudioBooking?.({ save: booked.save, booking: booked });
    save = updated || booked.save;
    hud.setSave(save);
    hud.showToast(`Booked · ${booked.label} · +$${booked.bonus.cash} on the take`, 4.6);
    hud.showSubtitle('Maya', booked.line, 4.6);
    audio.success();
    noteSecondSingle('room-booked');
    syncPhone();
  }

  /**
   * Cut a take in the room that was paid for.
   *
   * The lane resolves with a scored take (or null when the player leaves the
   * console). The venue table still pays first and the booked rate still closes
   * the slot, so a retry, a reload or a second press on E cannot pay twice:
   * `lastActivityDay` is written by the same settlement that records `played`.
   */
  async function runBookedRecording(venue) {
    if (recordingOpen || hud.dialogueOpen) return;
    recordingOpen = true;
    const activeRun = run;
    const activeScene = currentSceneId;
    try {
      const take = await mountStudioTake({ root: hud.overlayRoot || container, audio });
      if (!stillLive(activeRun, activeScene)) return;
      if (!take) {
        hud.showToast('Console closed · the room is still booked', 3.6);
        return;
      }
      const state = readVenueState(save, venue.id);
      const result = payVenueActivity(venue.id, state, cityDay, cityHour, bookingNight(cityDay, cityHour));
      if (!result) {
        hud.showToast('The take is already on the sheet tonight. The desk opens again tomorrow.', 4);
        return;
      }
      const track = commitVenueOutcome(venue.id, result, 'session', true, take);
      if (take.dreamVideo && track) await playStudioMusicVideo(track);
    } finally {
      recordingOpen = false;
    }
  }

  function stageDisplaySettings() {
    return { ...save?.settings, reducedMotion: reducedMotion || save?.settings?.reducedMotion === true };
  }

  async function playStudioMusicVideo(track) {
    if (!qualifiesForVideo(track) || surrealVideoAbort) return;
    const activeRun = run, activeScene = currentSceneId;
    const abort = new AbortController();
    surrealVideoAbort = abort;
    // The dream set is the visible scene. Let its rhythm UI own the frame
    // budget, rather than rendering the hidden studio behind every beat.
    engine.suspendScene?.(true);
    try {
      const result = await mountSurrealVideo({
        // The native top layer owns pointer input; the HUD overlay underneath
        // deliberately ignores pointer events except on its own controls.
        root: document.body,
        track,
        mobileLow: engine.settings.mobile === true || ['mobile-low', 'performance'].includes(engine.profile),
        reducedMotion: stageDisplaySettings().reducedMotion,
        ultraRealistic: save?.settings?.realisticLighting === true,
        signal: abort.signal,
      });
      if (!result || destroyed || !stillLive(activeRun, activeScene)) return;
      const changed = callbacks.onSurrealVideo?.({ trackId:track.id, result });
      if (changed?.ok) {
        save = changed.save;
        hud.setSave(save);
      }
      hud.showToast(changed?.message || 'The video cut could not be saved.', 5);
    } finally {
      surrealVideoAbort = null;
      if (!destroyed) {
        engine.suspendScene?.(false);
        if (stillLive(activeRun, activeScene)) engine.renderer.domElement.focus?.();
      }
    }
  }

  /** The Northside meeting: hear the offer, sign it or keep the masters. */
  async function openLabelMeeting() {
    if (hud.dialogueOpen) return;
    const prompt = labelPrompt(save, { masters: readMusic(save).tracks.length });
    if (prompt.action === 'none') {
      hud.showToast('Northside has no appointment for you. Cut something they can hear.', 3.8);
      return;
    }
    if (prompt.action === 'release') {
      await openReleaseDesk();
      return;
    }
    if (prompt.action === 'signed' || prompt.action === 'passed') {
      hud.showToast(
        prompt.action === 'signed' ? 'Northside · signed. The advance cleared.' : 'Northside · you passed. The masters stayed yours.',
        4,
      );
      return;
    }
    const offer = prompt.labelState.offer;
    const advance = offer?.advance ?? 750;
    const activeRun = run;
    const activeScene = currentSceneId;
    const choice = await hud.playDialogue({
      lines: [
        {
          speakerId: NORTHSIDE_LABEL.contactId,
          line: `I heard the room cut. “${offer?.label || 'Clean take'}.” That is not a demo, that is a single.`,
        },
        {
          speakerId: NORTHSIDE_LABEL.contactId,
          line: `Northside puts $${advance} against it and takes it to radio. You keep the room; we take a cut of the record.`,
        },
        { speakerId: 'maya-osei', line: 'The advance is real. So is the paperwork. Your call, not mine.' },
      ],
      branch: {
        id: 'northside-offer',
        prompt: 'Northside Label & Management',
        options: [
          { id: 'sign', label: `Sign · $${advance} advance`, response: 'I will have the paperwork by the morning.' },
          { id: 'pass', label: 'Pass · keep the masters', response: 'Then it stays yours. I will remember that.' },
        ],
      },
      speakerFor: speakerName,
    });
    if (!stillLive(activeRun, activeScene) || !choice) return;
    const settled = choice === 'sign' ? signLabelDeal(save, {}) : passLabelDeal(save, {});
    if (!settled.ok) {
      hud.showToast(settled.reason, 3.6);
      return;
    }
    const updated = callbacks.onLabelDeal?.({ save: settled.save, result: settled, choice });
    save = updated || settled.save;
    hud.setSave(save);
    hud.showToast(
      choice === 'sign'
        ? `Signed · $${settled.cash} advance · +${settled.reputation} rep · career +${settled.careerXp} XP`
        : `Passed · the masters stay yours · +${settled.reputation} rep`,
      5.4,
    );
    hud.showSubtitle(choice === 'sign' ? characterById(NORTHSIDE_LABEL.contactId)?.name || 'Northside' : 'Maya', settled.line, 5);
    audio.success();
    syncPhone();
  }

  /**
   * PRESS HOUSE. Walk up, pick a released master, buy one campaign. The store
   * keeps the campaign and the city nights resolve it; this only spends the
   * money and starts the clock.
   */
  async function openPressHouse() {
    if (hud.dialogueOpen) return;
    const activeRun = run;
    const activeScene = currentSceneId;
    const desk = promotionPrompt(save, { day: cityDay });
    if (desk.action === 'empty') {
      await hud.playDialogue({
        lines: [
          {
            speakerId: PRESS_HOUSE.id,
            line: 'Nothing on the shelf, nothing to push. Put a record out through Northside or yourself — then we can work it.',
          },
        ],
        speakerFor: speakerName,
      });
      return;
    }
    if (desk.action === 'running') {
      const campaign = desk.running;
      const last = campaign.days.at(-1) || null;
      await hud.playDialogue({
        lines: [
          {
            speakerId: PRESS_HOUSE.id,
            line: `“${campaign.title}” is out on ${campaign.name.toLowerCase()} — $${campaign.cost}, ${campaign.nights} nights.`,
          },
          {
            speakerId: PRESS_HOUSE.id,
            line: last
              ? `${campaign.followers} followers so far, ${campaign.audience} people reached. Last night: ${last.followers} followers, ${last.audience} ears.`
              : `The first numbers land at midnight. ${campaign.followers} followers so far.`,
          },
        ],
        speakerFor: speakerName,
      });
      return;
    }
    const tracks = promotionTracks(save).slice(0, 4);
    const trackChoice = await hud.playDialogue({
      lines: [
        {
          speakerId: PRESS_HOUSE.id,
          line: 'PRESS HOUSE. The coffee is free, the campaign is not. Which record are we working?',
        },
        { speakerId: null, line: 'Only a released master can be pushed. The folder stays yours either way.' },
      ],
      branch: {
        id: 'press-house-track',
        prompt: 'PRESS HOUSE · released masters',
        options: [
          ...tracks.map((track) => ({
            id: `track:${track.id}`,
            label: `${track.title} · ${track.gradeLabel}, ${track.percent}% · audience ${track.audience}`,
            response: `“${track.title}” it is.`,
          })),
          // Looking is free: a player who only wanted to see the shelf can leave.
          { id: 'leave', label: 'Step away · work nothing tonight', response: 'The folder stays yours.' },
        ],
      },
      speakerFor: speakerName,
    });
    if (!stillLive(activeRun, activeScene) || !trackChoice || trackChoice === 'leave') return;
    const trackId = String(trackChoice).replace('track:', '');
    const selected = selectPromotionTrack(save, { trackId });
    if (!selected.ok) {
      hud.showToast(selected.reason, 3.8);
      return;
    }
    // The pick is saved before the money is: walking away still remembers it.
    save = callbacks.onPromotion?.({ save: selected.save }) || selected.save;
    hud.setSave(save);
    const track = selected.track;
    const campaignChoice = await hud.playDialogue({
      lines: [
        {
          speakerId: PRESS_HOUSE.id,
          line: `“${track.title}” — ${track.percent}% take. A stronger record travels further on the same money.`,
        },
        {
          speakerId: null,
          line: `Cash on hand: $${save.profile?.cash || 0}. Campaigns start tonight and settle at midnight, one night at a time.`,
        },
      ],
      branch: {
        id: 'press-house-campaign',
        prompt: 'PRESS HOUSE · choose the campaign',
        options: [
          ...PRESS_CAMPAIGNS.map((campaign) => ({
            id: `campaign:${campaign.id}`,
            label: `${campaign.name} · $${campaign.cost} · ${campaign.days} nights · ${campaign.risk}`,
            response: campaign.line,
          })),
          // The selection is already saved; declining costs nothing and keeps it.
          { id: 'leave', label: 'Not tonight · no campaign', response: 'No campaign. The record stays as it is.' },
        ],
      },
      speakerFor: speakerName,
    });
    if (!stillLive(activeRun, activeScene) || !campaignChoice || campaignChoice === 'leave') return;
    const campaignId = String(campaignChoice).replace('campaign:', '');
    const started = startCampaign(save, { trackId, campaignId, day: cityDay });
    if (!started.ok) {
      hud.showToast(started.reason, 4);
      return;
    }
    save = callbacks.onPromotion?.({ save: started.save, campaign: started.campaign, line: started.line }) || started.save;
    hud.setSave(save);
    hud.showToast(
      `Campaign bought · ${started.template.name} · $${started.template.cost} · ${started.template.days} nights`,
      5,
    );
    hud.showSubtitle(PRESS_HOUSE.name, started.line, 5.4);
    audio.success();
    syncPhone();
  }

  /**
   * The release desk. One master, one decision, and the same wallet after:
   * keep it, release it yourself, or hand it to Northside for the deal's
   * royalty. Promotion lives at PRESS HOUSE, not on this desk.
   */
  async function openReleaseDesk() {
    if (hud.dialogueOpen) return;
    // The desk can name the master too, so a player who walked away from the
    // console still has a second way in. An unnamed master is not released.
    if (secondSingleExpects(save, 'master-named')) {
      await runSecondSingleNaming();
      if (secondSingleExpects(save, 'master-named')) return;
    }
    const desk = releaseDesk(save);
    if (!desk.track) {
      hud.showToast('Every master in the folder is out. Cut another take at Studio 808.', 4);
      return;
    }
    const activeRun = run;
    const activeScene = currentSceneId;
    const lines = [];
    const options = [];
    if (desk.track) {
      lines.push({
        speakerId: NORTHSIDE_LABEL.contactId,
        line: `“${desk.track.title}.” ${desk.track.gradeLabel}, ${desk.track.percent}%, recorded night ${desk.track.recordedDay}. The master is in your name until you say otherwise.`,
      });
      if (desk.followUp) {
        lines.push({
          speakerId: NORTHSIDE_LABEL.contactId,
          line:
            desk.followUp.line ||
            `The first record moved. Northside is covering the next room and paying ${desk.rate}% on the follow-up.`,
        });
      }
      if (desk.signed) {
        lines.push({
          speakerId: NORTHSIDE_LABEL.contactId,
          line: `Northside takes the master and pays you ${desk.rate}% of what the record earns, every night it earns. Or release it yourself and keep all of a smaller number.`,
        });
        options.push({
          id: 'northside',
          label: desk.followUp
            ? `Release through Northside · ${desk.rate}% follow-up, this master only`
            : `Release through Northside · ${desk.rate}% royalty`,
          response: 'Then it is a Northside record.',
        });
      } else {
        lines.push({
          speakerId: NORTHSIDE_LABEL.contactId,
          line: 'No deal on the table, so no Northside release. You can still put it out yourself and keep the master.',
        });
      }
      options.push({ id: 'independent', label: 'Release it independently · keep the master', response: 'Your name, your master, your room.' });
      options.push({ id: 'keep', label: 'Keep the master unreleased', response: 'It stays in the folder until you say otherwise.' });
    }
    const choice = await hud.playDialogue({
      lines,
      branch: { id: 'northside-release', prompt: 'Northside · release desk', options },
      speakerFor: speakerName,
    });
    if (!stillLive(activeRun, activeScene) || !choice || choice === 'keep') return;

    const released = releaseTrack(save, { trackId: desk.track.id, channel: choice, day: cityDay, hour: cityHour });
    if (!released.ok) {
      hud.showToast(released.reason, 3.8);
      return;
    }
    save =
      callbacks.onMusic?.({
        save: released.save,
        title: `Released · ${released.track.title}`,
        body: released.line,
        cityCallEvent:{family:'release',site:'northside',key:'release:'+released.track.id,success:true},
        cityCallContext:freeCityCallContext(),
        section: 'jobs',
      }) || released.save;
    hud.setSave(save);
    hud.showToast(
      choice === 'northside'
        ? `Released · “${released.track.title}” · Northside owns the master · ${released.rate}% comes back`
        : `Released · “${released.track.title}” · the master stays yours`,
      5.4,
    );
    hud.showSubtitle(characterById(NORTHSIDE_LABEL.contactId)?.name || 'Northside', released.line, 5);
    audio.success();
    syncPhone();
  }

  async function runVenueActivity(venue) {
    // THE CROWN runs a multi-phase live event through its own session loop.
    if (venue.id === 'the-crown') {
      await runCrownShow(venue);
      return;
    }
    // A booked circuit room is a live set, not the generic activity table.
    if (isCircuitVenue(venue.id)) {
      const booking = circuitBookingFor(save, { venueId: venue.id, day: cityDay, hour: cityHour });
      if (booking) {
        await runCircuitNight(venue, booking);
        return;
      }
    }
    // A room the player paid for is a recording, not a dialogue: the take lane
    // opens at the console and the result settles through the booked rate.
    if (venue.id === STUDIO_BOOKING_VENUE) {
      const sheet = studioBookingPrompt(save, { day: cityDay, hour: cityHour });
      if (sheet.action === 'booked') {
        await runBookedRecording(venue);
        return;
      }
    }
    const state = readVenueState(save, venue.id);
    const night = bookingNight(cityDay, cityHour);
    const plan = planVenueActivity(venue.id, state, cityDay, night);
    const activeRun = run;
    const activeScene = currentSceneId;
    await runVenueActivityBranch({
      plan,
      venue,
      hud,
      playDialogue: (args) => hud.playDialogue(args),
      speakerName,
      openSequencer,
      isLive: () => stillLive(activeRun, activeScene),
      pay: () => payVenueActivity(venue.id, state, cityDay, cityHour, night),
      commit: (result, action, success) => commitVenueOutcome(venue.id, result, action, success),
    });
  }

  function setCrownShowHud(stepIndex) {
    if (!crownShowMission || !crownShowRun) return;
    crownShowRun = { ...crownShowRun, stepIndex };
    hud.setMission(crownShowMission, crownShowRun);
  }

  /**
   * The Crown's live event. One night is a doors decision, a three-cue set and
   * an encore answer, then one settlement through the shared venue/career save.
   */
  /**
   * The setlist is chosen from released masters, one song at a time, and can be
   * abandoned at any point before the doors open. Nothing is charged for a set.
   */
  /**
   * One setlist picker for every room: The Crown and the Live Circuit choose
   * released masters the same way, with each promoter's own minimum and cap.
   */
  async function pickPerformanceSetlist({
    heading,
    formatTitle,
    speakerId,
    minSongs = 1,
    maxSongs = CROWN_SETLIST_MAX,
    check,
    requiredNewest = false,
  }) {
    const options = crownSetlistOptions(save);
    if (!options.length) {
      hud.showToast(`${heading} wants songs people can hear. Release a master first.`, 4.2);
      return null;
    }
    const required = requiredNewest ? options.find((track) => track.newest) : null;
    const chosen = [];
    for (;;) {
      const remaining = options.filter((track) => !chosen.includes(track.id));
      const picked = chosen
        .map((id) => options.find((track) => track.id === id))
        .filter(Boolean);
      const left = Math.min(maxSongs, CROWN_SETLIST_MAX) - picked.length;
      const status = picked.length
        ? `So far: ${picked.map((track) => `“${track.title}”`).join(', ')}. ${left} slot${left === 1 ? '' : 's'} left.`
        : `${formatTitle}. Released songs only — the room does not know the folder. What are we playing?`;
      const missingNewest = required && !picked.some((track) => track.id === required.id);
      const detail = `A set is ${Math.min(maxSongs, CROWN_SETLIST_MAX)} songs and ${CROWN_SET_SECONDS} seconds, at least ${minSongs}. One drop per song.${
        missingNewest ? ` This bill needs your newest release, “${required.title}”, in the set.` : ''
      }`;
      // One click per song: picking a master is the whole action, and the set is
      // only closed by the named Finish option or abandoned by Step away.
      const choice = await hud.choose({
        speaker: speakerName(speakerId),
        line: status,
        detail,
        options: [
          ...remaining.map((track) => ({
            id: `song:${track.id}`,
            label: `${track.title} · ${track.percent}% · audience ${track.audience}${
              required && track.id === required.id ? ' · newest · required' : ''
            }`,
          })),
          ...(picked.length >= minSongs
            ? [
                {
                  id: 'start-set',
                  label: `Finish set · ${picked.length} song${picked.length === 1 ? '' : 's'} · ${CROWN_SET_SECONDS}s`,
                },
              ]
            : []),
          { id: 'leave', label: 'Step away · no show tonight' },
        ],
      });
      if (!choice || choice === 'leave') return null;
      if (choice === 'start-set') {
        const checked = check(chosen);
        if (!checked.ok) {
          // A rejected set is said out loud and the picker stays open.
          hud.showToast(`Set rejected — ${checked.reason}`, 4.4);
          continue;
        }
        return checked.tracks;
      }
      const id = String(choice).replace('song:', '');
      if (!chosen.includes(id)) chosen.push(id);
      if (chosen.length >= Math.min(maxSongs, CROWN_SETLIST_MAX)) {
        const checked = check(chosen);
        if (checked.ok) return checked.tracks;
        // Do not drop a full set silently: name the miss and hand the last pick
        // back so the required master can still be chosen.
        hud.showToast(`Set rejected — ${checked.reason}`, 4.4);
        chosen.pop();
      }
    }
  }

  function pickCrownSetlist(plan) {
    return pickPerformanceSetlist({
      heading: 'THE CROWN',
      formatTitle: plan.format.title,
      speakerId: 'ivy-sloane',
      check: (ids) => crownSetlistCheck(save, ids),
    });
  }

  async function runCrownShow(venue) {
    if (hud.dialogueOpen || crownShow) return;
    const plan = crownShowPlan(save, { day: cityDay, hour: cityHour });
    if (plan.status !== 'ready') {
      hud.showToast(plan.status === 'closed' ? `${venue.name} is closed · doors ${venueHoursLabel(venue)}` : 'Tonight’s show is already done.', 3.4);
      return;
    }
    const activeRun = run;
    const activeScene = currentSceneId;
    const setlist = await pickCrownSetlist(plan);
    if (!stillLive(activeRun, activeScene) || !setlist) return;
    const timeline = crownPerformanceTimeline(setlist);
    const soldOut = plan.demand >= plan.capacity;
    const choice = await hud.playDialogue({
      lines: [
        {
          speakerId: 'ivy-sloane',
          line: `${plan.format.title}. ${soldOut ? 'The list is over capacity' : `${plan.demand} on the list`} and ${plan.capacity} seats. How do we open it?`,
        },
        { speakerId: 'nia-bellamy', line: `The queue is already singing the second song. Give them a room they can feel.` },
        { speakerId: null, line: 'No free list. Not tonight.' },
      ],
      branch: {
        id: 'crown-show-doors',
        prompt: plan.format.bill,
        options: CROWN_DOOR_OPTIONS.map((option) => ({ id: option.id, label: option.label })),
      },
      speakerFor: speakerName,
    });
    if (!stillLive(activeRun, activeScene)) return;
    if (!choice) {
      hud.showToast('The doors stay shut. Ivy puts the list back in her pocket.', 3.4);
      return;
    }
    const doors = crownShowDoors(plan, choice);
    crownShow = {
      plan,
      doors,
      phase: 'doors',
      attendance: 0,
      energy: doors.energy,
      cues: 0,
      songs: timeline.songs,
      timeline,
      songIndex: 0,
      accuracy: 0,
      accuracySum: 0,
      cueCount: 0,
    };
    crownShowMission = { title: plan.format.title, objectives: [] };
    crownShowRun = {
      steps: [
        { objectiveId: 'crown-doors', label: 'Open the doors' },
        { objectiveId: 'crown-set', label: `Play the ${setlist.length}-song set` },
        { objectiveId: 'crown-encore', label: 'Answer the room' },
      ],
      stepIndex: 0,
    };
    hud.setMission(crownShowMission, crownShowRun);
    sceneInfo.setShowState?.({ phase: 'doors', attendance: 0, energy: doors.energy, cue: 0 });
    hud.showTutorial(
      `${plan.format.title} · ${doors.sold} tickets sold. Set: ${setlist.map((track) => `“${track.title}”`).join(' · ')}. Walk to the FOH desk and press E to open the doors.`,
      7,
    );
    hud.showSubtitle('Ivy', `${doors.sold} sold. The queue is at the kerb. Call it when you are ready.`, 4.4);
    audio.blip(600, 0.08, 'triangle', 0.1);
  }

  /** The live-event objective loop, owned by the Crown room while a show runs. */
  function runCrownShowObjectives(delta) {
    if (!crownShow) return false;
    const points = sceneInfo?.showPoints;
    if (!points) return false;
    const show = crownShow;
    if (show.phase === 'doors') {
      const point = points.foh;
      const near = distance(player, point) <= point.radius;
      setPrompt(
        near
          ? `Press E to open the doors · ${show.doors.sold} sold`
          : `Open the doors at FOH · ${Math.round(distance(player, point))} m`,
      );
      if (near && interactPressed) {
        show.phase = 'set';
        show.attendance = show.doors.sold;
        sceneInfo.setShowState?.({ phase: 'set', attendance: show.attendance, energy: show.energy, cue: 0 });
        setCrownShowHud(1);
        hud.showToast(`${show.doors.sold} through the doors · $${show.doors.ticketRevenue} at the gate.`, 4.4);
        hud.showSubtitle('Ivy', `${show.doors.sold} in. The room is yours.`, 4);
        audio.success();
      }
      return true;
    }
    if (show.phase === 'set') {
      const point = points.stage;
      const near = distance(player, point) <= point.radius;
      setPrompt(near ? `Press E to take the stage · ${show.attendance} in the room` : 'Return to the stage mark to start the set');
      if (near && interactPressed) {
        show.phase = 'playing';
        crownShowElapsed = 0;
        crownCueIndex = -1;
        crownCueHit = false;
        sceneInfo.setShowState?.({ phase: 'playing', attendance: show.attendance, energy: show.energy, cue: 0 });
        hud.showToast('House lights down. Three cues. Do not miss the last one.', 4);
        audio.blip(520, 0.12, 'triangle', 0.12);
      }
      return true;
    }
    if (show.phase === 'playing') {
      crownShowElapsed += delta;
      const total = show.timeline?.seconds || CROWN_SET_SECONDS;
      const song = crownSongAt(show.songs, crownShowElapsed);
      const cue = crownCueAt(show.songs, crownShowElapsed);
      const cueKey = cue ? cue.songIndex : -1;
      if (song && song.index !== crownCueIndex) {
        crownCueIndex = song.index;
        hud.showSubtitle(show.plan.format.title, `“${song.title}” · ${song.percent}% master`, 2.4);
        audio.blip(680, 0.06, 'triangle', 0.05);
      }
      // A drop that passes unhit costs the room momentum exactly once.
      show.songs.forEach((entry) => {
        if (!entry.resolved && crownShowElapsed > entry.cue + entry.window) {
          entry.resolved = true;
          show.energy = Math.max(0, show.energy - 5);
        }
      });
      show.energy = Math.max(0, show.energy - delta * 1.1);
      let pulse = 0;
      if (cue && interactPressed && !cue.song.resolved) {
        hitCrownCue(cue);
        pulse = 1;
      }
      sceneInfo.setShowState?.({
        phase: 'playing',
        attendance: show.attendance,
        energy: show.energy,
        cue: cue ? cue.songIndex : Math.max(0, show.songIndex),
        pulse,
      });
      setPrompt(
        cue
          ? `Press E — drop · “${cue.song.title}”`
          : song
            ? `“${song.title}” · hold the room · ${Math.max(0, Math.ceil(total - crownShowElapsed))}s`
            : 'Hold the room',
      );
      if (crownShowElapsed >= total) {
        show.accuracy = show.cueCount ? show.accuracySum / show.songs.length : 0;
        show.phase = 'encore';
        sceneInfo.setShowState?.({ phase: 'encore', attendance: show.attendance, energy: show.energy, cue: 0 });
        setCrownShowHud(2);
        hud.showTutorial('Set closed. The room wants one more. Press E at the stage mark to answer.', 7);
        hud.showSubtitle('Ivy', 'They are not leaving. The house lights are still down.', 4.4);
      }
      return true;
    }
    if (show.phase === 'encore') {
      const point = points.stage;
      const near = distance(player, point) <= point.radius;
      setPrompt(near ? 'Press E to answer the room' : 'Return to the stage mark for the encore call');
      if (near && interactPressed) answerCrownEncore();
      return true;
    }
    setPrompt(null);
    return true;
  }

  /** The one cue handler: the live set and the deterministic stepper share it. */
  function hitCrownCue(cue) {
    if (!crownShow || !cue || cue.song.resolved) return null;
    cue.song.resolved = true;
    crownShow.cues += 1;
    crownShow.cueCount += 1;
    crownShow.accuracySum += Math.max(0, cue.accuracy);
    crownShow.energy = Math.min(100, crownShow.energy + 8 + cue.accuracy * 12 + cue.song.percent * 0.06);
    hud.showToast(`Drop hit · “${cue.song.title}” · ${Math.round(cue.accuracy * 100)}% timing`, 2.2);
    audio.success();
    return { song: cue.song.title, accuracy: cue.accuracy };
  }

  async function answerCrownEncore() {
    if (!crownShow || crownShow.phase !== 'encore') return;
    const show = crownShow;
    const activeRun = run;
    const activeScene = currentSceneId;
    const choice = await hud.playDialogue({
      lines: [
        { speakerId: 'ivy-sloane', line: 'They are still here. Voss is still in the box. What do you give them?' },
        { speakerId: 'nia-bellamy', line: 'One more, or the last one. Do not give them both.' },
      ],
      branch: {
        id: 'crown-show-encore',
        prompt: 'The room is still here.',
        options: [
          { id: 'encore', label: 'Give them the encore' },
          { id: 'close', label: 'Close on the last song' },
          { id: 'thank', label: 'Thank the room and leave' },
        ],
      },
      speakerFor: speakerName,
    });
    if (!stillLive(activeRun, activeScene) || !crownShow) return;
    await settleCrownNight(choice === 'encore');
  }

  /**
   * Close the Crown night through one settlement path. The encore dialogue and
   * the deterministic QA stepper both arrive here, so the paid numbers and the
   * safeguards are the same ones a player gets.
   */
  async function settleCrownNight(encore) {
    if (!crownShow || crownShow.phase !== 'encore') return null;
    const show = crownShow;
    const settled = applyCrownShow(save, { plan: show.plan, show, encore, at: Date.now() });
    if (!settled) {
      hud.showToast('The Crown could not close the night. Nothing was paid.', 3.4);
      return;
    }
    const persisted = callbacks.onCrownShow?.({ save: settled.save, result: settled.result, cityCallContext:freeCityCallContext() });
    save = persisted || settled.save;
    hud.setSave(save);
    const booking = callbacks.onBookingComplete?.({
      venueId: 'the-crown',
      action: 'perform',
      day: cityDay,
      hour: cityHour,
      success: true,
      result: settled.result,
    });
    if (booking?.save) {
      save = booking.save;
      hud.setSave(save);
    }
    const result = settled.result;
    resetCrownShow();
    sceneInfo.setShowState?.({ phase: 'afterglow', attendance: result.sold, energy: Math.max(20, result.quality), cue: 0 });
    hud.setMission(mission, run);
    syncPhone();
    hud.showToast(
      `${result.sold} in · ${result.crowd?.label || 'Warm'} crowd · score ${result.quality} · $${result.cash} · +${result.reputation} rep · +${result.following} followers${
        result.guarantee ? ` · $${result.guarantee} guarantee` : ''
      }`,
      6.6,
    );
    hud.showSubtitle('Ivy', result.line, 5.2);
    if (result.headliner) {
      hud.showToast('Crown headliner unlocked · Ivy has a headline booking for you.', 5.6);
    }
    audio.success();
    return result;
  }

  /**
   * A booked circuit room is played, not auto-paid: the promoter's set size,
   * the same released-master picker, the same timed drops, then a settlement.
   */
  async function runCircuitNight(venue, booking) {
    if (hud.dialogueOpen || circuitShow || crownShow) return;
    const gig = circuitGig(save, { venueId: venue.id, day: cityDay, hour: cityHour });
    if (!gig.ok) {
      hud.showToast(gig.reason, 4);
      return;
    }
    const activeRun = run;
    const activeScene = currentSceneId;
    const setlist = await pickPerformanceSetlist({
      heading: venue.name.toUpperCase(),
      formatTitle: booking.support ? `Support · ${gig.headliner}` : `${booking.title} · ${gig.promoter.name}`,
      speakerId: gig.promoter.id,
      minSongs: gig.minSongs,
      maxSongs: gig.maxSongs,
      check: (ids) => circuitSetlistCheck(save, { venueId: venue.id, trackIds: ids }),
      requiredNewest: !!gig.support?.newestRequired,
    });
    if (!stillLive(activeRun, activeScene) || !setlist) return;
    const timeline = crownPerformanceTimeline(setlist);
    const startEnergy = Math.max(
      35,
      Math.min(88, 45 + Math.round((Number(booking.audience) || 120) / 40) + Math.min(12, Math.round((Number(save.profile?.reputation) || 0) / 8))),
    );
    circuitShow = {
      venue,
      booking,
      gig,
      songs: timeline.songs,
      timeline,
      energy: startEnergy,
      elapsed: 0,
      cues: 0,
      cueCount: 0,
      accuracySum: 0,
      phase: 'stage',
    };
    hud.setMission(
      { title: booking.title, objectives: [] },
      { steps: [{ objectiveId: 'circuit-set', label: `Play ${setlist.length} songs at ${venue.name}` }], stepIndex: 0 },
    );
    hud.showTutorial(
      booking.support
        ? `${venue.name} · opening for ${gig.headliner}. Walk to the stage mark and press E.`
        : `${venue.name} · ${booking.title}. Walk to the stage mark and press E.`,
      7,
    );
    hud.showSubtitle(
      booking.support ? gig.headliner : gig.promoter.name,
      booking.support ? gig.headlinerLine : gig.conditions,
      5.4,
    );
    syncPhone();
  }

  function hitCircuitCue(cue) {
    if (!circuitShow || !cue || cue.song.resolved) return null;
    cue.song.resolved = true;
    circuitShow.cues += 1;
    circuitShow.cueCount += 1;
    circuitShow.accuracySum += Math.max(0, cue.accuracy);
    circuitShow.energy = Math.min(100, circuitShow.energy + 8 + cue.accuracy * 12 + cue.song.percent * 0.06);
    hud.showToast(`Drop hit · “${cue.song.title}” · ${Math.round(cue.accuracy * 100)}% timing`, 2.2);
    audio.success();
    return { song: cue.song.title, accuracy: cue.accuracy };
  }

  function settleCircuitNight() {
    if (!circuitShow || circuitShow.phase !== 'playing') return null;
    const show = circuitShow;
    show.accuracy = show.cueCount ? show.accuracySum / show.songs.length : 0;
    const settled = applyCircuitShow(save, {
      venueId: show.venue.id,
      bookingId: show.booking.id,
      show,
      at: Date.now(),
    });
    if (!settled) {
      hud.showToast('The room could not close the night. Nothing was paid.', 3.6);
      resetCircuitShow();
      hud.setMission(mission, run);
      return null;
    }
    save = callbacks.onCircuitShow?.({ save: settled.save, result: settled.result, booking: settled.booking, cityCallContext:freeCityCallContext() }) || settled.save;
    hud.setSave(save);
    const result = settled.result;
    resetCircuitShow();
    sceneInfo.setShowState?.({ phase: 'afterglow', attendance: show.booking.audience, energy: Math.max(20, result.score), cue: 0 });
    hud.setMission(mission, run);
    syncPhone();
    hud.showToast(
      `${result.support ? `${result.headliner} · ` : ''}${result.venueName} · ${result.crowd.label} crowd · score ${result.score} · $${result.cash}${
        result.success ? '' : ' · guarantee withheld'
      } · +${result.reputation} rep${result.followers ? ` · +${result.followers} followers` : ''}`,
      6.6,
    );
    hud.showSubtitle(result.support ? result.headliner : result.promoter, result.crowd.line, 5.2);
    if (result.success) audio.success();
    return result;
  }

  async function talkUptownPromoter(venue,plan) {
    if (uptownOfferOpen || hud.dialogueOpen) return;
    uptownOfferOpen=true;
    const boundScene=sceneInfo;
    const club=plan.club;
    try {
      const ready=plan.status==='ready';
      const label=plan.resident?'Plan tonight’s residency':'Audition for a residency';
      const brief=ready
        ? (plan.resident ? 'Your name is still on the artist list. Give the regulars a set to remember.' : club.invite)
        : plan.status==='need-releases' ? 'I need at least two released singles before I can give you a set.'
          : plan.status==='played' ? 'You are already on tonight’s sheet. The next late-night slot opens tomorrow.'
            : 'Come back when the club is open.';
      const choice=await hud.choose({
        speaker:club.promoter,line:brief,
        detail:ready ? `${plan.threshold}+ crowd score · $${plan.pay} if you hold the floor · two or three songs` : club.greenRoom,
        options:[...(ready?[{id:'prepare',label}]:[]),{id:'leave',label:'Step away'}],
      });
      if (choice!=='prepare' || destroyed || sceneInfo!==boundScene || currentMissionId) return;
      const setlist=await pickPerformanceSetlist({
        heading:venue.name,formatTitle:plan.title,speakerId:club.promoterId,minSongs:plan.minSongs,
        maxSongs:plan.maxSongs,check:ids=>residencySetlist(save,ids),
      });
      if (!setlist || destroyed || sceneInfo!==boundScene || currentMissionId) return;
      const timeline=crownPerformanceTimeline(setlist);
      uptownSet={timeline,trackIds:setlist.map(t=>t.id),cueElapsed:setlist.map(()=>null),
        phase:'stage',elapsed:0,lastSong:-1,energy:34};
      hud.showToast(`Setlist ready · ${setlist.length} tracks · head to the stage.`,3.5);
    } finally {
      uptownOfferOpen=false;
    }
  }

  function rideArenaLift(target) {
    const {x,y,z,heading}=ARENA_LIFT_LANDINGS[target];
    player={...player,x,y,z,heading,speed:0};
    footYaw=heading;
    footState={x,y,z,vy:0,grounded:true};
    playerMesh?.position.set(x,y,z);
    if(playerMesh)playerMesh.rotation.y=heading;
    orbitYaw=0;
    navTarget=null;
    audio.door?.();
    updateCamera(1/60,true);
    drawMap();
    hud.showToast(target==='roof'?'Rooftop VIP Lounge · Charlotte skyline':'Uptown Arena · show floor',3);
  }

  function uptownClubObjectives(venue,delta) {
    const club=uptownClub(venue.id);
    if (!club) return;
    const open=isVenueOpen(venue,cityHour);
    const ledger=save.world?.venues?.[venue.id]?.residency;
    const night=bookingNight(cityDay,cityHour);
    const vip=Number.isSafeInteger(ledger?.joinedOn)&&ledger.joinedOn>0&&ledger.joinedOn<=night;
    const show=uptownSet;
    if (show?.phase==='playing') {
      show.elapsed+=delta;
      const song=crownSongAt(show.timeline.songs,show.elapsed);
      if (song && song.index!==show.lastSong) {
        show.lastSong=song.index;
        hud.showSubtitle(venue.name,`“${song.title}” · one drop per song`,2.5);
      }
      const cue=crownCueAt(show.timeline.songs,show.elapsed);
      const near=distance(player,venue.activity)<=venue.activity.radius;
      const ready=near && cue && show.cueElapsed[cue.songIndex]===null;
      setPrompt(!near ? 'Return to the stage to hit the drops' : ready ? `Press E — drop · “${cue.song.title}”` :
        (song ? `“${song.title}” · hold the floor · ${Math.max(0,Math.ceil(show.timeline.seconds-show.elapsed))}s` : `Finish the set · ${venue.name}`));
      if (ready && interactPressed) {
        interactPressed=false;
        show.cueElapsed[cue.songIndex]=show.elapsed;
        show.energy=Math.min(95,show.energy+18+Math.round(cue.accuracy*8));
        sceneInfo.uptown.setPerformance('playing',show.energy,{ singalong:true, reducedMotion:reduceItemMotion() });
        if (show.energy>=60) hud.showSubtitle('Crowd','♪ Hey! Hey! We’re with you! ♪',1.45);
        audio.blip(465,.11,'triangle',.10);
        hud.showToast(`Drop hit · “${cue.song.title}”`,1.2);
        streetActionReactions.pulse('performance',player,show.energy/100);
      }
      if (show.elapsed>=show.timeline.seconds) {
        const settled=callbacks.onUptownShow?.({
          venueId:venue.id,startedDay:show.startedDay,startedHour:show.startedHour,
          trackIds:show.trackIds,cueElapsed:show.cueElapsed,
        });
        uptownSet=null;
        if (!settled?.ok) {
          sceneInfo.uptown.setPerformance('idle');
          hud.showToast(settled?.reason || 'Set could not be saved. Nothing was paid.',4.5);
          return;
        }
        save=settled.save;
        hud.setSave(save);
        sceneInfo.uptown.setPerformance('afterglow',settled.result.score);
        const result=settled.result;
        const perk=result.earnedVIP?' · residency earned · VIP backstage unlocked':'';
        hud.showToast(`${venue.name} · ${result.score}/100 · ${result.success ? '$'+result.cash+' paid' : 'No payout'}${perk}`,5.5);
        hud.showSubtitle(club.promoter,result.earnedVIP?`You’re on the list now. ${club.greenRoom} is yours to visit.` :
          result.success?'The crowd stayed. Same slot next night.':'Bring it back tomorrow and land the drops.',4.2);
        syncPhone();
      }
      return;
    }
    if (sceneInfo.uptown.arena) {
      if (player.y>ROOF_HEIGHT-.45) {
        if(distance(player,ROOF_LIFT)<=ROOF_LIFT.radius) {
          setPrompt('Press E to ride the lift down to Uptown Arena');
          if (interactPressed) { interactPressed=false; rideArenaLift('arena'); }
        } else if(distance(player,ROOF_VIEW)<=ROOF_VIEW.radius) {
          setPrompt('Press E to take in the Charlotte skyline');
          if(interactPressed) {
            interactPressed=false;
            hud.showSubtitle('Rooftop VIP Lounge','The Uptown skyline looks different after every show.',4);
          }
        } else setPrompt(null);
        return;
      }
      if(distance(player,ARENA_LIFT)<=ARENA_LIFT.radius) {
        setPrompt(vip?'Press E to take the lift to Rooftop VIP Lounge':'Rooftop VIP Lounge · earn an Uptown Arena residency');
        if(vip && interactPressed){interactPressed=false;rideArenaLift('roof');}
        return;
      }
    }
    if (!sceneInfo.uptown.arena && distance(player,UPTOWN_VIP_LOUNGE)<=UPTOWN_VIP_LOUNGE.radius && vip) {
      setPrompt(`Press E · ${club.greenRoom}`);
      if (interactPressed) {
        interactPressed=false;
        hud.showSubtitle(club.promoter,`Welcome backstage, resident. Tonight’s room belongs to the artists.`,4.2);
      }
      return;
    }
    if (!sceneInfo.uptown.arena && distance(player,UPTOWN_VIP_DOOR)<=UPTOWN_VIP_DOOR.radius) {
      setPrompt(!vip ? 'VIP backstage · earn a residency to get on the list' :
        player.x>7.45 ? 'Press E to open the door to the dance floor' : 'Press E to unlock VIP backstage');
      if (vip && interactPressed) {
        interactPressed=false;
        sceneInfo.uptown.setVipDoor(true);
        audio.door();
        hud.showToast(`VIP cleared · ${club.greenRoom}`,3);
      }
      return;
    }
    if (distance(player,venue.activity)<=venue.activity.radius) {
      const ready=show?.phase==='stage' && open && !(ledger?.lastNight>=night);
      setPrompt(ready ? 'Press E to play your Uptown set' : `Visit ${club.promoter} at the residency desk first`);
      if (ready && interactPressed) {
        interactPressed=false;
        show.phase='playing';
        show.elapsed=0;
        show.startedDay=cityDay;
        show.startedHour=cityHour;
        sceneInfo.uptown.setPerformance('playing',show.energy);
        hud.showToast('One drop per song. Follow the cue on screen.',3.2);
      }
      return;
    }
    if (distance(player,UPTOWN_PROMOTER_DESK)<=UPTOWN_PROMOTER_DESK.radius && open) {
      setPrompt(`Press E to talk residency with ${club.promoter}`);
      if (interactPressed) {
        interactPressed=false;
        void talkUptownPromoter(venue,residencyPlan(save,{venueId:venue.id,day:cityDay,hour:cityHour}));
      }
      return;
    }
    setPrompt(open ? null : `Show floor closed · doors ${venueHoursLabel(venue)}`);
  }

  function runCircuitObjectives(delta) {
    const show = circuitShow;
    if (!show) return false;
    const venue = show.venue;
    if (show.phase === 'stage') {
      const point = venue.activity;
      const near = distance(player, point) <= point.radius;
      setPrompt(near ? `Press E to take the stage · ${show.booking.title}` : `Return to the stage mark · ${venue.name}`);
      if (near && interactPressed) {
        show.phase = 'playing';
        show.elapsed = 0;
        hud.showToast('House lights down. One drop per song.', 3.4);
        audio.blip(520, 0.12, 'triangle', 0.12);
      }
      return true;
    }
    if (show.phase === 'playing') {
      show.elapsed += delta;
      const total = show.timeline?.seconds || CROWN_SET_SECONDS;
      const song = crownSongAt(show.songs, show.elapsed);
      const cue = crownCueAt(show.songs, show.elapsed);
      if (song && song.index !== crownCueIndex) {
        crownCueIndex = song.index;
        hud.showSubtitle(show.booking.title, `“${song.title}” · ${song.percent}% master`, 2.4);
      }
      show.songs.forEach((entry) => {
        if (!entry.resolved && show.elapsed > entry.cue + entry.window) {
          entry.resolved = true;
          show.energy = Math.max(0, show.energy - 5);
        }
      });
      show.energy = Math.max(0, show.energy - delta * 1.1);
      let pulse = 0;
      if (cue && interactPressed && !cue.song.resolved) {
        hitCircuitCue(cue);
        pulse = 1;
      }
      sceneInfo.setShowState?.({
        phase: 'playing',
        attendance: show.booking.audience,
        energy: show.energy,
        cue: cue ? cue.songIndex : Math.max(0, song?.index || 0),
        pulse,
      });
      setPrompt(
        cue
          ? `Press E — drop · “${cue.song.title}”`
          : song
            ? `“${song.title}” · hold the room · ${Math.max(0, Math.ceil(total - show.elapsed))}s`
            : 'Hold the room',
      );
      if (show.elapsed >= total) settleCircuitNight();
      return true;
    }
    setPrompt(null);
    return true;
  }

  /**
   * Moving Day, played inside the house.
   *
   * The anchors are ordinary interaction points: walk up, the prompt names the
   * step, E does it. Nothing here gates the world — every objective is optional
   * and the front door works whether or not the list is finished.
   */
  function activeSpectrumConnection(unit) {
    return !!unit && spectrumOnline(save,unit,sceneInfo?.playerFurnitureByUnit?.[unit]?.room?.items);
  }

  function decorateHomeUnit(allowSeated=false, fromPhone=false) {
    if (mode !== 'foot' || !footState.grounded || currentMissionId || (furnitureSeat&&!allowSeated) || cinematicPlayer?.active ||
        furnitureBuild || hud.paused || hud.dialogueOpen || (hud.phoneOpen&&!fromPhone) || photoMode ||
        cultureOpen() || streetballPanel || sequencerOpen || studioConsoleOpen || recordingOpen || stadiumDirector || completed || hud.state.completeOpen) return null;
    if(onChesterLot()){
      const x=player.x,z=familyLocalZ(player.z),unit=familyBuildUnitAt(x,z,homeRoomAt(x,z));
      if(unit)return unit;
    }
    if (currentSceneId === 'scene-apartments' && ownsBuildZone(save) && sceneInfo?.apartmentRooms?.some(room =>
        room.id === 'unit-2b' && player.x > room.minX && player.x < room.maxX && player.z > room.minZ && player.z < room.maxZ)) return '2b';
    if (currentSceneId === 'scene-venue-studio-808' && sceneInfo?.buildBuy) return '808';
    const property=storefrontIdFromScene(currentSceneId);
    if(property && ownsStorefront(save,property)) return storefrontUnit(property);
    return null;
  }

  function requestRoomBuild({fromPhone=false}={}) {
    const unit=decorateHomeUnit(true,fromPhone);
    if(!unit)return false;
    if(fromPhone)hud.togglePhone(false);
    if(furnitureSeat){
      pendingBuildFromSeat=unit;
      furnitureSeat=requestFurnitureStand(furnitureSeat);
      playerFigure?.setRole('idle',{fade:SEAT_DURATION});
    }else openRoomBuild(unit);
    return true;
  }

  function openRoomBuild(unit) {
    livePickup.cancel();
    furnitureApproach=null;
    interactPressed=false;
    keys.clear();
    const scene=sceneInfo;
    const shift=unit===FAMILY_YARD_UNIT||unit===FAMILY_BUILD_UNIT?(scene.familyPlotOffsetZ??0):0;
    const streetYard=shift!==0;
    const livingMinX=readLivingStructure(scene).wing.minX;
    const zoneLocal=buildZone(unit,livingMinX);
    const zone={...zoneLocal,minZ:zoneLocal.minZ+shift,maxZ:zoneLocal.maxZ+shift};
    const center=unit===FAMILY_YARD_UNIT?{x:player.x,z:player.z}:{x:(zone.minX+zone.maxX)/2,z:(zone.minZ+zone.maxZ)/2};
    const position={x:player.x,z:player.z-shift};
    furnitureMotion=createBuildBuyMotion({root:scene.root,low:engine.settings.mobile===true||
      engine.profile==='mobile-low'||engine.profile==='performance'});
    furnitureView={mode:'overhead',x:center.x,z:center.z,angle:Math.PI/4,zoom:1};
    const ceilingMeshes=[];
    scene.root.traverse(mesh=>{if(mesh.visible && /^(family-build-ceiling|family-sister-ceiling|stackhouse-residential-roof|apartment-ceiling-unit-2b)$/.test(mesh.name)){mesh.visible=false;ceilingMeshes.push(mesh);}});
    const draftGroup=new THREE.Group();
    draftGroup.name='tgg-build-draft-room';
    draftGroup.position.z=shift;
    scene.root.add(draftGroup);
    const hideCommitted=scene.playerFurnitureByUnit?.[unit]?.group;
    if(hideCommitted)hideCommitted.visible=false;
    let draftKey=null;
    function syncDraft(layout){
      const key=JSON.stringify(layout);
      if(key===draftKey||sceneInfo!==scene)return;
      draftKey=key;
      for(const model of [...draftGroup.children]){
        model.removeFromParent();engine.disposeScene(model);
      }
      for(const item of layout.items){
        const model=makeFurnitureVisual(item,unit);
        if(model)draftGroup.add(model);
      }
      if(unit!==FAMILY_YARD_UNIT)finishBuildRoom(scene,layout.finishes);
    }
    function projectBuildFloor(clientX,clientY) {
      const canvas=engine.renderer.domElement, rect=canvas.getBoundingClientRect();
      if(!rect.width||!rect.height)return null;
      furnitureNdc.set((clientX-rect.left)/rect.width*2-1,1-(clientY-rect.top)/rect.height*2);
      engine.camera.updateMatrixWorld(true);
      furnitureRay.setFromCamera(furnitureNdc,engine.camera);
      const {origin,direction}=furnitureRay.ray;
      if(direction.y>=-0.002)return null;
      const t=-origin.y/direction.y;
      return {x:origin.x+t*direction.x,z:origin.z+t*direction.z-shift};
    }
    const obstacles=()=>{
      const owned=scene.playerFurnitureByUnit?.[unit]?.colliders;
      const base=solidColliders().filter(b=>!(owned?.includes(b)||owned?.some(row=>row.tag===b.tag)));
      return streetYard?base.map(b=>({...b,minZ:b.minZ-shift,maxZ:b.maxZ-shift})):base;
    };
    const fixtureRoot=unit===FAMILY_BUILD_UNIT&&onChesterLot()?scene.home.root:null;
    let fixtureCommitted=readFamilyFixtures(save);
    const fixtureSafety=()=>({player,additionalColliders:[...placedColliders.values()],
      occupiedSeatIds:['home-sofa-left','home-sofa-right'].filter(id=>indoorSeating.isReserved(id)),
      npcPositions:npcs.filter(npc=>npc.mesh?.visible&&Number.isFinite(npc.mesh.position.x+npc.mesh.position.z)).map(npc=>npc.mesh.position)});
    // Apply a bounded shell and its furniture as one paused, reversible
    // transaction. No scene load, actor/camera setter, or ordinary save write.
    function applyNativeFamilyDesign(plan,{safe=true}={}){
      const valid=validateFamilyFixtures(plan);
      if(!valid.ok)return valid;
      const safety=safe?fixtureSafety():{};
      const checked=previewFamilyFixtureColliders(fixtureRoot,valid.plan,scene,safety);
      if(!checked.ok)return checked;
      const target=valid.plan.livingPreset||'wide';
      if(readLivingStructure(scene).id===target)return applyFamilyFixtures(fixtureRoot,valid.plan,scene,safety);
      const offset=scene.familyPlotOffsetZ??0;
      const localPoint=p=>({...p,z:p.z-offset});
      const localBox=b=>({...b,minZ:b.minZ-offset,maxZ:b.maxZ-offset});
      const localSeat=s=>({...s,z:s.z-offset,approachZ:s.approachZ-offset,
        ...(s.approaches?{approaches:s.approaches.map(localPoint)}:{})});
      const width=prepareLivingWidth(scene,target,{settings:engine.settings,player:localPoint(player),
        occupied:(safety.npcPositions||[]).map(localPoint),
        placedColliders:(safety.additionalColliders||[]).map(localBox),
        colliders:checked.colliders.map(localBox),seats:checked.seats.map(localSeat),
        furnitureRoom:readRoom(save,FAMILY_BUILD_UNIT)});
      if(!width.ok)return width;
      try{
        applyPreparedLivingWidth(width);
        const result=applyFamilyFixtures(fixtureRoot,valid.plan,scene,safety);
        if(!result.ok){width.undo();return result;}
        return result;
      }catch(error){width.undo();return {ok:false,reason:'Room edit could not be applied: '+error.message};}
      finally{width.finish();footSurfaces=buildSurfaceIndex(scene.grounds||[]);}
    }
    const fixtureEditor=fixtureRoot&&findFamilyMirror(fixtureRoot)?{
      plan:fixtureCommitted,sectionalDefault:legacySectionalLayout(scene),livingPresetDefault:readLivingStructure(scene).id,
      preview:plan=>sceneInfo===scene?applyNativeFamilyDesign(plan):{ok:false,reason:'Scene changed.'},
      commit:plan=>{
        if(sceneInfo!==scene||mode!=='foot')return {ok:false,reason:'Family house is no longer available.'};
        const preview=applyNativeFamilyDesign(plan);
        if(!preview.ok)return preview;
        const result=callbacks.onFamilyFixtures?.(plan);
        if(!result?.ok){applyNativeFamilyDesign(fixtureCommitted,{safe:false});return result||{ok:false,reason:'Save owner unavailable.'};}
        save=result.save;fixtureCommitted=result.plan;hud.setSave?.(save);return result;
      },
      restore:()=>applyNativeFamilyDesign(fixtureCommitted,{safe:false}),
    }:null;
    const familyFurnishContext=unit===FAMILY_BUILD_UNIT&&scene.home?()=>{
      const dz=scene.familyPlotOffsetZ??0;
      const point=p=>({...p,z:p.z-dz});
      const rect=b=>({...b,minZ:b.minZ-dz,maxZ:b.maxZ-dz});
      // Actual authored home scene plus relevant current obstacles and owned
      // native furniture; no generated fake coordinates or model/network call.
      const local=obstacles().filter(b=>[b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite)&&
        b.minX<b.maxX&&b.minZ<b.maxZ&&b.maxX>-12.5&&b.minX<15&&b.maxZ>-12&&b.minZ<8);
      return {rooms:scene.home.rooms.map(rect),colliders:local,
        doors:scene.home.doors.map(d=>({...d,hingeZ:d.hingeZ-dz})),
        seats:scene.home.furnitureSeats.map(seat=>({...seat,z:seat.z-dz,approachZ:seat.approachZ-dz})),
        player:point(player),occupied:npcs.filter(n=>n.mesh?.visible).map(n=>point(n.mesh.position))};
    }:null;
    furnitureBuild=openFurnitureBuild({save,unit,livingMinX,fixtureEditor,familyFurnishContext,player:position,colliders:obstacles(),projectBuildFloor,onLayout:syncDraft,
      onPlace:item=>{
        const model=draftGroup.children.find(node=>node.name==='bought:'+item.id);
        if(model) furnitureMotion?.drop(model,{reducedMotion:reduceItemMotion(),dust:!streetYard});
      },
      onCamera:action=>{
        const view=furnitureView;if(!view)return;
        if(action==='overhead'||action==='free') view.mode=action;
        else if(action==='reset') Object.assign(view,{x:center.x,z:center.z,angle:Math.PI/4,zoom:1});
        else if(action==='left')view.x=Math.max(zone.minX,view.x-.45);
        else if(action==='right')view.x=Math.min(zone.maxX,view.x+.45);
        else if(action==='up')view.z=Math.max(zone.minZ,view.z-.45);
        else if(action==='down')view.z=Math.min(zone.maxZ,view.z+.45);
        else if(action==='orbit')view.angle+=Math.PI/6;
        else if(action==='in')view.zoom=Math.max(.62,view.zoom-.12);
        else if(action==='out')view.zoom=Math.min(1.25,view.zoom+.12);
        else if(typeof action==='object'&&action){view.x=action.x;view.z=action.z+shift;if(Number.isFinite(action.fixtureAngle))view.angle=action.fixtureAngle;if(Number.isFinite(action.fixtureZoom))view.zoom=Math.max(.62,Math.min(1.25,action.fixtureZoom));}
        updateCamera(1/60,true);
      },
      onPreview:preview=>{
        if(!preview||sceneInfo!==scene){clearFurnitureGhost();return;}
        const {item}=preview,y=furnitureBaseHeight(unit,item.z),bounds=footprint(item);
        const key=[item.catalogId,item.swatch].join(':');
        if(furnitureGhost?.key!==key){
          const previous=furnitureGhost?.node;
          const node=createApartmentFurnitureGhost(item,preview.valid,unit);
          if(!node){clearFurnitureGhost();return;}
          if(previous&&furnitureGhost.key.startsWith(item.catalogId+':')){
            node.position.copy(previous.position);
            node.rotation.y=previous.rotation.y;
          }else node.position.z+=shift;
          clearFurnitureGhost();
          scene.root.add(node);
          furnitureGhost={node,wide:preview.wide,key};
        }
        furnitureGhost.wide=preview.wide;
        setApartmentFurnitureGhostValidity(furnitureGhost.node,preview.valid);
        furnitureMotion?.aim(furnitureGhost.node,item.x,y,item.z+shift,item.rotation*Math.PI/180,{
          reducedMotion:reduceItemMotion(),width:bounds.maxX-bounds.minX,depth:bounds.maxZ-bounds.minZ
        });
      },
      onApply:draft=>{
        if(sceneInfo!==scene||mode!=='foot'||(unit==='2b'&&!ownsBuildZone(save)))return {ok:false,reason:'Furnishing area is no longer available.'};
        const result=callbacks.onFurnitureRoom?.(draft,obstacles(),unit,{x:player.x,z:player.z-shift},readLivingStructure(scene).wing.minX);
        if(result?.ok&&result.save){
          save=result.save;
          refreshApartmentFurniture(sceneInfo,save,group=>engine.disposeScene(group),unit);
          hud.setSave?.(save);
        }
        return result;
      },
      onClose:()=>{
        if(sceneInfo===scene)fixtureEditor?.restore();
        clearFurnitureGhost();furnitureBuild=null;furnitureView=null;
        furnitureMotion?.dispose();furnitureMotion=null;
        draftGroup.removeFromParent();engine.disposeScene(draftGroup);
        engine.camera.clearViewOffset?.();
        for(const mesh of ceilingMeshes)mesh.visible=true;
        const committed=scene.playerFurnitureByUnit?.[unit]?.group;
        if(committed)committed.visible=true;
        if(sceneInfo===scene&&unit!==FAMILY_YARD_UNIT)finishBuildRoom(scene,readRoom(save,unit).finishes);
        keys.clear();interactPressed=false;updateCamera(1/60,true);engine.renderer.domElement.focus?.();
      }
    });
  }

  function offerFurnitureApproach(seats, openingBreakfast = null) {
    if(furnitureApproach||furnitureSeat||currentMissionId||!footState.grounded||playerIdentityStatus==='loading'||!seats?.length)return false;
    const seat=nearestFurnitureApproach(seats.filter(freePlayerSeat),player,solidColliders(),{radius:1.45});
    if(!seat)return false;
    // A physically reachable east dining chair is the same breakfast route
    // during Moving Day, even just outside the tabletop's direct reach.
    if (openingBreakfast && (seat.id === 'home-dining-1' || seat.id === 'home-dining-2')) {
      offerHomeAnchor(openingBreakfast);
      return true;
    }
    setPrompt('Press E to walk to the '+seat.label);
    if(interactPressed){
      interactPressed=false;
      furnitureApproach={scene:sceneInfo,seat,remaining:2.3};
    }
    return true;
  }

  /** Resolve an eligible placed-object action without consuming input. */
  function nearbyBuiltObjectUse() {
    const unit=decorateHomeUnit();
    if (!unit) return null;
    const placed=sceneInfo?.playerFurnitureByUnit?.[unit]?.room;
    const shift=(unit===FAMILY_YARD_UNIT||unit===FAMILY_BUILD_UNIT)?sceneInfo.familyPlotOffsetZ??0:0;
    const near=shift?{...player,z:player.z-shift}:player;
    const boxes=shift?solidColliders().map(b=>({...b,minZ:b.minZ-shift,maxZ:b.maxZ-shift})):solidColliders();
    const used=placed?.items.length?availableBuiltObjectUse(placed,near,boxes):null;
    return used ? { used, shift } : null;
  }

  /** Live furniture competes with ambient chatter, never story anchors. */
  function promptBuiltObjectUse() {
    const target=nearbyBuiltObjectUse();
    if (!target) return false;
    const { used, shift }=target;
    setPrompt('Press E to '+builtObjectActionLabel(save,used).toLowerCase());
    if (interactPressed) {
      interactPressed=false;
      if (used.seat) {
        const seat=used.seat;
        startFurnitureSeat(shift?{...seat,z:seat.z+shift,approachZ:seat.approachZ+shift}:seat);
      }
      else {
        const result=callbacks.onBuiltObjectUse?.(used);
        if (result?.ok && result.save) {
          save=result.save;
          if(/fridge|refrigerator/i.test(used.catalogId))foley.interaction('fridge-open',{id:used.itemId});
          if(/stove|oven|range/i.test(used.catalogId))foley.interaction('stove-sizzle',{id:used.itemId});
          if (!result.inspectOnly) {
            noteBuiltObjectUse(sceneInfo,used,{power:result.power,now:elapsed});
            if(currentSceneId==='scene-family-home')familyFurnitureAttentionUntil=elapsed+2.4;
          }
        }
        if (result?.message) hud.showToast(result.message,3);
      }
    }
    return true;
  }

  function offerHomeAnchor(near) {
    const studioPrompt = currentSceneId === 'scene-apartments' && near.id === 'studio' ? apartmentStudioPrompt(save) : null;
    const returningPlate = near.id === 'breakfast' && onChesterLot() &&
      save.world?.entry?.stage !== 'family-home';
    if(returningPlate){
      setPrompt('Press E to sit down for a family meal');
      if(interactPressed){
        interactPressed=false;
        if(!approachFamilyBreakfast('supper'))hud.showToast('Clear a dining chair and its walkway first.',3.5);
      }
      return;
    }
    const wardrobe = near.id === 'dress' &&
      (save.world?.entry?.stage !== 'family-home' || save.world.entry.movingDay?.done?.includes('dress'));
    setPrompt(wardrobe ? 'Press E to open Wardrobe / Outfits' : `Press E to ${studioPrompt || near.prompt.toLowerCase()}`);
    if (!interactPressed) return;
    interactPressed = false;
    audio.blip(520, 0.08, 'triangle', 0.1);
    if (wardrobe) {
      if (!(near.id === 'dress' && openingDressHeld)) requestWardrobe();
      return;
    }
    if (near.id === 'dress') openingDressHeld = interactHeld;
    if (near.id === 'door' || (near.id==='home-door'&&onChesterLot())) {
      // Opening the physical leaf never loads a scene or repositions Jordan.
      // The proximity sensor will keep the door open while he walks through.
      if (!onChesterLot()) leaveHome();
      return;
    }
    const contextScene=onChesterLot()?(sceneInfo.streetAnchors?.includes(near)?'scene-neighborhood':'scene-family-home'):currentSceneId;
    if(near.id==='breakfast'&&contextScene==='scene-family-home'&&readFamilyVisits(save).mealDay!==cityDay) approachFamilyBreakfast();
    callbacks.onHomeAction?.(near.id, {
      save, sceneId: contextScene, day: cityDay, hour: cityHour, rain: weatherFxEnabled ? weather.rain : 0,
      ...(near.id === 'first-night-close' ? { position: { x:player.x, y:player.y || 0, z:player.z } } : {}),
    });
  }

  function movingDayBreakfastPending() {
    const entry = save.world?.entry;
    return entry?.stage === 'family-home' && !entry.movingDay?.done?.includes('breakfast');
  }

  function movingDayFamilyPending() {
    const entry = save.world?.entry;
    return entry?.stage === 'family-home' && !entry.movingDay?.done?.includes('family');
  }

  function kitchenApproach(){
    const z=sceneInfo?.familyPlotOffsetZ??0;
    return {
      fridge:fixtureWorldPoint(CHESTER_COOKING_STATIONS.fridge,z),
      counter:fixtureWorldPoint(CHESTER_COOKING_STATIONS.counter,z),
      stove:fixtureWorldPoint(CHESTER_COOKING_STATIONS.stove,z),
      sink:fixtureWorldPoint(CHESTER_COOKING_STATIONS.sink,z),
      routes:CHESTER_COOKING_STATIONS.routes.map(p=>fixtureWorldPoint(p,z)),
    };
  }

  function stopKitchenCooking(reason=null){
    if(reason){kitchenRun=cancelKitchenSequence(kitchenRun,reason);familyMeal.stop();}
    kitchenReach.restore();
    kitchenProps?.stop();
    kitchenLastProps=kitchenProps?.snapshot?.()??null;
    if(kitchenProps?.dispose)kitchenProps.dispose();
    else kitchenProps?.destroy?.();
    kitchenProps=null;
    kitchenRoom=null;
    kitchenSeat=null;
    kitchenPath=null;
    kitchenPaintedMeal=false;
    kitchenTravelSeconds=0;
    if(reason&&furnitureSeat&&furnitureSeat.phase!=='standing-up')furnitureSeat=requestFurnitureStand(furnitureSeat);
    if(reason&&reason!=='Left the kitchen')hud.showToast('Cooking stopped · '+reason,3.2);
  }

  function manualFridgeNear(){
    if(mode!=='foot'||currentMissionId||!footState.grounded||furnitureSeat||furnitureApproach||kitchenActive()||liveDialogue||!onChesterLot())return false;
    const z=familyLocalZ(player.z);
    if(homeRoomAt(player.x,z)?.id!=='kitchen')return false;
    // A stop just south of the fridge puts the player clear of its swinging
    // hinge, and outside the existing free-roam cook-a-meal interaction.
    const safeHandle=Math.hypot(player.x-7.62,z-1.25)<.39;
    const starterFront=save.world?.entry?.stage==='family-home'&&
      player.x<7.23&&Math.hypot(player.x-7.12,z-2.02)<.38;
    return safeHandle||starterFront;
  }
  function offerManualFridge(){
    if(!manualFridgeNear())return false;
    setPrompt(manualFridge?.snapshot().targetOpen?'Press E to close fridge':'Press E to open fridge');
    if(interactPressed){
      interactPressed=false;
      if(!manualFridge)manualFridge=createManualFamilyFridge({root:sceneInfo?.home?.root,low:true});
      if(manualFridge?.toggle())foley.interaction('fridge-open',{id:'manual-fridge'+currentSceneId});
    }
    return true;
  }
  function canOfferKitchenCooking(familyInterior){
    if(!familyInterior||currentMissionId||!footState.grounded||furnitureSeat||furnitureApproach||
        playerIdentityStatus==='loading'||liveDialogue||save.world?.entry?.stage==='family-home')return false;
    const from=kitchenApproach().fridge;
    return distance(player,from)<=.62 && furniturePathClear(player,from,solidColliders(),{feetY:player.y||0});
  }

  function beginKitchenCooking(){
    manualFridge?.dispose();manualFridge=null;
    const gate=chesterCookStatus(save,{day:cityDay});
    if(!gate.ok){hud.showToast(gate.reason,3);return false;}
    const {stove,sink,routes}=kitchenApproach(), solids=solidColliders();
    const seats=sceneInfo.furnitureSeats.filter(x=>isChesterDiningChair(x)&&freePlayerSeat(x));
    kitchenSeat=[...seats].reverse().find(seat=>{
      const at={x:seat.approachX,z:seat.approachZ,y:0};
      return availableFurnitureSeat([seat],at,solids)&&planKitchenWalk(stove,at,routes,solids)&&planKitchenWalk(at,sink,routes,solids);
    });
    if(!kitchenSeat){hud.showToast('Clear a dining chair and its walkways before cooking.',3.5);return false;}
    const availableProfiles=engine.settings||{};
    kitchenRoom=sceneInfo.home?.root;
    if(!kitchenRoom?.isObject3D){kitchenSeat=null;return false;}
    const fast=reduceItemMotion()||import.meta.env?.VITE_TGG_FAST_COOK_QA==='1';
    const recipe=COOKING_RECIPES[(cityDay-1)%COOKING_RECIPES.length];
    kitchenProps=createLiveKitchenProps({root:kitchenRoom,low:availableProfiles.mobile===true||availableProfiles.dynamicLights===0,audio,
      camera:engine.camera});
    kitchenRun=startKitchenSequence({recipe,fast});
    kitchenPath=null;
    kitchenLastProps=null;
    kitchenSettle=null;
    kitchenTravelSeconds=0;
    return true;
  }

  function kitchenWalkingInput(delta){
    if(!kitchenActive()||!kitchenRun.phase.startsWith('to-')||furnitureSeat)return null;
    const {fridge,counter,stove,sink,routes}=kitchenApproach();
    const table={x:kitchenSeat.approachX,z:kitchenSeat.approachZ,heading:kitchenSeat.heading};
    const target={'to-fridge':fridge,'to-counter':counter,'to-stove':stove,'to-table':table,'to-sink':sink}[kitchenRun.phase];
    kitchenTravelSeconds+=delta;
    if(!target || kitchenTravelSeconds>22){
      stopKitchenCooking('The route through the kitchen is blocked.');
      return null;
    }
    if(!kitchenPath)kitchenPath=planKitchenWalk(player,target,routes,solidColliders());
    if(!kitchenPath){stopKitchenCooking('The route through the kitchen is blocked.');return null;}
    while(kitchenPath.length>1&&distance(player,kitchenPath[0])<=.08)kitchenPath.shift();
    const aim=kitchenPath[0]||target;
    const dx=aim.x-player.x,dz=aim.z-player.z,gap=Math.hypot(dx,dz);
    if(kitchenPath.length<=1&&gap<=.075){
      const turn=Math.atan2(Math.sin(target.heading-player.heading),Math.cos(target.heading-player.heading));
      player.heading+=turn*Math.min(1,delta*12);
      touchFootFacing=true;
      return {x:0,z:0,arrived:Math.abs(turn)<.13};
    }
    const goal=Math.atan2(dx,dz),turn=Math.atan2(Math.sin(goal-player.heading),Math.cos(goal-player.heading));
    player.heading+=turn*Math.min(1,delta*10);
    touchFootFacing=true;
    const rate=Math.min(.46,gap/Math.max(.001,delta*3.5));
    return {x:dx/gap*rate,z:dz/gap*rate,arrived:false};
  }

  function advanceKitchenCooking(dt,movement){
    if(!kitchenActive()||!kitchenRoom)return;
    const phase=kitchenRun.phase, seated=furnitureSeat?.phase==='seated';
    if(phase==='sit'&&!furnitureSeat){
      const checked=freePlayerSeat(kitchenSeat)&&availableFurnitureSeat([kitchenSeat],player,solidColliders());
      if(!checked||!startFurnitureSeat(checked)){stopKitchenCooking('The dining chair is no longer free.');return;}
    }
    if(phase==='eat'&&!kitchenPaintedMeal){
      if(!seated){stopKitchenCooking('Jordan is no longer seated.');return;}
      kitchenPaintedMeal=true;
      if(!kitchenRun.fast){
        // Reuse the multi-bite rig/plate sequence, not a second food award.
        const seat=furnitureSeat.seat;
        const forward=seat.heading < -1 ? .325 : .456;
        const serving={x:seat.x+Math.sin(seat.heading)*forward,y:.746,z:seat.z+Math.cos(seat.heading)*forward};
        if(!familyMeal.start({actor:playerMesh,authored:playerFigure?.model,root:sceneInfo.root,
          seat,serving,drink:true,label:'Eating your home-cooked meal'})){stopKitchenCooking('The meal rig is not ready.');return;}
      }
    }
    const reached=movement?.arrived===true, eaten=kitchenPaintedMeal&&familyMeal.snapshot()?.finished===true;
    kitchenRun=tickKitchenSequence(kitchenRun,dt,{arrived:reached,seated,eaten});
    if(phase!==kitchenRun.phase){
      if(kitchenRun.phase==='fridge-open')foley.interaction('fridge-open',{id:'fridge-open'+currentSceneId});
      kitchenPath=null;
      kitchenTravelSeconds=0;
      if(kitchenRun.phase==='to-sink'&&furnitureSeat){
        seatedTvRemote.release();tvCaptionVoice.stop();
        furnitureSeat=requestFurnitureStand(furnitureSeat);
        if(playerFigure)playerFigure.setRole('idle',{fade:SEAT_DURATION});
      }
    }
    if(kitchenRun.phase==='done'){
      const result=callbacks.onFinishChesterCooking?.({day:cityDay,recipe:kitchenRun.recipe,cleaned:true});
      if(result?.ok)save=result.save;
      kitchenSettle=result?.ok===true;
      hud.showToast(result?.ok?'Home-cooked meal finished · dish cleaned':result?.reason||'The meal was not saved.',3.8);
      stopKitchenCooking();
      return;
    }
    const snap=kitchenSequenceView(kitchenRun), actor=playerMesh;
    const authored=playerFigure?.model;
    const hand=kitchenReach.update({...snap,actor,authored,root:kitchenRoom});
    const seat=kitchenSeat;
    const serving=seat?{x:seat.x+Math.sin(seat.heading)*(seat.heading < -1 ?.325:.456),
      y:.746,z:familyLocalZ(seat.z)+Math.cos(seat.heading)*(seat.heading < -1 ?.325:.456)}:null;
    kitchenProps?.update({...snap,hand,heading:player.heading,serving},{actor,hand,dt});
  }

  function homeTvProgramClock(){return {day:cityDay,hour:cityHour,rain:weather?.rain};}
  function seatedTvReady(){return furnitureSeat?.phase==='seated'&&isFamilyTvRemoteSeat(furnitureSeat.seat)&&seatedTvRemote.held&&onChesterLot();}
  function inSisterTvRoom(){return onChesterLot()&&Math.abs(player.y||0)<1.1&&homeRoomAt(player.x,familyLocalZ(player.z))?.id==='sister-bedroom';}
  function homeTvRemoteState(){
    const sister=inSisterTvRoom()?sisterTv.tvState():null;
    const tv=sister||homeDetails.tvState(),seated=seatedTvReady();
    if((!tv&&!seated)||destroyed||mode!=='foot'||photoMode||hud.paused||hud.phoneOpen||hud.dialogueOpen||
       liveDialogue||cinematicPlayer?.active||cultureOpen()||radioDialog||furnitureBuild||streetballPanel||wardrobePanel||
       sparring||crewMeetPanel||nextAlbumsOverlay||darkDaysOverlay||sequencerOpen||studioConsoleOpen||recordingOpen||stadiumDirector||
       rolloutDirector?.isOpen()||act2Director?.isOpen()||completed||hud.state.completeOpen||document.hidden||isMenuSurfaceOpen())return null;
    if(furnitureSeat&&!seated)return null;
    if(seated&&(!tv||tv.name===CHESTER_TV_SCREEN))return tv?{...tv,powered:true,seated:true}:{name:CHESTER_TV_SCREEN,channel:0,title:'TV OFF',powered:false,seated:true};
    if(sister&&tv===sister)return {...tv,powered:true,seated:false};
    if(tv?.name===CHESTER_TV_SCREEN&&onChesterLot()&&Math.abs(player.y||0)<1.1&&canWatchFamilyTv({...player,z:familyLocalZ(player.z)}))return {...tv,powered:true,seated:false};
    if(tv?.name===APARTMENT_TV.name&&currentSceneId==='scene-apartments'&&!currentMissionId&&ownsBuildZone(save)&&footState.grounded&&distance(player,APARTMENT_TV)<=APARTMENT_TV.radius)return {...tv,powered:true,seated:false};
    return null;
  }
  function refreshTvRemote(channel=homeTvRemoteState()){
    const autoVoice=tvCaptionVoice.update(channel);
    hud.setHomeTvRemote?.(channel,tuneHomeTv,{controller:!!liveController,onPower:powerSeatedTv,onStand:standFromTvRemote,onSpeak:speakTvCaption,onAutoVoice:toggleAutoTvVoice,autoVoice});
  }
  function toggleAutoTvVoice(){const result=tvCaptionVoice.toggle(homeTvRemoteState());refreshTvRemote();return result;}
  function speakTvCaption(){const channel=homeTvRemoteState();return channel?.powered?tvCaptionVoice.speak(channel.program?.dialogue,{name:channel.name,channel:channel.channel}):{ok:false,status:'Switch on the TV first'};}
  function toggleFamilyTelevision(){
    const screen=sceneInfo?.root?.getObjectByName(CHESTER_TV_SCREEN);if(!screen?.material?.color)return false;
    familyTvManual=true;familyTv=familyTv?null:{remaining:FAMILY_TV.watchSeconds,done:false};
    homeDetails.powerTv(sceneInfo.root,CHESTER_TV_SCREEN,{low:engine.settings.mobile===true||['mobile-low','performance'].includes(engine.profile),reduced:reduceItemMotion(),programClock:homeTvProgramClock()});
    if(!homeDetails.tvState())screen.material.color.set(familyTv?'#6383ac':'#20323c');
    if(familyTv)hud.showToast('Chester Community TV · stay in the living room to watch',3);else tvCaptionVoice.stop();
    refreshTvRemote();return true;
  }
  function powerSeatedTv(){if(!seatedTvReady()||!homeTvRemoteState())return false;seatedTvRemote.press();return toggleFamilyTelevision();}
  function standFromTvRemote(){if(!seatedTvReady()||!homeTvRemoteState())return false;seatedTvRemote.release();tvCaptionVoice.stop();furnitureSeat=requestFurnitureStand(furnitureSeat);if(playerFigure)playerFigure.setRole('idle',{fade:SEAT_DURATION});refreshTvRemote(null);return true;}
  function tuneHomeTv(direction){
    const channel=homeTvRemoteState();
    const owner=channel?.name===SISTER_TV.name?sisterTv:homeDetails;
    if(!channel?.powered||!owner.changeTvChannel(channel.name,direction))return false;
    tvCaptionVoice.stop();if(channel.seated)seatedTvRemote.press();refreshTvRemote();
    return true;
  }
  function homeObjectives(delta) {
    if (mode !== 'foot') return;
    if (!interactHeld) openingDressHeld = false;
    const chester=onChesterLot();
    const localZ=familyLocalZ(player.z);
    const familyInterior=chester&&localZ<7.2&&homeRoomAt(player.x,localZ);
    const homePhysical=sceneInfo?.homePhysicalControls;
    const controlsLocal={x:player.x,z:chester?localZ:player.z};
    const canUsePhysicalHome=!currentMissionId&&footState.grounded&&
      (familyInterior&&save.world?.entry?.stage!=='family-home'||
        currentSceneId==='scene-apartments'&&ownsBuildZone(save)&&Math.abs(player.y||0)<.45);
    homePhysical?.update(delta,canUsePhysicalHome?controlsLocal:null,reduceItemMotion());

    if (chester && familyTv && !familyTv.done) {
      if (canWatchFamilyTv({...player,z:localZ})) familyTv.remaining -= delta;
      else familyTv.remaining = FAMILY_TV.watchSeconds;
      if (familyTv.remaining <= 0) {
        familyTv.done = true;
        callbacks.onHomeAction?.('watch-family-tv', { save, sceneId:'scene-family-home', day: cityDay });
      }
    }
    if(kitchenActive()){setPrompt(kitchenStatusLabel(kitchenRun.phase)+' · move to cancel');return;}
    if(furnitureSeat){setSeatedPrompt();return;}
    if(familyInterior?.id==='utility'&&!currentMissionId&&footState.grounded&&!furnitureApproach&&!liveDialogue){
      const laundry=sceneInfo?.home?.familyLaundry;
      const machine=laundry?.interactionAt(player.x,localZ);
      if(machine){
        setPrompt(machine.prompt);
        if(interactPressed){interactPressed=false;laundry.toggle(machine.id);}
        return;
      }
    }
    const breakfastReach = familyInterior && !currentMissionId && footState.grounded &&
      canReachFamilyBreakfast(player.x, localZ);
    if (familyInterior && !currentMissionId && footState.grounded && movingDayFamilyPending()) {
      const family = sceneInfo?.homeAnchors?.find(anchor => anchor.id === 'family');
      if (family && distance(player, family) <= family.radius) {
        offerHomeAnchor(family);
        return;
      }
    }
    // A fresh, face-to-face household conversation is not a chair prompt.
    // Do not keep offering the same lines over breakfast after they were heard.
    if (breakfastReach) {
      const visits = readFamilyVisits(save).conversations;
      const npc = npcs.find(person => person.mesh.visible &&
        homeRoomAt(person.mesh.position.x, familyLocalZ(person.mesh.position.z))?.id === 'kitchen' &&
        distance(player, person.mesh.position) <= .9 && visits[person.data.id] !== cityDay);
      if (npc) {
        setPrompt(npc.data.id === 'denise-stackhouse' ? 'Press E to talk to your mother' : 'Press E to talk to ' + npc.data.name);
        if (interactPressed) {
          interactPressed = false;
          callbacks.onHomeAction?.(npc.data.id === 'denise-stackhouse' ? 'family' : 'family-talk:' + npc.data.id,
            {save, sceneId:'scene-family-home', day:cityDay, hour:cityHour});
        }
        return;
      }
    }
    const pendingBreakfast = breakfastReach && movingDayBreakfastPending() && !movingDayFamilyPending();
    const supperReach = breakfastReach && !furnitureApproach && familySupperStatus(save,{day:cityDay}).ok;
    if(offerManualFridge())return;
    if(canOfferKitchenCooking(familyInterior)){
      const gate=chesterCookStatus(save,{day:cityDay});
      setPrompt(gate.ok?'Press E to cook a meal':gate.reason);
      if(interactPressed){interactPressed=false;if(gate.ok)beginKitchenCooking();}
      return;
    }

    if (currentSceneId==='scene-apartments'&&!currentMissionId&&ownsBuildZone(save)&&
        Math.hypot(player.x-12.5,player.z-5.2)<0.65&&
        player.x<BUILD_ZONE.maxX&&player.z<BUILD_ZONE.minZ-.42) {
      setPrompt('Press E for Build / Buy · furnish your apartment');
      if(interactPressed) openRoomBuild('2b');
      return;
    }
    const apartmentDetails=currentSceneId==='scene-apartments'&&!currentMissionId&&ownsBuildZone(save);
    const chesterDetails=familyInterior&&!currentMissionId&&save.world?.entry?.stage!=='family-home';
    const familyPlumbing=!currentMissionId&&['bathroom','parents-ensuite'].includes(familyInterior?.id);
    const bed = currentSceneId === 'scene-apartments' ? apartmentBedRest(save) : null;
    const seats = sceneInfo?.furnitureSeats?.filter(freePlayerSeat)||[];
    const colliders = solidColliders();
    const offset = sceneInfo?.familyPlotOffsetZ??0;
    const homeBed=chesterDetails?{...CHESTER_BED_REST,z:CHESTER_BED_REST.z+offset,approachZ:CHESTER_BED_REST.approachZ+offset}:null;
    // The duplicate Chester duvet collider sits inside the actual bed. Keep
    // both solid for walking, but ignore the envelope twice for the bed sit.
    const sleep=!currentMissionId&&footState.grounded&&homeBed
      ? availableFurnitureSeat([homeBed],player,colliders.filter(box=>box.tag!=='bed-cover')) : null;
    const seat = !currentMissionId && footState.grounded
      ? sleep||availableFurnitureSeat(bed ? [...seats, bed] : seats, player, colliders)
      : null;
    if ((pendingBreakfast || supperReach) && isChesterDiningChair(seat)) {
      const breakfast = sceneInfo.homeAnchors.find(anchor => anchor.id === 'breakfast');
      if (breakfast) {
        offerHomeAnchor(breakfast);
        return;
      }
    }
    if (seat && playerIdentityStatus !== 'loading') {
      setPrompt(seat.kind === 'sleep' ? 'Press E to sleep in your bed' : `Press E to sit on the ${seat.label}`);
      if (interactPressed) {
        interactPressed = false;
        startFurnitureSeat(seat);
      }
      return;
    }
    if (footState.grounded && (familyPlumbing || apartmentDetails)) {
      const point=bathControlAt(familyPlumbing?CHESTER_BATH_FIXTURES:APARTMENT_BATH_FIXTURES,player,
        {zOffset:familyPlumbing?offset:0});
      if (point) {
        const on=homeDetails.snapshot().water?.id===point.id;
        setPrompt('Press E to turn '+(on?'off':'on')+' the '+point.kind+(familyPlumbing&&point.kind==='shower'&&!on?' · step inside to bathe':''));
        if(interactPressed){
          interactPressed=false;
          homeDetails.powerWater(sceneInfo.root,point,{zOffset:familyPlumbing?offset:0,
            low:engine.settings.mobile===true||['mobile-low','performance'].includes(engine.profile),reduced:reduceItemMotion()});
        }
        return;
      }
    }
    const homeAction=canUsePhysicalHome&&!pendingBreakfast&&!liveDialogue&&!furnitureApproach
      ?homePhysical?.interaction(controlsLocal,save.profile?.avatar):null;
    if(homeAction){
      setPrompt(homeAction.prompt);
      if(interactPressed){
        interactPressed=false;
        if(homeAction.kind==='wardrobe-wear'){
          const updated=callbacks.onHomeWardrobe?.(homeAction.outfit);
          if(updated?.ok&&homePhysical.act(homeAction)){
            save=updated.save;publicApi.setAvatar?.(save.profile.avatar);
            if(updated.message)hud.showToast(updated.message,2.7);
          }else if(updated?.message)hud.showToast(updated.message,3.4);
        }else if(homePhysical.act(homeAction))audio.latch?.();
      }
      return;
    }
    if(familyInterior?.id==='sister-bedroom'&&!currentMissionId&&footState.grounded&&
      Math.hypot(player.x-SISTER_TV.x,localZ-SISTER_TV.z)<=SISTER_TV.radius){
      const powered=!!sisterTv.tvState();
      setPrompt('Press E to switch '+(powered?'off':'on')+' the bedroom TV');
      if(interactPressed){
        interactPressed=false;
        sisterTv.powerTv(sceneInfo.root,SISTER_TV.name,{low:true,reduced:reduceItemMotion(),programClock:homeTvProgramClock()});
        if(!sisterTv.tvState())tvCaptionVoice.stop();refreshTvRemote();
      }
      return;
    }
    if (familyInterior && canReachFamilyTv({...player,z:localZ})) {
      const screen = sceneInfo.root.getObjectByName(CHESTER_TV_SCREEN);
      if (screen?.material?.color) {
        setPrompt(familyTv ? 'Press E to switch off the TV' : 'Press E to switch on the TV');
        if (interactPressed) {
          interactPressed = false;
          toggleFamilyTelevision();
        }
        return;
      }
    }
    if (apartmentDetails && footState.grounded && distance(player,APARTMENT_TV)<=APARTMENT_TV.radius) {
      const on=homeDetails.snapshot().tv?.name===APARTMENT_TV.name;
      setPrompt('Press E to switch '+(on?'off':'on')+' the TV');
      if(interactPressed){
        interactPressed=false;
        homeDetails.powerTv(sceneInfo.root,APARTMENT_TV.name,{low:engine.settings.mobile===true||['mobile-low','performance'].includes(engine.profile),reduced:reduceItemMotion(),programClock:homeTvProgramClock()});
        if(!homeDetails.tvState())tvCaptionVoice.stop();refreshTvRemote();
      }
      return;
    }
    const anchors=familyInterior||!chester?sceneInfo?.homeAnchors:sceneInfo.streetAnchors;
    if (!anchors?.length) return;
    const starterGarage=chester&&awaitingStarterGarageDeparture(save);
    const moving = starterGarage ? new Set(save.world.entry.movingDay?.done || []) : null;
    if (starterGarage && homeRoomAt(player.x, localZ)?.id === 'garage' && canReachHomeVehicle()) {
      const canLoad = moving.has('pack') && moving.has('gear') && !moving.has('load');
      setPrompt(canLoad ? 'Press E to load the boxes and music gear into your car'
        : moving.has('load') ? 'Press E to get in your car · pull out onto Main Street'
        : 'Press E to get in your car · pack your belongings and music gear first if you want to load them');
      if (interactPressed) {
        interactPressed = false;
        if (canLoad) callbacks.onHomeAction?.('load', { save, sceneId:'scene-family-home' });
        else enterVehicle('driver');
      }
      return;
    }
    let near = null;
    let best = Infinity;
    let priority = -Infinity;
    const kitStatus = openingKitStatus(save);
    const openingAnchors=starterGarage&&familyInterior&&kitStatus==='ready'?
      [...anchors,{...CHAPTER_ONE_KIT,z:CHAPTER_ONE_KIT.z+(sceneInfo.familyPlotOffsetZ??0)}]:anchors;
    for (const anchor of openingAnchors) {
      if (anchor.id === 'drive' && !vanMesh) continue;
      if (anchor.id === 'family' && breakfastReach && !movingDayFamilyPending()) continue;
      if (anchor.id === 'breakfast' && (!breakfastReach || movingDayFamilyPending() ||
          (save.world?.entry?.stage!=='family-home' && !supperReach))) continue;
      const gap = anchor.id === 'breakfast' ? 0 : Math.hypot(player.x - anchor.x, player.z - anchor.z);
      if (anchor.id === 'first-night-close' &&
          (gap > anchor.radius || currentMissionId || Math.abs(player.y || 0) >= 0.55 || firstNightClosureStatus(save) !== 'ready')) continue;
      const rank = anchor.priority ?? 1;
      if (gap <= anchor.radius && (rank > priority || (rank === priority && gap < best))) {
        best = gap;
        priority = rank;
        near = anchor;
      }
    }
    // Manual parking can leave the driver beside the car inside the lot
    // information anchor. Prefer the physical car over that passive marker;
    // the leasing desk and other real interactions retain their priority.
    if ((!near || near.id === 'parking') && currentSceneId === 'scene-apartments' &&
        vanMesh && Math.abs(player.y || 0) < 0.5 && distance(player, vanState) <= 3.6) {
      setPrompt('Press E to get in your car · east to Meridian · west to I-77 South');
      if (interactPressed) { interactPressed = false; enterVehicle('driver'); }
      return;
    }
    if(!near&&furnitureApproach){setPrompt('Walking to the '+furnitureApproach.seat.label+' · move to cancel');return;}
    if (!near && promptBuiltObjectUse()) return;
    const openingBreakfastByChair = !near && familyInterior?.id === 'kitchen' &&
      movingDayBreakfastPending() && !movingDayFamilyPending()
      ? sceneInfo.homeAnchors.find(anchor => anchor.id === 'breakfast') : null;
    if(!near&&offerFurnitureApproach(seats,openingBreakfastByChair))return;
    if (!near && familyInterior) {
      const npc = nearestNpc(1.8);
      if (npc) {
        setPrompt(`Press E to talk to ${npc.data.name}`);
        if (interactPressed) {
          interactPressed = false;
          callbacks.onHomeAction?.('family-talk:' + npc.data.id, {
            save, sceneId:'scene-family-home', day: cityDay, hour: cityHour,
          });
        }
        return;
      }
    }
    if (!near && currentSceneId === 'scene-apartments') {
      const npc = nearestNpc(2.6);
      if (npc) {
        setPrompt(`Press E to talk to ${npc.data.name}`);
        if (interactPressed) {
          interactPressed = false;
          callbacks.onHomeAction?.('neighbor:' + npc.data.id, { save, sceneId: currentSceneId });
        }
        return;
      }
    }
    if (!near) {
      const local = familyLastMile();
      if (local?.phase === 'side-door' || local?.phase === 'street-foot') {
        const atVehicle = canReachHomeVehicle();
        setPrompt(local.instruction + (atVehicle ? ' · E to get back in your car' : ''));
        if (atVehicle && interactPressed) { interactPressed=false; enterVehicle('driver'); }
        return;
      }
      // The family car sits in the drive: enter it here like any other scene's
      // vehicle, including when it is parked in the garage bay.
      if (canReachHomeVehicle()) {
        setPrompt('Press E to get in your car');
        if (interactPressed) {
          interactPressed = false;
          enterVehicle('driver');
        }
        return;
      }
      if(chester&&!familyInterior){setPrompt(null);return;}
      setPrompt(kitStatus === 'collected' ? 'Notebook and keys packed · step out through the front door'
        : starterGarage && moving.has('pack') && moving.has('gear')
          ? 'Your car is in the garage · take the side door from the kitchen'
          : kitStatus === 'ready' ? 'Your notebook and keys are on the shelf by the front door'
            : 'WASD to walk · E to interact · P for the phone');
      return;
    }
    offerHomeAnchor(near);
  }

  let chesterFuelPromptOpen=false;

  function activeChesterFuelBay(){
    return [sceneInfo?.chesterFuelBay,...(sceneInfo?.palmettoFuelBays||[])].find(bay=>nearChesterFuelBay(vanState,bay));
  }
  function chesterFuelContext(){
    const bay=activeChesterFuelBay(), config=currentVehicleConfig();
    const unsafe=!!bay && trafficObstacleBoxes().some(row=>row.maxX>bay.minX&&row.minX<bay.maxX&&row.maxZ>bay.minZ&&row.minZ<bay.maxZ);
    return {bay,sceneId:currentSceneId,vehicleId:activeVehicleType,hour:cityHour,unsafe,
      x:vanState.x,z:vanState.z,heading:vanState.heading,speed:vanState.speed,
      halfWidth:config?.collision?.halfWidth??config?.collision?.radius,halfLength:config?.collision?.halfLength,
      onDriverSeat:mode==='vehicle'&&playerSeatId==='driver'&&!seatEntry&&!seatExit,
      freeRoam:!currentMissionId&&!pendingWorldMission&&!awaitingStarterGarageDeparture(save)&&
        !readRide(save).active&&!save?.world?.sideHustles?.active&&darkDaysDrive?.status!=='running'};
  }

  function chesterOutdoorFuelObjectives(){
    const bay=activeChesterFuelBay();
    if(!bay||mode!=='vehicle'||currentMissionId)return false;
    const context=chesterFuelContext(),quote=chesterFuelQuote(save,context);
    if(!context.freeRoam||!context.onDriverSeat)return false;
    setPrompt(quote.ok?'E / ACT · Outdoor fuel · $'+quote.cost:quote.reason+
      (Math.abs(vanState.speed)<.4?' · E to get out':''));
    if(!interactPressed)return true;
    if(!quote.ok)return false;
    interactPressed=false;
    if(chesterFuelPromptOpen)return true;
    chesterFuelPromptOpen=true;
    const boundScene=sceneInfo;
    void (async()=>{
      try{
        const choice=await hud.choose({speaker:bay.label,
          line:'Fill the '+quote.name+' for $'+quote.cost+' in game cash?',
          detail:'Keep the car stopped and aligned. Cancel does not charge.',
          checkout:{cash:save.profile.cash},
          options:[{id:'cancel',label:'Cancel',kind:'cancel'},{id:'pay',label:'Fill tank · $'+quote.cost,kind:'buy'}]});
        if(choice!=='pay'||destroyed||sceneInfo!==boundScene)return;
        const updated=callbacks.onChesterFuel?.(quote);
        if(updated?.ok){
          save=updated.save;
          hud.setSave(save);
          syncPhone();
        }
        hud.showToast(updated?.line||updated?.reason||'Fuel could not be saved. You were not charged.',3.8);
      }catch{
        if(!destroyed)hud.showToast('Fuel checkout closed.',3);
      }finally{
        chesterFuelPromptOpen=false;
        interactPressed=false;
      }
    })();
    return true;
  }

  /**
   * The manually driven corridor while the player is in the car: stop to get
   * out, and complete the trip at the Charlotte gate. On foot the scene's
   * ordinary anchors handle the car, fuel stop and arrival.
   */
  function corridorObjectives() {
    const arrival = legArrival(sceneInfo);
    if (arrival && Math.hypot(vanState.x - arrival.x, vanState.z - arrival.z) <= arrival.radius) {
      setPrompt('Press E to arrive at 721 East Apartments');
      if (interactPressed) {
        interactPressed = false;
        callbacks.onHomeAction?.('arrive-charlotte', { save, sceneId: currentSceneId });
      }
      return;
    }
    const stopped = Math.abs(vanState.speed) < 1.5;
    const fuel = sceneInfo?.fuelStop;
    if (stopped && fuel && Math.hypot(vanState.x - fuel.x, vanState.z - fuel.z) <= fuel.radius) {
      setPrompt('Press E to refuel at Rock Hill Fuel & Go');
      if (interactPressed) {
        interactPressed = false;
        callbacks.onHomeAction?.('refuel-corridor', { save, sceneId: currentSceneId });
      }
      return;
    }
    // The readout comes from the road graph the merge produced: the next named
    // milestone ahead and the distance left to the destination anchor.
    const readout = guidance?.updateAt(vanState.x, vanState.z, vanState.heading);
    const gps = readout?.ok
      ? `${readout.instruction}${readout.remaining == null ? '' : ` · ${readout.remainingLabel} to ${journey?.destination?.label || 'Charlotte'}`}`
      : journey?.destination?.id === 'chester' ? 'I-77 South · follow signs for Chester' : 'I-77 North · follow signs for Charlotte';
    setPrompt(stopped ? `${gps} · E to get out` : gps);
    if (stopped && interactPressed) {
      interactPressed = false;
      exitVehicle();
    }
  }

  /**
   * Enter a non-mission scene directly.
   *
   * The Life hub, the neighbourhood doors and the Atlas all need to move the
   * player from one built place to another without inventing a mission. This is
   * the same loader missions use, with no mission attached.
   */
  /** Capture only stable, supported free-roam states. Transient poses and
   * active missions keep their existing story checkpoint semantics. */
  function worldPosition() {
    if(cabinLocked())return cabinRide.initial||undefined;
    if (!sceneInfo || destroyed) return undefined;
    if(freightLoan)return null; // never save a temporary fleet vehicle as personal ownership
    if(expressRuntime)return expressRuntime.ride.checkpoint;
    if(passengerRail)return passengerRail.checkpoint;
    if(sceneInfo.chesterArchitectureInterior)return chesterArchitectureReturn||undefined;
    if(sceneInfo.chesterKumlerInterior)return chesterKumlerReturn||undefined;
    if(currentSceneId===CHESTER_STATE_PARK_SCENE_ID)return chesterParkReturn||undefined;
    if (storefrontIdFromScene(currentSceneId)) return storefrontReturn || undefined;
    if (!currentMissionId && sceneInfo.venue && outside?.musicReturn) return outside.musicReturn;
    if(!currentMissionId&&sceneInfo.diningSpot&&outside?.mealReturn)return outside.mealReturn;
    // These venues preserve the outdoor checkpoint captured on entry: Continue
    // never restores a half-played show or leaves the parked car inside the club.
    if (!currentMissionId && sceneInfo.uptown && outside?.sceneId==='scene-district') return undefined;
    if (currentMissionId && !completed || !POSITION_SCENES.includes(currentSceneId)) return null;
    if (seatEntry || seatExit || cinematicPlayer?.active || photoMode || furnitureSeat ||
        (mode === 'foot' && !footState.grounded)) return undefined;
    return normalizeWorldPosition({
      version:1,sceneId:currentSceneId,mode,
      player:{x:player.x,y:player.y || 0,z:player.z,heading:player.heading},
      vehicle:vanMesh ? {id:activeVehicleType,x:vanState.x,z:vanState.z,heading:vanState.heading} : null,
      seatId:mode === 'vehicle' ? playerSeatId : null,
    });
  }

  function safeWorldCheckpoint(point) {
    const bounds = sceneInfo?.bounds;
    const inside = p => !bounds || (p.x >= bounds.minX && p.x <= bounds.maxX &&
      p.z >= bounds.minZ && p.z <= bounds.maxZ);
    if (!inside(point.player)) return false;
    if (point.mode === 'foot') {
      const ground = groundAt(footSurfaces,point.player.x,point.player.z,{feetY:point.player.y});
      if (!ground || Math.abs(ground.top-point.player.y)>0.35 ||
          blockedByCapsule(solidColliders(),point.player.x,point.player.z,point.player.y)) return false;
    }
    if (point.vehicle) {
      const car = point.vehicle;
      if (!inside(car) || !isVehicleType(car.id) ||
          !garageVehicles(save).some(entry=>entry.id===car.id) || readValet(save).stored[car.id]) return false;
      const config = vehicleConfig(car.id);
      const resolved = resolveVehicleFootprint({...car,speed:0},solidColliders({doors:false}),{
        radius:config.collision.halfWidth ?? config.collision.radius,
        halfLength:config.collision.halfLength ?? 1.3,
      });
      if (Math.hypot(resolved.x-car.x,resolved.z-car.z)>0.05) return false;
      if (point.mode === 'vehicle' && !config.seats?.some(seat=>seat.id===point.seatId)) return false;
    }
    return true;
  }

  function restoreWorldPosition(value) {
    const checkpoint = normalizeWorldPosition(value);
    if (!checkpoint) return {ok:false};
    loadingScreen.show();
    const result = loadScene(checkpoint.sceneId,null,{freeRoam:true,intro:false,checkpoint});
    updateCamera(1/60,true);
    hud.showToast(result.restored ? 'Resumed your saved location.' : 'Saved location changed; resumed at a safe spawn.',4);
    engine.renderer.domElement.focus?.();
    return {ok:true,restored:result.restored,scene:checkpoint.sceneId};
  }

  function enterScene(sceneId, { spawn = null } = {}) {
    if (!sceneId || !String(sceneId).startsWith('scene-')) return { ok: false, reason: 'Unknown scene.' };
    loadingScreen.show();
    loadScene(sceneId, null, { freeRoam: true, intro: false, spawn });
    updateCamera(1 / 60, true);
    const labels = {
      'scene-family-home': 'Home · Moving Day · E to interact',
      'scene-neighborhood': 'Downtown Chester · your car is in the drive · E to interact',
      'scene-apartments': '721 East Apartments · the leasing office is in the lobby',
      'scene-corridor': 'I-77 North · E to get in and drive · SC-9 → Rock Hill → Charlotte',
      'scene-wild-kingdom': 'Wild Kingdom · three runes, a shrine, and a portal home',
      [CLT_SCENE]: 'Charlotte Douglas · follow the terminal signs · P for Tours',
      [HUB_SCENE]: 'Tour hub · follow the venue signs · P for Tours',
      'scene-district': 'Free roam · your car is at the kerb · P for the phone',
    };
    if (labels[sceneId]) hud.showTutorial(labels[sceneId], 7);
    engine.renderer.domElement.focus?.();
    return { ok: true, scene: sceneId };
  }

  /** The final I-77 connector feeds the west 721 East driveway. Unlike
   * arriving by bus/on foot it must not take the player out of the car. */
  function enterCharlotteArrival() {
    if (currentSceneId !== 'scene-corridor') return { ok: false };
    if (mode !== 'vehicle' || playerSeatId !== 'driver' || seatEntry || seatExit) {
      return enterScene('scene-apartments', { spawn: { x: 0, z: 24, heading: Math.PI } });
    }
    const speed = Math.min(10, Math.max(0, vanState.speed));
    const entry = { x: -22, z: 24, heading: Math.PI / 2 };
    loadScene('scene-apartments', null, {
      freeRoam: true, intro: false, spawn: entry, vehicleSpawn: entry,
    });
    enterVehicle('driver', { continuing: true });
    vanState.speed = speed;
    updateCamera(1 / 60, true);
    engine.renderer.domElement.focus?.();
    return { ok: true, scene: currentSceneId, driving: true };
  }

  /** Continue at the same physical position, heading and signed speed. */
  function crossGarageMouth(hop) {
    const from = currentSceneId;
    const firstGarageDeparture = from === 'scene-family-home' && awaitingStarterGarageDeparture(save);
    if (!firstGarageDeparture && from === 'scene-family-home' && save.world?.entry?.stage === 'family-home') {
      callbacks.onHomeAction?.('leave', { save, sceneId: from });
    }
    const lift=interiorDoors.find(door=>door.id==='chester-garage-overhead')?.lift;
    loadScene(hop.scene, null, { freeRoam:true, intro:false,
      spawn:hop.vehicle, vehicleSpawn:hop.vehicle });
    const overhead=interiorDoors.find(door=>door.id==='chester-garage-overhead');
    if(overhead && Number.isFinite(lift)) {
      overhead.lift=lift;
      overhead.open=lift/fullTravel(GARAGE_OVERHEAD);
      overhead.setLift(lift);
    }
    enterVehicle('driver', { continuing:true });
    vanState.speed = hop.vehicle.speed;
    if (firstGarageDeparture) {
      callbacks.onHomeAction?.('garage-departure', { save, sceneId: currentSceneId });
      hud.showTutorial('Main Street · ease into the eastbound turn · follow SC-9 toward I-77', 7);
      // Presentation only. The authored handoff already restored the driver,
      // signed speed, objective and checkpoint before this camera cue begins.
      if (!reducedMotion && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
        streetRevealStarted = elapsed;
      }
    }
    updateCamera(1/60, true);
    hud.showToast(firstGarageDeparture ? 'Moving Day · Main Street, Chester'
      : hop.scene === 'scene-family-home' ? 'Family garage · pull through the gate at low speed' : 'Chester · Main Street', 3);
    engine.renderer.domElement.focus?.();
  }

  /** Step out of the house into the Chester block, with the car in the drive. */
  function leaveHome() {
    // Read the exit before loading: `loadScene` replaces `sceneInfo`. The spawn
    // is the front walk outside the door, clear of the porch overhang, so the
    // street is what the player sees rather than the inside of a shell.
    const exit = sceneInfo?.doorExit;
    const park = sceneInfo?.garage?.starterPark;
    const driveway = sceneInfo?.vanSpawn;
    const porch = exit?.spawn && driveway && openingKitStatus(save) === 'collected' &&
      vanMesh && park && distance(park, vanState) < 0.5;
    // Save the destination foot pose and parked car in the same write as the
    // story transition. Reloading on the doorstep must not restore an older
    // interior/garage pose after committing the porch departure.
    const position = porch ? normalizeWorldPosition({
      version: 1, mode: 'foot', sceneId: exit.to, player: { ...exit.spawn, y: 0 },
      vehicle: { ...familyHomeToStreet(driveway), id: activeVehicleType }, seatId: null,
    }) : null;
    callbacks.onHomeAction?.(position ? 'porch-departure' : 'leave', { save, sceneId: currentSceneId, position });
    if (!position && currentSceneId==='scene-family-home') activateActionOpening();
    if (position && awaitingStarterGarageDeparture(save)) return { left: false };
    loadScene(exit?.to || 'scene-neighborhood', null, {
      freeRoam: true,
      intro: false,
      spawn: exit?.spawn || familyHomeToStreet({ x: 0, z: 10.8, heading: -Math.PI / 2 }),
    });
    updateCamera(1 / 60, true);
    hud.showTutorial(awaitingStarterGarageDeparture(save)
      ? 'Main Street · your car is still in the family garage · go back through the front door'
      : exit?.label || 'Moving Day · your car is in the driveway · drive toward Charlotte', 7);
    engine.renderer.domElement.focus?.();
    return { left: true, scene: currentSceneId };
  }

  /**
   * Take the selected car from the Chester driveway onto I-77.
   *
   * Driving east out of the block is the normal route out of town. The corridor
   * is a separate compressed scene, so the transfer rebuilds it and puts the
   * player back in the driver's seat with the speed they arrived with instead of
   * asking them to get out and walk onto the interstate. A player who walked out
   * of town instead (`seat: false`) is stood on the SC-9 shoulder with the car
   * waiting in the near lane, so the exit works on foot too.
   */
  function enterCorridorFromNeighborhood({ seat = true } = {}) {
    const arrivingSpeed = Math.min(18, Math.max(4, vanState.speed));
    if (seat) callbacks.onHomeAction?.('road-link', { save, sceneId: currentSceneId, linkId: 'chester-i77' });
    loadScene('scene-corridor', null, { freeRoam: true, intro: false });
    updateCamera(1 / 60, true);
    if (seat) {
      enterVehicle('driver', { continuing: true });
      vanState.speed = arrivingSpeed;
      hud.showTutorial('I-77 North · W/S accelerate and reverse · A/D steer · Space brake · E to get out', 7);
    } else {
      hud.showTutorial('SC-9 · your car is in the near lane · E to get in · I-77 North to Charlotte', 7);
    }
    engine.renderer.domElement.focus?.();
    return { scene: 'scene-corridor', speed: seat ? arrivingSpeed : 0, seated: seat };
  }

  function transferRoadLink(link) {
    const arrivingSpeed = Math.min(18, Math.max(0, Math.abs(vanState.speed)));
    callbacks.onHomeAction?.('road-link', { save, sceneId: currentSceneId, linkId: link.id });
    if (link.destination) journey = createJourney(link.destination);
    loadScene(link.to, null, { freeRoam: true, intro: false,
      spawn: { ...link.spawn }, vehicleSpawn: { ...link.spawn } });
    enterVehicle('driver', { continuing: true });
    vanState.speed = arrivingSpeed;
    if(link.id===LORD_G_RUN.link)noteLordGDrive(null,link.id);
    updateCamera(1 / 60, true);
    if (link.to === 'scene-district' && pinnedMapVenue) {
      const target = pinnedMapVenue;
      navigateTo('venue:' + target);
    } else if (link.to === 'scene-district' && pinnedOpeningVenue) {
      const gig = openingCareerGig(save, { hour: cityHour, day: cityDay });
      const target = pinnedOpeningVenue;
      pinnedOpeningVenue = null;
      if (gig?.venueId === target && gig.state !== 'complete') navigateTo(gig.marker);
    }
    hud.showTutorial(link.to === 'scene-corridor'
      ? (link.destination === 'chester' ? 'I-77 South · follow the Chester exit signs' : 'I-77 North · keep driving to Charlotte · follow the arrival signs')
      : link.to === 'scene-district' ? 'Meridian · Main City · drive along the avenue to studios and venues'
      : link.to === SOUTHERN_I77 ? 'I-77 South · Exit 62 SC-56 · Exit 55 Great Falls'
      : link.to === I85_SCENE ? 'I-85 South · Gastonia direction · signed turnaround for I-77 South'
      : link.to === 'scene-airport' ? 'Airport · follow the terminal and cargo signs · park to meet Tariq'
      : '721 East · your parking lot · E to leave the car when stopped', 8);
    engine.renderer.domElement.focus?.();
    return { scene: link.to, speed: arrivingSpeed };
  }

  /**
   * The drive home: southbound through the corridor gate and back onto Main
   * Street, still in the driver's seat and still moving at the speed the
   * interstate allowed.
   */
  function enterNeighborhoodFromCorridor(hop = {}) {
    // The corridor's own return contract: the car comes home on Main Street,
    // not in the driveway, and the player starts beside it.
    const home = sceneInfo?.returnExit?.spawn || { x: 44, z: 12, heading: -Math.PI / 2 };
    // A trip west from the interstate continues to the actual home, not merely
    // the town boundary. Don't replace a different destination the driver picked.
    if (!pinnedJourney) pinnedJourney = 'chester';
    familyWelcomeShown = false;
    loadScene('scene-neighborhood', null, {
      freeRoam: true,
      intro: false,
      spawn: { x: home.x, z: home.z, heading: home.heading },
      vehicleSpawn: { x: home.x, z: home.z, heading: home.heading },
    });
    updateCamera(1 / 60, true);
    enterVehicle('driver', { continuing: true });
    vanState.speed = Math.max(0, Math.min(18, hop.speed ?? 0));
    vanState.heading = home.heading;
    hud.showToast(pinnedJourney === 'chester' ? 'Chester · Follow Main Street to Family Garage' : 'Chester · Main Street', 4);
    engine.renderer.domElement.focus?.();
    return { scene: 'scene-neighborhood', speed: vanState.speed };
  }

  function legArrival(info) {
    const arrival = info?.arrival || null;
    if (!arrival) return null;
    if (arrival.destination && arrival.destination !== journey?.destination?.id) return null;
    return arrival;
  }

  /** Choose which way the next drive goes: to Charlotte or back to Chester. */
  function setJourney(destinationId = 'charlotte') {
    journey = createJourney(destinationId);
    guidance = createGuidance({
      sceneId: currentSceneId,
      map: sceneInfo?.map,
      milestones: milestonesForScene(currentSceneId, sceneInfo),
      arrival: legArrival(sceneInfo),
      gate: gateForScene(currentSceneId, { destination: journey.destination.id }),
      destination: journey.destination,
    });
    return { ok: true, destination: journey.destination.id, label: journey.destination.label };
  }

  // Infer the return leg from sustained forward driving on the correct
  // carriageway, not merely from a stationary turn or reversing in a bay.
  function followDirectionOfTravel() {
    if (currentSceneId !== 'scene-corridor' || mode !== 'vehicle' ||
        playerSeatId !== 'driver' || seatEntry || seatExit || currentMissionId) return;
    const destination = corridorTravelDestination(vanState);
    // Meridian is reached through Charlotte, so northbound travel keeps that itinerary.
    if (destination === 'charlotte' && ['meridian', 'airport'].includes(journey?.destination?.id)) return;
    if (destination && destination !== journey?.destination?.id) {
      setJourney(destination);
      hud.showToast(destination === 'chester' ? 'I-77 South · Chester return' : 'I-77 North · Charlotte', 3);
    }
  }

  function onChesterLot() { return Boolean(sceneInfo?.home && sceneInfo?.street); }
  function familyLocalZ(z) {return z-(sceneInfo?.familyPlotOffsetZ??0);}
  function homeRoomAt(x,localZ){return sceneInfo?.home?familyRoomAtScene(sceneInfo,x,localZ):authoredHomeRoomAt(x,localZ);}
  function inFamilyInterior() {
    if (!onChesterLot() || mode !== 'foot') return false;
    const z=familyLocalZ(player.z);
    const room = homeRoomAt(player.x,z);
    if (!room || room.id === 'garage') return false;
    const passage = FAMILY_GARAGE_PASSAGE;
    if (z >= passage.z && z <= passage.z + passage.width &&
        player.x > passage.x - PLAYER_RADIUS - 0.16) return false;
    return true;
  }

  function canReachHomeVehicle() {
    if (!vanMesh || mode !== 'foot' || distance(player,vanState) > 4.4) return false;
    // A short distance through a wall doesn't put a driver next to their car.
    if (onChesterLot()) {
      const room = homeRoomAt(player.x,familyLocalZ(player.z));
      if (room && room.id !== 'garage') return false;
    }
    return true;
  }

  function familyLastMile() {
    if (pinnedJourney !== 'chester' || currentMissionId) return null;
    const collision = currentVehicleConfig().collision;
    return familyReturnStage({
      scene: currentSceneId, mode, position: mode === 'vehicle' ? vanState : player,
      vehicle: vanMesh ? { ...vanState, radius:collision.halfWidth ?? collision.radius,
        halfLength:collision.halfLength } : null, inside: inFamilyInterior(),
      frontDoor: sceneInfo?.homeAnchors?.find(anchor=>anchor.id === 'home-door'),
    });
  }

  /** The live guidance readout, for the HUD and the acceptance harness. */
  function guidanceReadout() {
    const local = familyLastMile();
    if (local) return { ok: true, scene: currentSceneId, destination: DESTINATIONS.chester.label, ...local };
    const point = mode === 'vehicle' ? vanState : player;
    const readout = guidance?.updateAt(point.x, point.z, point.heading);
    if (!readout?.ok) return null;
    return {
      scene: currentSceneId,
      destination: journey?.destination?.label || null,
      ...readout,
      route: guidance.routePoints(),
    };
  }

  function journeyPhoneView() {
    const point = mode === 'vehicle' ? vanState : player;
    const next = activeRegionalExit();
    const planned = DESTINATIONS[pinnedJourney];
    const local = familyLastMile();
    const readout = local || guidance?.updateAt(point.x, point.z, point.heading);
    return {
      destination: planned?.id || journey?.destination?.id || null,
      label: planned?.label || journey?.destination?.label || null,
      instruction: next ? roadLinkPrompt(next, point) : (local || readout?.ok) ? readout.instruction : null,
      remaining: next || local?.arrived ? null : (local || readout?.ok) ? readout.remainingLabel : null,
      arrived: Boolean((local || readout?.ok) && readout.arrived),
      route: local?.route ?? guidance?.routePoints() ?? [],
      options: journeyChoices(planned ? { destination: planned } : journey, currentSceneId)
        .map(option=>option.id === 'chester' ? { ...option, here: inFamilyInterior() } : option),
    };
  }

  /**
   * Emergency recovery. Find the nearest patch of floor the capsule actually
   * fits on, then re-seat the walker, the body and the camera there. It never
   * disables collision and never edits the save.
   */
  function unstuck() {
    if (mode === 'vehicle') {
      if (!vanMesh || playerSeatId !== 'driver' || seatEntry || seatExit || Math.abs(vanState.speed) > 2) {
        hud.showToast('Stop the vehicle and finish entering or exiting before recovery.', 4);
        return { ok: false, reason: 'vehicle-not-ready' };
      }
      const config = currentVehicleConfig();
      // Keep recovery on this leg, not across a scene handoff threshold.
      const bounds = { ...sceneInfo.bounds };
      if (currentSceneId === 'scene-corridor') {
        bounds.minZ = Math.max(bounds.minZ, 12);
        bounds.maxZ = Math.min(bounds.maxZ, 908);
      } else if (currentSceneId === 'scene-neighborhood') {
        bounds.maxX = Math.min(bounds.maxX, 52);
      }
      const spot = findVehicleRecovery(vanState, {
        roads: sceneInfo.map?.roads || [],
        surfaces: sceneInfo.grounds || [],
        maxDistance: 120,
        colliders: [...solidColliders({ doors: false }), ...trafficObstacleBoxes()],
        bounds,
        radius: config.collision.halfWidth ?? config.collision.radius,
        halfLength: config.collision.halfLength ?? 1.3,
      });
      if (!spot) {
        const pose = { sceneId: currentSceneId, x: vanState.x, z: vanState.z, heading: vanState.heading, speed: vanState.speed };
        hud.showToast(`Unstuck found no clear floor within 120 m of ${Number.isFinite(vanState.x) ? vanState.x.toFixed(0) : '?'}, ${Number.isFinite(vanState.z) ? vanState.z.toFixed(0) : '?'}.`, 4);
        return { ok: false, reason: 'no-safe-road', pose };
      }
      vanState = { ...vanState, x: spot.x, z: spot.z, heading: spot.heading, speed: 0, steer: 0 };
      vanMesh.position.set(spot.x, 0, spot.z);
      vanMesh.rotation.y = spot.heading;
      vanMesh.updateMatrixWorld(true);
      syncPlayerToVan();
      updateCamera(1 / 60, true);
      drawMap();
      hud.showToast(`Unstuck · vehicle moved ${spot.moved.toFixed(1)} m to clear road`, 4);
      return { ok: true, ...spot, vehicle: true };
    }
    const colliders = solidColliders();
    const feetY = player.y || 0;
    const spot = safeSpot({
      colliders,
      surfaces: footSurfaces,
      x: player.x,
      z: player.z,
      feetY,
      radius: PLAYER_RADIUS,
      maxRadius: 7,
    });
    if (!spot.found) {
      hud.showToast('Unstuck found no clear floor nearby.', 4);
      return { ok: false, reason: 'no-safe-spot' };
    }
    player = { ...player, x: spot.x, z: spot.z, speed: 0 };
    footState = { x: spot.x, y: feetY, z: spot.z, vy: 0, grounded: true };
    if (playerMesh) playerMesh.position.set(spot.x, feetY, spot.z);
    updateCamera(1 / 60, true);
    hud.showToast(spot.moved > 0 ? `Unstuck · moved ${spot.moved.toFixed(1)} m to clear floor` : 'Unstuck · already on clear floor', 4);
    return { ok: true, ...spot, blockedBy: blockedByCapsule(colliders, spot.x, spot.z, feetY)?.tag || null };
  }

  /** Leave the parents' house for the neighbourhood, car and all. */
  function leaveParentsHouseScene() {
    loadScene('scene-neighborhood', null, { freeRoam: true, intro: false });
    updateCamera(1 / 60, true);
    hud.showTutorial('Downtown Chester · your car is in the drive · E to interact', 7);
    engine.renderer.domElement.focus?.();
    return { ok: true, scene: currentSceneId };
  }

  /** Pause-menu Free Roam: the city street, no mission attached. */
  function enterFreeRoamScene() {
    loadScene('scene-district', null, { freeRoam: true, intro: false });
    updateCamera(1 / 60, true);
    hud.showTutorial('Free roam · your car is at the kerb · P for the phone', 7);
    engine.renderer.domElement.focus?.();
    return { ok: true, scene: currentSceneId };
  }

  /** The production gate's report for the scene that is actually loaded. */
  function walkabilityGate() {
    return sceneGate;
  }

  /** Developer walkability report for the scene that is actually loaded. */
  function debugWalkability() {
    const rooms = sceneInfo?.rooms || sceneInfo?.apartmentRooms || [];
    return auditWalkability({
      colliders: sceneInfo?.colliders || [],
      grounds: normaliseGrounds(sceneInfo?.grounds || []),
      spawn: { x: player.x, z: player.z },
      rooms,
      radius: PLAYER_RADIUS,
    });
  }

  // ---------------------------------------------------- collision overlay ---
  let collisionOverlay = null;

  /**
   * Developer overlay: every solver collider as a red wire box, every walkable
   * surface as a cyan outline and the player capsule as a ring. Purely visual;
   * collision itself is unchanged.
   */
  function debugCollision(on = !collisionOverlay) {
    if (!on) {
      if (collisionOverlay) {
        engine.scene.remove(collisionOverlay.group);
        engine.disposeScene?.(collisionOverlay.group) ?? collisionOverlay.group.traverse((node) => {
          node.geometry?.dispose?.();
          node.material?.dispose?.();
        });
        collisionOverlay = null;
      }
      return { on: false };
    }
    if (collisionOverlay) return { on: true, colliders: collisionOverlay.colliders, surfaces: collisionOverlay.surfaces };
    const group = new THREE.Group();
    group.name = 'walkability-overlay';
    const solids = solidColliders();
    const points = [];
    const edge = (a, b) => points.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    for (const box of solids) {
      const y0 = Number.isFinite(box.minY) ? box.minY : 0;
      const y1 = Number.isFinite(box.maxY) ? box.maxY : 2.4;
      const corners = [
        [box.minX, y0, box.minZ], [box.maxX, y0, box.minZ], [box.maxX, y0, box.maxZ], [box.minX, y0, box.maxZ],
        [box.minX, y1, box.minZ], [box.maxX, y1, box.minZ], [box.maxX, y1, box.maxZ], [box.minX, y1, box.maxZ],
      ];
      [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]
        .forEach(([a, b]) => edge(corners[a], corners[b]));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    group.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xff3355, transparent: true, opacity: 0.85, depthTest: false })));
    const grounds = normaliseGrounds(sceneInfo?.grounds || []);
    const groundPoints = [];
    grounds.forEach((surface) => {
      const y = (Number(surface.top) || 0) + 0.02;
      edge([surface.minX, y, surface.minZ], [surface.maxX, y, surface.minZ]);
      edge([surface.maxX, y, surface.minZ], [surface.maxX, y, surface.maxZ]);
      edge([surface.maxX, y, surface.maxZ], [surface.minX, y, surface.maxZ]);
      edge([surface.minX, y, surface.maxZ], [surface.minX, y, surface.minZ]);
    });
    const groundGeometry = new THREE.BufferGeometry();
    groundGeometry.setAttribute('position', new THREE.Float32BufferAttribute(groundPoints, 3));
    group.add(new THREE.LineSegments(groundGeometry, new THREE.LineBasicMaterial({ color: 0x4fd1c5, transparent: true, opacity: 0.8, depthTest: false })));
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.05, PLAYER_RADIUS - 0.03), PLAYER_RADIUS, 32),
      new THREE.MeshBasicMaterial({ color: 0x7cf6c9, side: THREE.DoubleSide, depthTest: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(player.x, (player.y || 0) + 0.04, player.z);
    group.add(ring);
    group.renderOrder = 999;
    engine.scene.add(group);
    collisionOverlay = { group, ring, colliders: solids.length, surfaces: grounds.length };
    hud.showToast('Collision overlay · red solids, cyan floors, green capsule · Shift+F9 closes', 5);
    return { on: true, colliders: solids.length, surfaces: grounds.length };
  }

  function roadsideFoodContext() {
    return nearbyRoadsideFood(sceneInfo?.roadsideFood,{
      mode,position:mode==='vehicle'?vanState:player,speed:vanState?.speed,hour:cityHour,
      driver:playerSeatId==='driver'&&!seatEntry&&!seatExit,
      blocked:!!(currentMissionId||furnitureSeat||furnitureBuild||liveDialogue),
    });
  }

  function roadsideFoodObjectives() {
    const order=roadsideFoodContext();
    if(!order)return false;
    const {menu,ready}=order;
    if(ready)setPrompt(`Press E to buy ${menu.label} ($${menu.price})`);
    else setPrompt('Stop at the Meridian Diner pickup window to order');
    if(interactPressed){
      interactPressed=false;
      if(ready){
        const result=callbacks.onPurchaseRoadsideFood?.(menu.id);
        if(result?.ok)save=result.save;
        if(result?.message)hud.showToast(result.message,3.4);
      }
    }
    return true;
  }

  function restaurantMealContext() {
    return {venueId:sceneInfo?.venue?.id,day:cityDay,hour:cityHour};
  }

  function seatAndOrderRestaurantMeal(spot) {
    if(furnitureApproach||furnitureSeat||!footState.grounded||playerIdentityStatus==='loading')return;
    const immediate=availableFurnitureSeat([spot.seat],player,solidColliders());
    if(immediate&&startFurnitureSeat(immediate)){
      pendingRestaurantMeal=spot;
      return;
    }
    const seat=nearestFurnitureApproach([spot.seat],player,solidColliders(),{radius:1.55});
    if(!seat){hud.showToast('The dining chair is blocked.',3);return;}
    furnitureApproach={scene:sceneInfo,seat,remaining:2.8,restaurantOrder:spot};
  }

  function restaurantDiningObjectives(spot) {
    if(furnitureSeat){setSeatedPrompt();return true;}
    if(furnitureApproach?.restaurantOrder===spot){
      setPrompt('Walking to the dining chair · move to cancel');
      return true;
    }
    if(!footState.grounded||playerIdentityStatus==='loading')return false;
    if(distance(player,spot.order)<=spot.order.radius){
      const status=restaurantMealStatus(save,spot.offerId,restaurantMealContext());
      setPrompt(status.ok?`Press E to order the ${status.menu.label.toLowerCase()} ($${status.menu.price}) · sit at the table`:status.reason);
      if(interactPressed){
        interactPressed=false;
        if(status.ok)seatAndOrderRestaurantMeal(spot);
      }
      return true;
    }
    const seat=availableFurnitureSeat([spot.seat],player,solidColliders());
    if(!seat)return false;
    setPrompt('Press E to sit at the dining table');
    if(interactPressed){interactPressed=false;startFurnitureSeat(seat);}
    return true;
  }

  function settleSeatedRestaurantMeal(spot) {
    if(sceneInfo?.diningSpot!==spot||furnitureSeat?.seat.id!==spot.seat.id||furnitureSeat.phase!=='seated')return false;
    const result=callbacks.onPurchaseRestaurantMeal?.(spot.offerId,restaurantMealContext());
    if(!result?.ok){
      if(result?.message||result?.reason)hud.showToast(result.message||result.reason,3.8);
      return false;
    }
    save=result.save;
    hud.showToast(result.message,3.8);
    familyMeal.start({actor:playerMesh,authored:playerFigure?.model,root:sceneInfo.root,seat:furnitureSeat.seat,
      serving:spot.serving,label:'Eating lunch',reduced:reduceItemMotion()});
    return true;
  }

  function interiorObjectives(delta) {
    const venue = sceneInfo?.venue;
    if (!venue || mode !== 'foot') return;
    const open = isVenueOpen(venue, cityHour);
    const hoursLabel = venueHoursLabel(venue);
    syncVenueHost();
    if (crownShow) {
      if (distance(player, venue.exit) <= venue.exit.radius) {
        setPrompt(`Press E to leave ${venue.name} · the show will be abandoned`);
        if (interactPressed) leaveVenue();
        return;
      }
      runCrownShowObjectives(delta);
      return;
    }
    if (circuitShow) {
      if (distance(player, venue.exit) <= venue.exit.radius) {
        setPrompt(`Press E to leave ${venue.name} · the set will be abandoned`);
        if (interactPressed) leaveVenue();
        return;
      }
      runCircuitObjectives(delta);
      return;
    }
    if (distance(player, venue.exit) <= venue.exit.radius) {
      setPrompt(ringPrompt({ ring: 'exit', venue, open, hoursLabel }).label);
      if (interactPressed) leaveVenue();
      return;
    }
    // Chapter 8's artist path runs the Neon Room's stage ring and Nia's bill.
    // The room's own activity ring pays a venue fee; this is the mission, so it
    // takes the frame first and leaves the ring free afterwards.
    if (isStoryChapterMission(currentMissionId) && run?.status === 'active') {
      runChapterVenueObjectives(venue);
      return;
    }
    if (customMusicObjective()) return;
    if (!currentMissionId && sceneInfo.uptown) { uptownClubObjectives(venue,delta); return; }
    if(!currentMissionId&&sceneInfo.diningSpot&&restaurantDiningObjectives(sceneInfo.diningSpot))return;
    if(!currentMissionId&&sceneInfo.buildBuy){
      if(furnitureSeat){setPrompt('Press E to stand up · move to stand');return;}
      if(distance(player,sceneInfo.buildBuy)<=sceneInfo.buildBuy.radius){
        setPrompt('Press E for Build / Buy · furnish Studio 808');
        if(interactPressed)openRoomBuild('808');
        return;
      }
      const seat=mode==='foot'&&footState.grounded&&availableFurnitureSeat((sceneInfo.furnitureSeats||[]).filter(freePlayerSeat),player,solidColliders());
      if(seat&&playerIdentityStatus!=='loading'){
        setPrompt('Press E to sit on the '+seat.label);
        if(interactPressed){interactPressed=false;startFurnitureSeat(seat);}
        return;
      }
    }
    if (distance(player, venue.activity) <= venue.activity.radius) {
      // An unnamed second single is finished but not closed: the console is
      // where the name belongs, and it asks every time the player comes back.
      if (venue.id === STUDIO_BOOKING_VENUE && secondSingleExpects(save, 'master-named')) {
        setPrompt('Press E to name the new master');
        if (interactPressed) void runSecondSingleNaming();
        return;
      }
      if (!currentMissionId && venue.id === STUDIO_BOOKING_VENUE) {
        const block = labelStudioConflict(save, { day: cityDay, hour: cityHour, hours: 0.001 });
        if (block?.status === 'booked' && mogulContext().atStudioDesk && (cityDay - 1) * 24 + cityHour >= block.start) {
          setPrompt('Press E to open your TGG label session');
          if (interactPressed) {
            interactPressed = false;
            hud.togglePhone(true, 'mogul');
          }
          return;
        }
      }
      // The room's own activity is locked to the night it ran, not the clock
      // day: a support bill still owns the ring after an earlier activity.
      const venueState = readVenueState(save, venue.id);
      const bill = circuitBookingFor(save, { venueId: venue.id, day: cityDay, hour: cityHour });
      const night = bookingNight(cityDay, cityHour);
      const worked =
        venueState.lastActivityDay === cityDay ||
        (night != null && Number(venueState.lastActivityNight) === night);
      const prompt = ringPrompt({
        ring: 'activity',
        venue,
        open,
        hoursLabel,
        support: bill?.support ? bill : null,
        worked,
      });
      setPrompt(prompt.label);
      if (interactPressed && prompt.action === 'activity') runVenueActivity(venue);
      return;
    }
    if (venue.shift && distance(player, venue.shift) <= venue.shift.radius) {
      // The station pays your own career first at its home venue, then any work
      // a decision unlocked here, then the ordinary shift.
      const career = careerWork(save, { hour: cityHour, day: cityDay });
      const side = sideWork(save, { venueId: venue.id, hour: cityHour, day: cityDay })[0] || null;
      const careerWorkedHere = !!career.workedToday && career.venue?.id === venue.id;
      const shiftDone = readVenueState(save, venue.id).lastShiftDay === cityDay || careerWorkedHere;
      const prompt = ringPrompt({ ring: 'shift', venue, open, career, side, shiftDone, hoursLabel });
      setPrompt(prompt.label);
      if (!interactPressed) return;
      if (prompt.action === 'career') runCareerWork(venue, career);
      else if (prompt.action === 'side') runSideWork(venue, side);
      else if (prompt.action === 'shift') runVenueShift(venue);
      return;
    }
    ambientNpcTalk();
  }

  /** One day of career work at the career's home venue, once per day. */
  function runCareerWork(venue, career) {
    bankWork(venue, career.label, career.track.work, callbacks.onCareerWork?.({ venueId: venue.id, hour: cityHour, day: cityDay }));
  }

  /** Flag-unlocked work at a second room: the same day, a different stage. */
  function runSideWork(venue, side) {
    bankWork(
      venue,
      'Side work',
      side.work,
      callbacks.onCareerWork?.({ venueId: venue.id, hour: cityHour, day: cityDay, sideId: side.id }),
    );
  }

  /**
   * Working a room settles any district opportunity accepted for it. The venue
   * has already paid through its own table; this only closes the job, once.
   */
  function settleOpportunityHere(venueId) {
    if (!venueId || !activeOpportunityAt(save, venueId)) return null;
    // Same settlement for every kind of room work, including a plain shift.
    const result = callbacks.onOpportunityWork?.({ venueId, day: cityDay, hour: cityHour });
    if (result?.save) {
      save = result.save;
      hud.setSave(save);
    }
    return result;
  }

  function bankWork(venue, title, work, result) {
    if (!result?.save) {
      hud.showToast(`${work} is not available right now.`, 3);
      return;
    }
    save = result.save;
    hud.setSave(save);
    hud.showToast(result.line, 4.6);
    if (result.tierUp) {
      hud.showSubtitle(title, `Rank up · ${result.rank}`, 4.4);
      audio.success();
    } else {
      hud.showSubtitle(venue.npc?.name || venue.name, result.line, 4);
    }
    settleOpportunityHere(venue.id);
    syncPhone();
  }

  function runVenueShift(venue) {
    const result = applyVenueShift(venue.id, readVenueState(save, venue.id), { day: cityDay, hour: cityHour });
    if (!result) {
      hud.showToast('That shift is not available right now.', 2.8);
      return;
    }
    commitVenueOutcome(venue.id, result);
    callbacks.onPhone?.('shift', { venueId: venue.id, pay: result.cash });
    syncPhone();
  }

  // ---------------------------------------------------------------- phone ---

  /** Objective ids do not always match trigger keys; these aliases bridge them. */
  const OBJECTIVE_TRIGGERS = {
    'reach-neon-room': 'venue',
    'check-booth': 'soundcheck',
    'play-live-set': 'booth',
    'drive-cargo': 'pickup',
    'load-cargo': 'pickup',
    'deliver-studio': 'delivery',
    'unload-cargo': 'delivery',
    'cf-collect-van': 'curb',
    'cf-load-cargo': 'pickup',
    'cf-deliver-airport': 'hall',
    'cf-return-van': 'curb',
    'cf-master-to-studio': 'delivery',
  };

  function objectivePoint() {
    if (!run) {
      if (pendingWorldMission && navTarget) return navTarget;
      if (navTarget?.id?.startsWith('custom-music:')) return navTarget;
      if (awaitingStarterGarageDeparture(save)) {
        if (currentSceneId === 'scene-neighborhood' && !vanMesh) {
          return sceneInfo?.homeAnchors?.find(a => a.id === 'home-door') || null;
        }
        if (currentSceneId === 'scene-family-home') {
          if (mode === 'vehicle') return {x:FAMILY_DRIVEWAY.x,z:FAMILY_DRIVEWAY.homeZ,label:'Garage driveway · Main Street'};
          if (openingKitStatus(save) === 'collected' && homeRoomAt(player.x, player.z)?.id !== 'garage') {
            return { x: 0, z: 6.6, label: 'Front porch · your car' };
          }
          const done=save.world.entry.movingDay?.done || [];
          if (done.includes('pack') && done.includes('gear') && done.includes('family') && done.includes('breakfast')) {
            const garage=homeRoomAt(player.x,player.z)?.id === 'garage';
            return garage && vanMesh
              ? {x:vanState.x,z:vanState.z,label:done.includes('load')?'Get in your car':'Load the boxes and music gear'}
              : {...FAMILY_RETURN_POINTS.sideDoor,label:'Kitchen side door · Family garage'};
          }
        }
      }
      if (currentSceneId === 'scene-corridor') {
        const destination = journey?.destination?.id;
        return corridorMapGoal(sceneInfo, destination, gateForScene(currentSceneId, { destination }));
      }
      if (mode === 'vehicle' && (activeRegionalExit() || ['scene-neighborhood', 'scene-apartments'].includes(currentSceneId))) return currentRoadExit();
      if (mode === 'vehicle' && navTarget?.id?.startsWith('road:')) {
        return roadLinksFor(currentSceneId).find(link => 'road:' + link.id === navTarget.id) || null;
      }
      return null;
    }
    if (currentMissionId === FLATS_INVITE_ID && run.status === 'active') {
      return flatsInvitePoint(currentStep(run)?.objectiveId, sceneInfo, vanMesh && vanState, mode === 'vehicle' && playerSeatId === 'driver');
    }
    if (isDay4Mission(currentMissionId)) {
      const beat = day4Beat(currentMissionId, currentStep(run)?.objectiveId);
      if (!beat) return null;
      if (sceneInfo?.venue) {
        const point = day4Point(beat);
        return point ? { x: point.x, z: point.z, label: point.label } : null;
      }
      const trigger = sceneInfo?.triggers?.[beat.point];
      return trigger ? { x: trigger.x, z: trigger.z, label: beat.prompt } : null;
    }
    const step = currentStep(run)?.objectiveId;
    if (!step) return null;
    const label = run.steps?.find((entry) => entry.objectiveId === step)?.label || mission?.title || 'Objective';
    const triggers = sceneInfo?.triggers || {};
    const trigger = triggers[step] || triggers[OBJECTIVE_TRIGGERS[step]];
    if (trigger) return { x: trigger.x, z: trigger.z, label };
    if (step === 'meet-zara-kade') {
      const zara = npcs.find((npc) => npc.data.id === 'zara-kade');
      if (zara) return { x: zara.data.position.x, z: zara.data.position.z, label: 'Zara Kade' };
    }
    return null;
  }

  /** Rebuild everything the phone renders from the live save and session. */
  /**
   * Advance Imani's second single when the objective it waits on happens. The
   * save is persisted through the same music callback the ledger uses, so a
   * reload can never lose a finished objective; nothing is paid here.
   */
  function noteSecondSingle(event, extra = {}) {
    if (!secondSingleExpects(save, event)) return null;
    const result = advanceSecondSingle(save, event, { ...extra, day: cityDay });
    if (!result.ok) {
      if (result.reason) hud.showToast(result.reason, 4);
      return result;
    }
    save = callbacks.onMusic?.({ save: result.save }) || result.save;
    hud.setSave(save);
    hud.setMission(SECOND_SINGLE, secondSingleRun(save));
    hud.showToast(result.complete ? 'Second Door · the brief is finished' : `Objective: ${result.stepLabel}`, 4);
    audio.blip?.(740, 0.09, 'triangle', 0.1);
    syncPhone();
    return result;
  }

  /** Ask for the new master's name, then close the mission and pay it once. */
  async function runSecondSingleNaming(trackId = null) {
    if (hud.dialogueOpen || !secondSingleExpects(save, 'master-named')) return;
    const activeRun = run;
    const activeScene = currentSceneId;
    const activeState = readSecondSingle(save);
    const percent = activeState.takePercent;
    const target = trackId || activeState.trackId;
    const choice = await hud.playDialogue({
      lines: [
        {
          speakerId: NORTHSIDE_LABEL.contactId,
          line: `${percent ? `${percent}%, ` : ''}room tempo, dry, and nothing like the last one. That is a single. What are you calling it?`,
        },
      ],
      branch: {
        id: 'second-single-title',
        prompt: 'Second Door · name the master',
        options: SECOND_SINGLE_TITLES.map((entry) => ({
          id: entry.id,
          label: entry.title,
          response: `“${entry.title}.”`,
        })),
      },
      speakerFor: speakerName,
    });
    if (!stillLive(activeRun, activeScene) || !secondSingleExpects(save, 'master-named')) return;
    // Closed without a name: leave the objective open. The console and the
    // release desk both ask again, so this can never dead-end the mission.
    if (!choice) return;
    const picked = SECOND_SINGLE_TITLES.find((entry) => entry.id === choice) || SECOND_SINGLE_TITLES[0];
    const named = nameSecondSingleTrack(save, { trackId: target, title: picked.title });
    if (!named.ok) {
      hud.showToast(named.reason, 3.8);
      return;
    }
    save =
      callbacks.onSecondSingleComplete?.({ save: named.save, trackId, title: named.title }) || named.save;
    hud.setSave(save);
    hud.setMission(SECOND_SINGLE, secondSingleRun(save));
    hud.showToast(`Second Door · “${named.title}” is in Records`, 5.2);
    hud.showSubtitle('Imani Rowe', SECOND_SINGLE_COMPLETE_LINE, 7);
    audio.success();
    syncPhone();
  }

  function withThreadSenders(contacts, phone) {
    const known = new Set(contacts.map((contact) => contact.id));
    const extra = [...new Set((phone?.threads || []).map((thread) => thread.contactId))]
      .filter((id) => id && !known.has(id))
      .map((id) => {
        const character = characterById(id);
        if (!character) return null;
        return {
          id,
          name: character.name,
          role: id === NORTHSIDE_LABEL.contactId ? 'Northside Label & Management · A&R' : character.role || 'Contact',
          bio: character.bio || '',
          number: id === NORTHSIDE_LABEL.contactId ? 'Northside · Studio Row' : '',
          venueId: null,
          hint: character.voice || '',
          relationship: null,
        };
      })
      .filter(Boolean);
    return [...contacts, ...extra];
  }

  function mogulContext() {
    const studioDesk = sceneInfo?.venue?.id === 'studio-808' ? sceneInfo.venue.activity :
      currentSceneId === 'scene-studio' ? sceneInfo?.console : null;
    return { day: cityDay, hour: cityHour,
      atStudioDesk: !currentMissionId && mode === 'foot' && Boolean(studioDesk && distance(player, studioDesk) <= studioDesk.radius),
    };
  }

  function syncChartCover() {
    if (!sceneInfo?.setChartCover || cinematicPlayer?.active || photoMode) return;
    sceneInfo.setChartCover(chartCoverCampaign(save, { day: cityDay, hour: cityHour }));
  }

  function syncPhone() {
    if (!save || destroyed) return;
    syncChartCover();
    // The board refreshes with the city day. Keeping the refresh in the save
    // layer means opening the phone, crossing midnight and a reload all see the
    // same offers and the same missed-booking consequences.
    const synced = callbacks.onBookingSync?.({ day: cityDay, hour: cityHour });
    if (synced && synced !== save) {
      save = synced;
      hud.setSave(save);
    }
    // The district board rolls with the same night clock: new posts, and the
    // consequences for a job that ran out of time while the player was driving.
    const opportunities = callbacks.onOpportunitySync?.({ day: cityDay, hour: cityHour });
    if (opportunities && opportunities !== save) {
      save = opportunities;
      hud.setSave(save);
    }
    // The street follows the booking board live: accept a booking while standing
    // outside and the marquee and queue appear without a scene reload.
    if (currentSceneId === 'scene-district') {
      const street = districtEvents(save, { day: cityDay, hour: cityHour });
      sceneInfo?.setEvents?.(street);
      sceneInfo?.setMogulSigns?.(mogulChart(save));
      districtCast?.setBooked?.(street.map((event) => event.venueId));
    }
    const phone = readPhone(save);
    const messages = phone.threads.reduce((sum, thread) => sum + (thread.unread || 0), 0);
    const alerts = phone.alerts.filter((alert) => !alert.read).length;
    // Imani's second single is a career mission, not a story run: it borrows
    // the phone's active-mission block while it runs. Once it is complete the
    // catalogue row is the record; it is no longer “in progress”.
    const second = run || readSecondSingle(save).status !== 'active' ? null : secondSingleRun(save);
    if (second) hud.setMission(SECOND_SINGLE, second);
    const active = run
      ? {
          title: mission?.title || 'Mission',
          detail: `${run.stepIndex + 1}/${run.steps?.length || 0} · ${run.steps?.[run.stepIndex]?.label || 'In progress'}`,
          steps: (run.steps || []).map((step) => ({ label: step.label })),
          stepIndex: run.stepIndex,
        }
      : second
        ? {
            title: SECOND_SINGLE.title,
            detail: `${second.stepIndex + 1}/${second.steps.length} · ${second.steps[second.stepIndex]?.label || 'Complete'}`,
            steps: second.steps.map((step) => ({ label: step.label })),
            stepIndex: second.stepIndex,
          }
        : null;
    const view = { ...save, world: { ...save.world, hour: cityHour, day: cityDay } };
    const careerLoop = careerLoopView(save, { hour: cityHour, day: cityDay });
    hud.setPhoneData({
      hour: cityHour,
      day: cityDay,
      phone,
      // A label writes before it is in the phone book. Any thread whose sender
      // is not a saved contact still resolves to a name, so Northside's first
      // note never shows up as “Contact”.
      contacts: withThreadSenders(contactRecords(save), phone),
      crewHangout:crewHangoutView(save,!currentMissionId&&!readRide(save).active,cityDay),
      quickReplies: QUICK_REPLIES,
      mogul: mogulView(save, mogulContext()),
      cityCalls: {...proceduralStoryBoard(save,freeCityCallContext()),offerLocalScope:!!sceneInfo?.connectedChester},
      storefronts: { ...storefrontView(save, cityDay), canVisit: canVisitStorefront(), inside: storefrontIdFromScene(currentSceneId) },
      jobs: {
        shifts: venueJobs(view, cityHour),
        career: careerCard(save, { hour: cityHour, day: cityDay }),
        loop: careerLoop,
        firstGig: openingCareerGig(save, { hour: cityHour, day: cityDay, loop: careerLoop }),
        roster: careerRoster(save),
      },
      opportunities: opportunityBoard(view, { day: cityDay, hour: cityHour }),
      bookings: bookingBoard(save, { day: cityDay, hour: cityHour }),
      liveCircuit: circuitSummary(save),
      missions: { ...missionRows(save, run, secondSingleCatalogue(save)), active, nextStory: !run || completed ? storyOffer(save) : null },
      legacyCampaign: legacyCampaignView(save, { activeMissionId: run && !completed ? currentMissionId : null }),
      darkDays:darkDaysBoard(save),
      chesterCareerRoute:readChesterRoute(),
      nextAlbums:nextAlbumsBoard(save),
      map: { ...sceneNavigation(opportunityBoard(view, { day: cityDay, hour: cityHour })), nav:navTarget,
        musicDirections: navTarget?.id?.startsWith('custom-music:') ? musicStreetRoute?.guidance || null : null,
        journey:journeyPhoneView(), uptown:residencyBoard(save,{day:cityDay,hour:cityHour}) },
      garage: garageVehicles(view),
      proDyno:proDynoContext(),
      garageValet: garageValetView(),
      garageStock: dealershipStock(view),
      ride: transportPhoneView(view),
      tour: worldTourView(save,tourContext()),
      batchBConvoy: readBatchBConvoy(save),
      records: recordBoard(save),
      // The proof rows above stay untouched; identity is the one record that
      // joins the player's look to the career they are actually working.
      profile: { ...profileRows(save), identity: careerIdentity(save) },
      lifetimeMastery:masteryPlan(save),
      customMusic: CUSTOM_MUSIC_TRACKS.length ? customMusicView(save) : [],
      settings: save.settings || {},
      unread: { messages, alerts, total: messages + alerts },
    });
  }

  function valetRestriction() {
    if (currentMissionId || awaitingStarterGarageDeparture(save) || readRide(save).active ||
        readCrewHangout(save)?.stage === 'riding') return 'Finish the current trip or mission before using valet.';
    if (mode !== 'foot' || playerSeated || seatEntry || seatExit || furnitureSeat ||
        furnitureBuild || familyMeal.active || kitchenActive() || !footState.grounded ||
        cinematicPlayer?.active || photoMode || hud.paused) return 'Stand on foot beside the pickup bay first.';
    if (vanMesh && (activeVehicleType !== activeVehicleId(save) ||
        !ownedValetVehicles(save).some(({id})=>id===activeVehicleType))) return 'Return the borrowed vehicle first.';
    return '';
  }

  function garageValetView() {
    const ledger=readValet(save), local=valetSitesForScene(currentSceneId,sceneInfo);
    const roster=ownedValetVehicles(save);
    const nearest=local.find(site => distance(site.bay,player)<=VALET_NEAR && !garageSiteAccess(save,site.id));
    const restriction=valetRestriction();
    const live=vanMesh && roster.some(({id})=>id===activeVehicleType) ? activeVehicleType : null;
    const current=live || ledger.checkedOut;
    const parked=!!(nearest && live && Math.abs(vanState.speed)<.25 && distance(nearest.bay,vanState)<=VALET_PARK_TOLERANCE &&
      distance(player,vanState)<=7);
    return { sites:VALET_SITES.map(site=>({id:site.id,label:site.label,locked:garageSiteAccess(save,site.id)})),
      stored:ledger.stored, lastReceipt:ledger.lastReceipt, current, live,
      nearest:nearest?.id || null, parked, restriction, canSummon: !current && !!nearest && !restriction };
  }

  function valetAction(kind,{id,siteId}={}) {
    const say = (line, ok=false) => {
      hud.showToast(line,4);
      if (hud.phoneOpen) {
        if (!ok) hud.state.phoneNote = { garageNote:line };
        else hud.state.phoneNote = null;
        hud.refreshPhone?.();
      }
      return {ok,line};
    };
    const site = valetSitesForScene(currentSceneId,sceneInfo).find(row=>row.id===siteId);
    if (kind==='route') {
      const locked=garageSiteAccess(save,siteId);
      if (locked) return say(locked);
      if (site) return navigateTo('valet:'+site.id);
      const dest=VALET_SITES.find(row=>row.id===siteId);
      if (!dest || !navigateTo('journey:'+dest.journey)) return false;
      pinnedValetSite=siteId;
      return true;
    }
    const restricted=valetRestriction();
    if(restricted) return say(restricted);
    if(!site || distance(player,site.bay)>VALET_NEAR || Math.abs(player.y||0)>.5)
      return say('Walk to the marked pickup bay to use this garage.');
    const checkpoint=worldPosition();
    if(!checkpoint || checkpoint.mode!=='foot' || !safeWorldCheckpoint(checkpoint))
      return say('Stand on clear ground near the pickup bay first.');
    const status=garageValetView();
    if(kind==='store' && (!status.parked || status.live!==id || status.nearest!==siteId))
      return say('Park that vehicle inside the marked pickup bay and step out beside it.');
    if(kind==='summon' && (vanMesh || status.current))
      return say('Store the vehicle already checked out before calling another.');
    const result=transactValet(save,{kind,vehicleId:id,siteId});
    if (!result.ok) return say(result.reason);
    let prepared=null;
    if (kind==='summon') {
      const config=vehicleConfig(id);
      const occupant=(p,r=.42) => ({minX:p.x-r,maxX:p.x+r,minZ:p.z-r,maxZ:p.z+r});
      const around=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z)&&distance(p,site.bay)<9;
      const sidewalk=sceneInfo.sidewalkLife?.snapshot?.();
      const streetActors=[...(sidewalk?.walkers || []),sidewalk?.crossing,...(sidewalk?.dogs || []),
        ...(districtCast?.group?.children || []).filter(actor=>actor.visible).map(actor=>actor.position),
        ...coopPeers.map(peer=>peer.pose?.position || peer.pose || peer)].filter(around);
      const obstacles=[...solidColliders({ownVehicle:false, vehicleClearance:config.dimensions.height}),
        ...trafficObstacleBoxes(),occupant(player),...streetActors.map(p=>occupant(p)),
        ...npcs.filter(npc=>npc.mesh?.visible && npc.mesh.position.y<1.8)
          .map(npc=>occupant(npc.mesh.position))];
      if (!valetBayClear(site.bay,config,{bounds:sceneInfo.bounds,obstacles,
        surfaceAt:(x,z)=>groundAt(footSurfaces,x,z,{feetY:0})})) return say('Pickup bay blocked. Clear the bay or wait for traffic.');
      try { prepared=buildVehicle(id); }
      catch { return say('Vehicle unavailable. No garage records changed.'); }
    }
    const position={...checkpoint,vehicle:kind==='summon'?{...site.bay,id}:null};
    const saved=callbacks.onGarageValet?.(result.save,position);
    if (!saved) {
      if (prepared) engine.disposeScene(prepared);
      return say('Garage change could not be saved. Nothing moved.');
    }
    save=saved;
    if (kind==='store') { disposeVehicle(engine,vanMesh); vanMesh=null; }
    else spawnVan(site.bay,id,prepared);
    hud.setSave(save);
    drawMap();syncPhone();
    return say(result.line,true);
  }

  function activeRegionalExit() {
    const destination = DESTINATIONS[pinnedJourney];
    if (!destination) return null;
    const leg = regionalRoadRoute(currentSceneId, destination.finalScene)?.[0];
    return leg?.id ? leg : null;
  }

  function availableRoadLinks() {
    return roadLinksFor(currentSceneId).filter(link=>!link.feature||currentSceneId===I85_SCENE||currentSceneId===SOUTHERN_I77||i277Unlocked(save));
  }

  function currentRoadExit() {
    const regional = navTarget?.id?.startsWith('road:') ? null : activeRegionalExit();
    if (regional) return regional;
    return selectRoadExit(availableRoadLinks(), {
      targetId: navTarget?.id, destination: journey?.destination?.id, heading: vanState.heading,
    });
  }

  function sceneNavigation(opportunities = null) {
    const van = mode === 'vehicle' || !vanMesh ? null : vanState;
    const objective = objectivePoint();
    const districtPoints = currentSceneId === 'scene-district'
      ? mapPoints({ save, player, van, objective, opportunities }) : [];
    const navInfo = currentSceneId === 'scene-neighborhood' && !vanMesh && awaitingStarterGarageDeparture(save)
      ? { ...sceneInfo, homeAnchors:sceneInfo.homeAnchors.filter(a=>a.id!=='drive') } : sceneInfo;
    const result=buildSceneNavigation({ sceneId: currentSceneId, sceneInfo:navInfo, save, player, van,
      objective, districtPoints, districtBounds: DISTRICT_BOUNDS,
      vehicleName: currentVehicleConfig().shortName || 'Your vehicle',
      roadLinks: currentMissionId ? [] : availableRoadLinks().map(roadLinkPoint),
      driving: mode === 'vehicle' });
    if(!currentMissionId&&!pendingWorldMission){
      for(const spot of sceneCypherSpots())result.points.push({...spot,id:'cypher:'+(spot.markerId||spot.id),kind:'location'});
      const meetup=readCrewHangout(save);
      const patio=chesterCrewHangoutSpec(meetup?.kind)&&sceneInfo?.chesterSocial?.hangoutSite?.(meetup.kind);
      if(patio)result.points.push({id:'crew:'+meetup.kind,label:patio.label,kind:'location',
        x:patio.seat.approachX,z:patio.seat.approachZ,radius:2});
    }
    if(!currentMissionId && !pendingWorldMission) result.points.push(...sideHustleMarkers(save,currentSceneId)
      .map(point=>({...point,id:'side-hustle:'+point.id,detail:'Stop in the marked bay and interact from the driver seat.'})));
    const sites=valetSitesForScene(currentSceneId,sceneInfo).filter(site=>!garageSiteAccess(save,site.id));
    result.points.push(...sites.map(site=>({ ...site.bay,id:'valet:'+site.id,
      kind:'location',label:site.label,radius:4,detail:'Garage pickup and storage' })));
    return result;
  }

  function navigateTo(pointId) {
    const jobPoint=sideHustleMarkers(save,currentSceneId).find(point=>'side-hustle:'+point.id===pointId);
    if(jobPoint){
      navTarget={...jobPoint,id:pointId};
      hud.togglePhone(false);
      drawMap();
      syncPhone();
      return true;
    }
    if (typeof pointId === 'string' && pointId.startsWith('airport-hustle:')) {
      const active = readRide(save).active;
      if (!active?.request?.airportHustle || currentSceneId !== 'scene-airport') return false;
      const id = active.phase === 'pickup' ? active.request.fromId : active.request.toId;
      if (pointId !== `airport-hustle:${id}`) return false;
      const stop = stopById(id);
      if (!stop) return false;
      navTarget = { id:pointId, x:stop.x, z:stop.z, label:stop.name, radius:4 };
      drawMap();
      syncPhone();
      return true;
    }
    if (typeof pointId === 'string' && pointId.startsWith('opening-gig:')) {
      const gig = openingCareerGig(save, { hour: cityHour, day: cityDay });
      if (!gig || gig.navigation !== pointId || gig.state === 'complete') return false;
      if (currentMissionId || sceneInfo?.venue) {
        hud.showToast('Finish the active objective or step onto the street to route to your first gig.', 4);
        return false;
      }
      if (currentSceneId === 'scene-district') return navigateTo(gig.marker);
      const routed = navigateTo('journey:meridian');
      if (routed) pinnedOpeningVenue = gig.venueId;
      return routed;
    }
    if (typeof pointId === 'string' && pointId.startsWith('venue:') && currentSceneId !== 'scene-district') {
      const venue = venueById(pointId.slice('venue:'.length));
      const hasRoad = onChesterLot() || regionalRoadRoute(currentSceneId, 'scene-district')?.length;
      if (!venue || !hasRoad || currentMissionId || sceneInfo?.venue) {
        hud.showToast('No road route to that venue from here.', 3);
        return false;
      }
      if (!navigateTo('journey:meridian')) return false;
      pinnedMapVenue = venue.id;
      hud.showToast(`GPS set · ${venue.name} via Meridian`, 5);
      return true;
    }
    // A new direct destination or clear action replaces the deferred venue.
    pinnedOpeningVenue = null;
    pinnedMapVenue = null;
    pinnedValetSite = pointId?.startsWith?.('valet:') ? pointId.slice('valet:'.length) : null;
    // A destination is a journey, not a marker: it swaps which gates the drive
    // passes through and rebuilds the route for the whole chain of scenes.
    if (typeof pointId === 'string' && pointId.startsWith('journey:')) {
      const destination = DESTINATIONS[pointId.slice('journey:'.length)];
      if (!destination) {
        hud.showToast('No route to that destination.', 2.4);
        return false;
      }
      if (destination.id === 'chester' ? inFamilyInterior() : destination.finalScene === currentSceneId) {
        hud.showToast(`You are already at ${destination.label}.`, 3);
        return true;
      }
      pinnedJourney = destination.id;
      familyWelcomeShown = false;
      navTarget = null;
      // If we are already on the interstate, only the nearby regional gate
      // determines whether this leg is northbound or southbound.
      const first = regionalRoadRoute(currentSceneId, destination.finalScene)?.[0];
      const legDestination = currentSceneId === 'scene-corridor' &&
        first?.to === 'scene-neighborhood' ? 'chester' : destination.id;
      const result = setJourney(legDestination);
      const readout = activeRegionalExit() ? null : guidanceReadout();
      hud.togglePhone(false);
      hud.showToast(
        readout
          ? `${result.label} · ${readout.remainingLabel} · ${readout.instruction}`
          : `Routing to ${result.label}`,
        4,
      );
      drawMap();
      syncPhone();
      return true;
    }
    if (pointId === 'clear') {
      navTarget = null;
      pinnedJourney = null;
      familyWelcomeShown = false;
      hud.showToast('Route cleared.', 2);
      drawMap();
      syncPhone();
      return true;
    }
    const points = sceneNavigation(opportunityBoard(save, { day: cityDay, hour: cityHour })).points;
    const point = points.find((entry) => entry.id === pointId);
    if (!point) {
      hud.showToast('No route to that marker.', 2.4);
      return false;
    }
    if (point.kind === 'player') return false;
    navTarget = { id: point.id, label: point.label, x: point.x, z: point.z, radius: point.radius || 6 };
    if (point.id.startsWith('valet:')) pinnedJourney=null;
    hud.togglePhone(false);
    hud.showToast(`${point.label} · ${Math.round(distance(player, point))} m`, 3);
    drawMap();
    syncPhone();
    return true;
  }

  /**
   * Phone actions that need live session state happen here; everything else is
   * the save layer's job through `callbacks.onPhone`.
   */
  /**
   * TGG Studio: import a beat, record over it, shape the chain, bounce a WAV.
   * It is free play, reachable from the phone at any hour, and it writes a
   * session record rather than a release payout — so there is nothing to farm.
   */
  async function openStudioConsole({ selfTest = false } = {}) {
    if (studioConsoleOpen || recordingOpen) return;
    const fiberConnected = activeSpectrumConnection(decorateHomeUnit(true));
    const studioMixer = !selfTest ? sceneInfo?.roomMixer : null;
    studioConsoleOpen = true;
    try {
      const label = readLabelDeal(save);
      const rate = label.followUp?.status === 'offer' ? label.followUp.rate : label.terms.royaltyPct;
      const channels = [
        {
          id: 'independent',
          label: 'Keep the master',
          line: '100% of a smaller reach. The master stays in your name.',
          rate: 100,
        },
      ];
      if (label.status === 'signed') {
        channels.push({
          id: 'northside',
          label: `Northside · ${rate}%`,
          line: `Northside’s reach for ${rate}% of the gross. The master goes to the label.`,
          rate,
        });
      }
      const deskSessions = readStudioSessions(save);
      const deskResult = await mountStudioConsole({
        offerVideo: !selfTest && mogulContext().atStudioDesk,
        root: hud.overlayRoot || container,
        onMix: studioMixer ? (chain, samples) => studioMixer.update(chain, samples) : null,
        initial: { chain:studioMixer?.chain(), title: '', bpm: save?.releases?.at(-1)?.bpm || 92, tuning: deskSessions[0]?.tuning || '440' },
        selfTest,
        fiberConnected,
        release: { genres: CONSOLE_GENRES, channels, signed: label.status === 'signed', day: save?.world?.day ?? 1 },
        onRelease: (payload) => {
          const published = callbacks.onStudioRelease?.({ ...payload, day:cityDay, hour:cityHour }) || { ok: false, reason: 'No catalog is open.' };
          if (published.ok && published.save) save = published.save;
          return published;
        },
        sessions: {
          list: deskSessions,
          onSave: (record) => {
            const result=callbacks.onStudioSession?.(record,{day:cityDay});
            if (result?.ok && result.save) save=result.save;
            return result || { ok:false,reason:'No session book is open.' };
          },
        },
      });
      if (deskResult?.videoTrack && !destroyed && mogulContext().atStudioDesk) await playStudioMusicVideo(deskResult.videoTrack);
    } finally {
      studioConsoleOpen = false;
      syncPhone();
    }
  }

  function cabinEligibility() {
    if (expressRuntime) return 'Step off the coach before requesting a curb pickup.';
    if (passengerRail) return 'Step off the train before requesting a curb pickup.';
    if (!sceneInfo || !['scene-family-home','scene-neighborhood','scene-corridor','scene-apartments','scene-district'].includes(currentSceneId))
      return 'TGG Ride dispatches from Chester, Rock Hill and Charlotte curbs.';
    if (mode !== 'foot' || !footState.grounded || inFamilyInterior() || sceneInfo.venue || currentMissionId ||
        furnitureSeat || furnitureApproach || readRide(save).active || localBus?.read().role)
      return 'Finish the current activity and step out to a street curb.';
    return '';
  }

  function cabinCanStand(p) {
    const bounds=sceneInfo?.bounds;
    if(bounds&&(p.x<bounds.minX+.55||p.x>bounds.maxX-.55||p.z<bounds.minZ+.55||p.z>bounds.maxZ-.55))return false;
    const ground = groundAt(footSurfaces,p.x,p.z,{feetY:0});
    return !!ground && ground.top < .5 && !blockedByCapsule(solidColliders(),p.x,p.z,ground.top);
  }

  function cabinVehicleClear(p, obstacles = []) {
    const bounds=sceneInfo?.bounds;
    if(bounds&&(p.x<bounds.minX+2||p.x>bounds.maxX-2||p.z<bounds.minZ+2||p.z>bounds.maxZ-2))return false;
    if(vanMesh&&distance(p,vanState)<4)return false;
    const resolved=resolveVehicleFootprint({...p,speed:1},obstacles,{radius:1.24,halfLength:1.35});
    return distance(p,resolved)<.04;
  }

  function cabinTripOptions({ fresh = false } = {}) {
    if(cabinRide||cabinEligibility())return [];
    const key=[currentSceneId,Math.floor(player.x/1.5),Math.floor(player.z/1.5),
      vanMesh?Math.floor(vanState.x):'',vanMesh?Math.floor(vanState.z):''].join(':');
    if(!fresh&&cabinQuoteCache?.key===key)return cabinQuoteCache.trips;
    const map=sceneInfo.map||{};
    // The apartment HUD's diagram shows a street through the building. Its
    // actual drivable pickup lane is the paved 721 East parking apron.
    const roads=currentSceneId==='scene-apartments'
      ? [{from:{x:-14.8,z:22.8},to:{x:14.8,z:22.8},width:8.2,label:'721 East parking apron'}]
      : currentSceneId==='scene-corridor'
        ? (map.roads||[]).filter(r=>r.label==='Rock Hill Fuel & Go') : map.roads||[];
    const obstacles=solidColliders({doors:false});
    // The 721 East map zones include bedroom, shower and other indoor
    // affordances. A curb receipt should name the exterior place it reaches.
    const places=currentSceneId==='scene-apartments'
      ? [{x:-14.8,z:18.05,label:'721 East · west parking curb'},
        {x:14.8,z:18.05,label:'721 East · east parking curb'}]
      : [...(map.zones||[]),...(map.markers||[])].filter(row=>!/^get in|^wait for|checkout$/i.test(row.label||''));
    const trips=planCurbTrips({origin:player,roads,places,
      canStand:cabinCanStand,canDrive:p=>cabinVehicleClear(p,obstacles)});
    cabinQuoteCache={key,trips};
    return trips;
  }

  const cabinLocked=()=>!!cabinRide&&['boarding','aboard','alighting'].includes(cabinRide.phase);
  function clearCabinRide() {
    const ride=cabinRide;
    cabinQuoteCache=null;
    if(!ride)return;
    cabinRide=null;
    if(navTarget?.id==='tgg-ride-curb')navTarget=null;
    hud.setCabinRide?.(null);
    ride.driver?.dispose();
    disposeVehicle(engine,ride.mesh);
    if(playerMesh)playerMesh.visible=true;
  }

  function summonCabinRide({id,kind,label}={}) {
    if(cabinRide)return false;
    const denied=cabinEligibility();
    const car=Object.hasOwn(RIDESHARE_CLASSES,kind)?RIDESHARE_CLASSES[kind]:null;
    const trip=!denied&&car&&cabinTripOptions({fresh:true}).find(row=>row.id===id&&row.label===label);
    if(!trip){hud.showToast(denied||'No clear pickup for that route. Move closer to a curb.',4);syncPhone();return false;}
    const fare=rideshareFare(trip.metres,kind);
    if((Number(save.profile?.cash)||0)<fare){hud.showToast('This ride needs $'+fare+' cash. Nothing was charged.',4);return false;}
    const mesh=buildVehicle(car.vehicle,{paint:car.paint});
    mesh.name='tgg-rideshare-cabin';
    sceneInfo.root.add(mesh);
    const seat=vehicleConfig(car.vehicle).seats.find(s=>s.id==='passenger');
    cabinRide={id:'cabin-'+(globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2)),
      phase:'dispatch',mesh,seat,trip,kind,fare,travelled:0,phaseAge:0,look:0,pitch:0,initial:null,
      coords:{...trip.start},stop:null,startedAt:elapsed};
    const liveCabin=cabinRide;
    loadAuthoredCharacter('male-hoodie').then(resource=>{
      if(cabinRide!==liveCabin||!resource)return;
      const driver=createAuthoredFigure({resource,proxySeed:79});
      const d=vehicleConfig(car.vehicle).seats.find(row=>row.id==='driver');
      const fit=vehicleConfig(car.vehicle).seatFit;
      driver.lod.position.set(d.x,d.y+(Number(fit?.bodyY)||0),d.z);
      driver.lod.scale.set(1/mesh.scale.x,1/mesh.scale.y,1/mesh.scale.z);
      driver.setRole('sit');driver.mixer.update(.12);
      mesh.add(driver.lod);
      liveCabin.driver=driver;
    }).catch(()=>{/* Dispatch still works if optional cast art is unavailable. */});
    positionCabinCar(cabinRide,trip.start);
    hud.togglePhone(false);
    navTarget={...trip.pickup.walk,id:'tgg-ride-curb',label:'TGG Ride pickup',radius:2};
    hud.showToast(car.label+' on the way · no charge until drop-off.',4);
    syncPhone();
    return true;
  }

  function positionCabinCar(ride,point){
    ride.coords={...point};
    const ground=groundAt(footSurfaces,point.x,point.z,{feetY:0});
    ride.mesh.position.set(point.x,ground?.top||0,point.z);
    ride.mesh.rotation.y=point.heading;
    ride.mesh.updateMatrixWorld(true);
  }

  function updateCabinPlayer(ride,delta){
    if(!playerMesh)return;
    const seat=ride.seat, y=ride.mesh.position.y;
    const side=Math.cos(ride.coords.heading), ahead=Math.sin(ride.coords.heading);
    const fit=vehicleConfig(RIDESHARE_CLASSES[ride.kind].vehicle).seatFit;
    const hip=cabinHip.set(ride.coords.x+side*seat.x+ahead*seat.z,
      y+seat.y+(Number(fit?.bodyY)||0),ride.coords.z-ahead*seat.x+side*seat.z);
    const board=Math.max(0,Math.min(1,(ride.phaseAge-.38)/.6));
    const fraction=ride.phase==='boarding'?board:ride.phase==='alighting'?1-board:1;
    const f=fraction*fraction*(3-2*fraction);
    const from=ride.phase==='boarding'?ride.boardFrom:ride.stop?.walk;
    const footY=from?(groundAt(footSurfaces,from.x,from.z,{feetY:0})?.top||0):y;
    player.x=from?from.x+(hip.x-from.x)*f:hip.x;
    player.y=from?footY+(hip.y-footY)*f:hip.y;
    player.z=from?from.z+(hip.z-from.z)*f:hip.z;
    player.heading=ride.coords.heading;
    player.speed=0;
    playerMesh.position.set(player.x,player.y,player.z);
    playerMesh.rotation.y=player.heading;
    // Keep the first-person passenger out of their own view. During
    // alighting, wait for the camera to clear the body before revealing it.
    playerMesh.visible=ride.phase!=='aboard'&&(ride.phase!=='alighting'||ride.phaseAge>.5);
    if(playerFigure){
      const role=f>.65?'sit':f>.01?'walk':'idle';
      if(playerFigure.role!==role)playerFigure.setRole(role,{fade:.16});
      playerFigure.mixer.update(delta);
    }else animateAvatar(playerMesh,{speed:0,time:elapsed,delta,pose:'sit',poseWeight:f});
  }

  function cabinDropoff(ride){
    const p=ride.stop.walk;
    const ground=groundAt(footSurfaces,p.x,p.z,{feetY:0});
    player.x=p.x;player.y=ground?.top||0;player.z=p.z;
    footYaw=player.heading;
    footState={x:player.x,y:player.y,z:player.z,vy:0,grounded:true};
    standPlayer();
    playerMesh?.position.set(player.x,player.y,player.z);
    ride.phase='dropped-off';
    const metres=ride.stop.travelled??ride.trip.metres;
    ride.receipt={id:ride.id,phase:ride.phase,fromId:'curb:'+currentSceneId,toId:'dropoff:'+currentSceneId,
      fromName:'Pickup curb',toName:ride.stop.travelled==null?ride.trip.label:'Requested curb stop',
      classId:ride.kind,className:RIDESHARE_CLASSES[ride.kind].label,metres,
      minutes:Math.max(.1,Math.round((elapsed-ride.startedAt)/6)/10),fare:rideshareFare(metres,ride.kind),day:cityDay};
    const updated=callbacks.onPhone?.('rideCabinSettle',{id:ride.id});
    if(updated){save=updated;hud.setSave(save);}
    ride.phaseAge=0;
    hud.setCabinRide?.(null);
    syncPhone();
  }

  function cabinTrafficBox(){
    if(!cabinRide)return null;
    const {x,z,heading}=cabinRide.coords;
    const sin=Math.abs(Math.sin(heading)),cos=Math.abs(Math.cos(heading));
    const dx=2.5*sin+1.15*cos,dz=2.5*cos+1.15*sin;
    return {minX:x-dx,maxX:x+dx,minZ:z-dz,maxZ:z+dz,minY:0,maxY:1.6,tag:'tgg-ride-taxi'};
  }

  function cabinTrafficClear(p){
    return cabinVehicleClear(p,(sceneInfo?.localTraffic?.obstacleBoxes?.()||[])
      .concat(traffic?.obstacleBoxes?.()||[],sceneInfo?.walnutRailroad?.obstacleBoxes?.()||[],localBus?[chesterBusBody(localBus.read())]:[]));
  }

  function updateCabinRide(delta,backPressed) {
    const r=cabinRide;
    if(!r)return false;
    r.phaseAge+=delta;
    updateVehicleDoors(r.mesh,delta);
    updateVehicleLighting(r.mesh,{dt:delta,engineOn:cityHour>=19.25||cityHour<6.75,shadows:false,
      dynamicLights:0,detail:engine.settings.detail,brake:r.speed?0:1,speed:r.speed||0});
    r.driver?.mixer.update(delta);

    const pickup=r.trip.pickup;
    if(r.phase==='dropped-off'){
      if(r.phaseAge>=.65)clearCabinRide();
      return false;
    }
    if(r.phase==='dispatch'||r.phase==='waiting'){
      if(r.phase==='dispatch'){
        const next=advanceCurbDistance(r.travelled,3.5,delta,3.8,false);
        const point={x:r.trip.start.x+(pickup.car.x-r.trip.start.x)*next/3.5,
          z:r.trip.start.z+(pickup.car.z-r.trip.start.z)*next/3.5,heading:pickup.car.heading};
        if(cabinTrafficClear(point)){
          r.travelled=next;
          positionCabinCar(r,point);
          animateRideshareWheels(r.mesh,delta,{speed:3.8});
        }
        if(r.travelled>=3.5){r.phase='waiting';r.phaseAge=0;}
      }
      if(mode!=='foot'||currentMissionId||!cabinCanStand(pickup.walk)||backPressed||r.phaseAge>90){
        hud.showToast('TGG Ride cancelled · no charge.',3);clearCabinRide();syncPhone();return false;
      }
      const canBoard=r.phase==='waiting'&&distance(player,pickup.walk)<1.5&&footState.grounded&&
        !furnitureSeat&&Math.abs(player.y-(groundAt(footSurfaces,pickup.walk.x,pickup.walk.z,{feetY:0})?.top||0))<.45;
      hud.setCabinRide?.(canBoard?(livePad?'[X] Board TGG Ride':'[E] Board TGG Ride'):
        (r.phase==='dispatch'?'TGG Ride is pulling up':'Meet your ride at the pinned curb'));
      if(canBoard&&interactPressed){
        interactPressed=false;
        if((Number(save.profile?.cash)||0)<r.fare||!worldPosition()||!callbacks.onPhone?.('rideCabinCheckpoint',{})){
          hud.showToast('Could not reserve this ride. No fare charged.',4);clearCabinRide();return true;
        }
        r.initial=worldPosition();
        r.boardFrom={x:player.x,z:player.z};
        r.phase='boarding';r.phaseAge=0;r.travelled=0;
        keys.clear();endLiveDialogue();openVehicleDoor(r.mesh,r.seat.door||'front-right');
        return true;
      }
      return canBoard;
    }
    if(r.phase==='boarding'){
      hud.setCabinRide?.('Boarding TGG Ride');updateCabinPlayer(r,delta);
      if(r.phaseAge>=1){
        closeVehicleDoor(r.mesh,r.seat.door||'front-right');
        r.phase='aboard';r.phaseAge=0;r.startedAt=elapsed;
        if(playerMesh)playerMesh.visible=false; // Do not render one frame from inside Jordan's head.
      }
      return true;
    }
    if(r.phase==='alighting'){
      updateCabinPlayer(r,delta);
      if(r.phaseAge>=1){closeVehicleDoor(r.mesh,r.seat.door||'front-right');cabinDropoff(r);}
      return true;
    }
    if(interactPressed||backPressed){
      const candidate=r.trip.stops.find(({travelled,walk})=>travelled>r.travelled+2&&cabinCanStand(walk));
      if(candidate&&!r.stop)r.stop=candidate;
      interactPressed=false;
    }
    const end=r.stop||r.trip.dropoff, length=end.travelled??r.trip.metres;
    const remaining=Math.max(0,length-r.travelled);
    const speed=Math.min(10,Math.max(1.3,remaining*2),2+r.phaseAge*5);
    const positionAt=(m)=>({x:pickup.car.x+(end.car.x-pickup.car.x)*m/length,
      z:pickup.car.z+(end.car.z-pickup.car.z)*m/length,heading:pickup.car.heading});
    const next=advanceCurbDistance(r.travelled,length,delta,speed,false);
    const blocked=!cabinTrafficClear(positionAt(Math.min(length,next+1.6)));
    r.speed=blocked?0:speed;
    if(!blocked)r.travelled=next;
    else if((r.stop||r.phaseAge>27)&&r.travelled>0){
      // If a traffic queue will not clear, use the curb beside this stopped
      // car rather than holding the player captive. Never open into traffic.
      const car=positionAt(r.travelled);
      const {x:ox,z:oz}=pickup.walk;
      const walk={x:car.x+(ox-pickup.car.x),z:car.z+(oz-pickup.car.z)};
      if(cabinCanStand(walk)){
        r.stop={car,walk,travelled:r.travelled};r.phase='alighting';r.phaseAge=0;
        openVehicleDoor(r.mesh,r.seat.door||'front-right');
        return true;
      }
    }
    positionCabinCar(r,positionAt(r.travelled));
    r.mesh.userData.updateInstruments?.(r.mesh,{speed:r.speed,engine:'running',direction:'D',dt:delta});
    animateRideshareWheels(r.mesh,delta,{speed:blocked?0:speed});
    updateCabinPlayer(r,delta);
    const charge=rideshareFare(length,r.kind);
    hud.setCabinRide?.('TGG Ride · '+r.trip.label+' · '+Math.ceil(remaining)+' m · $'+charge+
      (r.stop?' · stopping':blocked?' · yielding':livePad?' · [B] Request stop':' · [E] Request stop'),true);
    if(r.travelled>=length&&cabinCanStand(end.walk)){
      r.stop=end;r.phase='alighting';r.phaseAge=0;openVehicleDoor(r.mesh,r.seat.door||'front-right');
    }
    return true;
  }

  function rideshareSnapshot(){
    return cabinRide?{phase:cabinRide.phase,car:{...cabinRide.coords},travelled:cabinRide.travelled,
      pickup:{...cabinRide.trip.pickup.walk},dropoff:{...cabinRide.trip.dropoff.walk},
      seat:cabinRide.seat?.id,camera:cabinRide.cameraStarted?'passenger-window':null}:null;
  }

  function updateCabinCamera(delta,immediate) {
    const r=cabinRide;
    if(r?.phase!=='aboard'&&r?.phase!=='alighting')return false;
    const heading=r.coords.heading;
    const x=r.coords.x,z=r.coords.z,y=r.mesh.position.y;
    r.look=Math.max(-1.1,Math.min(1.2,r.look+(livePad?.lookX||0)*delta*1.8));
    r.pitch=Math.max(-.28,Math.min(.3,r.pitch-(livePad?.lookY||0)*delta));
    const sx=Math.sin(heading),cz=Math.cos(heading);
    const {x:side,z:fore}=r.seat;
    const cockpit=vehicleConfig(RIDESHARE_CLASSES[r.kind].vehicle).camera.cockpit;
    cabinEye.set(x+side*cz+(fore-.08)*sx,y+(cockpit?.eye?.y||1.3),z-side*sx+(fore-.08)*cz);
    cabinTarget.set(cabinEye.x+Math.sin(heading+r.look)*6,cabinEye.y+r.pitch*5-.08,cabinEye.z+Math.cos(heading+r.look)*6);
    if(r.phase==='aboard'&&playerMesh)playerMesh.visible=false;
    if(r.phase==='alighting'){
      // Pull the lens outside on the curb side before the actor stands. The
      // usual foot camera then resumes from a shot already behind Jordan.
      const curb=r.stop.walk;
      const t=Math.max(0,Math.min(1,(r.phaseAge-.08)/.76));
      const ease=t*t*(3-2*t);
      cabinEye.lerp(cabinHip.set(curb.x+cz*.65-sx*2.35,y+1.87,curb.z-sx*.65-cz*2.35),ease);
      cabinTarget.lerp(cabinHip.set(curb.x,y+1.05,curb.z),ease);
    }
    const mix=immediate||reducedMotion||!r.cameraStarted?1:1-Math.exp(-delta*15);
    cameraPosition.lerp(cabinEye,mix);cameraTarget.lerp(cabinTarget,mix);
    applyCameraFov(67);easeCameraFov(delta,immediate);
    engine.camera.position.copy(cameraPosition);engine.camera.lookAt(cameraTarget);engine.camera.updateMatrixWorld();
    r.cameraStarted=true;
    return true;
  }

  function canStartAirportHustle() {
    return currentSceneId === 'scene-airport' && !currentMissionId && mode === 'vehicle' && playerSeatId === 'driver';
  }

  /** Everything the TGG RIDE app renders, read from the save in one place. */
  function transportPhoneView(current) {
    const trips=cabinTripOptions().map(({id,label,metres})=>({id,label,metres,
      sedan:rideshareFare(metres,'sedan'),suv:rideshareFare(metres,'suv')}));
    return {
      airportHustleReady: canStartAirportHustle() && !readRush(current).active,
      career: transportSummary(current),
      driver: rideSummary(current),
      offers: driverView(current).board,
      trips,
      cabinStatus:cabinRide?.phase||null,
      cabinAvailability:cabinEligibility(),
      board: dispatchBoard({ save: current, day: cityDay, hour: cityHour, count: RIDE_BOARD_LIMIT }),
      rush: rushSummary(current),
      empire: empireSummary(current),
      contracts: availableContracts(current),
      showroom: showroomRows(current),
    };
  }

  /**
   * A live fare resolves against the world, not a button. The phone opens the
   * ride; the street finishes it.
   *
   * This tick only keeps the passenger in step with the save: a new fare puts
   * somebody on the pavement at the pick-up. The walking, the pick-up and the
   * payment are in `updateTransportPassenger`, which runs every frame.
   */
  function updateTransportRide(delta) {
    transportRideElapsed += delta;
    transportRideTick += delta;
    if (transportRideTick < 0.2) return;
    transportRideTick = 0;
    const active = readRide(save).active;
    if (!active) {
      transportRideElapsed = 0;
      transportRideCollisions = 0;
      ridePassenger = null;
      ridePassengerFigure?.apply(null, 0);
      return;
    }
    if (currentSceneId !== driverFareScene(active.request)) {
      ridePassenger = null;
      ridePassengerFigure?.apply(null, 0);
      return;
    }
    // A fare belongs to the street: an interior scene has no road to drive.
    if (sceneInfo?.venue || mode !== 'vehicle' || playerSeatId !== 'driver') return;
    if (ridePassenger && ridePassenger.fareId === active.request.id) return;
    const spot = stopById(active.request.fromId);
    if (!spot) return;
    const stand = waitingSpot(spot);
    ridePassenger = spawnPassenger({
      fareId: active.request.id,
      stopId: spot.id,
      x: stand.x,
      z: stand.z,
    });
    // Continue resumes the approved flight transfer with the same passenger aboard.
    if (active.request.airportHustle && active.phase === 'dropoff') {
      ridePassenger = { ...ridePassenger, phase:'seated' };
    }
  }

  /**
   * The passenger, on foot and in the car.
   *
   * Reach the pick-up and they walk over to the car; when they are at the door
   * the meter starts. Reach the destination and they step out and walk into the
   * venue; the fare is paid when they get there, not when the car rolls up.
   * Both transitions are announced by the walk state machine, so a fare cannot
   * be paid twice and an unloaded figure cannot stall it.
   */
  function updateTransportPassenger(delta) {
    if (!ridePassenger) {
      ridePassengerFigure?.apply(null, 0);
      return;
    }
    const active = readRide(save).active;
    if (!active) {
      ridePassenger = null;
      ridePassengerFigure?.apply(null, 0);
      return;
    }
    if (currentSceneId !== driverFareScene(active.request)) {
      ridePassenger = null;
      ridePassengerFigure?.apply(null, 0);
      return;
    }
    const step = advancePassenger(ridePassenger, delta);
    ridePassenger = step.state;
    const street = !sceneInfo?.venue && mode === 'vehicle' && playerSeatId === 'driver';
    const near = (stop, radius) =>
      !!stop && Math.hypot(vanState.x - stop.x, vanState.z - stop.z) <= radius;
    if (street && ridePassenger.phase === 'waiting' && near(stopById(active.request.fromId), PICKUP_RADIUS)) {
      ridePassenger = callPassenger(ridePassenger, { x: vanState.x, z: vanState.z });
    }
    const dropoff = stopById(active.request.toId);
    if (street && ridePassenger.phase === 'seated' && near(dropoff, DROPOFF_RADIUS)) {
      ridePassenger = exitPassenger(ridePassenger, {
        x: vanState.x,
        z: vanState.z,
        toX: dropoff.x,
        toZ: dropoff.z,
      });
    }
    if (step.done === 'seated') {
      const updated = callbacks.onPhone?.('rideArrive', {});
      if (updated) {
        save = updated;
        hud.setSave(save);
      }
      transportRideElapsed = 0;
    }
    if (step.done === 'walkedOff') {
      pendingFareSettlement = {rideId:active.request.id, retryAt:elapsed,
        payload:{elapsedSeconds:Math.max(1,Math.round(transportRideElapsed)),
          collisions:transportRideCollisions, drivingCombo:rushDrivingCombo.summary(active.request.id)}};
    }
    if (pendingFareSettlement?.rideId === active.request.id && elapsed >= pendingFareSettlement.retryAt) {
      const updated = callbacks.onPhone?.('rideComplete',pendingFareSettlement.payload);
      if (updated && readRide(updated).active?.request?.id !== active.request.id) {
        save = updated;
        hud.setSave(save);
        transportRideElapsed = 0;
        transportRideCollisions = 0;
        pendingFareSettlement = null;
        ridePassenger = null;
      } else {
        pendingFareSettlement.retryAt = elapsed + 8;
      }
    }
    ridePassengerFigure?.apply(ridePassenger, delta);
  }

  function customMusicContext() {
    return {
      onFoot: mode === 'foot' && footState.grounded && !furnitureSeat &&
        !seatEntry && !seatExit && !cinematicPlayer?.active && !photoMode,
      inMission: Boolean(currentMissionId || pendingWorldMission),
      sceneId: currentSceneId, x: player.x, z: player.z,
    };
  }

  // Keep the step's authored destination through reload and normal road hops.
  // Do not replace Moving Day, queued story objectives, or ordinary free-roam
  // navigation when the career is not tracking a rollout.
  function syncCustomMusicRoute() {
    const active = !currentMissionId && !pendingWorldMission && !awaitingStarterGarageDeparture(save)
      ? customMusicActive(save) : null;
    const key = active ? [active.track.id, active.stage, currentSceneId].join(':') : '';
    if (key === musicRouteKey) return;
    musicRouteKey = key;
    if (navTarget?.id?.startsWith('custom-music:')) navTarget = null;
    if (!active) return;
    const label = active.step.label + ' · ' + active.step.venue.name;
    const route = worldMissionRoute(currentSceneId, active.step.sceneId);
    const mark = (point, text = label) => {
      if (point) navTarget = { ...point, id: 'custom-music:' + key, label: text, radius: point.radius || 2.5 };
    };
    if (route.kind === 'local') mark(active.step.point);
    else if (route.kind === 'entrance') mark(active.step.venue.entrance);
    else if (route.kind === 'exit') {
      const exit = sceneInfo?.doorExit;
      const point = sceneInfo?.venue?.exit || sceneInfo?.homeAnchors?.find(anchor => anchor.id === 'home-door') ||
        (exit?.axis === 'z' ? { x: (exit.minX + exit.maxX) / 2, z: exit.z } :
          exit?.axis === 'x' ? { x: exit.x, z: (exit.minZ + exit.maxZ) / 2 } : null);
      mark(point, 'Exit to the street · then ' + active.step.venue.name);
    } else if (route.kind === 'road') {
      // This is the same regional guidance graph and real district gates used
      // by the existing phone map, not a line drawn across unrelated scenes.
      navigateTo('venue:' + active.step.venue.id);
    } else {
      hud.showToast('No authored road route here. Return to Meridian to continue the song rollout.', 5);
    }
  }

  function completeCustomMusicStep(active, receipt) {
    if (destroyed) return false;
    const next = callbacks.onCustomMusic?.('advance', { id: active.track.id, stage: active.stage, ...receipt },
      customMusicContext());
    if (!next) {
      hud.showToast('This step was not saved. Try again at the same spot.', 4);
      return false;
    }
    save = next;
    hud.setSave(save);
    syncCustomMusicRoute();
    syncPhone();
    drawMap();
    hud.showToast(customMusicActive(save) ? active.step.label + ' · saved' : 'Song rollout complete · +$400 and +8 REP', 4);
    return true;
  }

  async function runCustomMusicStep(active) {
    clearCultureInput();
    if (active.step.id === 'film') {
      rolloutDirector?.dispose();
      rolloutDirector = createAct2Director({
        // The Director is above the HUD stacking context: the Studio preview
        // chip otherwise intercepts the Keep button in desktop and touch views.
        root: document.body, engine, getSubject: () => playerMesh || player,
        getCameraBounds: () => ({ colliders: [...solidColliders(), ...(sceneInfo?.cameraBlockers || [])] }),
        rollout: { title: active.track.title, onKeep: cut => completeCustomMusicStep(active, { cut }),
          onClose: () => { clearCultureInput(); if (!destroyed) engine.renderer.domElement.focus?.(); } },
      });
      rolloutDirector.open();
      return;
    }
    if (active.step.minimum) {
      recordingOpen = true;
      try {
        const live = active.step.id === 'perform';
        const take = await mountStudioTake({
          root: hud.overlayRoot || container, audio,
          rollout: { title: active.track.title, room: active.step.venue.name, label: active.step.label,
            keepLabel: live ? 'Close and save the live set' : 'Keep this booth take', minimum: active.step.minimum },
        });
        if (take) completeCustomMusicStep(active, { take });
      } finally {
        recordingOpen = false;
        clearCultureInput();
        if (!destroyed) engine.renderer.domElement.focus?.();
      }
      return;
    }
    const answers = [];
    for (const [line, ...choices] of active.step.cues) {
      const answer = await hud.choose({
        speaker: active.track.title, line,
        options: [...choices.map((label, i) => ({ id: 'music-' + i, label })), { id: 'leave', label: 'Step away' }],
      });
      if (!answer?.startsWith('music-') || !canRunCustomMusicStage(active, customMusicContext()) || destroyed) return;
      answers.push(Number(answer.slice(6)));
    }
    completeCustomMusicStep(active, { answers });
  }

  function customMusicObjective() {
    if (!CUSTOM_MUSIC_TRACKS.length || currentMissionId || pendingWorldMission || hud.dialogueOpen ||
      furnitureSeat || recordingOpen || cultureOpen() || nearestNpc(1.2)) return false;
    const active = customMusicActive(save);
    if (!canRunCustomMusicStage(active, customMusicContext())) return false;
    setPrompt('Press E · ' + active.step.label + ' · ' + active.track.title);
    if (interactPressed) {
      interactPressed = false;
      void runCustomMusicStep(active);
    }
    return true;
  }

  // Choosing a connected mission is a GPS destination, not a level load.
  function requestWorldMission(id) {
    if (run && !completed) {
      hud.showToast('Finish the active objective first.', 4);
      return { blocked: true };
    }
    const access = startMission(save, id, MISSIONS);
    if (!access.ok) {
      hud.showToast(access.reason || 'Mission locked.', 4);
      return { blocked: true, reason: access.reason };
    }
    const route = worldMissionRoute(currentSceneId, sceneForMission(id));
    if (route.kind === 'unconnected') {
      // Keep legacy missions playable until their physical links exist.
      // This is an explicit selection, not an automatic chapter teleport.
      hud.showToast('Direct mission travel · this road connection is not built yet.', 4);
      return start(id);
    }
    pendingWorldMission = id;
    routedScene = null;
    return refreshWorldMissionRoute();
  }

  function refreshWorldMissionRoute() {
    if (!pendingWorldMission || routedScene === currentSceneId || currentMissionId) return;
    const id = pendingWorldMission;
    const target = sceneForMission(id);
    const route = worldMissionRoute(currentSceneId, target);
    routedScene = currentSceneId;
    if (route.kind === 'local') {
      if (target === 'scene-airport') {
        navTarget = { x: 1.5, z: -24, label:'Airport · Tariq / cargo dispatch', radius:4.2 };
        drawMap();
        syncPhone();
        return { pending:'world-travel', missionId:id };
      }
      pendingWorldMission = null;
      return start(id, { inPlace: true });
    }
    if (route.kind === 'entrance') {
      const venue = venueById(route.venue);
      if (venue) navTarget = { ...venue.entrance, label: venue.name + ' · mission entrance', radius: 2.5 };
      hud.showToast('Travel to ' + (venue?.name || route.venue) + ' · enter on foot', 5);
    } else if (route.kind === 'road') {
      setJourney(route.destination);
      const link = roadLinksFor(currentSceneId).find(row => row.id === route.link);
      if (link) navTarget = roadLinkPoint(link);
      hud.showToast((link?.label || 'Drive to Meridian') + ' · ' + missionById(id).title, 5);
    } else if (route.kind === 'exit') {
      const door = sceneInfo?.doorExit;
      const point = sceneInfo?.venue?.exit || (door && (door.axis === 'z'
        ? { x: (door.minX + door.maxX) / 2, z: door.z }
        : { x: door.x, z: (door.minZ + door.maxZ) / 2 }));
      if (point) navTarget = { ...point, label:'Exit to the street', radius: 1 };
      hud.showToast('Leave through the door, then travel to your mission.', 5);
    }
    drawMap();
    syncPhone();
    return { pending: 'world-travel', missionId: id };
  }

  function enterTrackedMission() {
    if (!pendingWorldMission || currentMissionId || mode !== 'foot') return false;
    const id = pendingWorldMission;
    if (currentSceneId === 'scene-airport' && sceneForMission(id) === currentSceneId) {
      if (distance(player, {x:1.5,z:-24}) > 4.2) return false;
      setPrompt('Press E to meet Tariq · ' + missionById(id).title);
      if (interactPressed) {
        interactPressed = false;
        pendingWorldMission = null;
        routedScene = null;
        start(id, { inPlace:true });
      }
      return true;
    }
    if (currentSceneId !== 'scene-district') return false;
    const route = worldMissionRoute(currentSceneId, sceneForMission(id));
    if (route.kind !== 'entrance') return false;
    const venue = venueById(route.venue);
    if (!venue || distance(player, venue.entrance) > 4.2) return false;
    setPrompt('Press E to enter ' + venue.name + ' · ' + missionById(id).title);
    if (interactPressed) {
      interactPressed = false;
      if (sceneForMission(id) === 'scene-studio') {
        outside = { sceneId:currentSceneId, player:{...player}, vanState:vanMesh ? {...vanState} : null,
          missionElapsed, cityHour, orbitYaw };
        swapScene('scene-studio', {player:{x:0,z:-4.5,heading:0}, mode:'foot',orbitYaw:0});
      } else {
        enterVenue(venue.id);
      }
      if (currentSceneId === sceneForMission(id)) {
        pendingWorldMission = null;
        routedScene = null;
        start(id, { inPlace:true });
      }
    }
    return true;
  }


  function tourContext() {
    return {scene:currentSceneId,mode,player,
      busy:Boolean((currentMissionId && !completed) || seatEntry || seatExit || cinematicPlayer?.active || furnitureSeat || photoMode),
      position:worldPosition()};
  }

  function tourAction(operation, payload={}) {
    const before = tourContext();
    const result = callbacks.onWorldTour?.(operation,payload,before);
    if (!result?.ok) {
      hud.showToast(result?.reason || 'Tour progress could not be saved.',4);
      return result;
    }
    save = result.save;
    hud.setSave(save);
    if (result.position) {
      hud.togglePhone(false);
      loadingScreen.show();
      loadScene(result.position.sceneId,null,{freeRoam:true,intro:false,checkpoint:result.position});
      updateCamera(1/60,true);
      engine.renderer.domElement.focus?.();
    }
    syncPhone();
    hud.showToast(result.line,4);
    return result;
  }

  function showStadiumDirector() {
    if (stadiumDirector) return;
    const view = worldTourView(save, tourContext()).stadium;
    if (!view?.available) return;
    const render = (state) => sceneInfo?.setStadiumVisual?.(state, engine.profile, stageDisplaySettings());
    stadiumDirector = openStadiumDirector({
      view, profile:engine.profile, settings:stageDisplaySettings(), onAction:tourAction, onVisual:render,
      onClose: () => {
        stadiumDirector = null;
        if (!destroyed) render(worldTourView(save, tourContext()).stadium);
      },
    });
  }

  function tourObjectives() {
    const view=worldTourView(save,tourContext());
    const marker=sceneInfo.tourMarker;
    marker.visible=Boolean(view.step);
    if (view.step) marker.position.set(view.step.point.x,0.025,view.step.point.z);
    if (view.step?.close) {
      setPrompt('Press E to '+view.step.text);
      if (interactPressed) {
        interactPressed=false;
        tourAction('interact');
      }
    } else if (view.scheduling) setPrompt('Open the TGG Phone · Tours · select a venue soundcheck');
    else if (view.step) setPrompt('Follow the amber floor marker to '+view.step.text);
    else setPrompt('Open the TGG Phone · Tours');
  }

  function writeCulture(key, value) {
    const result = callbacks.onAct2CultureSave?.(key, value);
    if (!result?.ok) {
      hud.showToast('Could not save culture progress. Your career was not changed.', 4);
      return false;
    }
    save = result.save;
    hud.setSave(save);
    return true;
  }

  function clearCultureInput() {
    keys.clear();
    keyInteractHeld = false;
    interactPressed = false;
    interactHeld = false;
    hud.consumeTouchAction?.();
  }

  function cultureOpen() {
    return rolloutDirector?.isOpen() || act2Director?.isOpen() || act2Gram?.isOpen() || Boolean(act2Radio);
  }

  function closeCulture() {
    rolloutDirector?.close();
    act2Director?.close();
    act2Gram?.close();
    act2Radio?.close();
  }

  function enterPlazaDuel(spot) {
    if(destroyed||!spot||!sceneInfo?.root||mode!=='foot'||currentMissionId||cultureOpen()||
        currentSceneId!==spot.sceneId||distance(player,spot)>spot.radius)return false;
    const career=readCypherBattleCareer(save);
    cypherCrowd=mountCypherCrowd({
      root:sceneInfo.root,spot,mobile:chainForQuality(engine.profile)==='android',reduced:reduceItemMotion(),
      ground:(x,z)=>groundAt(footSurfaces,x,z,{feetY:player.y||0})?.top,
      dispose:group=>engine.disposeScene(group),
    });
    let previousCypherBar=null;
    act2Radio=openCypherBattlePanel({
      masteryGrace:masteryPerk(save,'lyricism')*6,
      spot,availableRep:save?.profile?.reputation,rating:career.rating,serialFloor:career.lastSerial,profileId:save?.profile?.id,
      onFrame:view=>{
        cypherCrowd?.react(view);
        if(view?.stage==='player'&&view.playerLine&&!view.canSubmit){
          const bar=`${view.round}:${view.bar}:${view.playerLine}`;
          if(bar!==previousCypherBar){
            previousCypherBar=bar;
            streetActionReactions.pulse('performance',spot,.8);
          }
        }
      },
      onFinish:battle=>{
        const result=callbacks.onCypherDuelFinish?.(battle,{...freeCityCallContext(),site:spot.markerId||spot.id});
        if(result?.ok){save=result.save;hud.setSave(save);}
        return result;
      },
      onClose:()=>{
        cypherCrowd?.close();
        cypherCrowd=null;act2Radio=null;clearCultureInput();
      },
    });
    return true;
  }

  function showCulture(app, spot = null) {
    if (mode !== 'foot' || currentMissionId || furnitureSeat || seatEntry || seatExit || cinematicPlayer?.active ||
        cultureOpen() || furnitureBuild || streetballPanel || studioConsoleOpen || sequencerOpen || hud.dialogueOpen || hud.paused) {
      hud.showToast('Open this in free roam while standing on foot.', 3);
      return false;
    }
    hud.togglePhone(false);
    clearCultureInput();
    if (app === 'director') {
      act2Director ||= createAct2Director({
        root: hud.overlayRoot || container,
        engine,
        getSubject: () => playerMesh || player,
        getCameraBounds: () => ({
          colliders: [...solidColliders(), ...(sceneInfo?.cameraBlockers || [])],
          ceiling: sceneInfo?.venue?.id === 'studio-808' ? 5.4 : undefined,
        }),
        onClip: clip => getGram().addDirectorClip(clip),
      });
      act2Director.open();
      return true;
    }
    if (app === 'radio' || app === 'stream' || app === 'cypher') {
      worldRadio.setMix({paused:true});
      const cityId = spot?.id || save?.world?.act2Radio?.station ||
        (currentSceneId === 'scene-district' ? 'charlotte' : 'chester');
      const releases = readMusic(save).tracks.filter(track => track.status === 'released')
        .map(track => ({ id: track.id, title: track.title, genre: track.genre }));
      act2Radio = openAct2Radio({
        cityId,
        mode: app,
        state: save?.world?.act2Radio,
        releases,
        catalogPlayer,
        catalogTracks: catalogTracksFor(app === 'stream' ? 'stream' : 'station'),
        onSave: state => writeCulture('act2Radio', state),
        introCurb: spot?.curbOpening===true,
        onDuel: app==='cypher'&&spot&&!spot.curbOpening?()=>enterPlazaDuel(spot):null,
        onClose: () => { act2Radio = null; clearCultureInput(); },
      });
      return true;
    }
    if (app === 'gram' || app === 'stream') {
      getGram().open(app);
      return true;
    }
    return false;
  }

  function getGram() {
    act2Gram ||= createAct2Gram({
      normalizeDirectorTake,
      onSave: state => writeCulture('act2Gram', state),
    });
    act2Gram.setState(save?.world?.act2Gram);
    act2Gram.setWorldFeed(worldTrend(save));
    return act2Gram;
  }

  function canVisitStorefront() {
    return currentSceneId === 'scene-district' && !currentMissionId && mode === 'foot' &&
      !seatEntry && !seatExit && !furnitureSeat && !cinematicPlayer?.active && !photoMode;
  }

  function storefrontAction(kind, payload = {}, { quiet = false } = {}) {
    const fail = reason => {
      if (!quiet) hud.showToast(reason, 4);
      return { ok:false, reason };
    };
    const inside = storefrontIdFromScene(currentSceneId);
    if (kind === 'visit') {
      if (!canVisitStorefront() || !ownsStorefront(save, payload.id)) return fail('Visit an owned storefront from Meridian on foot.');
      const origin = worldPosition();
      if (!origin) return fail('Stand clear of traffic and furniture before visiting.');
      storefrontReturn = origin;
      hud.togglePhone(false);
      hud.setPaused?.(false);
      return enterScene(storefrontSceneId(payload.id));
    }
    if (kind === 'build') {
      if (inside !== payload.id || !ownsStorefront(save, inside)) return fail('Open Build / Buy Pro from your storefront.');
      hud.togglePhone(false);
      openRoomBuild(storefrontUnit(inside));
      return { ok:true };
    }
    if (currentMissionId && kind !== 'collect') return fail('Finish the active mission before making a purchase.');
    const result = callbacks.onStorefrontAction?.(kind, payload, { day:cityDay });
    if (result?.ok) {
      save = result.save;
      hud.setSave(save);
      if (!quiet) syncPhone();
    }
    if (!quiet || result?.ok) hud.showToast(result?.line || result?.reason || 'Storefront transaction unavailable.', 4);
    return result;
  }

  function storefrontObjectives() {
    const house = sceneInfo.storefront;
    if (distance(player, house.exit) <= house.exit.radius) {
      setPrompt('Press E · Return to Meridian');
      if (interactPressed) {
        interactPressed = false;
        const checkpoint = storefrontReturn;
        storefrontReturn = null;
        if (checkpoint) restoreWorldPosition(checkpoint);
        else enterScene('scene-district');
      }
    } else if (distance(player, house.desk) <= house.desk.radius) {
      setPrompt('Press E · Build / Buy Pro');
      if (interactPressed) storefrontAction('build', { id:house.shop.id });
    } else setPrompt('Find the marked layout desk or the exit · P for Storefronts');
  }

  function showWorldRadio(){
    if(radioDialog||hud.dialogueOpen||hud.paused||cultureOpen()||photoMode||cinematicPlayer?.active||
        furnitureBuild||wardrobePanel||sequencerOpen||studioConsoleOpen||recordingOpen||streetballPanel)return false;
    hud.togglePhone(false);
    clearCultureInput();
    catalogPlayer.stop();
    radioDialog=openWorldRadio({radio:worldRadio,catalogPlayer,catalogTracks:catalogTracksFor('station'),
      container:hud.overlayRoot||container,onClose:()=>{
      radioDialog=null;clearCultureInput();if(!destroyed)engine.renderer.domElement.focus?.();
    }});
    return Boolean(radioDialog);
  }
  function nearestRadioSpeaker(range='radius'){
    const p=mode==='vehicle'?vanState:player;
    return radioSpeakers.find(speaker=>(speaker!==sceneInfo?.crewMeet?.source||sceneInfo.crewMeet.open)&&distance(p,speaker)<=speaker[range])||null;
  }
  function updateSharedWorldRadio(delta){
    radioTick+=delta;
    if(radioTick<.2)return;
    radioTick=0;
    const source=nearestRadioSpeaker('range');
    const mute=audio.muted===true||save.settings?.sound===false;
    const paused=hud.paused||document.hidden||cinematicPlayer?.active||cultureOpen()||Boolean(wardrobePanel);
    const zone=mode==='vehicle'?'car':source?.zone||(streetballPanel?'court':'outside');
    worldRadio.setMix({zone,muted:mute,paused});
    const radioState = worldRadio.snapshot();
    const playing = radioState.audible;
    hud.setRoadRadio?.(zone === 'car' ? radioState : null);
    for(const speaker of radioSpeakers)speaker.setPlaying(playing&&!mute&&!paused&&speaker.zone===zone);
  }
  function nearbySoundInteraction() {
    if(mode!=='foot'||currentMissionId||furnitureSeat||radioDialog||kitchenActive()||awaitingStarterGarageDeparture(save))return false;
    const speaker=nearestRadioSpeaker();
    if(speaker){
      // The newly shelf-mounted living receiver shares a listening zone, not
      // the existing physical TV power point. Let the authored TV retain ACT.
      if(speaker.id==='chester-speaker'&&onChesterLot()&&canReachFamilyTv({...player,z:familyLocalZ(player.z)}))return false;
      // A default radio prop must not hide an action on placed furniture.
      // Leave the normal room handler in charge of that prompt and input.
      if(nearbyBuiltObjectUse())return false;
      setPrompt('Press E · '+speaker.label+' (Radio)');
      if(interactPressed)showWorldRadio();
      return true;
    }
    const x=player.x,z=familyLocalZ(player.z);
    const home=onChesterLot()&&homeRoomAt(x,z)?.id==='kitchen';
    // The physical cooking sequence owns the same refrigerator interaction.
    // Its real opening plays the cue, while generic foley remains elsewhere.
    if(home&&(canOfferKitchenCooking(home)||manualFridgeNear()))return false;
    const choices=home?[
      {x:7.4,z:5.95,kind:'stove-sizzle',label:'Check stove'},
    ]:currentSceneId==='scene-apartments'&&ownsBuildZone(save)?[
      {x:7.6,z:-2.4,kind:'fridge-open',label:'Open fridge'},
    ]:[];
    const st=choices.find(prop=>Math.hypot(prop.x-x,prop.z-z)<.5);
    if(!st)return false;
    setPrompt(`Press E · ${st.label}`);
    if(interactPressed){interactPressed=false;foley.interaction(st.kind,{id:st.kind+currentSceneId});}
    return true;
  }

  function requestWardrobe(barberPreview=null) {
    if (wardrobePanel) return wardrobePanel;
    if (mode !== 'foot' || !footState.grounded || furnitureSeat || hud.dialogueOpen || currentMissionId || cinematicPlayer?.active ||
        furnitureBuild || streetballPanel || radioDialog || sequencerOpen || studioConsoleOpen || recordingOpen ||
        stadiumDirector || cultureOpen() || photoMode || hud.state.completeOpen || hud.paused) {
      hud.showToast('Open Wardrobe on foot, outside an active activity.', 3);
      return null;
    }
    const fromPhone = hud.phoneOpen;
    hud.togglePhone(false);
    keys.clear(); keyInteractHeld = false; interactHeld = false; interactPressed = false;
    hud.consumeTouchAction?.();
    try {
      wardrobePanel = callbacks.onWardrobe?.(() => {
        wardrobePanel = null;
        engine.suspendScene?.(false);
        keys.clear(); keyInteractHeld = false; interactHeld = false; interactPressed = false;
        hud.consumeTouchAction?.();
        if (!destroyed) engine.renderer.domElement.focus?.();
      }, barberPreview) || null;
    } catch {
      // A failed mount leaves gameplay active; only suspend after success.
      hud.showToast('Wardrobe could not open. Try again.', 3);
      if (fromPhone) hud.togglePhone(true);
      else engine.renderer.domElement.focus?.();
    }
    // The opaque wardrobe stage already draws the player. Do not draw all of
    // Chester behind it on a second WebGL context, especially on Mobile Low.
    if (wardrobePanel) engine.suspendScene?.(true);
    return wardrobePanel;
  }

  function applyCrewAction(action,payload={},context={}) {
    const result=callbacks.onCrewHangout?.(action,payload,{free:!currentMissionId&&!readRide(save).active,scene:currentSceneId,day:cityDay,...context});
    if(result?.ok && result.save) { save=result.save;hud.setSave(save);syncPhone(); }
    if(result?.line || result?.reason)hud.showToast(result.line||result.reason,4);
    return result?.ok===true;
  }

  function routeCrewHangout() {
    const hold=readCrewHangout(save);
    if(!hold || currentMissionId) return false;
    if(hold.kind==='diner' && currentSceneId==='scene-venue-meridian-diner') {
      hud.togglePhone(false);hud.showToast('Find your guest by the table.',3);return true;
    }
    if(chesterCrewHangoutSpec(hold.kind)){
      if(!sceneInfo?.connectedChester)return navigateTo('journey:chester');
      return navigateTo('crew:'+hold.kind);
    }
    if(hold.kind==='pickup') {
      if(currentSceneId!=='scene-district')return navigateTo('journey:meridian');
      const spot=sceneInfo.streetballVenues?.find(x=>x.id==='west-end-court');
      if(!spot)return false;
      navTarget={id:'crew:west-end',label:spot.label,x:spot.x,z:spot.z,radius:4};
      hud.togglePhone(false);drawMap();syncPhone();return true;
    }
    return navigateTo(hold.kind==='studio'&&hold.stage==='riding'?'venue:studio-808':CREW_HANGOUTS[hold.kind].nav);
  }

  function darkDaysPoint(beat=darkDaysScene(save)){
    if(!beat)return null;
    if(beat.place==='cargo')return {...(npcs.find(npc=>npc.data.id==='tariq-vaughn')?.mesh.position??{x:1.5,z:-24}),radius:2};
    if(beat.place==='home')return sceneInfo?.homeAnchors?.find(anchor=>anchor.id==='breakfast')??null;
    if(beat.place.endsWith('-cypher'))return ACT2_CYPHER_SPOTS.find(spot=>spot.sceneId===beat.target.sceneId)??null;
    if(beat.place==='drive')return darkDaysDriveCue(darkDaysDrive)??darkDaysDriveCue(beginDarkDaysDrive(beat.branch?.route));
    return beat.target.point??venueById(beat.target.venue)?.activity??null;
  }

  function darkDaysContext(beat=darkDaysScene(save), driveVerified=false){
    const point=darkDaysPoint(beat);
    return { sceneId:currentSceneId, day:cityDay, hour:cityHour, inMission:Boolean(currentMissionId), onFoot:mode==='foot',
      reachable:driveVerified||Boolean(point&&distance(player,point)<=(point.radius??2)),
      mayaAvailable:save?.progress?.missionsCompleted?.includes(MAYA_INTRO_MISSION_ID)===true,
      driveVerified };
  }

  function writeDarkDays(action,payload={},verified=false){
    const reply=callbacks.onDarkDays?.(action,payload,darkDaysContext(undefined,verified));
    if(reply?.ok&&reply.save){
      save=reply.save; hud.setSave(save); syncPhone();
    }
    if(reply?.line||reply?.reason)hud.showToast(reply.line??reply.reason,4);
    return reply;
  }

  function closeDarkDays(){
    if(darkDaysOverlay){darkDaysOverlay();darkDaysOverlay=null;keys.clear();}
  }

  function openDarkDays(){
    const beat=darkDaysScene(save);
    if(!hud.overlayRoot||!darkDaysCanInteract(beat,darkDaysContext(beat)))return;
    closeDarkDays();
    keys.clear();
    const snapshot=save?.world?.darkDays;
    darkDaysOverlay=mountDarkDaysScene({
      container:hud.overlayRoot,title:beat.mission.title,chapter:'The Dark Days',
      step:beat.step,detail:beat.line,options:beat.options,onCancel:closeDarkDays,
      onSelect(id){
        closeDarkDays();
        if(snapshot!==save?.world?.darkDays)return;
        const result=writeDarkDays('select',{id});
        const next=darkDaysScene(save);
        if(result?.ok&&next?.place==='drive'){
          darkDaysDrive=beginDarkDaysDrive(next.branch.route);
          if(darkDaysDrive)guideDarkDays();
        }else if((next?.branch?.pattern||(!result?.ok&&beat.branch?.pattern))
          &&darkDaysCanInteract(next,darkDaysContext(next)))openDarkDays();
        else if(result?.ok)drawMap();
      },
    });
  }

  function guideDarkDays(){
    if(currentMissionId)return false;
    const beat=darkDaysScene(save);
    if(!beat)return false;
    if(beat.place==='drive'&&!darkDaysDrive)darkDaysDrive=beginDarkDaysDrive(beat.branch.route);
    const point=darkDaysPoint(beat);
    const target=beat.target;
    if(currentSceneId===target.sceneId&&point){
      navTarget={id:'dark-days',x:point.x,z:point.z,radius:point.radius??4,
        label:target.name??venueById(target.venue)?.name??'Dark Days'};
      hud.togglePhone(false);drawMap();syncPhone();return true;
    }
    if(target.venue)return navigateTo('venue:'+target.venue);
    if(beat.place==='cargo')return navigateTo('journey:airport');
    if(beat.place==='home'||beat.place==='chester-cypher')return navigateTo('journey:chester');
    if(beat.place==='charlotte-cypher'||beat.place==='drive')return navigateTo('journey:meridian');
    return false;
  }

  function darkDaysWorldObjective(){
    if(!save?.world?.darkDays?.active||mode!=='foot'||hud.dialogueOpen||hud.phoneOpen||hud.paused)return false;
    const beat=darkDaysScene(save);
    if(!darkDaysCanInteract(beat,darkDaysContext(beat))||beat.place==='drive')return false;
    if(beat.place==='home'&&((beat.branch?.proof==='meal'&&
      (readFamilyVisits(save).mealDay!==cityDay||readFamilyVisits(save).mealDay===save.world.darkDays.mealDayAtChoice))
        || pendingFamilyMeal || familyMeal.active))return false; // preserve the normal physical breakfast/family meal
    if(beat.place==='studio'&&beat.mission.id==='digital-mindset'&&beat.step==='verse'&&!darkDaysContext(beat).mayaAvailable)return false;
    setPrompt('Press E · The Dark Days: '+beat.step);
    if(interactPressed){interactPressed=false;openDarkDays();}
    return true;
  }

  function tickDarkDaysDrive(delta){
    const beat=darkDaysScene(save);
    if(beat?.place!=='drive'||currentMissionId){
      darkDaysDrive=null;darkDaysTunnel?.dispose();darkDaysTunnel=null;return;
    }
    if(!darkDaysDrive)return;
    if(currentSceneId==='scene-corridor'&&darkDaysDrive.routeId==='undertow'&&!darkDaysTunnel&&sceneInfo?.root)
      darkDaysTunnel=mountDarkDaysUndertow(sceneInfo.root,{mobile:engine.profile==='mobile-low'||engine.settings.mobile===true});
    const before=darkDaysDrive.next;
    const car=currentVehicleConfig();
    const owned=garageVehicles(save).find(entry=>entry.id===activeVehicleType||entry.id===activeVehicleId(save));
    const condition=owned?.condition??car.garageDefaults.condition;
    darkDaysDrive=stepDarkDaysDrive(darkDaysDrive,{sceneId:currentSceneId,mode:mode==='vehicle'&&playerSeatId==='driver'?'vehicle':'foot',
      position:vanState,hour:cityHour,condition,hits:darkDaysHits,fines:violations,vehicleId:activeVehicleId(save)??car.id,dt:delta});
    if(darkDaysDrive.status==='complete'||darkDaysDrive.status==='failed'){
      const result=darkDaysDrive;
      darkDaysDrive=null;darkDaysTunnel?.dispose();darkDaysTunnel=null;
      if(result.status==='complete')writeDarkDays('drive-complete',{},true);
      else hud.showToast('Night run stopped · '+result.reason.replaceAll('-',' ')+'. Route it again in Missions to retry.',6);
      if(navTarget?.id==='dark-days')navTarget=null;
      drawMap();syncPhone();return;
    }
    const cue=darkDaysDriveCue(darkDaysDrive);
    if(currentSceneId==='scene-corridor'&&mode==='vehicle'&&cue){
      if(before!==darkDaysDrive.next||navTarget?.id!=='dark-days')
        navTarget={id:'dark-days',x:cue.x,z:cue.z,radius:3,label:cue.label};
      setPrompt(`${cue.route} · ${cue.checkpoint}/${cue.total} · ${Math.ceil(cue.remaining)}s · ${cue.label}`);
    }
  }

  function nextAlbumsPoint(beat=nextAlbumsScene(save)){
    if(!beat)return null;
    if(beat.place==='chester-home')return sceneInfo?.homeAnchors?.find(anchor=>anchor.id==='breakfast')??null;
    if(beat.place==='chester-park')return ACT2_CYPHER_SPOTS.find(spot=>spot.sceneId===beat.target.sceneId)??null;
    return beat.target.point??venueById(beat.target.venue)?.activity??null;
  }

  function nextAlbumsContext(beat=nextAlbumsScene(save)){
    const point=nextAlbumsPoint(beat);
    return {sceneId:currentSceneId,day:cityDay,hour:cityHour,
      inMission:Boolean(currentMissionId)||Boolean(readRide(save).active),
      onFoot:mode==='foot'&&!furnitureSeat&&footState.grounded===true,
      reachable:Boolean(point&&distance(player,point)<=(point.radius??2))};
  }

  function guideNextAlbums(){
    const beat=nextAlbumsScene(save);
    if(!beat||currentMissionId)return false;
    const {target}=beat,point=nextAlbumsPoint(beat);
    if(currentSceneId===target.sceneId&&point){
      navTarget={id:'next-albums',x:point.x,z:point.z,radius:point.radius??2,label:target.name};
      hud.togglePhone(false);drawMap();syncPhone();return true;
    }
    if(sceneInfo?.venue){
      hud.showToast('Step out to the street to route to the next chapter location.',4);
      return false;
    }
    if(target.venue)return navigateTo('venue:'+target.venue);
    if(beat.place==='chester-home'||beat.place==='chester-park')return navigateTo('journey:chester');
    return false;
  }

  function writeNextAlbums(action,payload={}){
    const result=callbacks.onNextAlbums?.(action,payload,nextAlbumsContext());
    if(result?.ok&&result.save){save=result.save;hud.setSave(save);syncPhone();}
    if(result?.line||result?.reason)hud.showToast(result.line??result.reason,4);
    return result;
  }

  function closeNextAlbums(){
    if(nextAlbumsOverlay){nextAlbumsOverlay();nextAlbumsOverlay=null;keys.clear();}
  }

  function openNextAlbums(beat){
    if(!hud.overlayRoot||!nextAlbumsCanInteract(beat,nextAlbumsContext(beat)))return;
    closeNextAlbums();keys.clear();
    nextAlbumsOverlay=mountDarkDaysScene({
      container:hud.overlayRoot,title:beat.mission.title,
      chapter:beat.mission.chapterTitle??'Music Chapters 2 & 3',
      step:beat.step,detail:beat.line,options:beat.options,
      onCancel:closeNextAlbums,
      onSelect(id){
        closeNextAlbums();
        const current=nextAlbumsScene(save);
        if(current?.mission.id!==beat.mission.id||current.step!==beat.step||current.place!==beat.place)return;
        if(writeNextAlbums('select',{id})?.ok){
          if(navTarget?.id==='next-albums')navTarget=null;
          drawMap();syncPhone();
        }
      },
    });
  }

  function nextAlbumsWorldObjective(){
    if(mode!=='foot'||hud.dialogueOpen||hud.phoneOpen||hud.paused||familyMeal.active||kitchenActive()||furnitureApproach)
      return false;
    const beat=nextAlbumsScene(save);
    if(!nextAlbumsCanInteract(beat,nextAlbumsContext(beat)))return false;
    setPrompt('Press E · '+beat.mission.title+': '+beat.step);
    if(interactPressed){interactPressed=false;openNextAlbums(beat);}
    return true;
  }

  function freeCityCallContext(){
    return {day:cityDay,hour:cityHour,scope:localCityCalls&&sceneInfo?.connectedChester?'chester':'all',free:!currentMissionId&&!pendingWorldMission&&!awaitingStarterGarageDeparture(save)};
  }

  function routeCityCall(id){
    const context=freeCityCallContext();
    const job=proceduralStoryBoard(save,context).active;
    const reject=reason=>{hud.showToast(reason,4);return {ok:false,reason};};
    if(!context.free||!job||job.id!==id)return reject('Accept a current City Call in free roam first.');
    const at=(point,label)=>{
      if(!point)return reject('Step outside to set a route.');
      pinnedJourney=null;
      pinnedOpeningVenue=null;
      pinnedMapVenue=null;
      navTarget={x:point.x,z:point.z,radius:point.radius||3,label:label||point.label,id:'city-call:'+job.id};
      hud.togglePhone(false);
      drawMap();
      syncPhone();
      return {ok:true};
    };
    const region=id=>({ok:navigateTo('journey:'+id)});
    if(job.family==='feature'||job.family==='concert'){
      if(sceneInfo?.venue?.id===job.site)return reject('You are at the right room. Start the existing stage or console activity.');
      return {ok:navigateTo('venue:'+job.site)};
    }
    if(job.family==='escort'){
      const active=activeSideHustle(save);
      if(active?.id===job.site){ syncSideHustleRoute();hud.togglePhone(false);return {ok:true}; }
      if(active)return reject('Finish or return your current road job before picking up the VIP.');
      if(currentSceneId==='scene-neighborhood')return {ok:navigateTo('side-hustle:vip-chauffeur:pickup')};
      return region('chester');
    }
    if(job.family==='release'){
      if(currentSceneId!=='scene-district')return region('meridian');
      return at(NORTHSIDE_LABEL.point);
    }
    if(job.family==='cypher'){
      const spot=sceneCypherSpots().find(row=>(row.markerId||row.id)===job.site);
      if(!spot)return region(job.site==='chester'||job.site==='chester-courthouse'?'chester':'meridian');
      return at(spot);
    }
    if(job.family==='court'){
      const court=sceneInfo?.streetballVenues?.find(row=>row.id===job.site+'-court');
      if(court)return at(court);
      return region(job.site==='chester'?'chester':'meridian');
    }
    return reject('No route to this City Call.');
  }

  function proDriveIsFree() {
    return !currentMissionId && !pendingWorldMission && !awaitingStarterGarageDeparture(save) &&
      !readRide(save).active && !activeSideHustle(save) && readCrewHangout(save)?.stage!=='riding';
  }
  function proDynoContext() {
    const bay=sceneInfo?.connectedChester ? sceneInfo.motorsYard : null;
    const available=!!(bay && mode==='foot' && proDriveIsFree() && footState.grounded && !seatEntry &&
      !seatExit && !furnitureSeat && Math.abs(player.y||0)<.55 && distance(player,bay)<=bay.radius+.6);
    const races=bay?raceStarts(chesterStreetOffset()).map(({id,label})=>({id,label})):[];
    return available ? {available:true,races} : {available:false,races,reason:proDriveIsFree()
      ? 'Browse the dyno here. To apply, stand at the TGG Motors Yard service counter.'
      : 'Finish the current trip or mission before changing fitment.'};
  }

  function phoneAction(action, payload = {}) {
    if(action==='rideshareSummon')return summonCabinRide(payload);
    if(action==='rideshareCancel'&&['dispatch','waiting'].includes(cabinRide?.phase)){
      clearCabinRide();hud.showToast('TGG Ride cancelled · no charge.',3);syncPhone();return true;
    }
    if(cabinRide&&['rideAccept','airportHustleStart','rushStart'].includes(action)){
      hud.showToast('Finish your current passenger trip first.',3);return false;
    }
    if(action==='routeChesterCareer')return pinChesterCareerRoute();
    if(action==='lifetimeAspiration'){
      const result=callbacks.onLifetimeAspiration?.(payload.id);
      if(!result?.ok){hud.showToast('Could not save the aspiration. Try again.',3);return false;}
      save=result.save;
      hud.setSave(save);
      syncPhone();
      return true;
    }
    if(action==='cityCall'){
      if(payload.kind==='scope'){
        if(!sceneInfo?.connectedChester||!['all','chester'].includes(payload.scope))
          return {ok:false,reason:'Browse Chester calls while in the Chester area.'};
        localCityCalls=payload.scope==='chester';
        syncPhone();
        return {ok:true};
      }
      if(payload.kind==='route')return routeCityCall(payload.id);
      const result=callbacks.onCityCall?.(payload.kind,payload,freeCityCallContext());
      if(result?.ok){
        save=result.save;
        if(payload.kind==='abandon'&&navTarget?.id?.startsWith('city-call:'))navTarget=null;
        hud.setSave(save);syncPhone();
      }
      if(result?.line||result?.reason)hud.showToast(result.line||result.reason,4);
      return result;
    }
    if(action==='chesterRaceRoute'){
      if(!sceneInfo?.connectedChester||!proDriveIsFree())return false;
      const start=raceStarts(chesterStreetOffset()).find(row=>row.id===payload.id);
      if(!start)return false;
      pinnedJourney=null;pinnedOpeningVenue=null;pinnedMapVenue=null;
      navTarget={...start,id:'chester-race:'+start.id,radius:5.2};
      hud.togglePhone(false);drawMap();syncPhone();
      hud.showToast('Drive to the '+start.label+' start and stop to enter.',4);
      return true;
    }
    if(action==='proFitment'){
      const context=proDynoContext();
      const result=context.available ? callbacks.onProFitment?.(payload) : {reason:context.reason};
      const line=result?.ok ? 'Fitment saved · '+(result.tune?.boostPsi || 0)+' PSI target' :
        result?.reason || 'Fitment could not be saved. Nothing was changed.';
      hud.showToast(line,4);
      hud.state.phoneNote={proDynoNote:{id:payload.id,line}};
      if(result?.ok){
        save=result.save;hud.setSave(save);
        proTanks.delete(payload.id);
        if(activeVehicleType===payload.id)applyVehiclePaint();
        syncPhone();
      }
      hud.refreshPhone?.();
      return {ok:!!result?.ok,line};
    }
    if(action==='nextAlbums'){
      if(payload.kind==='route')return guideNextAlbums();
      if(payload.kind!=='track')return false;
      if(writeNextAlbums('track',{id:payload.id})?.ok){guideNextAlbums();return true;}
      return false;
    }
    if(action==='crewChemistry')return applyCrewAction('chemistry',payload);
    if(action==='planCrewHangout')return applyCrewAction('plan',payload);
    if(action==='cancelCrewHangout')return applyCrewAction('cancel');
    if(action==='routeCrewHangout')return routeCrewHangout();
    if(action==='darkDays'){
      if(payload.kind==='route')return guideDarkDays();
      if(!['track','gig'].includes(payload.kind))return false;
      if(writeDarkDays(payload.kind,{id:payload.id})?.ok){
        if(navTarget?.id==='dark-days')navTarget=null;
        guideDarkDays();
        return true;
      }
      return false;
    }
    if(action==='worldRadio')return showWorldRadio();
    if (action === 'phoneBuildBuy') {
      if (!requestRoomBuild({fromPhone:true})) {
        hud.state.phoneNote = { hubNote:'Open Build / Buy on foot at a property you can decorate.' };
        hud.refreshPhone();
        hud.overlayRoot?.querySelector?.('[data-hub-app="build"]')?.focus();
      }
      return;
    }
    if (action === 'customMusicTrack') {
      const next = callbacks.onCustomMusic?.('track', payload.id, customMusicContext());
      if (!next) {
        hud.showToast('Track a song rollout while standing on foot in free roam.', 4);
        return false;
      }
      save = next;
      hud.setSave(save);
      hud.togglePhone(false);
      musicRouteKey = '';
      syncCustomMusicRoute();
      syncPhone();
      drawMap();
      return true;
    }
    if (action === 'openWardrobe') return requestWardrobe();
    if (action === 'act2Culture') return showCulture(payload.app);
    if (action === 'storefront') return storefrontAction(payload.kind, payload);
    if (action === 'mogul') {
      const result = callbacks.onMogulAction?.(payload.kind, payload, mogulContext());
      if (result?.ok) {
        save = result.save;
        hud.setSave(save);
        syncPhone();
      }
      hud.showToast(result?.line || result?.reason || 'The label desk is unavailable.', 4);
      return result;
    }
    if (action === 'stadiumDirector') return showStadiumDirector();
    if (action === 'worldTour') return tourAction(payload.operation,payload);
    if (action === 'batchBConvoy') {
      const result = callbacks.onBatchBConvoy?.(payload.receipt);
      if (result?.ok) {
        save = result.save;
        hud.setSave(save);
        syncPhone();
      }
      hud.showToast(result?.ok ? `Convoy filed · +${result.reward} credits` : (result?.reason || 'No reward filed.'), 4);
      return result;
    }
    if (action === 'continueStory') {
      if (run && !completed) { hud.showToast('Finish the active objective first.', 4); return; }
      const next = storyOffer(save);
      if (!next) { hud.showToast('Keep living your story. Finish Moving Day and set up 2B, or earn the required career progress.', 5); return; }
      hud.togglePhone(false);
      hud.setPaused?.(false);
      return requestWorldMission(next.id);
    }
    if (action === 'studioConsole') {
      hud.togglePhone(false);
      openStudioConsole();
      return;
    }
    // Booking actions bind to the live city clock, not the last persisted hour.
    if (
      action === 'acceptBooking' ||
      action === 'declineBooking' ||
      action === 'acceptSupport' ||
      action === 'declineSupport' ||
      action === 'switchCareer'
    ) {
      payload = { ...payload, day: cityDay, hour: cityHour };
    }
    if (action === 'startMission') {
      if (!payload.missionId || !missionById(payload.missionId)) return;
      hud.togglePhone(false);
      return requestWorldMission(payload.missionId);
    }
    if (action === 'garageValet') return valetAction(payload.kind,payload);
    if (action === 'retrieveVehicle') {
      const view=garageValetView();
      return valetAction('summon',{id:payload.id || activeVehicleId(save),siteId:view.nearest});
    }
    if (action === 'sellVehicle' && garageValetView().current===payload.id) {
      hud.showToast('Store that vehicle before selling it.',4);
      return false;
    }
    if (action === 'openAlert') {
      const alert = readPhone(save).alerts.find((entry) => entry.id === payload.id);
      const updated = callbacks.onPhone?.('readAlert', payload);
      if (updated) {
        save = updated;
        hud.setSave(save);
      }
      syncPhone();
      if (alert?.contactId) {
        hud.togglePhone(true, 'messages');
        hud.state.phoneDetail = { threadId: alert.contactId };
        hud.refreshPhone();
      } else if (alert?.section) {
        hud.togglePhone(true, alert.section);
      }
      return;
    }
    if (action === 'setting') {
      if (payload.key === 'touchControls') hud.setTouchVisible(payload.value);
      if (payload.key === 'largeText') document.body.classList.toggle('w-large-text', !!payload.value);
    }
    const updated = callbacks.onPhone?.(action, payload);
    if (updated) {
      save = updated;
      hud.setSave(save);
      if (action === 'setting') {
        engine.setNextgenPreferences?.(save.settings);
        updateNextgenScene();
      }
    }
    // A "call Maya" objective advances when the player actually calls her.
    if (action === 'call' && run?.status === 'active' && isDay4Mission(currentMissionId)) {
      const beat = day4Beat(currentMissionId, currentStep(run)?.objectiveId);
      if (beat?.kind === 'call' && beat.contactId === payload.contactId) {
        completeBeat(beat);
        return;
      }
    }
    syncPhone();
  }

  function tapInteract() {
    if (wardrobePanel) return false;
    interactPressed = true;
    // A tap is a deliberate action on this beat, so act now instead of hoping
    // the next frame still sees the press.
    if (isDay4Mission(currentMissionId) && sceneInfo?.venue && run?.status === 'active' && !hud.dialogueOpen) {
      const beat = day4Beat(currentMissionId, currentStep(run)?.objectiveId);
      if (beat?.kind === 'talk') {
        const point = day4Point(beat);
        if (point && distance(player, point) <= point.radius) {
          runBeatDialogue(beat);
          return true;
        }
      }
    }
    return true;
  }

  function placeRings() {
    if (!sceneInfo?.rings) return;
    if (isDay4Mission(currentMissionId)) {
      const step = currentStep(run)?.objectiveId;
      const beat = day4Beat(currentMissionId, step);
      const rings = sceneInfo.rings;
      Object.values(rings).forEach((ring) => { ring.visible = false; });
      if (rings.exit) rings.exit.visible = true;
      if (beat && sceneInfo.venue && rings.activity) {
        const point = day4Point(beat) || INTERIOR_POINTS.stage;
        rings.activity.position.set(point.x, 0, point.z);
        rings.activity.visible = true;
      }
      if (beat && step === 'meet-crew' && rings.venue) rings.venue.visible = true;
      if (beat && step === 'run-route' && rings.booth) rings.booth.visible = true;
      return;
    }
    const step = currentStep(run)?.objectiveId;
    const rings = sceneInfo.rings;
    if (rings.pickup) rings.pickup.visible = ['drive-cargo', 'load-cargo', 'cf-load-cargo'].includes(step);
    if (rings.delivery) rings.delivery.visible = ['deliver-studio', 'unload-cargo', 'cf-master-to-studio'].includes(step);
    if (rings.crate) rings.crate.visible = ['load-cargo', 'cf-load-cargo'].includes(step);
    if (rings.hall) rings.hall.visible = step === 'cf-deliver-airport';
    if (rings.curb) rings.curb.visible = ['cf-collect-van', 'cf-return-van'].includes(step);
    if (rings.venue) rings.venue.visible = ['reach-neon-room', 'meet-zara-kade'].includes(step);
    if (rings.booth) rings.booth.visible = ['check-booth', 'play-live-set'].includes(step);
  }

  async function playIntroDialogue() {
    const scene = sceneById('sc-air-01');
    if (!scene) return;
    const lines = scene.dialogue.map((line) => ({
      speakerId: line.speakerId,
      speaker: speakerName(line.speakerId),
      line: line.line,
    }));
    // m1-01 reads the handoff: a player who said "not tonight" is met with it.
    if (gate9State(save) === 'deferred') {
      lines.unshift({
        speakerId: 'tariq-vaughn',
        speaker: speakerName('tariq-vaughn'),
        line: 'Not tonight, you said. Then you showed up anyway. Crate 808 is still here. So am I.',
      });
    }
    const branch = scene.branches?.[0] || null;
    const activeRun = run;
    const activeScene = currentSceneId;
    const choice = await hud.playDialogue({ lines, branch, speakerFor: speakerName });
    if (!stillLive(activeRun, activeScene)) return;
    if (choice) dispatch({ type: 'choose', choiceId: choice });
    dispatch({ type: 'dialogue-complete' });
    hud.showTutorial('Find the cargo van at curb 3. Press E beside it to drive.', 7);
  }

  function sceneLabel() {
    if (isDay4Mission(currentMissionId)) {
      const venue = venueById(day4Mission(currentMissionId)?.venueId);
      return venue ? venue.name : 'Midtown';
    }
    if (currentMissionId === 'm1-03-play-it-for-the-city') return 'Midtown';
    if (currentMissionId === FREIGHT_MISSION_ID) return 'Meridian Air Cargo';
    if (currentMissionId === CHAPTER_EIGHT_ARTIST_MISSION || currentMissionId === CHAPTER_NINE_ARTIST_MISSION)
      return 'The Neon Room';
    if (
      currentMissionId === MAYA_INTRO_MISSION_ID ||
      currentMissionId === MAYA_TAKE_MISSION_ID ||
      currentMissionId === CHAPTER_EIGHT_PRODUCER_MISSION ||
      currentMissionId === CHAPTER_NINE_PRODUCER_MISSION
    )
      return 'Studio 808';
    if (currentMissionId === 'm1-02-the-room') return 'Studio Row';
    return localSceneLabel(currentSceneId, sceneInfo, 'The Runway');
  }

  function objectiveMarker() {
    if (!run || currentMissionId === FLATS_INVITE_ID) return objectivePoint();
    if (isDay4Mission(currentMissionId)) {
      const beat = day4Beat(currentMissionId, currentStep(run)?.objectiveId);
      if (!beat) return null;
      if (sceneInfo?.venue) {
        const point = day4Point(beat);
        return point ? { x: point.x, z: point.z, label: point.label } : null;
      }
      return sceneInfo?.triggers?.[beat.point] || null;
    }
    const step = currentStep(run)?.objectiveId;
    if (!sceneInfo?.triggers) return null;
    const targets = {
      'reach-neon-room': sceneInfo.triggers.venue,
      'meet-zara-kade': sceneInfo.triggers.venue,
      'check-booth': sceneInfo.triggers.soundcheck,
      'play-live-set': sceneInfo.triggers.booth,
      'collect-pay': sceneInfo.triggers.venue,
      'drive-cargo': sceneInfo.triggers.pickup,
      'load-cargo': sceneInfo.triggers.pickup,
      'deliver-studio': sceneInfo.triggers.delivery,
      'unload-cargo': sceneInfo.triggers.delivery,
      'cf-collect-van': sceneInfo.triggers.curb,
      'cf-load-cargo': sceneInfo.triggers.pickup,
      'cf-deliver-airport': sceneInfo.triggers.hall,
      'cf-return-van': sceneInfo.triggers.curb,
      'cf-master-to-studio': sceneInfo.triggers.delivery,
    };
    return targets[step] || null;
  }

  function drawMap() {
    if (!sceneInfo?.map) return;
    musicStreetRoute = currentSceneId === 'scene-district' && navTarget?.id?.startsWith('custom-music:')
      ? customMusicStreetRoute(sceneInfo.navGraph, mode === 'vehicle' ? vanState : player,
        customMusicActive(save)?.step.venue, mode === 'vehicle', musicStreetRoute) : null;
    // Placed assets are pins on the same map the mission uses, so a player finds
    // their own work by walking to it instead of being told the coordinates.
    const homeLeg = familyLastMile();
    const homeMarker = homeLeg?.route[0];
    const deliveredNames = new Map(deliveryAssets(worldDelivery).map((asset) => [asset.assetId, asset.name]));
    const placedMarkers = placementState.placements.map((placement) => ({
      x: placement.x,
      z: placement.z,
      label: deliveredNames.get(placement.assetId) || 'Placed asset',
      kind: 'placement',
      color: '#7cf6c9',
    }));
    const placePins=(sceneInfo.streetballVenues||[]).filter(venue=>venue.kind==='court').map(court=>({
      x:court.x,z:court.z,label:court.label,kind:'court',color:'#e4adff',
    }));
    if (!currentMissionId && sceneInfo.connectedChester) {
      const cue=chesterRaceCue(chesterRace);
      const pins=cue ? [cue.current,cue.alternative].filter(Boolean) : raceStarts(chesterStreetOffset());
      for (const point of pins) placePins.push({...point,kind:'race',color:'#51e5cf'});
    }
    if (!currentMissionId) for(const site of valetSitesForScene(currentSceneId,sceneInfo)) {
      if (!garageSiteAccess(save,site.id)) placePins.push({...site.bay,label:site.label,kind:'valet',color:'#f0b965'});
    }
    if(!currentMissionId)for(const stop of sceneInfo.passengerRailStops || [])
      placePins.push({...stop.pad,label:stop.name+' · Passenger Rail',kind:'location',color:'#79d8e7'});
    for (const point of sideHustleMarkers(save,currentSceneId))
      placePins.push({...point,kind:'location',color:'#ffce7c'});
    if(Number.isFinite(sceneInfo.familyPlotOffsetZ) && sceneInfo.exitRoute?.to){
      placePins.push({x:0,z:sceneInfo.familyPlotOffsetZ,label:'Family House',kind:'home',color:'#7dd7ff'});
      placePins.push({x:sceneInfo.exitRoute.triggerX,z:sceneInfo.exitRoute.to.z,label:'I-77 Exit 65',kind:'exit',color:'#a2ead4'});
    }
    const errand=onChesterLot()&&!currentMissionId?chesterErrandObjective(save,{day:cityDay,hour:cityHour}):null;
    const errandSite=errand&&sceneInfo.chesterShops?.find(site=>site.id===errand.siteId);
    if(errandSite)placePins.push({...errandSite.door,label:errand.label,kind:'nav',color:'#f4ca79'});
    const transit = localBus?.read();
    if (transit && !currentMissionId) {
      localBus.stops.forEach((stop,i)=>placePins.push({...localBus.curb(i),label:`Bus · ${stop.name}`,kind:'location',color:'#70e6db'}));
    }
    hud.drawMinimap({
      map: { ...sceneInfo.map, roads: mapRoadRects(sceneInfo.map.roads || []) },
      player:transit?.role?transit:player,
      van: mode === 'vehicle' ? vanState : null,
      mission: mission?.title,
      scene: sceneLabel(),
      localObjective:errandSite?errand.shortLabel:null,
      heading: transit?.role?transit.heading:player.heading,
      markers: [
        ...(sceneInfo.map.markers || []),
        ...placePins,
        ...(navTarget ? [{ x: navTarget.x, z: navTarget.z, label: navTarget.label, kind: 'nav', color: '#7cf6c9' }] : []),
        ...(homeMarker && !navTarget ? [{ ...homeMarker, label: homeLeg.label, kind: 'nav', color: '#7cf6c9' }] : []),
        ...placedMarkers,
      ],
      objective: objectiveMarker(),
      route: homeMarker && !navTarget ? [{ x: (mode==='vehicle'?vanState:player).x, z:(mode==='vehicle'?vanState:player).z }, ...homeLeg.route]
        : musicStreetRoute?.points || (mode === 'vehicle' ? guidance?.routePoints() || null : null),
    });
  }

  // ---------------------------------------------------------- day 4 beats ---

  /**
   * The room's active host is the person you talk to during a mission, so the
   * mission forces them onto the floor even outside the venue's public hours.
   */
  function ensureMissionHost() {
    const host = roomHost();
    if (!host) return;
    if (npcs.some((npc) => npc.data.id === host.id)) return;
    npcs = [...npcs, makeNpc(host)];
  }

  /** Where this beat happens: a room point or the live host position. */
  function day4Point(beat) {
    const venue = sceneInfo?.venue;
    if (!beat || !venue) return null;
    if (beat.point === 'host') {
      const host = npcs.find((npc) => npc.data.id === roomHost()?.id);
      if (!host) return null;
      return { x: host.data.position.x, z: host.data.position.z, radius: INTERIOR_POINTS.host.radius, label: host.data.name };
    }
    if (typeof beat.point === 'string' && beat.point.startsWith('npc:')) {
      const npc = npcs.find((entry) => entry.data.id === beat.point.slice(4));
      if (!npc) return null;
      return { x: npc.data.position.x, z: npc.data.position.z, radius: INTERIOR_POINTS.host.radius, label: npc.data.name };
    }
    const point = INTERIOR_POINTS[beat.point] || INTERIOR_POINTS.stage;
    return { x: point.x, z: point.z, radius: point.radius, label: point.label };
  }

  function completeBeat(beat) {
    audio.blip(760, 0.1, 'triangle', 0.1);
    const result = dispatch({ type: beat.event });
    if (beat.tutorial) hud.showTutorial(beat.tutorial, 7);
    return result;
  }

  /** A line can depend on a saved flag or an earlier decision. */
  function lineVisible(line) {
    const when = line?.when;
    if (!when) return true;
    const flags = save?.world?.story?.flags || {};
    const decisions = save?.world?.story?.decisions || {};
    if (when.flag && !flags[when.flag]) return false;
    if (when.flags?.length && !when.flags.some((flag) => !!flags[flag])) return false;
    if (when.decision) {
      const [missionId, choiceId] = when.decision;
      if (decisions[missionId]?.choiceId !== choiceId) return false;
    }
    // A line can name the career the act was played in without creating a
    // second career ladder or a second save field.
    if (when.career) {
      const careerId = save?.world?.career?.careerId || save?.profile?.careerId || null;
      if (careerId !== when.career) return false;
    }
    if (when.careers?.length) {
      const careerId = save?.world?.career?.careerId || save?.profile?.careerId || null;
      if (!when.careers.includes(careerId)) return false;
    }
    return true;
  }

  /** Play a beat's dialogue, record the choice, then advance the objective. */
  async function runBeatDialogue(beat) {
    if (hud.dialogueOpen || !run || !beat) return;
    const activeRun = run;
    const activeScene = currentSceneId;
    const flatsTerms = isFlatsTerms(activeRun);
    const marketTerms=isChapterFiveStreetMission(activeRun.missionId)&&['sl-vendor-terms','sl-hear-block'].includes(beat.objectiveId);
    const options = !flatsTerms ? beat.branch?.options : [
      ...beat.branch.options, { id: 'leave-flats-terms', label: 'Not yet', response: 'The run stays on hold. Radio Nia again when you are ready.' },
    ];
    const choice = await hud.playDialogue({
      lines: (beat.lines || []).filter(lineVisible).map((entry) => ({ speakerId: entry.speakerId, line: entry.line })),
      branch: beat.branch
        ? { id: `${currentMissionId}-${beat.objectiveId}`, prompt: beat.branch.prompt, options }
        : null,
      speakerFor: speakerName,
      controllerChoice:marketTerms,
    });
    if (!stillLive(activeRun, activeScene)) return;
    if(marketTerms&&(!options?.some(option=>option.id===choice)||!dispatch({type:'choose',choiceId:choice}).ok))return;
    if(marketTerms){completeBeat(beat);return;}
    if (flatsTerms && !flatsTermsAccepted(choice)) return;
    if (act4DecisionOptions(activeRun)) {
      // Closing the choice leaves this objective exactly where it was. Do not
      // play the completion audio/tutorial or apply an answer to another page.
      if (!choice || !dispatch({ type: 'choose', choiceId: choice }).ok) return;
    } else if (choice) dispatch({ type: 'choose', choiceId: choice });
    completeBeat(beat);
  }

  function day4InteriorObjectives(delta) {
    const venue = sceneInfo?.venue;
    if (!venue || mode !== 'foot') return;
    ensureMissionHost();
    if (distance(player, venue.exit) <= venue.exit.radius) {
      setPrompt(`Press E to step outside · ${mission?.title || 'the mission'} stays active`);
      if (interactPressed) leaveVenue();
      return;
    }
    const beat = day4Beat(currentMissionId, currentStep(run)?.objectiveId);
    if (!beat) {
      setPrompt(null);
      return;
    }
    const point = day4Point(beat);
    if (!point) {
      setPrompt(beat.away || beat.prompt);
      return;
    }
    const near = distance(player, point) <= point.radius;

    if (beat.kind === 'hold') {
      if (!near) {
        holdProgress = 0;
        setPrompt(beat.away);
        return;
      }
      setPrompt(beat.prompt, holdProgress);
      if (interactHeld) {
        holdProgress += delta / (beat.seconds || HOLD_SECONDS);
        if (holdProgress >= 1) {
          holdProgress = 0;
          completeBeat(beat);
        }
      } else {
        holdProgress = Math.max(0, holdProgress - delta * 1.4);
      }
      return;
    }
    if (beat.kind === 'walk') {
      if (near) {
        completeBeat(beat);
        return;
      }
      setPrompt(beat.prompt);
      return;
    }
    if (!near) {
      setPrompt(beat.away || beat.prompt);
      return;
    }
    if (beat.kind === 'perform') {
      setPrompt(beat.prompt);
      if (interactPressed) openSequencer({ live: true });
      return;
    }
    if (beat.kind === 'console') {
      setPrompt(beat.prompt);
      if (interactPressed) openSequencer({ onSaved: () => completeBeat(beat) });
      return;
    }
    if (beat.kind === 'talk') {
      setPrompt(beat.prompt);
      if (interactPressed) runBeatDialogue(beat);
      return;
    }
    setPrompt(beat.prompt);
  }

  function day4DistrictObjectives() {
    const def = day4Mission(currentMissionId);
    const step = currentStep(run)?.objectiveId;
    const beat = day4Beat(currentMissionId, step);
    // Missions staged inside a venue: the street only offers the way back in.
    if (def?.venueId) {
      const venue = venueById(def.venueId);
      const door = nearestVenueDoor();
      if (mode === 'foot' && door && venue) {
        if (door.id === venue.id) {
          setPrompt(`Press E to go back into ${venue.name} · ${mission?.title || 'mission'}`);
          if (interactPressed) enterVenue(venue.id);
        } else {
          setPrompt(`${door.name} can wait · ${venue.name} is where the mission is`);
        }
        return;
      }
      ambientNpcTalk();
      return;
    }
    if (!beat) {
      ambientNpcTalk();
      return;
    }
    const market=isChapterFiveStreetMission(currentMissionId);
    const blockWalk=currentMissionId==='m5-01-block-walk';
    const endGate=step==='sl-close-market'||step==='sl-walk-block';
    if(market&&mode==='vehicle'&&playerSeatId!=='driver'){
      setPrompt('Take the driver’s seat to continue');
      if(Math.abs(vanState.speed)<1.5&&interactPressed){interactPressed=false;exitVehicle();}
      return;
    }
    const flatsDriver = currentMissionId === FLATS_INVITE_ID && mode === 'vehicle' && playerSeatId === 'driver';
    const flatsTarget = flatsDriver && flatsInvitePoint(step, sceneInfo, vanState, true);
    if (flatsTarget && isFlatsTerms(run) && withinRadius(vanState, flatsTarget, flatsTarget.radius)) {
      const stopped = Math.abs(vanState.speed) < 1.5;
      setPrompt(stopped ? 'Press E to radio Nia · choose your terms' : 'Stop at the marker to radio Nia');
      if (stopped && interactPressed) {
        interactPressed = false;
        void runBeatDialogue(beat);
      }
      return;
    }
    if (currentMissionId === FLATS_INVITE_ID && mode === 'vehicle' && playerSeatId !== 'driver') {
      const stopped = Math.abs(vanState.speed) < 1.5;
      setPrompt(stopped ? 'Press E to get out · this run needs a driver' : 'Take the driver’s seat to continue');
      if (stopped && interactPressed) { interactPressed = false; exitVehicle(); }
      return;
    }
    // Any street beat that asks for the van mounts it, not just the Flats run.
    if (beat.point === 'van' || beat.objectiveId === 'reach-flats') {
      if (mode === 'vehicle') {
        if(!market||(!seatEntry&&playerSeatId==='driver'))dispatch({ type: 'enter-vehicle' });
        return;
      }
      if (vanState && distance(player, vanState) <= 4.6) {
        const flats = currentMissionId === FLATS_INVITE_ID;
        setPrompt(flats ? beat.prompt : 'Press E to take the van');
        if (interactPressed) {
          const boarded = enterVehicle();
          if ((boarded || !flats)&&!market) {
            dispatch({ type: 'enter-vehicle' });
            if (beat.tutorial) hud.showTutorial(beat.tutorial, 7);
          }
        }
      } else {
        setPrompt(beat.away);
      }
      return;
    }
    syncPlayerToVan();
    const target = sceneInfo?.triggers?.[beat.point];
    if (!target) return;
    if (mode === 'vehicle') {
      const arrived = withinRadius(vanState, target, target.radius);
      if(market){
        if(endGate){
          setPrompt('Park safely and walk to the market gate · B / Y to exit');
          return;
        }
        if(!arrived){setPrompt(`${beat.prompt} · ${Math.round(distance(vanState,target))} m`);return;}
        if(Math.abs(vanState.speed)>=1.5){setPrompt('Stop at the market marker');return;}
        if(step==='sl-vendor-terms'||step==='sl-hear-block'){
          setPrompt(blockWalk?'Press E to hear Nia’s vendor pitch and choose the block terms':'Press E to hear Marisol’s permit and choose the market terms');
          if(interactPressed){interactPressed=false;void runBeatDialogue(beat);}
          return;
        }
        completeBeat(beat);return;
      }
      setPrompt(arrived ? null : `${beat.prompt} · ${Math.round(distance(vanState, target))} m`);
      if (!arrived) return;
      if (beat.lines && beat.branch && !beatDialogueShown.has(beat.objectiveId)) {
        beatDialogueShown.add(beat.objectiveId);
        runBeatDialogue(beat);
        return;
      }
      completeBeat(beat);
      return;
    }
    if(market&&endGate&&mode==='foot'){
      const near=withinRadius(player,target,target.radius);
      setPrompt(near?(blockWalk?'Press E to finish the Block Walk at the market gate':'Press E to close the Night Market gate'):`Walk to the market gate · ${Math.round(distance(player,target))} m`);
      if(near&&interactPressed){interactPressed=false;completeBeat(beat);}
      return;
    }
    if (vanState && distance(player, vanState) <= 4.6) {
      setPrompt('Press E to get back in the van');
      if (interactPressed) enterVehicle();
    } else {
      setPrompt('Get back in the van to finish the run');
    }
  }

  // -------------------------------------------------------------- mission ---

  function dispatch(event) {
    if (!run || completed) return { ok: false };
    const result = dispatchMissionEvent(run, { ...event, elapsed: missionElapsed, at: Date.now() });
    if (!result.ok) {
      if (event.type !== 'arrive-pickup' && event.type !== 'arrive-delivery') {
        console.info('[TGG World] mission event rejected:', result.reason);
      }
      return result;
    }
    run = result.run;
    hud.setMission(mission, run);
    placeRings();
    if (event.type === 'choose') {
      const option = day4Choice(currentMissionId, event.choiceId);
      const updated = callbacks.onMissionDecision?.({
        missionId: currentMissionId,
        choiceId: event.choiceId,
        effects: option?.effects || {},
      });
      if (updated) {
        save = updated;
        hud.setSave(save);
      }
      if (option?.effects?.note) hud.showToast(option.effects.note, 4.2);
      syncPhone();
    }
    (result.dialogue || []).forEach((entry) => {
      if (entry.type === 'objective') {
        hud.showToast(`Objective: ${entry.label}`, 3.4);
        audio.blip(740, 0.09, 'triangle', 0.1);
      }
    });
    if (result.complete) finishMission(result.rewards);
    if (currentMissionId === FLATS_INVITE_ID && event.type !== 'choose') {
      drawMap();
      syncPhone();
    }
    return result;
  }

  function finishMission(rewards, settledReceipt = null) {
    // Capture this before the callback records the clear: a replay is still a
    // completion, but the rewards were paid the first time round.
    const alreadyPaid = settledReceipt ? settledReceipt.already : Boolean(save?.progress?.missionsCompleted?.includes(currentMissionId));
    completed = true;
    hud.setPrompt(null);
    audio.success();
    const updated = settledReceipt ? settledReceipt.save : callbacks.onMissionComplete?.({
      missionId: currentMissionId,
      rewards,
      run,
      choiceId: run.choiceId,
    });
    if (updated) {
      save = updated;
      hud.setSave(save);
    }
    // Keep the authored outcome as a short, non-modal gameplay notification.
    // The phone and persisted mission ledger still carry the full progression.
    const lines = {
      'm1-01-deadline-gate-9': 'Studio 808 unlocked',
      'm1-02-the-room': 'Session saved as a master',
      'm1-03-play-it-for-the-city': 'The Neon Room unlocked',
    };
    let outcome = lines[currentMissionId] || '';
    if (isDay4Mission(currentMissionId)) outcome = day4Completion(currentMissionId, run.choiceId, save)?.rows?.[0] || outcome;
    if (currentMissionId === FREIGHT_MISSION_ID) outcome = freightCompletion()?.rows?.[0] || outcome;
    if (currentMissionId === MAYA_INTRO_MISSION_ID || currentMissionId === MAYA_TAKE_MISSION_ID) outcome = mayaCompletion(currentMissionId, save)?.rows?.[0] || outcome;
    if (isChapterNineMission(currentMissionId)) outcome = chapterNineCompletion(currentMissionId, save)?.rows?.[0] || outcome;
    if (isChapterEightMission(currentMissionId)) outcome = chapterEightCompletion(currentMissionId, save)?.rows?.[0] || outcome;
    const next = nextStoryMission(save, MISSIONS);
    const payout = alreadyPaid ? 'Replay · rewards already recorded' : `+$${Math.round(rewards?.cash || 0)} · +${rewards?.xp || 0} XP · +${rewards?.reputation || 0} rep`;
    hud.showToast([`Mission passed: ${mission?.title || 'Objective complete'}`, payout, outcome, next ? `Phone → Missions: ${next.title}` : 'Keep exploring'].filter(Boolean).join(' · '), 7);
    syncPhone();
  }

  /** Release the completed run on the next frame, after its event handler has
   * returned. Never rebuild the scene, move the player or car, or play an
   * outro. The completed save already holds the next story checkpoint. */
  function resumeCompletedMission() {
    if (!completed) return;
    completed = false;
    producerSide=null;
    run = null;
    currentMissionId = null;
    mission = FREE_ROAM_MISSION;
    missionElapsed = 0;
    holdProgress = 0;
    hud.hideComplete?.();
    hud.setMission(mission, null);
    hud.setTimer(0, PAR_SECONDS);
    setPrompt(null);
    placeRings();
    audio.setScore?.(scoreForScene(), { intensity: 0.35 });
    drawMap();
    syncPhone();
  }

  // ---------------------------------------------------------------- input ---

  function key(event, down) {
    const code = event.key;
    if (down && code === 'F9' && !event.repeat && !event.defaultPrevented &&
        !event.ctrlKey && !event.metaKey && !event.altKey && !isTyping(event.target) &&
        !sparring && !crewMeetPanel && !radioDialog && !cultureOpen() && !furnitureBuild && !streetballPanel &&
        !wardrobePanel && !cinematicPlayer?.active && !photoMode && !hud.phoneOpen && !hud.dialogueOpen &&
        !hud.state.completeOpen && !sequencerOpen && !studioConsoleOpen && !recordingOpen && !stadiumDirector &&
        (hud.paused || !isMenuSurfaceOpen())) {
      if (event.shiftKey) debugCollision();
      else callbacks.onPlaytest?.();
      event.preventDefault();
      return;
    }
    if (recorder?.active && (!down || (!event.defaultPrevented && !document.hidden &&
        !hud.paused && !hud.phoneOpen && !isMenuSurfaceOpen() && !photoMode && !cinematicPlayer?.active &&
        !crewMeetPanel && !radioDialog && !cultureOpen() && !furnitureBuild && !streetballPanel &&
        !wardrobePanel && !sequencerOpen && !studioConsoleOpen && !recordingOpen && !stadiumDirector))) {
      recorder.key(event, down, mode);
    }
    if(down&&!event.repeat&&!event.defaultPrevented&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!isTyping(event.target)&&
       ['[',']'].includes(code)&&tuneHomeTv(code==='['?-1:1)){event.preventDefault();return;}
    const desk = sceneInfo?.roomMixer && (sceneInfo.console || sceneInfo.venue?.activity);
    if (down && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && desk && mode==='foot' &&
        !hud.dialogueOpen && !hud.paused && !hud.phoneOpen && !studioConsoleOpen && !recordingOpen && !cinematicPlayer?.active &&
        !photoMode && !isTyping(event.target) && distance(player,desk)<=desk.radius) {
      const change={ j:['gainDb',-1],k:['gainDb',1],u:['lowDb',-1],i:['lowDb',1],n:['highDb',-1],m:['highDb',1] }[code.toLowerCase()];
      if (Array.isArray(change)) { sceneInfo.roomMixer.adjust(...change); event.preventDefault(); return; }
    }
    // Release held controls even when an overlay consumes key events.
    if (!down) {
      keys.delete(code.toLowerCase());
      if (['e', 'f'].includes(code.toLowerCase())) { keyInteractHeld = false; interactHeld = false; }
    }
    if (passengerRail && !['escape','esc','p','tab'].includes(code.toLowerCase())) {
      if (down && !event.repeat && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.altKey &&
          !hud.paused && !hud.phoneOpen && ['e','b'].includes(code.toLowerCase())) {
        event.preventDefault();
        passengerRail.ride=requestRailExit(passengerRail.ride);
      }
      return;
    }
    if (sparring) {
      if (!down || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (code === 'Escape' || code === 'Esc') {
        event.preventDefault?.(); closeSparring(); return;
      }
      const action = BOXING_ACTIONS.find(move => move.key === code.toLowerCase());
      if (action) { event.preventDefault?.(); sparring.game.press(action.id); }
      return;
    }
    if(radioDialog){
      if(down&&['Escape','Esc'].includes(code)){event.preventDefault();radioDialog.close?.();}
      return;
    }
    if (cultureOpen()) {
      if (down && !event.defaultPrevented && ['Escape', 'Esc'].includes(code)) {
        event.preventDefault();
        closeCulture();
      }
      return;
    }
    if (furnitureBuild || streetballPanel || wardrobePanel || crewMeetPanel || (down && isTyping(event.target))) return;
    if (cinematicPlayer?.active) {
      if (down && ['Escape', 'Esc', 'Enter', ' ', 'Spacebar'].includes(code)) {
        event.preventDefault?.();
        cinematicPlayer.skip();
      }
      return;
    }
    if (photoMode) return;
    if(expressRuntime&&!['escape','esc'].includes(code.toLowerCase())){
      if(down&&!event.defaultPrevented&&!hud.paused&&!hud.phoneOpen&&['b','e','f'].includes(code.toLowerCase())){
        if(!event.repeat)expressRuntime.ride=requestExpressStop(expressRuntime.ride);
        event.preventDefault();
      }
      return;
    }
    if(down&&!event.repeat&&!event.defaultPrevented&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&
       !hud.paused&&!hud.phoneOpen&&code.toLowerCase()==='h'&&mode==='foot'&&atExpressBoardingCurb()){
      expressBoardPressed=true;
      event.preventDefault();
      return;
    }
    if (down && !event.repeat && !event.defaultPrevented && !hud.paused && !hud.phoneOpen &&
        code.toLowerCase() === 'g' && mode === 'foot' && localBus && !localBus.read().role) {
      localBusOperatorPressed = true;
    }
    if (down && !event.defaultPrevented && !hud.paused && !hud.phoneOpen &&
        localBus?.read().role && ['b','e','f'].includes(code.toLowerCase())) {
      if (!event.repeat) localBus.requestStop();
      event.preventDefault();
      return;
    }
    if(down&&!event.repeat&&!event.defaultPrevented&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&
       code.toLowerCase()==='r'&&!hud.phoneOpen&&(mode==='vehicle'||nearestRadioSpeaker('range'))&&showWorldRadio()){
      event.preventDefault();return;
    }
    if(down&&code.toLowerCase()==='h'&&!event.repeat&&(sceneInfo?.localTraffic||traffic)&&mode==='vehicle'&&
       playerSeatId==='driver'&&!seatEntry&&!seatExit&&!hud.paused&&!hud.phoneOpen&&!hud.dialogueOpen){
      if(elapsed-chesterHornAt>=1.1){
        chesterHornAt=elapsed;arcadeKeyHorn=true;
        chesterHornPending=true;audio.cue?.('horn',{gain:.42});
      }
      event.preventDefault();return;
    }
    if (down && !event.repeat && !event.defaultPrevented && code.toLowerCase()==='b' && !event.ctrlKey && !event.altKey && !event.metaKey) {
      if(!cabinLocked()&&requestRoomBuild()){event.preventDefault();return;}
    }
    if (down && (code === 'y' || code === 'Y')) {
      event.preventDefault?.();
      callbacks.onPhotoMode?.();
      return;
    }
    if (hud.phoneOpen) {
      if (down && (code === 'Escape' || code === 'Esc' || code === 'p' || code === 'P')) {
        hud.togglePhone(false);
        event.preventDefault();
      }
      return;
    }
    if (down && (code === 'Escape' || code === 'Esc')) {
      if (hud.dialogueOpen || sequencerOpen || hud.state.completeOpen) return;
      hud.setPaused(!hud.paused);
      event.preventDefault();
      return;
    }
    if (down && (code === 'c' || code === 'C' || code === 'v' || code === 'V') && mode === 'vehicle') {
      cycleVehicleCamera();
      event.preventDefault();
      return;
    }
    if (down && (code === 'p' || code === 'P' || code === 'Tab')) {
      if (sequencerOpen || hud.dialogueOpen || hud.state.completeOpen) return;
      keys.clear();
      keyInteractHeld = false;
      interactHeld = false;
      interactPressed = false;
      hud.togglePhone();
      event.preventDefault();
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(code)) event.preventDefault();
    if (code === 'e' || code === 'E' || code === 'f' || code === 'F') {
      // One deliberate press per plaza purchase, not the OS key-repeat rate.
      if (event.repeat && sceneInfo?.uptownPlaza && mode==='foot' &&
          UPTOWN_PLAZA.some(point=>distance(player,point)<=point.radius)) return;
      if (down && ((!furnitureSeat && !kitchenActive() && !roadsideFoodContext()) || !keyInteractHeld)) interactPressed = true;
      keyInteractHeld = down;
      return;
    }
    if (down) keys.add(code.toLowerCase());
    else keys.delete(code.toLowerCase());
  }

  function pointerDown(event) {
    if (event.button !== 0) return;
    dragging = true;
    lastPointer = { x: event.clientX, y: event.clientY };
    engine.renderer.domElement.setPointerCapture?.(event.pointerId);
  }
  function pointerMove(event) {
    if (!dragging) return;
    const dx = event.clientX - lastPointer.x;
    const dy = event.clientY - lastPointer.y;
    if(expressRuntime){
      lastPointer = { x:event.clientX, y:event.clientY };
      expressRuntime.ride={...expressRuntime.ride,look:Math.max(-1.45,Math.min(1.45,expressRuntime.ride.look+dx*.006))};
      return;
    }
    if (localBus?.read().role) {
      lastPointer = { x:event.clientX, y:event.clientY };
      localBusLook = Math.max(-1.45,Math.min(1.45,localBusLook+dx*.006));
      return;
    }
    lastPointer = { x: event.clientX, y: event.clientY };
    orbitYaw -= dx * 0.005 * (save?.settings?.lookSensitivity ?? 1);
    orbitPitch = Math.min(0.85, Math.max(-0.12, orbitPitch + dy * 0.003));
  }
  function pointerUp(event) {
    dragging = false;
    engine.renderer.domElement.releasePointerCapture?.(event.pointerId);
  }
  function wheel(event) {
    event.preventDefault();
    cameraDistance = Math.min(11, Math.max(2.6, cameraDistance + event.deltaY * 0.004));
  }

  const unlockOnInput = (event) => {
    if(!event.isTrusted || event.repeat || event.altKey || event.ctrlKey || event.metaKey)return;
    if(event.type!=='keydown'&&!event.target?.closest?.('.w-game'))return;
    audio.unlock();
  };
  for(const event of ['pointerup','touchend','click','keydown']){
    listen(window,event,unlockOnInput,{capture:true,passive:true});
  }
  listen(window, 'keydown', (event) => key(event, true));
  listen(window, 'keyup', (event) => key(event, false));
  listen(window, 'blur', () => {
    vehiclePadExit.cancel();
    recorder?.releaseKeyboard();
    recorder?.pad([]);
    keys.clear();
    keyInteractHeld = false;
    interactHeld = false;
  });
  listen(engine.renderer.domElement, 'pointerdown', pointerDown);
  listen(engine.renderer.domElement, 'pointermove', pointerMove);
  listen(engine.renderer.domElement, 'pointerup', pointerUp);
  listen(engine.renderer.domElement, 'pointercancel', pointerUp);
  listen(engine.renderer.domElement, 'wheel', wheel, { passive: false });

  function inputVector(delta = 0) {
    let x = 0;
    let y = 0;
    if (hud.phoneOpen) return { x, y };
    if (keys.has('w') || keys.has('arrowup')) y += 1;
    if (keys.has('s') || keys.has('arrowdown')) y -= 1;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    const touch = hud.touchState;
    const touchVehicle = mode === 'vehicle' && (!!touch?.active || touch?.y < 0) && !x && !y;
    const touchWalk = mode === 'foot' && !!touch?.active && !x && !y;
    if (touch && (touch.x || touch.y)) {
      x += touch.x;
      // Stick up is negative; forward is positive.
      y += -touch.y;
    }
    const controller = liveController;
    const pad = livePad || gameplayPad(null);
    x += pad.x;
    y += pad.y;
    if (mode === 'vehicle' && (pad.accelerate || pad.brake)) {
      y += pad.accelerate;
      if (vanState.speed <= 0.5 && !pad.accelerate) y -= pad.brake;
    }
    if (delta > 0) {
      orbitYaw -= pad.lookX * delta * 1.8;
      orbitPitch = Math.min(0.85, Math.max(-0.12, orbitPitch + pad.lookY * delta * 1.2));
    }
    const touchInteract = !!hud.touchState.interact;
    if (hud.consumeTouchAction?.() ?? (touchInteract && !touchInteractLatch)) interactPressed = true;
    const padAct = mode === 'foot' ? pad.act : pad.interact;
    if (gamepadXActFrame || (padAct && !padInteractLatch)) interactPressed = true;
    touchInteractLatch = touchInteract;
    // Latch X even when it has no driving action, so holding it through an
    // exit never re-enters the car. A retains the existing in-car ACT behavior.
    padInteractLatch = pad.act;
    interactHeld = keyInteractHeld || touchInteract || padAct;
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    return { x, y, pad, controller, touchWalk: touchWalk && !pad.x && !pad.y,
      touchVehicle: touchVehicle && !pad.x && !pad.y && !pad.accelerate && !pad.brake };
  }

  // ------------------------------------------------------------- movement ---

  function cameraHeading() {
    return (mode === 'vehicle' ? vanState.heading : footYaw) + orbitYaw;
  }

  /**
   * Walking through an exterior door.
   *
   * The contract lives in `door-exits.js`; every interior that opens onto a
   * street declares its own line, target scene and standing spot. A mission
   * scene keeps its scripted E ring, so a run cannot be abandoned by brushing a
   * doorway, and a venue round trip leaves through the state-preserving path
   * that `enterVenue` set up.
   */
  function doorwayCrossed() {
    const exit = sceneInfo?.doorExit;
    if (!exit || mode !== 'foot') return false;
    if (currentMissionId) return false;
    if (!crossedDoorExit(exit, player, mode)) return false;
    leaveThroughDoor(exit);
    return true;
  }

  function leaveThroughDoor(exit) {
    if (exit.event === 'home-leave') {
      leaveHome();
      return;
    } else if (exit.event === 'venue-leave' && sceneInfo?.venue && outside) {
      // leaveVenue restores the street position, the parked car, the clock and
      // the mission elapsed time it captured on the way in.
      leaveVenue();
      return;
    }
    if (currentSceneId === 'scene-studio' && outside?.sceneId === exit.to) {
      const back = outside;
      outside = null;
      swapScene(exit.to, {player:exit.spawn, vanState:back.vanState, mode:'foot', orbitYaw:back.orbitYaw});
    } else loadScene(exit.to, null, { freeRoam: true, intro: false, spawn: exit.spawn });
    updateCamera(1 / 60, true);
    hud.showTutorial(exit.event === 'home-leave' && awaitingStarterGarageDeparture(save)
      ? 'Main Street · your car is still in the family garage · go back through the front door'
      : exit.label || 'Out the door.', 7);
    engine.renderer.domElement.focus?.();
  }

  // Furniture sits use the current body's joint handles or authored sit role.
  // The physics capsule stays at its safe approach position. Nothing writes
  // a seated position into the save or relaxes the furniture's collision.
  function startFurnitureSeat(seat) {
    if (!playerMesh || furnitureSeat || mode !== 'foot') return false;
    livePickup.cancel();
    if((standOwnsFurnitureUse(seat)||isPrivateToiletSeat(seat))&&playerFigure?.identity==='casual-man-cc0'){
      // Capture the actual planted standing shoe orientation, rather than
      // sampling a mid-stride walk pose at the instant ACT is pressed.
      playerFigure.setRole('idle',{fade:0});
      playerFigure.mixer.update(0);
    }
    const procedural = playerMesh.userData?.rig;
    const pelvis = playerFigure ? boneFor(playerFigure.model, AUTHORED_GROUPS.hips) : null;
    const hips = procedural?.legs || [];
    const knees = procedural?.knees || [];
    if (!pelvis && (hips.length !== 2 || knees.length !== 2)) return false;
    playerMesh.updateMatrixWorld(true);
    const standingHipY = pelvis
      ? pelvis.getWorldPosition(new THREE.Vector3()).y - playerMesh.position.y
      : hips[0].position.y;
    if (!Number.isFinite(standingHipY) || standingHipY <= 0) return false;
    if(isPrivateToiletSeat(seat)&&!privateBathroom.begin(seat,sceneInfo))return false;
    furnitureSeat = beginFurnitureSeat(seat, player);
    if(currentSceneId==='scene-family-home'&&seat.id.startsWith('bought:'))familyFurnitureAttentionUntil=elapsed+2.4;
    seatedChoices={done:new Set(),actions:[],after:-Infinity};
    // Capture the arms too: the seated pose rests forearms on the thighs, and
    // standing must put the hanging arms back, not leave them folded.
    const armJoints = [...(procedural?.arms || []), ...(procedural?.elbows || [])];
    furnitureRig = { mesh: playerMesh, pelvis, hips, knees, standingHipY,
      rotations: [...hips,...knees,...armJoints].map(joint => [joint,joint.quaternion.clone()]),
      loveseatFit:createLoveseatFit({figure:playerFigure,root:playerMesh,seat,floorY:player.y||0,privateToilet:isPrivateToiletSeat(seat)}) };
    if(kitchenRun?.phase==='sit'&&!kitchenRun.fast&&isChesterDiningChair(seat)){
      const model=sceneInfo?.root.getObjectByName(seat.id);
      if(model?.userData.mealMovable)furnitureRig.cookingChair={model,rest:model.position.clone(),slide:0};
    }
    player.speed = 0;
    if (seat.kind === 'sleep') {
      if (playerFigure) {
        playerFigure.setRole('idle', { fade: 0 });
        playerFigure.mixer.update(0);
      }
      // Fit the approved body once at the supported bed end pose. Then the
      // same reversible furniture blend moves it from the safe floor origin.
      playerMesh.rotation.set(-Math.PI / 2, seat.heading, 0, 'YXZ');
      fitSleepingRig(seat);
      playerMesh.position.set(player.x, player.y || 0, player.z);
      playerMesh.rotation.set(0, player.heading, 0, 'XYZ');
    } else if (playerFigure) playerFigure.setRole('sit', { fade: SEAT_DURATION });
    return true;
  }

  function approachFamilyBreakfast(kind='breakfast') {
    if (!footState.grounded || furnitureSeat || furnitureApproach || !onChesterLot()) return false;
    if(kind==='supper'&&!familySupperStatus(save,{day:cityDay}).ok)return false;
    const dining = sceneInfo.furnitureSeats.filter(seat=>isChesterDiningChair(seat)&&freePlayerSeat(seat));
    const colliders = solidColliders();
    const immediate = availableFurnitureSeat(dining,player,colliders);
    if(immediate&&startFurnitureSeat(immediate)) {
      pendingFamilyMeal=kind==='breakfast';
      if(kind==='supper')familySupper={scene:sceneInfo,seat:immediate.id,day:cityDay,stage:'sitting'};
      return true;
    }
    const seat=nearestFurnitureApproach(dining,player,colliders,{radius:1.55});
    // The same walking and collision solver arbitrates the selected chair.
    if(!seat)return false;
    furnitureApproach={scene:sceneInfo,seat,remaining:2.8,meal:kind,day:cityDay};
    return true;
  }

  function finishSeatedFamilySupper(method) {
    const supper=familySupper;
    familySupper=null; // failed storage can be retried as a fresh seated meal
    if(!supper||supper.scene!==sceneInfo||supper.day!==cityDay||
        furnitureSeat?.phase!=='seated'||furnitureSeat.seat.id!==supper.seat)return;
    const result=callbacks.onFinishFamilySupper?.({day:cityDay,completed:true,seated:true,method});
    if(result?.ok&&result.save)save=result.save;
    hud.showToast(result?.ok?(result.homecoming?'Homecoming supper · good to be home.':'Family meal finished.')
      :result?.reason||'The family meal was not saved.',3.8);
  }

  function clearFurnitureSeat() {
    seatedTvRemote.release();tvCaptionVoice.stop();
    familyMeal.stop();
    familySupper=null;
    pendingFamilyMeal=false;
    pendingRestaurantMeal=null;
    if (!furnitureSeat) return;
    if(isPrivateToiletSeat(furnitureSeat.seat))privateBathroom.cancelSeat();
    if(furnitureRig?.cookingChair)furnitureRig.cookingChair.model.position.copy(furnitureRig.cookingChair.rest);
    if (furnitureSeat.seat.kind === 'sleep') {
      homeDetails.restoreDuvet();
      releaseSleepingRig();
    }
    if (furnitureRig?.mesh === playerMesh && playerMesh) {
      furnitureRig.loveseatFit?.restore();
      for (const [joint,rotation] of furnitureRig.rotations) joint.quaternion.copy(rotation);
      const origin = furnitureSeat.origin;
      playerMesh.position.set(origin.x, origin.y, origin.z);
      playerMesh.rotation.set(0, origin.heading, 0, 'XYZ');
      if (playerFigure) {
        playerFigure.setRole('idle', { fade: 0 });
        playerFigure.mixer.update(0);
      }
    }
    furnitureSeat = null;
    seatedChoices=null;
    furnitureRig = null;
  }

  function nextSeatedAction(){
    if(!seatedChoices||furnitureSeat?.phase!=='seated'||furnitureSeat.seat.kind==='sleep')return null;
    // Read reach from Jordan's seated body, not the standing capsule.
    // Objective completion is independent of the once-per-day meal reward.
    const seat = furnitureSeat.seat;
    if(standOwnsFurnitureUse(seat)||isPrivateToiletSeat(seat))return null;
    const plan=readCrewHangout(save);
    const local=chesterCrewHangoutSpec(plan?.kind);
    if(local&&seat.id===local.seatId){
      const gap=crewGuest&&crewGuest.localArrived ? distance(seat,crewGuest.mesh.position):Infinity;
      if(plan.stage==='met'&&!currentMissionId&&gap<=3.6)
        return {kind:'crew-chester',id:plan.id,label:'Catch up with '+crewGuest.data.name,gap};
      return null;
    }
    const spot=sceneInfo?.diningSpot;
    if(spot?.seat.id===seat.id){
      const plan=readCrewHangout(save);
      const gap=crewGuest ? distance(seat,crewGuest.mesh.position) : Infinity;
      if(plan?.kind==='diner'&&plan.stage==='met'&&!currentMissionId&&crewGuest&&gap<=5)
        return {kind:'crew-diner',id:plan.id,label:'Catch up with '+crewGuest.data.name,gap};
      const status=restaurantMealStatus(save,spot.offerId,restaurantMealContext());
      return status.ok?{kind:'restaurant-meal',label:`Order the ${status.menu.label} ($${status.menu.price})`,spot}:null;
    }
    if (onChesterLot() && movingDayBreakfastPending() && !movingDayFamilyPending() && !seatedChoices.done.has('eat') &&
        canReachFamilyBreakfast(seat.x, familyLocalZ(seat.z))) {
      return {kind:'eat', label:'Eat something'};
    }
    if (onChesterLot() && !familySupper && isChesterDiningChair(seat) &&
        familySupperStatus(save,{day:cityDay}).ok)
      return {kind:'family-supper',label:'Eat the family meal'};
    // Only a real owned chair/table pair with an existing consumable makes
    // an affordance. Never route Apartment 2B through Chester's free meal.
    if(!seatedChoices.done.has('apartment-meal')&&decorateHomeUnit(true)==='2b'){
      const held=readChesterFridge(save,'2b')[0]||readChesterGroceries(save)[0];
      if(held&&readActivities(save).stats?.hunger!==100){
        const setting=apartmentDiningServing(seat,sceneInfo?.playerFurnitureByUnit?.['2b']?.room,solidColliders());
        if(setting)return {kind:'apartment-meal',label:'Eat '+held.name,itemId:held.id,...setting};
      }
    }
    if(onChesterLot()&&isFamilyTvRemoteSeat(seat)){
      if(seatedTvRemote.held)return {kind:'tv-remote-power',label:familyTv?'Switch off the TV':'Switch on the TV'};
      if(seatedTvRemote.active)return {kind:'tv-remote-wait',label:'Wait for the remote'};
      return {kind:'tv-remote-grab',label:'Grab the TV remote'};
    }
    if(elapsed>=seatedChoices.after){
      const unit=decorateHomeUnit(true);
      if(!unit)return null;
      const home=onChesterLot();
      const apartment=currentSceneId==='scene-apartments';
      const shift=(unit===FAMILY_YARD_UNIT||unit===FAMILY_BUILD_UNIT)?sceneInfo.familyPlotOffsetZ??0:0;
      seatedChoices.actions=seatedFurnitureActions({
        seat:shift?{...seat,z:seat.z-shift}:seat,
        room:sceneInfo?.playerFurnitureByUnit?.[unit]?.room||{unit,items:[]},
        colliders:shift?solidColliders().map(box=>({...box,minZ:box.minZ-shift,maxZ:box.maxZ-shift})):solidColliders(),
        authored:shift?sceneInfo.seatedFixtures.map(row=>({...row,z:row.z-shift})):sceneInfo?.seatedFixtures,
        people:npcs.map(npc=>({id:npc.data.id,name:npc.data.name,visible:npc.mesh.visible,
          x:npc.mesh.position.x,z:npc.mesh.position.z-shift})),
        permissions:{familyMeal:home&&save.world?.entry?.stage==='family-home'&&!movingDayFamilyPending()&&readFamilyVisits(save).mealDay!==cityDay,
          notebook:save.world?.entry?.chapterOneKit===true,drink:true,gear:true,
          talk:home||apartment},
      });
      seatedChoices.after=elapsed+.20;
    }
    return seatedChoices.actions.find(choice=>!seatedChoices.done.has(choice.kind))||null;
  }

  function setSeatedPrompt(){
    const choice=nextSeatedAction(),seat=furnitureSeat;
    if(isPrivateToiletSeat(seat.seat)){
      const use=privateBathroom.snapshot().use;
      setPrompt(seat.phase==='standing-up'?'Standing up…':seat.phase==='sitting-down'?'Sitting down…':use?.ready?'Press E to stand and flush · move to stand':'Using toilet… · move to cancel');return;
    }
    setPrompt(familyMeal.active?`${familyMeal.label} · move to stand`:seat.phase==='standing-up'?'Standing up…':seat.phase==='sitting-down'?'Sitting down…'
      :seat.seat.kind==='sleep'?'Press E to get out of bed · move to get up'
      :choice?'Press E to '+(choice.kind==='notebook'?'write in your studio notebook':choice.label.toLowerCase())+' · move to stand'
      :'Press E to stand up · move to stand');
  }

  function performSeatedAction(choice){
    if(choice.kind==='tv-remote-grab'){
      if(!seatedTvRemote.begin({root:sceneInfo?.root,actor:playerMesh,figure:playerFigure?.model,seat:furnitureSeat?.seat,reduced:reduceItemMotion()}))hud.showToast('Remote reach unavailable; stand and use the TV switch.',3);
      return;
    }
    if(choice.kind==='tv-remote-wait')return;
    if(choice.kind==='tv-remote-power'){powerSeatedTv();return;}
    if(choice.kind==='crew-chester'){
      applyCrewAction('chesterDone',{id:choice.id},{gap:choice.gap,onFoot:mode==='foot',
        diningSeat:furnitureSeat?.phase==='seated',seatId:furnitureSeat?.seat.id});
      return;
    }
    if(choice.kind==='family-supper'){
      familySupper={scene:sceneInfo,seat:furnitureSeat.seat.id,day:cityDay,stage:'sitting'};
      return;
    }
    if(choice.kind==='crew-diner'){
      const guest=crewGuest?.data;
      if(applyCrewAction('dinerDone',{id:choice.id},{gap:choice.gap,diningSeat:true})&&guest&&guest.id!=='dante-story')
        presentConversation({npcId:guest.id,speaker:guest.name,line:'Good to catch up. Let’s do it again.'});
      return;
    }
    if(choice.kind==='restaurant-meal'){settleSeatedRestaurantMeal(choice.spot);return;}
    if(choice.kind==='apartment-meal'){
      const result=callbacks.onEatApartmentGrocery?.(choice.itemId);
      if(result?.ok){
        save=result.save;
        seatedChoices.done.add(choice.kind);
        familyMeal.start({actor:playerMesh,authored:playerFigure?.model,root:sceneInfo?.root,seat:furnitureSeat.seat,
          serving:choice.serving,label:'Eating at the dining table',reduced:reduceItemMotion()});
      }
      if(result?.line||result?.reason)hud.showToast(result.line||result.reason,3.8);
      return;
    }
    seatedChoices?.done.add(choice.kind);
    if(choice.kind==='eat'||choice.kind==='talk'){
      if(choice.kind==='eat'&&isChesterDiningChair(furnitureSeat?.seat)&&readFamilyVisits(save).mealDay!==cityDay)pendingFamilyMeal=true;
      const action=choice.kind==='eat'?'breakfast':(onChesterLot()?'family-talk:':'neighbor:')+choice.npcId;
      callbacks.onHomeAction?.(action,{save,sceneId:onChesterLot()?'scene-family-home':currentSceneId,day:cityDay,hour:cityHour});
      return;
    }
    const physical=(choice.kind==='drink'||choice.kind==='gear'&&choice.use?.kind==='listen')&&choice.use;
    const result=physical?callbacks.onBuiltObjectUse?.(choice.use)
      :callbacks.onSeatedActivity?.(choice.kind==='gear'?'studio':choice.kind);
    if(result?.ok&&result.save){
      save=result.save;
      if(physical)noteBuiltObjectUse(sceneInfo,choice.use,{power:result.power,now:elapsed});
      else if(choice.kind==='gear'){
        audio.blip(262,.13,'triangle',.08);
        audio.blip(392,.19,'sine',.04);
        if(choice.use)noteBuiltObjectUse(sceneInfo,choice.use,{now:elapsed});
      }
    }
    if(result?.message)hud.showToast(result.message,3.2);
  }

  function applyHomeBodyCare(kind,place){
    const result=callbacks.onHomeBodyCare?.({kind,place,day:cityDay,hour:cityHour,completed:true});
    if(!result?.ok||!result.save){
      if(result?.reason)hud.showToast(result.reason,3);
      return;
    }
    save=result.save;
    const nap=result.napClock;
    if(kind==='sleep'&&place==='chester-family-home'&&nap?.day===cityDay&&nap.hour>cityHour&&nap.hour<24){
      cityHour=nap.hour;
      lightingAccumulator=0;
      engine.applyHour?.(cityHour);
      syncStreetLife();
      syncChartCover();
      refreshWeather({announce:true});
    }
    if(result.message)hud.showToast(result.message,3);
  }

  function updateFurnitureSeat(delta, input, mealDelta=delta) {
    if (!furnitureSeat) return false;
    if (furnitureRig?.mesh !== playerMesh) { clearFurnitureSeat(); return false; }
    const moving=Math.hypot(input.x,input.y)>.20;
    familyMeal.restorePose();seatedTvRemote.restorePose();
    if(moving){familyMeal.stop();familySupper=null;pendingFamilyMeal=false;pendingRestaurantMeal=null;}
    if(furnitureSeat.phase!=='standing-up'&&(moving||interactPressed&&!familyMeal.active)){
      const choice=interactPressed&&!moving?nextSeatedAction():null;
      if(choice)performSeatedAction(choice);
      else if(moving||furnitureSeat.phase==='seated'){
        furnitureSeat=requestFurnitureStand(furnitureSeat);
        if(playerFigure)playerFigure.setRole('idle',{fade:SEAT_DURATION});
      }
    }
    interactPressed=false;
    const next = advanceFurnitureSeat(furnitureSeat,delta,reducedMotion);
    if (!next) {
      if(isPrivateToiletSeat(furnitureSeat.seat))privateBathroom.finishStanding(sceneInfo,{low:engine.settings.mobile===true||engine.profile==='mobile-low',reduced:reduceItemMotion()});
      clearFurnitureSeat();
      const build=pendingBuildFromSeat;
      pendingBuildFromSeat=null;
      if(build&&decorateHomeUnit()===build)openRoomBuild(build);
      return true;
    }
    furnitureSeat = next;
    if(isPrivateToiletSeat(next.seat))privateBathroom.tickSeat(next,mealDelta,{reduced:reduceItemMotion()});
    const {pelvis,hips,knees,standingHipY} = furnitureRig;
    const pose = furnitureSeatPose(next,standingHipY,furnitureRig.loveseatFit?.hipClearance??.08);
    if(pendingRestaurantMeal&&next.phase==='seated'){
      const spot=pendingRestaurantMeal;
      pendingRestaurantMeal=null;
      settleSeatedRestaurantMeal(spot);
    }
    if(pendingFamilyMeal&&next.phase==='seated'){
      pendingFamilyMeal=false;
      familyMeal.start({actor:playerMesh,authored:playerFigure?.model,root:sceneInfo?.root,seat:next.seat,reduced:reduceItemMotion()});
    }
    if(familySupper?.stage==='sitting'&&next.phase==='seated'){
      const allowed=familySupper.scene===sceneInfo&&familySupper.seat===next.seat.id&&familySupper.day===cityDay;
      if(!allowed)familySupper=null;
      else if(reduceItemMotion())finishSeatedFamilySupper('reduced-motion');
      else if(familyMeal.start({actor:playerMesh,authored:playerFigure?.model,root:sceneInfo?.root,seat:next.seat,
        drink:true,label:'Eating at the family table'}))familySupper.stage='eating';
      else {familySupper=null;hud.showToast('The meal could not start. Try the chair again.',3.1);}
    }
    if (next.seat.kind === 'sleep' && sleepingRig?.mesh === playerMesh) {
      homeDetails.fitDuvet(sceneInfo?.root,next.seat.id,next.amount,{standing:next.phase==='standing-up',reduced:reduceItemMotion()});
      if(next.phase==='seated'&&!furnitureRig.restApplied){
        furnitureRig.restSeconds=(furnitureRig.restSeconds||0)+Math.max(0,Math.min(.25,mealDelta));
        if(furnitureRig.restSeconds>=(reduceItemMotion()?1.1:5.5)){
          furnitureRig.restApplied=true;
          const place=next.seat.id==='chester-bed-rest'?'chester-family-home':next.seat.id==='2b-bed-rest'?'apartment-2b':null;
          if(place)applyHomeBodyCare('sleep',place);
        }
      }
      const { origin } = next;
      playerMesh.position.set(origin.x, origin.y, origin.z).lerp(sleepingRig.start, pose.weight);
      playerMesh.rotation.set(-Math.PI / 2 * pose.weight, pose.heading, 0, 'YXZ');
      player.speed = 0;
      return true;
    }
    const stagedChair=furnitureRig?.cookingChair;
    let chairSlide=0;
    if(stagedChair){
      if(next.phase==='sitting-down'){
        chairSlide=cookingChairSlide(next.amount);
        stagedChair.slide=chairSlide;
        stagedChair.model.position.copy(stagedChair.rest);
        stagedChair.model.position.x-=Math.sin(next.seat.heading)*chairSlide;
        stagedChair.model.position.z-=Math.cos(next.seat.heading)*chairSlide;
      }else{
        // Reset once so the later meal controller can independently tuck it.
        stagedChair.model.position.copy(stagedChair.rest);
        furnitureRig.cookingChair=null;
      }
    }
    const pull=.07*familyMeal.pull-chairSlide*pose.weight+(furnitureRig.loveseatFit?.forwardOffset??0)*pose.weight;
    playerMesh.position.set(pose.x+Math.sin(pose.heading)*pull,next.origin.y,pose.z+Math.cos(pose.heading)*pull);
    playerMesh.rotation.set(0,pose.heading,0);
    if (playerFigure && pelvis) {
      furnitureRig.loveseatFit?.restore();
      playerFigure.mixer.update(delta);
      playerMesh.updateMatrixWorld(true);
      playerMesh.position.y += pose.pelvisY - pelvis.getWorldPosition(new THREE.Vector3()).y;
      furnitureRig.loveseatFit?.apply(pose);
    } else {
      // One pose owns every joint: hips/knees fold to the seat and the arms
      // settle toward the thighs by the same weight, instead of bent legs
      // under a still-standing torso with arms hanging through the cushion.
      animateAvatar(playerMesh, { speed: 0, time: elapsed, delta, pose: 'sit', poseWeight: pose.weight });
      playerMesh.position.y = pose.pelvisY-standingHipY;
      updateStudioFace(playerMesh,{time:elapsed,expression:playerAvatar?.faceExpression,talking:false});
    }
    if(next.phase==='seated'&&isFamilyTvRemoteSeat(next.seat)&&seatedTvRemote.active){
      seatedTvRemote.update(mealDelta,playerMesh);
      if(seatedTvRemote.snapshot().phase==='unreachable')hud.showToast('Remote is out of reach; stand and use the TV switch.',3);
    }else if(seatedTvRemote.active)seatedTvRemote.release();
    familyMeal.update(mealDelta,playerMesh,reduceItemMotion());
    if(familySupper?.stage==='eating'&&!familyMeal.active){
      if(familyMeal.snapshot()?.finished)finishSeatedFamilySupper('table');
      else familySupper=null;
    }
    player.speed = 0;
    return true;
  }

  function trafficObstacleBoxes({ includeRival = true } = {}) {
    const main=sceneInfo?.localTraffic?.obstacleBoxes() || traffic?.obstacleBoxes?.() || [];
    const bypass=sceneInfo?.updatedStreetRoads?.obstacles() || [];
    const rival=includeRival?chesterRivalBox(chesterRace):null;
    const bus=localBus?chesterBusBody(localBus.read()):null;
    return bypass.length||rival||bus ? [...main,...bypass,...(rival?[rival]:[]),...(bus?[bus]:[])] : main;
  }

  function updateFoot(delta, mealDelta=delta) {
    updateDoors(delta);
    const input = inputVector(delta);
    if(kitchenActive()&&(!!interactPressed||Math.hypot(input.x,input.y)>.20)){
      interactPressed=false;
      stopKitchenCooking('Moved away');
    }
    kitchenReach.restore();
    if (liveDialogue && (Math.hypot(input.x,input.y)>.12 || interactPressed)) {
      // Acknowledge the conversation first. The same ACT/E press must not
      // also run a nearby interaction once the subtitle is dismissed.
      interactPressed = false;
      endLiveDialogue();
    }
    if (livePickup.active) {
      if (Math.abs(input.x) + Math.abs(input.y) > .20 || reduceItemMotion()) livePickup.cancel();
      else livePickup.restorePose();
    }
    if (updateFurnitureSeat(delta,input,mealDelta)) {
      advanceKitchenCooking(mealDelta,null);
      return;
    }
    if (furnitureApproach&&(interactPressed||Math.abs(input.x)+Math.abs(input.y)>.20||
        !footState.grounded||furnitureApproach.scene!==sceneInfo)){
      furnitureApproach=null;
      interactPressed=false;
    }
    // A teleport (spawn, interior door, vehicle exit) moves `player` without the
    // solver seeing it. Re-seat the capsule instead of walking it back.
    if (Math.hypot(footState.x - player.x, footState.z - player.z) > 0.9) {
      footState = { x: player.x, y: player.y || 0, z: player.z, vy: 0, grounded: true };
    }
    // A/D steer the foot yaw; W/S drive along the heading built from it. The
    // walk vector is never written back into the yaw, so a lateral key turns
    // at a steady rate instead of snapping 90° per frame, and holding W with
    // the camera orbited walks a straight line instead of a circle.
    if (input.x && !input.touchWalk) {
      const turned = footYaw - input.x * FOOT_TURN_RATE * delta;
      // Bounded yaw keeps a long session numerically honest without a snap.
      footYaw = Math.atan2(Math.sin(turned), Math.cos(turned));
    }
    const gaitStart = { x: player.x, z: player.z };
    const heading = cameraHeading();
    // On foot, the touchscreen stick moves sideways as well as forward.
    // Keep the viewing heading independent so moving around a jamb does not
    // rotate the destination out from under a held stick. Driving is unchanged.
    const vector = touchWalkVector(input.touchWalk ? input.x : 0, input.y, heading);
    let moveX = vector.x, moveZ = vector.z;
    const kitchenMovement=kitchenWalkingInput(delta);
    if(kitchenMovement){moveX=kitchenMovement.x;moveZ=kitchenMovement.z;}
    if(furnitureApproach){
      const travel=furnitureApproach,seat=travel.seat;
      const dx=seat.approachX-player.x,dz=seat.approachZ-player.z;
      const gap=Math.hypot(dx,dz);
      travel.remaining-=delta;
      if(gap<=.13){
        furnitureApproach=null;
        const checked=freePlayerSeat(seat)&&availableFurnitureSeat([seat],player,solidColliders());
        if(checked&&startFurnitureSeat(checked)){
          pendingFamilyMeal=travel.meal==='breakfast';
          if(travel.meal==='supper')familySupper={scene:sceneInfo,seat:checked.id,day:travel.day,stage:'sitting'};
          pendingRestaurantMeal=travel.restaurantOrder??null;
          return;
        }
      }else if(travel.remaining<=0)furnitureApproach=null;
      else{
        // Drive the same capsule/surfaces/collision solver as keyboard input.
        // Do not write the target into the player's position or change camera yaw.
        const magnitude=Math.min(.43,gap/Math.max(.001,delta*3.5));
        moveX=dx/gap*magnitude;moveZ=dz/gap*magnitude;
        const goal=Math.atan2(moveX,moveZ);
        const turn=Math.atan2(Math.sin(goal-player.heading),Math.cos(goal-player.heading));
        player.heading+=turn*Math.min(1,delta*9);
        touchFootFacing=true;
      }
    }
    const length = Math.hypot(moveX, moveZ);
    if (input.touchWalk && length > 0.05) {
      touchFootFacing = true;
      player.heading = Math.atan2(moveX, moveZ);
    } else if (!input.touchWalk && (input.x || input.y)) {
      touchFootFacing = false;
      player.heading = heading;
    } else if (!touchFootFacing) {
      player.heading = heading;
    }
    const sprint = keys.has('shift') || input.pad?.sprint ? 1.65 : 1;
    const courtFitness = currentMissionId ? null : streetballCarryover(save);
    const maxSpeed = 3.5 * sprint * (courtFitness?.agilityMultiplier ?? 1) *
      (sprint > 1 ? (courtFitness?.staminaMultiplier ?? 1) *
        (!currentMissionId?1+masteryPerk(save,'fitness')*.008:1) : 1);
    const moving = length > 0.05;
    // Analog sticks can approach furniture and doorways at a walking crawl.
    // Keyboard forward/back retains full speed, including while turning.
    const keyboardWalking = keys.has('w') || keys.has('s') || keys.has('arrowup') || keys.has('arrowdown');
    player.speed = moving ? maxSpeed * (keyboardWalking ? 1 : length) : 0;
    const trafficBoxes = trafficObstacleBoxes();
    if (moving) {
      moveX /= length;
      moveZ /= length;
      const attempted = { x: player.x + moveX * player.speed * delta, z: player.z + moveZ * player.speed * delta };
      const blockedByCar = trafficBoxes.some(
        (box) =>
          attempted.x >= box.minX - PLAYER_RADIUS &&
          attempted.x <= box.maxX + PLAYER_RADIUS &&
          attempted.z >= box.minZ - PLAYER_RADIUS &&
          attempted.z <= box.maxZ + PLAYER_RADIUS,
      );
      if (blockedByCar && !touchingCar) {
        trafficHits += 1;
        if (elapsed - lastTrafficHit > 2.5) {
          lastTrafficHit = elapsed;
          hud.showToast('You walked into traffic — step back onto the kerb.', 2.6);
        }
      }
      touchingCar = blockedByCar;
    } else {
      touchingCar = false;
    }

    // Keep the capsule and visible player together even when a door or a car
    // pushes a stationary player. A boundary clamp also belongs to both states.
    const solids = solidColliders({pedestrian:true});
    const tick = stepFoot(
      footState,
      { dirX: moveX, dirZ: moveZ, speed: player.speed },
      {
        colliders: trafficBoxes.length ? [...solids, ...trafficBoxes] : solids,
        surfaces: footSurfaces,
        floorY: 0,
      },
      delta,
    );
    const bounds = sceneInfo.bounds;
    if (bounds && moving) {
      tick.x = Math.min(Math.max(tick.x, bounds.minX), bounds.maxX);
      tick.z = Math.min(Math.max(tick.z, bounds.minZ), bounds.maxZ);
    }
    player.x = tick.x;
    player.y = tick.y;
    player.z = tick.z;
    footState = tick;
    footLastTick = tick;
    // A declared doorway is the edge of the scene, not scenery: step through it
    // and the place it leads to loads, so nothing is played in an empty shell.
    if(onChesterLot() && crossedActionOpening({x:gaitStart.x,z:familyLocalZ(gaitStart.z)},{x:player.x,z:familyLocalZ(player.z)})){
      if(save.world?.entry?.stage==='family-home'&&!awaitingStarterGarageDeparture(save)) {
        callbacks.onHomeAction?.('leave',{save,sceneId:'scene-family-home'});
      }
      const position=worldPosition();
      if(position)callbacks.onHomeAction?.('porch-walk-checkpoint',{save,sceneId:'scene-family-home',position});
      if (!currentMissionId) activateActionOpening(position);
    }
    if (doorwayCrossed()) return;
    playerMesh.position.set(player.x, player.y || 0, player.z);
    playerMesh.rotation.y = player.heading;
    const gaitSpeed = footAnimationSpeed(gaitStart, player, delta, player.speed, footLastTick?.depenetrated);
    if(gaitSpeed>0&&tick.grounded){
      const room=onChesterLot()?homeRoomAt(player.x,familyLocalZ(player.z))?.id:null;
      const surface=groundAt(footSurfaces,player.x,player.z,{feetY:player.y||0})?.surface;
      const paved=!room&&radioRoads.some(r=>Math.abs(player.x-r.x)<=r.w/2+.08&&Math.abs(player.z-r.z)<=r.d/2+.08);
      foley.step({delta,distance:gaitSpeed*delta,speed:gaitSpeed,grounded:true,
        surface:room?(tick.surface||surface):paved?'asphalt':(tick.surface||surface||'grass'),region:room});
    }else foley.step({delta,distance:0,speed:0,grounded:tick.grounded});
    if (playerFigure) {
      // Change the signed rate, not the mesh or its phase, when walking
      // backward. Short collision stalls should not keep restarting a clip.
      const gait = footStride(playerFootStride, {
        speed:gaitSpeed, along:gaitSpeed > 0 ? longitudinalTravel(gaitStart, player, player.heading) : 0, dt:delta,
      });
      playerFootStride = gait;
      if (gait.role !== playerFigure.role) playerFigure.setRole(gait.role, { fade: 0.22 });
      playerFigure.action?.setEffectiveTimeScale(gait.rate);
      playerFigure.mixer.update(delta);
    } else {
      animateAvatar(playerMesh, { speed: gaitSpeed, time: breathing, delta, talking: false });
      updateStudioFace(playerMesh, {
        time: elapsed,
        expression: playerAvatar?.faceExpression,
        talking: false,
      });
    }
    if (livePickup.active) livePickup.update(delta,playerMesh);
    const runningWater=homeDetails.snapshot().water;
    if(runningWater?.entered&&runningWater.id.startsWith('chester-')&&tick.grounded&&gaitSpeed<.02)
      privateWashPose.apply(playerMesh,playerFigure?.model,runningWater.wetElapsed,{reduced:reduceItemMotion()});
    advanceKitchenCooking(mealDelta,kitchenMovement);
  }

  function updateVehicle(delta) {
    // Vehicle mode without its mesh (an entry that raced a scene load) must
    // never dereference null every frame: recover to foot mode instead.
    if (!vanMesh) {
      vehiclePadExit.cancel();
      mode = 'foot';
      standPlayer();
      return;
    }
    // Doors keep working from the driver's seat: the garage gate has to open
    // for the car, not only for a walker.
    updateDoors(delta);
    // The seated body is parented to the van, but its mixer still needs the
    // same delta as the street body or the pose freezes on the first frame.
    if (playerFigure) {
      if (playerFigure.role !== 'sit') playerFigure.setRole('sit', { fade: 0.18 });
      playerFigure.mixer.update(delta);
    } else if (playerMesh) {
      updateStudioFace(playerMesh, {
        time: elapsed,
        expression: playerAvatar?.faceExpression,
        talking: false,
      });
    }
    const fromX = vanState.x;
    const fromZ = vanState.z;
    const input = inputVector(delta);
    const handbrake = keys.has(' ') || hud.touchState.brake || keys.has('space') || input.pad?.handbrake;
    collisionCooldown = Math.max(0, collisionCooldown - delta);
    const config = currentVehicleConfig();
    const garage = garageVehicles(save);
    const activeVehicle = freightLoan?null:(garage.find((entry) => entry.id === activeVehicleType)
      || garage.find((entry) => entry.id === activeVehicleId(save)));
    const fuel = activeVehicle ? Number(activeVehicle.fuel) : config.garageDefaults.fuel;
    const condition = activeVehicle ? Number(activeVehicle.condition) : config.garageDefaults.condition;
    const dry = fuel <= 0;
    const wrecked = condition <= 0;
    // A damaged vehicle limps; a wrecked one barely moves. An empty tank cuts
    // the engine entirely, so fuel and condition are real gameplay state.
    let wornSpec = wrecked
      ? { ...config.tuning, maxSpeed: 6, acceleration: 3 }
      : condition < 30
        ? { ...config.tuning, maxSpeed: 18, acceleration: 8.5 }
        : i77VortexTouringSpec(config.tuning,activeVehicle,{sceneId:currentSceneId,position:vanState});
    if ((dry || wrecked) && !driveWarningShown) {
      driveWarningShown = true;
      hud.showToast(
        dry ? `Out of fuel — the ${config.shortName} will not start. Call it in from the phone.` : `The ${config.shortName} is wrecked. Repair it before driving.`,
        3.2,
      );
    } else if (!dry && !wrecked) {
      driveWarningShown = false;
    }
    // The door slide owns the body; driving input waits until the driver is
    // actually in the seat, and an exit slide coasts to a stop under the brake.
    const canDrive = mode === 'vehicle' && playerSeatId === 'driver'
      && !dry && !wrecked && !seatEntry && !seatExit;
    const autoStop=vehiclePadExit.stopping;
    const ready = canDrive && !autoStop && condition>=30 && activeVehicle?.id===activeVehicleType &&
      activeVehicleType===activeVehicleId(save) && activeVehicle?.proTune && proDriveIsFree() && sceneInfo?.connectedChester;
    if (ready) {
      const tune=normalizeProTune(config.id,activeVehicle.proTune);
      const tank=stepProNitrous(proTanks.get(config.id),tune.nitrous,{dt:delta,
        held:!hud.phoneOpen&&!hud.paused&&(keys.has('shift')||keys.has('n')||hud.touchState.proBoost),
        throttle:input.y,speed:vanState.speed,brake:handbrake||input.pad?.brake>.2});
      if(tank)proTanks.set(config.id,tank);
      wornSpec=applyProDrive(wornSpec,config.id,tune,vanState.speed,tank?.boosting===true);
      livePro={tank,telemetry:gearboxTelemetry(config.id,tune,vanState.speed,wornSpec.maxSpeed)};
    } else livePro=null;
    showProNitrousFx(vanMesh,livePro?.tank,elapsed,engine.settings.reducedMotion);
    hud.setProNitrous?.(!!livePro?.tank && !autoStop && !hud.phoneOpen && !hud.paused);
    const exactVehicleBefore=vanState;
    const arcadeAllowed=!currentMissionId&&!readRide(save).active&&!darkDaysDrive&&
      !awaitingStarterGarageDeparture(save)&&!save.world?.sideHustles?.active&&!chesterRace;
    const chesterStart=chesterRaceStartCandidate();
    arcadeFreeRoam=canDrive&&!autoStop&&arcadeAllowed;
    if(arcadeRecover&&elapsed>=arcadeRecoverAt){
      arcadeRecoverAt=elapsed+3;
      if(arcadeWallet({kind:'refund',id:arcadeRecover})?.ok)arcadeRecover=null;
    }
    const padX=Boolean(input.controller?.buttons?.[PAD.X]?.pressed);
    const hornEdge=canDrive&&!autoStop&&!chesterStart&&padX&&!menuGamepadButtonHeld(input.controller,PAD.X)&&!arcadeWasPadX&&elapsed-chesterHornAt>=.5;
    arcadeWasPadX=padX;
    const raceWasActive=arcadeRace.active;
    const result=arcadeRace.before({scene:currentSceneId,vehicle:vanState,cash:save.profile.cash,
      blocked:!arcadeFreeRoam||!!arcadeRecover||!!chesterStart,delta,
      accelerate:input.pad?.accelerate||0,brake:input.pad?.brake||0,horn:hornEdge||arcadeKeyHorn});
    arcadeKeyHorn=false;
    if(!raceWasActive&&arcadeRace.active&&save.settings?.trafficLaws!==false)arcadePursuit.addHeat(1);
    if(hornEdge){
      chesterHornAt=elapsed;
      if(!result.consumedHorn){chesterHornPending=true;audio.cue?.('horn',{gain:.42});}
    }
    let activeSpec=result.boost&&!livePro?.tank?.boosting?{...wornSpec,acceleration:wornSpec.acceleration*1.28,maxSpeed:wornSpec.maxSpeed*1.10}:wornSpec;
    const driveInput = {
      throttle: canDrive && !autoStop && !result.hold ? input.y : 0,
      // Screen-left steering is +heading in a camera looking down +z.
      steer: seatExit ? 0 : i77TouchLaneSteer(-input.x, {
        vehicle: vanState, lanes: EXIT65_LANES[0],
        touch: canDrive && !autoStop && !result.hold && input.touchVehicle && input.y >= 0,
        braking: handbrake, sceneId: currentSceneId,
      }),
      brake: seatExit || autoStop || handbrake || result.hold ? 1 : vanState.speed > 0.5 ? input.pad?.brake || 0 : 0,
    };
    const trafficBoxes = trafficObstacleBoxes();
    // Interior leaves are real walls to a car (a shut carriage door stops it).
    // Only the vehicle's own doors are excluded: resolving those would shove
    // the body sideways the moment it spawns.
    const worldSolids=solidColliders({ doors: true, ownVehicle: false, vehicleClearance: config.dimensions.height });
    const solids=[...worldSolids,...trafficBoxes,...arcadePursuit.obstacleBoxes()];
    const footprint = {
      radius: config.collision.halfWidth ?? config.collision.radius,
      halfLength: config.collision.halfLength ?? 1.3,
    };
    // Ordinary driver only. Keep protected arcade, pro-tune and scripted routes unchanged.
    activeSpec=groundedDriveSpeedProfile(activeSpec,{
      sceneId:currentSceneId,vehicle:vanState,vehicleId:activeVehicleType,driveInput,footprint,
      keyboardForward:keys.has('w')||keys.has('arrowup'),shift:keys.has('shift'),
      eligible:canDrive&&arcadeAllowed&&!pendingWorldMission&&!autoStop&&!ready&&!result.boost&&!result.hold&&
        condition>=30&&!hud.phoneOpen&&!hud.paused&&!handbrake,
      obstacles:(typeof traffic?.obstacleBoxes==='function'||typeof sceneInfo?.localTraffic?.obstacleBoxes==='function')&&Array.isArray(sceneInfo?.colliders)?solids:null,
    });
    // Keep each collision sample inside half the car's width even when the
    // renderer supplies a long frame at highway speed.
    const travel = (Math.abs(vanState.speed) + activeSpec.acceleration * delta) * delta;
    const substeps = Math.max(1, Math.ceil(travel / footprint.radius), Math.ceil(delta / 0.05));
    let resolved = vanState;
    let impact = 0;
    // Apply career braking to the already tuned arcade vehicle spec. Using
    // wornSpec here would discard the nitro acceleration and speed bonus.
    const brakeForce=masteryBrakeForce(save,activeSpec.brakeForce,{
      driving:canDrive,free:!currentMissionId&&darkDaysDrive?.status!=='running',handbrake,
      hasJob:!!save?.world?.sideHustles?.active||!!save?.world?.tggRide?.active,
      brake:driveInput.brake,throttle:driveInput.throttle,speed:vanState.speed,
    });
    const driveSpec=brakeForce!==activeSpec.brakeForce?{...activeSpec,brakeForce}:activeSpec;
    for (let i = 0; i < substeps; i += 1) {
      const next = stepVehicle(resolved, driveInput, delta / substeps, driveSpec);
      resolved = resolveVehicleFootprint(next, solids, footprint);
      impact = Math.max(impact, resolved.impact);
    }
    // A hard hit at speed is real damage, not just a stop. Rate-limit it so one
    // wall scrape cannot shred the whole body in a single second.
    if (impact >= 4 && collisionCooldown <= 0) {
      collisionCooldown = 1.4;
      // A hit taken while carrying a passenger is the passenger's problem too.
      if (readRide(save).active) transportRideCollisions += 1;
      const updated = freightLoan?null:callbacks.onImpact?.({ vehicleId: activeVehicleId(save), impact });
      if (updated) {
        save = updated;
        hud.setSave(save);
      }
    }
    if(darkDaysDrive?.status==='running' && impact>.05) darkDaysHits++;
    const bounded = clampToBounds(resolved, sceneInfo.bounds);
    if (sceneInfo.blockPartyVignettes) streetActionReactions.observeDriving(canDrive ? {
      before:vanState, after:bounded, delta, impact, braking:!!handbrake, steering:driveInput.steer,
    } : {});
    const rushRide = save?.world?.cityRush?.active && canDrive ? readRide(save).active : null;
    rushDrivingCombo.update({rideId:rushRide?.phase === 'dropoff' ? rushRide.request.id : null,
      before:vanState,after:bounded,delta,impact,brake:handbrake,steer:driveInput.steer,trafficGroup:currentSceneId,
      traffic:rushRide && Array.isArray(sceneInfo?.traffic)
        ? sceneInfo.traffic.filter(car=>car.collider).map(car=>({...car.collider,tag:`i77:${car.direction}:${car.mesh.uuid}`}))
        : trafficBoxes,footprint});
    vanDistance += Math.hypot(bounded.x - fromX, bounded.z - fromZ);
    vanState = bounded;
    const extraTraffic=currentSceneId==='scene-corridor'&&Array.isArray(sceneInfo.traffic)?
      sceneInfo.traffic.flatMap(car=>car.collider?[{...car.collider,tag:'i77:'+car.mesh?.uuid}]:[]):[];
    const chaseTraffic=[...trafficBoxes,...extraTraffic];
    arcadeRace.after({before:exactVehicleBefore,after:bounded,delta});
    const chase=arcadePursuit.update(delta,{vehicle:vanState,driving:canDrive,
      enabled:arcadeAllowed&&save.settings?.trafficLaws!==false,
      legalSpeed:currentSceneId==='scene-corridor'||currentSceneId===I85_SCENE||currentSceneId===SOUTHERN_I77?29:sceneInfo.connectedChester&&vanState.x>150?19:16.7,
      solids:worldSolids,traffic:chaseTraffic});
    if(chase.contact){
      vanState=applyPursuitContact(vanState,chase.contact);
      arcadeSignal({label:'Pursuit bump',amount:.53});
    }else if(chase.event){
      arcadeSignal({label:chase.event==='started'?'Pursuit active':chase.event==='undertow'?'Lost them in The Undertow':'Pursuit ended',amount:.43});
    }
    arcadeStunts.update({scene:currentSceneId,before:exactVehicleBefore,after:bounded,delta,
      enabled:arcadeFreeRoam,impact,brake:handbrake,steer:driveInput.steer,traffic:chaseTraffic,footprint});
    const pull=arcadeRace.view(currentSceneId);
    arcadeView?.update(pull,arcadeStunts.view(),delta,{night:cityHour>=18.5||cityHour<6,
      vehicle:vanState,pursuit:chase,tunnelAlreadyMounted:!!darkDaysTunnel});
    if(!currentMissionId&&canDrive)arcadeReadout(pull,chase);
    else hud.setAdrenalineReadout?.(null);
    if (canDrive && currentSceneId === 'scene-corridor' && vanState.speed >= I77_TREND_MPS &&
        !save?.world?.socialReactions?.highwayPosted && elapsed - lastSpeedTrendAttempt >= 5) {
      lastSpeedTrendAttempt = elapsed;
      const result = callbacks.onI77Milestone?.({sceneId:currentSceneId,speed:vanState.speed,position:vanState,day:cityDay});
      if (result?.ok) save = result.save;
    }
    vanMesh.position.set(vanState.x, arcadeStunts.view().height, vanState.z);
    vanMesh.rotation.y = vanState.heading;
    // The grip points are children of the steering wheel, so they follow the
    // van heading and the wheel's steering rotation. Resolve them after the van
    // transform is written, before the arms are solved against them.
    vanMesh.updateMatrixWorld(true);
    let handTargets = null;
    const wheelGrips = vanMesh.userData.wheelGrips;
    if (wheelGrips?.left && wheelGrips?.right) {
      wheelGrips.left.getWorldPosition(gripTargetLeft);
      wheelGrips.right.getWorldPosition(gripTargetRight);
      handTargets = gripTargets;
    }
    let footAim = null;
    const pedalContacts = vanMesh.userData.pedalContacts;
    const pedals = vanMesh.userData.controls;
    const brakePad = pedalContacts?.brake || pedals?.brakePedal;
    const acceleratorPad = pedalContacts?.accelerator || pedals?.accelerator;
    if (brakePad && acceleratorPad) {
      brakePad.getWorldPosition(footTargetLeft);
      acceleratorPad.getWorldPosition(footTargetRight);
      footAim = footTargets;
    }

    // The driving layer runs after the mixer's seated sample and before the
    // next render. It turns the wheel, moves the feet, reaches for the wheel and
    // glances at the mirrors; animateVanControls owns the physical controls.
    // The door slide is shared with the paused path: a conversation can open
    // mid-entry, and the animation is the only thing that ends it.
    const seatTransition = advanceSeatTransition(delta);
    const entryBlend = seatTransition.entryBlend;
    if (seatTransition.finished) return;
    if (playerSeated && occupantFit) {
      const fitConfig = currentVehicleConfig().seatFit;
      occupantFit.applyPose({
        weight: 1,
        legWeight: entryBlend,
        footTargets: playerSeatId === 'driver' ? null : passengerFootTargetsFor(currentSeat(), fitConfig),
        handTargets: playerSeatId === 'driver' ? null : passengerHandTargetsFor(currentSeat(), fitConfig),
        kneePole: seatKneePole(fitConfig),
      });
    }
    if (playerSeated && playerMesh) {
      playerMesh.rotation.x = Number(currentVehicleConfig().seatFit?.bodyPitch) || 0;
    }
    // Animate the driver's feet and actual brake lamps during an Xbox stop,
    // even if the accelerator was still held when the exit request arrived.
    const brakeAmount = autoStop ? driveInput.brake : (handbrake ? 1 : 0);
    const presentedThrottle = autoStop ? 0 : input.y;
    driverInput.seated = playerSeated;
    driverInput.entering = !!seatEntry;
    driverInput.exiting = !!seatExit;
    driverInput.speed = vanState.speed;
    driverInput.throttle = Math.max(0, presentedThrottle);
    driverInput.brake = brakeAmount;
    driverInput.steer = vanState.steer / 0.6;
    driverInput.delta = delta;
    const driverState = driverMachine ? driverMachine.update(driverInput) : null;
    drivingAnimator?.update({
      steer: driverState ? driverState.weights.steer : vanState.steer / 0.6,
      throttle: driverState ? driverState.weights.throttle : Math.max(0, presentedThrottle),
      brake: driverState ? driverState.weights.brake : brakeAmount,
      speed: vanState.speed,
      time: elapsed,
      entry: entryBlend,
      driverState,
      handTargets,
      footTargets: footAim,
      kneePole: playerSeatId === 'driver' ? seatKneePole() : null,
      grip: 1,
    });
    if (playerSeatId === 'driver') {
      animateVanControls(vanMesh, {
        steer: vanState.steer / 0.6,
        throttle: Math.max(0, presentedThrottle),
        brake: brakeAmount,
        speed: vanState.speed,
        dt: delta,
      });
    }
    instrumentState.speed = vanState.speed;
    instrumentState.fuel = Number(activeVehicle?.fuel) || 0;
    instrumentState.brake = brakeAmount;
    // Suspension and cornering need the same inputs the wheels get, otherwise
    // the sedan spins its wheels but never rolls into a turn.
    instrumentState.steer = vanState.steer / 0.6;
    instrumentState.throttle = Math.max(0, presentedThrottle);
    instrumentState.dt = delta;
    instrumentState.direction = driverState?.direction || driveDirection({ speed: vanState.speed, throttle: presentedThrottle });
    instrumentState.engine = dry || wrecked ? 'stalled' : 'running';
    vanMesh?.userData?.updateInstruments?.(vanMesh, instrumentState);
    // One lighting update per frame for the active vehicle — driver, passenger
    // or standing beside it — so headlights, brake lamps, beam cone and road
    // pool keep running when the driver's seat is empty. `dynamicLights: 0`
    // (mobile-low) keeps the geometry beam and drops the per-fragment light.
    updateVehicleLighting(vanMesh, {
      dt: delta,
      brake: brakeAmount,
      speed: vanState.speed,
      engineOn: !(dry || wrecked),
      shadows: engine.settings.shadows,
      dynamicLights: engine.settings.dynamicLights,
      detail: engine.settings.detail,
    });
    audio.engineSpeed(vanState.speed, true);
    // The sound has no made-up boost event on unmodified stock cars.
    foley.turbo({delta,boosting:vanState.street?.boosting===true,
      throttle:driveInput.throttle,speed:vanState.speed,active:canDrive});
    // Bank the tank in 20 m steps instead of persisting every frame.
    if (vanDistance >= 20) {
      const meters = vanDistance;
      vanDistance = 0;
      const updated = freightLoan?null:callbacks.onVehicle?.({ vehicleId: activeVehicleId(save), meters });
      if (updated) {
        save = updated;
        hud.setSave(save);
      }
    }
  }

  // ------------------------------------------------------------ cinematics ---

  function scoreForScene() {
    if (currentSceneId === 'scene-corridor') return 'road';
    if (currentSceneId === 'scene-apartments' || currentSceneId === 'scene-family-home') return 'home';
    if (currentSceneId === 'scene-district' || currentSceneId === 'scene-neighborhood') return 'city';
    return currentMissionId ? 'mission' : 'explore';
  }

  /** Resolve a relative shot point from the player/car and its heading. */
  function cinematicWorldPoint(point) {
    if (!Array.isArray(point) || point.length !== 3) return [0, 0, 0];
    const base = mode === 'vehicle' ? { x: vanState.x, z: vanState.z, heading: vanState.heading || 0 } : player;
    const heading = Number(base.heading) || 0;
    return [
      base.x + point[0] * Math.cos(heading) + point[2] * Math.sin(heading),
      point[1],
      base.z - point[0] * Math.sin(heading) + point[2] * Math.cos(heading),
    ];
  }

  function cinematicActor(id) {
    if (!id) return null;
    if (id === 'player' || id === 'you') return { id: 'player', mesh: playerMesh, player: true, data: { name: 'You' } };
    return npcs.find((npc) => npc.data?.id === id || npc.data?.castId === id || npc.data?.name === id) || null;
  }

  // A walking frame is not a sleeping pose: align the actual authored limbs
  // with the bed and fit the skinned body's bounds, excluding the crowd proxy.
  // Run once per staged model, not once per rendered frame on Android.
  function releaseSleepingRig() {
    if (!sleepingRig) return;
    for (const [bone, rotation] of sleepingRig.rotations) bone.quaternion.copy(rotation);
    sleepingRig.mesh.updateMatrixWorld(true);
    sleepingRig = null;
  }

  function fitSleepingRig(bed = null) {
    if (!playerMesh || sleepingRig?.mesh === playerMesh) return;
    releaseSleepingRig();
    const model = playerFigure?.model || playerMesh;
    const bones = new Map();
    model.traverse(node => {
      if (node.isBone) bones.set(node.name.toLowerCase().replace(/^mixamorig[:_]?/, ''), node);
    });
    const rotations = new Map();
    const procedural = playerFigure ? null : proceduralBedRig(playerMesh);
    // The fallback has actual hip/knee pivot groups, even without skin bones.
    // Save and restore their previous pose just like the authored bones.
    if (procedural) {
      for (const joint of [...procedural.hips, ...procedural.knees]) {
        rotations.set(joint, joint.quaternion.clone());
        joint.rotation.x = 0;
      }
    }
    const find = names => names.map(name => bones.get(name.toLowerCase())).find(Boolean);
    const align = (names, childNames, direction) => {
      const bone = find(names), child = find(childNames);
      if (!bone || !child || !bone.parent) return;
      model.updateWorldMatrix(true, true);
      const origin = bone.getWorldPosition(new THREE.Vector3());
      const axis = child.getWorldPosition(new THREE.Vector3()).sub(origin);
      if (axis.lengthSq() < 1e-8) return;
      const delta = new THREE.Quaternion().setFromUnitVectors(axis.normalize(), direction.normalize());
      const world = bone.getWorldQuaternion(new THREE.Quaternion());
      const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
      rotations.set(bone, bone.quaternion.clone());
      bone.quaternion.copy(parent.invert().multiply(delta).multiply(world));
    };
    const footDirection = bed && bed.id!=='chester-bed-rest' ? -1 : 1;
    for (const [side, short, sign] of [['Left','L',-1], ['Right','R',1]]) {
      align([side+'UpLeg','UpperLeg'+short], [side+'Leg','LowerLeg'+short], new THREE.Vector3(sign*0.025,0,footDirection));
      align([side+'Leg','LowerLeg'+short], [side+'Foot','Foot'+short], new THREE.Vector3(0,0,footDirection));
      align([side+'Arm','UpperArm'+short], [side+'ForeArm','LowerArm'+short], new THREE.Vector3(sign*0.10,0,footDirection));
      align([side+'ForeArm','LowerArm'+short], [side+'Hand','Hand'+short], new THREE.Vector3(0,0,footDirection));
    }
    playerMesh.updateMatrixWorld(true);
    // Precise world bounds include the currently deformed skinned vertices.
    // The model is the high-detail child, never the whole LOD hierarchy.
    const bounds = new THREE.Box3().setFromObject(model, true);
    if (!bounds.isEmpty() && [bounds.min.x,bounds.min.y,bounds.min.z,bounds.max.x,bounds.max.z].every(Number.isFinite)) {
      const center = bounds.getCenter(new THREE.Vector3());
      playerMesh.position.x += (bed?.x ?? -6) - center.x;
      playerMesh.position.z += (bed?.z ?? -5.3) - center.z;
      playerMesh.position.y += (bed?.y ?? 0.79) - bounds.min.y;
      playerMesh.updateMatrixWorld(true);
    }
    sleepingRig = { mesh: playerMesh, rotations, procedural, start: playerMesh.position.clone() };
  }

  function stageCinematicActor(stage = {}) {
    if (!stage?.actor) return;
    if (stage.actor === 'player') {
      releaseSleepingRig();
      if (!cinematicRestore) cinematicRestore = { x: player.x, z: player.z, heading: player.heading };
      const x = Number(stage.x ?? player.x);
      const z = Number(stage.z ?? player.z);
      const heading = Number(stage.heading ?? player.heading);
      player = { ...player, x, z, heading, speed: 0 };
      footState = { x, y: player.y || 0, z, vy: 0, grounded: true };
      footYaw = heading;
      if (footState) footState = { ...footState, x, z };
      if (playerMesh) {
        playerMesh.position.set(x, Number(stage.y ?? (stage.pose === 'lie' ? 0.9 : 0)), z);
        // Yaw in world space, then pitch about the actor's local right axis.
        playerMesh.rotation.set(stage.pose === 'lie' ? -Math.PI / 2 : 0, heading, 0, 'YXZ');
        playerMesh.visible = stage.pose !== 'hide';
      }
      return;
    }
    const actor = cinematicActor(stage.actor);
    if (!actor?.mesh) return;
    if (stage.x != null || stage.z != null) {
      actor.mesh.position.set(Number(stage.x ?? actor.mesh.position.x), Number(stage.y ?? actor.mesh.position.y), Number(stage.z ?? actor.mesh.position.z));
    }
    if (stage.heading != null) actor.mesh.rotation.y = Number(stage.heading);
    if (stage.pose === 'hide') actor.mesh.visible = false;
  }

  function restoreCinematicActor() {
    releaseSleepingRig();
    if (!cinematicRestore) return;
    player = { ...player, x: cinematicRestore.x, z: cinematicRestore.z, heading: cinematicRestore.heading, speed: 0 };
    footYaw = cinematicRestore.heading;
    footState = { x: cinematicRestore.x, y: 0, z: cinematicRestore.z, vy: 0, grounded: true };
    if (playerMesh) {
      playerMesh.position.set(cinematicRestore.x, 0, cinematicRestore.z);
      playerMesh.rotation.set(0, cinematicRestore.heading, 0, 'YXZ');
      playerMesh.visible = true;
    }
    cinematicRestore = null;
    npcs.forEach((npc) => { if (npc.mesh) npc.mesh.visible = true; });
  }

  function setCinematicExpression({ actor, value } = {}) {
    const target = cinematicActor(actor);
    if (!target?.mesh || !value) return;
    cinematicExpressions.set(actor, value);
    setStudioExpression(target.mesh, value);
  }

  function applyCinematicGesture({ actor, kind, progress = 0 } = {}) {
    const target = cinematicActor(actor);
    const rig = target?.mesh?.userData?.rig;
    if (!rig?.arms?.[0]) return;
    const t = progress * Math.PI * 2;
    const left = rig.arms[0];
    const right = rig.arms[1] || left;
    if (kind === 'wave') {
      right.rotation.z = 0.85 + Math.sin(t * 2) * 0.42;
      right.rotation.x = -0.25 + Math.sin(t * 2) * 0.12;
      if (rig.headGroup) rig.headGroup.rotation.z = -0.05;
    } else if (kind === 'point') {
      right.rotation.z = 0.35;
      right.rotation.x = -1.05;
      if (rig.headGroup) rig.headGroup.rotation.y = -0.18;
    } else if (kind === 'hands') {
      left.rotation.x = -0.72 + Math.sin(t) * 0.08;
      right.rotation.x = -0.72 - Math.sin(t) * 0.08;
      left.rotation.z = -0.32;
      right.rotation.z = 0.32;
    } else if (kind === 'nod') {
      if (rig.headGroup) rig.headGroup.rotation.x = Math.sin(t * 2) * 0.14;
    } else if (kind === 'stretch') {
      const lift = 0.9 + Math.sin(t) * 0.55;
      left.rotation.z = lift;
      right.rotation.z = -lift;
      left.rotation.x = -0.3;
      right.rotation.x = -0.3;
    } else if (kind === 'hug') {
      left.rotation.x = -1.25;
      right.rotation.x = -1.25;
      left.rotation.z = -0.42;
      right.rotation.z = 0.42;
    }
  }

  function endLiveDialogue() {
    if (!liveDialogue) return;
    restoreDialoguePerformance();
    if (!liveDialogue.modal) hud.hideSubtitle?.({cinematicOnly:true});
    liveDialogue = null;
  }

  function liveFace(root) {
    if (!root) return {};
    let figure = null, head = null, jaw = null, shoulder = null;
    root.traverseVisible(node => {
      if (node.userData?.rig?.studio?.face) {
        figure ??= node;
        head ??= node.userData.rig.studio.headGroup;
      }
      if (!node.isBone) return;
      const name = (node.name || '').split(':').at(-1).toLowerCase();
      if (/^(?:mixamorig)?head$/.test(name)) head ??= node;
      if (/^(?:mixamorig)?(?:jaw|mandible)$/.test(name)) jaw ??= node;
      if (/^(?:mixamorig)?(?:leftshoulder|leftclavicle|leftupperarm|leftarm)$/.test(name)) shoulder ??= node;
    });
    return {figure,head,jaw,shoulder};
  }

  function restoreDialoguePerformance() {
    if(!liveDialogue) return;
    for(const {part,x,y,targetX,targetY} of liveDialogue.overrides){
      // An authored animation mixer may already have reclaimed this bone.
      if(Math.abs(part.rotation.x-targetX)<.00001&&Math.abs(part.rotation.y-targetY)<.00001){
        part.rotation.x=x;part.rotation.y=y;
      }
    }
    liveDialogue.overrides.length=0;
    for(const part of [liveDialogue.listener?.figure,liveDialogue.speaker?.figure])
      if(part)updateStudioFace(part,{time:breathing});
  }

  function startDialogueFrame(npc,{duration,modal=false,playerSpeaking=false,expression=''}={}) {
    if(mode!=='foot'||reduceItemMotion()||photoMode||cinematicPlayer?.active||
        !npc?.mesh.visible||distance(player,npc.mesh.position)>4.4||!playerMesh) {
      endLiveDialogue();
      return false;
    }
    const side=liveDialogue?.npc===npc?liveDialogue.side:1;
    endLiveDialogue();
    liveDialogue={npc,age:0,duration,side,kind:null,overrides:[],modal,playerSpeaking,expression,
      listener:liveFace(playerMesh),speaker:liveFace(npc.mesh)};
    return true;
  }

  function presentConversation({npcId, speaker, line, duration=4.4}={}) {
    if(typeof line!=='string'||!line.trim())return false;
    const npc=npcs.find(actor=>actor.data.id===npcId);
    const seconds=Math.min(7,Math.max(2.5,Number(duration)||4.4,line.trim().split(/\s+/).length*.26));
    const framed=startDialogueFrame(npc,{duration:seconds});
    hud.showSubtitle?.(speaker,line,seconds,{cinematic:framed});
    return true;
  }

  function presentScriptedDialogue(line) {
    if(!line){if(liveDialogue?.modal)endLiveDialogue();return false;}
    const playerSpeaking=!line.speakerId||/^(?:you|player)$/i.test(line.speaker||'');
    const npc=playerSpeaking ? liveDialogue?.modal&&liveDialogue.npc
      : npcs.find(actor=>actor.data.id===line.speakerId||actor.data.castId===line.speakerId);
    return startDialogueFrame(npc,{duration:Math.min(7,Math.max(3.2,String(line.line||'').split(/\s+/).length*.26)),
      modal:true,playerSpeaking,expression:line.expression||line.tone||''});
  }

  function dialogueEye(parts,root,seated) {
    if(parts.head && parts.head.parent){
      parts.head.getWorldPosition(liveDialogueHead);
      return {x:liveDialogueHead.x,y:liveDialogueHead.y+.045,z:liveDialogueHead.z};
    }
    return {x:root.position.x,y:root.position.y+(seated?.97:1.58),z:root.position.z};
  }

  function applyLiveDialogueCamera(delta) {
    const shot=liveDialogue;
    if(!shot||!playerMesh)return false;
    const speaker=dialogueEye(shot.speaker,shot.npc.mesh,false);
    const listener=dialogueEye(shot.listener,playerMesh,!!furnitureSeat);
    const view=liveDialogueShot({listener,speaker,colliders:[...solidColliders(),...(sceneInfo?.cameraBlockers||[])],
      side:shot.side,age:shot.age,portrait:engine.camera.aspect<.85,playerSpeaking:shot.playerSpeaking});
    shot.kind=view?.kind??null;
    if(!view)return false;
    shot.side=view.side;
    // Follow state keeps the actual lens position when returning to play.
    const dt=Math.max(0,Math.min(.08,delta||1/60));
    cinematicPosition.set(view.position.x,view.position.y,view.position.z);
    cinematicTarget.set(view.aim.x,view.aim.y,view.aim.z);
    cameraPosition.lerp(cinematicPosition,1-Math.exp(-dt*6.2));
    cameraTarget.lerp(cinematicTarget,1-Math.exp(-dt*8.1));
    applyCameraFov(view.fov);
    easeCameraFov(delta);
    engine.camera.position.copy(cameraPosition);
    engine.camera.lookAt(cameraTarget);
    playerMesh.visible=true;
    return true;
  }

  function animateLiveDialogue() {
    const shot=liveDialogue;
    if(!shot||!playerMesh)return;
    restoreDialoguePerformance();
    if(shot.listener.head&&!shot.listener.head.parent)shot.listener=liveFace(playerMesh);
    if(shot.speaker.figure&&!shot.speaker.figure.parent)shot.speaker=liveFace(shot.npc.mesh);
    const pose=(parts,root,target,speaking)=>{
      const age=shot.age;
      const beat=dialogueGestures({age,duration:shot.duration,speaking,reduced:reducedMotion,expression:shot.expression});
      const facing=Math.atan2(target.x-root.position.x,target.z-root.position.z)-root.rotation.y;
      const angle=Math.atan2(Math.sin(facing),Math.cos(facing));
      const ease=Math.min(1,age*5);
      const bodyTurn=root===playerMesh&&!furnitureSeat ? angle*.78*ease : 0;
      const turn=Math.min(.60,Math.max(-.60,angle-bodyTurn))*ease;
      const apply=(part,dx,dy)=>{
        if(!part)return;
        const {x,y}=part.rotation;
        part.rotation.x+=dx;part.rotation.y+=dy;
        shot.overrides.push({part,x,y,targetX:part.rotation.x,targetY:part.rotation.y});
      };
      if(bodyTurn) apply(root,0,bodyTurn);
      if(parts.figure) updateStudioFace(parts.figure,{time:age,talking:beat.lip,lookX:Math.sin(turn)*.55});
      else apply(parts.jaw,beat.jaw,0);
      apply(parts.head,beat.nod,turn);
      apply(parts.shoulder,beat.shoulder,0);
    };
    pose(shot.speaker,shot.npc.mesh,playerMesh.position,!shot.playerSpeaking);
    pose(shot.listener,playerMesh,shot.npc.mesh.position,shot.playerSpeaking);
  }

  function updateNextgenFocus() {
    if (save?.settings?.nextgenDepth !== true || !nextgenDesktop(engine.settings)) return;
    const inFocus = sceneInfo?.nextgenDressing || cinematicPlayer?.active || stadiumDirector;
    engine.setNextgenFocusDistance?.(inFocus ? engine.camera.position.distanceTo(cameraTarget) : null);
  }

  function applyCinematicCamera(delta) {
    if (!cinematicFrame) return;
    const frame = cinematicFrame;
    const snap = frame.key !== cinematicShotKey || reducedMotion;
    cinematicShotKey = frame.key;
    cinematicPosition.set(frame.pos[0], frame.pos[1], frame.pos[2]);
    cinematicTarget.set(frame.target[0], frame.target[1], frame.target[2]);
    if (snap) {
      cameraPosition.copy(cinematicPosition);
      cameraTarget.copy(cinematicTarget);
    } else {
      cameraPosition.lerp(cinematicPosition, Math.min(1, (delta || 1 / 60) * 6.5));
      cameraTarget.lerp(cinematicTarget, Math.min(1, (delta || 1 / 60) * 8.5));
    }
    applyCameraFov(frame.fov || 46);
    easeCameraFov(delta, snap);
    engine.camera.position.copy(cameraPosition);
    engine.camera.lookAt(cameraTarget);
    updateNextgenFocus();
    // A driver stays seated and hidden; on foot the player is in the frame.
    if (playerMesh) playerMesh.visible = mode !== 'vehicle';
    if (vanMesh?.userData?.cockpitHands) vanMesh.userData.cockpitHands.visible = false;
    if (frame.shake && !reducedMotion) {
      const beat = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      engine.camera.rotation.z += Math.sin(beat * 12.4) * frame.shake * 0.01;
    }
  }

  function applyPhotoCamera(delta) {
    if (!photoPose) return;
    const targetY = (player.y || 0) + 1.2;
    const pitch = photoPose.pitch;
    // Pull the camera in when the requested orbit is behind a wall. Without
    // this the first frame in a bedroom is the inside of the wall.
    let distance = photoPose.distance;
    if (sceneInfo?.root) {
      const origin = new THREE.Vector3(player.x, targetY, player.z);
      const direction = new THREE.Vector3(
        -Math.sin(photoPose.yaw) * Math.cos(pitch),
        Math.sin(pitch) + 0.08,
        -Math.cos(photoPose.yaw) * Math.cos(pitch),
      ).normalize();
      const ray = new THREE.Raycaster(origin, direction, 0.3, distance);
      const isPlayerPart = (object) => {
        for (let node = object; node; node = node.parent) if (node === playerMesh) return true;
        return false;
      };
      let hit = null;
      try {
        hit = ray.intersectObject(sceneInfo.root, true)
          .find((entry) => entry.object.visible && !isPlayerPart(entry.object));
      } catch (error) {
        // A malformed child in a city scene must not take photo mode down with
        // it; without a usable hit the requested orbit is used unchanged.
        console.warn('[TGG World] photo camera collision skipped', error?.message || error);
      }
      if (hit) distance = Math.max(0.4, Math.min(distance, hit.distance - 0.25));
    }
    const horizontal = Math.cos(pitch) * distance;
    const desired = new THREE.Vector3(
      player.x - Math.sin(photoPose.yaw) * horizontal,
      Math.max(0.3, Math.min(14, targetY + Math.sin(pitch) * distance + 0.6)),
      player.z - Math.cos(photoPose.yaw) * horizontal,
    );
    if (reducedMotion) {
      cameraPosition.copy(desired);
    } else {
      cameraPosition.lerp(desired, Math.min(1, (delta || 1 / 60) * 8));
    }
    cameraTarget.set(player.x, targetY, player.z);
    applyCameraFov(40);
    easeCameraFov(delta, true);
    engine.camera.position.copy(cameraPosition);
    engine.camera.lookAt(cameraTarget);
    updateNextgenFocus();
    if (playerMesh) playerMesh.visible = mode !== 'vehicle';
  }

  function ensureCinematicPlayer() {
    if (cinematicPlayer) return cinematicPlayer;
    cinematicPlayer = createCinematicPlayer({
      root: typeof document !== 'undefined' ? document.body : null,
      hud,
      audio,
      reducedMotion,
      onFrame(entry, local, progress, { reduced }) {
        if (currentSceneId === 'scene-family-home' && entry.stage?.pose === 'lie' && !entry.motion && playerMesh) {
          fitSleepingRig();
        }
        if (entry.motion === 'bed-exit' && currentSceneId === 'scene-family-home' && playerMesh) {
          // The procedural body has its own articulated sit/rise path. Keep
          // authored GLTF behavior unchanged until its real clip is accepted.
          if (!playerFigure) fitSleepingRig();
          const rig = sleepingRig?.mesh === playerMesh ? sleepingRig.procedural : null;
          const pose = rig
            ? proceduralBedExitPose(progress, rig, sleepingRig.start, reduced)
            : bedExitPose(progress, reduced);
          if (rig) {
            rig.hips.forEach(joint => { joint.rotation.x = pose.hip; });
            rig.knees.forEach(joint => { joint.rotation.x = pose.knee; });
          }
          // Presentation only: keep collision state and saved progress outside
          // the animated bed. Restore the ordinary player state at cinematic end.
          playerMesh.position.set(pose.x, pose.y, pose.z);
          playerMesh.rotation.set(pose.pitch, pose.heading, 0, 'YXZ');
        }
        // Two authoring shapes are accepted: `{ relative: { pos, target } }`
        // nested in the camera, and a flat `{ pos, target }` absolute shot.
        const relativeData = entry.relative || entry.camera?.relative || null;
        const source = relativeData || entry.camera;
        if (!source) return;
        const isRelative = Boolean(relativeData);
        const interpolate = entry.cameraEnd && !reduced ? progress : 1;
        const from = isRelative ? cinematicWorldPoint(source.pos) : source.pos;
        const to = entry.cameraEnd
          ? (isRelative ? cinematicWorldPoint(entry.cameraEnd.pos) : entry.cameraEnd.pos)
          : from;
        const pos = [
          from[0] + (to[0] - from[0]) * interpolate,
          from[1] + (to[1] - from[1]) * interpolate,
          from[2] + (to[2] - from[2]) * interpolate,
        ];
        const rawTarget = source.target || source.targetRelative;
        if (!rawTarget) return;
        const rawTargetEnd = entry.cameraEnd?.target || rawTarget;
        const targetFrom = isRelative ? cinematicWorldPoint(rawTarget) : rawTarget;
        const targetTo = entry.cameraEnd ? (isRelative ? cinematicWorldPoint(rawTargetEnd) : rawTargetEnd) : targetFrom;
        const target = [
          targetFrom[0] + (targetTo[0] - targetFrom[0]) * interpolate,
          targetFrom[1] + (targetTo[1] - targetFrom[1]) * interpolate,
          targetFrom[2] + (targetTo[2] - targetFrom[2]) * interpolate,
        ];
        const startFov = entry.camera?.fov || source.fov || entry.fov || 46;
        const endFov = Number.isFinite(entry.cameraEnd?.fov) ? entry.cameraEnd.fov : startFov;
        cinematicFrame = {
          pos,
          target,
          fov: startFov + (endFov - startFov) * interpolate,
          shake: reduced ? 0 : entry.shake || 0,
          key: `${cinematicPlayer?.current?.id || 'sequence'}:${cinematicPlayer?.shotIndex || 0}`,
        };
        cinematicSpeakerName = entry.line?.speaker || null;
      },
      onStage: stageCinematicActor,
      onCue: (cue) => audio.cue?.(cue.kind || 'blip', cue),
      onGesture: applyCinematicGesture,
      onExpression: setCinematicExpression,
      onEnd: () => {
        cinematicFrame = null;
        cinematicShotKey = null;
        cinematicSpeakerName = null;
        cinematicExpressions = new Map();
        restoreCinematicActor();
        if (cinematicTravelRestore) {
          vanState.x = cinematicTravelRestore.x;
          vanState.z = cinematicTravelRestore.z;
          vanState.heading = cinematicTravelRestore.heading;
          vanState.speed = cinematicTravelRestore.speed;
          if (vanMesh) {
            vanMesh.position.set(vanState.x, vanMesh.position.y, vanState.z);
            vanMesh.rotation.y = vanState.heading;
          }
          cinematicTravelRestore = null;
          cinematicTravelClock = 0;
        }
        audio.setScore?.(scoreForScene());
        const done = cinematicEndCallback;
        cinematicEndCallback = null;
        done?.();
      },
    });
    return cinematicPlayer;
  }

  /** Drive the car under a travel sequence, then put it back where it started. */
  function advanceCinematicTravel() {
    if (mode !== 'vehicle' || currentSceneId !== 'scene-corridor') return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const step = cinematicTravelClock ? Math.min(0.6, Math.max(0, (now - cinematicTravelClock) / 1000)) : 0;
    cinematicTravelClock = now;
    if (!step) return;
    vanState.speed = 19;
    vanState.x += Math.sin(vanState.heading) * vanState.speed * step * 0.15;
    vanState.z += Math.cos(vanState.heading) * vanState.speed * step;
    if (vanMesh) {
      vanMesh.position.set(vanState.x, vanMesh.position.y, vanState.z);
      vanMesh.rotation.y = vanState.heading;
    }
  }

  function playCinematic(input, { onEnd = null } = {}) {
    if (!input) return { ok: false, reason: 'no-sequence' };
    clearFurnitureSeat();
    const playerPlayer = ensureCinematicPlayer();
    if (!playerPlayer) return { ok: false, reason: 'no-cinematic-player' };
    if (photoMode) endPhotoMode();
    if (mode === 'vehicle' && currentSceneId === 'scene-corridor' && !cinematicTravelRestore) {
      cinematicTravelRestore = { x: vanState.x, z: vanState.z, heading: vanState.heading, speed: vanState.speed };
      // Stage the travel beat on the open interstate, not wherever the car was
      // parked. The cut is restored to the player's real position on the last
      // frame, so a map entry or a roadside stop keeps its place.
      vanState.x = 0;
      vanState.z = 440;
      vanState.heading = 0;
      vanState.speed = 19;
      if (vanMesh) {
        vanMesh.position.set(vanState.x, vanMesh.position.y, vanState.z);
        vanMesh.rotation.y = vanState.heading;
      }
      cinematicTravelClock = 0;
    }
    cinematicEndCallback = onEnd;
    playerPlayer.setReducedMotion(reducedMotion);
    // A cinematic is not a pause: the world keeps its session and the HUD stays
    // mounted, but movement, traffic and interaction stop until the last shot.
    hud.setPaused?.(false);
    const sequence = playerPlayer.play(input);
    return { ok: true, id: sequence?.id || null, duration: playerPlayer.duration };
  }

  function playCinematicById(id) {
    if (CINEMATIC_SEQUENCES[id]) return playCinematic(CINEMATIC_SEQUENCES[id]);
    if (String(id).startsWith('intro-')) {
      const mission = missionById(String(id).slice('intro-'.length));
      return playCinematic(missionIntroSequence(mission));
    }
    return { ok: false, reason: 'unknown-sequence', id };
  }

  function skipCinematic() {
    cinematicPlayer?.skip?.();
    return { skipped: Boolean(cinematicPlayer?.active) };
  }

  function seekCinematic(seconds) {
    return { ok: Boolean(cinematicPlayer?.seek?.(seconds)) };
  }

  function startPhotoMode() {
    if (!playerMesh) return { ok: false, reason: 'no-player' };
    if (cinematicPlayer?.active) cinematicPlayer.skip();
    photoRestorePose = { yaw: orbitYaw, pitch: orbitPitch, distance: cameraDistance };
    // Open on a three-quarter front view of the player, not on whatever the
    // gameplay chase camera was pointing at behind a bedroom wall.
    photoPose = {
      yaw: (Number(footYaw) || 0) + Math.PI,
      pitch: Math.max(0.08, orbitPitch || 0.2),
      distance: Math.max(2.8, Math.min(4.6, cameraDistance || 4.2)),
    };
    photoMode = true;
    const lens = engine.setPhotoLens?.({ enabled:false, focus:photoPose.distance, thickness:1.6 });
    updateCamera(1 / 60, true);
    return { ok: true, ...photoPose, lens };
  }

  function setPhotoLens(options) {
    return photoMode ? engine.setPhotoLens?.(options) : null;
  }

  function setPhotoPose(patch = {}) {
    if (!photoMode) return photoPose;
    photoPose = { ...photoPose, ...patch };
    return photoPose;
  }

  function endPhotoMode() {
    photoMode = false;
    engine.setPhotoLens?.(null);
    if (photoRestorePose) {
      orbitYaw = photoRestorePose.yaw;
      orbitPitch = photoRestorePose.pitch;
      cameraDistance = photoRestorePose.distance;
      photoRestorePose = null;
    }
    updateCamera(1 / 60, true);
    return { ok: true };
  }

  function capturePhoto({ filter = 'none' } = {}) {
    if (typeof document === 'undefined') return null;
    try {
      // Sample the composited frame in the same task. Reading the raw scene
      // would omit the real depth-of-field effect and other grade passes.
      updateCamera(1 / 60);
      return engine.captureFrame?.((source) => {
        const output = document.createElement('canvas');
        output.width = source.width;
        output.height = source.height;
        const context = output.getContext('2d');
        if (!context) return null;
        if (filter && filter !== 'none') context.filter = filter;
        context.drawImage(source, 0, 0, output.width, output.height);
        return { dataUrl: output.toDataURL('image/png'), width: output.width, height: output.height };
      }) || null;
    } catch (error) {
      console.warn('[TGG World] photo capture failed', error);
      return null;
    }
  }

  // --------------------------------------------------------------- camera ---

  function vehicleCameraInfo() {
    const selected = vehicleCameraMode(vehicleCamera);
    return {
      mode: selected.id,
      label: selected.label,
      short: selected.short,
      active: mode === 'vehicle',
      transition: Number(cameraTransition.toFixed(2)),
      collision: cameraCollision,
    };
  }

  /**
   * The lens is eased rather than assigned, so entering a car no longer snaps
   * the field of view from 58 to the vehicle profile's 72 on one frame. The
   * target is always the profile value, so a settled camera reads exactly the
   * pinned number; only the approach to it is smooth.
   */
  function applyCameraFov(fov) {
    if (!engine.camera) return;
    if (fov == null) {
      if (cameraFovOverride == null) return;
      cameraFovOverride = null;
      cameraFovTarget = 58;
      return;
    }
    cameraFovOverride = fov;
    cameraFovTarget = fov;
  }

  function easeCameraFov(delta, immediate = false) {
    const camera = engine.camera;
    if (!camera || cameraFovTarget == null) return;
    if (immediate || !(delta > 0) || reducedMotion) {
      if (camera.fov !== cameraFovTarget) {
        camera.fov = cameraFovTarget;
        camera.updateProjectionMatrix();
      }
      return;
    }
    const diff = cameraFovTarget - camera.fov;
    if (Math.abs(diff) < 0.02) {
      if (camera.fov !== cameraFovTarget) {
        camera.fov = cameraFovTarget;
        camera.updateProjectionMatrix();
      }
      return;
    }
    camera.fov += diff * Math.min(1, delta * 7);
    camera.updateProjectionMatrix();
  }

  function applyCameraNear(effectiveMode = vehicleCamera) {
    if (!engine.camera) return;
    const near = mode === 'vehicle' && effectiveMode === 'cockpit' ? 0.03 : 0.1;
    if (engine.camera.near !== near) {
      engine.camera.near = near;
      engine.camera.updateProjectionMatrix();
    }
  }

  /** Choose a vehicle camera and announce it once; C / the touch CAM button cycle. */
  function setVehicleCamera(id, { announce = true } = {}) {
    const selected = vehicleCameraMode(id);
    // C / touch CAM (and the explicit full driving view) skip the cue.
    streetRevealStarted = null;
    streetRevealWeight = 0;
    vehicleCamera = selected.id;
    if (selected.id !== 'cockpit') hud.setPortraitHorizon?.(null);
    cameraTransition = 0;
    applyCameraNear();
    if (playerMesh) playerMesh.visible = !(mode === 'vehicle' && vehicleCamera === 'cockpit');
    if (vanMesh?.userData?.cockpitHands) {
      vanMesh.userData.cockpitHands.visible = mode === 'vehicle'
        && vehicleCamera === 'cockpit'
        && playerSeatId === 'driver';
    }
    hud.setVehicleCamera?.({
      active: mode === 'vehicle',
      mode: selected.id,
      label: selected.label,
      short: selected.short,
    });
    if (announce && mode === 'vehicle') {
      hud.showToast?.(`${selected.label} camera · ${livePad ? 'Right Stick click' : 'C / CAM'} to change`, 2.2);
    }
    return vehicleCameraInfo();
  }

  function cycleVehicleCamera(options) {
    const index = VEHICLE_CAMERA_MODES.findIndex((entry) => entry.id === vehicleCamera);
    const next = VEHICLE_CAMERA_MODES[(index + 1) % VEHICLE_CAMERA_MODES.length];
    return setVehicleCamera(next.id, options);
  }

  /** Full view uses the elevated far chase, then restores the player's camera. */
  function setDrivingView(active) {
    if (active) {
      if (mode !== 'vehicle') return false;
      if (drivingViewCameraRestore == null) drivingViewCameraRestore = vehicleCamera;
      setVehicleCamera('chase-far', { announce: false });
    } else if (drivingViewCameraRestore != null) {
      const restore = drivingViewCameraRestore;
      drivingViewCameraRestore = null;
      setVehicleCamera(restore, { announce: false });
    }
    updateCamera(1 / 60, true);
    return !!active;
  }

  function updateCamera(delta, immediate = false) {
    if (passengerRail) { passengerRail.view.update(engine.camera,passengerRail.ride,passengerRail.look); return; }
    if (rolloutDirector?.isOpen() && rolloutDirector.update(delta)) return;
    if (act2Director?.isOpen() && act2Director.update(delta)) return;
    const showRoadInstruments=mode==='vehicle' && playerSeated && !photoMode && !cinematicFrame && !observePose;
    if (!showRoadInstruments) {
      hud.updateDrivingData?.(null);
      hud.setProNitrous?.(false);
      showProNitrousFx(vanMesh,null,elapsed,true);
    }
    if (mode !== 'vehicle' || photoMode || cinematicFrame || observePose) hud.setPortraitHorizon?.(null);
    if (cypherCrowd?.update(engine.camera,delta)) return;
    if (photoMode) {
      applyPhotoCamera(delta);
      return;
    }
    if (cinematicFrame) {
      applyCinematicCamera(delta);
      return;
    }
    if (updateCabinCamera(delta, immediate)) return;
    if(expressRuntime?.view){
      if(playerMesh)playerMesh.visible=false;
      if(engine.camera.fov!==70){engine.camera.fov=70;engine.camera.updateProjectionMatrix();}
      expressRuntime.view.camera(engine.camera,'passenger',expressRuntime.ride.look);
      return;
    }
    if (localBus?.read().role && localBusView) {
      const state = localBus.read();
      if (playerMesh) playerMesh.visible = false;
      if (engine.camera.fov !== 70) {engine.camera.fov = 70; engine.camera.updateProjectionMatrix();}
      localBusView.camera(engine.camera, state.role, localBusLook);
      return;
    }
    if (liveDialogue && !immediate) {
      animateLiveDialogue();
      if (applyLiveDialogueCamera(delta)) return;
    }
    if (sparring) {
      const {x,y,z}=sparring.anchor;
      const portrait=engine.camera.aspect<.8;
      engine.camera.position.set(x+(portrait?3.0:3.55),y+2.4,z+(portrait?4.8:3.4));
      engine.camera.lookAt(x,y+1.02,z);
      if(engine.camera.fov!==52){engine.camera.fov=52;engine.camera.updateProjectionMatrix();}
      return;
    }
    if (streetballLiveCourt && mode==='foot') {
      if(chesterCourtFrame){
        const view=chesterCourtFrame.life.chesterView(engine.camera.aspect<.8);
        if(view){
          const settle=immediate||reducedMotion||!chesterCourtFrame.framed;
          const mix=settle?1:1-Math.exp(-delta*9);
          cameraPosition.lerp(view.position,mix);
          cameraTarget.lerp(view.target,mix);
          applyCameraFov(view.fov);
          easeCameraFov(delta,settle);
          engine.camera.position.copy(cameraPosition);
          engine.camera.lookAt(cameraTarget);
          engine.camera.updateMatrixWorld();
          chesterCourtFrame.framed=true;
          return;
        }
      }
      const {x,z}=streetballLiveCourt;
      const portrait=engine.camera.aspect<.8;
      engine.camera.position.set(x+(portrait?1.5:5),portrait?24:17,z-(portrait?20:16));
      engine.camera.lookAt(x,.55,z);
      if(engine.camera.fov!==58){engine.camera.fov=58;engine.camera.updateProjectionMatrix();}
      return;
    }
    if (furnitureBuild && furnitureView && mode==='foot') {
      const {mode:shot,x,z,zoom,angle}=furnitureView;
      const ceiling=Number.isFinite(sceneInfo?.ceiling)?sceneInfo.ceiling:2.65;
      const rect=engine.renderer.domElement.getBoundingClientRect?.();
      if(rect?.width && rect.height)engine.camera.setViewOffset?.(rect.width,rect.height,0,rect.height*.21,rect.width,rect.height);
      const height=currentSceneId==='scene-family-home'||currentSceneId==='scene-apartments'?6.6*zoom:Math.min(ceiling-.22,3.6*zoom);
      if(shot==='overhead') {
        engine.camera.position.set(x,height,z+.06);
        engine.camera.lookAt(x,0,z+.28);
      } else {
        const radius=1.22*zoom;
        engine.camera.position.set(x+Math.cos(angle)*radius,Math.min(height,1.84),z+Math.sin(angle)*radius);
        engine.camera.lookAt(x,.44,z);
      }
      return;
    }
    if (collisionOverlay) {
      collisionOverlay.ring.position.set(player.x, (player.y || 0) + 0.04, player.z);
    }
    if (observePose) {
      engine.camera.position.set(observePose.x, observePose.y, observePose.z);
      engine.camera.lookAt(observePose.tx, observePose.ty, observePose.tz);
      return;
    }
    if (mode === 'vehicle') {
      const config = currentVehicleConfig();
      // A passenger sees the cabin from their own seat. The rest of the profile
      // (chase, driver-side, cinematic) stays the vehicle's own.
      const seatPose = playerSeatId === 'driver' ? null : config.camera.seats?.[playerSeatId];
      const vehicleProfile = seatPose ? { ...config.camera, cockpit: seatPose } : config.camera;
      const mounted = familyGarageCamera(currentSceneId, vehicleCamera, vanState, garageMountedCamera);
      const changedGarageView = mounted !== garageMountedCamera;
      garageMountedCamera = mounted;
      const snapCamera = immediate || changedGarageView;
      streetRevealWeight = streetRevealStarted === null ? 0 : movingDayStreetRevealWeight(elapsed - streetRevealStarted, reducedMotion);
      if (!streetRevealWeight) streetRevealStarted = null;
      const resolved = resolveVehicleCamera({
        mode: mounted || vehicleCamera,
        van: vanState,
        time: elapsed,
        orbitYaw,
        orbitPitch,
        distance: cameraDistance,
        speed: vanState.speed,
        reducedMotion,
        streetReveal: streetRevealWeight,
        profile: vehicleProfile,
        portraitCockpitAspect: activeVehicleType === VEHICLE_TYPES.FAMILY_SEDAN && playerSeatId === 'driver'
          ? engine.camera?.aspect : null,
        // Body pitch and roll from the suspension model, so a diving nose also
        // tips the camera and tightens the lens.
        motion: vanMesh?.userData?.motionState?.read?.() ?? null,
      }, sceneInfo?.colliders || [], { minBoom: vehicleProfile.minBoom });
      cameraCollision = {
        collided: resolved.collided,
        fraction: resolved.fraction,
        fallback: resolved.fallback,
        garageMount: mounted,
      };
      if (resolved.fallback && !cameraFallbackToastShown) {
        cameraFallbackToastShown = true;
        hud.showToast?.('Tight space — camera moved into the cab', 2.2);
      } else if (!resolved.fallback) {
        cameraFallbackToastShown = false;
      }
      const targetPoint = resolved.target;
      const desired = resolved.position;
      const jump=arcadeStunts.view();
      const actionCamera=!reducedMotion&&!resolved.hideBody&&!resolved.fallback?jump.arc:0;
      if(jump.height){
        desired.y+=jump.height*(resolved.hideBody?1:.48);
        targetPoint.y+=jump.height*(resolved.hideBody?1:.73);
      }
      applyCameraFov(resolved.fov+actionCamera*3);
      easeCameraFov(delta, immediate);
      applyCameraNear(resolved.mode);
      hud.setPortraitHorizon?.(resolved.portraitCockpit ? vanMesh?.userData?.instruments : null);
      if(showRoadInstruments) hud.updateDrivingData?.({
        speed:vanState.speed,fuel:instrumentState.fuel,
        street:livePro?.tank ? {charge:livePro.tank.tank,boosting:livePro.tank.boosting} : vanState.street,
        pro:livePro?.telemetry,
      });
      if (playerMesh) playerMesh.visible = !resolved.hideBody;
      if (vanMesh?.userData?.cockpitHands) {
        vanMesh.userData.cockpitHands.visible = resolved.hideBody && playerSeatId === 'driver';
      }
      // Driving needs a responsive follow rig: a slow chase camera trails the
      // vehicle through turns and makes the road disappear off the frame.
      const smooth = snapCamera ? 1 : Math.min(1, delta * (resolved.hideBody ? 20 : 12-actionCamera*4));
      cameraTransition = immediate ? 1 : Math.min(1, cameraTransition + delta * 2.4);
      cameraPosition.lerp(desired, smooth);
      cameraTarget.lerp(targetPoint, Math.min(1, delta * 14));
      if (snapCamera) {
        cameraPosition.copy(desired);
        cameraTarget.copy(targetPoint);
      }
      engine.camera.position.copy(cameraPosition);
      engine.camera.lookAt(cameraTarget);
    updateNextgenFocus();
      // lookAt writes the full orientation, so the horizon tilt has to be added
      // after it. A parked van reports no motion and this stays exactly 0.
      if (resolved.roll) engine.camera.rotation.z += resolved.roll;
      return;
    }

    garageMountedCamera = null;
    streetRevealStarted = null;
    streetRevealWeight = 0;
    applyCameraNear();
    if (vanMesh?.userData?.cockpitHands) vanMesh.userData.cockpitHands.visible = false;
    const heading = cameraHeading();
    // Near the foyer, a trailing camera may otherwise follow the open doorway
    // back onto the porch even though the player has already moved inside.
    const homeZ=familyLocalZ(player.z);
    const insideFamilyFoyer=onChesterLot()&&Math.abs(player.x)<1.3&&homeZ>=4.85&&homeZ<7.15;
    const nearChesterPorch=onChesterLot()&&Math.abs(player.x)<2.2&&homeZ>=4.4&&homeZ<11.2;
    const foyerBackLimit=Math.max(6.70+(sceneInfo?.familyPlotOffsetZ??0),player.z);
    const targetPoint = new THREE.Vector3(player.x, (player.y || 0) + 1.25, player.z);
    // Dragging down raises the camera and, past the default framing, lifts the
    // look target too. On foot that is how the player reads the upper facades
    // and the Crown's crown; at the default pitch the view is unchanged.
    const lookLift = Math.max(0, orbitPitch - 0.22) * 12;
    targetPoint.y += lookLift;
    const familyCameraRoomId=onChesterLot()?homeRoomAt(player.x,homeZ)?.id:null;
    const familyDoorCamera = onChesterLot()?familyDoorView({
      player:{x:player.x,y:player.y||0,z:player.z},homeOffset:sceneInfo?.familyPlotOffsetZ??0,
      roomId:familyCameraRoomId,doors:interiorDoors,
    }):null;
    const localCameraRoom = familyDoorCamera || sceneInfo?.cameraRooms?.find(room =>
      player.x >= room.minX && player.x <= room.maxX &&
      player.z >= room.minZ && player.z <= room.maxZ &&
      (player.y || 0) < room.ceiling - 0.6);
    // Chester's market and bedroom threshold have lower eye clearances.
    // Apply them before solving occlusion, not after a high boom crossed a header.
    if (localCameraRoom) targetPoint.y = Math.min(targetPoint.y, localCameraRoom.ceiling - 0.7);
    const distance = localCameraRoom ? Math.min(2.7, cameraDistance) : cameraDistance;
    const height = 2.1 + orbitPitch * 4.4;
    const desired = new THREE.Vector3(
      targetPoint.x - Math.sin(heading) * distance,
      targetPoint.y + height,
      targetPoint.z - Math.cos(heading) * distance,
    );
    // At the opening, keep a short shoulder view on the clear centre line.
    // The generic occlusion solver otherwise alternates eye/full-boom tiers
    // as the sightline grazes the underside of the porch and the jamb.
    const axialPorch=nearChesterPorch&&Math.abs(player.x)<.55&&Math.abs(Math.sin(heading))<.42;
    if(axialPorch)desired.set(player.x,Math.min(2.10,(player.y||0)+1.95),
      player.z-Math.sign(Math.cos(heading))*1.35);
    // The arena roof is an actual elevated surface. Keep the boom above it
    // without changing the historical street/family-house camera limits.
    const outsideCameraTop=sceneInfo?.uptown?.arena && player.y>ROOF_HEIGHT-.45 ? ROOF_HEIGHT+9 : 9;
    desired.y = Math.max(0.8, Math.min(desired.y, localCameraRoom ? localCameraRoom.ceiling - 0.35 : outsideCameraTop));
    if (insideFamilyFoyer) desired.z = Math.min(desired.z, foyerBackLimit);
    if (nearChesterPorch) desired.y=Math.min(desired.y,2.18);
    // Indoors the boom points straight into a wall a metre behind the player, so
    // the eye sat outside the room looking at the back of it. Pull it in front of
    // the first wall, and when there is no room to stand behind the player at
    // all, rise over the obstruction and look down rather than clip through.
    // The tier, the hysteresis and the aim all come from one pure function so
    // they can be tested without a scene (test/foot-camera.test.js).
    const shopCamera=shopCameraSite(sceneInfo?.chesterShops,{x:player.x,y:player.y||0,z:player.z});
    const cameraSolids=[...solidColliders(), ...(sceneInfo?.cameraBlockers || []), ...(familyDoorCamera?.boxes||[])];
    if(shopCamera){
      const local=constrainShopCamera(shopCamera,targetPoint,desired);
      targetPoint.set(local.target.x,local.target.y,local.target.z);
      desired.set(local.desired.x,local.desired.y,local.desired.z);
    }
    const baseFootRig = resolveFootCamera({
      target: targetPoint,
      desired,
      heading,
      colliders: cameraSolids,
      shoulder: footShoulder,
      side: footCameraSide,
    });
    // The existing outer porch roof has a lower surface; the generic
    // top-only solver can falsely report t=0 from entirely below it. Correct
    // only this auto-eye at the outer apron, not the central foyer/bedroom.
    const homeOffset=sceneInfo?.familyPlotOffsetZ??0;
    const porchVisuals=onChesterLot()&&!shopCamera&&!localCameraRoom&&
      localPorch(player,homeOffset)&&baseFootRig.collision.fallback==='eye'?
      porchVisualBoxes(homeOffset):null;
    const porchRepair=porchVisuals?porchOuterCorrection({
      player,homeOffset,heading,autoRig:baseFootRig.collision,physical:cameraSolids,roofAndPosts:porchVisuals,
    }):null;
    const porchBoom=porchRepair?Math.hypot(porchRepair.position.x-player.x,porchRepair.position.z-player.z):0;
    const courtSite=onChesterLot()&&!shopCamera&&!porchRepair&&Boolean(sceneInfo?.streetballCourtLife);
    const courtStreetOffset=sceneInfo?.streetFrame?0:CHESTER_HOUSE_SETBACK;
    // Shorten the desired chase first so smoothing converges to a stable lens;
    // the final eased check below catches an orbit transition through the board.
    const courtDesired=courtSite?courtScoreboardCorrection({player,streetOffset:courtStreetOffset,
      aim:targetPoint,lens:baseFootRig.position,autoRig:baseFootRig.collision,physical:cameraSolids}):null;
    const courtBoom=courtDesired?Math.hypot(courtDesired.position.x-player.x,courtDesired.position.z-player.z):0;
    const ensuitePrivate=familyCameraRoomId==='parents-ensuite'?familyEnsuitePrivateFrame({
      roomId:familyCameraRoomId,player:{x:player.x,y:player.y||0,z:player.z},homeOffset,
      seated:furnitureSeat,flush:privateBathroom.snapshot().flush,shower:homeDetails.snapshot().water,
      baseRig:baseFootRig,solids:cameraSolids,
    }):null;
    const solvedRig=ensuitePrivate?ensuitePrivate.rig:porchRepair?{...baseFootRig,position:porchRepair.position,aim:porchRepair.aim,
      shoulder:true,side:0,hideBody:false,fov:porchRepair.fov,tier:porchRepair.mode,
      collision:{collided:true,fraction:Number(Math.min(1,porchBoom/Math.max(.001,distance)).toFixed(3)),
        fallback:porchRepair.mode,boom:Number(porchBoom.toFixed(2)),
        localGuard:{site:'outer-porch',reason:porchRepair.reason,sourceFallback:baseFootRig.collision.fallback,
          sourceFraction:baseFootRig.collision.fraction}}}:courtDesired?{...baseFootRig,
      position:courtDesired.position,aim:courtDesired.aim,hideBody:false,
      collision:{...baseFootRig.collision,collided:true,
        fraction:Number(Math.min(1,courtBoom/Math.max(.001,baseFootRig.collision.boom)).toFixed(3)),
        boom:Number(courtBoom.toFixed(2)),localGuard:{site:'chester-court-scoreboard',
          reason:courtDesired.reason,sourceBoom:baseFootRig.collision.boom}}}:baseFootRig;
    const sideJump = footCameraSide !== 0 && solvedRig.side !== 0 && footCameraSide !== solvedRig.side;
    footShoulder = solvedRig.shoulder;
    footCameraSide = solvedRig.side;
    cameraCollision = solvedRig.collision;
    applyCameraFov(solvedRig.fov ?? null);
    easeCameraFov(delta, immediate);
    const solved = new THREE.Vector3(solvedRig.position.x, solvedRig.position.y, solvedRig.position.z);
    if (insideFamilyFoyer) solved.z = Math.min(solved.z, foyerBackLimit);
    if (nearChesterPorch) solved.y=Math.min(solved.y,2.18);
    const aim=nearChesterPorch?targetPoint.clone():new THREE.Vector3(solvedRig.aim.x,solvedRig.aim.y,solvedRig.aim.z);
    // An interior has a lid. The boom's default lift (2.1 + pitch) is taller
    // than a 2.75 m ceiling, so without this the eye sits in the roof slab and
    // the room renders as a bright empty plane. The rooftop terrace is above
    // the ceiling, so the clamp only applies while the feet are indoors.
    const ceiling = localCameraRoom?.ceiling ?? (onChesterLot()&&!homeRoomAt(player.x,homeZ)?null:sceneInfo?.ceiling);
    if (Number.isFinite(ceiling) && (player.y || 0) < ceiling - 0.6) {
      solved.y = Math.min(solved.y, ceiling - 0.3);
      aim.y = Math.min(aim.y, ceiling - 0.7);
    }
    // A solved sightline may change tiers instantly at a jamb. In connected
    // Chester limit the actual lens and aim speed instead of snapping to it.
    const continuous=onChesterLot()&&!immediate;
    const snap=immediate||(sideJump&&!continuous);
    const dt=Math.max(0,Math.min(.10,delta));
    const smooth=snap?1:Math.min(1,delta*7);
    const pace=(base,from,to,speed)=>Math.min(base,speed*dt/Math.max(.001,from.distanceTo(to)));
    cameraPosition.lerp(solved,continuous?pace(smooth,cameraPosition,solved,5.8):smooth);
    const aimBlend=Math.min(1,delta*9);
    cameraTarget.lerp(aim,continuous?pace(aimBlend,cameraTarget,aim,6.6):aimBlend);
    if (snap) {
      cameraPosition.copy(solved);
      cameraTarget.copy(aim);
    }
    if (localCameraRoom?.capFollow) {
      // An interpolated lens from the previous room can't rise into this
      // low header before catching up to the freshly solved camera.
      cameraPosition.y = Math.min(cameraPosition.y, localCameraRoom.ceiling - 0.35);
      cameraTarget.y = Math.min(cameraTarget.y, localCameraRoom.ceiling - 0.7);
    }
    // The rare true eye fallback hides only after the lens arrives at the
    // body, and reveals again after it has moved clear, rather than blinking
    // at the instant the desired camera tier changes.
    // Storefront roof, awning and sign are upper camera-only geometry, not
    // foot barriers. Check the final eased lens each frame, not only its goal.
    const shopGuard=shopCamera?guardShopCamera({
      site:shopCamera,target:targetPoint,interpolated:cameraPosition,solved,heading,solids:cameraSolids,
    }):null;
    if(shopGuard){
      cameraPosition.set(shopGuard.position.x,shopGuard.position.y,shopGuard.position.z);
      cameraTarget.set(shopGuard.aim.x,shopGuard.aim.y,shopGuard.aim.z);
      cameraCollision={...cameraCollision,shopGuard:{site:shopCamera.id,corrected:shopGuard.corrected,
        reason:shopGuard.reason,occlusion:shopGuard.occlusion,eye:shopGuard.hideBody}};
    }
    // The eased lens can still briefly enter an opaque post during orbit.
    // Keep the checked shoulder only on this false-eye apron path.
    if(porchRepair&&!porchLensSafe({player,lens:cameraPosition,physical:cameraSolids,roofAndPosts:porchVisuals})){
      cameraPosition.set(porchRepair.position.x,porchRepair.position.y,porchRepair.position.z);
      cameraTarget.set(porchRepair.aim.x,porchRepair.aim.y,porchRepair.aim.z);
    }
    // The court scoreboard is a raised visual board, not a foot barrier. The
    // current world has only its posts in the ordinary solid list. Check the
    // real eased chase ray here; clear side/under-board rays remain untouched.
    const courtRepair=courtSite?
      courtScoreboardCorrection({player,streetOffset:courtStreetOffset,
        aim:targetPoint,lens:cameraPosition,autoRig:solvedRig.collision,physical:cameraSolids}):null;
    if(courtRepair){
      const beforeBoom=Math.hypot(cameraPosition.x-player.x,cameraPosition.z-player.z);
      cameraPosition.set(courtRepair.position.x,courtRepair.position.y,courtRepair.position.z);
      cameraTarget.set(courtRepair.aim.x,courtRepair.aim.y,courtRepair.aim.z);
      const boom=Math.hypot(cameraPosition.x-player.x,cameraPosition.z-player.z);
      cameraCollision={...cameraCollision,collided:true,
        fraction:Number(Math.min(1,boom/Math.max(.001,beforeBoom)).toFixed(3)),boom:Number(boom.toFixed(2)),
        localGuard:{site:'chester-court-scoreboard',reason:courtRepair.reason,sourceBoom:Number(beforeBoom.toFixed(2))}};
    }
    const familyLeafGuard=familyDoorCamera?familyDoorEasedGuard({
      view:familyDoorCamera,target:ensuitePrivate?.aim??targetPoint,interpolated:cameraPosition,solved,aim,hideBody:solvedRig.hideBody,
    }):null;
    if(familyLeafGuard){
      cameraPosition.set(familyLeafGuard.position.x,familyLeafGuard.position.y,familyLeafGuard.position.z);
      cameraTarget.set(familyLeafGuard.aim.x,familyLeafGuard.aim.y,familyLeafGuard.aim.z);
      cameraCollision={...cameraCollision,localGuard:{site:'family-'+familyDoorCamera.id,reason:familyLeafGuard.reason}};
    }
    const privateEased=ensuitePrivate?familyEnsuitePrivateEasedGuard({frame:ensuitePrivate,
      player:{x:player.x,y:player.y||0,z:player.z},lens:cameraPosition}):null;
    if(privateEased){
      cameraPosition.set(privateEased.position.x,privateEased.position.y,privateEased.position.z);
      cameraTarget.set(privateEased.aim.x,privateEased.aim.y,privateEased.aim.z);
      cameraCollision={...cameraCollision,localGuard:{site:'family-ensuite',reason:privateEased.reason}};
    }
    const separation = Math.hypot(cameraPosition.x-player.x,cameraPosition.z-player.z);
    if (solvedRig.hideBody && separation < 0.42) footBodyHidden = true;
    if (!solvedRig.hideBody && (separation > 0.60 || immediate)) footBodyHidden = false;
    if (nearChesterPorch) footBodyHidden=false;
    if (shopGuard) footBodyHidden=shopGuard.hideBody;
    if (familyLeafGuard) footBodyHidden=familyLeafGuard.hideBody;
    if (porchRepair||courtRepair||ensuitePrivate) footBodyHidden=false;
    if (playerMesh) playerMesh.visible = !footBodyHidden;
    engine.camera.position.copy(cameraPosition);
    engine.camera.lookAt(cameraTarget);
    updateNextgenFocus();
  }

  // ------------------------------------------------------------- triggers ---

  function nearestNpc(radius = 3.2) {
    return npcs.find((npc) => npc.mesh!==crewGuest?.hiddenOriginal&&distance(player, npc.mesh.position) <= radius) || null;
  }

  function onCitizenGreeting(greeting) {
    if (!greeting?.line || save?.settings?.subtitles === false) return;
    hud.showSubtitle(greeting.speaker, greeting.line, 3.6);
    audio.blip(600, 0.04, 'sine', 0.05);
  }

  /** Free-roam chatter with named characters when no objective owns the prompt. */
  function ambientNpcTalk() {
    if (mode !== 'foot') {
      setPrompt(null);
      return;
    }
    if (promptBuiltObjectUse()) return;
    const npc = nearestNpc(3.4);
    if (!npc) {
      setPrompt(null);
      return;
    }
    setPrompt(`Press E to talk to ${npc.data.name}`);
    if (!interactPressed) return;
    if (elapsed - (ambientTalkAt.get(npc.data.id) ?? -Infinity) < 8) return;
    ambientTalkAt.set(npc.data.id, elapsed);
    const lines = npc.data.barks?.length ? npc.data.barks : [npc.data.lines?.near].filter(Boolean);
    if (!lines.length) return;
    presentConversation({npcId:npc.data.id,speaker:npc.data.name,line:lines[Math.floor(elapsed) % lines.length],duration:3.8});
    audio.blip(660, 0.06, 'sine', 0.06);
  }

  function releasePassengerRail() {
    const rail=passengerRail;
    if(!rail)return;
    passengerRail=null;
    rail.overlay.remove();
    rail.worldRoot.visible=rail.worldVisible;
    engine.scene.remove(rail.view.root);
    engine.disposeScene(rail.view.root);
    engine.camera.fov=rail.fov;
    engine.camera.updateProjectionMatrix();
  }

  function passengerRailObjective(connectedPad) {
    // A single passenger activity can own the checkpoint, HUD and camera.
    if (cabinRide || expressRuntime || localBus?.read().role || currentMissionId || mode!=='foot' || railReboardDelay>0 || !footState.grounded ||
        seatEntry || seatExit || furnitureSeat || liveDialogue || hud.dialogueOpen) return false;
    const stop=nearRailDoors(sceneInfo?.passengerRailStops || [], player);
    if(!stop)return false;
    const index=RAIL_STOPS.findIndex(s=>s.id===stop.id);
    const reverse=index>0&&index<RAIL_STOPS.length-1&&
      (keys.has('shift')||!!connectedPad?.buttons?.[PAD.LB]?.pressed);
    const ride=startRailRide(stop.id,{reverse});
    const direction=ride.direction>0?'Charlotte Uptown':'Chester Depot';
    setPrompt(`[E] Board train · ${direction}${index===1||index===2?' · hold '+(connectedPad?'LB':'Shift')+' to reverse':''}`);
    if(!interactPressed)return true;
    interactPressed=false;keyInteractHeld=false;interactHeld=false;keys.clear();
    const doc=container.ownerDocument;
    const overlay=doc.createElement('aside');
    overlay.className='w-passenger-rail-status';
    overlay.style.cssText='position:absolute;top:clamp(58px,10vh,98px);left:max(12px,env(safe-area-inset-left));z-index:38;display:grid;gap:7px;padding:9px 11px;max-width:min(78vw,24rem);background:#112631e8;color:#e5f4ef;border:1px solid #4f8992;border-radius:10px;font:600 13px/1.3 system-ui';
    const label=doc.createElement('span');
    label.setAttribute('aria-live','polite');
    const leave=doc.createElement('button');
    leave.type='button';
    leave.style.cssText='justify-self:start;cursor:pointer;color:#e5f4ef;background:#214b58;border:1px solid #598d92;border-radius:6px;padding:5px 8px';
    leave.addEventListener('click',()=>{ if(passengerRail)passengerRail.ride=requestRailExit(passengerRail.ride); });
    overlay.append(label,leave);container.append(overlay);
    const view=buildRailRideView({from:ride.at,doc,hour:cityHour,low:engine.settings.mobile||engine.profile==='mobile-low'});
    const checkpoint=worldPosition();
    passengerRail={ride,view,overlay,label,leave,checkpoint,look:0,
      worldRoot:sceneInfo.root,worldVisible:sceneInfo.root.visible,
      fov:engine.camera.fov,heldB:!!connectedPad?.buttons?.[PAD.B]?.pressed,
      heldX:!!connectedPad?.buttons?.[PAD.X]?.pressed};
    sceneInfo.root.visible=false;
    engine.scene.add(view.root);
    setPrompt(null);
    updateCamera(0,true);
    return true;
  }

  function tickPassengerRail(delta,connectedPad,{blocked=false,backUsed=false,actUsed=false}={}) {
    const rail=passengerRail;
    const b=!!connectedPad?.buttons?.[PAD.B]?.pressed;
    const x=!!connectedPad?.buttons?.[PAD.X]?.pressed;
    if(!blocked && ((b&&!rail.heldB&&!backUsed)||(x&&!rail.heldX&&!actUsed&&rail.ride.phase==='stopped'))) {
      rail.ride=requestRailExit(rail.ride);
    }
    rail.heldB=b;rail.heldX=x;
    rail.overlay.style.visibility=blocked?'hidden':'visible';
    if(blocked)return;
    const axis=gameplayPad(connectedPad).lookX;
    rail.look+=(axis-rail.look)*Math.min(1,delta*5);
    rail.ride=stepRailRide(rail.ride,delta);
    if(rail.ride.exited) {
      const destination=RAIL_STOPS[rail.ride.at];
      const sameScene=destination.scene===currentSceneId ||
        (destination.id==='chester'&&currentSceneId==='scene-family-home');
      const pad=sameScene ? sceneInfo.passengerRailStops.find(s=>s.id===destination.id).pad :
        railStopsIn(destination.scene).find(s=>s.id===destination.id).pad;
      const spawn={...pad,heading:-Math.PI/2};
      releasePassengerRail();
      railReboardDelay=1.5;
      padInteractLatch=Boolean(connectedPad?.buttons?.[PAD.A]?.pressed||x);
      keys.clear();interactPressed=false;observePose=null;
      if(sameScene) {
        plantWalkingPlayer(spawn);
        playerMesh.position.set(player.x,player.y,player.z);
        playerMesh.rotation.set(0,player.heading,0);
      } else loadScene(destination.scene,null,{freeRoam:true,intro:false,spawn});
      orbitYaw=0;
      hud.showTutorial(`${destination.name} · Passenger platform`,4);
      updateCamera(1/60,true);
      return;
    }
    const {ride}=rail;
    const current=RAIL_STOPS[ride.at].name;
    const next=RAIL_STOPS[ride.to].name;
    const status=ride.phase==='moving'?`Next: ${next}`:ride.phase==='stopped'?`Doors open · ${current}`:
      ride.phase==='exiting'?`Stepping out · ${current}`:`Boarding · ${current}`;
    const text=`${railService(ride)} | ${status}`;
    const action=ride.exitQueued?'Exit requested':ride.phase==='moving'?'Exit at the next station':'Step off train';
    if(rail.label.textContent!==text)rail.label.textContent=text;
    const button=`${connectedPad?'[B]':'[E]'} ${action}`;
    if(rail.leave.textContent!==button)rail.leave.textContent=button;
    rail.leave.disabled=ride.exitQueued||ride.phase==='exiting';
    updateCamera(delta);
  }

  function setPrompt(text, progress) {
    promptWrites++;
    lastPrompt = text;
    const padHint = mode === 'vehicle' && livePad && !seatExit;
    hud.setPrompt(padHint ? vehiclePadPrompt(text, vehiclePadExit.stopping) : text,
      progress ?? null, livePad ? mode : null);
  }

  /**
   * Chapter 6: the airport freight run.
   *
   * Same van, crate and triggers the Act I delivery uses, so loading is a real
   * hold at shed two rather than a button, and dock four and curb three are real
   * places on this apron. Progress advances only through `dispatch()`, so an
   * event the mission is not expecting changes nothing.
   */
  function freightRunObjectives(delta) {
    const step = currentStep(run)?.objectiveId;
    if (!step) return;

    if(!freightLoan||!vanMesh||activeVehicleType!==VEHICLE_TYPES.CARGO_VAN){
      setPrompt('The dedicated cargo van is not ready. Restart the freight run at curb three.');
      return;
    }
    const driving=mode==='vehicle'&&playerSeatId==='driver'&&playerSeated&&!seatEntry&&!seatExit;
    if (step === 'cf-collect-van') {
      if (driving) {
        dispatch({ type: 'enter-vehicle' });
        hud.showTutorial('Crate 808 is at shed two, bay two. Park beside it and hold to load.', 7);
        return;
      }
      if(seatEntry||seatExit)return;
      if (mode==='foot'&&vanState && distance(player, vanState) <= 4.4) {
        setPrompt('Press E to take the cargo van');
        if (interactPressed) {
          enterVehicle();
          cameraDistance = 5.8;
        }
      } else {
        setPrompt('The cargo van is parked at curb three');
      }
      return;
    }

    // A parked borrowed van or a passenger cannot settle a driving leg.
    if(!driving){
      if(mode==='foot'&&!seatEntry&&!seatExit&&distance(player,vanState)<=4.4){
        setPrompt('Press E to get back in the cargo van');
        if(interactPressed)enterVehicle();
      }else setPrompt('Return to the cargo van to continue freight.');
      holdProgress=0;
      return;
    }
    // Every remaining leg is driven: keep the body with the van.
    if (mode === 'vehicle' && distance(player, vanState) > 3) {
      player.x = vanState.x;
      player.z = vanState.z;
      player.heading = vanState.heading;
      footYaw = player.heading;
    }

    if (step === 'cf-load-cargo') {
      // The shed publishes the crate as the `pickup` trigger; the literal is only
      // a fallback for a scene that has no trigger table.
      const crate = sceneInfo.triggers?.pickup || { x: -53.5, z: 53, radius: 7.2 };
      const nearCrate = distance(vanState, crate) < 7.2;
      if (!nearCrate) {
        setPrompt('Park at cargo shed bay 2, beside crate 808');
        holdProgress = 0;
        return;
      }
      if (Math.abs(vanState.speed) > 2.5) {
        setPrompt('Stop the cargo van to load the crate');
        holdProgress = 0;
        return;
      }
      setPrompt('Hold E to load crate 808', holdProgress);
      if (interactHeld) {
        holdProgress += delta / HOLD_SECONDS;
        audio.engineSpeed(0, true);
        if (holdProgress >= 1) {
          holdProgress = 0;
          audio.cargoLatch();
          if (sceneInfo.crate) sceneInfo.crate.visible = false;
          dispatch({ type: 'cargo-loaded' });
          hud.showTutorial('Crate loaded. The air-cargo hall is dock four, east of the terminal.', 7);
        }
      } else {
        holdProgress = Math.max(0, holdProgress - delta * 1.4);
      }
      return;
    }

    if (step === 'cf-deliver-airport') {
      const target = sceneInfo.triggers?.hall;
      if (!target) return;
      const arrived = withinRadius(vanState, target, target.radius);
      setPrompt(arrived ? null : `Drive to the air-cargo hall, dock four · ${Math.round(distance(vanState, target))} m`);
      if (!arrived) return;
      dispatch({ type: 'arrive-delivery' });
      audio.blip(620, 0.12, 'triangle', 0.12);
      hud.showTutorial('Freight signed in at dock four. Bring the empty van back to curb three.', 7);
      return;
    }

    if (step === 'cf-return-van') {
      const target = sceneInfo.triggers?.curb;
      if (!target) return;
      const arrived = withinRadius(vanState, target, target.radius);
      setPrompt(arrived ? null : `Return the van to curb three · ${Math.round(distance(vanState, target))} m`);
      if (!arrived) return;
      if(Math.abs(vanState.speed)>2.5){setPrompt('Stop the cargo van at curb three');return;}
      dispatch({ type: 'route-complete' });
      audio.blip(760, 0.12, 'triangle', 0.12);
      hud.showTutorial('Manifest signed. The master goes to the Studio 808 loading bay, across the bridge past the river.', 8);
      return;
    }

    // The loop's last leg: the same bay the Act I delivery unloads at, but this
    // time it is the master going in through the Studio 808 door.
    if (step === 'cf-master-to-studio') {
      const target = sceneInfo.triggers?.delivery || { x: 104, z: 90, radius: 8 };
      const arrived = withinRadius(vanState, target, target.radius);
      if (!arrived) {
        setPrompt(`Drive the master to the Studio 808 loading bay · ${Math.round(distance(vanState, target))} m`);
        holdProgress = 0;
        return;
      }
      if (Math.abs(vanState.speed) > 2.5) {
        setPrompt('Stop the cargo van at the Studio 808 bay');
        holdProgress = 0;
        return;
      }
      setPrompt('Hold E to hand the master to Studio 808', holdProgress);
      if (interactHeld) {
        holdProgress += delta / HOLD_SECONDS;
        audio.engineSpeed(0, true);
        if (holdProgress >= 1) {
          holdProgress = 0;
          audio.blip(780, 0.14, 'triangle', 0.12);
          dispatch({ type: 'studio-handover' });
          hud.showTutorial('Master handed in at Studio 808. The run is done.', 6);
        }
      } else {
        holdProgress = Math.max(0, holdProgress - delta * 1.4);
      }
    }
  }

  function airportObjectives(delta) {
    const step = currentStep(run)?.objectiveId;
    if (!step) return;
    if (mode === 'foot' && step === 'reach-van' && vanState && distance(player, vanState) <= 4.4) {
      setPrompt(`Press E to drive the ${currentVehicleConfig().promptName}`);
      if (interactPressed) {
        enterVehicle();
        cameraDistance = 5.8;
        dispatch({ type: 'enter-vehicle' });
        hud.showTutorial('W/S or ↑/↓ accelerate and reverse · A/D steer · Space brake · E to get out', 7);
      }
      return;
    }
    if (mode === 'vehicle' && distance(player, vanState) > 3) {
      player.x = vanState.x;
      player.z = vanState.z;
      player.heading = vanState.heading;
      footYaw = player.heading;
    }
    if (step === 'drive-cargo') {
      setPrompt(null);
      if (withinRadius(vanState, sceneInfo.triggers.pickup, sceneInfo.triggers.pickup.radius)) {
        dispatch({ type: 'arrive-pickup' });
        audio.blip(520, 0.12, 'triangle', 0.12);
        if (!cargoDialogueShown) {
          cargoDialogueShown = true;
          const scene = sceneById('sc-air-03');
          const activeRun = run;
          const activeScene = currentSceneId;
          scene?.dialogue.forEach((line, index) => {
            setTimeout(() => {
              if (!destroyed && stillLive(activeRun, activeScene)) {
                hud.showSubtitle(speakerName(line.speakerId), line.line, Math.max(2.4, line.timing));
              }
            }, index * 2400);
          });
        }
      }
      return;
    }
    if (step === 'load-cargo') {
      const nearCrate = distance(vanState, { x: -53.5, z: 53 }) < 7.2;
      if (!nearCrate) {
        setPrompt('Park at cargo shed bay 2, beside crate 808');
        holdProgress = 0;
        return;
      }
      if (Math.abs(vanState.speed) > 2.5) {
        setPrompt(`Stop the ${currentVehicleConfig().shortName} to load the crate`);
        holdProgress = 0;
        return;
      }
      setPrompt('Hold E to load crate 808', holdProgress);
      if (interactHeld) {
        holdProgress += delta / HOLD_SECONDS;
        audio.engineSpeed(0, true);
        if (holdProgress >= 1) {
          holdProgress = 0;
          audio.cargoLatch();
          sceneInfo.crate.visible = false;
          dispatch({ type: 'cargo-loaded' });
          hud.showTutorial('Crate loaded. Drive east, across the river bridge, to Studio 808 loading bay.', 7);
        }
      } else {
        holdProgress = Math.max(0, holdProgress - delta * 1.4);
      }
      return;
    }
    if (step === 'deliver-studio') {
      setPrompt(null);
      if (withinRadius(vanState, sceneInfo.triggers.delivery, sceneInfo.triggers.delivery.radius)) {
        dispatch({ type: 'arrive-delivery' });
        audio.blip(620, 0.12, 'triangle', 0.12);
        if (!studioDialogueShown) {
          studioDialogueShown = true;
          const scene = sceneById('sc-air-05');
          const activeRun = run;
          const activeScene = currentSceneId;
          scene?.dialogue.forEach((line, index) => {
            setTimeout(() => {
              if (!destroyed && stillLive(activeRun, activeScene)) {
                hud.showSubtitle(speakerName(line.speakerId), line.line, Math.max(2.4, line.timing));
              }
            }, index * 2800);
          });
        }
      }
      return;
    }
    if (step === 'unload-cargo') {
      const nearBay = withinRadius(vanState, sceneInfo.triggers.delivery, sceneInfo.triggers.delivery.radius + 2);
      if (!nearBay) {
        setPrompt('Reach Studio 808 loading bay');
        return;
      }
      if (Math.abs(vanState.speed) > 2.5) {
        setPrompt(`Stop the ${currentVehicleConfig().shortName} to unload`);
        holdProgress = 0;
        return;
      }
      setPrompt('Hold E to unload crate 808', holdProgress);
      if (interactHeld) {
        holdProgress += delta / HOLD_SECONDS;
        if (holdProgress >= 1) {
          holdProgress = 0;
          audio.cargoLatch();
          dispatch({ type: 'cargo-unloaded' });
        }
      } else {
        holdProgress = Math.max(0, holdProgress - delta * 1.4);
      }
      return;
    }
    if (mode === 'vehicle' && Math.abs(vanState.speed) < 2) {
      setPrompt('Press E to get out');
      if (interactPressed) exitVehicle();
      return;
    }
    setPrompt(null);
  }

  /**
   * Entering always starts from the authored framing, not from whatever the
   * player was looking at on foot. The cockpit then looks straight through the
   * windshield and chase starts on the known cab-side boom.
   */
  function resetVehicleOrbit() {
    orbitYaw = 0;
    orbitPitch = 0.22;
  }

  /**
   * Door-slide presentation, deliberately separate from simulation.
   *
   * A conversation, phone call, pause menu or mission card pauses the world by
   * returning early from the tick. That is right for physics and input, but the
   * seat transition also lives in that loop, so pausing mid-entry left
   * `seatEntry.elapsed` frozen at 0 and `canDrive` false for as long as the
   * dialogue stayed up — the van became undrivable until the mission restarted.
   * This runs under the pause instead; the vehicle, the input and the clock stay
   * exactly where the dialogue left them.
   */
  function advanceSeatTransition(delta) {
    let entryBlend = 1;
    if (seatEntry && playerMesh) {
      seatEntry.elapsed += delta;
      const raw = Math.min(1, seatEntry.elapsed / seatEntry.duration);
      const eased = raw * raw * (3 - 2 * raw);
      playerMesh.position.set(
        seatEntry.from.x + (seatEntry.to.x - seatEntry.from.x) * eased,
        seatEntry.from.y + (seatEntry.to.y - seatEntry.from.y) * eased,
        seatEntry.from.z + (seatEntry.to.z - seatEntry.from.z) * eased,
      );
      playerMesh.rotation.y = -seatEntry.side * 0.55 * (1 - eased);
      entryBlend = eased;
      if (raw >= 1) {
        playerMesh.position.set(seatEntry.to.x, seatEntry.to.y, seatEntry.to.z);
        playerMesh.rotation.set(0, 0, 0);
        // The body is inside; close the door it came through.
        closeVehicleDoor(vanMesh, seatEntry.door);
        seatEntry = null;
      }
    } else if (seatExit && playerMesh) {
      seatExit.elapsed += delta;
      const raw = Math.min(1, seatExit.elapsed / seatExit.duration);
      const eased = raw * raw * (3 - 2 * raw);
      playerMesh.position.set(
        seatExit.from.x + (seatExit.to.x - seatExit.from.x) * eased,
        seatExit.from.y + (seatExit.to.y - seatExit.from.y) * eased,
        seatExit.from.z + (seatExit.to.z - seatExit.from.z) * eased,
      );
      playerMesh.rotation.y = -seatExit.side * 0.55 * eased;
      entryBlend = 1 - eased;
      if (raw >= 1) {
        playerMesh.position.set(seatExit.to.x, seatExit.to.y, seatExit.to.z);
        playerMesh.rotation.set(0, -seatExit.side * 0.55, 0);
        const garage = garageVehicles(save);
        const record = garage.find((entry) => entry.id === activeVehicleType)
          || garage.find((entry) => entry.id === activeVehicleId(save));
        instrumentState.speed = 0;
        instrumentState.fuel = Number(record?.fuel) || 0;
        instrumentState.brake = 0;
        instrumentState.direction = 'N';
        instrumentState.engine = 'off';
        vanMesh?.userData?.updateInstruments?.(vanMesh, instrumentState);
        finishExit();
        return { entryBlend: 0, finished: true };
      }
    } else if (playerSeated && playerMesh) {
      // Keep the small driving lean once the door slide has finished. A rear
      // passenger sits square in the seat.
      playerMesh.position.z = currentSeat().z
        + (playerSeatId === 'driver' ? currentVehicleConfig().driverLean : 0);
    }
    return { entryBlend, finished: false };
  }

  function enterVehicle(seatId = 'driver', { continuing = false } = {}) {
    if (mode === 'vehicle' || furnitureSeat) return false;
    // Interior scenes carry no vehicle mesh. Refusing here keeps mode on
    // foot instead of stranding the loop in vehicle mode with nothing to drive.
    if (!playerMesh || !vanMesh) return false;
    livePickup.cancel();
    const crew=readCrewHangout(save);
    if(crew?.kind==='studio'&&crew.stage==='riding'&&crew.vehicleId===activeVehicleType&&crew.seatId===seatId){
      hud.showToast(CREW_HANGOUT_CONTACTS[crew.contactId].name+' is riding in that seat.',3);
      return false;
    }
    const requested = seatFor(seatId) || seatFor('driver') || currentDriverSeat();
    mode = 'vehicle';
    resetVehicleOrbit();
    cameraDistance = engine.profile === 'pc' ? 7.2 : 6.0;
    if (!continuing) audio.door();
    audio.startEngine();
    syncPlayerToVan();
    playerSeatId = requested.id || 'driver';
    // The chosen door is already swinging while the body starts its slide, so
    // the player never walks through paint. A van registers no doors and this
    // is a no-op.
    if (!continuing) openVehicleDoor(vanMesh, requested.door);
    seatPlayerInVan(playerSeatId);
    setVehicleCamera('chase', { announce: false });
    // A short slide from the open door into the chosen seat. It is parented to
    // the vehicle, so the entry continues to follow it if it is nudged.
    const config = currentVehicleConfig();
    const seat = seatFor(playerSeatId) || currentDriverSeat();
    const side = seatSide(seat);
    const fitY = seatedBodyY(seat);
    if (continuing) {
      seatEntry = null;
      seatExit = null;
      if (playerMesh) playerMesh.position.set(seat.x, fitY, seat.z + (playerSeatId === 'driver' ? config.driverLean : 0));
      return true;
    }
    seatEntry = {
      elapsed: 0,
      duration: config.entry.duration,
      side,
      door: seat.door || null,
      from: { x: side * Math.abs(config.entry.fromX), y: seat.y, z: seat.z },
      to: {
        x: seat.x,
        y: fitY,
        z: seat.z + (playerSeatId === 'driver' ? config.driverLean : 0),
      },
    };
    if (playerMesh) {
      playerMesh.position.set(seatEntry.from.x, seatEntry.from.y, seatEntry.from.z);
      playerMesh.rotation.set(0, -side * 0.55, 0);
    }
    if (!livePad) hud.showToast?.('Vehicle camera · CHASE · C / CAM to change', 2.4);
    return true;
  }

  function finishExit() {
    const target = seatExit?.world;
    if (!target) return false;
    // The door closes behind the body, not before it: the closing animation
    // keeps running in the scene after the player is back on foot.
    closeVehicleDoor(vanMesh, seatExit.door || currentSeat().door);
    footYaw = vanState.heading;
    player = { ...player, x: target.x, z: target.z, heading: vanState.heading, speed: 0 };
    footState = { x: player.x, y: player.y || 0, z: player.z, vy: 0, grounded: true };
    mode = 'foot';
    arcadeRace.cancel();arcadeStunts.clear();
    // The E press that started the exit must not immediately re-enter the van
    // when the on-foot interaction pass runs later in this same frame.
    interactPressed = false;
    standPlayer();
    audio.stopEngine();
    cameraDistance = defaultFraming(sceneForMission(currentMissionId)).distance;
    setVehicleCamera('chase', { announce: false });
    if (playerMesh) playerMesh.visible = true;
    return true;
  }

  function exitVehicle() {
    if (mode !== 'vehicle' || seatExit || seatEntry) return false;
    vehiclePadExit.cancel();
    // Step out on the kerb side, then resolve against the nearest wall. The
    // local offset is vehicle configuration, so a wider vehicle exits wider.
    const config = currentVehicleConfig();
    const exitSeat = currentSeat();
    let exitSide = seatSide(exitSeat);
    let exitLocalX = exitSide * Math.abs(config.exit.x);
    let door = exitSeat.door;
    const exitX = vanState.x + exitLocalX * Math.cos(vanState.heading);
    const exitZ = vanState.z - exitLocalX * Math.sin(vanState.heading);
    const solids = solidColliders({ ownVehicle: false });
    let resolved = resolveObstacles({ x: exitX, z: exitZ, speed: 0 }, solids, PLAYER_RADIUS);
    const homeBay = sceneInfo?.garage?.bay;
    if (currentSceneId === 'scene-family-home' && homeBay && vanState.x >= homeBay.minX &&
        vanState.x <= homeBay.maxX && vanState.z >= homeBay.minZ - 0.5 && vanState.z <= 5.6) {
      // The generic road exit can push a capsule through the outside wall.
      // In the bay, choose a grounded landing with an unobstructed path and
      // use the opposite door if the driver's side really is too tight.
      const minStep = (config.collision.halfWidth ?? config.collision.radius) + PLAYER_RADIUS + 0.10;
      const maxStep = Math.max(minStep, Math.abs(config.exit.x));
      const bounds = sceneInfo.bounds;
      let landing = null;
      for (const side of [exitSide, -exitSide]) {
        for (const step of [maxStep, (maxStep+minStep)/2, minStep]) {
          const local = side*step;
          const point = {x:vanState.x+local*Math.cos(vanState.heading),z:vanState.z-local*Math.sin(vanState.heading)};
          if (point.x<bounds.minX+PLAYER_RADIUS || point.x>bounds.maxX-PLAYER_RADIUS ||
              point.z<bounds.minZ+PLAYER_RADIUS || point.z>bounds.maxZ-PLAYER_RADIUS ||
              !groundAt(footSurfaces,point.x,point.z,{feetY:0})) continue;
          // Ignore the player's own shell but never pass through walls/fixtures.
          const clear = [0.25,0.5,0.75,1].every(f => !blockedByCapsule(solids,
            vanState.x+(point.x-vanState.x)*f,vanState.z+(point.z-vanState.z)*f,0));
          if (clear) {landing={point,side,local};break;}
        }
        if (landing) break;
      }
      if (!landing) {
        hud.showToast('Not enough room to open a door. Reposition the car and try again.', 3);
        return false;
      }
      resolved = landing.point;
      if (landing.side !== exitSide) door=config.seats?.find(s=>seatSide(s)===landing.side)?.door || null;
      exitSide = landing.side;
      exitLocalX = landing.local;
    }
    if (!playerMesh || !playerSeated) {
      footYaw = vanState.heading;
      player = { ...player, x: resolved.x, z: resolved.z, heading: vanState.heading, speed: 0 };
      footState = { x: player.x, y: player.y || 0, z: player.z, vy: 0, grounded: true };
      mode = 'foot';
      catalogPlayer.stop('car');
      audio.stopEngine();
      cameraDistance = defaultFraming(sceneForMission(currentMissionId)).distance;
      setVehicleCamera('chase', { announce: false });
      standPlayer();
      if (playerMesh) playerMesh.visible = true;
      return true;
    }
    // Slide the seated body out through the open door before detaching it. The
    // old instant detach put the standing body on the kerb while the camera was
    // still cutting away from the seat. A rear passenger uses the rear door and
    // the wider rear exit point instead of the driver's.
    const seat = currentSeat();
    if (door) openVehicleDoor(vanMesh, door);
    seatExit = {
      elapsed: 0,
      duration: config.exit.duration,
      side: exitSide,
      door: door || null,
      from: { x: playerMesh.position.x, y: playerMesh.position.y, z: playerMesh.position.z },
      to: { x: exitLocalX, y: seat.y, z: seat.z },
      world: { x: resolved.x, z: resolved.z },
    };
    catalogPlayer.stop('car');
    audio.door();
    return true;
  }

  function syncPlayerToVan() {
    if (mode !== 'vehicle') return;
    player.x = vanState.x;
    player.z = vanState.z;
    player.heading = vanState.heading;
    footYaw = player.heading;
  }

  function updateActionOpening(kind,payload={}) {
    const result=callbacks.onActionOpening?.(kind,payload);
    if(result?.ok) { save=result.save; hud.setSave(save); }
    return result;
  }

  function activateActionOpening(position) {
    if (readActionOpening(save)?.state!=='armed' || currentMissionId || mode!=='foot') return;
    const result=updateActionOpening('porch-exit',{position});
    if(result?.ok) actionOpeningArrival=true;
  }

  function actionOpeningObjective(delta) {
    const scene=sceneInfo;
    const offsetZ=scene?.familyPlotOffsetZ??0;
    const point={ ...CHESTER_ACTION_POINT,z:CHESTER_ACTION_POINT.z+offsetZ };
    const show=onChesterLot() && readActionOpening(save)?.state==='pending' &&
      !currentMissionId && distance(player,point)<34;
    if(actionOpeningScene && (actionOpeningScene.parent!==scene.root || !show)) {
      actionOpeningScene.visual.group.removeFromParent();
      engine.disposeScene(actionOpeningScene.visual.group);
      actionOpeningScene=null;
    }
    if(!show) return false;
    if(!actionOpeningScene){
      const arrival=actionOpeningArrival;
      actionOpeningScene={parent:scene.root,visual:buildChesterActionScene(scene.root,{
        offsetZ,arriving:arrival,reduced:reduceItemMotion(),
      }),announced:!arrival};
      actionOpeningArrival=false;
    }
    const event=actionOpeningScene;
    event.visual.update(delta);
    if(event.visual.ready()&&!event.announced){
      event.announced=true;
      audio.blip?.(112,.21,'triangle',.045);
      hud.showSubtitle('Static Order runner','Mic, court, or course? Pick one.',3.5);
    }
    if(!event.visual.ready()||mode!=='foot'||distance(player,point)>point.radius||
        furnitureSeat||seatEntry||seatExit||hud.phoneOpen||hud.dialogueOpen||hud.paused||cultureOpen()||
        cinematicPlayer?.active||furnitureBuild||streetballPanel||studioConsoleOpen||sequencerOpen) return false;
    setPrompt('A / ACT / E · Static Order curb challenge');
    if(!interactPressed||actionOpeningBusy)return true;
    interactPressed=false;
    clearCultureInput();
    actionOpeningBusy=true;
    const boundScene=scene.root;
    void hud.choose({
      speaker:'Static Order runner',
      line:'You outside now. Mic, court, or course?',
      detail:'Optional. No wager in this conversation, and you can keep packing.',
      options:[...ACTION_OPENING_CHOICES.map(choice=>({id:choice.id,label:choice.label,detail:choice.line})),
        {id:'later',label:'Not now · keep Moving Day going'}],
    }).then(choice=>{
      if(destroyed||sceneInfo?.root!==boundScene||!ACTION_OPENING_CHOICES.some(row=>row.id===choice))return;
      const result=updateActionOpening('choose',{choice});
      if(!result?.ok){ hud.showToast(result?.reason||'Your choice wasn’t saved. The invitation is still here.',4); return; }
      if(choice==='cypher'){
        showCulture('cypher',{...point,id:'chester',sceneId:currentSceneId,curbOpening:true});
      }else if(choice==='pickup'){
        const court=sceneInfo.streetballVenues?.find(row=>row.id==='chester-court');
        if(court){
          navTarget={...court,label:'Chester Park Pickup · optional 1v1'};
          drawMap();
          syncPhone();
        }
        hud.showToast('Chester Park Pickup · walk to the marked court. Stakes are optional game credits.',6);
      }else{
        hud.togglePhone(true,'garage');
        callbacks.onPhone?.('exit78Trial');
      }
    }).finally(()=>{ actionOpeningBusy=false; });
    return true;
  }

  function nearbyChesterShopDoor(){
    if(mode!=='foot'||!onChesterLot()||currentMissionId||hud.phoneOpen||
        hud.paused||hud.dialogueOpen||furnitureSeat||cinematicPlayer?.active||cultureOpen())return null;
    return sceneInfo.chesterShops?.find(site=>distance(player,site.door)<=site.door.radius)??null;
  }

  // Re-read the actual scene and counter at confirmation; the phone/UI cannot
  // supply a location or a payout. Both connected Chester coordinate frames
  // use the existing scene's translated walk-in shop service anchors.
  function chesterErrandContext(){
    const site=sceneInfo?.chesterShops?.find(row=>insideChesterShop(row,player)&&distance(player,row.service)<=row.service.radius);
    return {sceneId:currentSceneId,mode,onChesterLot:onChesterLot(),siteId:site?.id||null,
      inside:!!site,nearService:!!site,day:cityDay,hour:cityHour,
      free:!destroyed&&!currentMissionId&&!pendingWorldMission&&!awaitingStarterGarageDeparture(save)&&!furnitureSeat&&!cinematicPlayer?.active&&!cultureOpen()};
  }

  function errandWaitContext(site){
    const current=chesterErrandContext();
    return {...current,siteId:site?.id||null,nearDoor:!!site&&distance(player,site.door)<=site.door.radius,
      inside:!!site&&insideChesterShop(site,player),nearService:!!site&&distance(player,site.service)<=site.service.radius};
  }
  function stopChesterErrandWait(message){
    if(!chesterErrandWait)return;
    chesterErrandWait=null;
    if(message)hud.showToast(message,3.5);
  }
  function offerChesterErrandWait(site){
    const wait=chesterErrandWaitOffer(save,errandWaitContext(site));
    if(!wait)return false;
    if(chesterErrandWait){
      setPrompt('Waiting for '+site.title+' · '+wait.openingLabel+' · Move / ACT to cancel');
      if(interactPressed){interactPressed=false;stopChesterErrandWait('Waiting cancelled · parcel unchanged.');}
      return true;
    }
    setPrompt('Press E / X · Wait at '+site.title+' · opens '+wait.openingLabel);
    if(interactPressed&&!chesterShopPurchaseOpen){
      interactPressed=false;clearCultureInput();chesterShopPurchaseOpen=true;
      const scene=sceneInfo;
      void hud.choose({speaker:site.title,controllerChoice:true,line:'Closed · '+wait.label+' · opens '+wait.openingLabel,
        detail:'Fast-forward game time while waiting here. Normal city-day settlement rules still apply; no errand payment yet. Move or ACT to stop.',
        options:[{id:'wait',label:'Wait until opening · '+wait.openingLabel},{id:'cancel',label:'Not now · keep exploring'}],
      }).then(answer=>{
        if(answer!=='wait'||scene!==sceneInfo||destroyed)return;
        const fresh=chesterErrandWaitOffer(save,errandWaitContext(site));
        if(!fresh)return;
        clearCultureInput();
        chesterErrandWait={site,scene,opening:fresh.opening};
        hud.showToast('Waiting · '+fresh.label+' · opens '+fresh.openingLabel,4);
      }).finally(()=>{chesterShopPurchaseOpen=false;});
    }
    return true;
  }
  function chesterShopCheckout(site,stillAtCounter){
    const info=chesterShopInfo(site,{hour:cityHour,day:cityDay});
    if(!info?.open){if(!offerChesterErrandWait(site))setPrompt('Service closed · '+site.title+' · '+info?.hours);return true;}
    const errandOptions=chesterErrandChoices(save,chesterErrandContext());
    setPrompt('Press E / A · '+site.action+' · $'+info.cost+' game cash'+(errandOptions.length?' · Local errand':''));
    if(interactPressed&&!chesterShopPurchaseOpen){
      interactPressed=false;clearCultureInput();chesterShopPurchaseOpen=true;
      void hud.choose({speaker:site.title,controllerChoice:true,line:info.detail,
        detail:'Use $'+info.cost+' game cash for this '+info.minutes+' minute activity'+(errandOptions.length?', or select a local errand?':'?'),
        options:[{id:'order',label:'Confirm · $'+info.cost},...errandOptions,{id:'cancel',label:'Cancel · pay nothing'}],
      }).then(answer=>{
        if(answer==='cancel'||!answer||destroyed||!stillAtCounter())return;
        const result=answer==='order'?callbacks.onChesterShopOrder?.(site.activity,{day:cityDay,hour:cityHour}):
          errandOptions.some(option=>option.id===answer)?callbacks.onChesterErrand?.(answer):null;
        if(result?.ok){save=result.save;hud.setSave(save);syncPhone();}
        if(result?.line||result?.reason)hud.showToast(result.line||result.reason,4);
      }).finally(()=>{chesterShopPurchaseOpen=false;});
    }
    return true;
  }

  function syncChesterRehearsalPlaque(){
    const plaque=sceneInfo?.root?.getObjectByName('chester-sign-second-spin-practice-earned');
    if(plaque)plaque.visible=readChesterRehearsal(save).first!=null;
  }

  function openChesterRehearsal(site,point){
    if(sequencerOpen||chesterRehearsalPanel||!callbacks.onChesterRehearsal)return;
    const atScene=sceneInfo;
    const activeRun=run;
    const activeScene=currentSceneId;
    const practice=readChesterRehearsal(save);
    sequencerOpen=true;
    chesterRehearsalPanel=mountSequencer({
      root:hud.overlayRoot||container,audio,initial:practice.last,venue:'SECOND SPIN RECORDS · CHESTER, SC',
      heading:'Second Spin Practice Desk',defaultTitle:'Second Spin — Practice',
      saveLabel:'Keep practice take',practice:{mixes:CHESTER_PRACTICE_MIXES},
      onSave:payload=>{
        if(destroyed||atScene!==sceneInfo||!stillLive(activeRun,activeScene)||mode!=='foot'||currentSceneId!==CHESTER_ARCH_RECORDS||
            distance(player,point)>point.radius||!chesterShopInfo(site,{hour:cityHour,day:cityDay})?.open)
          return {ok:false,reason:'Return to Second Spin’s practice desk during shop hours.'};
        const result=callbacks.onChesterRehearsal(payload);
        if(result?.ok){
          save=result.save;
          hud.setSave(save);syncPhone();syncChesterRehearsalPlaque();
          const cast=npcs.find(row=>row.data.pilotNpc?.id==='keon')?.data.pilotNpc;
          if(cast&&pilotCastProgress(save).active?.id===cast.encounter.id){
            // A replayed older duplicate is not necessarily the latest take
            // Keon will inspect after a reload. Credit only the actual saved
            // latest take, and only when it has a genuine kick lane cue.
            if(readChesterRehearsal(save).last?.id===result.take?.id&&pilotKickIndex(result.take)>=0)
              commitCarolinasCast(cast,'checkpoint',{checkpoint:'keep-kick-practice-take'});
          }
          if(result.line)hud.showToast(result.line,4);
        }
        return result;
      },
      onClose:()=>{
        chesterRehearsalPanel=null;sequencerOpen=false;
        engine.renderer.domElement.focus?.();
      },
    });

  }

  function chesterWalkInShopObjective(){
    if(mode!=='foot'||!onChesterLot()||currentMissionId||hud.phoneOpen||hud.dialogueOpen||
        hud.paused||cultureOpen()||furnitureSeat||furnitureBuild||streetballPanel||studioConsoleOpen||
        cinematicPlayer?.active)return false;
    const scene=sceneInfo;
    const inside=scene.chesterShops?.find(site=>insideChesterShop(site,player)&&distance(player,site.service)<=site.service.radius);
    if(inside)return chesterShopCheckout(inside,()=>scene===sceneInfo&&insideChesterShop(inside,player)&&
      distance(player,inside.service)<=inside.service.radius);
    const site=nearbyChesterShopDoor();
    if(!site)return false;
    const door=interiorDoors.find(row=>row.id===site.doorId);
    if(!door)return false;
    const info=chesterShopInfo(site,{hour:cityHour,day:cityDay});
    const leaving=insideChesterShop(site,player);
    if(!leaving&&!info?.open){
      if(!offerChesterErrandWait(site))setPrompt('Closed · '+site.title+' · '+info?.hours);
      return true;
    }
    if(!leaving&&(door.open<.78||elapsed>=(door.walkInUntil??-Infinity))) {
      setPrompt('Press E / X · Open '+site.title+' door');
    }else {
      setPrompt('Walk through · '+(leaving?'Exit '+site.title:'Enter '+site.title));
    }
    if(interactPressed){interactPressed=false;door.walkInUntil=elapsed+5;}
    return true;
  }

  function sceneCypherSpots(){
    const base=ACT2_CYPHER_SPOTS.filter(spot=>spot.sceneId===currentSceneId);
    const flash=chesterCourthouseCypher(currentSceneId,sceneInfo);
    return flash?[...base,flash]:base;
  }

  function nearbyChesterFlashCypher(){
    if(mode!=='foot'||!footState.grounded||currentMissionId||pendingWorldMission||furnitureSeat||
       hud.paused||hud.phoneOpen||hud.dialogueOpen||cinematicPlayer?.active||furnitureBuild||
       studioConsoleOpen||sequencerOpen||streetballPanel||awaitingStarterGarageDeparture(save)||cultureOpen())return null;
    const spot=chesterCourthouseCypher(currentSceneId,sceneInfo);
    return spot&&distance(player,spot)<=spot.radius?spot:null;
  }

  function chesterStreetOffset() { return sceneInfo?.street?.root?.position.z || 0; }

  function releaseChesterRace() {
    chesterRaceView?.dispose();
    chesterRaceView=null;
    chesterRace=null;
    chesterRaceResult=null;
  }

  function chesterRaceStartCandidate() {
    if (!sceneInfo?.connectedChester || !chesterRaceView || chesterRace || arcadeRace.active ||
        mode!=='vehicle' || playerSeatId!=='driver' || !playerSeated || seatEntry || seatExit ||
        vehiclePadExit.stopping || hud.paused || hud.phoneOpen || hud.dialogueOpen || currentMissionId ||
        awaitingStarterGarageDeparture(save) || readRide(save).active || readCrewHangout(save)?.stage==='riding' ||
        save.world?.sideHustles?.active || darkDaysDrive) return null;
    return nearbyChesterRace(vanState,{offsetZ:chesterStreetOffset()});
  }

  function chesterRaceObjectives(delta) {
    if (!sceneInfo?.connectedChester || !chesterRaceView) return false;
    const driver=mode==='vehicle'&&playerSeatId==='driver'&&!seatEntry&&!seatExit;
    const eligible=driver&&!currentMissionId&&!awaitingStarterGarageDeparture(save)&&
      !readRide(save).active&&readCrewHangout(save)?.stage!=='riding'&&!darkDaysDrive;
    if(chesterRace){
      const before=chesterRace.status;
      const config=currentVehicleConfig();
      const r=config.collision.halfWidth??config.collision.radius;
      const len=(config.collision.halfLength??1.3)+r;
      const turn=Math.abs(Math.sin(vanState.heading)),side=Math.abs(Math.cos(vanState.heading));
      const dx=len*turn+r*side,dz=len*side+r*turn;
      const obstacle={minX:vanState.x-dx,maxX:vanState.x+dx,minZ:vanState.z-dz,maxZ:vanState.z+dz};
      const walkers=sceneInfo?.sidewalkLife?.crossingTraffic?.().pedestrians||[];
      chesterRace=stepChesterRace(chesterRace,{active:eligible,position:vanState,dt:delta,
        obstacles:[...trafficObstacleBoxes({includeRival:false}),obstacle,...walkers.map(p=>({
          minX:p.x-.4,maxX:p.x+.4,minZ:p.z-.4,maxZ:p.z+.4,
        }))]});
      if (before==='countdown'&&chesterRace.status==='live') audio.blip?.(840,.12,'triangle',.12);
      if (['won','lost','aborted'].includes(chesterRace.status)){
        const result=chesterRace;
        chesterRaceResult={id:result.id,status:result.status,choice:result.choice,
          elapsed:result.elapsed,reason:result.reason,rivalFinished:result.rivalFinished};
        chesterRace=null;
        chesterRaceView.sync(null);
        if (result.status==='won') audio.success?.();
        hud.showToast(result.status==='won'?'Chester race won':result.status==='lost'?'Chester race · rival wins':
          result.reason==='false-start'?'Race canceled · wait for the countdown':'Chester race canceled',3);
        drawMap();
        return true;
      }
      chesterRaceView.sync(chesterRace,vanState,cityHour>=19.25||cityHour<6.75);
      setPrompt(null);
      // Do not steal B/Y exit, or the existing E exit while stopped, once
      // the race starts. It is canceled once the player leaves the driver seat.
      if(interactPressed&&before==='live'&&Math.abs(vanState.speed)<1.5){
        interactPressed=false;
        exitVehicle();
      }
      return true;
    }
    const start=chesterRaceStartCandidate();
    if(!eligible||!start)return false;
    setPrompt((livePad?'[X]':'Press E')+' · Start '+start.label);
    if(interactPressed){
      const candidate=createChesterRace(start.id,vanState,{offsetZ:chesterStreetOffset()});
      const box=chesterRivalBox(candidate);
      // Never instantiate the rival around a through car or Jordan.
      if(box&&trafficObstacleBoxes({includeRival:false}).some(other=>
        other.minX<box.maxX && other.maxX>box.minX && other.minZ<box.maxZ && other.maxZ>box.minZ)){
        hud.showToast('Wait for traffic to clear the starting lane.',2.5);
      }else{
        chesterRace=candidate;
        chesterRaceResult=null;
        chesterRaceView.sync(chesterRace,vanState,cityHour>=19.25||cityHour<6.75);
        drawMap();
      }
      interactPressed=false;
    }
    return true;
  }

  function localChesterValetSites() {
    return valetSitesForScene(currentSceneId,sceneInfo).filter(site=>
      site.id==='chester-driveway'||site.id==='motors-yard');
  }

  function chesterValetObjectives() {
    if (mode!=='foot'||currentMissionId||awaitingStarterGarageDeparture(save)||readRide(save).active||
        readCrewHangout(save)?.stage==='riding'||furnitureSeat||playerSeated||seatEntry||seatExit||
        !footState.grounded||furnitureBuild||familyMeal.active||kitchenActive()||hud.phoneOpen||
        hud.paused||hud.dialogueOpen||streetballPanel||cultureOpen()) return false;
    const site=localChesterValetSites().find(row=>
      Math.abs(player.y||0)<.55 && distance(player,valetStation(row))<=1.38);
    if(!site)return false;
    const id=activeVehicleId(save);
    if(!garageVehicles(save).some(vehicle=>vehicle.id===id))return false;
    const ledger=readValet(save);
    const parked=vanMesh&&id===activeVehicleType&&Math.abs(vanState.speed)<.25&&
      distance(vanState,site.bay)<=VALET_PARK_TOLERANCE;
    const canSummon=!vanMesh&&!ledger.checkedOut&&Boolean(ledger.stored[id]);
    if(!parked&&!canSummon)return false;
    setPrompt('Press E · '+(parked?'Valet park':'Valet collect')+' · '+site.label);
    if(!interactPressed)return true;
    interactPressed=false;
    const kind=parked?'store':'summon';
    valetAction(kind,{id,siteId:site.id});
    return true;
  }

  function cultureObjectives() {
    if (mode !== 'foot' || currentMissionId || furnitureSeat || streetballPanel || cultureOpen()) return false;
    const spot = sceneCypherSpots().find(spot=>distance(player,spot)<=spot.radius);
    if (!spot) return false;
    if(spot.flash&&!nearbyChesterFlashCypher())return false;
    setPrompt(spot.flash ? `X / ACT / E · ${spot.label}` : `Press E · ${spot.label}`);
    if(interactPressed){
      if(spot.flash){interactPressed=false;clearCultureInput();enterPlazaDuel(spot);}
      else showCulture('cypher',spot);
    }
    return true;
  }

  function openChesterAnnexBeatPads() {
    if(sequencerOpen||currentSceneId!==CHESTER_ARCH_STUDIO)return;
    sequencerOpen=true;
    const activeScene=sceneInfo;
    mountSequencer({
      root:hud.overlayRoot||container,audio,
      venue:'STUDIO 808 CHESTER ANNEX · PRACTICE ONLY',heading:'Annex Beat Pads',
      defaultTitle:'Chester — Practice',reviewLabel:'Audition the beat',saveLabel:'Finish practice',
      onSave(){if(sceneInfo===activeScene)hud.showToast('Practice complete. No release or career charge.',3);},
      onClose(){sequencerOpen=false;engine.renderer.domElement.focus?.();},
    });
  }

  function syncCarolinasCastPilot() {
    if(currentMissionId)return;
    const placed=npcs.filter(row=>row.data.pilotNpc);
    const eligible=plans=>plans.filter(row=>row.sceneId===currentSceneId&&distance(player,row.position)<=30&&
      !placed.some(npc=>npc.data.id===row.id));
    const options={sceneId:currentSceneId,colliders:sceneInfo.colliders,surfaces:footSurfaces,focus:player};
    const core=eligible(CAROLINAS_CAST_PILOT), extended=eligible(EXTENDED_CAST_PILOTS);
    const additions=[...(core.length?pilotCastPlacements({...options,plans:core}):[]),
      ...(extended.length?pilotCastPlacements({...options,plans:extended,registry:EXTENDED_CAST_PILOT_REGISTRY}):[])];
    // One draw/animation budget across both catalogues, not four each.
    for(const {npc,position} of additions.slice(0,Math.max(0,4-placed.length))) {
      npcs.push(makeNpc({id:npc.id,name:npc.name,position,heading:position.heading,pilotNpc:npc}));
    }
  }

  function commitCarolinasCast(npc,type,extra={}) {
    const result=callbacks.onCarolinasCastEvent?.(npc.id,{type,...extra},
      {sceneId:currentSceneId,venueId:npc.encounter.venueId});
    if(!result?.ok)return false;
    save=result.save;
    hud.setSave(save);
    if(result.completed){
      const plan=extendedPilotPlan(npc.id);
      hud.showToast(npc.id==='tasha-barber'?'Mirror Check complete · comparison recorded.':plan?plan.note:npc.encounter.title+' complete · '+(npc.id==='keon'?'rehearsal cue':npc.id==='uncle-ray'?'porch cue card':npc.id==='trey-v'?'comparison cue card':npc.id==='bowser'?'bass meter cue card':npc.id==='pachino'?'private master cue card':npc.id==='lord-g'?'South End receipt':npc.id===KEON_VAULT.actor?'stage cue card':npc.id===NYCE_PICKUP.actor?'pickup guide':'field plan')+' saved.',4);
    }
    return true;
  }

  function openTreyAudition(npc,step,live) {
    const take=TREY_TAKES[step], checkpoint=treyCheckpoint(step);
    if(!take||!checkpoint||sequencerOpen||!live())return;
    const activeRun=run,activeScene=currentSceneId;
    sequencerOpen=true;
    mountSequencer({
      root:hud.overlayRoot||container,audio,initial:take,venue:'STUDIO 808 · TWO-TAKE LATE NIGHT',
      heading:take.title,defaultTitle:take.title,saveLabel:'Confirm audition',
      practice:{referenceOnly:true},
      onSave:payload=>{
        if(!live()||!stillLive(activeRun,activeScene)||!completedTreyAudition(step,payload)||
          !commitCarolinasCast(npc,'checkpoint',{checkpoint}))
          return {ok:false,reason:'The full audition could not be saved. Return to Trey V and try again.'};
        hud.showToast(step===0?'Take A heard · talk to Trey for the second loop.':'Take B heard · tell Trey which leaves the hook clear.',4);
        return {ok:true};
      },
      onClose:()=>{sequencerOpen=false;engine.renderer.domElement.focus?.();},
    });
  }

  function openSkylineHook(npc) {
    const activeScene=sceneInfo,activeRun=run;
    const live=()=>{
      const active=pilotCastProgress(save).active;
      return !destroyed&&sceneInfo===activeScene&&stillLive(activeRun,KEON_VAULT.scene)&&
        mode==='foot'&&footState.grounded&&distance(player,KEON_VAULT.mark)<=KEON_VAULT.radius&&
        active?.id===KEON_VAULT.id&&active.step===1;
    };
    if(sequencerOpen||!live())return;
    sequencerOpen=true;
    mountSequencer({
      root:hud.overlayRoot||container,audio,initial:SKYLINE_GUIDE,venue:'THE VAULT · REHEARSAL ONLY',
      heading:KEON_VAULT.title,saveLabel:'Keep this audition',
      practice:{editStep:SKYLINE_PICKUP,instructions:'Turn on Melody step 6, then play the full original guide loop. No recording or release.'},
      onSave:payload=>{
        if(!live()||!completedSkylineAudition(payload))
          return {ok:false,reason:'Turn on Melody step 6 and audition the whole guide from the rehearsal mark.'};
        if(!commitCarolinasCast(npc,'checkpoint',{checkpoint:KEON_VAULT.checkpoints[1]}))
          return {ok:false,reason:'The rehearsal could not be saved. Try again.'};
        hud.showToast('Pickup auditioned · return to Keon for your stage cue card.',4);
        return {ok:true};
      },
      onClose:()=>{sequencerOpen=false;engine.renderer.domElement.focus?.();},
    });
  }

  function openNycePickup(npc,step,desk,shop){
    const activeScene=sceneInfo,activeRun=run;
    const live=()=>{
      const active=pilotCastProgress(save).active;
      return !destroyed&&sceneInfo===activeScene&&stillLive(activeRun,CHESTER_ARCH_RECORDS)&&mode==='foot'&&
        footState.grounded&&distance(player,desk)<=desk.radius&&chesterShopInfo(shop,{hour:cityHour,day:cityDay})?.open&&
        active?.id===NYCE_PICKUP.id&&active.step===step;
    };
    if(!NYCE_PICKUP.checkpoints[step]||sequencerOpen||!live())return;
    sequencerOpen=true;
    mountSequencer({
      root:hud.overlayRoot||container,audio,venue:'SECOND SPIN · BEFORE THE DOWNBEAT',
      heading:'Before the Downbeat',defaultTitle:'Second Spin — Reference',
      saveLabel:step===0?'Confirm cue':'Confirm pickup marker',
      practice:{referenceOnly:true,...(step===1?{pickupMarker:NYCE_PICKUP.marker}:{}),
        instructions:step===0?'Play the existing original reference through one full loop, then confirm the cue.':
          'Play the existing reference through one full loop. Mark the step immediately before the next downbeat (Step 1). No instrument notes change.'},
      onSave:payload=>{
        if(!live()||!validNycePickupProof(step,payload)||!commitCarolinasCast(npc,'checkpoint',{checkpoint:NYCE_PICKUP.checkpoints[step]}))
          return {ok:false,reason:'Finish the requested cue at the open Second Spin practice desk.'};
        if(step===0)hud.showToast('Practice deck cued · open the pickup marker at the desk.',3.5);
        return {ok:true};
      },
      onClose:()=>{sequencerOpen=false;engine.renderer.domElement.focus?.();},
    });
  }

  function openPachinoReference(npc,step,desk,shop) {
    const reference=PACHINO_REFERENCES[step], activeScene=sceneInfo, activeRun=run;
    const live=()=>!destroyed&&activeScene===sceneInfo&&stillLive(activeRun,'scene-chester-second-spin')&&
      mode==='foot'&&distance(player,desk)<=desk.radius&&chesterShopInfo(shop,{hour:cityHour,day:cityDay})?.open;
    if(!reference||sequencerOpen||!live())return;
    sequencerOpen=true;
    mountSequencer({
      root:hud.overlayRoot||container,audio,initial:reference,venue:'SECOND SPIN · STAR CAROLINA MASTER PRINT',
      heading:reference.title,defaultTitle:reference.title,saveLabel:'Confirm audition',
      practice:{referenceOnly:true,mixes:[reference.mix]},
      onSave:payload=>{
        if(!live()||!completedPachinoAudition(step,payload)||
          !commitCarolinasCast(npc,'checkpoint',{checkpoint:reference.checkpoint}))
          return {ok:false,reason:'Finish the full reference audition at the open Second Spin desk.'};
        hud.showToast(step===0?'Reference A heard · run Reference B next.':'Both references heard · report back to Pachino.',4);
        return {ok:true};
      },
      onClose:()=>{sequencerOpen=false;engine.renderer.domElement.focus?.();},
    });
  }

  function bowserTrunkObjective(delta) {
    if(currentSceneId!=='scene-neighborhood'||!sceneInfo?.motorsYard)return false;
    const nearBay=distance(player,BOWSER_BAY.car)<19;
    let demo=sceneInfo.bowserTrunkDemo;
    if(!nearBay&&!demo)return false;
    const active=pilotCastProgress(save).active;
    const testing=active?.id==='tgg-cast-1086:bowser'&&!currentMissionId;
    if(demo&&(!testing||!nearBay)){
      sceneInfo.colliders=sceneInfo.colliders.filter(row=>row!==demo.collider);
      demo.root.removeFromParent();engine.disposeScene(demo.root);sceneInfo.bowserTrunkDemo=null;demo=null;
    }
    if(!testing||!nearBay)return false;
    if(!demo&&mode==='foot'){
      const site=bowserDemoSite(footSurfaces,solidColliders(),vanMesh?vanState:null);
      if(site&&distance(player,site)>2.8){
        demo=sceneInfo.bowserTrunkDemo=buildBowserTrunkDemo(site);
        demo.wantsOpen=active.step>0;
        sceneInfo.root.add(demo.root);sceneInfo.colliders.push(demo.collider);
      }
    }
    const atMeter=mode==='foot'&&footState.grounded&&distance(player,BOWSER_BAY.mark)<=BOWSER_BAY.radius;
    if(!demo){
      if(!atMeter)return false;
      setPrompt('Keep the demo bay clear · stand behind the mark and park your car away.');
      return true;
    }
    demo.tick(delta);
    if(!atMeter||hud.dialogueOpen||hud.paused||hud.phoneOpen||cultureOpen()||sequencerOpen||photoMode){
      demo.meter=null;
      return false;
    }
    if(active.step===3){
      setPrompt('Return to Bowser · Test A 48 Hz / Test B 32 Hz');
      return true;
    }
    const npc=npcs.find(row=>row.data.pilotNpc?.id==='bowser')?.data.pilotNpc;
    if(!npc)return false;
    if(active.step===0){
      if(!demo.wantsOpen){
        setPrompt('Press E · Open the demo trunk');
        if(interactPressed){interactPressed=false;clearCultureInput();demo.wantsOpen=true;audio.cargoLatch?.();}
      }else{
        setPrompt('Opening the parked demo trunk',demo.open);
        if(demo.open>=.99&&commitCarolinasCast(npc,'checkpoint',{checkpoint:'open-demo-trunk'}))
          hud.showToast('Demo trunk open · take both meter readings.',3);
      }
      return true;
    }
    const test=BOWSER_TONES[active.step-1];
    if(!test||demo.open<.9)return false;
    if(!demo.meter){
      setPrompt('Press E · Measure test '+test.label);
      if(interactPressed){
        interactPressed=false;clearCultureInput();
        demo.meter={test,elapsed:0};audio.unlock?.();audio.blip?.(test.hz,BOWSER_TONE_SECONDS,'sine',.065);
      }
      return true;
    }
    const meter=demo.meter;
    meter.elapsed+=Math.max(0,delta);
    setPrompt('Measuring test '+test.label+' · '+test.hz+' Hz',Math.min(1,meter.elapsed/BOWSER_TONE_SECONDS));
    if(meter.elapsed>=BOWSER_TONE_SECONDS){
      demo.meter=null;
      if(commitCarolinasCast(npc,'checkpoint',{checkpoint:test.checkpoint}))hud.showToast('Test '+test.label+' measured '+test.hz+' Hz.',3);
    }
    return true;
  }

  const lordGActor=getAuthoredCastNpc('lord-g');
  function lordGActive(){
    if(currentMissionId||(currentSceneId!==LORD_G_RUN.startScene&&currentSceneId!==LORD_G_RUN.endScene))return null;
    const active=pilotCastProgress(save).active;
    return active?.id===LORD_G_RUN.id?active:null;
  }
  function noteLordGDrive(previous,linkId){
    const active=lordGActive();
    if(!active||mode!=='vehicle'||playerSeatId!=='driver'||seatEntry||seatExit)return;
    const checkpoint=lordGCheckpoint(active.step,{sceneId:currentSceneId,driven:true,vehicle:vanState,previous,linkId});
    if(checkpoint&&commitCarolinasCast(lordGActor,'checkpoint',{checkpoint})&&active.step===2)
      hud.showToast('South End curb reached · get out and take the reference to the gold mark.',4);
  }
  function lordGDispatchVehicle(){
    if(currentSceneId!==LORD_G_RUN.startScene||mode!=='foot'||hud.dialogueOpen||hud.phoneOpen||hud.paused||
       !vanMesh||!lordGActive()||distance(player,LORD_G_RUN.dispatch)<1.58||
       distance(player,LORD_G_RUN.leaveBay)>9||distance(player,vanState)>3.5)return false;
    setPrompt('Press E · Get in for the South End delivery');
    if(interactPressed){interactPressed=false;enterVehicle('driver');}
    return true;
  }
  function lordGDropObjective(){
    if(mode!=='foot'||currentSceneId!==LORD_G_RUN.endScene||hud.dialogueOpen||hud.phoneOpen||hud.paused||
       photoMode||cultureOpen()||!vanMesh||distance(player,LORD_G_RUN.drop)>LORD_G_RUN.drop.radius)return false;
    if(lordGActive()?.step!==3)return false;
    if(!lordGParked(vanState)){setPrompt('Park your car in the marked South End curb bay first.');return true;}
    setPrompt('Press E · Hand over the South End reference');
    if(!interactPressed)return true;
    interactPressed=false;clearCultureInput();
    const room=sceneInfo;
    void hud.choose({speaker:'South End receiving desk',line:'The reference is here. Log it against Lord-G’s dispatch?',
      options:[{id:'deliver',label:'Log the reference'},{id:'leave',label:'Not now'}],controllerChoice:true}).then(answer=>{
      if(answer!=='deliver'||destroyed||sceneInfo!==room||lordGActive()?.step!==3)return;
      const checkpoint=lordGCheckpoint(3,{sceneId:currentSceneId,mode,vehicle:vanState,player,interact:true});
      if(checkpoint)commitCarolinasCast(lordGActor,'checkpoint',{checkpoint});
    });
    return true;
  }

  let castGroundMarker=null;
  function carolinasCastObjective(walking) {
    if(castGroundMarker&&castGroundMarker.parent!==sceneInfo?.root)castGroundMarker=null;
    if(currentMissionId||mode!=='foot'||!footState.grounded||hud.dialogueOpen||hud.phoneOpen||
      hud.paused||cultureOpen()||cinematicPlayer?.active||furnitureSeat||furnitureBuild||
      studioConsoleOpen||sequencerOpen||livePickup.active||!callbacks.onCarolinasCastEvent)return false;
    const coreActive=pilotCastProgress(save).active, extendedActive=extendedPilotProgress(save).active;
    const reach=id=>extendedPilotPlan(id)?.reach||1.55;
    const actor=npcs.find(row=>row.data.pilotNpc&&distance(player,row.mesh.position)<reach(row.data.id))||
      (coreActive&&npcs.find(row=>row.data.pilotNpc?.encounter.id===coreActive.id&&
        CAROLINAS_CAST_PILOT.some(plan=>plan.id===row.data.id&&plan.markers[coreActive.step])));
    if(castGroundMarker)castGroundMarker.visible=false;
    if(!actor)return false;
    const npc=actor.data.pilotNpc, extension=extendedPilotPlan(npc.id);
    const active=extension?(extendedActive?.id===npc.id?{id:npc.encounter.id}:extendedActive):coreActive;
    const view=extension?extendedPilotView(save,npc.id):pilotCastView(save,npc.id);
    const plan=extension||CAROLINAS_CAST_PILOT.find(row=>row.id===npc.id);
    if(plan?.markers?.[active?.step]&&active?.id===npc.encounter.id) {
      const marker=plan.markers[active.step];
      let ring=castGroundMarker;
      if(!ring&&marker){
        ring=new THREE.Mesh(new THREE.RingGeometry(.43,.51,20),new THREE.MeshBasicMaterial({color:0xebcb80,side:THREE.DoubleSide}));
        ring.name='tgg-cast-ground-marker';ring.rotation.x=-Math.PI/2;sceneInfo.root.add(ring);castGroundMarker=ring;
      }
      if(ring&&marker){
        const foot=groundAt(footSurfaces,marker.x,marker.z,{feetY:0});
        ring.position.set(marker.x,(foot?.top||0)+.025,marker.z);
        ring.visible=true;
        const checkpoint=foot?.surface.tag===plan.groundTag
          ?pilotCastCheckpointAt(save,npc.id,{...player,grounded:footState.grounded,moving:walking}):null;
        if(checkpoint){
          const ok=commitCarolinasCast(npc,'checkpoint',{checkpoint});
          if(ok){
            const next=pilotCastProgress(save).active;
            ring.visible=Boolean(next&&plan.markers[next.step]);
            if(next&&npc.id==='coach-darnell')hud.showToast('First marker clear · follow the paint to the far marker.',2.5);
            if(next&&npc.id===KEON_VAULT.actor)hud.showToast('Rehearsal mark reached · open the guide right here.',3);
            if(next&&npc.id==='uncle-ray'){
              audio.cue?.('blip',{gain:.35});
              hud.showToast('On the porch mark · go back to Uncle Ray and call the entrance.',3);
            }
          }
        }
      }
      if(npc.id===KEON_VAULT.actor&&active.step===1&&distance(player,KEON_VAULT.mark)<=KEON_VAULT.radius){
        setPrompt('Press E · Rehearse the Skyline hook');
        if(interactPressed){interactPressed=false;clearCultureInput();openSkylineHook(npc);}
        return true;
      }
      if(distance(player,actor.mesh.position)>=reach(npc.id))return false;
    }
    setPrompt('Press E · Talk to '+npc.name);
    if(!interactPressed)return true;
    interactPressed=false;
    clearCultureInput();
    const bound=sceneInfo;
    const live=()=>!destroyed&&sceneInfo===bound&&mode==='foot'&&distance(player,actor.mesh.position)<reach(npc.id)+.1;
    const close={id:'leave',label:'Leave'};
    const personal=active?.id===npc.encounter.id;
    let choices=[], detail='';
    let take, beat;
    if(view.completed) {
      choices=[{id:'guide',label:extension?'Read completed challenge':npc.id==='keon'?'Review rehearsal cue marker':npc.id==='uncle-ray'?'Read your porch cue card':npc.id==='trey-v'?'Read your comparison cue card':npc.id==='bowser'?'Read your bass meter cue card':npc.id==='pachino'?'Read your private master cue card':npc.id==='lord-g'?'Read your South End receipt':npc.id===KEON_VAULT.actor?'Read your Skyline stage cue card':npc.id==='tasha-barber'?'Review your mirror check':npc.id===NYCE_PICKUP.actor?'Review your pickup guide':'Review field warm-up plan'}];
    } else if(personal&&npc.id==='keon'&&active.step===1){
      take=readChesterRehearsal(save).last;beat=pilotKickIndex(take);
      if(beat>=0){
        detail='Which step has the first kick in your saved take?';
        choices=[beat,(beat+2)%8,(beat+5)%8].sort((a,b)=>a-b).map(i=>({id:'kick-'+i,label:'Step '+(i+1)}));
      }
    } else if(personal&&npc.id===KEON_VAULT.actor){
      detail=['Walk through the gold rehearsal mark.','Open the guide at the mark. Add Melody step 6, then play the full loop.',
        'The guide is in the pocket. Want to mark this pickup on the stage cue card?'][active.step];
      const cancel={id:'cancel',label:'Cancel the Skyline rehearsal'};
      choices=active.step===2?[{id:'skyline-card',label:'Keep the Skyline stage cue'},cancel]:[cancel];
    } else if(personal&&npc.id===NYCE_PICKUP.actor){
      detail=active.step===0?'Cue the original reference at the Second Spin practice desk.':'Return to the practice desk and place the marker just before the downbeat.';
      choices=[{id:'cancel',label:'Cancel this practice'}];
    } else if(personal&&npc.id==='tasha-barber'){
      detail=npc.encounter.objective||'Open the posted style card and compare two previews.';
      choices=[{id:'mirror-preview',label:'Open style preview'},{id:'cancel',label:'Cancel this practice'}];
    } else if(personal&&npc.id==='lord-g'){
      detail=lordGDrivingHint(active.step,currentSceneId,vanState);
      choices=[{id:'cancel',label:'Cancel the South End run'}];
    } else if(personal&&npc.id==='pachino'){
      const cancel={id:'cancel',label:'Cancel the master print'};
      if(active.step===2){
        detail='Which reference leaves the same melody and tempo but trims the bass?';
        choices=[{id:'pachino-full',label:'Choose Reference A · Bass 100%'},{id:'pachino-trim',label:'Choose Reference B · Bass 55%'},cancel];
      }else{
        detail=active.step===3?'Return to the listening desk and print the private cue card.':'Use the Second Spin practice desk to audition both references.';
        choices=[cancel];
      }
    } else if(personal&&npc.id==='bowser'){
      const cancel={id:'cancel',label:'Cancel the trunk test'};
      if(active.step===3){
        detail='The reference needs 32 Hz. Which of your readings matches it?';
        choices=[{id:'bowser-test-a',label:'Choose test A · 48 Hz'},{id:'bowser-test-b',label:'Choose test B · 32 Hz'},cancel];
      }else{
        detail='Use the marked test position behind the parked blue coupe, not your own car.';
        choices=[cancel];
      }
    } else if(personal&&npc.id==='trey-v'){
      const cancel={id:'cancel',label:'Cancel the comparison'};
      if(active.step<2){
        detail=active.step===0?'Run the whole reference loop first.':'Listen for the chord that disappears before the hook.';
        choices=[{id:'trey-audition',label:active.step===0?'Audition Take A':'Audition Take B'},cancel];
      }else{
        detail='Which take leaves step five clear before the hook enters on six?';
        choices=[{id:'trey-take-a',label:'Keep Take A'},{id:'trey-take-b',label:'Keep Take B'},cancel];
      }
    } else if(personal&&npc.id==='uncle-ray'){
      const cancel={id:'cancel',label:'Cancel the rehearsal'};
      if(active.step===0){
        detail='Your notebook: leave two counts of space before the first line.';
        choices=[{id:'read-porch-cue',label:'Read the notebook cue'},cancel];
      }else if(active.step===1){
        detail='Walk through the gold porch mark, then come back to Ray.';
        choices=[cancel];
      }else{
        detail='Count it in for me. If we leave two counts clear, when do you enter?';
        choices=[{id:'porch-count-2',label:'Enter on two'},{id:'porch-count-3',label:'Enter on three'},{id:'porch-count-4',label:'Enter on four'},cancel];
      }
    } else if(personal) {
      detail=extension?view.objective:npc.id==='keon'?'At the practice desk, audition and keep a loop containing a kick.'
        :'Walk through the near marker, then follow the paint to the far marker.';
      choices=[{id:'cancel',label:'Cancel this practice'}];
    } else if(!coreActive&&!extendedActive) {
      choices=view.choices.map(({id,label})=>({id,label}));
    } else detail='Finish or cancel your other cast practice first.';
    void hud.choose({speaker:view.speaker,line:view.greeting,detail,options:[...choices,close],controllerChoice:true}).then(answer=>{
      if(!live())return;
      if(answer==='offer'&&npc.id==='lord-g'&&!i277Unlocked(save)){
        hud.showToast('The Exit 9 connector opens after your first night at 721 East.',4);
        return;
      }
      if(answer==='offer'&&commitCarolinasCast(npc,'offer'))hud.showToast(extension?extension.start:npc.dialogue.choices[0].line,4.5);
      if(answer==='guide'&&view.completed)hud.showToast(plan.note,6);
      if(answer==='mirror-preview'&&personal&&npc.id==='tasha-barber'){
        const compared=new Set();
        requestWardrobe({styles:CHESTER_CUTS,onRendered:frame=>{
          if(!live()||!wardrobePanel)return;
          let progress=pilotCastProgress(save).active;
          if(progress?.id!==npc.encounter.id)return;
          if(progress.step===0&&!commitCarolinasCast(npc,'checkpoint',{checkpoint:'open-style-preview'}))return;
          if(frame.selected&&CHESTER_CUTS.some(cut=>cut.id===frame.style))compared.add(frame.style);
          progress=pilotCastProgress(save).active;
          let complete=false;
          if(compared.size>=2&&progress?.id===npc.encounter.id&&progress.step===1)
            complete=commitCarolinasCast(npc,'checkpoint',{checkpoint:'compare-two-styles'});
          return {count:compared.size,complete};
        }});
      }
      if(answer==='skyline-card'&&personal&&npc.id===KEON_VAULT.actor)
        commitCarolinasCast(npc,'checkpoint',{checkpoint:KEON_VAULT.checkpoints[2]});
      if(npc.id==='pachino'&&personal){
        if(answer==='pachino-trim'&&commitCarolinasCast(npc,'checkpoint',{checkpoint:'choose-bass-trim'}))
          hud.showToast('Reference B selected · print your private cue card at the desk.',4);
        else if(answer==='pachino-full')hud.showToast('Reference A leaves bass at 100%. Choose the one that trims it.',4);
      }
      if(npc.id==='bowser'&&personal){
        if(answer==='bowser-test-b')commitCarolinasCast(npc,'checkpoint',{checkpoint:'identify-32hz'});
        else if(answer==='bowser-test-a')hud.showToast('A reads 48 Hz. Match the 32 Hz reference.',3);
      }
      if(npc.id==='trey-v'&&personal){
        if(answer==='trey-audition')openTreyAudition(npc,active.step,live);
        if(answer==='trey-take-b')commitCarolinasCast(npc,'checkpoint',{checkpoint:treyCheckpoint(2)});
        else if(answer==='trey-take-a')hud.showToast('Take A fills step five. Leave that space for the hook.',4);
      }
      if(npc.id==='uncle-ray'&&personal){
        if(answer==='read-porch-cue'&&commitCarolinasCast(npc,'checkpoint',{checkpoint:'read-notebook-cue'}))
          hud.showToast('Notebook marked · walk through the gold porch mark.',3);
        if(answer==='porch-count-3')commitCarolinasCast(npc,'checkpoint',{checkpoint:'practice-porch-count'});
        else if(answer==='porch-count-2'||answer==='porch-count-4')hud.showToast('Try again: leave two counts clear, then come in.',3);
      }
      if(answer==='cancel'&&personal&&commitCarolinasCast(npc,'cancel')){
        if(castGroundMarker)castGroundMarker.visible=false;
      }
      if(typeof answer==='string'&&answer.startsWith('kick-')&&beat>=0&&
         readChesterRehearsal(save).last?.id===take?.id){
        if(answer==='kick-'+beat)commitCarolinasCast(npc,'checkpoint',{checkpoint:'mark-kick-cue'});
        else hud.showToast('Not that step. Check the first raised square in the Kick lane.',4);
      }
    });
    return true;
  }

  function chesterArchitectureObjectives(){
    if(currentMissionId||mode!=='foot'||hud.dialogueOpen||hud.phoneOpen||cultureOpen()||cinematicPlayer?.active||
       furnitureSeat||studioConsoleOpen||recordingOpen||sequencerOpen)return false;
    const interior=sceneInfo?.chesterArchitectureInterior;
    if(interior){
      if(distance(player,interior.door)<=interior.door.radius){
        setPrompt('Press E · Return to Chester street');
        if(interactPressed){
          interactPressed=false;
          const checkpoint=chesterArchitectureReturn;
          chesterArchitectureReturn=null;
          if(!checkpoint||!restoreWorldPosition(checkpoint)?.ok)enterScene('scene-neighborhood');
          audio.door();
        }
        return true;
      }
      if(interior.id==='records'&&interior.practice&&distance(player,interior.practice)<=interior.practice.radius) {
        const shop=chesterShopSite('second-spin');
        const info=chesterShopInfo(shop,{hour:cityHour,day:cityDay});
        if(!info?.open){setPrompt('Service closed · Second Spin Practice Desk · '+(info?.hours||'shop hours'));return true;}
        const cast=pilotCastProgress(save).active;
        const nyce=cast?.id===NYCE_PICKUP.id?npcs.find(row=>row.data.pilotNpc?.id===NYCE_PICKUP.actor)?.data.pilotNpc:null;
        if(nyce){
          setPrompt(cast.step===0?'Press E · Cue Nyce’s practice deck':'Press E · Place your pickup marker');
          if(interactPressed){interactPressed=false;clearCultureInput();openNycePickup(nyce,cast.step,interior.practice,shop);}
          return true;
        }
        const pachino=cast?.id==='tgg-cast-1086:pachino'?
          npcs.find(row=>row.data.pilotNpc?.id==='pachino')?.data.pilotNpc:null;
        if(pachino&&cast.step!==2){
          const print=cast.step===3;
          setPrompt(print?'Press E · Print private master cue card':'Press E · Audition Reference '+(cast.step===0?'A':'B'));
          if(interactPressed){
            interactPressed=false;clearCultureInput();
            if(print)commitCarolinasCast(pachino,'checkpoint',{checkpoint:'print-reference-card'});
            else openPachinoReference(pachino,cast.step,interior.practice,shop);
          }
          return true;
        }
        setPrompt('Press E / X / A · Second Spin Practice Desk'+(readChesterRehearsal(save).first?' · First Local Practice':''));
        if(interactPressed&&callbacks.onChesterRehearsal){
          interactPressed=false;clearCultureInput();openChesterRehearsal(shop,interior.practice);
        }
        return true;
      }
      if(interior.id==='records'&&interior.service&&distance(player,interior.service)<=interior.service.radius){
        const scene=sceneInfo;
        return chesterShopCheckout({...chesterShopSite('second-spin'),action:'Check out a record at the counter'},
          ()=>scene===sceneInfo&&distance(player,interior.service)<=interior.service.radius);
      }
      if (interior.id==='studio' && interior.booth && distance(player,interior.booth)<=interior.booth.radius) {
        setPrompt('Press E · Open the vocal booth recorder');
        if(interactPressed){interactPressed=false;void openStudioConsole();}
        return true;
      }
      if (interior.id==='studio' && interior.beats && distance(player,interior.beats)<=interior.beats.radius) {
        setPrompt('Press E · Play the Chester Annex beat pads');
        if(interactPressed){interactPressed=false;openChesterAnnexBeatPads();}
        return true;
      }
      if(distance(player,interior.activity)<=interior.activity.radius){
        setPrompt(interior.id==='studio'?'Press E · Open the Studio 808 console':'Press E · Browse the Second Spin record crates');
        if(interactPressed){
          interactPressed=false;
          if(interior.id==='studio')void openStudioConsole();
          else {
            const bound=sceneInfo;
            void hud.choose({speaker:'Second Spin Records',line:'Which crate are you digging through?',controllerChoice:true,
              options:[...CHESTER_RECORD_CRATES.map(({id,label})=>({id,label})),{id:'leave',label:'Back to the shop'}],
            }).then(choice=>{
              if(destroyed||sceneInfo!==bound)return;
              const album=CHESTER_RECORD_CRATES.find(row=>row.id===choice);
              if(album){
                hud.showToast(album.note,5.6);
                const vickie=npcs.find(row=>row.data.id==='vickie-vinyl')?.data.pilotNpc;
                if(vickie&&distance(player,interior.activity)<=interior.activity.radius)
                  commitCarolinasCast(vickie,'record-crate',{crate:album.id});
              }
            });
          }
        }
        return true;
      }
      return false;
    }
    if(!['scene-neighborhood','scene-family-home'].includes(currentSceneId))return false;
    const outside=sceneInfo?.chesterArchitecture;
    if(!outside)return false;
    for(const [door,scene,label] of [[outside.recordsDoor,CHESTER_ARCH_RECORDS,'Second Spin Records'],
      [outside.studioDoor,CHESTER_ARCH_STUDIO,'Studio 808 Chester Annex']]){
      if(!door||distance(player,door)>door.radius)continue;
      setPrompt('Press E · Enter '+label);
      if(interactPressed){
        interactPressed=false;
        const checkpoint=worldPosition();
        if(!checkpoint){hud.showToast('Stand clear of the doorway before entering.',2.4);return true;}
        chesterArchitectureReturn=checkpoint;
        enterScene(scene);
        audio.door();
        hud.showTutorial(label+' · follow the aisle to the marked counter, or return to the door.',6.3);
      }
      return true;
    }
    return false;
  }

  function publicPlaceObjectives() {
    if (currentMissionId || mode!=='foot' || hud.dialogueOpen || hud.phoneOpen ||
        cinematicPlayer?.active || cultureOpen() || furnitureSeat) return false;
    for (const place of sceneInfo?.civicPlaces || sceneInfo?.chesterHeritage?.places || []) {
      if (distance(player,place)>place.radius) continue;
      setPrompt('Press E / X · '+place.action);
      if (interactPressed) {
        interactPressed=false;
        hud.showToast(place.text,8);
        audio.cue?.('clock',{gain:.35});
      }
      return true;
    }
    return false;
  }

  function chesterCityObjectives() {
    if(currentMissionId||cinematicPlayer?.active||cultureOpen()||hud.dialogueOpen||furnitureSeat)return false;
    if (mode==='foot'&&!hud.phoneOpen) {
      const interior=sceneInfo?.chesterKumlerInterior;
      const door=interior?.door||sceneInfo?.chesterKumlerDoor;
      if(door&&distance(player,door)<=door.radius){
        setPrompt(interior?'Press E / X · Return to East Chester':'Press E / X · Enter Kumler Hall');
        if(interactPressed){
          interactPressed=false;
          if(interior){
            const checkpoint=chesterKumlerReturn;
            chesterKumlerReturn=null;
            if(!checkpoint||!restoreWorldPosition(checkpoint)?.ok){
              enterScene('scene-neighborhood',{spawn:{...CHESTER_KUMLER_DOOR,z:CHESTER_KUMLER_DOOR.z+1.8,y:.095}});
            }
          }else{
            const checkpoint=worldPosition();
            if(!checkpoint)return true;
            chesterKumlerReturn=checkpoint;
            enterScene(CHESTER_KUMLER_SCENE);
          }
          audio.door();
        }
        return true;
      }
      const exhibit=(interior?.stories||sceneInfo?.eastChesterPlaces)?.find(place=>distance(player,place)<=place.radius);
      if(exhibit){
        setPrompt('Press E / X · '+(exhibit.action||exhibit.label));
        if(interactPressed){interactPressed=false;hud.showToast(exhibit.text,8);}
        return true;
      }
    }
    if(currentSceneId===CHESTER_STATE_PARK_SCENE_ID&&mode==='foot'&&distance(player,CHESTER_PARK_RUN_REGISTER)<=CHESTER_PARK_RUN_REGISTER.radius){
      setPrompt('Press E · Chester Park timed 5K / marathon');
      if(interactPressed){
        interactPressed=false;
        const boundScene=sceneInfo;
        void hud.choose({
          speaker:'Chester State Park',line:'Time a clockwise lap run.',
          detail:'Simulated 5K and marathon distances · no career entry fee or reward.',
          options:[{id:'fiveK',label:'Start 5K'},{id:'marathon',label:'Start marathon'},{id:'cancel',label:chesterParkRun?'Cancel timer':'Leave'}],
        }).then(choice=>{
          if(destroyed||sceneInfo!==boundScene||distance(player,CHESTER_PARK_RUN_REGISTER)>CHESTER_PARK_RUN_REGISTER.radius)return;
          if(choice==='cancel'){chesterParkRun=null;return;}
          const started=createChesterParkRun(choice,player);
          if(started){chesterParkRun=started;hud.showToast('Timer running · follow the loop clockwise.',3.2);}
        });
      }
      return true;
    }
    if(currentSceneId===CHESTER_STATE_PARK_SCENE_ID&&mode==='foot'&&distance(player,CHESTER_STATE_PARK_SPAWN)<2.2){
      setPrompt('Press E · Return to the Chester trailhead');
      if(interactPressed){
        interactPressed=false;
        const back=chesterParkReturn;chesterParkReturn=null;
        if(back)restoreWorldPosition(back);
        else enterScene('scene-neighborhood',{spawn:CHESTER_PARK_GATE});
      }
      return true;
    }
    if(currentSceneId===CHESTER_STATE_PARK_SCENE_ID&&chesterParkRun){
      const run=chesterParkRun;
      const label=run.target==='fiveK'?'5K':'Marathon';
      const distanceLabel=(run.meters/1000).toFixed(2)+' / '+(run.targetMeters/1000).toFixed(2)+' km';
      setPrompt(label+(run.status==='finished'?' finished · ':' · ')+distanceLabel+' · '+Math.floor(run.elapsed)+'s');
      return true;
    }
    if(currentSceneId!=='scene-neighborhood')return false;
    const park=sceneInfo?.parkGate;
    if(park&&mode==='foot'&&footState.grounded&&distance(player,park)<=park.radius){
      setPrompt('Press E · Enter Chester State Park');
      if(interactPressed){
        interactPressed=false;
        chesterParkReturn=worldPosition()||null;
        enterScene(CHESTER_STATE_PARK_SCENE_ID);
      }
      return true;
    }
    const wash=sceneInfo?.carWash;
    if(wash&&mode==='vehicle'&&playerSeatId==='driver'&&!seatEntry&&!seatExit&&wash.isInBay(vanState)){
      const rinse=wash.snapshot();
      if(rinse.remaining>0)setPrompt('Palmetto Car Wash · Rinsing');
      else setPrompt('Press E · Rinse vehicle · Free');
      if(interactPressed){
        interactPressed=false;
        if(wash.start(vanState,vanMesh))audio.blip?.(410,.16,'sine',.07);
      }
      return true;
    }
    const barber=sceneInfo?.chesterBarber;
    if(barber&&mode==='foot'&&footState.grounded&&distance(player,barber)<=barber.radius){
      const open=chesterBarberOpen(cityHour);
      setPrompt(open?'Press E · Chester Barbershop':'Chester Barbershop · Opens at 9:00');
      if(interactPressed){
        interactPressed=false;
        if(open){
          const boundScene=sceneInfo;
          void hud.choose({speaker:'Chester Barbershop',line:'What are we doing today?',
            detail:'The posted price is deducted from your in-game cash.',
            options:[...CHESTER_CUTS.map(cut=>({id:cut.id,label:cut.label+' · $'+cut.price})),{id:'cancel',label:'Leave'}],
          }).then(answer=>{
            const cut=CHESTER_CUTS.find(row=>row.id===answer);
            if(!cut||destroyed||sceneInfo!==boundScene||mode!=='foot'||distance(player,barber)>barber.radius)return;
            const result=callbacks.onChesterHaircut?.(cut.id,{hour:cityHour,total:cut.price,confirm:true});
            if(result?.ok&&result.save){save=result.save;hud.setSave(save);publicApi.setAvatar?.(save.profile.avatar);syncPhone();}
            hud.showToast(result?.message||result?.reason||'The haircut was not saved.',3.7);
          });
        }
      }
      return true;
    }
    return false;
  }

  function motorsYardObjectives() {
    const bay = [sceneInfo?.motorsYard, sceneInfo?.bypassMotorsCounter]
      .find(point=>point && distance(player,point)<=point.radius);
    if(!bay || mode!=='foot' || currentMissionId || furnitureSeat ||
        distance(player,bay)>bay.radius || cultureOpen()) return false;
    setPrompt(bay===sceneInfo.bypassMotorsCounter?'Press E to open TGG Motors Yard · Bypass repairs and rims':
      sceneInfo.connectedChester?'Press E to open TGG Motors Yard · repairs, rims and dyno':'Press E to open TGG Motors Yard · repairs and rims');
    if (interactPressed) {
      interactPressed=false;
      clearCultureInput();
      syncPhone();
      hud.togglePhone(true,'garage');
    }
    return true;
  }

  function clearCrewGuest() {
    if(crewGuest){
      if(liveDialogue?.npc===crewGuest)endLiveDialogue();
      if(crewGuest.hiddenOriginal)crewGuest.hiddenOriginal.visible=crewGuest.originalVisible;
      const index=npcs.indexOf(crewGuest);
      if(index>=0)npcs.splice(index,1);
      disposeNpc(crewGuest);
    }
    crewGuest=null;crewGuestKey=null;
  }

  function crewDinerPoint() {
    const order=sceneInfo?.diningSpot?.order;
    return order ? {x:order.x-1.8,z:order.z-0.65} : null;
  }

  function crewGuestLocation(plan) {
    if(chesterCrewHangoutSpec(plan.kind)&&sceneInfo?.connectedChester)return sceneInfo.chesterSocial?.hangoutSite?.(plan.kind)?.guestStart||null;
    if(plan.kind==='diner'&&currentSceneId==='scene-venue-meridian-diner')return crewDinerPoint();
    if(plan.kind==='pickup'&&currentSceneId==='scene-district'&&!streetballPanel){
      const court=sceneInfo?.streetballVenues?.find(x=>x.id==='west-end-court');
      return court ? {x:court.x-1.1,z:court.z+1.45} : null;
    }
    if(plan.kind==='studio'&&currentSceneId==='scene-district'&&plan.stage==='planned'){
      const diner=venueById('meridian-diner').entrance;
      return {x:diner.x+1.1,z:diner.z+1.8};
    }
    return null;
  }

  function syncCrewGuest(delta) {
    const plan=readCrewHangout(save);
    const local=chesterCrewHangoutSpec(plan?.kind);
    const place=plan&&!currentMissionId&&!readRide(save).active?crewGuestLocation(plan):null;
    const inside=plan?.kind==='studio'&&plan.stage==='riding'&&currentSceneId==='scene-district'&&
      !currentMissionId&&!readRide(save).active&&vanMesh&&activeVehicleType===plan.vehicleId;
    const seat=inside?seatFor(plan.seatId):null;
    const key=(place||seat)?currentSceneId+'/'+plan.id+'/'+(local?plan.kind:plan.stage):null;
    if(key!==crewGuestKey){
      clearCrewGuest();
      if(!key)return;
      const contact=CREW_HANGOUT_CONTACTS[plan.contactId];
      const original=local?npcs.find(npc=>npc.data.id===plan.contactId)?.mesh:null;
      const data={id:original?'chester-crew:'+plan.contactId:plan.contactId,householdId:original?plan.contactId:null,castId:contact.castId||plan.contactId,character:contact.character,
        name:contact.name,position:place||player,barks:[]};
      if(plan.contactId==='dante-story'){
        // The Story Bible supplies a name, but not a final visual model or voice.
        // A temporary meetup marker avoids repurposing the unrelated racer rig.
        const mesh=new THREE.Group();
        mesh.name='dante-meetup-marker';
        const dot=new THREE.Mesh(new THREE.OctahedronGeometry(.19),new THREE.MeshBasicMaterial({color:0x57d9ba}));
        dot.position.y=seat ? .7 : 1.1;
        mesh.add(dot);mesh.position.set(data.position.x,0,data.position.z);engine.scene.add(mesh);
        crewGuest={data,mesh,visual:null};
      } else crewGuest=makeNpc(data);
      if(local){
        crewGuest.localSite=sceneInfo.chesterSocial.hangoutSite(plan.kind);
        crewGuest.localArrived=false;
        if(original){
          crewGuest.hiddenOriginal=original;
          crewGuest.originalVisible=original.visible;
          original.visible=false;
        }
      }
      crewGuestKey=key;
      if(seat){
        vanMesh.add(crewGuest.mesh);
        const fit=currentVehicleConfig().seatFit;
        crewGuest.mesh.position.set(seat.x,(Number(seat.y)||0)+(Number(fit?.proceduralBodyY??fit?.bodyY)||0),seat.z);
        crewGuest.mesh.rotation.set(0,0,0);
      } else npcs.push(crewGuest);
    }
    if(seat&&crewGuest)animateAvatar(crewGuest.mesh,{speed:0,time:elapsed+delta,pose:'sit',poseWeight:1});
    if(crewGuest?.localSite){
      const guest=crewGuest, site=guest.localSite, target=site.guestApproach;
      if(guest.hiddenOriginal)guest.hiddenOriginal.visible=false;
      const p=guest.mesh.position, dx=target.x-p.x,dz=target.z-p.z,gap=Math.hypot(dx,dz);
      if(!guest.localArrived){
        const step=Math.min(gap,Math.max(0,delta)*1.25),scale=gap>0?step/gap:0;
        const x=p.x+dx*scale,z=p.z+dz*scale;
        if(mode!=='foot'||Math.hypot(player.x-x,player.z-z)>.65||gap<.05){
          p.x=x;p.z=z;
          p.y=groundAt(footSurfaces,x,z,{feetY:p.y||0})?.top??0;
          if(gap>.015)guest.mesh.rotation.y=Math.atan2(dx,dz);
          if(plan.contactId!=='dante-story')animateAvatar(guest.visual?.fallback||guest.mesh,{speed:gap>.04?1.25:0,time:elapsed,delta});
          if(gap<=step+.02)guest.localArrived=true;
        }
      }
    }
  }

  function crewHangoutObjectives() {
    const plan=readCrewHangout(save);
    if(!plan || currentMissionId || readRide(save).active || furnitureApproach || familyMeal.active || hud.dialogueOpen)return false;
    if(chesterCrewHangoutSpec(plan.kind)&&mode==='foot'&&footState.grounded&&crewGuest?.localSite){
      const site=crewGuest.localSite, gap=distance(player,crewGuest.mesh.position);
      const shortLabel=plan.kind==='chester'?'the patio':'the Chester Counter booth';
      if(plan.stage==='planned'&&!furnitureSeat&&gap<=2.0){
        if(!crewGuest.localArrived){setPrompt(crewGuest.data.name+' is walking over to '+shortLabel);return true;}
        setPrompt('Press E · Meet '+crewGuest.data.name+' at '+shortLabel);
        if(interactPressed){
          interactPressed=false;
          if(applyCrewAction('meet',{id:plan.id},{gap,onFoot:true,arrived:true})){
            const line=CHESTER_CREW_LINES[plan.contactId];
            if(line)presentConversation({npcId:crewGuest.data.id,speaker:crewGuest.data.name,line,duration:3.4});
          }
        }
        return true;
      }
      if(plan.stage==='met'&&!furnitureSeat&&!furnitureApproach){
        if(liveDialogue?.npc===crewGuest){
          setPrompt('Listen to '+crewGuest.data.name+' · E to skip');
          return true;
        }
        if(playerIdentityStatus==='loading')return false;
        if(!sceneInfo.chesterSocial.hangoutSeatClear(plan.kind)){
          if(distance(player,{x:site.seat.approachX,z:site.seat.approachZ})<=1.45){
            setPrompt('Give the seated guest space to stand');
            return true;
          }
          return false;
        }
        const seat=availableFurnitureSeat([site.seat],player,solidColliders());
        if(seat){
          setPrompt('Press E to sit in the '+site.seatLabel);
          if(interactPressed){interactPressed=false;startFurnitureSeat(seat);}
          return true;
        }
        return offerFurnitureApproach([site.seat]);
      }
      return false;
    }
    if(plan.kind==='diner'&&currentSceneId==='scene-venue-meridian-diner'&&mode==='foot'&&crewGuest){
      const gap=distance(player,crewGuest.mesh.position);
      if(plan.stage==='planned'&&!furnitureSeat&&gap<=1.65){
        setPrompt('Press E to meet '+crewGuest.data.name);
        if(interactPressed){
          interactPressed=false;
          if(applyCrewAction('meet',{id:plan.id},{gap,onFoot:true})&&crewGuest.data.id!=='dante-story')
            presentConversation({npcId:crewGuest.data.id,speaker:crewGuest.data.name,line:'Glad you made it. Pull up a chair.'});
        }
        return true;
      }
    }
    if(plan.kind!=='studio'||currentSceneId!=='scene-district'||mode!=='vehicle'||!playerSeated||
       playerSeatId!=='driver'||seatEntry||seatExit||Math.abs(vanState.speed)>0.75)return false;
    if(plan.stage==='planned'){
      const seat=(currentVehicleConfig().seats||[]).find(s=>s.id!=='driver');
      const gap=distance(vanState,venueById('meridian-diner').entrance);
      if(!seat||gap>15||!crewGuest)return false;
      setPrompt('Press E to pick up '+crewGuest.data.name+' for Studio 808');
      if(interactPressed){
        interactPressed=false;
        if(applyCrewAction('board',{id:plan.id},{gap,driver:true,stopped:true,vehicleId:activeVehicleType,seatId:seat.id}))
          routeCrewHangout();
      }
      return true;
    }
    const gap=distance(vanState,venueById('studio-808').entrance);
    if(plan.stage==='riding'&&activeVehicleType===plan.vehicleId&&gap<=15){
      setPrompt('Press E to drop off '+CREW_HANGOUT_CONTACTS[plan.contactId].name+' at Studio 808');
      if(interactPressed){
        interactPressed=false;
        if(applyCrewAction('dropoff',{id:plan.id},{gap,driver:true,stopped:true,vehicleId:activeVehicleType})){
          clearCrewGuest();
          exitVehicle();
        }
      }
      return true;
    }
    return false;
  }

  function closeSparring() {
    if (!sparring) return false;
    const match=sparring; sparring=null;
    match.panel?.remove();
    match.root.removeFromParent();
    engine.disposeScene(match.root);
    if (playerMesh===match.playerMesh) playerMesh.visible=match.wasVisible;
    keys.clear(); keyInteractHeld=false; interactHeld=false; interactPressed=false;
    padInteractLatch=gameplayPad(connectedGamepad()).interact;
    if (!destroyed) engine.renderer.domElement.focus?.();
    return true;
  }

  function mountSparringLandmarks() {
    if (!sceneInfo?.root) return;
    for (const point of SPARRING_SPOTS) {
      const y=groundAt(footSurfaces,point.x,point.z,{feetY:0})?.top ?? 0;
      const marker=new THREE.Group();
      marker.name=point.id+'-marker';
      marker.position.set(point.x,y,point.z);
      const rim=new THREE.Mesh(new THREE.RingGeometry(1.02,1.065,24),
        new THREE.MeshBasicMaterial({color:'#ee996b'}));
      rim.rotation.x=-Math.PI/2;
      rim.position.y=.021;
      marker.add(rim);
      if (!point.difficulty) {
        const mat=new THREE.Mesh(new THREE.CircleGeometry(1.01,24),
          new THREE.MeshStandardMaterial({color:'#424956',metalness:0,roughness:.89}));
        mat.rotation.x=-Math.PI/2;
        mat.position.y=.014;
        mat.receiveShadow=true;
        marker.add(mat);
      }
      if (typeof document!=='undefined' && !providedEngine) {
        const sign=signBoard(point.title,'E / X · EXHIBITION',
          {width:2.45,height:.55,color:'#ffe5b8',background:'#282930'});
        sign.position.set(0,1.24,-1.22);
        marker.add(sign);
      }
      sceneInfo.root.add(marker);
    }
  }

  function sparringObjectives() {
    if (mode !== 'foot' || currentSceneId !== 'scene-district' || currentMissionId ||
        pendingWorldMission || furnitureSeat || liveDialogue || cinematicPlayer?.active ||
        coopPeers.length || !footState.grounded) return false;
    const spot=SPARRING_SPOTS.find(point=>distance(player,point)<=point.radius);
    if (!spot) return false;
    setPrompt('Press E · '+spot.title+' · '+spot.label);
    if (!interactPressed) return true;
    interactPressed=false; interactHeld=false; keyInteractHeld=false; keys.clear();
    const ground=groundAt(footSurfaces,spot.x,spot.z,{feetY:player.y||0});
    const y=ground?.top ?? (player.y||0);
    const game=createSparring(spot);
    game.prime(connectedGamepad());
    const panel=mountSparringPanel({host:hud.overlayRoot||container, game, close:closeSparring});
    if (!panel) return true;
    const root=new THREE.Group(); root.name=spot.id+'-exhibition';
    root.position.set(spot.x,y,spot.z);
    const ring=new THREE.Mesh(new THREE.RingGeometry(.99,1.03,28),
      new THREE.MeshBasicMaterial({ color:'#ef9a6c', transparent:true, opacity:.75, depthWrite:false }));
    ring.rotation.x=-Math.PI/2; ring.position.y=.012; root.add(ring);
    const model=(avatar,label)=> {
      const actor=buildStudioCharacter(avatar,{ detail:engine.settings.mobile?'mobile':'hero' });
      actor.name=label; root.add(actor); return actor;
    };
    const jordan=model(withStreetballGearAppearance(save.profile?.avatar || {},save),'sparring-jordan');
    const rival=model({name:spot.opponent, skin:spot.difficulty?'deep-brown':'umber',
      hair:spot.difficulty?'locs':'buzz',outfit:spot.difficulty?'executive':'street'},'sparring-rival');
    jordan.position.x=-.60; jordan.rotation.y=Math.PI/2;
    rival.position.x=.60; rival.rotation.y=-Math.PI/2;
    const wasVisible=playerMesh.visible; playerMesh.visible=false;
    engine.scene.add(root);
    sparring={game,panel,root,jordan,rival,spot,playerMesh,wasVisible,
      anchor:{x:spot.x,y,z:spot.z}, previous:null};
    setPrompt(null);
    return true;
  }

  function presentSparring(delta,time) {
    if (!sparring) return false;
    const match=sparring;
    match.game.frame(delta,connectedGamepad());
    const state=match.game.snapshot();
    const previous=match.previous;
    if (previous && state.opponent < previous.opponent) {
      streetActionReactions.pulse('spar',match.spot,.88);
      callbacks.onSparringReaction?.({ scene:currentSceneId,x:match.spot.x,z:match.spot.z,phase:'hit' });
    }
    if (previous && !previous.result && state.result) {
      streetActionReactions.pulse('spar',match.spot,1);
      callbacks.onSparringReaction?.({ scene:currentSceneId,x:match.spot.x,z:match.spot.z,phase:'finish' });
    }
    match.previous=state;
    match.panel.update(state);
    const reduced=reduceItemMotion();
    const pulse=reduced?0:Math.sin(Math.PI*THREE.MathUtils.clamp(state.flash,0,1));
    animateAvatar(match.jordan,{ time:reduced?0:time });
    animateAvatar(match.rival,{ time:reduced?0:time+1.4 });
    const rig=match.jordan.userData.rig,rival=match.rival.userData.rig;
    rig.arms[0].rotation.x=-.55; rig.arms[1].rotation.x=-.50;
    rig.elbows[0].rotation.x=.76; rig.elbows[1].rotation.x=.76;
    rival.arms[0].rotation.x=-.50; rival.arms[1].rotation.x=-.50;
    rival.elbows[0].rotation.x=.75; rival.elbows[1].rotation.x=.75;
    if (state.action==='guard') match.jordan.position.z=-pulse*.14;
    else {
      match.jordan.position.z=0;
      const hand=state.action==='hook'?1:0;
      rig.arms[hand].rotation.x-=pulse*.7;
      rig.elbows[hand].rotation.x-=pulse*.43;
      rig.root.rotation.y=pulse*.20;
    }
    if (state.phase==='tell' && !reduced) rival.root.rotation.y=Math.sin(time*8)*.16;
    else rival.root.rotation.y=0;
    if (state.action==='guard') rig.root.rotation.y=0;
    match.jordan.position.x=-.6+(state.action==='guard'?0:pulse*.13);
    match.rival.position.x=.6+(state.phase==='open'?pulse*.12:0);
    return true;
  }

  function streetballObjectives() {
    if (mode !== 'foot' || currentMissionId || furnitureSeat || streetballPanel) return false;
    const spot = sceneInfo?.streetballVenues?.find(entry => distance(player, entry) <= entry.radius);
    if (!spot) return false;
    setPrompt('Press E · ' + (spot.kind === 'court' ? 'Play ' : 'Enter ') + spot.label);
    if (!interactPressed) return true;
    const courtLife = sceneInfo?.streetballCourtLife;
    const chesterLive = spot.id==='chester-court'&&Boolean(courtLife?.chesterView);
    const padX = typeof gamepadXActFrame === 'boolean' ? gamepadXActFrame :
      Boolean(connectedGamepad()?.buttons?.[2]?.pressed);
    interactPressed = false; keys.clear(); keyInteractHeld = false; interactHeld = false;
    if(chesterLive){setPrompt(null);endLiveDialogue();}
    const restoreChesterPlayer=()=>{
      if(chesterCourtFrame?.player)chesterCourtFrame.player.visible=chesterCourtFrame.visible;
      chesterCourtFrame=null;
    };
    const close = () => {
      restoreChesterPlayer();
      streetballPanel = null; keys.clear(); keyInteractHeld = false; interactHeld = false;
      interactPressed = false;
      if (!destroyed) engine.renderer.domElement.focus?.();
    };
    if (spot.kind === 'court') {
      courtLife?.setLook?.(withStreetballGearAppearance(save.profile?.avatar, save));
      const plan=readCrewHangout(save);
      const crewGuest=spot.id==='west-end-court' && plan?.kind==='pickup' && !readRide(save).active
        ? {id:plan.id,contactId:plan.contactId,name:CREW_HANGOUT_CONTACTS[plan.contactId].name} : null;
      streetballPanel = openStreetballCourt({
        crewGuest,
        courtId: spot.courtId || (spot.id === 'chester-court' ? 'chester' : 'west-end'),
        label: spot.label, save, onClose: close,
        onLeagueRestart: () => {
          const result=callbacks.onProAmRestart?.();
          if(result?.ok){save=result.save;hud.setSave(save);}
          return result;
        },
        onStake: game => {
          const result = callbacks.onStreetballStake?.(game);
          if (result?.ok) save = result.save;
          return result;
        },
        live3d: Boolean(courtLife), chesterLive, instantTip:chesterLive&&padX,
        onMatch: game => {
          courtLife?.setGame(game);
          streetballLiveCourt=game&&courtLife ? courtLife.cameraFocus : null;
          if(chesterLive&&game&&!chesterCourtFrame){
            chesterCourtFrame={life:courtLife,player:playerMesh,visible:playerMesh?.visible,framed:false};
            if(playerMesh)playerMesh.visible=false;
          }else if(chesterLive&&!game){
            restoreChesterPlayer();
            courtLife.update(0);
          }
        },
        onMadeShot: ({pan,id,shotStyle})=>{
          foley.interaction('basketball-swish',{pan,id});
          if (shotStyle==='dunk') streetActionReactions.pulse('dunk',spot);
        },
        onFinish: (game) => {
          const result = callbacks.onStreetballFinish?.(game,{...freeCityCallContext(),sceneId:currentSceneId});
          if (result?.ok && result.save) {
            save = result.save; hud.setSave(save);
            if(result.extendedCastCompleted)hud.showToast(extendedPilotPlan('jalen-buckets').note,4);
          }
          return result;
        },
      });
    } else {
      const gear = (kind, value) => {
        const result = callbacks.onStreetballGear?.(kind, value);
        if (result?.ok && result.save) {
          save = result.save;
          const point = { x: player.x, z: player.z, heading: player.heading };
          releasePlayerMesh(); spawnPlayer(save.profile?.avatar || {}, point);
          hud.setSave(save);
        }
        return result;
      };
      streetballPanel = openStreetballBoutique({ save, onClose: close,
        onStyle: () => requestWardrobe(),
        onEquip: (id) => gear('equip', id), onUnequip: (slot) => gear('unequip', slot) });
    }
    return true;
  }

  function uptownPlazaObjective() {
    if (!sceneInfo.uptownPlaza || mode!=='foot' || currentMissionId || pendingWorldMission || hud.dialogueOpen) return false;
    const point=UPTOWN_PLAZA.find(stand=>distance(player,stand)<=stand.radius);
    if(!point)return false;
    const open=plazaOpen(point,cityHour);
    const offer=plazaOffer(point.id);
    setPrompt(!open?`${point.name} · closed`:
      point.kind==='vendor'?`Press E · ${point.name} · ${offer.label} ($${offer.price})`:`Press E to listen to ${point.name}`);
    if(!interactPressed)return true;
    interactPressed=false;
    if(!open)return true;
    const checkout=()=>{
      const result=callbacks.onUptownPlazaPurchase?.(point.id,{hour:cityHour});
      if(result?.ok){save=result.save;hud.setSave(save);syncPhone();}
      hud.showToast(result?.message || result?.reason || 'Could not save the purchase.',3);
    };
    if(point.kind==='vendor'){checkout();return true;}
    const boundScene=sceneInfo;
    plazaMelody={point,index:0,nextAt:elapsed};
    void hud.choose({
      speaker:point.name,
      line:'A little music for the square.',
      detail:'Listen for free, or leave a $3 in-game tip.',
      options:[{id:'listen',label:'Just listen'},{id:'tip',label:'Leave $3 tip'}],
    }).then(choice=>{
      if(choice==='tip' && !destroyed && sceneInfo===boundScene &&
        mode==='foot' && distance(player,point)<=point.radius) checkout();
    });
    return true;
  }

  function tickUptownBusker() {
    if(!plazaMelody || elapsed<plazaMelody.nextAt)return;
    const notes=BUSKER_SEQUENCES[plazaMelody.point.id];
    if(!notes || mode!=='foot' || distance(player,plazaMelody.point)>8 ||
      !plazaOpen(plazaMelody.point,cityHour) || plazaMelody.index>=notes.length){
      plazaMelody=null;return;
    }
    audio.blip?.(notes[plazaMelody.index++],.21,'triangle',.04);
    plazaMelody.nextAt=elapsed+.26;
  }

  let hustleRouteKey = '';

  function sideHustleContext() {
    return {
      sceneId: currentSceneId, x:vanState.x, z:vanState.z, speed:vanState.speed,
      vehicleId:activeVehicleType, onDriverSeat:mode==='vehicle' && playerSeatId==='driver' && !seatEntry && !seatExit,
      freeRoam:!currentMissionId && !pendingWorldMission && !awaitingStarterGarageDeparture(save),
      otherFare:Boolean(readRide(save).active),
      day:cityDay,
    };
  }

  function syncSideHustleRoute() {
    const active=activeSideHustle(save);
    const key=active ? active.receipt+':'+currentSceneId : '';
    if(key===hustleRouteKey)return;
    hustleRouteKey=key;
    if(navTarget?.id?.startsWith('side-hustle:'))navTarget=null;
    if(!active || currentMissionId || pendingWorldMission || awaitingStarterGarageDeparture(save))return;
    const point=active.job.destination;
    if(point.sceneId===currentSceneId){
      navTarget={...point,id:'side-hustle:'+key,label:point.label+' · '+active.job.title};
    }else{
      const destination=point.sceneId==='scene-neighborhood'?'chester':'meridian';
      const first=regionalRoadRoute(currentSceneId, DESTINATIONS[destination].finalScene)?.[0];
      if(first){
        pinnedJourney=destination;
        const leg=first.to==='scene-neighborhood'?'chester':destination;
        setJourney(leg);
      }
    }
    drawMap();
    syncPhone();
  }

  function sideHustleObjectives() {
    // Idle pedestrians and mission/arrival prompts retain their normal input.
    if(mode!=='vehicle' || playerSeatId!=='driver' || seatEntry || seatExit ||
        !['scene-neighborhood','scene-corridor','scene-district'].includes(currentSceneId) ||
        currentMissionId || pendingWorldMission || !nearSideHustleBay(currentSceneId,vanState.x,vanState.z)) return false;
    const context=sideHustleContext();
    const prompt=sideHustlePrompt(save,context);
    if(!prompt)return false;
    setPrompt(prompt.label);
    if(!prompt.action || !interactPressed)return true;
    interactPressed=false;
    if(prompt.action==='return')void confirmHustleReturn(prompt);
    else settleSideHustle(prompt,context);
    return true;
  }

  async function confirmHustleReturn(offer) {
    const scene=currentSceneId;
    const choice=await hud.playDialogue({
      lines: [{speakerId:'dispatch',line:'The load is still yours. Returning it does not pay.'}],
      branch:{id:'return-side-hustle',prompt:'Dispatch · the contract is still active',options:[
        {id:'leave-car',label:'Get out · keep the job'},
        {id:'return-contract',label:'Return the job · no payout'},
      ]},
      speakerFor:speakerName,
    });
    if(destroyed || currentSceneId!==scene || !choice)return;
    if(choice==='leave-car')exitVehicle();
    if(choice==='return-contract')settleSideHustle(offer,sideHustleContext());
  }

  function settleSideHustle(offer,context) {
    const result=callbacks.onSideHustle?.(offer,context);
    if(!result?.ok){
      hud.showToast(result?.reason || 'Contract was not saved. Try again here.',4);
      return;
    }
    save=result.save;
    hud.setSave(save);
    hud.showToast(result.line,5);
    if(result.reward)audio.success();
    syncSideHustleRoute();
    drawMap();
    syncPhone();
  }

  function districtObjectives(delta) {
    const step = currentStep(run)?.objectiveId;
    if (!step && uptownPlazaObjective()) return;
    // The booking desk stands on the pavement outside Studio 808, so it is
    // checked before the door: standing at the desk is buying the room, not
    // walking into it. It never interrupts a mission beat.
    if (mode === 'foot' && !step && !nearestNpc(3.4)) {
      const desk = studioBookingDesk();
      if (desk && distance(player, desk) <= desk.radius) {
        // The studio's desk is on the pavement: reaching it is reaching the
        // room for Imani's brief, and booking the session is the next step.
        noteSecondSingle('enter-studio');
        const sheet = studioBookingPrompt(save, { day: cityDay, hour: cityHour });
        setPrompt(sheet.label);
        if (interactPressed) openStudioBooking();
        return;
      }
      // The label office is next door to the studio the take was cut in.
      const northside = NORTHSIDE_LABEL.point;
      if (distance(player, northside) <= northside.radius) {
        const label = labelPrompt(save, { masters: readMusic(save).tracks.length });
        setPrompt(label.label);
        if (interactPressed) openLabelMeeting();
        return;
      }
      // PRESS HOUSE is the shopfront between the label office and Vinyl & Tape.
      const press = PRESS_HOUSE.point;
      if (distance(player, press) <= press.radius) {
        const promo = promotionPrompt(save, { day: cityDay });
        setPrompt(promo.label);
        if (interactPressed) openPressHouse();
        return;
      }
    }
    // An accepted Digital Mindset invite takes the normal Studio 808 door,
    // ahead of the optional public job prompt, without opening other venues.
    const inviteDoor = currentSceneId === 'scene-district' && !currentMissionId ? nearestVenueDoor() : null;
    if (inviteDoor && studioInviteDoorActive(save, {
      venueId: inviteDoor.id, onFoot: mode === 'foot', inMission: Boolean(currentMissionId),
    })) {
      setPrompt('Press E to enter Studio 808 · Digital Mindset');
      if (interactPressed) enterVenue(inviteDoor.id);
      return;
    }
    const musicDestination = CUSTOM_MUSIC_TRACKS.length && !currentMissionId && !pendingWorldMission &&
      customMusicActive(save)?.step.venue;
    if (musicDestination && inviteDoor?.id === musicDestination.id) {
      setPrompt('Press E to enter ' + inviteDoor.name + ' · song rollout');
      if (interactPressed) enterVenue(inviteDoor.id);
      return;
    }
    // A venue door is usable in free roam and between objectives, but never
    // overrides a character standing in front of the player: Zara holds the
    // Neon Room door during mission 3.
    if (mode === 'foot' && !nearestNpc(3.4)) {
      const venue = nearestVenueDoor();
      if (venue) {
        if (!currentMissionId && uptownClub(venue.id)) {
          const open=isVenueOpen(venue,cityHour);
          setPrompt(open ? `Press E to enter ${venue.name} · Uptown residency` :
            `${venue.name} is closed · doors ${venueHoursLabel(venue)}`);
          if (open && interactPressed) { interactPressed=false; enterVenue(venue.id); }
          return;
        }
        // An accepted support bill is tonight's show: the door says whose it is.
        const bill = circuitBookingFor(save, { venueId: venue.id, day: cityDay, hour: cityHour });
        if (bill?.support) {
          setPrompt(`Press E to enter ${venue.name} · opening for ${bill.artistName} tonight`);
          if (interactPressed) enterVenue(venue.id);
          return;
        }
        // A post on the door is the first thing a host says to you: take it and
        // walk in, or step inside and keep the job on the phone board.
        const due = activeOpportunityAt(save, venue.id);
        const posted = due ? null : availableOpportunityAt(save, venue.id);
        if (posted) {
          setPrompt(`Press E to take the ${posted.title} · $${posted.pay} · ${venue.name}`);
          if (interactPressed) {
            phoneAction('acceptOpportunity', { id: posted.id, day: cityDay, hour: cityHour });
            if (activeOpportunityAt(save, venue.id)) enterVenue(venue.id);
          }
          return;
        }
        setPrompt(
          due
            ? `Press E to enter ${venue.name} · ${due.title} is due`
            : `Press E to enter ${venue.name} · ${venueHoursLabel(venue)}`,
        );
        if (interactPressed) enterVenue(venue.id);
        return;
      }
    }
    if (!step) {
      if (mode === 'vehicle') {
        const stopped = Math.abs(vanState.speed) < 1.5;
        setPrompt(stopped ? 'Press E to get out' : `Stop the ${currentVehicleConfig().shortName} to get out`);
        if (stopped && interactPressed) exitVehicle();
        return;
      }
      if (vanState && distance(player, vanState) <= 4.6) {
        const seat = nearestEntrySeat();
        const label = seat?.id === 'driver'
          ? `drive the ${currentVehicleConfig().promptName}`
          : `sit in the ${String(seat?.label || 'passenger').toLowerCase()} seat`;
        setPrompt(`Press E to ${label}`);
        if (interactPressed) enterVehicle(seat?.id || 'driver');
        return;
      }
      ambientNpcTalk();
      return;
    }
    syncPlayerToVan();

    if (step === 'get-in-van') {
      if (mode === 'vehicle') {
        dispatch({ type: 'enter-vehicle' });
        hud.showTutorial('W/S or ↑/↓ drive · A/D steer · Space brake · C camera · E to get out', 7);
        return;
      }
      if (distance(player, vanState) <= 4.6) {
        setPrompt(`Press E to drive the ${currentVehicleConfig().promptName}`);
        if (interactPressed) {
          enterVehicle();
          dispatch({ type: 'enter-vehicle' });
          hud.showTutorial('East on Studio Row, then north on East End. Watch the lights.', 7);
        }
      } else {
        setPrompt('Walk to the cargo van on the Studio Row curb');
      }
      return;
    }

    if (step === 'reach-neon-room') {
      if (mode === 'vehicle') {
        const venue = sceneInfo.triggers.venue;
        const arrived = withinRadius(vanState, venue, venue.radius);
        setPrompt(arrived ? null : `The Neon Room · ${Math.round(distance(vanState, venue))} m`);
        if (arrived) {
          dispatch({ type: 'arrive-venue' });
          audio.blip(620, 0.12, 'triangle', 0.12);
          hud.showTutorial('Park under the marquee. Press E to get out and find Zara.', 7);
        }
      } else {
        setPrompt('Get back in the van to reach The Neon Room');
      }
      return;
    }

    if (mode === 'vehicle') {
      const stopped = Math.abs(vanState.speed) < 1.5;
      setPrompt(stopped ? 'Press E to get out' : `Stop the ${currentVehicleConfig().shortName} to get out`);
      if (stopped && interactPressed) exitVehicle();
      return;
    }

    if (step === 'meet-zara-kade') {
      const zara = npcs.find((npc) => npc.data.id === 'zara-kade');
      if (zara && distance(player, zara.data.position) <= 3.6) {
        setPrompt('Press E to talk to Zara');
        if (interactPressed) talkToZara();
      } else {
        setPrompt('Find Zara outside The Neon Room');
      }
      return;
    }

    if (step === 'check-booth') {
      const point = sceneInfo.triggers.soundcheck;
      if (distance(player, point) <= point.radius) {
        setPrompt('Hold E to run the line check', holdProgress);
        if (interactHeld) {
          holdProgress += delta / HOLD_SECONDS;
          audio.engineSpeed(0, true);
          if (holdProgress >= 1) {
            holdProgress = 0;
            audio.blip(520, 0.12, 'triangle', 0.1);
            dispatch({ type: 'soundcheck-done' });
            hud.showTutorial('The desk holds. Work the booth and play the set.', 7);
          }
        } else {
          holdProgress = Math.max(0, holdProgress - delta * 1.4);
        }
      } else {
        setPrompt('The stage door is on the alley side of The Neon Room');
      }
      return;
    }

    if (step === 'play-live-set') {
      const point = sceneInfo.triggers.booth;
      if (distance(player, point) <= point.radius) {
        setPrompt('Press E to play the set');
        if (interactPressed) openSequencer({ live: true });
      } else {
        setPrompt('Go to the booth at the stage door');
      }
      return;
    }

    if (step === 'collect-pay') {
      const zara = npcs.find((npc) => npc.data.id === 'zara-kade');
      if (zara && distance(player, zara.data.position) <= 3.6) {
        setPrompt('Press E to collect your guarantee');
        if (interactPressed) collectPay();
      } else {
        setPrompt('Find Zara under the marquee');
      }
      return;
    }
    ambientNpcTalk();
  }

  async function talkToZara() {
    if (districtDialogueShown || !run) return;
    districtDialogueShown = true;
    const scene = sceneById('sc-district-01');
    if (!scene) return;
    const activeRun = run;
    const activeScene = currentSceneId;
    const choice = await hud.playDialogue({
      lines: scene.dialogue.map((line) => ({ ...line })),
      branch: scene.branches?.[0] || null,
      speakerFor: speakerName,
    });
    if (!stillLive(activeRun, activeScene)) return;
    if (choice) dispatch({ type: 'choose', choiceId: choice });
    dispatch({ type: 'dialogue-complete' });
    hud.showTutorial('Line check at the stage door, then play the set.', 7);
  }

  async function collectPay() {
    if (payDialogueShown || !run) return;
    payDialogueShown = true;
    const activeRun = run;
    const activeScene = currentSceneId;
    await hud.playDialogue({
      lines: [
        { speakerId: 'zara-kade', line: 'Nine hundred, cash. Nobody counted the door but me, and I counted twice.' },
        { speakerId: 'zara-kade', line: 'Same slot next month. Bring something nobody has heard yet.' },
      ],
      speakerFor: speakerName,
    });
    if (!stillLive(activeRun, activeScene)) return;
    dispatch({ type: 'pay-collected' });
  }

  /**
   * Driving laws for the player: a warning and a fine for running a red light
   * inside a junction or speeding. Optional through the phone's Traffic fines
   * switch.
   */
  function checkTrafficLaws() {
    if (mode !== 'vehicle' || !traffic) return;
    const intersections = traffic.ai?.system?.intersections || [];
    const inside = new Set();
    intersections.forEach((intersection) => {
      if (Math.hypot(vanState.x - intersection.x, vanState.z - intersection.z) <= 14) inside.add(intersection.id);
    });
    // Only entering a junction on red is a violation: being queued inside when
    // the phase changes is not the driver's fault.
    const entered = [...inside].filter((id) => !junctionInside.has(id));
    junctionInside = inside;
    if (save?.settings?.trafficLaws === false) return;
    if (elapsed - lastViolation < 10) return;
    const hit = lawViolation(
      { x: vanState.x, z: vanState.z, heading: vanState.heading, speed: vanState.speed },
      { system: traffic.ai?.system, time: traffic.ai?.time || 0 },
    );
    if (!hit) return;
    if (hit.type === 'red-light' && !entered.includes(hit.intersectionId)) return;
    lastViolation = elapsed;
    violations += 1;
    if(arcadeFreeRoam&&hit.type==='red-light')arcadePursuit.addHeat(1);
    const fine = hit.type === 'red-light' ? 50 : 25;
    const label =
      hit.type === 'red-light'
        ? 'Red light'
        : `Speeding ${Math.round(Math.abs(vanState.speed) * 3.6)} km/h`;
    const updated = callbacks.onViolation?.({ type: hit.type, fine, label });
    if (updated) {
      save = updated;
      hud.setSave(save);
    }
    hud.showToast(`${label} — $${fine} fine.`, 3.2);
    audio.fail?.();
  }

  function discoverLandmarks() {
    if (!sceneInfo?.landmarks) return;
    sceneInfo.landmarks.forEach((landmark) => {
      if (discovered.has(landmark.id)) return;
      if (distance(player, landmark.entrance) > 9) return;
      discovered.add(landmark.id);
      hud.showToast(`${landmark.name} — ${landmark.opportunity}`, 4.6);
      audio.blip(680, 0.08, 'sine', 0.08);
    });
  }

  // Chapter 7 gives its objectives chapter-unique ids; the room's beats are the
  // same ones Act 1 uses, so the handler only needs the names translated.
  const STUDIO_STEP_ALIASES = {
    'm7-enter-studio': 'enter-studio',
    'm7-meet-maya': 'meet-maya',
    'm7-build-loop': 'build-loop',
    'm7-play-for-maya': 'play-for-maya',
    'm7-save-session': 'save-session',
  };

  function studioObjectives() {
    const stepId = currentStep(run)?.objectiveId;
    const step = STUDIO_STEP_ALIASES[stepId] || stepId;
    if (!step) return;
    // Chapter 8's producer path cuts somebody else's side on this console.
    if (isStoryChapterMission(currentMissionId)) {
      runChapterStudioObjectives();
      return;
    }
    if (step === 'enter-studio') {
      if (player.z > sceneInfo.spawn.z + 2.2) {
        dispatch({ type: 'enter-studio' });
        hud.showTutorial('Maya is at the console. Walk over and press E to talk.', 7);
      }
      return;
    }
    if (step === 'meet-maya') {
      const maya = nearestNpc(3.4);
      if (maya && distance(player, maya.data.position) < 3.4) {
        setPrompt('Press E to talk to Maya');
        if (interactPressed) {
          talkToMaya();
        }
      } else {
        setPrompt(null);
      }
      return;
    }
    if (step === 'build-loop' || step === 'play-for-maya' || step === 'save-session') {
      const consolePoint = sceneInfo.console;
      if (distance(player, consolePoint) <= consolePoint.radius) {
        setPrompt('Press E to work the console');
        if (interactPressed) openSequencer();
      } else {
        setPrompt('Go to the console to build the session');
      }
      return;
    }
    setPrompt(null);
  }

  async function talkToMaya() {
    if (studioDialogueShown || !run) return;
    studioDialogueShown = true;
    // Chapter 7 opens with Maya's terms, not with the Act 1 session briefing.
    const intro = currentMissionId === MAYA_INTRO_MISSION_ID;
    const scene = intro ? null : sceneById('sc-studio-01');
    const script = intro
      ? mayaInvitation()
      : { lines: scene.dialogue.map((line) => ({ ...line })), branch: scene.branches?.[0] || null };
    const activeRun = run;
    const activeScene = currentSceneId;
    const choice = await hud.playDialogue({
      lines: script.lines,
      branch: script.branch,
      speakerFor: speakerName,
      controllerChoice: intro,
    });
    if (!stillLive(activeRun, activeScene)) return;
    // Cancellation is not an authored agreement. Keep the beat open and
    // retryable; never pay or unlock First Take from a dismissed conversation.
    if(intro&&!script.branch?.options?.some(option=>option.id===choice)){
      studioDialogueShown=false;
      hud.showToast('Session not agreed · talk to Maya again when ready.',3);
      return;
    }
    if (choice) dispatch({ type: 'choose', choiceId: choice });
    // The terms are a story flag the save keeps; the runtime gate never reads it.
    if (intro && choice) callbacks.onMayaTerms?.(choice);
    dispatch({ type: 'dialogue-complete' });
    hud.showTutorial(
      intro
        ? 'Maya sets the tape running. The room is yours when you are ready to play it.'
        : 'Open the console and program the eight-bar loop.',
      7,
    );
  }

  // -------------------------------------- chapters 8 and 9 — the story ---

  /** Both chapters run on the same two rooms, so one set of handlers serves them. */
  function isStoryChapterMission(missionId) {
    return isChapterEightMission(missionId) || isChapterNineMission(missionId);
  }

  let chapterTalkBusy = false;
  const chapterBriefed = new Set();

  /**
   * One Chapter 8 conversation. The bill and Otis's verdict are lines; the
   * poster and the producer line are decisions, and a decision the player
   * closes without answering leaves the beat open rather than guessing.
   */
  async function runChapterTalk(step) {
    const entry = CHAPTER_TALK_STEPS[step];
    if (!entry || chapterTalkBusy || hud.dialogueOpen || !run) return;
    const script = entry.script();
    chapterTalkBusy = true;
    const activeRun = run;
    const activeScene = currentSceneId;
    try {
      const credit=currentMissionId===CHAPTER_EIGHT_PRODUCER_MISSION||currentMissionId===CHAPTER_NINE_PRODUCER_MISSION;
      const answer = await hud.playDialogue({ lines: script.lines, branch: script.branch, speakerFor: speakerName,
        controllerChoice:credit,completionReceipt:credit });
      if (!stillLive(activeRun, activeScene)) return;
      if(credit&&!answer?.confirmed){hud.showToast('Review or credit not confirmed · talk again when ready.',3);return;}
      const choice=credit?answer.choice:answer;
      if(credit){
        if(!producerSide||!validFirstTakeProof(producerSide)){hud.showToast('Finish the current side at the desk before review.',3);return;}
        if(step==='m8-sign-the-line'||step==='m9-take-the-desk'){
          if(!script.branch?.options?.some(option=>option.id===choice))return;
          const chosen=dispatchMissionEvent(run,{type:'choose',choiceId:choice,elapsed:missionElapsed,at:Date.now()});
          if(!chosen.ok)return;
          const result=dispatchMissionEvent(chosen.run,{type:'dialogue-complete',elapsed:missionElapsed,at:Date.now()});
          if(!result.ok||!result.complete)return;
          const receipt=callbacks.onProducerCreditComplete?.({payload:producerSide,run:result.run,choiceId:choice});
          if(!receipt?.ok){hud.showToast(receipt?.reason||'Credit could not be saved. Try again.',4);return;}
          run=result.run;hud.setMission(mission,run);placeRings();producerSide=null;
          finishMission(result.rewards,receipt);
          return;
        }
      }
      if (script.branch) {
        if (!choice) return;
        dispatch({ type: 'choose', choiceId: choice });
        const updated = callbacks.onChapterChoice?.({ missionId: currentMissionId, choiceId: choice });
        if (updated) {
          save = updated;
          hud.setSave(save);
        }
      }
      dispatch({ type: 'dialogue-complete' });
      syncPhone();
    } finally {
      chapterTalkBusy = false;
    }
  }

  /** The producer's beats: the console, then Maya at the desk. */
  function runChapterStudioObjectives() {
    const step = currentStep(run)?.objectiveId;
    if (!step) return;
    const brief = CHAPTER_STUDIO_BRIEFS[step];
    if (brief) {
      const consolePoint = sceneInfo.console;
      if (distance(player, consolePoint) <= consolePoint.radius) {
        setPrompt(chapterBriefed.has(step) ? brief.prompt : 'Press E to hear the session');
        if (interactPressed) void startChapterStudioSide(step, brief);
      } else {
        setPrompt(brief.idle);
      }
      return;
    }
    runChapterTalkBeat(step);
  }

  /**
   * A conversation beat, played at whoever is standing within earshot. The
   * studio and the venue both end on one, so it lives in one place.
   */
  function runChapterTalkBeat(step) {
    const talk = CHAPTER_TALK_STEPS[step];
    if (!talk) return;
    const host = nearestNpc(3.4);
    if (host && distance(player, host.data.position) < 3.4) {
      setPrompt(talk.prompt);
      if (interactPressed) void runChapterTalk(step);
    } else {
      setPrompt(null);
    }
  }

  /** The studio brief comes before the take, and only once per session. */
  async function startChapterStudioSide(step, brief) {
    if (chapterTalkBusy || hud.dialogueOpen) return;
    if (chapterBriefed.has(step)) {
      // A second visit goes straight to the console: the brief is a beat, not a toll.
      openSequencer();
      return;
    }
    chapterTalkBusy = true;
    const activeRun = run;
    const activeScene = currentSceneId;
    try {
      const credit=currentMissionId===CHAPTER_EIGHT_PRODUCER_MISSION||currentMissionId===CHAPTER_NINE_PRODUCER_MISSION;
      const answer=await hud.playDialogue({ lines: brief.script().lines, speakerFor: speakerName,
        controllerChoice:credit,completionReceipt:credit });
      if (!stillLive(activeRun, activeScene)) return;
      if(credit&&!answer?.confirmed){hud.showToast('Brief not confirmed · hear Maya before opening the console.',3);return;}
      chapterBriefed.add(step);
      openSequencer();
    } finally {
      chapterTalkBusy = false;
    }
  }

  /** The artist's beats: the stage ring, then the person holding the poster. */
  function runChapterVenueObjectives(venue) {
    const step = currentStep(run)?.objectiveId;
    if (!step) return;
    const perform = CHAPTER_PERFORM_STEPS[step];
    if (perform) {
      if (distance(player, venue.activity) <= venue.activity.radius) {
        setPrompt(perform.prompt);
        // The set is the mission's beat, not the room's nightly fee: the console
        // still records the release, and `onSaved` dispatches the objective
        // instead of settling the venue a second time.
        if (interactPressed) openSequencer({ live: true, venue, onSaved: () => dispatch({ type: 'set-complete' }) });
      } else {
        setPrompt(perform.idle);
      }
      return;
    }
    runChapterTalkBeat(step);
  }

  function openSequencer({ live = false, venue = null, onSaved = null } = {}) {
    if (sequencerOpen || completed) return;
    sequencerOpen = true;
    const activeRun = run;
    const activeScene = currentSceneId;
    const firstTake=currentMissionId===MAYA_TAKE_MISSION_ID&&!live&&!venue;
    const creditSide=((currentMissionId===CHAPTER_EIGHT_PRODUCER_MISSION&&currentStep(run)?.objectiveId==='m8-cut-the-side')||(currentMissionId===CHAPTER_NINE_PRODUCER_MISSION&&currentStep(run)?.objectiveId==='m9-cut-the-house'))&&!live&&!venue;
    const previous = save.releases?.[save.releases.length - 1];
    // The console belongs to the room you are standing in, not to Studio 808 or
    // to whichever name happens to be the default. In the street scene the room
    // comes from the mission that books it.
    const room = venueForSet({
      interior: sceneInfo?.venue,
      venueId: venue,
      missionVenueId: mission?.implementation?.venue,
    });
    const roomName = room?.name || 'The Neon Room';
    const hostName = roomHost(room)?.name || 'Maya';
    const initial = live
      ? { pattern: previous?.pattern || null, bpm: previous?.bpm || 100, title: `${roomName} — Live Set` }
      : previous
        ? { pattern: previous.pattern, bpm: previous.bpm, title: previous.title }
        : null;
    const sequencer = mountSequencer({
      root: hud.overlayRoot || container,
      audio,
      initial,
      venue: room ? `${roomName.toUpperCase()} · MIDTOWN` : live ? 'THE NEON ROOM · 8TH STREET' : 'STUDIO 808 · CONTROL ROOM',
      heading: live ? (room?.id === 'the-vault' ? 'First Drop' : 'Live Set') : room ? roomName : 'The Room',
      defaultTitle: room ? `${roomName} — ${live ? 'Live Set' : 'Take 1'}` : live ? 'Neon Room — Live Set' : 'Room 808 — Take 1',
      reviewLabel: live ? 'Play to the room' : `Play it for ${hostName}`,
      reviewer: hostName,
      firstTake:firstTake||creditSide,
      saveLabel: live ? 'Close the set' : room ? 'Save the set' : 'Save session',
      onSave: (payload) => {
        // The set belongs to the room and mission it was opened in. A restart
        // or a door swap must not bank a release or a beat into the new one.
        if (!stillLive(activeRun, activeScene)) return {ok:false,reason:'Return to the active studio session.'};
        if(creditSide){
          if(!validFirstTakeProof(payload)||(currentMissionId!==CHAPTER_EIGHT_PRODUCER_MISSION&&currentMissionId!==CHAPTER_NINE_PRODUCER_MISSION)||
             mode!=='foot'||distance(player,sceneInfo.console)>sceneInfo.console.radius)
            return {ok:false,reason:'Complete and review the current side at the console.'};
          const result=dispatch({type:'loop-built'});
          if(!result.ok)return {ok:false,reason:result.reason};
          producerSide=structuredClone(payload);
          sequencerOpen=false;
          hud.showToast('Record ready privately · hear the next conversation and confirm your decision before saving the master.',4);
          return {ok:true};
        }
        if(firstTake){
          if(!validFirstTakeProof(payload)||currentMissionId!==MAYA_TAKE_MISSION_ID||
             mode!=='foot'||distance(player,sceneInfo.console)>sceneInfo.console.radius)
            return {ok:false,reason:'Complete and review the current loop at the console.'};
          // Run the existing authored transitions locally, but settle the
          // master and reward together before committing any runtime progress.
          let next=run,result;
          for(const type of ['loop-built','loop-played','session-saved']){
            result=dispatchMissionEvent(next,{type,elapsed:missionElapsed,at:Date.now()});
            if(!result.ok)return {ok:false,reason:result.reason};
            next=result.run;
          }
          if(!result?.complete)return {ok:false,reason:'The First Take steps are not complete.'};
          const receipt=callbacks.onFirstTakeComplete?.({payload,run:next});
          if(!receipt?.ok)return receipt||{ok:false,reason:'Could not save First Take.'};
          run=next;hud.setMission(mission,run);placeRings();sequencerOpen=false;
          finishMission(result.rewards,receipt);
          return receipt;
        }
        sequencerOpen = false;
        callbacks.onRelease?.(live ? { ...payload, title: payload.title || 'Neon Room — Live Set' } : payload);
        if (onSaved) {
          onSaved(payload);
        } else if (venue) {
          const result = payVenueActivity(
            venue,
            readVenueState(save, venue),
            cityDay,
            cityHour,
            bookingNight(cityDay, cityHour),
          );
          commitVenueOutcome(venue, result, 'set', payload.approved !== false);
        } else if (live) {
          dispatch({ type: 'set-complete' });
          hud.showToast('Set closed. The room stayed past one.', 4);
        } else {
          ['loop-built', 'loop-played', 'session-saved'].forEach((type) => dispatch({ type }));
        }
      },
      onClose: () => {
        sequencerOpen = false;
        engine.renderer.domElement.focus?.();
      },
    });
    sequencer.onReview((result) => {
      if (live) {
        hud.showToast(
          result.approved ? `The room moves. ${hostName} stops taking notes.` : 'Half the room is still talking. Play through it.',
          4,
        );
        return;
      }
      if (result.approved) hud.showToast(`${hostName} nods. That is as close to praise as this room gets.`, 4);
      else hud.showToast(`“It’s a start. Make me care about bar five,” ${hostName} says.`, 4);
    });
  }

  // ----------------------------------------------------------------- tick ---

  const COOP_SCENES = new Set(['scene-family-home', 'scene-neighborhood', 'scene-district', 'scene-venue-studio-808']);
  let coopPeers = [];
  const guests = createCoopGuests({
    mount: layer => engine.scene.add(layer),
    dispose: figure => engine.disposeScene(figure),
  });
  function coopPose() {
    const inScope = COOP_SCENES.has(currentSceneId) && mode === 'foot' && player;
    const heading = Number(player?.heading) || 0;
    return { scene: inScope ? currentSceneId : 'scene-coop-unavailable',
      x: inScope ? player.x : 0, y: inScope ? player.y ?? 0 : 0, z: inScope ? player.z : 0,
      heading: Math.atan2(Math.sin(heading), Math.cos(heading)),
      speed: inScope ? player.speed ?? 0 : 0, onFoot: Boolean(inScope) };
  }

  function liveEventSurface(point,y=0.7) {
    return groundAt(footSurfaces,point.x,point.z,{feetY:y});
  }

  function clearLiveEventPoint(point) {
    const ground=liveEventSurface(point);
    if(!ground||ground.top>0.6)return false;
    return !solidColliders().some(box=>
      point.x>=box.minX-.35&&point.x<=box.maxX+.35&&point.z>=box.minZ-.35&&point.z<=box.maxZ+.35&&
      (box.minY??0)<ground.top+2.3&&(box.maxY??3)>ground.top+.05);
  }

  function liveEventContext() {
    const onFoot=mode==='foot';
    const driving=mode==='vehicle'&&playerSeatId==='driver'&&!!vanState;
    const eligible=Boolean(!destroyed&&player&&!chesterRouteSceneView?.active&&!actionOpeningScene&&!actionOpeningBusy&&!sceneInfo?.chesterShops?.some(site=>insideChesterShop(site,player))&&liveCityEventSite(currentSceneId)&&(onFoot||driving)&&
      !currentMissionId&&!pendingWorldMission&&!completed&&!seatEntry&&!seatExit&&!furnitureSeat&&!furnitureApproach&&
      !hud.paused&&!hud.phoneOpen&&!hud.dialogueOpen&&!hud.state.completeOpen&&!cinematicPlayer?.active&&
      !photoMode&&!furnitureBuild&&!wardrobePanel&&!streetballPanel&&!cultureOpen()&&!radioDialog&&!kitchenActive()&&
      !familyMeal.active&&!liveDialogue&&!nextAlbumsOverlay&&!darkDaysOverlay&&!sequencerOpen&&!studioConsoleOpen&&
      !recordingOpen&&!stadiumDirector&&!crownShow&&!circuitShow&&!uptownSet&&!readRide(save).active&&
      !save.world?.nextAlbums?.active&&!save.world?.darkDays?.active&&
      !rolloutDirector?.isOpen()&&!act2Director?.isOpen()&&!document.hidden);
    if(!eligible)return {eligible:false,sceneId:currentSceneId,profileId:save?.profile?.id};
    liveEventScreen.set(player.x,(player.y||0)+1.05,player.z).project(engine.camera);
    const inFrame=Math.abs(liveEventScreen.x)<=.98&&Math.abs(liveEventScreen.y)<=.98&&Math.abs(liveEventScreen.z)<=1;
    return {eligible:true,sceneId:currentSceneId,profileId:save.profile.id,position:driving?vanState:player,
      onFoot,driving,walked:onFoot&&player.speed>.35,grounded:onFoot&&footState.grounded,
      jumping:onFoot&&!footState.grounded&&footState.vy>0,inFrame:onFoot&&inFrame,
      canPlace:clearLiveEventPoint,earned:Object.keys(save.world?.liveCityEvents?.receipts??{})};
  }

  function tickLiveCityEvent(delta,engineElapsed) {
    const context=liveEventContext();
    liveEventDirector.tick(delta,context);
    liveEventView=liveEventDirector.view(context);
    const back=padBack();
    if(back&&!liveEventPadBack&&liveEventView?.local) {
      liveEventDirector.act(liveEventView.phase==='offer'?'decline':'cancel',context);
      liveEventView=liveEventDirector.view(context);
    }
    liveEventPadBack=back;
    liveEventPanel.update(liveEventView);
    liveEventBeacon.draw({root:sceneInfo?.root,view:liveEventView,reduce:reducedMotion,
      elapsed:engineElapsed,surface:liveEventView&&liveEventSurface(liveEventView.target),player:playerMesh});
  }

  function liveCityEventObjectives() {
    const pop=liveEventView;
    if(!pop?.primary||!pop.ready)return false;
    const label=pop.phase==='offer'?'Accept '+pop.label : pop.id==='park-cypher'?'Hit beat' : pop.id==='camera-pop'?'Jump for the take' : pop.progress===0?'Collect stage kit':'Hand off stage kit';
    setPrompt('E / ACT / A · '+label+' · B: back');
    if(interactPressed) {
      interactPressed=false;
      liveEventDirector.act(pop.primary,liveEventContext());
    }
    return true;
  }

  function readChesterRoute() {
    const trail=sceneInfo?.stateParkTrail;
    if(chesterRouteCache.save!==save||chesterRouteCache.sceneId!==currentSceneId||chesterRouteCache.trail!==trail) {
      chesterRouteCache={save,sceneId:currentSceneId,trail,view:chesterCareerView(save,{sceneId:currentSceneId,stateParkTrail:trail})};
    }
    return chesterRouteCache.view;
  }

  function chesterRouteContext() {
    const route=readChesterRoute();
    const eligible=Boolean(!destroyed&&liveEventView?.phase!=='playing'&&route?.current&&route.isChester&&player&&
      sceneInfo?.connectedChester&&!inFamilyInterior()&&mode==='foot'&&!currentMissionId&&!pendingWorldMission&&
      !completed&&!seatEntry&&!seatExit&&!furnitureSeat&&!furnitureApproach&&!hud.paused&&!hud.phoneOpen&&
      !hud.dialogueOpen&&!hud.state.completeOpen&&!cinematicPlayer?.active&&!photoMode&&!furnitureBuild&&!wardrobePanel&&
      !streetballPanel&&!cultureOpen()&&!radioDialog&&!kitchenActive()&&!familyMeal.active&&!liveDialogue&&
      !nextAlbumsOverlay&&!darkDaysOverlay&&!sequencerOpen&&!studioConsoleOpen&&!recordingOpen&&!stadiumDirector&&
      !readRide(save).active&&!rolloutDirector?.isOpen()&&!act2Director?.isOpen()&&!document.hidden);
    return {eligible,row:route?.current,profileId:save?.profile?.id,sceneId:currentSceneId,
      position:player,grounded:footState.grounded,carrying:route?.carrying};
  }

  function setChesterRoutePin(id,point) {
    navTarget={id:'chester-career:'+id,x:point.x,z:point.z,label:point.label||readChesterRoute().current?.site?.label,
      radius:point.radius||1.35};
  }

  function pinChesterCareerRoute() {
    const route=readChesterRoute();
    if(!route?.unlocked) {hud.showToast('Collect your opening gear and step out of the home first.',4);return false;}
    if(!route.isChester) {
      if(route.completed>=route.total&&route.trailComplete)return false;
      return navigateTo('journey:chester');
    }
    const row=route.current;
    if(!row?.point)return false;
    const active=chesterRoutePlayer.view(chesterRouteContext());
    setChesterRoutePin(row.id,active?.point||row.point);
    hud.togglePhone(false);
    hud.showToast(`GPS set · ${row.site.label}`,3);
    drawMap();syncPhone();
    engine.renderer.domElement.focus?.();
    return true;
  }

  function tickChesterRoute(delta,engineElapsed) {
    const context=chesterRouteContext();
    const previous=chesterRouteLastFoot;
    chesterRouteLastFoot=context.eligible?{x:player.x,z:player.z,sceneId:currentSceneId}:null;
    const stride=previous?.sceneId===currentSceneId?Math.hypot(player.x-previous.x,player.z-previous.z):0;
    context.moved=context.eligible&&!footLastTick?.depenetrated&&stride>.0015&&
      stride<Math.max(.22,(player.speed+.5)*Math.min(.1,Math.max(0,delta))*1.4);
    chesterRoutePlayer.step(delta,context);
    const refreshed=context.row?.id!==readChesterRoute().current?.id?chesterRouteContext():context;
    chesterRouteSceneView=chesterRoutePlayer.view(refreshed);
    const target=chesterRouteSceneView?.point;
    const surface=target&&groundAt(footSurfaces,target.x,target.z,{feetY:1});
    chesterRouteVisual.render({view:chesterRouteSceneView,scene:sceneInfo?.root,actor:playerMesh,
      height:surface?.top,elapsed:engineElapsed,reduced:reducedMotion});
    chesterRoutePanel.render(chesterRouteSceneView);
    if(target&&navTarget?.id===`chester-career:${chesterRouteSceneView.id}`&&
      (navTarget.x!==target.x||navTarget.z!==target.z)) {
      setChesterRoutePin(chesterRouteSceneView.id,target);
      drawMap();
    }
  }

  function chesterCareerObjectives() {
    const route=chesterRouteSceneView;
    if(!route?.action||!route.ready)return false;
    setPrompt('E / ACT / A · '+route.action);
    if(interactPressed){
      interactPressed=false;
      chesterRoutePlayer.use(chesterRouteContext());
    }
    return true;
  }

  function atExpressBoardingCurb() {
    const local=localBus?.read();
    return !passengerRail&&!expressRuntime&&!cabinRide&&currentSceneId===EXPRESS_ROCK_HILL.scene&&localBus?.id==='rock-hill-local'&&
      local?.atStop&&local.stop.id==='travel-center'&&!local.role&&
      distance(player,EXPRESS_ROCK_HILL.curb)<=1.65;
  }

  function expressVisualState() {
    const {ride}=expressRuntime;
    return {...ride.pose,speed:ride.speed,role:'passenger',atStop:ride.phase==='terminal'||expressRuntime.boarding>0};
  }

  function mountExpressRuntimeView() {
    if(!expressRuntime)return;
    const south=expressRuntime.direction==='southbound';
    expressRuntime.view=mountChesterBus(sceneInfo.root,0,
      engine.settings.mobile||engine.settings.quality==='low',
      (x,z)=>groundAt(footSurfaces,x,z,{feetY:.35})?.top ?? 0,
      hud.el?.parentElement || container,
      ()=>{ if(expressRuntime)expressRuntime.ride=requestExpressStop(expressRuntime.ride); },
      {id:south?ROCK_RETURN_LINE:EXPRESS_LINE,label:south?'Southbound Coach':'Northbound Coach',stops:[]});
    expressRuntime.view.sync(expressVisualState(),0);
  }

  function releaseExpressRuntime() {
    if(!expressRuntime)return;
    expressRuntime.view?.dispose();
    if(expressRuntime.direction==='southbound'){
      sceneInfo?.rockHillReturnFrontage?.setTrafficHold(null);
      sceneInfo?.rockHillReturnFrontage?.setGateFor({});
    }
    if(expressRuntime.arrival){
      for(const geo of expressRuntime.arrival.geoPlaces||[expressRuntime.arrival.geo])geo?.dispose?.();
      engine.disposeScene(expressRuntime.arrival.root);
    }
    expressRuntime=null;
    expressBoardPressed=false;
  }

  function startExpressRuntime(state) {
    const checkpoint=worldPosition();
    if(!checkpoint||!safeWorldCheckpoint(checkpoint))return false;
    const ride=boardExpress({scene:currentSceneId,player,coach:{...state,id:EXPRESS_LINE},checkpoint,look:.62});
    if(!ride)return false;
    const arrival=buildApartments({settings:engine.settings});
    dressRoadLinks(EXPRESS_CHARLOTTE.scene,arrival);
    if(!preflightExpressArrival(arrival).ok){
      arrival.geo?.dispose?.();
      engine.disposeScene(arrival.root);
      hud.showToast('Northbound coach unavailable: the Charlotte arrival lane needs to clear.',4);
      return false;
    }
    // At the shared berth, dispatch the coach that is already physically there.
    // There is no second local bus overlapping its tyres or loading doors.
    releaseLocalBus();
    expressRuntime={ride,arrival,view:null,boarding:1.25};
    keys.clear();endLiveDialogue();hud.hideSubtitle?.();
    if(playerMesh)playerMesh.visible=false;
    mountExpressRuntimeView();
    updateCamera(0,true);
    return true;
  }

  function releaseSouthboundStandby() {
    southboundStandby?.view?.dispose();
    southboundStandby=null;
  }

  function overlapCoachBody(a,b) {
    return a.minX<b.maxX-.0001&&a.maxX>b.minX+.0001&&a.minZ<b.maxZ-.0001&&a.maxZ>b.minZ+.0001&&
      (b.maxY??b.top??10)>0&&(b.minY??b.y??0)<3.2;
  }

  function parkedCarObstruction() {
    return vanMesh?chesterBusBody({...vanState,routeId:'parked-vehicle'}):null;
  }

  function updateSouthboundStandby(delta) {
    if(currentSceneId!==ROCK_RETURN_CHARLOTTE.scene||currentMissionId||expressRuntime)return;
    if(cabinRide||passengerRail||localBus?.read().role){releaseSouthboundStandby();return;}
    const curbDistance=distance(player,ROCK_RETURN_CHARLOTTE.curb);
    if(southboundStandby && curbDistance>12){releaseSouthboundStandby();return;}
    // The optional boarding vehicle is staged only on an on-foot approach.
    // Do not occupy this driveway merely because someone drove into 721 East.
    if(!southboundStandby&&(mode!=='foot'||curbDistance>7))return;
    const coach=ROCK_RETURN_CHARLOTTE.coach;
    const body=rockReturnFootprint(coach);
    const parked=parkedCarObstruction();
    const pedestrian={minX:player.x-.4,maxX:player.x+.4,minZ:player.z-.4,maxZ:player.z+.4};
    if(!southboundStandby){
      if((parked&&overlapCoachBody(body,parked))||overlapCoachBody(body,pedestrian)||
        (sceneInfo.colliders||[]).some(box=>overlapCoachBody(body,box)))return;
      southboundStandby={view:mountChesterBus(sceneInfo.root,0,
        engine.settings.mobile||engine.settings.quality==='low',()=>.04,hud.el?.parentElement || container,
        ()=>{if(expressRuntime)expressRuntime.ride=requestExpressStop(expressRuntime.ride);},
        {id:ROCK_RETURN_LINE,label:'Southbound Coach',stops:[]})};
    }
    southboundStandby.view.sync({...coach,atStop:true,speed:0,role:null},Math.max(delta,.08));
  }

  function southboundBoardObjective() {
    if(!southboundStandby||passengerRail||expressRuntime||cabinRide||localBus?.read().role||mode!=='foot'||currentMissionId||!footState.grounded||furnitureSeat||
       livePickup.active||cabinLocked()||readRide(save).active||
       distance(player,ROCK_RETURN_CHARLOTTE.curb)>1.65)return false;
    setPrompt('E · Board Southbound Coach · Rock Hill Old Town');
    if(!interactPressed)return true;
    interactPressed=false;
    const checkpoint=worldPosition();
    if(!checkpoint||!safeWorldCheckpoint(checkpoint))return true;
    const lease={line:ROCK_RETURN_LINE,destination:ROCK_RETURN_ARRIVAL.id,
      held:true,token:'southbound-local-'+(Math.round(elapsed*1000))};
    const ride=boardRockHillReturn({coach:{atStop:true,pose:ROCK_RETURN_CHARLOTTE.coach},curb:player,checkpoint,lease});
    if(!ride)return true;
    const arrival=buildCorridor({settings:engine.settings});
    dressRoadLinks(ROCK_RETURN_ARRIVAL.scene,arrival);
    if(!rockReturnStandableCurb(arrival)){
      for(const geo of arrival.geoPlaces||[arrival.geo])geo?.dispose?.();
      engine.disposeScene(arrival.root);
      hud.showToast('Southbound coach unavailable: Old Town arrival is not clear.',4);
      return true;
    }
    const mounted=southboundStandby.view;
    southboundStandby=null;
    expressRuntime={direction:'southbound',ride,arrival,view:mounted,boarding:1.25,lease,redAge:0};
    keys.clear();endLiveDialogue();hud.hideSubtitle?.();
    if(playerMesh)playerMesh.visible=false;
    updateCamera(0,true);
    return true;
  }

  function tickSouthboundCoach(active,delta) {
    const boxes=expressDynamicObstacles();
    const connector=sceneInfo.rockHillReturnFrontage;
    const hold=active.ride.phase==='wait-cross'||active.ride.phase==='crossing';
    connector?.setTrafficHold(hold?active.lease:null);
    active.redAge=hold?active.redAge+delta:0;
    const clear=proposed=>{
      if(boxes.some(o=>overlapCoachBody(proposed,o)))return false;
      return !(sceneInfo.colliders||[]).some(o=>{
        // The traffic signal yields actual live cars. Its only occupancy
        // exception is the one service gate collider for the leased coach.
        if(o.tag===ROCK_RETURN_GATE&&active.ride.phase==='crossing'&&active.ride.permit?.token===active.lease.token)return false;
        return overlapCoachBody(proposed,o);
      });
    };
    active.ride=stepRockHillReturn(active.ride,delta,{clear,lease:active.lease,
      trafficClear:({area,minimumGapSeconds})=>Boolean(
        connector?.holdTraffic&&active.redAge>=.75&&minimumGapSeconds>=10&&
        // The corridor signal physically holds upcoming northbound traffic
        // before this area until the coach has cleared. Cars already inside
        // have to drive out first; none are dropped from occupancy checks.
        !boxes.some(o=>overlapCoachBody({...area,minZ:area.minZ-1.25,maxZ:area.maxZ+1.25},o))
      ),
    });
    if(active.ride.phase==='gate'){
      active.arrival.update?.(delta,{vehicle:null,hour:cityHour});
      const handoff=prepareRockHillReturnHandoff({previous:active.ride.gateSource,current:active.ride.pose,
        ride:active.ride,lease:active.lease,destination:active.arrival});
      const carried=carryRockHillReturn(active.ride,handoff);
      if(carried!==active.ride){
        const preparedExpressScene=active.arrival;
        active.arrival=null;
        active.view.dispose();
        active.view=null;
        active.ride=carried;
        swapScene(ROCK_RETURN_ARRIVAL.scene,{player:{...carried.pose,y:0},vanState:null,mode:'foot',preparedExpressScene});
        sceneChangeListener?.({sceneId:currentSceneId,missionId:null,freeRoam:true});
        updateCamera(0,true);
        return true;
      }
    }
    const running=active.ride;
    connector?.setGateFor({pose:running.pose,lease:active.lease,permit:running.permit,distance:running.distance});
    if(running.phase==='frontage'||running.phase==='terminal')connector?.setTrafficHold(null);
    active.view.sync(expressVisualState(),delta);
    if(running.phase==='terminal'&&running.stopQueued){
      const curb=rockReturnStandableCurb(sceneInfo,{obstacles:boxes});
      if(curb){
        releaseExpressRuntime();
        plantWalkingPlayer(curb);
        playerMesh.position.set(player.x,player.y,player.z);
        playerMesh.rotation.y=player.heading;
        playerMesh.visible=true;
        orbitYaw=0;setPrompt(null);updateCamera(0,true);
        callbacks.onChesterBusSettlement?.({role:'passenger-arrival'});
        hud.showTutorial('Rock Hill · Old Town · walk to Fuel & Go for the northbound connection',6);
        return true;
      }
    }
    const controls=liveController?'B · Request stop':'E · Request stop';
    const status=running.phase==='wait-cross'?'Waiting for protected I-77 crossing':
      running.phase==='terminal'?'Doors open · Rock Hill Old Town':'Next: Rock Hill Old Town';
    active.view.status(status,running.stopQueued?(running.phase==='terminal'?'Waiting for a clear curb':'Stop requested'):controls,
      running.stopQueued);
    return true;
  }

  function expressDynamicObstacles() {
    const boxes=[
      ...(sceneInfo?.traffic||[]).flatMap(other=>other.collider?[other.collider]:[]),
      ...(sceneInfo?.localTraffic?.obstacleBoxes?.() || []),
      ...(traffic?.obstacleBoxes?.() || []),
    ];
    if(vanMesh)boxes.push(chesterBusBody({...vanState,routeId:'parked-vehicle'}));
    for(const npc of npcs){
      if(!npc.mesh?.visible)continue;
      const {x,z}=npc.mesh.position;
      if(distance(expressRuntime.ride.pose,{x,z})<24)boxes.push({minX:x-.42,maxX:x+.42,minZ:z-.42,maxZ:z+.42});
    }
    return boxes;
  }

  function tickExpressRuntime(delta,pad,backPressed) {
    if(!expressRuntime)return false;
    const active=expressRuntime;
    inputVector(0);
    if(backPressed||interactPressed)active.ride=requestExpressStop(active.ride);
    interactPressed=false;
    active.ride={...active.ride,look:Math.max(-1.45,Math.min(1.45,active.ride.look+(pad?.lookX||0)*delta*1.35))};
    if(active.boarding>0){
      active.boarding=Math.max(0,active.boarding-delta);
      active.view.sync(expressVisualState(),delta);
      active.view.status(active.direction==='southbound'?'Boarding · 721 East':'Boarding · Rock Hill',
        active.direction==='southbound'?'Rock Hill Old Town':'Charlotte · 721 East');
      return true;
    }
    if(active.direction==='southbound')return tickSouthboundCoach(active,delta,pad);
    const boxes=expressDynamicObstacles();
    const overlap=(a,b)=>Math.max(0,Math.min(a.maxX,b.maxX)-Math.max(a.minX,b.minX))*
      Math.max(0,Math.min(a.maxZ,b.maxZ)-Math.max(a.minZ,b.minZ));
    active.ride=advanceExpress(active.ride,delta,{
      arrivalInfo:active.arrival,
      clear:(pose,previous)=>{
        const after=expressCoachBounds(pose),before=expressCoachBounds(previous);
        return !(sceneInfo.colliders||[]).some(o=>(o.maxY??o.top??Infinity)>0&&(o.minY??o.y??0)<3.05&&overlap(after,o)>.0001)
          &&!boxes.some(o=>overlap(after,o)>overlap(before,o)+.0001);
      },
    });
    if(active.ride.phase==='handoff'){
      const arrived=commitExpressHandoff(active.ride,{scene:EXPRESS_CHARLOTTE.scene,info:active.arrival});
      if(arrived.phase==='approach'){
        const preparedExpressScene=active.arrival;
        active.arrival=null;
        active.view.dispose();
        active.view=null;
        active.ride=arrived;
        // The existing road scene rebuild is a seam, not a teleport to the
        // destination curb. Mount the same seat at the driveway entrance
        // before the next rendered frame, and don't haul along Jordan's car.
        const temporary={...arrived.pose,y:0};
        swapScene(EXPRESS_CHARLOTTE.scene,{player:temporary,vanState:null,mode:'foot',preparedExpressScene});
        sceneChangeListener?.({sceneId:currentSceneId,missionId:null,freeRoam:true});
        updateCamera(0,true);
        return true;
      }
    }
    active.view.sync(expressVisualState(),delta);
    if(active.ride.phase==='terminal'&&active.ride.stopQueued){
      const receipt=disembarkExpress(active.ride,{info:sceneInfo,blockers:boxes});
      if(receipt){
        releaseExpressRuntime();
        plantWalkingPlayer(receipt.player);
        playerMesh.position.set(player.x,player.y,player.z);
        playerMesh.rotation.y=player.heading;
        playerMesh.visible=true;
        orbitYaw=0;setPrompt(null);updateCamera(0,true);
        callbacks.onChesterBusSettlement?.({role:'passenger-arrival'});
        hud.showTutorial('Charlotte · 721 East curb',4);
        return true;
      }
    }
    const instructions=liveController?'B · Request stop':'E · Request stop';
    active.view.status(active.ride.phase==='terminal'?'Doors open · 721 East':'Next: Charlotte · 721 East',
      active.ride.stopQueued?(active.ride.phase==='terminal'?'Waiting for a clear curb':'Stop requested'):instructions,
      active.ride.stopQueued);
    return true;
  }

  function releaseLocalBus() {
    localBusView?.dispose();
    localBus = localBusView = null;
    localBusLook = 0;
    localBusAnnouncement = '';
    localBusOperatorPressed = false;
  }

  function localBusStopObjective(driverPadEdge) {
    const state = localBus?.read();
    if (!state || state.role || passengerRail || expressRuntime || cabinLocked() || mode !== 'foot' || currentMissionId || !footState.grounded ||
        furnitureSeat || livePickup.active || photoMode || readRide(save).active) return false;
    const near = localBus.stops.findIndex((_,i)=>distance(player,localBus.curb(i))<=1.65);
    if (near<0) return false;
    if (!state.atStop || state.stop.id !== localBus.stops[near].id) {
      setPrompt(`${localBus.label} · ${localBus.stops[near].name} · Wait at the curb`);
      return true;
    }
    const controller = liveController ? ' · LB+RB · Drive route' : ' · G · Drive route';
    const expressStop=atExpressBoardingCurb();
    const expressChord=liveController?.buttons?.[PAD.LB]?.pressed&&gamepadXActFrame;
    const expressHint=expressStop?' · '+(liveController?'LB + X':'H')+' · Northbound coach':'';
    setPrompt(`E · Board ${localBus.label} · $${CHESTER_BUS_FARE}${controller}${expressHint}`);
    if(expressStop&&(expressBoardPressed||expressChord)){
      interactPressed=expressBoardPressed=false;
      startExpressRuntime(state);
      return true;
    }
    if (!interactPressed && !localBusOperatorPressed && !driverPadEdge) return true;
    const role = localBusOperatorPressed || driverPadEdge ? 'driver' : 'passenger';
    interactPressed = localBusOperatorPressed = false;
    if (role === 'passenger' && (save.profile?.cash || 0) < CHESTER_BUS_FARE) {
      hud.showToast(`${localBus.label} fare is $${CHESTER_BUS_FARE}.`, 3);
      return true;
    }
    if (!localBus.board(role)) return true;
    if (role === 'passenger') {
      const fare = callbacks.onChesterBusSettlement?.({ role, legs:0 });
      if (!fare?.ok) {
        localBus.requestStop();
        localBus.leave();
        hud.showToast('The fare could not be saved. You were not charged.', 3);
        return true;
      }
      save = fare.save;
      hud.setSave(save);
    }
    if (cabinRide) {
      clearCabinRide();
      syncPhone();
    }
    keys.clear();
    endLiveDialogue();
    hud.hideSubtitle?.();
    localBusLook = role === 'passenger' ? .62 : 0;
    localBusAnnouncement = '';
    if (playerMesh) playerMesh.visible = false;
    updateCamera(0, true);
    return true;
  }

  function advanceLocalBus(delta, pad, backPressed) {
    if (!localBus) return false;
    const before = localBus.read();
    if (before.role) {
      inputVector(0);
      if (backPressed || interactPressed) localBus.requestStop();
      interactPressed = false;
      localBusLook = Math.max(-1.45, Math.min(1.45, localBusLook + (pad?.lookX || 0)*delta*1.35));
    }
    const trafficBoxes=sceneInfo?.localTraffic?.obstacleBoxes?.() || traffic?.obstacleBoxes?.() || [];
    const crossings=localBus.id==='charlotte-local' && traffic?.signalSnapshot?.();
    const highwayBoxes=localBus.id==='rock-hill-local' && Array.isArray(sceneInfo?.traffic)
      ? sceneInfo.traffic.flatMap(other=>other.collider?[other.collider]:[]) : [];
    const curbClearance = currentVehicleConfig().collision;
    const carWidth=curbClearance.halfWidth??curbClearance.radius??1;
    const carLength=(curbClearance.halfLength??1.4)+carWidth;
    const carX=Math.abs(Math.sin(vanState.heading))*carLength+Math.abs(Math.cos(vanState.heading))*carWidth;
    const carZ=Math.abs(Math.cos(vanState.heading))*carLength+Math.abs(Math.sin(vanState.heading))*carWidth;
    const taxi=cabinTrafficBox();
    const railroadBoxes=localBus.id==='chester-local' ? sceneInfo?.walnutRailroad?.obstacleBoxes?.()||[] : [];
    const boxes=[...trafficBoxes,...highwayBoxes,...railroadBoxes,...(taxi?[taxi]:[])];
    if (vanMesh) boxes.push({minX:vanState.x-carX,maxX:vanState.x+carX,minZ:vanState.z-carZ,maxZ:vanState.z+carZ});
    const pedestrians=sceneInfo?.sidewalkLife?.crossingTraffic?.()?.pedestrians||[];
    for (const foot of [...pedestrians,...(!before.role&&mode==='foot'?[player]:[])]) {
      boxes.push({minX:foot.x-.42,maxX:foot.x+.42,minZ:foot.z-.42,maxZ:foot.z+.42});
    }
    const state=localBus.step(delta,{
      gas:Math.max(pad?.accelerate||0,keys.has('w')||keys.has('arrowup')?1:0,Math.max(0,-(hud.touchState?.y||0))),
      brake:Math.max(pad?.brake||0,keys.has('s')||keys.has('arrowdown')?1:0,Math.max(0,hud.touchState?.y||0)),
      clear:(pose,current)=>{
        const body = chesterBusBody(pose), old = chesterBusBody(current);
        const overlap = (a,b)=>Math.max(0,Math.min(a.maxX,b.maxX)-Math.max(a.minX,b.minX))
          * Math.max(0,Math.min(a.maxZ,b.maxZ)-Math.max(a.minZ,b.minZ));
        // A merge into an occupied lane or a pedestrian crossing holds the
        // bus. A spawn overlap may resolve but cannot deepen.
        if (crossings?.length) {
          const axis=Math.abs(Math.sin(current.heading))>Math.abs(Math.cos(current.heading))?'x':'z';
          const contains=(a,j)=>a.maxX>j.x-8&&a.minX<j.x+8&&a.maxZ>j.z-6&&a.minZ<j.z+6;
          if(INTERSECTIONS.some(j=>contains(body,j)&&!contains(old,j)&&
              crossings.find(signal=>signal.id===j.id)?.[axis]==='red')) return false;
        }
        return !boxes.some(other=>overlap(body,other)>overlap(old,other)+.0001);
      },
    });
    localBusView?.sync(state, delta);
    if (!state.role) return false;
    const announcement = state.atStop ? `Now at ${state.stop.name}` : `Next: ${state.next.name}`;
    if (announcement !== localBusAnnouncement) {
      localBusAnnouncement = announcement;
      audio.blip?.(664,.09,'sine',.07);

    }
    if (state.request && state.atStop) {
      const ground = groundAt(footSurfaces,state.curb.x,state.curb.z,{feetY:.5});
      if (ground && !blockedByCapsule([...solidColliders(),...boxes],state.curb.x,state.curb.z,ground.top)) {
        const receipt = localBus.leave();
        const heading = Math.atan2(state.curb.x-state.x,state.curb.z-state.z);
        player = { ...player, x: state.curb.x, y:ground.top, z: state.curb.z, heading, speed:0 };
        footYaw=heading; orbitYaw=0;
        footState={ x:player.x, y:player.y, z:player.z, vy:0, grounded:true };
        if (playerMesh) {
          playerMesh.position.set(player.x,player.y,player.z);
          playerMesh.visible=true;
        }
        if (receipt.role === 'passenger') callbacks.onChesterBusSettlement?.({role:'passenger-arrival'});
        if (receipt.role === 'driver' && receipt.legs) {
          const wages=callbacks.onChesterBusSettlement?.(receipt);
          if (wages?.ok) {save=wages.save;hud.setSave(save);}
          hud.showToast(wages?.ok?`Route pay · +$${CHESTER_BUS_DRIVER_PAY*receipt.legs}`:'Route pay could not be saved.',3);
        }
        localBusView?.status(null);
        setPrompt(null);
        updateCamera(0,true);
        return true;
      }
      localBusView?.status('Waiting for a clear sidewalk','Exit blocked',true);
      return true;
    }
    const controls = liveController
      ? state.role==='driver'?'RT/LT · Throttle/brake · B · Leave route':'B · Request stop'
      : state.role==='driver'?'W/S · Throttle/brake · E · Leave route':'E · Request stop';
    setPrompt(null);
    localBusView?.status(announcement,state.request ? 'Stop requested' : controls,state.request);
    return true;
  }

  function tick({ delta, frameMs, elapsed: engineElapsed, synthetic = false }) {
    const mealDelta=mealPresentationDelta(delta,synthetic?null:frameMs);
    // `debugTick` advances the simulation on demand; those deltas are test input,
    // not frame times, so they must not pollute the pacing evidence.
    if (!synthetic && Number.isFinite(frameMs) && frameMs > 0) {
      frameSamples.push(frameMs);
      if (frameSamples.length > 240) frameSamples.shift();
    }
    if (destroyed) return;
    if (approvedOnly && !playerFigure) return;
    syncCatalogPlayback();
    if (coopPeers.length) guests.update(coopPose(), coopPeers, delta, engineElapsed);
    resumeCompletedMission();
    refreshWorldMissionRoute();
    if (CUSTOM_MUSIC_TRACKS.length) syncCustomMusicRoute();
    if (save.world?.sideHustles?.active || hustleRouteKey) syncSideHustleRoute();
    // First real frame: the scene is built and the player is planted, so the
    // overlay can go. Guarded because a scene swap re-enters the loop.
    if (!firstFrameSeen) {
      firstFrameSeen = true;
      loadingScreen.stage('render');
      loadingScreen.ready();
    }
    // The debug surface is created by the app bootstrap after the session, so
    // the QA hooks are installed on the first frame that finds it.
    if (typeof window !== 'undefined' && window.__TGG_WORLD__ && !window.__TGG_WORLD__.vehicleMotion) {
      window.__TGG_WORLD__.vehicleMotion = vehicleMotionSnapshot;
      window.__TGG_WORLD__.character = characterSnapshot;
      window.__TGG_WORLD__.loading = () => loadingScreen.state;
      window.__TGG_WORLD__.rideshare = rideshareSnapshot;
    }
    if (playerCharacter?.update) {
      playerCharacter.update(delta, engine.camera.position.distanceTo(playerMesh?.position || engine.camera.position));
    }
    breathing = engineElapsed;
    if(liveDialogue){
      // Engine delta intentionally drops hitch time for movement. A spoken
      // subtitle and its shot share real render time instead of falling out of
      // sync on slow portrait devices or software-rendered QA.
      liveDialogue.age+=Math.min(.95,Math.max(0,Number.isFinite(frameMs)?frameMs/1000:delta));
      if((!liveDialogue.modal&&liveDialogue.age>=liveDialogue.duration)||mode!=='foot'||reduceItemMotion()||photoMode||furnitureBuild||
        hud.paused||hud.phoneOpen||cinematicPlayer?.active||!liveDialogue.npc.mesh.visible||
        distance(player,liveDialogue.npc.mesh.position)>4.4)endLiveDialogue();
    }
    updateSharedWorldRadio(delta);
    if(vanMesh)vanMesh.userData.worldRadioBass=worldRadio.bassLevel?.()||0;
    sceneInfo?.crewMeet?.update(delta,{hour:cityHour,focus:mode==='vehicle'?vanState:player});
    const blocked = sparring || crewMeetPanel || nextAlbumsOverlay || darkDaysOverlay || cultureOpen() || radioDialog || furnitureBuild || streetballPanel || wardrobePanel || hud.dialogueOpen || hud.paused || hud.phoneOpen || sequencerOpen || studioConsoleOpen || recordingOpen || stadiumDirector || completed || hud.state.completeOpen;
    const connectedPad = connectedGamepad();
    const padFrame = connectedPad ? gameplayPad(connectedPad) : null;
    const padBlocked = blocked || photoMode || cinematicPlayer?.active ||
      rolloutDirector?.isOpen() || act2Director?.isOpen() ||
      (connectedPad && isMenuSurfaceOpen());
    const backUsedByMenu = menuGamepadButtonHeld(connectedPad, PAD.B) || menuGamepadButtonHeld(connectedPad, PAD.Y);
    const actUsedByMenu = menuGamepadButtonHeld(connectedPad, PAD.A) || menuGamepadButtonHeld(connectedPad, PAD.X);
    const busBack = Boolean(connectedPad?.buttons?.[PAD.B]?.pressed);
    const busBackEdge = busBack && !localBusBackHeld && !backUsedByMenu && !padBlocked;
    localBusBackHeld = busBack;
    const busDrive = Boolean(connectedPad?.buttons?.[PAD.LB]?.pressed && connectedPad?.buttons?.[PAD.RB]?.pressed);
    const busDriveEdge = busDrive && !localBusDriveHeld && !padBlocked;
    localBusDriveHeld = busDrive;
    if (padBlocked) localBusOperatorPressed = expressBoardPressed = false;
    if (recorder?.active && !synthetic) {
      if (padBlocked || document.hidden) {
        recorder.releaseKeyboard();
        recorder.pad([]);
      } else {
        recorder.pad(controllerPlaytestActions(padFrame, connectedPad, mode));
        recorder.sample(engine.stats?.fps, () => performance.memory?.usedJSHeapSize ?? null);
      }
    }
    callbacks.onPlaytestFrame?.();
    livePad = padBlocked ? null : padFrame;
    liveController = padBlocked ? null : connectedPad;
    const tvRemote=padBlocked?null:homeTvRemoteState();
    const tvDirection=sampleHomeTvPad(!!connectedPad?.buttons?.[PAD.LEFT]?.pressed,!!connectedPad?.buttons?.[PAD.RIGHT]?.pressed,{accept:!!tvRemote});
    if(tvDirection)tuneHomeTv(tvDirection);
    if(!tvRemote)tvCaptionVoice.stop();
    refreshTvRemote(tvRemote?homeTvRemoteState():null);
    gamepadXActFrame = sampleWorldX(connectedPad,{ accept:!padBlocked&&(mode==='foot'||Boolean(chesterRaceStartCandidate())), consumed:actUsedByMenu });
    hud.setChesterFootLayout?.(mode==='foot'&&onChesterLot());
    const cabinBack=Boolean(connectedPad?.buttons?.[PAD.B]?.pressed);
    const cabinBackPressed=cabinBack&&!cabinPadB&&!padBlocked&&!backUsedByMenu;
    cabinPadB=cabinBack;
    if (vehiclePadExit.sample(padFrame, {
      driving: mode === 'vehicle' && !!vanMesh, blocked: padBlocked || backUsedByMenu,
      entering: !!seatEntry, exiting: !!seatExit,
    })) cycleVehicleCamera({ announce: false });
    if (padBlocked || actUsedByMenu) {
      padInteractLatch = !!padFrame?.act;
      arcadeWasPadX=Boolean(connectedPad?.buttons?.[PAD.X]?.pressed);
    }
    if (blocked||photoMode||cinematicPlayer?.active) hideChesterRoute();
    if (sceneInfo?.homePhysicalControls?.suspendDesk&&(padBlocked||document.hidden||mode!=='foot'||isMenuSurfaceOpen())) sceneInfo.homePhysicalControls.suspendDesk();
    if(blocked||photoMode||cinematicPlayer?.active||mode!=='foot'){
      if(kitchenActive())stopKitchenCooking('Another activity took over');
      if(furnitureApproach?.meal==='supper')furnitureApproach=null;
      if(familySupper){
        familyMeal.stop();
        familySupper=null;
        if(furnitureSeat?.phase==='sitting-down')furnitureSeat=requestFurnitureStand(furnitureSeat);
      }
    }
    sisterTv.update(mealDelta,player,{blocked:blocked||photoMode||!!cinematicPlayer?.active||mode!=='foot'||!inSisterTvRoom(),programClock:homeTvProgramClock()});
    if(manualFridge){
      if(blocked||photoMode||cinematicPlayer?.active||mode!=='foot'||kitchenActive()){manualFridge.dispose();manualFridge=null;}
      else {manualFridge.update(delta,{near:manualFridgeNear(),instant:reduceItemMotion()});if(!manualFridge.snapshot().active)manualFridge=null;}
    }
    const familyLaundry=sceneInfo?.home?.familyLaundry;
    if(familyLaundry){
      if(currentMissionId||mode!=='foot')familyLaundry.reset();
      else familyLaundry.update(delta,{paused:blocked||photoMode||!!cinematicPlayer?.active||document.hidden,reducedMotion:reduceItemMotion()});
    }
    privateWashPose.restore();
    const plumbingBlocked=blocked||photoMode||!!cinematicPlayer?.active||mode!=='foot'||document.hidden;
    privateBathroom.tick(sceneInfo,mealDelta,{blocked:plumbingBlocked});
    const finishedCare=homeDetails.update(mealDelta,player,{blocked:plumbingBlocked,grounded:footState.grounded,programClock:homeTvProgramClock()});
    if(finishedCare&&sceneInfo){
      const place=onChesterLot()?'chester-family-home':ownsBuildZone(save)&&currentSceneId==='scene-apartments'?'apartment-2b':null;
      if(place)applyHomeBodyCare(finishedCare,place);
    }
    railReboardDelay=Math.max(0,railReboardDelay-delta);
    if(passengerRail){
      tickPassengerRail(delta,connectedPad,{blocked:padBlocked,backUsed:backUsedByMenu,actUsed:actUsedByMenu});
      return;
    }
    const buildUnit=blocked?null:decorateHomeUnit(true);
    hud.setDecorateHouse?.(!!buildUnit);
    hud.setSpectrumOnline?.(activeSpectrumConnection(buildUnit));
    const cinematicSpeakerActor = cinematicSpeakerName
      ? npcs.find((npc) => npc.data?.name === cinematicSpeakerName || npc.data?.id === cinematicSpeakerName) || null
      : null;
    const ambientSeating=(onChesterLot()&&save.world?.entry?.chapterOneKit===true)||
      (currentSceneId==='scene-apartments'&&ownsBuildZone(save));
    if(ambientSeating)indoorSeating.step(onChesterLot()?'scene-family-home':currentSceneId,sceneInfo,npcs,delta,{
      enabled:!currentMissionId&&!cinematicPlayer?.active,
      hold:blocked||photoMode||!!livePickup.active||!!liveDialogue,player,colliders:solidColliders(),
      reservedSeatId:kitchenSeat?.id||furnitureSeat?.seat.id||furnitureApproach?.seat.id,reduced:reduceItemMotion(),
      hour:cityHour,day:cityDay,televisionAvailable:onChesterLot(),manualTv:familyTvManual,
      furnitureActivity:elapsed<familyFurnitureAttentionUntil,
    });
    syncCarolinasCastPilot();
    npcs.forEach((npc, index) => {
      const near = distance(player, npc.mesh.position);
      const time = engineElapsed + index * 1.7;
      const talking = npc === cinematicSpeakerActor || (liveDialogue ?
        npc===liveDialogue.npc&&!liveDialogue.playerSpeaking&&liveDialogue.age<liveDialogue.duration-.32 :
        near<3.4&&hud.dialogueOpen);
      if(ambientSeating&&indoorSeating.present(npc,delta,time,talking,mealDelta))return;
      if (near < 7) {
        const yaw = Math.atan2(player.x - npc.mesh.position.x, player.z - npc.mesh.position.z);
        const diff = ((yaw - npc.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        npc.mesh.rotation.y += diff * Math.min(1, delta * 5);
      }
      if (!npc.visual?.update(delta, talking, near)) {
        const figure = npc.visual?.fallback || npc.mesh;
        animateAvatar(figure, { speed: 0, time, talking });
        updateStudioFace(figure, { time, talking });
      }
    });
    if (cinematicPlayer?.active) {
      hideLiveEvent();
      advanceCinematicTravel();
      cinematicPlayer.update(delta);
      cinematicExpressions.forEach((value, actor) => {
        const target = cinematicActor(actor);
        if (target?.mesh) setStudioExpression(target.mesh, value);
      });
      updateCamera(delta);
      return;
    }
    if (photoMode) {
      hideLiveEvent();
      updateCamera(delta);
      return;
    }
    if (sceneInfo?.rings) {
      const pulse = reducedMotion ? 1 : 1 + Math.sin(engineElapsed * 2.4) * 0.06;
      Object.values(sceneInfo.rings).forEach((ring) => {
        ring.scale.setScalar(pulse);
        const glow = ring.userData.pulse;
        if (glow && !reducedMotion) glow.beam.material.opacity = 0.04 + Math.abs(Math.sin(engineElapsed * 1.6)) * 0.05;
      });
    }
    // Presentation-only life: shop glow, sign electricity and road steam.
    sceneInfo?.animate?.(engineElapsed, { reducedMotion, hour: cityHour });
    tickUptownBusker();
    const lowItemMotion=reduceItemMotion();
    furnitureMotion?.tick(delta,lowItemMotion);
    updatePlacedObjects(sceneInfo,elapsed,delta,lowItemMotion||engine.settings.mobile===true||
      engine.profile==='mobile-low'||engine.profile==='performance');
    if (districtCast) {
      districtCast.setFocus(player.x, player.z);
      districtCast.animate(engineElapsed);
    }
    if (sparring && (hud.paused || hud.phoneOpen || hud.dialogueOpen || photoMode)) closeSparring();
    if (sparring && presentSparring(delta,engineElapsed)) {
      if(sceneInfo?.blockPartyVignettes){
        streetActionReactions.tick(delta);
        sceneInfo.blockPartyVignettes.update(delta,{x:player.x,z:player.z,hour:cityHour,mobile:!!engine.settings.mobile,reducedMotion:reduceItemMotion()});
      }
      hud.consumeTouchAction?.();
      padInteractLatch=gameplayPad(connectedGamepad()).interact;
      updateCamera(delta);
      return;
    }
    if (blocked) {
      stopChesterErrandWait('Waiting cancelled · parcel unchanged.');
      hideLiveEvent();
      localBusView?.status(null);
      expressRuntime?.view?.status(null);
      // The Chester match sim runs its own clock inside the open court panel;
      // continue rendering its actors/ball while free-roam input is blocked.
      chesterCourtFrame?.life.update(delta);
      hud.consumeTouchAction?.();
      // Presentation-only life continues under a dialogue: the door slide has
      // to finish, or the player stays mid-entry with the van undrivable.
      if (seatEntry || seatExit) advanceSeatTransition(delta);
      updateCamera(delta);
      return;
    }

    elapsed += delta;
    // One in-game hour every 24 seconds, so schedules visibly change.
    const previousHour = cityHour;
    if (!currentMissionId && Number.isFinite(delta) && delta > 0) {
      const minutes = delta * 2.5;
      needsActiveMinutes += minutes;
      if (mode === 'foot' && streetballCarryover(save).remainingSeconds > 0) {
        streetballActiveSeconds += delta;
        if (streetballActiveSeconds >= 1) {
          save = callbacks.onStreetballCooldown?.(streetballActiveSeconds) || save;
          streetballActiveSeconds = 0;
        }
      }
      if (furnitureSeat?.phase === 'seated'&&!isPrivateToiletSeat(furnitureSeat.seat)) needsSeatedMinutes += minutes;
    }
    let hourIncrement=delta/24;
    if(chesterErrandWait){
      const waiting=chesterErrandWait;
      const moving=keys.has('w')||keys.has('a')||keys.has('s')||keys.has('d')||
        keys.has('arrowup')||keys.has('arrowdown')||keys.has('arrowleft')||keys.has('arrowright')||
        Math.hypot(livePad?.x||0,livePad?.y||0)>.15||
        Math.hypot(hud.touchState?.x||0,hud.touchState?.y||0)>.15;
      if(moving||busBackEdge||photoMode||cinematicPlayer?.active||waiting.scene!==sceneInfo||
         !chesterErrandWaitOffer(save,errandWaitContext(waiting.site))){
        stopChesterErrandWait('Waiting cancelled · parcel unchanged.');
      }else{
        const fast=chesterErrandWaitHours({day:cityDay,hour:cityHour},waiting.opening,delta);
        hourIncrement=fast>0?fast:hourIncrement;
      }
    }
    cityHour = (cityHour + hourIncrement) % 24;
    const midnight = cityHour < previousHour;
    if (midnight) {
      cityDay += 1;
      // The royalty ledger settles once per city day. The settlement id inside
      // the ledger is the authority, so a reload, a second midnight or a
      // replayed call cannot pay the same night twice.
      const settled = callbacks.onReleaseDay?.({ day: cityDay });
      if (settled) {
        save = settled;
        hud.setSave(save);
      }
      if (Object.keys(readStorefronts(save)).length) storefrontAction('collect', {}, { quiet:true });
    }
    // Write the clock on every hour, not just at midnight: saving only the
    // midnight hour is what made a reload drop the player back to 00:00.
    if (midnight || Math.floor(cityHour) !== Math.floor(previousHour)) {
      const clocked = callbacks.onWorldClock?.({ hour: cityHour, day: cityDay,
        activeMinutes: needsActiveMinutes, seatedMinutes: needsSeatedMinutes });
      if (clocked) {
        save = clocked;
        needsActiveMinutes = 0;
        needsSeatedMinutes = 0;
      }
    }
    if (midnight) syncPhone();
    else if (Math.floor(cityHour) !== Math.floor(previousHour)) syncChartCover();
    if(chesterErrandWait&&chesterShopInfo(chesterErrandWait.site,{day:cityDay,hour:cityHour})?.open){
      stopChesterErrandWait('Shop open · walk through its door and complete your delivery at the counter.');
      engine.applyHour?.(cityHour);syncStreetLife();refreshWeather({announce:true});
    }
    // Re-blend the lighting as the clock moves (twice a second), so dawn and
    // dusk arrive with the schedules instead of snapping on a preset.
    lightingAccumulator += delta;
    if (lightingAccumulator >= 0.5) {
      lightingAccumulator = 0;
      engine.applyHour?.(cityHour);
      syncStreetLife();
      refreshWeather({ announce: true });
    }
    sceneInfo?.laundryDisplay?.update(save, { day: cityDay, hour: cityHour }, delta);
    if (run?.status === 'active') missionElapsed += delta;
    hudAccumulator += delta;
    if (hudAccumulator > 0.2) {
      hudAccumulator = 0;
      hud.setTimer(missionElapsed, mission?.timeLimitSeconds || PAR_SECONDS);
      if (mission && run) hud.setMission(mission, run);
      drawMap();
    }

    const drivewayDrive = mode === 'vehicle' && playerSeatId === 'driver' && !currentMissionId && !seatEntry && !seatExit
      && (currentSceneId === 'scene-family-home' || currentSceneId === 'scene-neighborhood');
    const preDrive = drivewayDrive ? {x:vanState.x,z:vanState.z} : null;
    const lordGPrevious=currentSceneId===LORD_G_RUN.startScene&&mode==='vehicle'&&lordGActive()?.step===0
      ?{x:vanState.x,z:vanState.z}:null;
    const movementScene = currentSceneId;
    updateSouthboundStandby(delta);
    const castWalkStart=(currentSceneId==='scene-neighborhood'||(['scene-family-home',KEON_VAULT.scene].includes(currentSceneId)&&castGroundMarker?.visible))
      ?{x:player.x,z:player.z}:null;
    const activeCabin=cabinLocked();
    const aboardLocalBus = expressRuntime
      ? !activeCabin && tickExpressRuntime(delta,livePad,busBackEdge) : advanceLocalBus(delta,livePad,busBackEdge);
    if(activeCabin){inputVector(0);updateCabinRide(delta,cabinBackPressed);}
    else if (!aboardLocalBus && mode === 'foot') {
      arcadeWasPadX=Boolean(connectedPad?.buttons?.[PAD.X]?.pressed);
      const chase=arcadePursuit.update(delta,{driving:false});
      arcadeView?.update(null,arcadeStunts.view(),delta,{pursuit:chase,tunnelAlreadyMounted:!!darkDaysTunnel});
      updateFoot(delta,mealDelta);
    }
    else if (!aboardLocalBus && !activeCabin) updateVehicle(delta);
    if (currentSceneId !== movementScene) return;
    if (mode === 'vehicle' && vehiclePadExit.stopping) {
      interactPressed = false;
      if (vehiclePadExit.takeAtStop(vanState.speed, { entering: !!seatEntry, exiting: !!seatExit })) exitVehicle();
    }
    if(vanMesh?.userData.lighting){
      const pose=vanMesh.position;
      syncVehicleContactSurface(vanMesh,groundAt(footSurfaces,pose.x,pose.z,{feetY:pose.y})?.top);
    }
    const drivewayHop = preDrive && mode === 'vehicle' && crossFamilyDriveway(currentSceneId, preDrive, vanState);
    if (drivewayHop) { crossGarageMouth(drivewayHop); return; }
    // Door closing continues after the body is back on foot, so an exit does
    // not leave a door frozen half-open when the vehicle update stops.
    updateVehicleDoors(vanMesh, delta);
    updateTransportRide(delta);
    updateTransportPassenger(delta);
    // Scenes may animate their own scenery (neighbourhood traffic, wildlife
    // turning to look). It is presentation only; no gameplay state lives here.
    const expressVehicle=expressRuntime?{...expressRuntime.ride.pose,speed:expressRuntime.ride.speed,halfWidth:1.1,halfLength:3.1}:null;
    sceneInfo?.update?.(delta, { player:expressVehicle||player, hour:cityHour,
      vehicle:expressVehicle||(mode==='vehicle'?vanState:null),vehicleMesh:vanMesh });
    sceneInfo?.walnutRailroad?.update(delta,{
      player:mode==='foot'?player:null,vehicle:mode==='vehicle'?vanState:null,
      onBell:({x,gain})=>{
        const focus=mode==='vehicle'?vanState:player;
        audio.cue?.('railroad-bell',{pan:Math.max(-1,Math.min(1,(x-focus.x)/18)),gain});
      },
    });
    if(currentSceneId===CHESTER_STATE_PARK_SCENE_ID&&chesterParkRun?.status==='running'){
      chesterParkRun=advanceChesterParkRun(chesterParkRun,player,delta);
      if(chesterParkRun.status==='finished')hud.showToast('Park run complete · '+Math.floor(chesterParkRun.elapsed)+'s',4.5);
    }
    if (sceneInfo?.blockPartyVignettes) {
      streetActionReactions.tick(delta);
      const focus=mode==='vehicle'?vanState:player;
      sceneInfo.blockPartyVignettes.update(delta,{x:focus.x,z:focus.z,hour:cityHour,mobile:!!engine.settings.mobile,reducedMotion:reduceItemMotion()});
    }
    const streetHorn=chesterHornPending;
    sceneInfo?.sidewalkLife?.update(delta,{vehicle:vanMesh?vanState:null,horn:streetHorn,
      trafficBoxes:sceneInfo?.localTraffic?.obstacleBoxes?.()});
    if (sceneInfo?.localTraffic) {
      const { halfWidth, halfLength, radius } = currentVehicleConfig().collision;
      const bodyRadius = halfWidth ?? radius;
      sceneInfo.localTraffic.update(delta, {
        // The truck footprint is three discs, so the bumper reaches one
        // radius beyond the nose/rear probe used by resolveVehicleFootprint.
        vehicle: vanMesh ? { ...vanState, halfWidth: bodyRadius, halfLength: (halfLength ?? 1.3) + bodyRadius } : null,
        player: mode === 'foot' ? player : null,
        night: cityHour>=19.25||cityHour<6.75,
        horn: streetHorn,
        raceRival: chesterRivalBox(chesterRace) || cabinTrafficBox(),
        localBus: localBus?chesterBusBody(localBus.read()):null,
        ...sceneInfo?.sidewalkLife?.crossingTraffic?.(),
        onHorn: ({x,z})=>{
          const focus=mode==='vehicle'?vanState:player;
          const range=Math.hypot(focus.x-x,focus.z-z);
          if(range<24) audio.cue?.('horn',{pan:Math.max(-1,Math.min(1,(x-focus.x)/16)),gain:Math.max(.08,.33-range*.011)});
        },
      });
    }
    chesterHornPending=false;
    sceneInfo?.streetballCourtLife?.update(delta,mode==='vehicle'?vanState:player);
    sceneInfo?.chesterSocial?.reserveHangout?.(!currentMissionId&&!readRide(save).active ? readCrewHangout(save)?.kind : null);
    sceneInfo?.chesterSocial?.update(delta,{focus:mode==='vehicle'?vanState:player,
      viewer:mode==='foot'?player:null,hour:cityHour});
    // A marked attraction owns Interact inside its physical radius. Chester's
    // district-wide east-side walking handoff must not consume the same press.
    syncCrewGuest(delta);
    if (aboardLocalBus) {
      const aboard=expressVehicle||localBus?.read();
      if(aboard){
        traffic?.update(delta, {hour:cityHour, player:aboard,playerOnFoot:false,weather,
          van:vanMesh?vanState:null,obstacles:[...(sceneInfo?.colliders||[]),chesterBusBody(aboard)]});
        if(expressVehicle)for(const geo of sceneInfo.geoPlaces||[sceneInfo.geo])geo?.update?.(aboard);
      }
      updateCamera(delta);
      return;
    }
    const atCurbOpening = !activeCabin && actionOpeningObjective(delta);
    tickChesterRoute(delta,engineElapsed);
    tickLiveCityEvent(delta,engineElapsed);
    noteLordGDrive(lordGPrevious);
    const atAttraction = activeCabin || updateCabinRide(delta,cabinBackPressed) || atCurbOpening || southboundBoardObjective() || localBusStopObjective(busDriveEdge) || chesterRaceObjectives(delta) || chesterValetObjectives() ||
      passengerRailObjective(connectedPad) || crewMeetObjective() ||
      bowserTrunkObjective(delta) || lordGDropObjective() || lordGDispatchVehicle() || carolinasCastObjective(Boolean(castWalkStart&&distance(player,castWalkStart)>.002)) ||
      chesterArchitectureObjectives() || publicPlaceObjectives() || chesterCityObjectives() || chesterWalkInShopObjective() || crewHangoutObjectives() || sideHustleObjectives() ||
      motorsYardObjectives() || sparringObjectives() || cultureObjectives() || streetballObjectives() || nextAlbumsWorldObjective() || chesterCareerObjectives() || liveCityEventObjectives() || nearbySoundInteraction();
    localBusOperatorPressed = expressBoardPressed = false;
    // Gate handoff: driving through the edge of a built place continues the
    // journey in the next one, carrying the speed across.
    if (atAttraction) { /* the attraction handles this frame's prompt */ }
    else if (mode === 'vehicle') {
      followDirectionOfTravel();
      if (!synthetic && !currentMissionId && playerSeatId === 'driver' && !seatEntry && !seatExit &&
          typeof window !== 'undefined' && window.__TGG_GEO__ !== false) {
        regionalPreloader.update(currentSceneId, vanState, {
          destination: journey?.destination?.id,
          mobile: crowdProfileForQuality(engine.profile) === 'mobile',
        });
      }
      const hop = handoffAt(currentSceneId, guidance, vanState, journey);
      if (hop) {
        if (hop.to === 'scene-corridor') {
          enterCorridorFromNeighborhood();
          return;
        }
        if (hop.to === 'scene-apartments') {
          // The trip record and the parked spawn are the arrival path the E
          // anchor already used; the gate just stops asking for the keypress.
          if (!arrivalCommitted) {
            arrivalCommitted = true;
            callbacks.onHomeAction?.('arrive-charlotte', { save, sceneId: currentSceneId });
          }
          return;
        }
        if (hop.to === 'scene-neighborhood') {
          enterNeighborhoodFromCorridor(hop);
          return;
        }
      }
      // One line of guidance while driving any leg that has a spine.
      if (guidance?.hasSpine && !currentMissionId) {
        const readout = guidance.updateAt(vanState.x, vanState.z, vanState.heading);
        if (readout?.ok) setPrompt(vanState.speed < 1.5 ? `${readout.instruction} · E to get out` : readout.instruction);
      }
    } else if (onChesterLot()) {
      // The gate above is a vehicle edge, so a walker still had no way out of
      // the block. The same SC-9 crossing point now works on foot, and the car
      // waits in the near lane on the other side.
      const trigger = sceneInfo?.exitRoute?.triggerX ?? 70;
      if (player.x > trigger - 4 && Math.abs(player.z - (sceneInfo?.exitRoute?.from?.z??12)) < 5.5) {
        setPrompt('Press E to walk out of Chester onto SC-9 · I-77 North');
        if (interactPressed) {
          interactPressed = false;
          enterCorridorFromNeighborhood({ seat: false });
          return;
        }
      }
    }
    // Local city links complement the existing inter-city guidance gates.
    if (['scene-apartments', 'scene-district', 'scene-airport', 'scene-corridor', I85_SCENE, SOUTHERN_I77].includes(currentSceneId)) {
      const link = crossedRoadLink(currentSceneId, vanState, {
        driving: mode === 'vehicle' && playerSeatId === 'driver' && !seatEntry && !seatExit,
        missionId: currentMissionId,
        allowFeature: feature=>['i277','i85','i77-south'].includes(feature) &&
          (currentSceneId===I85_SCENE||currentSceneId===SOUTHERN_I77||i277Unlocked(save)),
      });
      if (link) { transferRoadLink(link); return; }
      const lockedConnector = !i277Unlocked(save) && mode==='vehicle' && !currentMissionId &&
        roadLinksFor(currentSceneId).some(row=>row.feature==='i277'&&distance(row,vanState)<row.radius);
      if(lockedConnector) setPrompt('Uptown connector · opens after your first night at 721 East');
      if(currentSceneId===SOUTHERN_I77&&mode==='vehicle') {
        const north=vanState.x<16.5;
        setPrompt(north?'I-77 North · Exit 65 / Chester':vanState.z>265?'Exit 62 · SC-56':vanState.z>115?'Exit 55 · SC-97 / Great Falls':'Great Falls local return · I-77 North');
        if(Math.abs(vanState.speed)<1.5&&interactPressed){interactPressed=false;exitVehicle();}
      }
      if(currentSceneId===I85_SCENE&&mode==='vehicle') {
        setPrompt(vanState.z>1?'I-85 South · local turnaround ahead':'Exit 38 · I-77 South · Rock Hill');
        if(Math.abs(vanState.speed)<1.5&&interactPressed){interactPressed=false;exitVehicle();}
      }
    }
    if (sceneInfo?.wild) {
      wildTickAccumulator += delta;
      if (wildTickAccumulator >= 0.4) {
        wildTickAccumulator = 0;
        callbacks.onWildTick?.({ player: { x: player.x, z: player.z }, sceneId: currentSceneId });
      }
    }
    const beforeRoomPrompt = promptWrites;
    if (atAttraction) { /* keep the attraction prompt above */ }
    else if (sceneInfo?.tourMarker) tourObjectives();
    else if (sceneInfo?.storefront) storefrontObjectives();
    else if (roadsideFoodObjectives()) { /* local counter or pickup lane owns this interaction */ }
    else if (chesterOutdoorFuelObjectives()) { /* separate, marked Chester outdoor fuel bay */ }
    else if (enterTrackedMission()) { /* physical entrance owns this interaction */ }
    else if (darkDaysWorldObjective()) { /* chapter interaction owns only its marked spot */ }
    else if (sceneInfo?.venue) {
      if (isDay4Mission(currentMissionId)) day4InteriorObjectives(delta);
      else interiorObjectives(delta);
    } else if (currentSceneId === 'scene-corridor' && mode === 'vehicle') corridorObjectives();
    else if (mode === 'vehicle' && !currentMissionId && (activeRegionalExit() || ['scene-neighborhood','scene-apartments'].includes(currentSceneId))) {
      const route = currentRoadExit();
      const stopped = Math.abs(vanState.speed) < 1.5;
      const local = familyLastMile();
      if (local?.phase === 'street-drive') setPrompt(local.instruction + (stopped ? ' · E to get out' : ''));
      else if (route) setPrompt(roadLinkPrompt(route, vanState) + (stopped ? ' · E to get out' : ''));
      if (stopped && interactPressed) { interactPressed = false; exitVehicle(); }
    }
    else if (mode === 'vehicle' && !currentMissionId && currentSceneId === 'scene-family-home') {
      // The drive, the apron and the bay are drivable, so the car needs the
      // same stop-and-step-out rule it has on the street.
      const stopped = Math.abs(vanState.speed) < 1.5;
      const local = familyLastMile();
      const exitHint = stopped ? ' · E to get out' : '';
      const starter = awaitingStarterGarageDeparture(save);
      setPrompt(starter ? 'Drive straight through the garage doors and driveway gate onto Main Street' + exitHint
        : local ? local.instruction + exitHint
        : stopped ? 'Press E to get out' : 'Drive · W/S accelerate and reverse · A/D steer · Space brake');
      if (stopped && interactPressed) { interactPressed = false; exitVehicle(); }
    }
    else if (sceneInfo?.homeAnchors?.length && mode === 'foot') {
      const homeScene = currentSceneId;
      homeObjectives(delta);
      if (currentSceneId !== homeScene) return;
    }
    else if (isDay4Mission(currentMissionId)) day4DistrictObjectives(delta);
    else if (
      currentMissionId === 'm1-02-the-room' ||
      currentMissionId === MAYA_INTRO_MISSION_ID ||
      currentMissionId === MAYA_TAKE_MISSION_ID ||
      currentMissionId === CHAPTER_EIGHT_PRODUCER_MISSION ||
      currentMissionId === CHAPTER_NINE_PRODUCER_MISSION
    ) studioObjectives(delta);
    else if (!currentMissionId && currentSceneId === 'scene-studio') {
      const seat = mode==='foot' && footState.grounded && availableFurnitureSeat((sceneInfo.furnitureSeats||[]).filter(freePlayerSeat),player,solidColliders());
      if (furnitureSeat) setSeatedPrompt();
      else if (seat && playerIdentityStatus !== 'loading') {
        setPrompt('Press E to sit on the '+seat.label);
        if(interactPressed){interactPressed=false;startFurnitureSeat(seat);}
      } else if (mode === 'foot' && sceneInfo.console && distance(player, sceneInfo.console) <= sceneInfo.console.radius) {
        setPrompt('E · Open console  |  J/K trim · U/I lows · N/M highs');
        if (interactPressed) { interactPressed = false; void openStudioConsole(); }
      } else ambientNpcTalk();
    }
    else if (!currentMissionId && currentSceneId === 'scene-airport') {
      if (mode === 'vehicle' && Math.abs(vanState.speed) < 2) {
        setPrompt('Press E to get out · P for missions');
        if (interactPressed) exitVehicle();
      } else if (mode === 'foot' && vanMesh && distance(player, vanState) <= 4.4) {
        setPrompt('Press E to get in · P for missions');
        if (interactPressed) enterVehicle();
      } else if (mode === 'foot') ambientNpcTalk();
      else setPrompt(null);
    }
    else if (!currentMissionId && currentSceneId === 'scene-district') districtObjectives(delta);
    else if (currentMissionId === 'm1-03-play-it-for-the-city') districtObjectives(delta);
    else if (currentMissionId === FREIGHT_MISSION_ID) freightRunObjectives(delta);
    else airportObjectives(delta);
    const lordGGuidance=mode==='vehicle'&&!atAttraction?lordGActive():null;
    if(lordGGuidance&&!hud.paused&&!hud.phoneOpen)
      setPrompt(lordGDrivingHint(lordGGuidance.step,currentSceneId,vanState));
    if(furnitureSeat&&mode==='foot'&&!currentMissionId&&!kitchenActive())setSeatedPrompt();
    else if (!atAttraction && (promptWrites===beforeRoomPrompt||!lastPrompt) && decorateHomeUnit() &&
        !promptBuiltObjectUse() && promptWrites===beforeRoomPrompt && sceneInfo?.playerFurniture) {
      if(furnitureApproach)setPrompt('Walking to the '+furnitureApproach.seat.label+' · move to cancel');
      else if(!offerFurnitureApproach(sceneInfo.furnitureSeats))setPrompt(null);
    }
    traffic?.update(delta, {
      hour: cityHour,
      player,
      playerOnFoot: mode === 'foot',
      // The parked cargo van is an obstacle too, not only while being driven.
      van: vanMesh ? { x: vanState.x, z: vanState.z, heading: vanState.heading, speed: vanState.speed } : null,
      obstacles: [...(sceneInfo.colliders||[]),
        ...(localBus?[chesterBusBody(localBus.read())]:[]), ...(cabinRide?[cabinTrafficBox()]:[])].filter(Boolean),
      onGreeting: onCitizenGreeting,
      streetDriver: mode === 'vehicle' ? vanState : null,
      horn: streetHorn,
      weather,
    });
    // `engine.profile` is the profile id string; the resolved profile object
    // is `engine.settings`, and that is where `mobile` lives.
    engine.setSceneId?.(currentSceneId);
    const overlay = weatherOverlayPolicy({
      frameMs: Number.isFinite(frameMs) && frameMs > 0 ? frameMs : 0,
      mobile: engine.settings?.mobile === true,
      visible: weatherOverlayVisible,
    });
    weatherOverlayVisible = overlay.visible;
    weatherFx.update({
      rain: overlay.visible ? sceneRainAmount(currentSceneId, sceneInfo, weather.rain, weatherFxEnabled) : 0,
      exclusions: sceneInfo?.weatherExclusions || [],
      wind: weather.wind,
      center: mode === 'vehicle' ? vanState : player,
      delta,
      enabled: weatherFxEnabled && overlay.visible,
      profile: engine.profile,
    });
    checkTrafficLaws();
    tickDarkDaysDrive(delta);
    discoverLandmarks();
    // Placed assets stream by distance: the record stays, the mount does not.
    streamPlacements(delta);
    if (sceneInfo?.geoPlaces) {
      const position = mode === 'vehicle' ? vanState : player;
      sceneInfo.geoPlaces.forEach((geo) => geo.update(position));
    }
    updateCamera(delta);
    // The district's detail tiers follow the camera that was just placed. The
    // hysteresis inside detailLod keeps a camera hovering on a threshold from
    // strobing the tiers.
    if (sceneInfo?.detailLod) {
      sceneInfo.detailLod.update(engine.camera.position.distanceTo(sceneInfo.root?.position || engine.camera.position));
    }
    if (!familyWelcomeShown && familyLastMile()?.arrived) {
      familyWelcomeShown = true;
      hud.showToast('Welcome home · The Stackhouse family house', 4);
      drawMap();
      syncPhone();
    }
    if (navTarget && !['custom-music:', 'side-hustle:', 'chester-career:', 'tgg-ride-curb'].some(prefix=>navTarget.id?.startsWith(prefix)) && distance(player, navTarget) <= (navTarget.radius || 6)) {
      hud.showToast(`${navTarget.label} — arrived.`, 3);
      navTarget = null;
      drawMap();
      syncPhone();
    }

    if (tutorialStage === 0 && missionElapsed > 1.2 && currentMissionId === 'm1-01-deadline-gate-9') {
      tutorialStage = 1;
      hud.showTutorial('Hold Shift to sprint. Press P for your phone.', 5);
    }
    // Suppress stale objective prompts on the completion frame. The next
    // frame releases the completed run to ordinary free-roam gameplay.
    if (completed && lastPrompt !== null) setPrompt(null);
    interactPressed = false;
  }

  // ------------------------------------------------------------ gate 9 call ---

  /** True while Tariq's call is still unanswered for this career. */
  function needsGate9Call(missionId) {
    if (missionId !== GATE9_MISSION_ID) return false;
    if (gate9State(save) !== 'unset') return false;
    // A legacy save may already have cleared the mission without the flag.
    return !(save?.progress?.missionsCompleted || []).includes(GATE9_MISSION_ID);
  }

  /**
   * Act 1.5.3 at the terminal. The player answers Tariq before the mission
   * loads: accept records the handoff and continues into m1-01; defer records
   * the deferral and returns to the menu with the job still on the board.
   */
  async function openGate9Call(missionId, { inPlace = false } = {}) {
    // Stand at the terminal while the phone rings: the mission intro is held
    // back so the call owns the first conversation of the night.
    if (!currentSceneId) loadScene('scene-airport', null, { freeRoam: true, intro: false });
    const activeScene = currentSceneId;
    const choice = await hud.playDialogue({
      lines: GATE9_CALL.lines.map((line) => ({ ...line })),
      branch: { id: 'gate9-call', prompt: GATE9_CALL.prompt, options: GATE9_CALL.options },
      speakerFor: speakerName,
    });
    if (destroyed || currentSceneId !== activeScene) return;
    // A cancelled call is not an answer. `start()` cancels the open dialogue
    // when the player switches missions (the #debug hook does this), and the
    // pending promise then resolves null; treating that as "deferred" would
    // tear the live game down after the new scene had already loaded.
    if (choice == null) return;
    const decided = decideGate9(save, choice);
    if (!decided.ok) {
      // Dismissed, or answered in another tab: never overwrite a decision.
      if (gate9State(save) === 'unset') callbacks.onExit?.();
      return;
    }
    save = callbacks.onGate9Decision?.(decided.save, { choice, deferred: decided.deferred }) || decided.save;
    hud.setSave?.(save);
    syncPhone();
    if (decided.deferred) {
      hud.showToast?.('Not tonight. Tariq will call at six — Gate 9 is still on the board.', 5);
      // Keep the current free-roam location when declining the optional job.
      // A mission-owned scene is not a valid idle destination.
      if (currentMissionId) enterFreeRoamScene();
      return;
    }
    hud.showToast?.('You took the call. Crate 808 is waiting at Gate 9.', 4);
    start(missionId, { inPlace });
  }

  // ------------------------------------------------------------------ api ---

  function start(missionId, { venueId = null, focus = null, bypassAvailability = false, inPlace = false } = {}) {
    const previousMissionId = currentMissionId;
    // A scene id is a place, not a mission: the Life hub and the Atlas use this
    // to move the player without touching progress or mission state.
    if (typeof missionId === 'string' && missionId.startsWith('scene-')) {
      hud.cancelDialogue?.();
      hud.hideComplete?.();
      return enterScene(missionId);
    }
    // A mission can start from the phone mid-conversation (usually the previous
    // mission's intro). Drop that conversation and any completion card before
    // the scene swap, or they stay on screen and keep input blocked.
    hud.cancelDialogue?.();
    hud.hideComplete?.();
    // Only now is the world actually loading, so only now should the branded
    // overlay cover the screen. It used to be painted from construction, which
    // is while the menu is up, and it ate the click that starts the game.
    // One prerequisite rule for every entry point, including the phone, and one
    // handoff implementation: `startMission` refuses a locked mission before the
    // scene swaps (D1) and records the Gate 9 call on the opening mission (D3).
    // A refused start never touches the save.
    if (missionId && missionId !== 'free-roam' && missionId !== 'family-home' && !venueId && !String(missionId).startsWith('scene-')) {
      // Availability only. The Gate 9 handoff is the player's answer to
      // Tariq's call (Act 1.5.3), never a side effect of pressing Play.
      // `bypassAvailability` is the #debug hook: it skips the lock and nothing
      // else, so scene, beats, decisions and completion stay the real path.
      if (!bypassAvailability) {
        const started = startMission(save, missionId, MISSIONS);
        if (!started.ok) {
          hud.showToast?.(started.reason || 'That mission is locked.', 3);
          syncPhone();
          return { blocked: true, reason: started.reason };
        }
        if (needsGate9Call(missionId)) {
          openGate9Call(missionId, { inPlace });
          return { pending: 'gate9-call' };
        }
      }
      if(inPlace&&isChapterFiveStreetMission(missionId)&&currentSceneId==='scene-district'&&(mode!=='foot'||!sceneInfo?.vanSpawn)){
        hud.showToast('Collect the street job’s van on foot before starting.',4);return {blocked:true,reason:'Collect the borrowed van on foot.'};
      }
      const persisted = callbacks.onMissionStart?.({ missionId, save });
      if (persisted) {
        save = persisted;
        hud.setSave?.(save);
        syncPhone();
      }
    }
    if (inPlace && !currentMissionId && sceneForMission(missionId) === currentSceneId) {
      // The same physical scene, clock and player survive mission entry.
      // Freight alone borrows the dedicated authored fleet van at curb three;
      // the selected personal garage vehicle is not changed or charged.
      if((missionId===FREIGHT_MISSION_ID&&currentSceneId==='scene-airport')||(isChapterFiveStreetMission(missionId)&&currentSceneId==='scene-district')){
        if(mode!=='foot'||!sceneInfo?.vanSpawn)return {blocked:true,reason:'Meet Tariq on foot at curb three.'};
        if(vanMesh)disposeVehicle(engine,vanMesh);
        vanMesh=null;freightLoan=true;vanDistance=0;
        spawnVan(sceneInfo.vanSpawn,VEHICLE_TYPES.CARGO_VAN);
      }
      producerSide=null;chapterBriefed.delete('m8-cut-the-side');chapterBriefed.delete('m9-cut-the-house');
      mission = missionById(missionId);
      currentMissionId = missionId;
      run = createMissionRun({ missionId, now: Date.now() }).run;
      completed = false;
      missionElapsed = 0;
      holdProgress = 0;
      introShown = false;
      cargoDialogueShown = false;
      studioDialogueShown = false;
      districtDialogueShown = false;
      payDialogueShown = false;
      beatDialogueShown = new Set();
      tutorialStage = 0;
      navTarget = null;
      if (sceneInfo?.venue) {
        const host = roomHost(sceneInfo.venue);
        const previous = npcs.find(npc => npc.data.id === sceneInfo.venue.npc?.id && npc.data.id !== host?.id);
        if (previous) {
          previous.mesh.parent?.remove(previous.mesh);
          engine.disposeScene(previous.mesh);
          npcs = npcs.filter(npc => npc !== previous);
        }
        syncVenueHost();
      }
      hud.setMission(mission,run);
      hud.setTimer(0,mission.timeLimitSeconds || PAR_SECONDS);
      placeRings();
      syncPhone();
      drawMap();
      hud.showToast('Mission started · ' + mission.title,4);
      if (currentSceneId === 'scene-airport' && missionId === GATE9_MISSION_ID) {
        introShown = true;
        void playIntroDialogue();
      }
      engine.renderer.domElement.focus?.();
      return { missionId, inPlace:true };
    }
    pendingWorldMission = null;
    routedScene = null;
    loadingScreen.show();
    if (missionId === 'family-home') {
      // The house is part of ordinary life, not a mission: no mission id, no
      // objective ring, no timer.
      loadScene('scene-family-home', null, { freeRoam: true, intro: false });
      updateCamera(1 / 60, true);
      hud.showTutorial(awaitingStarterGarageDeparture(save)
        ? 'Moving Day · get out of bed and pack · your car is in the family garage'
        : 'Moving Day · get out of bed · WASD to walk · E to interact', 7);
      engine.renderer.domElement.focus?.();
      return { freeRoam: true, scene: 'scene-family-home' };
    }
    if (missionId === 'free-roam' || venueId) {
      loadScene('scene-district', null, { freeRoam: true });
      if (venueId) {
        enterVenue(venueId);
        const venue = sceneInfo?.venue;
        if (venue && focus === 'shift' && venue.shift) {
          navTarget = { x: venue.shift.x, z: venue.shift.z, label: venue.shift.label };
          hud.showTutorial(`${venue.shift.label} — walk to the staff ring and press E.`, 7);
          drawMap();
          syncPhone();
        } else if (venue && focus === 'activity' && venue.activity) {
          navTarget = { x: venue.activity.x, z: venue.activity.z, label: venue.activity.prompt };
          hud.showTutorial(`${venue.name} — walk to the ring and press E to ${venue.activity.prompt}.`, 7);
          drawMap();
          syncPhone();
        }
      }
      updateCamera(1 / 60, true);
      engine.renderer.domElement.focus?.();
      return { freeRoam: true, venueId: sceneInfo?.venue?.id || null };
    }
    loadScene(sceneForMission(missionId), missionId);
    updateCamera(1 / 60, true);
    engine.renderer.domElement.focus?.();
    if (mission) hud.showToast(`Mission started · ${mission.title}`, 4);
    return { missionId };
  }

  function restart(missionId = currentMissionId) {
    return start(missionId || 'free-roam');
  }

  function destroy() {
    releaseLocalBus();
    chesterRehearsalPanel?.close();
    hideLiveEvent();
    liveEventDirector.reset();
    liveEventPanel.destroy();
    liveEventBeacon.dispose();
    hideChesterRoute({clear:true});
    chesterRoutePanel.dispose();chesterRouteVisual.dispose();
    closeSparring();
    endLiveDialogue();
    hud.setDialoguePresentation?.(null);
    destroyed = true;
    seatedTvRemote.release();tvCaptionVoice.stop();
    hud.setHomeTvRemote?.(null);
    closeCrewMeet();
    radioDialog?.close?.();stopOffFrequencyCatalog();unlinkRadioCatalog();worldRadio.destroy();foley.reset();
    wardrobePanel?.close?.();
    surrealVideoAbort?.abort();
    stadiumDirector?.close();
    stopMogulAudio();
    closeCulture();
    catalogControls?.destroy();
    catalogPlayer.stop();
    rolloutDirector?.dispose();
    act2Director?.dispose();
    act2Gram?.dispose();
    streetballPanel?.close();
    guests.clear();
    regionalPreloader.destroy();
    unbind();
    cinematicPlayer?.destroy?.();
    cinematicPlayer = null;
    cinematicFrame = null;
    photoMode = false;
    audio.stopScore?.();
    audio.stopEngine();
    audio.stopAmbience();
    weatherFx.dispose();
    for (const id of placedAssets.keys()) releasePlacement(id);
    clearScene();
    engine.stop();
  }

  /**
   * Reflect an adventure run's runes on the 3D shrine.
   *
   * The scene owns its meshes; the run owns the state. This is the one bridge,
   * so a pedestal cannot be lit in the data and dark in the world.
   */
  function applyWildState(run) {
    if (!sceneInfo?.root || !run) return false;
    for (const pedestal of run.pedestals || []) {
      const rune = sceneInfo.root.getObjectByName(`rune-${pedestal.id}`);
      const light = sceneInfo.root.getObjectByName(`rune-light-${pedestal.id}`);
      if (rune?.material?.color) rune.material.color.set(pedestal.active ? '#e9c46a' : '#3a4a3a');
      if (light) light.visible = Boolean(pedestal.active);
    }
    const veil = sceneInfo.root.getObjectByName('portal-veil');
    if (veil?.material) veil.material.opacity = run.seal?.taken ? 0.62 : 0.35;
    return true;
  }

  // The one public surface the host calls. It is named so the Studio's preview
  // can hand it to its own player instead of a second overlay.
  const publicApi = {
    start,
    restart,
    cabinReceipt:(id)=>cabinRide?.id===id?cabinRide.receipt:null,
    rideshareSnapshot,
    worldPosition,
    roadsideFoodContext,
    chesterErrandContext,
    restoreWorldPosition,
    enterScene,
    enterCharlotteArrival,
    setJourney,
    guidance: guidanceReadout,
    applyWildState,
    destroy,
    vehicleMotion: vehicleMotionSnapshot,
    characterPath: characterSnapshot,
    loading: () => loadingScreen.state,
    chesterFuelContext,
    phoneAction,
    suspendForRace(value) {
      keys.clear();
      engine.suspendScene(value);
    },
    openStudioConsole,
    digitalMindsetContext: () => ({
      inMission: Boolean(currentMissionId),
      inChester: ['scene-family-home', 'scene-neighborhood'].includes(currentSceneId),
      inDistrict: currentSceneId === 'scene-district',
      onFoot: mode === 'foot',
      insideStudio: sceneInfo?.venue?.id === 'studio-808',
      atDesk: mode === 'foot' && sceneInfo?.venue?.id === 'studio-808'
        && distance(player, sceneInfo.venue.activity) <= sceneInfo.venue.activity.radius,
    }),
    navigateTo,
    tapInteract,
    get sparringActive() { return Boolean(sparring); },
    debugSparring: () => sparring?.game.snapshot() || null,
    syncPhone,
    canStartAirportHustle,
    setRealisticLighting: (enabled) => { engine.setRealisticLighting?.(enabled); updateNextgenScene(); },
    /** Register the one listener the host uses to score a scene transition. */
    onSceneChange(listener) {
      sceneChangeListener = typeof listener === 'function' ? listener : null;
      return () => { if (sceneChangeListener === listener) sceneChangeListener = null; };
    },
    playCinematic,
    playCinematicById,
    presentConversation,
    debugFamilyFixtures:()=>import.meta.env?.VITE_TGG_FAMILY_HOUSE_QA==='1'&&sceneInfo?.home?{
      plan:readFamilyFixtures(save),height:findFamilyMirror(sceneInfo.home.root)?.frame.position.y,
      glassHeight:findFamilyMirror(sceneInfo.home.root)?.glass.position.y,
      livingPreset:readLivingStructure(sceneInfo).id,livingRoom:sceneInfo.home.rooms.find(r=>r.id==='living'),
      livingGround:sceneInfo.home.grounds.find(r=>r.tag==='living'),
      livingShell:sceneInfo.home.colliders.filter(r=>r.familyLivingOwner),
      coffeeLayout:readFamilyCoffeeLayout(sceneInfo.home.root),
      coffeeCollider:sceneInfo.colliders.find(row=>row.tag==='coffee-table'),
      coffeeAtlas:sceneInfo.homeAnchors.find(row=>row.id==='atlas'),
      sectionalLayout:readFamilySectionalLayout(sceneInfo.home.root),
      sectionalColliders:sceneInfo.colliders.filter(row=>['sofa','sofa-chaise-back','sofa-chaise'].includes(row.tag)),
      sectionalSeats:sceneInfo.furnitureSeats.filter(row=>['home-sofa-left','home-sofa-right'].includes(row.id)),
      sectionalVisual:['sofa-base','sofa-chaise-cushion','sofa-accent-pillow'].map(name=>{const node=sceneInfo.home.root.getObjectByName(name);return {name,z:node?.position.z,mergedBounds:node?.userData.mergedBounds??null};}),
    }:null,
    debugHomePhysicalControls:()=>sceneInfo?.homePhysicalControls?{
      ...sceneInfo.homePhysicalControls.snapshot(),outfit:playerAvatar?.outfit??null,
      houseOffsetZ:sceneInfo.familyPlotOffsetZ??0,
    }:null,
    debugRoomMixer:()=>sceneInfo?.roomMixer?.snapshot()??null,
    debugActionOpening:()=>({state:readActionOpening(save),curb:actionOpeningScene?.visual.snapshot()??null}),
    debugChesterHeritage:()=>sceneInfo?.chesterHeritage?.places||[],
    debugWalnutRailroad:()=>sceneInfo?.walnutRailroad?.snapshot()||null,
    debugEastChester:()=>({kumlerDoor:sceneInfo?.chesterKumlerDoor||null,kumler:sceneInfo?.chesterKumlerInterior||null,places:sceneInfo?.eastChesterPlaces||[]}),
    debugCarolinasCast:()=>({
      progress:pilotCastProgress(save),
      extended:extendedPilotProgress(save),
      bowserDemo:sceneInfo?.bowserTrunkDemo?{open:sceneInfo.bowserTrunkDemo.open,meter:sceneInfo.bowserTrunkDemo.meter?.test.hz??null}:null,
      actors:npcs.filter(row=>row.data.pilotNpc).map(row=>({id:row.data.id,authored:row.visual?.authored===true,position:{x:row.mesh.position.x,y:row.mesh.position.y,z:row.mesh.position.z}})),
    }),
    debugChesterRehearsal:()=>({plaque:sceneInfo?.root?.getObjectByName('chester-sign-second-spin-practice-earned')?.visible===true,open:!!chesterRehearsalPanel}),
    debugChesterWalkInShops:()=>sceneInfo?.chesterShops?.map(site=>({
      ...site,open:interiorDoors.find(door=>door.id===site.doorId)?.open??0
    }))??[],
    debugLiveDialogue:()=>liveDialogue?{npcId:liveDialogue.npc.data.id,kind:liveDialogue.kind,age:liveDialogue.age}:null,
    // The Studio's Preview goes through this session's own player, so a preview
    // is the shot the player would show — not a second overlay engine.
    previewTimeline: (timeline, options) => previewTimelineThrough(publicApi, timeline, options),
    cameraPose: () => ({
      pos: cameraPosition.toArray(),
      target: cameraTarget.toArray(),
      fov: engine.camera.fov || 46,
    }),
    skipCinematic,
    seekCinematic,
    get cinematicActive() {
      return Boolean(cinematicPlayer?.active);
    },
    get cinematicId() {
      return cinematicPlayer?.active ? cinematicPlayer.current?.id || null : null;
    },
    get cinematicSpeaker() {
      return cinematicSpeakerName;
    },
    startPhotoMode,
    setPhotoPose,
    setPhotoLens,
    endPhotoMode,
    capturePhoto,
    photoCanvas() {
      return engine.renderer.domElement;
    },
    get photoMode() {
      return photoMode;
    },
    applyProfile(profileId) {
      const applied = engine.applyProfile?.(profileId);
      playerFigure?.setOpeningDetail?.(!engine.settings.mobile, !engine.settings.mobile && openingPlayerSculpt(currentSceneId));
      updateNextgenScene();
      districtCast?.setProfile(crowdProfileForQuality(applied?.id || engine.profile));
      const g = engine.graphics;
      hud.showToast(
        `${g?.label || applied?.settings?.label || 'Auto'} · ${g?.pixelRatio || 1}× · ${g?.shadows ? `${g.shadowMapSize}px shadows` : 'no shadows'} · ${g?.post ? `bloom ${g.bloom}` : 'no post'} · ${g?.drawDistance || 0} m`,
        4,
      );
      return applied;
    },
    /** Measured renderer state, used by the graphics acceptance run. */
    graphics() {
      const current = engine.graphics;
      return { ...current, nextgen:{ ...current?.nextgen, dressing:sceneInfo?.nextgenDressing?.isMounted?.() === true },
        familyWindowLight: import.meta.env?.VITE_TGG_ACT2_QA === '1' ? sceneInfo?.root?.getObjectByName('family-window-light-shafts')?.visible === true : undefined,
        render: engine.renderInfo };
    },
    applyDisplayProfile(profileId, { silent = false } = {}) {
      const next = normalizeDisplayProfile(profileId);
      // Quality ids (`mobile-low`, `pc-high`, …) are renderer profiles, not
      // display profiles. They used to normalise to `auto`, so asking for
      // mobile-low and pc-high both applied the same thing and the comparison
      // was between two identical frames.
      const quality = QUALITY_PROFILES[profileId] ? profileId : null;
      const applied = engine.applyProfile?.(quality || engineProfileFor(next, save?.settings?.profile));
      playerFigure?.setOpeningDetail?.(!engine.settings.mobile, !engine.settings.mobile && openingPlayerSculpt(currentSceneId));
      updateNextgenScene();
      districtCast?.setProfile(crowdProfileForQuality(applied?.id || engine.profile));
      if (!silent) hud.showToast(`Display: ${displayLabel(next)} · ${applied?.id || engine.profile}.`, 3);
      return applied?.id || engine.profile;
    },
    setTimeOfDay(mode) {
      // The clock is the single source of truth: choosing a time jumps the
      // city clock, so the sky and the NPC schedules cannot disagree.
      const hour = mode === 'day' ? 12 : mode === 'dusk' ? 18.5 : 22;
      cityHour = hour;
      lightingAccumulator = 0;
      const applied = engine.applyHour?.(hour) || engine.applyTimeOfDay?.(mode);
      syncStreetLife();
      refreshWeather();
      hud.showToast(`City clock ${String(Math.floor(hour)).padStart(2, '0')}:${hour % 1 ? '30' : '00'} · ${applied?.label || 'Night'}.`, 2.6);
    },
    setWeatherFx(enabled) {
      weatherFxEnabled = !!enabled;
      syncStreetLife();
      refreshWeather();
      weatherFx.update({ rain: 0, enabled: weatherFxEnabled, profile: engine.profile });
      hud.showToast(weatherFxEnabled ? 'Weather effects on.' : 'Weather effects off.', 2.6);
      return weatherFxEnabled;
    },
    setSettings(patch) {
      if (patch.profile) this.applyProfile(patch.profile);
    },
    get missionId() {
      return currentMissionId;
    },
    get objective() {
      return currentStep(run)?.objectiveId || null;
    },
    get progress() {
      return objectiveProgress(run);
    },
    openDecorateHome() {
      return requestRoomBuild();
    },
    worldRadio:()=>worldRadio.snapshot(),
    passengerRailState:()=>({
      stops:sceneInfo?.passengerRailStops?.map(stop=>({id:stop.id,pad:{...stop.pad}})) ?? [],
      ride:passengerRail ? {...passengerRail.ride} : null,
    }),
    get sceneName() {
      // The attached scene, not the mission it belongs to. This used to be
      // derived from the mission id and answered "airport" while the district
      // cast was walking a street, which is the same class of lie as reading a
      // stale LOD level: a debug field that reports intent instead of state.
      return currentSceneId ? currentSceneId.replace(/^scene-/, '') : 'none';
    },
    get inputState() {
      return { held: interactHeld, key: keyInteractHeld, touch: !!hud.touchState.interact };
    },
    /** QA hook: force the mission forward as if the player acted. */
    debugDispatch(type, payload = {}) {
      return dispatch({ type, ...payload });
    },
    /** QA hook: place the player for a framed acceptance run. */
    /** QA hook: put the driven car at a pose so a gate can be exercised. */
    coopPose,
    debugCoopGuests: () => guests.snapshot(),
    coopGuests(peers) {
      coopPeers = Array.isArray(peers) ? peers.slice(0, 3) : [];
      if (!coopPeers.length) guests.clear();
    },
    debugDrive({ x, z, speed = 0, heading = vanState.heading } = {}) {
      if (mode !== 'vehicle') return null;
      vanState = { ...vanState, x, z, speed, heading };
      vanMesh?.position.set(x, vanMesh.position.y, z);
      vanMesh?.rotation.set(0, heading, 0);
      updateCamera(1 / 60, true);
      return { x, z, speed, heading, scene: currentSceneId };
    },
    debugTeleport(x, z, heading = player?.heading || 0) {
      observePose = null;
      if (!playerMesh) return null;
      player = { ...player, x, z, heading, speed: 0 };
      footState = { x, y: player.y || 0, z, vy: 0, grounded: true };
      footYaw = heading;
      playerMesh.position.set(x, 0, z);
      playerMesh.rotation.y = heading;
      updateCamera(1 / 60, true);
      return { x, z, heading };
    },
    /**
     * QA hook: pin the camera to an exact world pose so a roof, a facade or a
     * texture can be judged as pixels. `debugObserve()` with no arguments
     * clears it. Teleporting also clears it.
     */
    debugObserve({ x, y, z, tx, ty, tz } = {}) {
      if (x == null || y == null || z == null) {
        observePose = null;
        updateCamera(1 / 60, true);
        return null;
      }
      observePose = {
        x,
        y,
        z,
        tx: tx ?? x,
        ty: ty ?? y,
        tz: tz ?? z,
      };
      updateCamera(1 / 60, true);
      const camera = engine.camera.position;
      return { ...observePose, camera: { x: camera.x, y: camera.y, z: camera.z } };
    },
    /** QA hook: orbit and zoom the acceptance camera without touching input. */
    debugCamera({ yaw = orbitYaw, pitch = orbitPitch, distance = cameraDistance } = {}) {
      orbitYaw = yaw;
      orbitPitch = pitch;
      cameraDistance = distance;
      updateCamera(1 / 60, true);
      return {
        yaw: orbitYaw,
        pitch: orbitPitch,
        distance: cameraDistance,
        // QA read-out: where the lens actually ended up and why. A walk along a
        // facade can then be judged by numbers, not only by eye.
        position: {
          x: Number(engine.camera.position.x.toFixed(3)),
          y: Number(engine.camera.position.y.toFixed(3)),
          z: Number(engine.camera.position.z.toFixed(3)),
        },
        collision: cameraCollision,
      };
    },
    /** Rebuild the player's look in place, keeping position, heading and mode. */
    setAvatar(avatar) {
      if (!avatar || !playerMesh) return false;
      const spot = { x: player.x, y: player.y, z: player.z, heading: player.heading };
      releasePlayerMesh();
      spawnPlayer(avatar, spot);
      return true;
    },
    get playerOutfit() {
      return avatarOutfitId(save?.profile?.avatar);
    },
    /** The fitted visual body; does not write any profile, pose, or controls. */
    debugAvatarBodySculpt() {
      const current=playerFigure?.bodySculpt??playerMesh?.userData?.bodySculpt;
      if(!current)return null;
      return {...current,seated:playerSeated,modelScale:playerMesh?.scale?.toArray?.()??null};
    },
    /** Which body the player is wearing; the acceptance tests assert this. */
    get playerBody() {
      return playerFigure ? playerIdentity.id : approvedOnly ? null : 'studio-2026';
    },
    /** Honest identity state for acceptance runs and the settings panel. */
    get playerIdentity() {
      return {
        status: playerIdentityStatus,
        asset: playerIdentity.assetId || playerIdentity.id,
        label: playerIdentity.label,
        license: playerIdentity.license,
        faceRig: !!playerIdentity.faceRig,
        variant: playerFigure?.variant ?? null,
        error: playerIdentityError,
      };
    },
    setVehicleRim(vehicleId,rim) {
      return vehicleId === activeVehicleType && Boolean(vanMesh) && applyVehicleRim(vanMesh,rim);
    },
    setVehiclePaint(paint) {
      if (!vanMesh?.userData?.paint || !/^#[0-9a-f]{6}$/i.test(paint)) return false;
      vanMesh.userData.paint.color.set(paint);
      return true;
    },
    /**
     * QA hook: publish a verified `.tggworld` package from the Builder and mount
     * it in the live scene. Reports the measured mount, not the intent.
     */
    async debugDeliverWorldPackage(text) {
      return stageDeliveredPackage(text);
    },
    /** QA hook: what this session has delivered, current version per asset. */
    debugDeliveredAssets() {
      return deliveryAssets(worldDelivery);
    },

    /* ------------------------------------------- world asset library --- */

    /** QA hook: is each placed asset actually resident in the render scene? */
    debugPlacedAssets() {
      return placementState.placements.map((placement) => {
        const handle = placedAssets.get(placement.id);
        const container = handle?.container;
        return {
          id: placement.id,
          assetId: placement.assetId,
          inScene: !!container && container.parent === engine.scene,
          parent: container?.parent ? container.parent.type || container.parent.name : null,
          visible: container?.visible ?? null,
          position: container ? { x: +container.position.x.toFixed(2), y: +container.position.y.toFixed(2), z: +container.position.z.toFixed(2) } : null,
          record: handle?.record?.() ?? null,
        };
      });
    },

    /**
     * QA read-out for streaming: what is mounted, what is only a record, and how
     * far each one is. A released placement must still appear here with a
     * distance, because streaming never deletes a record.
     */
    debugStreamPlacements() {
      return placementState.placements.map((placement) => {
        const failure = streamFailures.get(placement.id);
        return {
          id: placement.id,
          assetId: placement.assetId,
          distance: Number(Math.hypot(placement.x - player.x, placement.z - player.z).toFixed(1)),
          mounted: placedAssets.has(placement.id),
          pending: streaming.has(placement.id),
          // Why the last mount failed, or null. A silent failure is not a state
          // a QA run or a player can tell apart from "not in range yet".
          error: failure?.message ?? null,
          failedAttempts: failure?.attempts ?? 0,
          retryIn: failure ? Number(Math.max(0, MOUNT_RETRY_AFTER - (streamClock - failure.at)).toFixed(1)) : 0,
        };
      });
    },

    /** Everything the in-game asset library lists. Normal interface, not QA. */
    worldAssetLibrary() {
      return {
        assets: deliveryAssets(worldDelivery),
        placements: placementState.placements.map((placement) => ({ ...placement })),
        store: deliveryStore.kind,
        note: deliveryNote,
      };
    },

    /** Load one delivered asset in front of the player for inspection. */
    async previewDelivered(assetId) {
      const asset = deliveryAssets(worldDelivery).find((entry) => entry.assetId === assetId);
      if (!asset) return { mounted: false, errors: [{ id: 'unknown_asset', message: `${assetId} is not delivered.` }] };
      return stageAsset({
        assetId,
        version: asset.version,
        base: DELIVERY_BASE,
        ledgerUrl: `${DELIVERY_BASE}/asset-ledger.json`,
        fetchImpl: createDeliveryFetch(worldDelivery),
      });
    },

    /** Put a delivered asset into the world and remember where it went. */
    async placeDelivered({ assetId, x = null, z = null, heading = null, scale = 1 } = {}) {
      const asset = deliveryAssets(worldDelivery).find((entry) => entry.assetId === assetId);
      if (!asset) return { ok: false, error: 'unknown_asset', message: `${assetId} is not delivered.` };
      // "Place here" puts the asset in front of the player, not inside them —
      // and not inside the wall they happen to be facing.
      const aim = placementFromPlayer(player, cameraHeading(), { distance: 6 });
      const spot = clearSpot(aim);
      if (spot.blocked) {
        return {
          ok: false,
          error: 'no_room',
          message: 'There is no clear floor in front of you. Turn around or step back, then place it again.',
        };
      }
      const added = addPlacement(placementState, {
        assetId,
        version: asset.version,
        x: x == null ? spot.x : x,
        z: z == null ? spot.z : z,
        heading: heading == null ? spot.heading : heading,
        scale,
      }, { bounds: placementBounds() });
      if (!added.ok) return added;
      placementState = added.state;
      const mounted = await mountPlacement(added.placement, { silent: false });
      if (!mounted.ok) {
        placementState = removePlacement(placementState, added.placement.id).state;
        return { ok: false, error: 'mount_failed', message: mounted.errors?.[0]?.message || 'The asset could not be mounted.', state: placementState };
      }
      savePlacements();
      return { ok: true, placement: added.placement, record: mounted.record, clamped: !!added.clamped, nudged: !!spot.moved };
    },

    /** Move, rotate or rescale a placed asset. */
    updatePlaced(id, patch = {}) {
      const updated = updatePlacement(placementState, id, patch, { bounds: placementBounds() });
      if (!updated.ok) return updated;
      placementState = updated.state;
      applyPlacementTransform(updated.placement);
      savePlacements();
      return { ok: true, placement: updated.placement, clamped: !!updated.clamped };
    },

    /** Remove a placed asset from the scene and from the saved layout. */
    removePlaced(id) {
      const handle = placedAssets.get(id);
      if (!handle) return { ok: false, error: 'missing', message: `No mounted placement ${id}.` };
      handle.dispose?.();
      placedAssets.delete(id);
      placedColliders.delete(id);
      const removed = removePlacement(placementState, id);
      if (!removed.ok) return removed;
      placementState = removed.state;
      savePlacements();
      return { ok: true, placements: placementState.placements.length };
    },

    /** Swap which delivered asset a placement shows, keeping its spot. */
    async replacePlaced(id, assetId) {
      const asset = deliveryAssets(worldDelivery).find((entry) => entry.assetId === assetId);
      if (!asset) return { ok: false, error: 'unknown_asset', message: `${assetId} is not delivered.` };
      const previous = placementState.placements.find((entry) => entry.id === id);
      const replaced = replacePlacementAsset(placementState, id, { assetId, version: asset.version });
      if (!replaced.ok) return replaced;
      placementState = replaced.state;
      const mounted = await mountPlacement(replaced.placement, { silent: false });
      if (!mounted.ok) {
        const current = placementState.placements.find((entry) => entry.id === id);
        if (!mounted.cancelled && current?.assetId === assetId && current.version === asset.version) {
          const restored = replacePlacementAsset(placementState, id, previous);
          if (restored.ok) placementState = restored.state;
        }
        return { ok: false, error: 'mount_failed', message: mounted.errors?.[0]?.message || 'The replacement could not be mounted.' };
      }
      savePlacements();
      return { ok: true, placement: replaced.placement, record: mounted.record };
    },

    /** Mount the version a delivery replaced, without touching the ledger. */
    async rollbackDelivered(assetId) {
      return stageAsset({
        assetId,
        rollback: true,
        base: DELIVERY_BASE,
        ledgerUrl: `${DELIVERY_BASE}/asset-ledger.json`,
        fetchImpl: createDeliveryFetch(worldDelivery),
      });
    },
    /** Park the cargo van somewhere: used to test drive objectives without a long run. */
    /** Re-seat the session's copy after a gameplay action replaced the save. */
    syncSave(next) {
      if (!next) return save;
      const collect = sceneInfo?.openingKit && openingKitStatus(save)==='ready' &&
        next.world?.entry?.chapterOneKit===true;
      const gear=sceneInfo?.openingStudioGear;
      const gearPacked=next.world?.entry?.movingDay?.done?.includes('gear');
      const collectGear=gear&&gearPacked&&!save.world?.entry?.movingDay?.done?.includes('gear');
      const visualSettingsChanged = save?.settings !== next.settings;
      save = next;
      if (visualSettingsChanged) engine.setNextgenPreferences?.(save.settings);
      const items=collect?sceneInfo.openingKit.children:collectGear?[gear]:null;
      if(items&&mode==='foot') livePickup.start({actor:playerMesh,figure:playerFigure?.model,items,
        reducedMotion:reduceItemMotion()});
      if(sceneInfo?.openingKit) sceneInfo.openingKit.visible=save.world?.entry?.chapterOneKit!==true||
        sceneInfo.openingKit.children.some(livePickup.owns);
      if(gear&&!livePickup.owns(gear))gear.visible=!gearPacked;
      if(['scene-family-home','scene-neighborhood'].includes(currentSceneId)&&!furnitureSeat)refreshApartmentFurniture(sceneInfo,save,group=>engine.disposeScene(group),FAMILY_YARD_UNIT);
      if((onChesterLot()||['scene-apartments','scene-venue-studio-808'].includes(currentSceneId))&&!furnitureSeat) refreshApartmentFurniture(sceneInfo,save,group=>engine.disposeScene(group),onChesterLot()?FAMILY_BUILD_UNIT:currentSceneId==='scene-venue-studio-808'?'808':'2b');
      hud.setSave?.(save);
      return save;
    },

    /** Photo Mode's one hook: a real frame through the active post chain. */
    captureFrame(copy) {
      return engine.captureFrame?.(copy) || null;
    },
    playtestContext() {
      return { profile: engine.profile, scene: currentSceneId };
    },
    setPlaytestReview(value) {
      // The review sits over the last rendered frame. Don't compete with the
      // dialog for GPU time on Mobile Low or while capturing a voice note.
      keys.clear();
      keyInteractHeld = false;
      interactHeld = false;
      interactPressed = false;
      recorder?.releaseKeyboard();
      recorder?.pad([]);
      engine.suspendScene?.(value);
    },

    /** Select a garage vehicle in the live world, not only in the save. */
    setActiveVehicle(id) {
      return switchVehicleType(id);
    },

    debugSetVan(x, z, heading = vanState?.heading || 0) {
      if (!vanState) return null;
      vanState = { ...vanState, x, z, heading, speed: 0 };
      if (vanMesh) {
        vanMesh.position.set(x, 0, z);
        vanMesh.rotation.y = heading;
      }
      if (mode === 'vehicle') {
        player.x = x;
        player.z = z;
        player.heading = heading;
        footYaw = heading;
      }
      drawMap();
      return { x, z, heading };
    },
    /** Normal gameplay: sit in the selected car from the driveway. */
    getInVehicle(seatId = 'driver') {
      enterVehicle(seatId);
      return { ...this.debugDriveState(), body: playerFigure ? playerIdentity.id : approvedOnly ? null : 'studio-2026' };
    },
    debugEnterVehicle(seatId = 'driver') {
      enterVehicle(seatId);
      return {
        mode,
        body: playerFigure ? playerIdentity.id : approvedOnly ? null : 'studio-2026',
        seated: playerSeated,
        role: playerFigure?.role || null,
        camera: vehicleCamera,
      };
    },
    /** QA hook: step out on the kerb side, including mid-conversation. */
    debugExitVehicle() {
      const exited = exitVehicle();
      return { exited, ...this.debugDriveState() };
    },
    /** QA hook: the active vehicle's configuration and live mesh contract. */
    debugVehicle() {
      return vehicleInfo();
    },
    /**
     * QA hook: the live driving state.
     *
     * Driving input is refused while the seat-entry slide is running, which is
     * 0.9 s of simulation time. At software-rendering frame rates that is many
     * seconds of wall time, so a QA run has to be able to see the gate instead
     * of pressing keys into it and concluding the vehicle is broken.
     */
    debugAdrenaline() {
      const pull=arcadeRace.view(currentSceneId),chase=arcadePursuit.snapshot();
      return {pull,stunts:arcadeStunts.view(),chase,notice:elapsed<arcadeNoticeUntil?arcadeNotice:null};
    },
    debugDriveState() {
      return {
        mode,
        seat: playerSeatId,
        seated: playerSeated,
        entering: !!seatEntry,
        exiting: !!seatExit,
        padStopping: vehiclePadExit.stopping,
        entryProgress: seatEntry ? Math.round(Math.min(1, seatEntry.elapsed / seatEntry.duration) * 100) / 100 : null,
        canDrive: mode === 'vehicle' && playerSeatId === 'driver' && !seatEntry && !seatExit,
        speed: Math.round(vanState.speed * 100) / 100,
        x: Math.round(vanState.x * 100) / 100,
        z: Math.round(vanState.z * 100) / 100,
        heading: Math.round(vanState.heading * 100) / 100,
      };
    },
    /**
     * QA hook: what the renderer actually holds. Texture *objects* count tiling
     * variants; `uniqueImages` counts decoded images, which is the number that
     * maps onto GPU memory.
     */
    debugTextureAudit() {
      const seen = new Set();
      const images = new Set();
      let textures = 0;
      let mapped = 0;
      const repeatKeys = new Map();
      const visit = (texture) => {
        if (!texture || seen.has(texture)) return;
        seen.add(texture);
        textures += 1;
        const image = texture.image;
        // Identity, not URL: a repeat variant is a second texture object over
        // the same decoded image, and that is the distinction being measured.
        if (image) images.add(image);
        const key = image?.currentSrc || image?.src || image?.uuid || null;
        const repeat = texture.repeat ? `${texture.repeat.x}x${texture.repeat.y}` : '';
        const base = String(key || '').split('/').pop() || 'canvas';
        const bucket = `${base}@${repeat}`;
        repeatKeys.set(bucket, (repeatKeys.get(bucket) || 0) + 1);
      };
      sceneInfo?.root?.traverse((node) => {
        if (!node.isMesh) return;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        materials.forEach((material) => {
          if (!material) return;
          mapped += 1;
          visit(material.map);
          visit(material.normalMap);
          visit(material.roughnessMap);
          visit(material.metalnessMap);
          visit(material.aoMap);
          visit(material.emissiveMap);
          visit(material.envMap);
        });
      });
      const busiest = [...repeatKeys.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
      return { textures, uniqueImages: images.size, materialSlots: mapped, busiest };
    },
    /** QA hook: replace the active vehicle without a garage UI. */
    debugSetVehicleType(id) {
      return switchVehicleType(id);
    },
    /** QA hook: hinge openness for every door on the active vehicle. */
    debugDoors() {
      return vehicleDoorState(vanMesh);
    },
    /** QA hook: hold a door open or closed for inspection and evidence. */
    debugSetDoor(id, open = true) {
      return open ? openVehicleDoor(vanMesh, id) : closeVehicleDoor(vanMesh, id);
    },
    /** Public control used by the keyboard and the mobile CAM button. */
    cycleVehicleCamera() {
      return cycleVehicleCamera();
    },
    /** Switch to the wide road-reading camera while immersive driving view is active. */
    setDrivingView(active) {
      return setDrivingView(active);
    },
    /** QA hook: the fitted occupant pose and solved foot gaps. */
    debugOccupantFit() {
      if (!occupantFit) return null;
      const point = (node) => {
        if (!node) return null;
        const p = node.getWorldPosition(new THREE.Vector3());
        return { x: Number(p.x.toFixed(3)), y: Number(p.y.toFixed(3)), z: Number(p.z.toFixed(3)) };
      };
      return {
        seat: playerSeatId,
        pose: occupantFit.last.pose,
        footGaps: occupantFit.last.footGaps.slice(),
        handGaps: occupantFit.last.handGaps.slice(),
        toes: occupantFit.bones.toe.map(point),
        knees: occupantFit.bones.lowerLeg.map(point),
      };
    },
    /** QA hook: where the driver's hands actually are relative to the rim. */
    debugDriverFit() {
      if (!vanMesh || !drivingAnimator) return null;
      vanMesh.updateMatrixWorld(true);
      const grips = vanMesh.userData.wheelGrips;
      // Contact is the palm of the procedural rig or the middle-finger
      // metacarpal of the authored rig. The hand/wrist bone stays behind it, so
      // both are reported instead of hiding the wrist gap.
      const contacts = drivingAnimator.bones?.palms?.length
        ? drivingAnimator.bones.palms
        : drivingAnimator.bones?.contact?.some(Boolean)
          ? drivingAnimator.bones.contact
          : drivingAnimator.bones?.hand || [];
      const wrists = drivingAnimator.bones?.palms?.length
        ? drivingAnimator.bones.wrists
        : drivingAnimator.bones?.wrists?.length
          ? drivingAnimator.bones.wrists
          : drivingAnimator.bones?.hand || [];
      const world = (node) => (node ? node.getWorldPosition(new THREE.Vector3()) : null);
      const point = (node) => {
        const position = world(node);
        return position
          ? { x: Number(position.x.toFixed(3)), y: Number(position.y.toFixed(3)), z: Number(position.z.toFixed(3)) }
          : null;
      };
      const pair = (key) => {
        const index = key === 'left' ? 0 : 1;
        const grip = point(grips?.[key]);
        const contact = point(contacts[index]);
        const wrist = point(wrists[index]);
        const distance = (a, b) => a && b
          ? Number(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z).toFixed(3))
          : null;
        return { grip, contact, wrist, gap: distance(grip, contact), wristGap: distance(grip, wrist) };
      };
      // Authored rigs expose the joints, so the acceptance run can prove the
      // upper arm and forearm lengths did not change and the elbow stayed bent.
      let armFit = null;
      if (drivingAnimator.kind === 'authored') {
        armFit = ['left', 'right'].map((side, index) => {
          const shoulder = world(drivingAnimator.bones.upperArm?.[index]);
          const elbow = world(drivingAnimator.bones.lowerArm?.[index]);
          const hand = world(wrists[index]);
          if (!shoulder || !elbow || !hand) return { side, complete: false };
          const upper = shoulder.distanceTo(elbow);
          const fore = elbow.distanceTo(hand);
          const a = shoulder.clone().sub(elbow).normalize();
          const b = hand.clone().sub(elbow).normalize();
          const degrees = THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.max(-1, a.dot(b)))));
          return {
            side,
            upperArm: Number(upper.toFixed(3)),
            forearm: Number(fore.toFixed(3)),
            elbowDegrees: Number(degrees.toFixed(1)),
          };
        });
      }
      const controls = vanMesh.userData.controls;
      const pedalAnchors = vanMesh.userData.pedalContacts;
      const point3 = (node) => {
        const position = world(node);
        return position
          ? { x: Number(position.x.toFixed(3)), y: Number(position.y.toFixed(3)), z: Number(position.z.toFixed(3)) }
          : null;
      };
      // Toe-on-pedal is the real contact claim: the ankle is deliberately
      // behind the pad, so an ankle measurement alone cannot prove a press.
      const feet = ['left', 'right'].map((side, index) => {
        const foot = world(drivingAnimator.bones.foot?.[index]);
        const toe = world(drivingAnimator.bones.toe?.[index]);
        const pedal = world(index === 0 ? controls?.brakePedal : controls?.accelerator);
        const contact = world(index === 0 ? pedalAnchors?.brake : pedalAnchors?.accelerator);
        return {
          side,
          foot: point3(drivingAnimator.bones.foot?.[index]),
          toe: point3(drivingAnimator.bones.toe?.[index]),
          pedal: point3(index === 0 ? controls?.brakePedal : controls?.accelerator),
          contact: point3(index === 0 ? pedalAnchors?.brake : pedalAnchors?.accelerator),
          gap: foot && pedal ? Number(foot.distanceTo(pedal).toFixed(3)) : null,
          toeGap: toe && contact ? Number(toe.distanceTo(contact).toFixed(3)) : null,
        };
      });
      return {
        kind: drivingAnimator.kind,
        height: playerMesh?.userData?.rig?.height ?? null,
        armFit,
        feet,
        left: pair('left'),
        right: pair('right'),
      };
    },
    /**
     * QA hook: the walker's capsule, the surface under it and the last solver
     * tick. Acceptance reads this instead of trusting that "y looks right".
     */
    debugFoot() {
      return {
        x: Number(player.x.toFixed(3)),
        y: Number((player.y || 0).toFixed(3)),
        z: Number(player.z.toFixed(3)),
        vy: Number((footState.vy || 0).toFixed(3)),
        grounded: Boolean(footState.grounded),
        groundTop: Number.isFinite(footState.groundTop) ? Number(footState.groundTop.toFixed(3)) : null,
        surface: footState.surface || null,
        steps: footState.steps || 0,
        blocked: Boolean(footState.blocked),
        depenetrated: Boolean(footState.depenetrated),
        surfaces: footSurfaces.surfaces.length,
        colliders: (sceneInfo?.colliders || []).length,
        last: footLastTick ? { ...footLastTick } : null,
      };
    },
    /** QA hook: what the solver thinks is under an arbitrary point. */
    debugGroundAt(x, z) {
      const probe = groundAt(footSurfaces, x, z, { feetY: Infinity });
      return probe ? { top: probe.top, kind: probe.surface.kind || 'surface' } : null;
    },
    /**
     * QA hook: the authored cast's walkers and hosts, with the route each walker
     * is actually on. `npcs` above is the room cast; this is the street. Not
     * named `debugCast`: that one is the mesh/texture report.
     */
    debugCastFigures() {
      try {
        return districtCast?.debug?.() || [];
      } catch (error) {
        return [{ error: error?.message || 'cast debug failed' }];
      }
    },
    /**
     * QA hook: the longest authored pavement route in the loaded district, with
     * its polyline. A soak walks this instead of a straight line across an apron.
     */
    debugPavementRoute({ minLength = 30 } = {}) {
      const routes = sceneInfo?.traffic?.routes || [];
      let best = null;
      routes.forEach((route) => {
        const points = route?.points || [];
        if (points.length < 2) return;
        let length = 0;
        for (let i = 0; i < points.length; i += 1) {
          const a = points[i];
          const b = points[(i + 1) % points.length];
          length += Math.hypot(b.x - a.x, b.z - a.z);
        }
        if (length < minLength) return;
        if (!best || length > best.length) best = { id: route.id || 'route', length, points };
      });
      if (!best) return null;
      return {
        id: best.id,
        length: Number(best.length.toFixed(2)),
        points: best.points.map((point) => ({ x: Number(point.x.toFixed(2)), z: Number(point.z.toFixed(2)) })),
      };
    },
    /** QA hook: face a walker without moving it (used by the soak autopilot). */
    debugFace(heading = 0) {
      footYaw = heading;
      player.heading = heading;
      if (playerMesh) playerMesh.rotation.y = heading;
      return Number(heading.toFixed(3));
    },
    /** QA hook: drop the pacing buffer so a measurement window is real frames. */
    debugResetFrames() {
      frameSamples.length = 0;
      return 0;
    },
    /** Emergency recovery; the pause menu's Unstuck Player. */
    unstuck,
    /** Leave the parents' house for the neighbourhood. */
    leaveParentsHouse: leaveParentsHouseScene,
    /** Pause-menu Free Roam. */
    enterFreeRoam: enterFreeRoamScene,
    /** Walkability report for the loaded interior. */
    debugWalkability,
    walkabilityGate,
    /** Toggle the developer collision overlay (also Shift+F9). */
    debugCollision,
    /** QA hook: where the walker and the camera actually are. */
    /** Read-only QA evidence from the real rendered actor, not a synthetic pose. */
    debugBody() {
      if (!playerMesh) return null;
      playerMesh.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(playerFigure?.model || playerMesh, true);
      let skinnedMeshes = 0;
      let visibleSkinnedMeshes = 0;
      let visibleTriangles = 0;
      playerMesh.traverse(node => { if (node.isSkinnedMesh) skinnedMeshes++; });
      playerMesh.traverseVisible(node => {
        if (!node.isSkinnedMesh) return;
        visibleSkinnedMeshes++;
        visibleTriangles += (node.geometry.index?.count || node.geometry.attributes.position?.count || 0) / 3;
      });
      return {
        rigId: playerMesh.uuid, skinnedMeshes, visibleSkinnedMeshes, visibleTriangles,
        x: playerMesh.position.x, y: playerMesh.position.y, z: playerMesh.position.z,
        rx: playerMesh.rotation.x, visible: playerMesh.visible && (!approvedOnly || !!playerFigure),
        cinematic: Boolean(cinematicPlayer?.active),
        bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
      };
    },
    debugCooking() {
      const snap=kitchenSequenceView(kitchenRun);
      return snap&&{...snap,position:{x:player.x,y:player.y||0,z:player.z,heading:player.heading},
        props:kitchenProps?.snapshot?.()??kitchenLastProps,settled:kitchenSettle,chairSlide:furnitureRig?.cookingChair?.slide||0};
    },
    debugManualFridge:()=>manualFridge?.snapshot()??{active:false,targetOpen:false,open:0,stocked:false,leafDraws:0},
    debugFamilyLaundry:()=>sceneInfo?.home?.familyLaundry?.snapshot()??[],
    debugHomeDetails:()=>({...homeDetails.snapshot(),privateBathroom:privateBathroom.snapshot(),washing:privateWashPose.snapshot()}),
    debugSisterTv:()=>sisterTv.tvState(),
    debugSeatedTvRemote:()=>seatedTvRemote.snapshot(),
    debugChesterBus:()=>localBus?.read()||null,
    debugChesterDowntownVisitors:()=>import.meta.env?.VITE_TGG_FAMILY_HOUSE_QA==='1'?sceneInfo?.downtownShoppers?.snapshot?.()||null:null,
    debugNearHumanDetail:()=>import.meta.env?.VITE_TGG_FAMILY_HOUSE_QA==='1'?nearHumanReservation.snapshot():null,
    debugParkJoggers:()=>import.meta.env?.VITE_TGG_FAMILY_HOUSE_QA==='1'?sceneInfo?.parkJoggerDetail?.snapshot?.()||null:null,
    debugRowanVisual:()=>import.meta.env?.VITE_TGG_FAMILY_HOUSE_QA==='1'?(npcs.find(n=>n.data.id===ROWAN_ID)?.visual?.snapshot?.()||null):null,
    debugLocalBus:()=>localBus?.read()||null,
    debugSouthboundStandby:()=>Boolean(southboundStandby),
    debugExpressCoach:()=>expressRuntime?{
      phase:expressRuntime.ride.phase,scene:expressRuntime.ride.scene,seat:expressRuntime.ride.seat,look:expressRuntime.ride.look,
      pose:{...expressRuntime.ride.pose},speed:expressRuntime.ride.speed,stopQueued:expressRuntime.ride.stopQueued,
      visiblePlayer:!!playerMesh?.visible,hasPersonalCar:!!vanMesh,direction:expressRuntime.direction||'northbound',
      signal:!!sceneInfo?.rockHillReturnFrontage?.holdTraffic,
    }:null,
    debugCypherBattle() {
      const match=act2Radio?.snapshot?.();
      return match?{match,crowd:cypherCrowd?.snapshot()}:null;
    },
    debugLoveseatFit() {
      if(import.meta.env?.VITE_TGG_FAMILY_HOUSE_QA!=='1'||furnitureSeat?.phase!=='seated'||!furnitureRig?.loveseatFit)return null;
      return measureLoveseatOccupant(playerMesh,furnitureSeat.seat,furnitureSeat.origin.y);
    },
    debugSeating() {
      return {player:furnitureSeat?{phase:furnitureSeat.phase,seat:furnitureSeat.seat.id,
        body:playerMesh?.position?.toArray(),action:nextSeatedAction()?.kind||null,loveseatFit:furnitureRig?.loveseatFit?.snapshot()??null}:null,
        meal:familyMeal.snapshot(),supper:familySupper?{day:familySupper.day,seat:familySupper.seat,stage:familySupper.stage}:null,
        approach:furnitureApproach?.seat.id||null,indoor:indoorSeating.snapshot()};
    },
    debugItemMotion() {
      const node=furnitureGhost?.node;
      return {pickup:livePickup.snapshot(),preview:node?{
        position:node.position.toArray(),yaw:node.rotation.y,valid:node.userData.placementValid
      }:null};
    },
    debugPlacedFurniture() {
      const live=sceneInfo?.playerFurniture;
      const group=live?.group;
      if(!group?.visible||group.parent!==sceneInfo.root)return [];
      return group.children.map(node=>({
        name:node.name,position:node.position.toArray(),meshes:node.getObjectsByProperty('isMesh',true).length,
        collider:sceneInfo.colliders.some(box=>box.tag===node.name),
      }));
    },
    debugChesterPickup() {
      const view=chesterCourtFrame?.life.chesterView(engine.camera.aspect<.8);
      return view?{...view,camera:engine.camera.position.toArray(),target:cameraTarget.toArray()}:null;
    },
    debugPose() {
      return {
        scene: currentSceneId,
        mode,
        navigation: { journey: pinnedJourney, pendingVenue: pinnedMapVenue, target: navTarget?.id || null },
        player: {
          x: Number(player.x.toFixed(2)),
          y: Number((player.y || 0).toFixed(2)),
          z: Number(player.z.toFixed(2)),
          heading: Number((player.heading || 0).toFixed(2)),
          // The walk yaw and camera orbit are separate; movement follows their
          // sum, so acceptance steering must not assume heading === walk yaw.
          yaw: Number(footYaw.toFixed(3)),
          orbitYaw: Number(orbitYaw.toFixed(3)),
          speed: Number((player.speed || 0).toFixed(2)),
        },
        camera: {
          x: Number(engine.camera.position.x.toFixed(2)),
          y: Number(engine.camera.position.y.toFixed(2)),
          z: Number(engine.camera.position.z.toFixed(2)),
        },
        framing: { collision: cameraCollision || null },
        surfaces: footSurfaces.surfaces.length,
        colliders: sceneInfo?.colliders?.length || 0,
      };
    },
    /**
     * Measured frame pacing.
     *
     * These are real `requestAnimationFrame` deltas the session already keeps
     * for the QC supervisor — p50 is the typical frame, p95 is the stutter. It
     * is a measurement, not a budget estimate.
     */
    debugFrameStats() {
      const sorted = [...frameSamples].sort((a, b) => a - b);
      const at = (p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0);
      return {
        frames: sorted.length,
        p50Ms: Number(at(0.5).toFixed(2)),
        p95Ms: Number(at(0.95).toFixed(2)),
        fps: sorted.length ? Number((1000 / at(0.5)).toFixed(1)) : 0,
        scene: currentSceneId,
      };
    },
    /** QA hook: every door the loaded scene knows about, with its leaf state. */
    debugDoorStates() {
      const list = interiorDoors.map((door) => {
        const open = Number(door.open) || 0;
        return {
          id: door.id,
          kind: 'interior',
          open: Number(open.toFixed(2)),
          auto: door.auto !== false,
          solid: door.kind === 'overhead' ? Boolean(overheadBarrier(door.lift, FOOT.height)) : door.solidLeaf || open < DOOR_SOLID_BELOW,
          ...(door.kind === 'overhead' ? { clearance: Number(openClearance(door.lift).toFixed(3)) } : {}),
          x: door.hingeX,
          z: door.hingeZ,
          width: door.width,
          heading: door.heading ?? 0,
        };
      });
      const vehicle = vehicleDoorState(vanMesh);
      Object.entries(vehicle).forEach(([id, state]) => list.push({
        id: `vehicle-${id}`,
        kind: 'vehicle',
        open: state.open,
        auto: false,
        solid: state.open < DOOR_SOLID_BELOW,
      }));
      return list;
    },
    /** QA hook: set a door's openness (and switch its auto behaviour off). */
    debugSetDoor(id, open, { auto = false } = {}) {
      const interior = interiorDoors.find((door) => door.id === id);
      if (interior) {
        interior.open = open === true ? 1 : open === false ? 0 : Math.max(0, Math.min(1, Number(open) || 0));
        interior.auto = auto;
        if (interior.setOpen) interior.setOpen(interior.open);
        else if (interior.group) interior.group.rotation.y = interior.open * (interior.swing || Math.PI * 0.55) * (interior.hingeSide < 0 ? -1 : 1);
        return { id, open: interior.open, auto };
      }
      const key = String(id).replace(/^vehicle-/, '');
      if (vanMesh?.userData?.doors?.[key]) {
        const openIt = open === true || Number(open) >= 0.5;
        if (openIt) openVehicleDoor(vanMesh, key);
        else closeVehicleDoor(vanMesh, key);
        return { id, target: openIt ? 1 : 0 };
      }
      return null;
    },
    /**
     * QA hook: run the real on-foot solver from a point without moving the player
     * or firing triggers. Door acceptance uses it to prove a shut leaf stops the
     * capsule and an open one does not.
     */
    debugWalkProbe({ x = player.x, z = player.z, heading = 0, speed = 2.4, seconds = 1.5, dt = 1 / 60 } = {}) {
      let state = { x, y: player.y || 0, z, vy: 0, grounded: true };
      const steps = Math.max(1, Math.round(seconds / dt));
      let blocked = false;
      for (let index = 0; index < steps; index += 1) {
        state = stepFoot(
          state,
          { dirX: Math.sin(heading), dirZ: Math.cos(heading), speed },
          { colliders: solidColliders(), surfaces: footSurfaces, floorY: 0 },
          dt,
        );
        blocked = blocked || state.blocked;
      }
      return { x: Number(state.x.toFixed(3)), y: Number(state.y.toFixed(3)), z: Number(state.z.toFixed(3)), blocked };
    },
    /** QA hook: is a point inside a solid, and which one. */
    debugPointBlocked(x, z) {
      const box = blockedByCapsule(solidColliders(), x, z, 0, { radius: 0.3, height: 1.7 });
      return box ? { tag: box.tag || null, minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ } : null;
    },
    /**
     * QA hook: run every supervisor inspector over the live scene. `npcBefore` is
     * the sample a soak took before its window; pass it to get stuck detection.
     */
    debugQc(npcBefore = null, castBefore = null) {
      const blocked = (x, z) => blockedByCapsule(solidColliders(), x, z, 0, { radius: 0.3, height: 1.7 });
      let castAfter = [];
      try {
        castAfter = districtCast?.debug?.() || [];
      } catch (error) {
        castAfter = [];
      }
      return runQc({
        root: engine.scene,
        sceneInfo,
        camera: engine.camera,
        castBefore: castBefore || [],
        castAfter,
        groundAt: (x, z) => {
          const probe = groundAt(footSurfaces, x, z, { feetY: Infinity });
          return probe ? { top: probe.top, kind: probe.surface.kind || 'surface' } : null;
        },
        frameSamples,
        npcBefore: npcBefore || [],
        npcAfter: (npcs || []).map(({ data, mesh }) => ({
          id: data.id,
          x: Number(mesh.position.x.toFixed(3)),
          z: Number(mesh.position.z.toFixed(3)),
        })),
        npcBlocked: blocked,
      });
    },
    /** QA hook: select a vehicle camera without sending a key event. */
    debugSetVehicleCamera(id) {
      setVehicleCamera(id, { announce: false });
      updateCamera(1 / 60, true);
      return vehicleCameraInfo();
    },
    /** QA hook: advance the same camera cycle used by C / the CAM button. */
    debugCycleVehicleCamera() {
      cycleVehicleCamera();
      updateCamera(1 / 60, true);
      return vehicleCameraInfo();
    },
    /**
     * QA hook: the frame the renderer is actually showing.
     *
     * The config knows where a lens is *meant* to sit; only the live transform
     * knows where smoothing put it. A boom that trails the van through a wall at
     * speed is invisible in the authored pose, so acceptance runs read these
     * numbers instead of trusting the profile.
     */
    debugVehicleCameraFrame() {
      const camera = engine.camera;
      if (!camera) return null;
      const position = camera.position.clone();
      const colliders = sceneInfo?.colliders || [];
      // A camera inside a box is a lens through geometry: report which box so a
      // failure names the building instead of only a coordinate.
      const inside = colliders.find((box) => position.x > box.minX && position.x < box.maxX
        && position.z > box.minZ && position.z < box.maxZ) || null;
      const round = (value) => Math.round(value * 100) / 100;
      return {
        mode: vehicleCamera,
        info: vehicleCameraInfo(),
        speed: round(vanState.speed),
        van: { x: round(vanState.x), z: round(vanState.z), heading: round(vanState.heading) },
        camera: { x: round(position.x), y: round(position.y), z: round(position.z) },
        target: { x: round(cameraTarget.x), y: round(cameraTarget.y), z: round(cameraTarget.z) },
        boom: round(Math.hypot(position.x - cameraTarget.x, position.z - cameraTarget.z)),
        fov: round(camera.fov),
        near: camera.near,
        far: camera.far,
        fog: { near:engine.scene.fog?.near ?? null, far:engine.scene.fog?.far ?? null },
        inside: inside ? { tag: inside.tag || null, minX: inside.minX, maxX: inside.maxX, minZ: inside.minZ, maxZ: inside.maxZ } : null,
      };
    },
    /**
     * QA read-out: what the player is standing in right now. Primitives only so
     * it survives being serialised across the browser boundary.
     */
    debugScene() {
      const root = sceneInfo?.root || null;
      const signature = root?.userData?.signature || null;
      let meshes = 0;
      root?.traverse?.((node) => { if (node.isMesh) meshes += 1; });
      return {
        sceneId: currentSceneId,
        venue: sceneInfo?.venue?.id || null,
        signature: signature?.group?.name || null,
        props: signature?.group?.children?.length || 0,
        meshes,
        colliders: sceneInfo?.colliders?.length ?? 0,
      };
    },
    /**
     * QA hook: the cast standing on this floor, with the pose a camera needs.
     * Position and facing come from the live meshes, so a closeup frames the
     * person the game actually put in the room.
     */
    debugNpcs() {
      return (npcs || []).map(({ data, mesh, visual }) => ({
        id: data.id,
        name: data.name,
        x: Number(mesh.position.x.toFixed(2)),
        z: Number(mesh.position.z.toFixed(2)),
        heading: Number(mesh.rotation.y.toFixed(3)),
        height: Number((mesh.userData?.rig?.height || 1.8).toFixed(2)),
        body: visual?.status === 'authored' ? visual.outfit : (visual?.fallback || mesh).userData?.studio2026?.outfitId || null,
        ...(visual ? { bodyStatus: visual.status } : {}),
      }));
    },
    /**
     * QA hook: head pose of the player or a named NPC in world space. A closeup
     * camera is built from this rather than a height multiplier, and forward is
     * the head's local +z (the face), so a lens placed along it is in front of
     * the face instead of behind the skull.
     */
    debugHead(id = null) {
      const entry = id ? (npcs || []).find((npc) => npc.data.id === id) : null;
      const mesh = id ? entry?.mesh : playerMesh;
      if (!mesh) return null;
      mesh.updateWorldMatrix(true, true);
      const head = (entry?.visual?.status !== 'authored' ? entry?.visual?.fallback : null)?.userData?.rig?.headGroup
        || mesh.userData?.rig?.headGroup || null;
      const point = new THREE.Vector3();
      const dir = new THREE.Vector3(0, 0, 1);
      if (head) {
        head.getWorldPosition(point);
        head.getWorldDirection(dir);
      } else {
        // A licensed GLB has no studio head group. Take the top of its bounds
        // and its world yaw instead of the root origin, which sits at the feet.
        const bounds = new THREE.Box3().setFromObject(mesh);
        point.set(
          (bounds.min.x + bounds.max.x) / 2,
          bounds.min.y + (bounds.max.y - bounds.min.y) * 0.93,
          (bounds.min.z + bounds.max.z) / 2,
        );
        dir.applyQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion()));
      }
      // Flatten to the ground plane: a face normal must not aim at the floor.
      dir.y = 0;
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
      dir.normalize();
      return {
        id: id || 'player',
        name: id ? entry?.data?.name || id : 'player',
        x: Number(point.x.toFixed(3)),
        y: Number(point.y.toFixed(3)),
        z: Number(point.z.toFixed(3)),
        fx: Number(dir.x.toFixed(3)),
        fy: Number(dir.y.toFixed(3)),
        fz: Number(dir.z.toFixed(3)),
        height: Number((mesh.userData?.rig?.height || 1.8).toFixed(2)),
      };
    },
    /** QA hook: walk straight into a venue without the drive. */
    debugEnterVenue(venueId) {
      enterVenue(venueId);
      return sceneInfo?.venue?.id || null;
    },
    /** QA hook: leave through the real exit path, including show abandonment. */
    debugLeaveVenue() {
      const show = crownShow ? 'crown' : circuitShow ? 'circuit' : null;
      leaveVenue();
      return {
        left: !sceneInfo?.venue,
        abandoned: show,
        crownShow: !!crownShow,
        circuitShow: !!circuitShow,
        plan: crownShowPlan(save, { day: cityDay, hour: cityHour }).status,
      };
    },
    /** QA hook: in-world cover surfaces, including the bus attachment. */
    debugChartCovers() {
      const covers = [];
      sceneInfo?.root?.traverse((node) => {
        if (!node.isMesh || !node.userData.tggChartCover) return;
        covers.push({ name:node.name, visible:node.visible, title:node.userData.tggSignText,
          texture:node.material.map.id, uploads:node.material.map.version, parent:node.parent?.name });
      });
      return covers;
    },
    /** QA hook: jump the city clock to an hour so schedules can be checked. */
    debugSetHour(hour) {
      cityHour = ((Number(hour) % 24) + 24) % 24;
      syncChartCover();
      lightingAccumulator = 0;
      engine.applyHour?.(cityHour);
      syncStreetLife();
      refreshWeather({ announce: true });
      return cityHour;
    },
    /** QA hook: set the in-game day without changing the save file format. */
    debugSetDay(day) {
      const next = Math.max(1, Math.floor(Number(day) || 1));
      cityDay = next;
      save = { ...save, world: { ...save.world, day: cityDay } };
      save = callbacks.onDebugSave?.(save) || save;
      hud.setSave(save);
      syncPhone();
      return cityDay;
    },
    /** QA hook: inspect the authored cast's materials and LOD levels. */
    /**
     * QA hook: read or switch the crowd profile. Returns the selected profile
     * and its effective cap so mobile behaviour is observable, not assumed.
     */
    debugPopulation(options = {}) {
      if (options?.profile) districtCast?.setProfile(options.profile);
      const stats = districtCast?.debugPopulation?.() ?? null;
      return { ...stats, figures: districtCast?.debug?.().length ?? 0 };
    },
    /**
     * QA hook: the fare's passenger, as the walk state machine and the drawn
     * figure see them. `null` means no fare has put anybody on the street.
     */
    debugRidePassenger() {
      if (!ridePassenger) return null;
      return {
        fareId: ridePassenger.fareId,
        phase: ridePassenger.phase,
        x: Number(ridePassenger.x.toFixed(2)),
        z: Number(ridePassenger.z.toFixed(2)),
        visible: passengerVisible(ridePassenger),
        figure: !!ridePassengerFigure?.ready,
      };
    },
    debugChesterArchitecture(){
      return {outdoors:sceneInfo?.chesterArchitecture||null,interior:sceneInfo?.chesterArchitectureInterior||null,
        checkpoint:chesterArchitectureReturn?.sceneId||null};
    },
    debugChesterCity() {
      return {
        park:currentSceneId===CHESTER_STATE_PARK_SCENE_ID?{loop:sceneInfo.trailLength,joggers:sceneInfo.stats?.joggers,run:chesterParkRun,lakeshoreTrees:sceneInfo.stats?.lakeshoreTrees}:null,
        bypass:sceneInfo?.chesterBypass?.snapshot()||null, wash:sceneInfo?.carWash?.snapshot()||null,
      };
    },
    debugChesterSidewalk() {
      return sceneInfo?.sidewalkLife?.snapshot?.() || null;
    },
    debugBlockPartyVignettes() {
      return sceneInfo?.blockPartyVignettes?.snapshot() || null;
    },
    debugCast() {
      const meshes = [];
      districtCast?.group?.traverse((node) => {
        if (!node.isMesh) return;
        const material = Array.isArray(node.material) ? node.material[0] : node.material;
        meshes.push({
          name: node.name,
          skinned: !!node.isSkinnedMesh,
          map: !!material?.map,
          color: material?.color?.getHexString?.(),
          visible: node.visible,
        });
      });
      const levels = [];
      districtCast?.group?.children?.forEach((child) => {
        if (!child.isLOD) return;
        // Read the level that is actually visible, not getCurrentLevel(): the
        // cast pins a level while autoUpdate is off, and that getter goes stale.
        const drawn = drawnTier(child);
        levels.push({
          drawnTier: drawn,
          drawn: tierName(drawn),
          visible: child.visible,
          x: Number(child.position.x.toFixed(1)),
          z: Number(child.position.z.toFixed(1)),
        });
      });
      return {
        loaded: districtCast?.loaded ?? 0,
        ready: districtCast?.ready ?? false,
        error: districtCast?.error ?? null,
        rejections: districtCast?.rejections ?? [],
        population: districtCast?.debugPopulation?.() ?? null,
        meshes,
        levels,
        figures: districtCast?.debug?.() ?? [],
      };
    },
    /**
     * QA hook: mount a delivered asset's chain in the staging container.
     *
     * The chain is chosen from the quality profile the engine is running unless
     * one is named explicitly, which is how "the right chain loaded" is checked
     * rather than assumed. Only that asset's previous mount is replaced, so two
     * assets can stand in staging together.
     */
    debugStageAsset(options = {}) {
      return stageAsset(options);
    },
    /**
     * QA hook: the staging read-back. With no argument it reports every mount,
     * which is what proves one container per asset rather than a stack.
     */
    debugStagingAsset(assetId = null) {
      if (assetId) {
        const handle = stagingAssets.get(assetId);
        return handle ? stagingRecord(handle) : { mounted: false, assetId };
      }
      const handles = [...stagingAssets.values()];
      return {
        mounted: handles.length,
        containers: handles.map((handle) => ({
          assetId: handle.assetId,
          version: handle.reference.version,
          chain: handle.chain,
          selection: handle.selection,
        })),
        assets: handles.map((handle) => stagingRecord(handle)),
      };
    },
    /**
     * QA hook: every staging container in the scene, found by walking it rather
     * than by trusting the mount map. A failed mount must leave nothing here.
     */
    debugStagingScan() {
      const found = [];
      engine.scene?.traverse?.((node) => {
        if (node.userData?.stagingKey) {
          found.push({ name: node.name, key: node.userData.stagingKey, chain: node.userData.chain, selection: node.userData.selection });
        }
      });
      return { found: found.length, keys: found };
    },
    /** QA hook: move a staging asset to a distance and read the selected LOD. */
    debugStagingDistance(meters, assetId = STAGING_ASSET) {
      const handle = stagingAssets.get(assetId);
      return handle ? handle.distanceProbe(meters) : { mounted: false, assetId };
    },
    /** QA hook: unmount one staging asset, or all of them, with its resources. */
    debugUnstageAsset(assetId = null) {
      const ids = assetId ? [assetId] : [...stagingAssets.keys()];
      const disposed = ids.filter((id) => stagingAssets.get(id)?.dispose?.()).length;
      ids.forEach((id) => stagingAssets.delete(id));
      return { disposed, mounted: stagingAssets.size };
    },
    /** QA hook: mount the ledger's previous delivery, replacing the current one. */
    debugRollbackAsset({ assetId = STAGING_ASSET } = {}) {
      return stageAsset({ assetId, rollback: true });
    },
    /** QA hook: the Studio Row frontage as the district actually built it. */
    debugStudioRow({ visible = null } = {}) {
      const row = sceneInfo?.studioRow || null;
      if (!row) return { present: false };
      if (typeof visible === 'boolean') row.group.visible = visible;
      let meshes = 0;
      let triangles = 0;
      row.group.traverse((node) => {
        if (!node.isMesh) return;
        meshes += 1;
        const geometry = node.geometry;
        triangles += Math.round((geometry?.index?.count || geometry?.attributes?.position?.count || 0) / 3);
      });
      return {
        present: true,
        quality: row.quality,
        visible: row.group.visible,
        meshes,
        triangles,
        colliders: row.colliders.length,
        practicals: row.practicals,
      };
    },
    /** QA hook: the studio desk's own read-back, and the booking path it drives. */
    debugStudioBooking({ optionId = null } = {}) {
      const sheet = studioBookingPrompt(save, { day: cityDay, hour: cityHour });
      if (!optionId) {
        return {
          prompt: sheet.label,
          action: sheet.action,
          booking: sheet.read.booking,
          appointments: sheet.read.appointments,
          cash: sheet.read.cash,
          open: sheet.read.open,
          day: cityDay,
          hour: cityHour,
          venueState: sheet.read.state,
        };
      }
      const booked = bookStudioRoom(save, { optionId, day: cityDay, hour: cityHour });
      if (!booked.ok) return { ok: false, reason: booked.reason, prompt: sheet.label };
      const updated = callbacks.onStudioBooking?.({ save: booked.save, booking: booked });
      save = updated || booked.save;
      hud.setSave(save);
      hud.showToast(`Booked · ${booked.label}`, 4.2);
      return { ok: true, label: booked.label, cash: save.profile?.cash, xp: save.profile?.xp, state: booked.state };
    },
    /** QA hook: score a take without waiting on the lane. */
    debugTake({ beatId = 'boom-bap', mixId = 'ride', deltas = [] } = {}) {
      const score = scoreTake({ beatId, mixId, hits: deltas.map((delta) => ({ delta })) });
      return { ...score, qualifies: qualifiesForLabel(score) };
    },
    /** QA hook: the label door, its prompt and everything it remembers. */
    debugLabel() {
      return {
        prompt: labelPrompt(save, { masters: readMusic(save).tracks.length }),
        read: readLabelDeal(save),
        music: readMusic(save),
        point: NORTHSIDE_LABEL.point,
      };
    },
    /** QA hook: cut a scored take through the real settlement, without the lane. */
    debugRecordTake({ beatId = 'boom-bap', mixId = 'low-end', deltas = null } = {}) {
      const sheet = studioBookingPrompt(save, { day: cityDay, hour: cityHour });
      if (sheet.action !== 'booked') return { ok: false, reason: 'The room is not booked.', action: sheet.action };
      const hits = Array.isArray(deltas) && deltas.length ? deltas : Array.from({ length: 12 }, () => 3);
      const take = scoreTake({ beatId, mixId, hits: hits.map((delta) => ({ delta })) });
      const state = readVenueState(save, STUDIO_BOOKING_VENUE);
      const result = payVenueActivity(
        STUDIO_BOOKING_VENUE,
        state,
        cityDay,
        cityHour,
        bookingNight(cityDay, cityHour),
      );
      if (!result) return { ok: false, reason: 'The session is already paid tonight.' };
      commitVenueOutcome(STUDIO_BOOKING_VENUE, result, 'session', true, take);
      return {
        ok: true,
        take: { grade: take.grade, percent: take.percent, beatLabel: take.beatLabel, mixLabel: take.mixLabel },
        music: readMusic(save),
        cash: save.profile?.cash,
        second: secondSingleStatus(save),
      };
    },
    /** QA/phone summary of Imani's second single, with an optional step nudge. */
    debugSecondSingle({ event = null } = {}) {
      if (event) {
        const result = noteSecondSingle(event);
        return {
          ...secondSingleStatus(save),
          ok: !!result?.ok,
          reason: result?.reason || null,
          complete: !!result?.complete,
        };
      }
      return secondSingleStatus(save);
    },
    /** QA hook: release the newest master through the desk without the dialogue. */
    debugRelease({ trackId = null, channel = 'northside' } = {}) {
      const desk = releaseDesk(save);
      const target = trackId || desk.track?.id;
      if (!target) return { ok: false, reason: 'No unreleased master in the portfolio.' };
      const released = releaseTrack(save, { trackId: target, channel, day: cityDay, hour: cityHour });
      if (!released.ok) return { ok: false, reason: released.reason };
      save =
        callbacks.onMusic?.({ save: released.save, title: `Released · ${released.track.title}`, body: released.line }) || released.save;
      hud.setSave(save);
      syncPhone();
      return { ok: true, track: released.track, rate: released.rate, master: released.master, music: readMusic(save) };
    },
    /** QA hook: read PRESS HOUSE's desk without walking there. */
    debugPromotion() {
      return { ...promotionSummary(save), prompt: promotionPrompt(save, { day: cityDay }), tracks: promotionTracks(save).map((track) => ({ id: track.id, title: track.title, percent: track.percent, audience: track.audience })) };
    },
    /** QA hook: buy a campaign through the real start path. */
    debugStartCampaign({ trackId = null, campaignId = 'street-push' } = {}) {
      const target = trackId || promotionTracks(save)[0]?.id;
      if (!target) return { ok: false, reason: 'No released master to push.' };
      const started = startCampaign(save, { trackId: target, campaignId, day: cityDay });
      if (!started.ok) return { ok: false, reason: started.reason };
      save = callbacks.onPromotion?.({ save: started.save, campaign: started.campaign, line: started.line }) || started.save;
      hud.setSave(save);
      syncPhone();
      return { ok: true, campaign: started.campaign, prompt: promotionPrompt(save, { day: cityDay }), music: readMusic(save), cash: save.profile?.cash };
    },
    /** QA hook: start or step a booked Live Circuit set through the real path. */
    debugCircuit({ venueId = null, start = false, settle = false, setlistIds = null } = {}) {
      const pick = (id) => circuitBookingFor(save, { venueId: id, day: cityDay, hour: cityHour });
      const booking = venueId ? pick(venueId) : CIRCUIT_VENUE_IDS.map(pick).find(Boolean) || null;
      if (start) {
        if (!booking) return { ok: false, reason: 'No accepted booking at a circuit room.' };
        const venue = VENUES.find((entry) => entry.id === booking.venueId);
        const gig = circuitGig(save, { venueId: booking.venueId, day: cityDay, hour: cityHour });
        if (!gig.ok) return gig;
        const ids = setlistIds || crownSetlistOptions(save).slice(0, gig.minSongs).map((track) => track.id);
        const checked = circuitSetlistCheck(save, { venueId: booking.venueId, trackIds: ids });
        if (!checked.ok) return checked;
        const timeline = crownPerformanceTimeline(checked.tracks);
        circuitShow = {
          venue,
          booking,
          gig,
          songs: timeline.songs,
          timeline,
          energy: 62,
          elapsed: 0,
          cues: 0,
          cueCount: 0,
          accuracySum: 0,
          phase: 'stage',
        };
        hud.setMission(
          { title: booking.title, objectives: [] },
          { steps: [{ objectiveId: 'circuit-set', label: `Play ${checked.tracks.length} songs at ${venue.name}` }], stepIndex: 0 },
        );
        return { ok: true, venue: booking.venueId, songs: checked.tracks.map((track) => track.title), gig: { guarantee: gig.guarantee, minSongs: gig.minSongs, threshold: gig.threshold } };
      }
      if (settle) {
        if (!circuitShow) return { ok: false, reason: 'No circuit set on stage.' };
        circuitShow.phase = 'playing';
        circuitShow.elapsed = 0;
        const hits = [];
        for (;;) {
          const next = circuitShow.songs.find((song) => !song.resolved);
          if (!next) break;
          circuitShow.elapsed = next.cue;
          const cue = crownCueAt(circuitShow.songs, circuitShow.elapsed);
          const hit = cue ? hitCircuitCue(cue) : null;
          if (!hit) next.resolved = true;
          hits.push({ song: next.title, accuracy: hit ? Math.round(hit.accuracy * 100) / 100 : 0 });
        }
        circuitShow.elapsed = circuitShow.timeline.seconds;
        const result = settleCircuitNight();
        return { ok: !!result, hits, result, cash: save.profile?.cash };
      }
      return {
        summary: circuitSummary(save),
        accepted: CIRCUIT_VENUE_IDS.map((id) => {
          const offer = pick(id);
          return offer ? { venueId: id, title: offer.title, day: offer.day, audience: offer.audience, following: offer.following, tier: offer.tier } : null;
        }).filter(Boolean),
      };
    },
    /** QA hook: refresh, accept or decline tonight's support bill. */
    debugSupport({ refresh = false, accept = null, decline = null } = {}) {
      const standing = promoterStandings(save);
      if (refresh) {
        const ensured = ensureSupportOffers(save, { day: cityDay, hour: cityHour, standing });
        if (ensured.changed) {
          save = ensured.save;
          hud.setSave(save);
          syncPhone();
        }
      }
      let result = null;
      if (accept) {
        result = acceptSupportOffer(save, { id: accept, day: cityDay, hour: cityHour, standing });
        if (result.ok) {
          save = result.save;
          hud.setSave(save);
          syncPhone();
        }
      }
      if (decline) {
        result = declineSupportOffer(save, { id: decline, day: cityDay, hour: cityHour });
        if (result.ok) {
          save = result.save;
          hud.setSave(save);
          syncPhone();
        }
      }
      const summary = circuitSummary(save);
      return {
        ok: result ? result.ok !== false : true,
        reason: result?.reason || null,
        offers: summary.support.offers.map((offer) => ({
          id: offer.id,
          artist: offer.artistName,
          venue: offer.venueName,
          status: offer.status,
          guarantee: offer.guarantee,
          threshold: offer.threshold,
          newestRequired: offer.newestRequired,
        })),
        accepted: summary.support.accepted,
        scenes: summary.scenes.map((scene) => ({
          venue: scene.venueName,
          reputation: scene.reputation,
          recognition: scene.recognition,
          nights: scene.nights,
        })),
      };
    },
    /** QA hook: put a ready Crown night on stage without the walk-up. */
    debugCrownStart({ setlistIds = null, doors = 'list' } = {}) {
      const plan = crownShowPlan(save, { day: cityDay, hour: cityHour });
      if (plan.status !== 'ready') return { ok: false, reason: `Show not ready: ${plan.status}` };
      const ids = setlistIds || crownSetlistOptions(save).slice(0, 2).map((track) => track.id);
      const checked = crownSetlistCheck(save, ids);
      if (!checked.ok) return checked;
      const timeline = crownPerformanceTimeline(checked.tracks);
      const door = crownShowDoors(plan, doors);
      crownShow = {
        plan,
        doors: door,
        phase: 'playing',
        attendance: door.sold,
        energy: door.energy,
        cues: 0,
        songs: timeline.songs,
        timeline,
        songIndex: 0,
        accuracy: 0,
        accuracySum: 0,
        cueCount: 0,
      };
      crownShowElapsed = 0;
      crownCueIndex = -1;
      crownShowMission = { title: plan.format.title, objectives: [] };
      crownShowRun = {
        steps: [
          { objectiveId: 'crown-doors', label: 'Open the doors' },
          { objectiveId: 'crown-set', label: `Play the ${checked.tracks.length}-song set` },
          { objectiveId: 'crown-encore', label: 'Answer the room' },
        ],
        stepIndex: 1,
      };
      hud.setMission(crownShowMission, crownShowRun);
      sceneInfo.setShowState?.({ phase: 'playing', attendance: door.sold, energy: door.energy, cue: 0, pulse: 0 });
      return { ok: true, songs: checked.tracks.map((track) => track.title), sold: door.sold, energy: door.energy };
    },
    /** QA hook: step the real cue handler through the set, in order. */
    debugCrownCues({ perfect = true } = {}) {
      if (!crownShow || crownShow.phase !== 'playing') return { ok: false, reason: 'No set on stage.' };
      const next = crownShow.songs.find((song) => !song.resolved);
      if (!next) return { ok: false, reason: 'Every cue is already resolved.' };
      crownShowElapsed = perfect ? next.cue : next.cue + next.window * 0.85;
      const cue = crownCueAt(crownShow.songs, crownShowElapsed);
      const hit = cue ? hitCrownCue(cue) : null;
      if (!hit) next.resolved = true;
      return { ok: !!hit, hit, cues: crownShow.cues, energy: Math.round(crownShow.energy), remaining: crownShow.songs.filter((song) => !song.resolved).length };
    },
    /**
     * QA hook: play the whole set through the real cue handler, close the room
     * through the real settlement, and return the paid result. Deterministic,
     * so the timing path is verified rather than bypassed.
     */
    async debugCrownAutoSet({ perfect = true, encore = false } = {}) {
      if (!crownShow || crownShow.phase !== 'playing') return { ok: false, reason: 'Start the set at the stage first.' };
      const hits = [];
      for (;;) {
        const next = crownShow.songs.find((song) => !song.resolved);
        if (!next) break;
        crownShowElapsed = perfect ? next.cue : next.cue + next.window * 0.85;
        const cue = crownCueAt(crownShow.songs, crownShowElapsed);
        const hit = cue ? hitCrownCue(cue) : null;
        if (!hit) next.resolved = true;
        hits.push({ song: next.title, accuracy: hit ? Math.round(hit.accuracy * 100) / 100 : 0 });
      }
      crownShowElapsed = crownShow.timeline.seconds;
      runCrownShowObjectives(0);
      const phase = crownShow?.phase;
      const result = phase === 'encore' ? await settleCrownNight(encore) : null;
      return { ok: !!result, phase, hits, result, cash: save.profile?.cash, performances: save.world?.performances?.count || 0 };
    },
    /** QA hook: THE CROWN's plan and released setlist without the walk. */
    debugCrown(options = {}) {
      const plan = crownShowPlan(save, { day: cityDay, hour: cityHour });
      const setlist = crownSetlistOptions(save);
      const summary = {
        plan: {
          status: plan.status,
          day: plan.day,
          demand: plan.demand,
          capacity: plan.capacity,
          price: plan.price,
          coldRoom: plan.coldRoom,
          followUp: plan.followUp,
          guarantee: plan.guarantee,
          title: plan.format?.title,
        },
        setlist,
        performances: save.world?.performances?.count || 0,
        history: (save.world?.performances?.records || []).slice(-3),
      };
      if (!options.settle) return summary;
      if (plan.status !== 'ready') return { ...summary, ok: false, reason: `Show not ready: ${plan.status}` };
      const ids = options.setlistIds || setlist.slice(0, CROWN_SETLIST_MAX).map((track) => track.id);
      const picked = crownSetlistCheck(save, ids);
      if (!picked.ok) return { ...summary, ok: false, reason: picked.reason };
      const doors = crownShowDoors(plan, options.doors || 'open');
      const timeline = crownPerformanceTimeline(picked.tracks);
      const accuracy = Math.max(0, Math.min(1, options.accuracy == null ? 0.85 : Number(options.accuracy) || 0));
      const show = {
        doors,
        songs: timeline.songs,
        energy: options.momentum == null ? doors.energy : Math.max(0, Math.min(100, Number(options.momentum) || 0)),
        accuracy,
        cues: Math.round(timeline.songs.length * accuracy),
      };
      const settled = applyCrownShow(save, { plan, show, encore: !!options.encore, at: Date.now() });
      if (!settled) return { ...summary, ok: false, reason: 'Tonight already settled.' };
      save = callbacks.onCrownShow?.({ save: settled.save, result: settled.result }) || settled.save;
      hud.setSave(save);
      syncPhone();
      return { ok: true, summary, result: settled.result, cash: save.profile?.cash, performances: save.world?.performances };
    },
    /** QA hook: settle one named night through the real callback, no rollover. */
    debugSettleNight({ day = cityDay } = {}) {
      const before = save.profile?.cash || 0;
      const settled = callbacks.onReleaseDay?.({ day });
      if (settled) save = settled;
      hud.setSave(save);
      return { day, paid: (save.profile?.cash || 0) - before, ledger: readMusic(save).ledger.slice(-4) };
    },
    /** QA hook: cross midnight and settle the ledger through the real callback. */
    debugAdvanceDay({ days = 1 } = {}) {
      cityDay = Math.max(1, Math.floor(cityDay + (Number(days) || 1)));
      save = { ...save, world: { ...save.world, day: cityDay } };
      save = callbacks.onDebugSave?.(save) || save;
      const settled = callbacks.onReleaseDay?.({ day: cityDay });
      if (settled) save = settled;
      hud.setSave(save);
      syncPhone();
      return { day: cityDay, cash: save.profile?.cash, music: readMusic(save) };
    },
    /** QA hook: the World-side import history (not a save slot). */
    debugAssetHistory({ clear = false } = {}) {
      if (clear) assetHistory.clear();
      return { key: ASSET_HISTORY_KEY, assets: assetHistory.list(), attempts: assetHistory.attempts() };
    },
    /** QA hook: compare the Graphics Studio's optimized asset with its source. */
    debugShowcase(mode) {
      if (!studioShowcase) return { ready: false };
      if (mode) studioShowcase.show(mode);
      return {
        ready: true,
        mode: studioShowcase.mode,
        file: studioShowcase.stats.file,
        source: studioShowcase.stats.source,
        optimized: studioShowcase.stats.optimized,
      };
    },
    /** QA hook: show or hide the authored cast, so its renderer cost isolates. */
    debugSetCastVisible(visible) {
      if (!districtCast?.group) return { visible: false, loaded: 0 };
      districtCast.group.visible = visible !== false;
      return { visible: districtCast.group.visible, loaded: districtCast.loaded };
    },
    /** The live city clock, without building the whole QA snapshot. */
    clock() {
      return { hour: cityHour, day: cityDay };
    },
    /** QA hook: jump the traffic signal clock to inspect a phase. */
    debugSetTrafficTime(seconds) {
      traffic?.ai?.setTime?.(seconds);
      return traffic?.signalSnapshot?.() || null;
    },
    /** QA hook: face the player so camera evidence can frame a target. */
    debugFace(heading) {
      footYaw = Number(heading) || 0;
      player.heading = cameraHeading();
      if (playerMesh) playerMesh.rotation.y = player.heading;
      return player.heading;
    },
    /** QA hook: frame the street from the player without changing position. */
    debugSetCamera({ pitch = orbitPitch, distance = cameraDistance, yaw = orbitYaw } = {}) {
      orbitPitch = Math.min(0.85, Math.max(-0.12, Number(pitch) || 0));
      cameraDistance = Math.min(11, Math.max(2.6, Number(distance) || 5.4));
      orbitYaw = Number(yaw) || 0;
      updateCamera(1 / 60, true);
      return {
        pitch: orbitPitch,
        distance: cameraDistance,
        yaw: orbitYaw,
        position: {
          x: Number(engine.camera.position.x.toFixed(2)),
          y: Number(engine.camera.position.y.toFixed(2)),
          z: Number(engine.camera.position.z.toFixed(2)),
        },
      };
    },
    /**
     * QA hook: advance one frame without the renderer. A headless session has no
     * animation loop, so interactive steps (press E at a ring) can only be played
     * by stepping the same tick the browser runs.
     */
    debugTick(delta = 1 / 60) {
      tick({ delta, elapsed, synthetic: true });
      return { elapsed: Number(elapsed.toFixed(3)) };
    },
    /** QA hook: the objective anchors in the loaded scene, with their radii. */
    get debugTriggers() {
      return Object.fromEntries(
        Object.entries(sceneInfo?.triggers || {}).map(([key, point]) => [key, { ...point }]),
      );
    },
    /** QA hook: where the player actually is, without the HUD formatting. */
    get debugPosition() {
      return {
        x: Math.round((player?.x ?? 0) * 100) / 100,
        z: Math.round((player?.z ?? 0) * 100) / 100,
        heading: Math.round((player?.heading ?? 0) * 100) / 100,
        mode,
        vehicle: activeVehicleType,
        venue: sceneInfo?.venue?.id || null,
        scene: sceneLabel(),
      };
    },
    /**
     * QA hook: what a frame is made of. Counts meshes per authored group and
     * material, so a draw-call regression can be traced to the code that made
     * the meshes instead of guessed at from the total.
     */
    debugRenderAudit(options = {}) {
      if (!sceneInfo?.root) return { meshes: 0 };
      // Opt-in QA provenance only. Never draw, reset counters, or move the
      // camera here. The renderer's existing serial advances on render().
      if (options?.frameEvidence === true) {
        const g = engine.graphics;
        const r = engine.renderer.info.render;
        const action=playerFigure?.action,clip=action?.getClip?.();
        return {
          serial: r.frame, calls: r.calls, triangles: r.triangles,
          textures: engine.renderInfo?.textures ?? 0,
          player: {x:player.x,y:player.y||0,z:player.z,heading:player.heading||0,
            speed:player.speed||0,bodyRole:playerFigure?.role||null,mode,
            animation:clip?{clip:clip.name,phase:clip.duration>0?action.time/clip.duration:null,
              weight:action.getEffectiveWeight?.()??null}:null},
          camera: {position:engine.camera.position.toArray(),
            quaternion:engine.camera.quaternion.toArray(),near:engine.camera.near,
            far:engine.camera.far,fov:engine.camera.fov},
          quality: {profile:g.profile,buffer:g.buffer,pixelRatio:g.pixelRatio,
            adaptiveScale:engine.adaptiveScale,qualityStep:g.qualityStep,
            drawDistance:g.drawDistance,detail:g.detail,shadows:g.shadows,
            post:g.post,ambientOcclusion:g.ambientOcclusion},
        };
      }
      const groups = {
        street2026: sceneInfo.street2026?.group || null,
        studioRow: sceneInfo.studioRow?.group || null,
      };
      const inGroup = (root, node) => {
        if (!root) return false;
        let found = false;
        root.traverse((child) => { if (child === node) found = true; });
        return found;
      };
      const counts = { street2026: 0, studioRow: 0, city: 0 };
      const byMaterial = new Map();
      let meshes = 0;
      let batched = 0;
      sceneInfo.root.traverse((node) => {
        if (!node.isMesh) return;
        meshes += 1;
        if (node.name === 'static-batch' || node.name === 'static-props') batched += 1;
        if (inGroup(groups.street2026, node)) counts.street2026 += 1;
        else if (inGroup(groups.studioRow, node)) counts.studioRow += 1;
        else counts.city += 1;
        const material = Array.isArray(node.material) ? node.material[0] : node.material;
        const key = material?.uuid || 'none';
        if (!byMaterial.has(key)) byMaterial.set(key, { name: material?.name || material?.type || 'none', color: material?.color?.getHexString?.() || null, meshes: 0 });
        byMaterial.get(key).meshes += 1;
      });
      const materials = [...byMaterial.values()].sort((a, b) => b.meshes - a.meshes).slice(0, 8);
      return {
        meshes,
        batched,
        groups: counts,
        materials,
        // The same renderer counters the performance budget carries, so the two
        // reports can be compared field for field.
        calls: engine.renderInfo?.calls ?? 0,
        triangles: engine.renderInfo?.triangles ?? 0,
        textures: engine.renderInfo?.textures ?? 0,
      };
    },
    /**
     * QA hook: what is actually under a screen point. Used to identify a
     * surface by name and material instead of guessing from a screenshot. It
     * casts against the whole scene, not only the environment root, so a
     * character closeup can prove the pixel is a face rather than the wall
     * behind it.
     */
    debugPick({ x = 0.5, y = 0.5 } = {}) {
      const scene = engine.scene || sceneInfo?.root;
      if (!scene) return [];
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(x * 2 - 1, -(y * 2 - 1)), engine.camera);
      return raycaster.intersectObject(scene, true).slice(0, 4).map((hit) => {
        const trail = [];
        for (let node = hit.object; node && trail.length < 5; node = node.parent) {
          if (node.name) trail.push(node.name);
        }
        const map = hit.object.material?.map;
        return {
          name: hit.object.name || null,
          trail,
          map: map ? `${map.image?.width || 0}x${map.image?.height || 0}` : null,
          materialType: hit.object.material?.type || null,
          geometry: hit.object.geometry?.type || null,
        color: hit.object.material?.color?.getHexString?.() || null,
        pbr: hit.object.material?.userData?.pbr || null,
          additive: hit.object.material?.blending === THREE.AdditiveBlending,
          point: {
            x: Math.round(hit.point.x * 10) / 10,
            y: Math.round(hit.point.y * 10) / 10,
            z: Math.round(hit.point.z * 10) / 10,
          },
        };
      });
    },
    /**
     * QA hook: hide a scene subtree by name so a suspect object can be proven
     * by elimination instead of inferred from a screenshot.
     */
    debugHide({ name, visible = false } = {}) {
      if (!sceneInfo?.root || !name) return null;
      let found = 0;
      sceneInfo.root.traverse((node) => {
        if (node.name !== name) return;
        node.visible = visible;
        found += 1;
      });
      return found;
    },
    /**
     * QA hook: sample every rigged pedestrian proxy's limb rotations so a walk
     * cycle can be certified from numbers rather than from a still frame.
     */
    debugCrowdProbe({ limit = 8 } = {}) {
      if (!sceneInfo?.root) return [];
      const out = [];
      sceneInfo.root.traverse((node) => {
        const rig = node.userData?.rig;
        if (!rig?.simple || out.length >= limit) return;
        out.push({
          name: node.parent?.name || node.name || null,
          legL: Number((rig.legs?.[0]?.rotation.x ?? 0).toFixed(4)),
          legR: Number((rig.legs?.[1]?.rotation.x ?? 0).toFixed(4)),
          armL: Number((rig.arms?.[0]?.rotation.x ?? 0).toFixed(4)),
          head: Number((rig.headGroup?.rotation.y ?? 0).toFixed(4)),
          bob: Number((rig.root?.position.y ?? 0).toFixed(4)),
          pivots: `${rig.legs?.length || 0}/${rig.arms?.length || 0}`,
        });
      });
      return out;
    },
    /**
     * QA hook for defect D-1: compare the reversed fascia band against a
     * correctly reading board on the same atlas. Reports the world-matrix
     * determinant (negative means the quad is mirrored), the first six UV pairs,
     * the geometry vertex count and the texture identity.
     */
    debugSignProbe({ match = 'retail-fascia', reference = 'landmark-marquee' } = {}) {
      if (!sceneInfo?.root) return null;
      const sample = (needle) => {
        const found = [];
        sceneInfo.root.traverse((node) => {
          if (!node.isMesh || !node.geometry || !(node.name || '').includes(needle)) return;
          node.updateWorldMatrix(true, false);
          const uv = node.geometry.attributes.uv;
          const pairs = [];
          for (let i = 0; i < Math.min(6, uv.count); i += 1) {
            pairs.push([Number(uv.getX(i).toFixed(3)), Number(uv.getY(i).toFixed(3))]);
          }
          found.push({
            name: node.name,
            determinant: Number(node.matrixWorld.determinant().toFixed(4)),
            uvs: pairs,
            vertices: node.geometry.attributes.position.count,
            mapId: node.material?.map?.uuid?.slice(0, 8) || null,
            mapSize: node.material?.map?.image?.width || null,
            side: node.material?.side,
          });
        });
        return found;
      };
      return { target: sample(match), reference: sample(reference) };
    },
    /**
     * QA hook: every sign quad in world space, with the side it faces.
     *
     * Sign batches are merged into world coordinates, so a batch's bounding box
     * spans the whole block and cannot aim a camera. Each board is four-vertex
     * planes in that stream, so this reads them back as quads: where the face is,
     * how big it is, and which way its winding points. That is enough to stand a
     * capture in front of a specific sign — and to prove a rear face is the one
     * being looked at.
     */
    debugSignBoxes({ match = 'sign-batch', origin = null, limit = 400 } = {}) {
      if (!sceneInfo?.root) return [];
      const round = (value) => Math.round(value * 100) / 100;
      const out = [];
      sceneInfo.root.traverse((node) => {
        if (!node.isMesh || !node.geometry || !(node.name || '').includes(match)) return;
        if (origin && !node.name.includes(origin)) return;
        const pos = node.geometry.attributes.position;
        const index = node.geometry.index;
        const a = new THREE.Vector3();
        const b = new THREE.Vector3();
        const c = new THREE.Vector3();
        const point = (i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld);
        for (let start = 0; start + 4 <= pos.count && out.length < limit; start += 4) {
          const corners = [point(start), point(start + 1), point(start + 2), point(start + 3)];
          const center = corners.reduce((sum, corner) => sum.add(corner), new THREE.Vector3()).divideScalar(4);
          // The visible side is the winding's side; read a triangle from the index
          // buffer because PlaneGeometry does not wind 0,1,2 as front-facing.
          let tri = [start, start + 1, start + 2];
          if (index) {
            for (let i = 0; i < index.count; i += 3) {
              const found = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
              if (found.every((corner) => corner >= start && corner < start + 4)) {
                tri = found;
                break;
              }
            }
          }
          a.copy(point(tri[0]));
          b.copy(point(tri[1]));
          c.copy(point(tri[2]));
          const normal = b.sub(a).cross(c.sub(a)).normalize();
          const across = corners[1].distanceTo(corners[0]);
          const down = corners[0].distanceTo(corners[2]);
          out.push({
            name: node.name,
            quad: start / 4,
            center: { x: round(center.x), y: round(center.y), z: round(center.z) },
            normal: { x: round(normal.x), y: round(normal.y), z: round(normal.z) },
            across: round(across),
            down: round(down),
          });
        }
      });
      return out;
    },
    /**
     * QA hook: the district's navigation graph, and the walk between two points.
     * `debugNavGraph()` reports the graph; `debugNavGraph({ x, z, tx, tz })` also
     * answers whether a pedestrian can get from one spot to the other, and which
     * routes and layers the walk uses. The graph is the same one pedestrians,
     * venue beats and traffic lanes are described by.
     */
    debugNavGraph({ x = null, z = null, tx = null, tz = null } = {}) {
      const graph = sceneInfo?.navGraph;
      if (!graph) return null;
      const summary = navStats(graph);
      if (x == null || z == null || tx == null || tz == null) return summary;
      const from = nearestNode(graph, { x, z }, { layers: WALKABLE_LAYERS });
      const to = nearestNode(graph, { x: tx, z: tz }, { layers: WALKABLE_LAYERS });
      const walk = from && to ? findPath(graph, from.node.id, to.node.id) : null;
      const round = (value) => Math.round(value * 10) / 10;
      return {
        ...summary,
        query: {
          from: from ? { ...from.node, distance: round(from.distance) } : null,
          to: to ? { ...to.node, distance: round(to.distance) } : null,
          reachable: !!walk,
          length: walk?.length ?? null,
          layers: walk ? [...new Set(walk.layers)] : [],
          routes: walk ? [...new Set(walk.routes)] : [],
        },
      };
    },
    /** QA hook: read the interior colliders that can stop the player. */
    get debugColliders() {
      return (sceneInfo?.colliders || []).map((box) => ({ ...box }));
    },
    /** QA hook: read the live transforms the HUD does not expose. */
    get debugState() {
      return {
        scene: sceneLabel(),
        sceneId: currentSceneId,
        venue: sceneInfo?.venue?.id || null,
        chesterRace: chesterRace?{...chesterRace,cue:chesterRaceCue(chesterRace)}:chesterRaceResult,
        // The rooftop plan, not the merged meshes: the static prop batch owns
        // geometry after the merge, so the plan is what stays inspectable.
        rooftops: sceneInfo?.rooftops ?? null,
        missionId: currentMissionId,
        objective: currentStep(run)?.objectiveId || null,
        mode,
        vehicle: activeVehicleType,
        vehicleName: currentVehicleConfig().name,
        vehicleSeats: currentVehicleConfig().seats.length,
        body: playerFigure ? playerIdentity.id : approvedOnly ? null : 'studio-2026',
        bodyRole: playerFigure?.role || null,
        strideRate: mode === 'foot' && playerFigure ? playerFootStride.rate : null,
        bodyVisible: !!playerMesh?.visible && (!approvedOnly || !!playerFigure),
        seated: playerSeated,
        seat: playerSeatId,
        seatLabel: currentSeat()?.label || null,
        entering: !!seatEntry,
        exiting: !!seatExit,
        bodyParent: playerMesh?.parent?.name || null,
        bodyY: Number(playerMesh?.position.y.toFixed(3)),
        heading: Number(player.heading.toFixed(3)),
        player: { x: Number(player.x.toFixed(2)), z: Number(player.z.toFixed(2)) },
        van: {
          x: Number(vanState.x.toFixed(2)),
          z: Number(vanState.z.toFixed(2)),
          heading: Number(vanState.heading.toFixed(3)),
          speed: Number(vanState.speed.toFixed(2)),
          steer: Number((vanState.steer || 0).toFixed(2)),
          paint: vanMesh?.userData?.paint ? `#${vanMesh.userData.paint.color.getHexString()}` : null,
          steering: Number((vanMesh?.userData?.controls?.steeringWheel?.rotation?.z || 0).toFixed(2)),
          brakeLight: vanMesh?.userData?.lights?.brakeMaterial ? `#${vanMesh.userData.lights.brakeMaterial.color.getHexString()}` : null,
          headlight: Number((vanMesh?.userData?.headlight?.intensity || 0).toFixed(0)),
          cockpitHands: !!vanMesh?.userData?.cockpitHands?.visible,
        },
        traffic: traffic?.count || null,
        trafficHits,
        violations,
        signals: traffic?.signalSnapshot?.() || null,
        vehicles: sceneInfo?.localTraffic?.snapshot() || traffic?.vehicleSnapshot?.(8) || null,
        uptownLighting:sceneInfo?.uptownPlaza?.snapshot?.() ?? sceneInfo?.uptown?.snapshot?.() ?? null,
        chesterSeating:sceneInfo?.chesterSocial?.snapshot?.()||null,
        chesterLaneBodies:sceneInfo?.localTraffic?.obstacleBoxes?.()||null,
        chesterCrossing:sceneInfo?.sidewalkLife?.snapshot?.().crossing||null,
        trafficLanes: traffic?.laneSnapshot?.() || null,
        pedestrians: traffic?.snapshot?.() || null,
        hour: Number(cityHour.toFixed(2)),
        day: cityDay,
        timeOfDay: engine.timeOfDay,
        sky: `#${engine.scene.background.getHexString()}`,
        weather: {
          id: weather.id,
          label: weather.label,
          rain: weather.rain,
          wetness: weather.wetness,
          fog: weather.fog,
          wind: weather.wind,
          summary: weatherSummary(weather),
          effects: weatherFxEnabled,
          drops: weatherFx.count,
          visible: weatherFx.visible,
          roadRoughness: roadMaterials[0]?.roughness ?? null,
          ambience: audio.ambienceKey || null,
          rainAmbience: audio.rainLevel ?? 0,
        },
        perf: engine.stats,
        // Measured against the scene's first window: draw calls, triangles,
        // textures, mixers and actors, with the counters that tripped.
        budget: engine.budget,
        // QA: lens mesh count and every lens colour, so a phase change can be
        // checked against the materials the renderer is actually using.
        signalLenses: (sceneInfo?.traffic?.signals || []).map((head) => {
          const light = head.userData?.trafficLight || {};
          const hex = (key) => `#${light.materials?.[key]?.color?.getHexString?.() || '000000'}`;
          return {
            id: light.intersectionId || null,
            axis: light.axis || null,
            lenses: head.children.filter((child) => child.geometry?.type === 'CircleGeometry').length,
            red: hex('red'),
            amber: hex('amber'),
            green: hex('green'),
          };
        }),
        citizens: traffic?.snapshot?.().slice(0, 6) || null,
        markers: sceneInfo?.map?.markers?.length || 0,
        npcs: npcs.length,
        show: crownShow
          ? {
              phase: crownShow.phase,
              sold: crownShow.doors?.sold || 0,
              attendance: crownShow.attendance || 0,
              energy: Number((crownShow.energy || 0).toFixed(1)),
              cues: crownShow.cues || 0,
              elapsed: Number(crownShowElapsed.toFixed(1)),
            }
          : null,
        choiceId: run?.choiceId || null,
        stepIndex: run?.stepIndex ?? 0,
        discovered: [...discovered],
        profile: engine.profile,
        camera: {
          x: Number(engine.camera.position.x.toFixed(2)),
          y: Number(engine.camera.position.y.toFixed(2)),
          z: Number(engine.camera.position.z.toFixed(2)),
          target: {
            x: Number(cameraTarget.x.toFixed(2)),
            y: Number(cameraTarget.y.toFixed(2)),
            z: Number(cameraTarget.z.toFixed(2)),
          },
          distance: Number(cameraPosition.distanceTo(cameraTarget).toFixed(2)),
          fov: Number(engine.camera.fov.toFixed(1)),
          vehicle: vehicleCamera,
          streetReveal: Number(streetRevealWeight.toFixed(3)),
          active: mode === 'vehicle',
          transition: Number(cameraTransition.toFixed(2)),
          collision: cameraCollision,
          orbit: {
            yaw: Number(orbitYaw.toFixed(3)),
            pitch: Number(orbitPitch.toFixed(3)),
          },
        },
        doors: vehicleDoorState(vanMesh),
        driver: drivingAnimator?.last || null,
        instruments: vanMesh?.userData?.instruments
          ? {
              speedKmh: vanMesh.userData.instruments.speedKmh,
              fuel: vanMesh.userData.instruments.fuel,
              direction: vanMesh.userData.instruments.direction,
              engine: vanMesh.userData.instruments.engine,
              brake: vanMesh.userData.instruments.brake,
            }
          : null,
      };
    },
    speedKmh() {
      return mode === 'vehicle' ? speedKmh(vanState) : 0;
    },
  };
  hud.setDialoguePresentation?.(presentScriptedDialogue);
  return publicApi;
}

export { PAR_SECONDS };
