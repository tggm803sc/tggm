import { KEON_VAULT } from './keon-skyline-hook.js';
import { installStudioRoomMixer } from './studio.js';
import { mountStudioSessionSet, studioSessionCrew } from './studio-session-set.js';
import { concertLook } from './concert-staging.js';
/**
 * TGG World — interior scenes for the four enterable Midtown venues.
 *
 * Every interior is a real room the player walks around: walls and counters
 * are colliders, the exit is a door in the south wall, and each venue has one
 * interaction point that runs an activity. The builder only produces geometry
 * and data; the session owns the activity and the save owns the outcome.
 */
import * as THREE from 'three';
import { finishStudioSurface } from './studio-material-kit.js';
import { box, material, objectiveRing, signBoard } from './meshes.js';
import { buildCrownInterior } from './crown-venue.js';
import { buildEastLofts } from './east-lofts-interior.js';
import { buildEastTower } from './east-tower-interior.js';
import { buildWestAnnex } from './west-annex-interior.js';
import { buildUptownArenaInterior } from './uptown-arena.js';
import { dressInterior, lightPool } from './interior-dressing.js';
import { buildVaultSignature } from './signature-furniture.js';
import { buildInteriorDetail } from './interior-detail.js';
import { musicRoomDressing, mountNextgenSceneDressing } from './nextgen-scene-dressing.js';
import { defineDoorExit } from './door-exits.js';
import { buildMeridianDiningSpot } from './meridian-dining.js';
import { uptownClub, UPTOWN_PROMOTER_DESK, UPTOWN_VIP_DOOR, UPTOWN_VIP_LOUNGE } from '../uptown-club-catalog.js';

const WIDTH = 26;
const DEPTH = 18;
const HEIGHT = 5.4;
const HALF_W = WIDTH / 2;
const HALF_D = DEPTH / 2;
const PIER_TIMBER=Object.freeze({width:14,depth:14,thickness:.06,centerY:.08});

const PALETTES = {
  club: { wall: '#181420', floor: '#241a26', trim: '#ff5f8f', light: '#ff7bb0', accent: '#8f6cff' },
  radio: { wall: '#131b1e', floor: '#1b2428', trim: '#7cf6c9', light: '#9ef7dd', accent: '#f0a35e' },
  casting: { wall: '#1e1a16', floor: '#26211c', trim: '#f0a35e', light: '#ffd9a8', accent: '#d94f8a' },
  vault: { wall: '#1d242d', floor: '#252a32', trim: '#ece4d4', light: '#e0e8e9', accent: '#ffb767' },
  diner: { wall: '#241d17', floor: '#2b241d', trim: '#f0c94a', light: '#ffe3a8', accent: '#b8563f' },
  shop: { wall: '#161d1c', floor: '#202725', trim: '#9fe8d8', light: '#c8fff0', accent: '#d9a24a' },
  office: { wall: '#1a1d22', floor: '#22262c', trim: '#d9a24a', light: '#ffe0b0', accent: '#9fc8e8' },
  executive: { wall: '#161b23', floor: '#1e242c', trim: '#8fb6ff', light: '#dfe9ff', accent: '#c9a96a' },
  salon: { wall: '#241c1a', floor: '#2c2320', trim: '#e8c76a', light: '#ffe6b8', accent: '#d98f7a' },
  festival: { wall: '#151b1e', floor: '#242326', trim: '#ff8f5e', light: '#ffe0c2', accent: '#7cf6c9' },
  warehouse: { wall: '#1b1e20', floor: '#24282b', trim: '#8fb6c9', light: '#cfe6f2', accent: '#e0a35e' },
  studio: { wall: '#171a1f', floor: '#20242a', trim: '#f0a35e', light: '#ffd9b0', accent: '#7cf6c9' },
  hall: { wall: '#1f1c18', floor: '#292420', trim: '#e8c76a', light: '#ffe9c0', accent: '#8fb6c9' },
  block: { wall: '#14171b', floor: '#212428', trim: '#c9a2ff', light: '#cfd8ff', accent: '#ff8f5e' },
  flats: { wall: '#1b1b1c', floor: '#3a3833', trim: '#ffe9c0', light: '#fff3d6', accent: '#8fb6c9' },
  pier: { wall: '#111820', floor: '#2b2c2d', trim: '#8fb6ff', light: '#dfe9ff', accent: '#d9a24a' },
  crown: { wall: '#131519', floor: '#17161a', trim: '#b98a4a', light: '#ffd7a0', accent: '#ff3f7f' },
};

function solid(root, colliders, w, h, d, mat, position, tag) {
  const mesh = box(w, h, d, mat, position);
  root.add(mesh);
  if (tag) {
    colliders.push({
      minX: position[0] - w / 2,
      maxX: position[0] + w / 2,
      minZ: position[2] - d / 2,
      maxZ: position[2] + d / 2,
      tag,
    });
  }
  return mesh;
}

function panel(root, w, h, d, mat, position, rotationY = 0) {
  const mesh = box(w, h, d, mat, position);
  mesh.rotation.y = rotationY;
  root.add(mesh);
  return mesh;
}

const AUTHORED_ROOMS = new Map([
  ['east-lofts', buildEastLofts],
  ['east-tower', buildEastTower],
  ['west-annex', buildWestAnnex],
]);

export function buildInterior(venue, { settings, detail = true } = {}) {
  const authored = AUTHORED_ROOMS.get(venue.id);
  if (authored) {
    const room = authored({ settings });
    const exit = objectiveRing(1.5);
    exit.position.set(venue.exit.x, 0, venue.exit.z);
    const activity = objectiveRing(2.1);
    activity.position.set(venue.activity.x, 0, venue.activity.z);
    room.root.add(exit, activity);
    return {
      ...room, venue, exit: venue.exit, activity: venue.activity,
      shift: venue.shift, npcs: [venue.npc, ...(venue.extraNpcs || [])].filter(Boolean),
      rings: { exit, activity },
      doorExit: defineDoorExit({
        ...room.doorExit, from: `scene-venue-${venue.id}`,
        spawn: { x: venue.entrance.x, z: venue.entrance.z + 2.2, heading: Math.PI },
      }),
    };
  }
  if (venue.kind === 'crown') return buildCrownInterior(venue, { settings });
  if (venue.id === 'uptown-arena') return buildUptownArenaInterior(venue, { settings });
  const club=uptownClub(venue.id);
  const basePalette=PALETTES[venue.kind] || PALETTES.club;
  const palette=club ? {...basePalette,trim:club.color,light:club.wash,accent:club.accent} : venue.id==='studio-808' ? {...basePalette,wall:'#394448',trim:'#c49a64',accent:'#8fdbd4',light:'#e7efeb'} : basePalette;
  const isVault = venue.id === 'the-vault';
  const buildBuy = venue.id==='studio-808'?{x:5,z:-2.1,radius:.62}:null;
  const root = new THREE.Group();
  root.name = `venue-${venue.id}`;
  const colliders = [];
  const cameraBlockers = [];
  let diningSpot=null;
  const emissive = (color, intensity = 0.8) => material(color, { emissive: color, emissiveIntensity: intensity, roughness: 0.4 });

  // Shell ------------------------------------------------------------------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, DEPTH), material(palette.floor, { roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  if (club || buildBuy) floor.name=venue.id+'-polished-floor';
  if(venue.id==='studio-808')floor.userData.buildSurface='floor';
  root.add(floor);

  const wallMat = material(palette.wall, { roughness: 0.85 });
  if(venue.id==='studio-808')finishStudioSurface(wallMat,'plaster',{mobile:!!(settings.mobile||settings.dynamicLights===0),repeat:[3,1]});
  solid(root, colliders, WIDTH, HEIGHT, 0.6, wallMat, [0, HEIGHT / 2, -HALF_D], 'wall-north');
  // The south wall is two jambs with a real opening between them: the venue door
  // used to be a painted panel over a solid slab, so no walker could ever pass
  // through the doorway the trigger used. The lintel above the opening is visual
  // only, so nothing sits in the capsule's headroom.
  const DOOR_HALF = 1.6;
  const jambWidth = HALF_W - DOOR_HALF;
  solid(root, colliders, jambWidth, HEIGHT, 0.6, wallMat, [-DOOR_HALF - jambWidth / 2, HEIGHT / 2, HALF_D], 'wall-south-left');
  solid(root, colliders, jambWidth, HEIGHT, 0.6, wallMat, [DOOR_HALF + jambWidth / 2, HEIGHT / 2, HALF_D], 'wall-south-right');
  panel(root, WIDTH, HEIGHT - 3.4, 0.6, wallMat, [0, 3.4 + (HEIGHT - 3.4) / 2, HALF_D]);
  solid(root, colliders, 0.6, HEIGHT, DEPTH, wallMat, [-HALF_W, HEIGHT / 2, 0], 'wall-west');
  solid(root, colliders, 0.6, HEIGHT, DEPTH, wallMat, [HALF_W, HEIGHT / 2, 0], 'wall-east');
  if(venue.id==='studio-808')for(const mesh of root.children)if(mesh.material===wallMat)mesh.userData.buildSurface='wall';

  // Ceiling strips instead of a full roof, so the camera never clips inside.
  if (venue.id !== 'studio-808') [-4, 0, 4].forEach((x) => {
    panel(root, 0.4, 0.12, DEPTH - 3, emissive(isVault ? '#aab6c0' : palette.trim, isVault ? 0.17 : 0.6), [x, HEIGHT - 0.4, 0]);
  });

  // Door -------------------------------------------------------------------
  // A hinged leaf, not a painted panel: the foot solver can only treat a door as
  // a door if it has a hinge, a width and an open amount. It starts open, so the
  // room behaves exactly as before; the session closes it when the player walks
  // away and opens it on approach, and collision follows the leaf.
  const doorMat = isVault ? material('#44545d', { emissive:'#718b92', emissiveIntensity:0.42, roughness:0.63 }) : emissive(palette.trim, 0.9);
  const exitDoorGroup = new THREE.Group();
  exitDoorGroup.name = 'venue-exit-door';
  exitDoorGroup.position.set(-DOOR_HALF, 0, HALF_D - 0.34);
  const exitLeaf = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.4, 0.18), doorMat);
  exitLeaf.position.set(1.6, 1.7, 0);
  exitLeaf.castShadow = true;
  exitDoorGroup.add(exitLeaf);
  exitDoorGroup.rotation.y = Math.PI * 0.55;
  root.add(exitDoorGroup);
  const doors = [{
    id: 'venue-exit',
    hingeX: -DOOR_HALF,
    hingeZ: HALF_D - 0.34,
    width: DOOR_HALF * 2,
    thickness: 0.18,
    heading: 0,
    swing: Math.PI * 0.55,
    open: 1,
    group: exitDoorGroup,
  }];
  const doorSign = signBoard(isVault ? 'EXIT' : venue.name, isVault ? 'MERIDIAN' : 'exit',
    { width: isVault ? 2.6 : 3.6, height: isVault ? 0.7 : 1.1, color: palette.trim, background: '#0b0e14' });
  // Clear the existing shared push-bar emergency practical below the placard.
  doorSign.position.set(0, isVault ? 4.48 : 3.9, HALF_D - 0.42);
  doorSign.rotation.y = Math.PI;
  root.add(doorSign);
  const exitRing = objectiveRing(1.5);
  exitRing.position.set(venue.exit.x, 0, venue.exit.z);
  if(venue.id==='studio-808')exitRing.userData.pulse.beam.visible=false;
  root.add(exitRing);

  // Venue marquee over the activity end.
  const marquee = signBoard(venue.name, venue.id==='studio-808'?'TRU G PRODUCTIONS · RECORDING':venue.blurb, { width: venue.id==='studio-808'?5.4:12, height: venue.id==='studio-808'?.68:2.2, color: isVault ? '#efc284' : palette.trim, background: '#090c12' });
  marquee.position.set(0, venue.id==='studio-808'?4.77:4.2, -HALF_D + 0.35);
  root.add(marquee);

  const lights = [];
  const addLight = (color, intensity, position, range = 26) => {
    const light = new THREE.PointLight(color, intensity, range, 2);
    light.position.set(...position);
    root.add(light);
    lights.push(light);
  };
  // Re-aim the existing lights: neutral at the entrance; warm behind and to
  // one side of the working room. Mobile Low can still read the baked pool.
  addLight(palette.light, isVault ? 115 : 220, isVault ? [0, 3.8, 5.1] : [0, 4.4, 2]);
  addLight(palette.accent, isVault ? 155 : 150, isVault ? [-2.6, 3.4, -5.8] : [0, 4.2, -6], isVault ? 17 : 26);

  const prop = (color, options) => material(color, options);

  let roomMixer = null;
  let studioSeats = null;
  if (venue.kind === 'club') {
    // Stage, DJ booth, stacks, bar.
    solid(root, colliders, 14, 0.5, 5, prop('#241d2e'), [0, 0.25, -6.6], 'stage');
    solid(root, colliders, 5.4, 1.1, 1.2, prop('#14121a', { metalness: 0.5 }), [0, 1.05, -7.6], 'booth');
    panel(root, 5.0, 0.16, 1.1, emissive(palette.trim, 0.5), [0, 1.66, -7.55]);
    [-4.6, 4.6].forEach((x) => {
      solid(root, colliders, 1.2, 2.6, 1.2, prop('#101018'), [x, 1.3, -7.2], 'speaker');
    });
    solid(root, colliders, 5, 1.15, 12, prop('#1d1524'), [-10.6, 0.57, 1], 'bar');
    solid(root, colliders, 5.2, 0.14, 12.2, prop('#2a1d33'), [-10.6, 1.18, 1]);
    // Bar stools (decor only, waist height).
    [-3, 0, 3].forEach((z) => {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.85, 10), prop('#2b2233'));
      stool.position.set(-7.4, 0.43, z);
      root.add(stool);
    });
    panel(root, 0.16, 2.4, 8, emissive(palette.accent, 0.7), [HALF_W - 0.6, 2.6, -1]);
  } else if (venue.kind === 'radio') {
    // Console, glass booth, mics, acoustic panels.
    solid(root, colliders, 8, 1.1, 2, prop('#151d20'), [0, 0.55, -6.4], 'console');
    panel(root, 7.6, 0.1, 1.9, prop('#2b3a3f', { metalness: 0.4 }), [0, 1.13, -6.4]);
    [[-1.6, 'mic-a'], [1.6, 'mic-b']].forEach(([x]) => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), prop('#3a3f46', { metalness: 0.7 }));
      arm.position.set(x, 1.7, -6.1);
      root.add(arm);
      const mic = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), prop('#111417'));
      mic.position.set(x, 2.25, -6.1);
      root.add(mic);
    });
    panel(root, 0.12, 3.2, 14, material('#7cf6c9', { transparent: true, opacity: 0.12, roughness: 0.1 }), [HALF_W - 1.2, 1.8, -1]);
    for (let i = -2; i <= 2; i += 1) {
      panel(root, 2.2, 1.6, 0.16, prop('#223035'), [-8 + i * 3.2, 2.8, -HALF_D + 0.75]);
    }
    const onAir = signBoard('On Air', '91.7 The Current', { width: 3.4, height: 1.1, color: '#ff5f4a', background: '#120a0a' });
    onAir.position.set(0, 3.4, -HALF_D + 0.5);
    root.add(onAir);
    panel(root, 0.16, 2.2, 6, emissive(palette.trim, 0.7), [-HALF_W + 0.6, 2.6, -2]);
  } else if (venue.kind === 'casting') {
    // Casting desk, camera, backdrop, waiting chairs.
    solid(root, colliders, 7, 1.05, 2, prop('#1e1a16'), [0, 0.52, -6.3], 'desk');
    panel(root, 6.6, 0.1, 1.9, prop('#3a3026'), [0, 1.08, -6.3]);
    const tripod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.9, 8), prop('#2a2a30', { metalness: 0.6 }));
    tripod.position.set(5.6, 0.95, -4.2);
    root.add(tripod);
    solid(root, colliders, 0.9, 0.7, 1.2, prop('#111318', { metalness: 0.6 }), [5.6, 2.1, -4.2], 'camera');
    panel(root, 9, 4, 0.16, prop('#2c241c'), [0, 2, -HALF_D + 0.8]);
    const backdrop = signBoard('Vega Casting', 'take 4 · studio b', { width: 8.4, height: 3.4, color: '#f0a35e', background: '#1a1510' });
    backdrop.position.set(0, 2.1, -HALF_D + 0.92);
    root.add(backdrop);
    [-6.5, -4.6, 6.5].forEach((x) => {
      solid(root, colliders, 1.1, 0.9, 1.1, prop('#2b241d'), [x, 0.45, -1], 'chair');
    });
    panel(root, 0.16, 2.4, 8, emissive(palette.trim, 0.6), [HALF_W - 0.6, 2.6, -2]);
  } else if (venue.kind === 'diner') {
    // Diner: service counter, stools, booths and a pie case.
    solid(root, colliders, 13, 1.1, 2.2, prop('#2b241d'), [0, 0.55, -6.2], 'counter');
    panel(root, 12.6, 0.12, 2.1, prop('#4a3a2c'), [0, 1.16, -6.2]);
    [-4.5, -1.5, 1.5, 4.5].forEach((x) => {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.9, 10), prop('#8e3f2f'));
      stool.position.set(x, 0.45, -4.7);
      root.add(stool);
    });
    [-8.2, 8.2].forEach((x) => {
      solid(root, colliders, 4, 0.9, 2.4, prop('#5a2e28'), [x, 0.45, 0], 'booth');
      solid(root, colliders, 4, 0.9, 0.5, prop('#6b382f'), [x, 0.95, -1.1], 'booth-back');
    });
    solid(root, colliders, 3.4, 1.2, 2, prop('#3a3026', { metalness: 0.35 }), [-9.5, 0.6, -6.6], 'pie-case');
    panel(root, 3, 0.08, 1.8, material('#ffe9b0', { transparent: true, opacity: 0.35 }), [-9.5, 1.28, -6.6]);
    const menu = signBoard('TODAY', 'EGGS · HASH · PIE · COFFEE', { width: 6.4, height: 2.2, color: '#f0c94a', background: '#1a120a' });
    menu.position.set(0, 3.1, -HALF_D + 0.8);
    root.add(menu);
    if(venue.id==='meridian-diner') diningSpot=buildMeridianDiningSpot(root,colliders);
  } else if (venue.kind === 'office') {
    // Venue group office: meeting table, glass wall, model of the pier.
    solid(root, colliders, 6.4, 1.05, 2.2, prop('#22262c'), [0, 0.52, -6.2], 'meeting-table');
    panel(root, 6, 0.1, 2, prop('#3a4048'), [0, 1.08, -6.2]);
    [-2.4, 0, 2.4].forEach((x) => {
      solid(root, colliders, 0.9, 0.9, 0.9, prop('#2c3138'), [x, 0.45, -3.6], 'chair');
    });
    panel(root, 0.12, 3.4, 12, material('#9fc8e8', { transparent: true, opacity: 0.16, roughness: 0.1 }), [HALF_W - 1.2, 1.9, -1]);
    const model = box(4.2, 0.4, 2.6, prop('#3b3f46', { metalness: 0.35 }), [-8.4, 1.35, -1.6]);
    root.add(model);
    [-8.4].forEach((x) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.2, 8), prop('#2a2e34'));
      leg.position.set(x, 0.6, -1.6);
      root.add(leg);
    });
    const board = signBoard('HARBORLINE', 'PIER ROOMS · SEASON 3', { width: 5.4, height: 2, color: '#d9a24a', background: '#12161b' });
    board.position.set(0, 3.2, -HALF_D + 0.8);
    root.add(board);
  } else if (venue.kind === 'executive') {
    // Eleventh floor: a glass river wall, one low chair, the desk, the covers.
    panel(root, WIDTH - 2, 3.8, 0.16, material('#9fc8e8', { transparent: true, opacity: 0.16, roughness: 0.08 }), [0, 2.3, -HALF_D + 1]);
    solid(root, colliders, 8.4, 1.1, 2.6, prop('#20262e'), [0, 0.55, -5.1], 'desk');
    panel(root, 8, 0.1, 2.4, prop('#39424e', { metalness: 0.35 }), [0, 1.13, -5.1]);
    solid(root, colliders, 2.4, 0.9, 2, prop('#1b2027'), [0, 0.45, -1.5], 'low-chair');
    solid(root, colliders, 2.4, 1.4, 0.3, prop('#232a33'), [0, 1.15, -0.35], 'chair-back');
    [-1, 0, 1].forEach((n) => {
      const cover = signBoard('CROWN', `CATALOG ${String(40 + n).padStart(3, '0')}`, { width: 1.8, height: 1.5, color: '#c9a96a', background: '#10141a' });
      cover.position.set(-9.2, 3.1 - n * 0.15, -5.4 + n * 2.1);
      cover.rotation.y = Math.PI / 2;
      root.add(cover);
    });
    const river = signBoard('CROWN HEIGHTS', 'ELEVENTH FLOOR · THE RIVER', { width: 7, height: 1.7, color: '#8fb6ff', background: '#0b1017' });
    river.position.set(0, 3.6, -HALF_D + 1.15);
    root.add(river);
    panel(root, 0.16, 3.4, 9, material('#8fb6ff', { transparent: true, opacity: 0.1 }), [-HALF_W + 1.2, 1.9, 1]);
  } else if (venue.kind === 'salon') {
    // Closing time: mirrors, three chairs, the counter and the letter.
    solid(root, colliders, 7.4, 1.05, 1.8, prop('#3a2c26'), [-6.2, 0.52, -1.4], 'counter');
    panel(root, 7, 0.1, 1.7, prop('#5a4438'), [-6.2, 1.08, -1.4]);
    const till = box(0.9, 0.55, 0.7, prop('#2b2622', { metalness: 0.4 }), [-8.4, 1.4, -1.4]);
    root.add(till);
    const letter = panel(root, 0.8, 0.02, 0.55, material('#f2ead7'), [-4.2, 1.15, -0.7], 0.3);
    letter.rotation.x = -0.1;
    [2.4, 5.6].forEach((x, index) => {
      solid(root, colliders, 1.5, 0.8, 1.5, prop(index ? '#3b2f2a' : '#332824'), [x, 0.4, -2.2], 'salon-chair');
      const mirror = panel(root, 1.7, 2.3, 0.12, material('#b9d6d2', { metalness: 0.5, roughness: 0.15 }), [x, 2.2, -HALF_D + 0.8]);
      mirror.rotation.y = 0;
    });
    solid(root, colliders, 4.6, 0.85, 1.5, prop('#43322c'), [-8.4, 0.43, 3.6], 'waiting-bench');
    solid(root, colliders, 4.6, 0.9, 0.4, prop('#513c33'), [-8.4, 0.95, 4.35], 'bench-back');
    const salonSign = signBoard('NADINE’S', 'CUT · COLOR · THE BLOCK', { width: 6.4, height: 1.8, color: '#e8c76a', background: '#1b120d' });
    salonSign.position.set(0, 3.7, -HALF_D + 0.85);
    root.add(salonSign);
    const radio = box(0.7, 0.4, 0.35, prop('#2a211c'), [0, 1.3, -HALF_D + 0.9]);
    root.add(radio);
  } else if (venue.kind === 'festival') {
    // The Old Meridian yard: stage, screen, gate, bar, merch and the field.
    solid(root, colliders, 13, 0.8, 4.8, prop('#2a2523'), [0, 0.4, -5.4], 'stage');
    panel(root, 12.4, 0.12, 4.4, prop('#4c3b32'), [0, 0.84, -5.4]);
    const screen = signBoard('MERIDIAN', 'FESTIVAL · TWO NIGHTS · ONE FIELD', { width: 7.2, height: 2.4, color: '#ff8f5e', background: '#0b0e10' });
    screen.position.set(0, 4.1, -HALF_D + 0.8);
    root.add(screen);
    [-1, 1].forEach((side) => {
      solid(root, colliders, 1.2, 4.4, 1.2, prop('#1c1f22', { metalness: 0.4 }), [side * 10.6, 2.2, -4.4], 'speaker-stack');
      solid(root, colliders, 1.4, 0.9, 3.2, prop('#2d2725'), [side * 9.8, 0.45, 1.4], side < 0 ? 'bar' : 'merch');
      panel(root, 1.3, 0.1, 3, prop(side < 0 ? '#6b4433' : '#3e4a44'), [side * 9.8, 0.94, 1.4]);
      // Gate barriers leave the centre lane to the exit open.
      solid(root, colliders, 4.2, 1.1, 0.35, prop('#343a3e'), [side * 5.6, 0.55, 5.1], 'gate-barrier');
      solid(root, colliders, 4.6, 0.9, 0.3, prop('#3f342c'), [side * 4.6, 0.45, -1.4], 'crowd-barrier');
    });
    const fieldWash = new THREE.MeshBasicMaterial({color:'#683946',transparent:true,opacity:.35,depthWrite:false});
    for(const side of [-1,1]){
      const wash=new THREE.Mesh(new THREE.PlaneGeometry(4.6,4.9),fieldWash);
      wash.name='meridian-festival-steady-wash';wash.rotation.x=-Math.PI/2;
      wash.position.set(side*3.38,.916,-5.4);root.add(wash);
      panel(root,3.8,.14,.11,emissive(side<0?'#dc9467':'#b48edb',.68),[side*3.55,1.01,-3.03]).name='meridian-festival-stage-rail';
    }
    const truss = box(16, 0.28, 0.28, prop('#5c5f63', { metalness: 0.5 }), [0, 6.4, -4.6]);
    root.add(truss);
    [-5.4, 0, 5.4].forEach((x) => {
      const lamp = panel(root, 1.2, 0.18, 0.5, material('#ffe0c2'), [x, 6.2, -4.6]);
      lamp.rotation.x = 0.4;
    });
    const barSign = signBoard('THE FIELD', 'BAR · CASH ONLY', { width: 3.8, height: 1.3, color: '#e8c76a', background: '#191411' });
    barSign.position.set(-9.8, 3.1, -HALF_D + 0.8);
    root.add(barSign);
    const merchSign = signBoard('MERCH', 'TOUR · BLOCK · CASH', { width: 3.6, height: 1.3, color: '#7cf6c9', background: '#101817' });
    merchSign.position.set(9.8, 3.1, -HALF_D + 0.8);
    root.add(merchSign);
    const foh = solid(root, colliders, 4.2, 0.7, 2.1, prop('#22282c'), [7.2, 0.35, 2.9], 'foh-desk');
    panel(root, 4, 0.1, 1.9, prop('#3d4b52'), [7.2, 0.74, 2.9]);
    const caseStack = box(1.2, 0.8, 0.9, prop('#2d3033'), [-3.8, 0.4, 6.7]);
    root.add(caseStack);
  } else if (venue.kind === 'warehouse') {
    // Rehearsal room: riser, amp stacks, flight cases and a loading ramp.
    solid(root, colliders, 12, 0.5, 5, prop('#2a2e31'), [0, 0.25, -6.4], 'riser');
    [-4.4, 4.4].forEach((x) => {
      solid(root, colliders, 1.6, 2.2, 1.4, prop('#141719', { metalness: 0.4 }), [x, 1.1, -7.2], 'amp-stack');
      panel(root, 1.5, 0.08, 1.3, prop('#3d4348'), [x, 1.35, -6.45]);
    });
    [-8.6, -6.4, 8.6].forEach((x) => {
      solid(root, colliders, 1.7, 1.1, 1.7, prop('#3a3026'), [x, 0.55, -1.6], 'flight-case');
    });
    [[-1.8, 'mic-a'], [1.8, 'mic-b']].forEach(([x]) => {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.7, 8), prop('#3a3f46', { metalness: 0.7 }));
      stand.position.set(x, 0.85, -5.2);
      root.add(stand);
      const mic = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), prop('#111417'));
      mic.position.set(x, 1.78, -5.2);
      root.add(mic);
    });
    const roomSign = signBoard('REHEARSAL', 'WEST DEPOT · ROOM ONE', { width: 5.6, height: 1.9, color: '#8fb6c9', background: '#121619' });
    roomSign.position.set(0, 3.2, -HALF_D + 0.8);
    root.add(roomSign);
  } else if (venue.kind === 'shop') {
    // Record shop: counter, crates, listening booth and a wall of sleeves.
    solid(root, colliders, 9, 1.05, 2, prop('#202725'), [1.5, 0.52, -6.3], 'counter');
    panel(root, 8.6, 0.1, 1.9, prop('#3a4642'), [1.5, 1.08, -6.3]);
    [-8.4, -6.4, 8.4].forEach((x) => {
      solid(root, colliders, 1.6, 1, 1.6, prop('#3b3127'), [x, 0.5, -2.5], 'crate');
    });
    for (let i = -4; i <= 4; i += 1) {
      panel(root, 1.3, 1.3, 0.12, prop(i % 2 ? '#2c3a38' : '#3a2c30'), [i * 1.5, 2.8, -HALF_D + 0.72]);
    }
    solid(root, colliders, 4.2, 0.85, 1.4, prop('#26302d'), [8.4, 0.43, 2], 'listening-sofa');
    [-8.6, 8.6].forEach((x) => {
      solid(root, colliders, 0.9, 2.4, 0.9, prop('#151b1a'), [x, 1.2, 1.6], 'monitor');
    });
    const nowPlaying = signBoard('NOW PLAYING', 'SIDE B · LISTENING ROOM', { width: 6, height: 1.6, color: '#9fe8d8', background: '#0a1517' });
    nowPlaying.position.set(0, 3.6, -HALF_D + 0.8);
    root.add(nowPlaying);
  } else if (venue.id === 'studio-808') {
    studioSeats=mountStudioSessionSet(root,colliders,floor,{variant:'venue',settings}).userData.furnitureSeats;
    roomMixer=installStudioRoomMixer(root,{
      deskY:1.325,deskZ:-5.74,screenY:2.00,screenZ:-6.72,facing:0,desktopScreen:{width:3.4,height:.91,dual:true},
      wallScreen:{x:0,y:3.55,z:-HALF_D+.49,width:5.1,height:1.85},
    });
    // Warm booth light from the room's existing two practicals; no new lights.
    lights[0].color.set('#ffe0b6');
    lights[0].intensity=175;
    lights[0].position.set(1.4,4.25,-2.1);
    lights[1].color.set('#ffd2a0');
    lights[1].intensity=105;
    lights[1].position.set(-6.6,3.4,-6.4);
  } else if (venue.kind === 'studio') {
    // Control room: console, live-room glass, meters and the empty frame.
    solid(root, colliders, 9, 1.1, 2.2, prop('#1b1d21'), [0, 0.55, -6.1], 'console');
    panel(root, 8.6, 0.1, 2.1, prop('#343a40', { metalness: 0.35 }), [0, 1.13, -6.1]);
    [-2.6, 0, 2.6].forEach((x) => {
      panel(root, 1.9, 1.15, 0.12, material('#0e1418'), [x, 2.5, -HALF_D + 0.72]);
      panel(root, 1.5, 0.9, 0.02, emissive(palette.trim, 0.35), [x, 2.5, -HALF_D + 0.79]);
    });
    panel(root, 9, 3.4, 0.14, material('#9fc8e8', { transparent: true, opacity: 0.14, roughness: 0.08 }), [0, 2.2, -HALF_D + 1.05]);
    const frame = box(1.9, 1.9, 0.12, prop('#3a3026'), [11.2, 2.6, 0.4]);
    frame.rotation.y = Math.PI / 2;
    root.add(frame);
    [-2.2, 2.2].forEach((x) => {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.9, 10), prop('#292b30'));
      stool.position.set(x, 0.45, -4.2);
      root.add(stool);
    });
    solid(root, colliders, 4.4, 0.85, 1.4, prop('#26292e'), [7.4, 0.43, 3.2], 'sofa');
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.16, 12), prop('#d8d2c4'));
    cup.position.set(1.8, 1.26, -6.1);
    root.add(cup);
    const studioSign = signBoard('STUDIO 808', 'CONTROL ROOM · SESSION RATE', { width: 5.6, height: 1.8, color: '#f0a35e', background: '#12161b' });
    studioSign.position.set(0, 3.5, -HALF_D + 0.9);
    root.add(studioSign);

    // Working detail on the console: a desk top, two fader banks, a meter
    // bridge and the pair of nearfields a control room actually listens on.
    panel(root, 8.6, 0.12, 2.0, prop('#2a2f35', { metalness: 0.3 }), [0, 1.24, -6.1]);
    if (venue.id === 'studio-808') roomMixer = installStudioRoomMixer(root,{
      deskY:1.325,deskZ:-5.74,screenY:2.06,screenZ:-6.72,facing:0,
    });
    [-3.4, -1.1, 1.1, 3.4].forEach((x) => {
      panel(root, 0.9, 0.34, 0.1, material('#0d1114'), [x, 1.52, -7.0]);
      panel(root, 0.8, 0.06, 0.02, emissive(palette.accent, 0.7), [x, 1.55, -6.94]);
      panel(root, 0.8, 0.06, 0.02, emissive('#ffb066', 0.5), [x, 1.46, -6.94]);
    });
    [-3.9, 3.9].forEach((x) => {
      const stand = box(0.22, 1.15, 0.22, prop('#23262b', { metalness: 0.4 }), [x, 0.58, -4.9]);
      root.add(stand);
      const monitor = box(0.5, 0.62, 0.42, prop('#1b1e22', { metalness: 0.3 }), [x, 1.42, -4.9]);
      monitor.rotation.x = -0.12;
      root.add(monitor);
      panel(root, 0.3, 0.3, 0.03, prop('#0a0c0e'), [x, 1.46, -4.68]);
    });
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.16, 10), emissive('#ffd9a8', 1.1));
    lamp.position.set(-3.2, 1.72, -6.4);
    root.add(lamp);
    panel(root, 0.05, 0.42, 0.05, prop('#2a2f35'), [-3.2, 1.45, -6.4]);

    // Two equipment racks flanking the window, each with a column of units.
    [-6.5, 6.5].forEach((x) => {
      solid(root, colliders, 0.9, 2.1, 0.7, prop('#191c20', { metalness: 0.25 }), [x, 1.05, -8.1], 'rack');
      for (let unit = 0; unit < 6; unit += 1) {
        panel(root, 0.74, 0.16, 0.04, prop('#2b3037', { metalness: 0.35 }), [x, 0.42 + unit * 0.26, -7.74]);
        panel(root, 0.05, 0.05, 0.02, emissive(unit % 2 ? palette.accent : '#ff8f5e', 0.9), [x - 0.26, 0.42 + unit * 0.26, -7.71]);
      }
    });

    // Vocal booth in the west corner: glass on two sides, a mic, a pop filter,
    // headphones on a hook and a music stand. The doorway faces the console.
    const boothGlass = material('#9fc8e8', { transparent: true, opacity: 0.18, roughness: 0.1 });
    panel(root, 0.1, 3.2, 4.6, boothGlass, [-7.6, 1.7, -6.2]);
    // The south side stops short of the room side, which leaves a two-metre
    // doorway between the booth and the console.
    panel(root, 2.4, 3.2, 0.1, boothGlass, [-10.7, 1.7, -3.95]);
    colliders.push({ minX: -7.7, maxX: -7.5, minZ: -8.5, maxZ: -3.9, tag: 'booth-glass' });
    colliders.push({ minX: -11.9, maxX: -9.5, minZ: -4.05, maxZ: -3.85, tag: 'booth-glass-south' });
    panel(root, 0.12, 3.2, 0.12, prop('#2a2f35', { metalness: 0.3 }), [-7.6, 1.7, -8.5]);
    panel(root, 4.4, 0.14, 0.14, prop('#2a2f35', { metalness: 0.3 }), [-9.7, 3.28, -3.95]);
    const boothCarpet = box(4.2, 0.02, 4.4, prop('#2b2320'), [-9.7, 0.03, -6.2]);
    root.add(boothCarpet);
    const micStand = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.6, 8), prop('#23262b', { metalness: 0.5 }));
    micStand.position.set(-9.7, 0.8, -6.4);
    root.add(micStand);
    const micBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.05, 10), prop('#1b1e22', { metalness: 0.4 }));
    micBase.position.set(-9.7, 0.03, -6.4);
    root.add(micBase);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 8), prop('#23262b', { metalness: 0.5 }));
    boom.rotation.z = Math.PI / 2.4;
    boom.position.set(-9.4, 1.62, -6.4);
    root.add(boom);
    const capsule = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.16, 4, 8), prop('#14171a', { metalness: 0.6 }));
    capsule.position.set(-9.12, 1.52, -6.4);
    root.add(capsule);
    const popFilter = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 6, 14), prop('#2a2f35', { metalness: 0.4 }));
    popFilter.position.set(-8.9, 1.5, -6.4);
    popFilter.rotation.y = Math.PI / 2;
    root.add(popFilter);
    panel(root, 0.02, 0.34, 0.02, prop('#2a2f35'), [-8.9, 1.68, -6.4]);
    const boothStool = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.86, 10), prop('#292b30'));
    boothStool.position.set(-8.4, 0.43, -6.9);
    root.add(boothStool);
    const musicStand = box(0.5, 0.06, 0.34, prop('#3a3f45', { metalness: 0.3 }), [-9.1, 1.25, -7.4]);
    musicStand.rotation.x = -0.5;
    root.add(musicStand);
    panel(root, 0.04, 1.2, 0.04, prop('#23262b', { metalness: 0.4 }), [-9.1, 0.62, -7.4]);
    panel(root, 0.16, 0.3, 0.04, prop('#3a2f28'), [-7.7, 2.1, -7.9]);

    // Acoustic treatment on the long wall, a rug under the console and the
    // recording light over the window that tells the room it is live.
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        panel(root, 0.9, 0.6, 0.08, prop(col % 2 ? '#2f343a' : '#3a4046'), [4.6 + col * 1.05, 2.1 + row * 0.75, -HALF_D + 0.36]);
      }
    }
    const rug = box(7.6, 0.02, 3.0, prop('#33262a'), [0, 0.03, -5.9]);
    root.add(rug);
    const recordLight = signBoard('RECORDING', 'ROOM TWO', { width: 1.9, height: 0.5, color: '#ff6a5a', background: '#1a0d0c' });
    recordLight.position.set(-2.6, 3.9, -HALF_D + 0.42);
    root.add(recordLight);
  } else if (venue.kind === 'hall') {
    // Community hall: folding chairs, the council table, a dead projector.
    solid(root, colliders, 9, 1.05, 1.8, prop('#2b241d'), [0, 0.52, -7.6], 'council-table');
    panel(root, 8.6, 0.1, 1.7, prop('#463a2e'), [0, 1.08, -7.6]);
    solid(root, colliders, 1.8, 1.2, 1.2, prop('#3a3026'), [0, 0.6, -5.6], 'podium');
    panel(root, 1.6, 0.08, 1.1, prop('#5a4a36'), [0, 1.24, -5.6]);
    const screen = panel(root, 8, 3.8, 0.12, material('#d8d2c4', { roughness: 0.9 }), [0, 2.9, -HALF_D + 0.72]);
    screen.rotation.y = 0;
    [-8, -5.4, -2.8, 2.8, 5.4, 8].forEach((x) => {
      [-1.2, -3.2, -5.2].forEach((z) => {
        solid(root, colliders, 0.9, 0.9, 0.9, prop('#3b2f2a'), [x, 0.45, z], 'folding-chair');
      });
    });
    solid(root, colliders, 3.4, 1.05, 1.4, prop('#332c26'), [-8.4, 0.52, 2.6], 'sign-in-table');
    panel(root, 3.2, 0.1, 1.3, prop('#4c4038'), [-8.4, 1.08, 2.6]);
    const hallSign = signBoard('MERIDIAN HALL', 'REZONING · 7 PM', { width: 6.4, height: 1.8, color: '#e8c76a', background: '#171310' });
    hallSign.position.set(0, 4, -HALF_D + 0.9);
    root.add(hallSign);
  } else if (venue.kind === 'block') {
    // The block after the hearing: hoarding, closed diner, kerb, one car.
    solid(root, colliders, 14, 2.7, 0.4, prop('#2a2724'), [0, 1.35, -8.3], 'hoarding');
    [-4.6, 0, 4.6].forEach((x) => {
      panel(root, 2.4, 1.7, 0.06, material('#c9b89a'), [x, 1.6, -8.06]);
    });
    solid(root, colliders, 5.2, 3.9, 0.5, prop('#1f2426'), [-9.8, 1.95, -8.05], 'closed-diner');
    const closed = signBoard('DINER', 'CLOSED · BACK AT SEVEN', { width: 3.2, height: 1.1, color: '#f0c94a', background: '#191411' });
    closed.position.set(-9.8, 4.3, -7.8);
    root.add(closed);
    solid(root, colliders, 4.2, 1.1, 1.9, prop('#2f3d4e'), [7, 0.7, -1.6], 'parked-car');
    solid(root, colliders, 2.2, 0.7, 1.7, prop('#26303b'), [6.6, 1.5, -1.6], 'car-cabin');
    panel(root, 12, 0.12, 1.1, prop('#3a3d40'), [-3, 0.06, 1.4]);
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.2, 8), prop('#3a3f46', { metalness: 0.6 }));
    lampPost.position.set(-10.8, 2.1, 2.2);
    root.add(lampPost);
    const lampHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), emissive(palette.light, 0.8));
    lampHead.position.set(-10.8, 4.2, 2.2);
    root.add(lampHead);
    const poster = signBoard('MERIDIAN SOUND', 'THE POSTER FROM ACT 1', { width: 2.6, height: 3.4, color: '#ff8f5e', background: '#15110f' });
    poster.position.set(5.2, 1.9, -8.02);
    root.add(poster);
    const blockSign = signBoard('THE BLOCK', 'OLD MERIDIAN · AFTER THE HEARING', { width: 6.4, height: 1.8, color: '#c9a2ff', background: '#111318' });
    blockSign.position.set(0, 4.4, -HALF_D + 0.9);
    root.add(blockSign);
  } else if (venue.kind === 'pier') {
    // Pier 12: a timber deck over black water, one working lamp, the stacked
    // festival barriers, the crane, and the envelope on a crate where Voss
    // leaves it. The rail is a collider so the walk to the end is a walk.
    const plank = material('#3a3229', { roughness: 0.92 });
    const water = material('#0a1018', { roughness: 0.25, metalness: 0.35 });
    panel(root, PIER_TIMBER.width, PIER_TIMBER.thickness, PIER_TIMBER.depth, plank, [0, PIER_TIMBER.centerY, 0]);
    [-10.4, 10.4].forEach((x) => {
      panel(root, 5.2, 0.04, 15, water, [x, 0.02, 0]);
    });
    [-7.1, 7.1].forEach((x) => {
      solid(root, colliders, 0.18, 1.25, 13.4, prop('#4a4f55', { metalness: 0.5 }), [x, 0.63, 0.2], 'pier-rail');
      for (let z = -5.6; z <= 6; z += 2.4) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.25, 8), prop('#3c4147', { metalness: 0.5 }));
        post.position.set(x, 0.63, z);
        root.add(post);
      }
    });
    // The one lamp that works, and the crane that is off for the night.
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 5.4, 8), prop('#3a3f46', { metalness: 0.6 }));
    lampPole.position.set(-8.4, 2.7, -1.4);
    root.add(lampPole);
    const lampHead = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), emissive(palette.light, 0.95));
    lampHead.position.set(-8.4, 5.4, -1.4);
    root.add(lampHead);
    solid(root, colliders, 1.8, 0.8, 1.8, prop('#20262c', { metalness: 0.4 }), [9.4, 0.4, -6.4], 'crane-base');
    panel(root, 0.5, 7.2, 0.5, prop('#39424c', { metalness: 0.6 }), [9.4, 4.0, -6.4]);
    panel(root, 6.6, 0.32, 0.32, prop('#39424c', { metalness: 0.6 }), [6.3, 7.5, -6.4]);
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), prop('#555c63', { metalness: 0.7 }));
    hook.position.set(3.2, 6.7, -6.4);
    root.add(hook);
    // Festival barriers stacked for collection, and the crate with the envelope.
    [-1, 0, 1].forEach((n) => {
      solid(root, colliders, 3.2, 0.22, 1.4, prop('#343a3e', { metalness: 0.3 }), [-8.2, 0.34 + n * 0.24, 3.4], 'stacked-barrier');
    });
    solid(root, colliders, 1.5, 0.9, 1.1, prop('#4a3a2c'), [7.2, 0.45, 2.8], 'pier-crate');
    const envelope = panel(root, 0.62, 0.04, 0.44, material('#f2ead7'), [7.2, 0.93, 2.8], 0.24);
    envelope.rotation.x = -0.08;
    const pierSign = signBoard('PIER 12', 'HARBORLINE · SEVEN O’CLOCK', { width: 6.4, height: 1.8, color: '#8fb6ff', background: '#0a1017' });
    pierSign.position.set(0, 3.9, -HALF_D + 0.9);
    root.add(pierSign);
    const waterSign = signBoard('THE WATER', 'CROWN HEIGHTS ACROSS THE RIVER', { width: 4.6, height: 1.4, color: '#d9a24a', background: '#090d12' });
    waterSign.position.set(8.6, 2.8, -HALF_D + 1.4);
    waterSign.rotation.y = -0.5;
    root.add(waterSign);
  } else if (venue.kind === 'flats') {
    // The pit: a salt pan, two floodlights on a generator, the marker chair and
    // the tow truck that is already parked at the bay marker with its hazards on.
    panel(root, 16, 0.12, 10, prop('#d8d3c4', { roughness: 0.95 }), [0, 0.06, -2.6]);
    panel(root, 12, 0.04, 0.5, prop('#2a2a2e'), [0, 0.13, -3.4]);
    [-2.4, 2.4].forEach((x) => {
      panel(root, 0.22, 0.03, 9, prop('#4a4740'), [x, 0.14, -2.6]);
    });
    solid(root, colliders, 18, 0.7, 0.5, prop('#26241f'), [0, 0.35, -8.3], 'salt-berm');
    [-8.6, 8.6].forEach((x) => {
      solid(root, colliders, 1.2, 1.1, 1.2, prop('#3a3f46', { metalness: 0.5 }), [x, 0.55, -6.4], 'generator');
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.2, 8), prop('#3a3f46', { metalness: 0.6 }));
      pole.position.set(x, 2.6, -7.2);
      root.add(pole);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), emissive(palette.light, 0.9));
      lamp.position.set(x, 5.2, -7.2);
      root.add(lamp);
    });
    // The marker is a folding chair with a torch taped to it.
    solid(root, colliders, 0.9, 0.8, 0.9, prop('#3b2f2a'), [-4.6, 0.4, -6.2], 'marker-chair');
    const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.7, 10), emissive(palette.trim, 0.75));
    torch.position.set(-4.6, 1.15, -6.2);
    root.add(torch);
    // The tow truck, hazards on, at the mouth of the straight.
    solid(root, colliders, 4.4, 1.2, 2.2, prop('#2f3d4e'), [7.8, 0.6, 0.4], 'tow-truck');
    solid(root, colliders, 2.2, 0.8, 2, prop('#26303b', { metalness: 0.4 }), [7.2, 1.6, 0.4], 'tow-cab');
    panel(root, 1.8, 0.12, 1.6, emissive('#ff8f5e', 0.8), [7.6, 2.06, 0.4]);
    const route = signBoard('ROUTE 9', 'THE STRAIGHT · ONE MILE', { width: 6.4, height: 1.8, color: '#ffe9c0', background: '#121110' });
    route.position.set(0, 3.8, -HALF_D + 0.9);
    root.add(route);
  } else {
    // Vault lounge: sofas, host desk, bar, chandelier.
    solid(root, colliders, 8, 1.05, 2, prop('#1b1b25'), [0, 0.52, -6.3], 'host-desk');
    const hostTop = panel(root, 7.6, 0.1, 1.9,
      isVault ? prop('#634c35', { emissive:'#d09952', emissiveIntensity:0.24, roughness:0.55 }) : prop('#2c2c3a'), [0, 1.08, -6.3]);
    if(isVault) hostTop.name='vault-amber-host-desk';
    [-7.2, 7.2].forEach((x, index) => {
      solid(root, colliders, 4.4, 0.9, 1.5, prop(index ? '#241f30' : '#1f1b2a'), [x, 0.45, -1.6], 'sofa');
      solid(root, colliders, 4.4, 0.9, 0.5, prop('#2a2438'), [x, 0.95, -2.3], 'sofa-back');
    });
    solid(root, colliders, 5, 1.15, 10, prop('#1d1d29'), [-10.6, 0.57, 2], 'bar');
    solid(root, colliders, 5.2, 0.14, 10.2, prop('#2a2a3a'), [-10.6, 1.18, 2]);
    const chandelier = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.1, 1.2, 12, 1, true), emissive(isVault ? '#dec5a0' : palette.light, isVault ? 0.3 : 0.55));
    chandelier.position.set(0, 3.9, 1);
    root.add(chandelier);
    if (venue.id === 'the-vault') {
      // The pitch is on the central aisle, so the normal third-person boom
      // can look through this bright fixture even though feet pass below it.
      // Keep the light and the walkable aisle; shorten only the camera boom.
      chandelier.name = 'vault-chandelier';
      const { min, max } = new THREE.Box3().setFromObject(chandelier).expandByScalar(0.10);
      cameraBlockers.push({
        minX: min.x, maxX: max.x, minY: min.y, maxY: max.y,
        minZ: min.z, maxZ: max.z, top: max.y, tag: chandelier.name,
      });
    }
    panel(root, 0.16, 2.6, 9, emissive(isVault ? '#536879' : palette.trim, isVault ? 0.23 : 0.7), [HALF_W - 0.6, 2.7, 0]);
  }

  // Shared finish: skirting, rug, pendants, pooled light, planting and art.
  // It decorates only — no colliders, no lights, no change to the walkable
  // rectangle — so the room reads real without changing what the player can do.
  const bounds = { minX: -HALF_W + 1.2, maxX: HALF_W - 1.2, minZ: -HALF_D + 1.2, maxZ: HALF_D - 1.2 };

  // The Vault is the floor's flagship: mastering desk, metre bridge, executive
  // desk, wings chairs and the safe door it is named for. Only this venue gets
  // it, so the other clubs keep their own programmes.
  if (isVault) {
    const workingPool = lightPool(9, 7, '#ffbd75', { opacity:0.31 });
    workingPool.name='vault-baked-amber-set-pool';
    workingPool.position.set(0, 0.055, -4.5);
    root.add(workingPool);
    const signature = buildVaultSignature();
    root.add(signature.group);
    root.userData.signature = signature;
  }

  dressInterior(root, {
    kind: venue.kind,
    palette,
    bounds,
    ceiling: HEIGHT,
    profile: settings?.id || settings?.profile || 'pc',
    rug: venue.id !== 'studio-808',
    overhead: venue.id !== 'studio-808', pools: venue.id !== 'studio-808',
    wallArt: venue.id !== 'studio-808', planting: venue.id !== 'studio-808',
  });

  // Per-venue working detail: the door furniture, ceiling services and the
  // clutter each trade leaves behind. Decoration only — no light, no collider,
  // and no change to spawn, exit, activity or shift, so the room still plays
  // exactly as it did before it was dressed.
  const interiorDetail = detail
    ? buildInteriorDetail(venue, {
      bounds,
      ceiling: HEIGHT,
      palette,
      profile: settings?.id || settings?.profile || 'pc',
    })
    : null;
  if (interiorDetail) root.add(interiorDetail.group);

  // Activity marker --------------------------------------------------------
  if(buildBuy){
    const marker=objectiveRing(.47);
    marker.name='studio-808-build-buy';
    marker.userData.pulse.beam.visible=false;
    marker.position.set(buildBuy.x,.01,buildBuy.z);
    root.add(marker);
  }
  const activityRing = objectiveRing(2.1);
  activityRing.position.set(venue.activity.x, 0, venue.activity.z);
  if(venue.id==='studio-808')activityRing.userData.pulse.beam.visible=false;
  root.add(activityRing);

  const uptown=club ? buildUptownRoom(root,colliders,club,settings) : null;

  // Staff ring: the repeatable paid shift, once per in-game day.
  const shiftRing = venue.shift ? objectiveRing(1.7) : null;
  if (shiftRing) {
    shiftRing.position.set(venue.shift.x, 0, venue.shift.z);
    root.add(shiftRing);
    const shiftSign = signBoard('Staff only', venue.shift.label, {
      width: 2.6,
      height: 0.9,
      color: palette.accent,
      background: '#0b0e14',
  });
  shiftSign.position.set(venue.shift.x, 2.4, venue.shift.z - 1.4);
  shiftSign.rotation.y = Math.PI;
  root.add(shiftSign);
  }

  const npc = venue.npc ? {
    ...venue.npc,
    position: venue.npc.position,
    barks: venue.npc.barks,
  } : null;
  const extraNpcs = (venue.extraNpcs || []).map((extra) => ({
    ...extra,
    position: extra.position,
    barks: extra.barks || [],
  }));

  const nextgenDressing=club || buildBuy ? mountNextgenSceneDressing(root,musicRoomDressing({
    kind:venue.id, ceiling:HEIGHT, north:-HALF_D+.74,
    span:6.6, trim:palette.trim,accent:palette.accent,
  }),[floor]) : null;
  return {
    root,
    nextgenDressing,
    nextgenReflectors:nextgenDressing?.getReflectors,
    colliders,
    cameraBlockers,
    doors,
    npcs: [npc, ...extraNpcs, ...(venue.id==='studio-808'?studioSessionCrew('venue'):[])].filter(Boolean),
    venue,
    spawn: venue.spawn,
    exit: venue.exit,
    // The venue's south wall has a real 3.2 m doorway. Walking through it in free
    // roam leaves the room the same way the E ring does, restoring the street
    // position and parked car `enterVenue` captured instead of reloading a
    // default district spawn.
    doorExit: defineDoorExit({
      from: `scene-venue-${venue.id}`,
      to: 'scene-district',
      axis: 'z',
      z: HALF_D - 1.5,
      minX: -1.3,
      maxX: 1.3,
      // Test fixtures build a room without a district address; real venues always
      // publish one, and the spawn is the pavement outside their own front door.
      spawn: { x: venue.entrance?.x ?? 0, z: (venue.entrance?.z ?? 0) + 2.2, heading: Math.PI },
      event: 'venue-leave',
      label: `Left ${venue.name}. · the street is yours`,
    }),
    activity: venue.activity,
    roomMixer,
    uptown,
    buildBuy,
    ...(diningSpot?{diningSpot,furnitureSeats:[diningSpot.seat]}:{}),
    ...(studioSeats?{furnitureSeats:studioSeats}:{}),
    // Studio 808 Build/Buy needs the authored plane to participate in the foot solver.
    ...(isVault?{grounds:[{...bounds,top:0,tag:KEON_VAULT.floor}]}:{}),
    ...(buildBuy?{grounds:[{...bounds,top:0,y:0,tag:'studio-808-floor'}]}:{}),
    ...(venue.kind==='pier'?{grounds:[
      // Use the visible timber height, not the generic y=0 interior fallback.
      // The two existing dry thresholds cross the .11 m deck step; do not
      // register the water panels to either side as ground.
      {minX:-PIER_TIMBER.width/2,maxX:PIER_TIMBER.width/2,minZ:-PIER_TIMBER.depth/2,maxZ:PIER_TIMBER.depth/2,
        top:PIER_TIMBER.centerY+PIER_TIMBER.thickness/2,tag:'pier-12-timber',surface:'wood'},
      {minX:-PIER_TIMBER.width/2,maxX:PIER_TIMBER.width/2,minZ:bounds.minZ,maxZ:-PIER_TIMBER.depth/2,
        top:0,tag:'pier-12-north-threshold'},
      {minX:-PIER_TIMBER.width/2,maxX:PIER_TIMBER.width/2,minZ:PIER_TIMBER.depth/2,maxZ:bounds.maxZ,
        top:0,tag:'pier-12-door-threshold'},
    ]}:{}),
    shift: venue.shift,
    bounds,
    interiorDetail,
    rings: { exit:exitRing,activity:activityRing,...(shiftRing?{shift:shiftRing}:{}) },
    map: {
      roads: [],
      buildings: [{ x: 0, z: 0, w: WIDTH, d: DEPTH, label: venue.name }],
      zones: [
        { x: venue.activity.x, z: venue.activity.z, r: 3, label: venue.activity.prompt },
        ...(buildBuy?[{...buildBuy,r:buildBuy.radius,label:'Build / Buy'}]:[]),
        ...(venue.shift?[{ x: venue.shift.x, z: venue.shift.z, r: 3, label: venue.shift.label }]:[]),
        ...(uptown?[{...UPTOWN_PROMOTER_DESK,r:1.4,label:club.promoter},
          {...UPTOWN_VIP_DOOR,r:1.1,label:'VIP backstage'}]:[]),
      ],
      district: venue.name,
      markers: [
        { x: venue.activity.x, z: venue.activity.z, label: venue.activity.prompt, kind: 'activity', color: '#f0a35e' },
        ...(venue.shift?[{ x: venue.shift.x, z: venue.shift.z, label: venue.shift.label, kind: 'shift', color: '#7cf6c9' }]:[]),
      ],
    },
    lights,
  };
}

/** Bounded props in the existing hall, with a physical doorway for VIP holders. */
function buildUptownRoom(root, colliders, club, settings) {
  const wall=material('#252033',{roughness:.88});
  const trim=material(club.color,{emissive:club.color,emissiveIntensity:.30});
  const booth=material('#352f47',{roughness:.8});
  const signed=(title,sub,x,y,z,rotation=0) => {
    const sign=signBoard(title,sub,{width:3.7,height:1.15,color:club.color,background:'#151021'});
    sign.position.set(x,y,z);
    sign.rotation.y=rotation;
    root.add(sign);
  };
  const marker=objectiveRing(.73);
  marker.name='uptown-promoter-mark';
  marker.position.set(UPTOWN_PROMOTER_DESK.x,.015,UPTOWN_PROMOTER_DESK.z);
  root.add(marker);
  signed(club.promoter,'RESIDENCY DESK',4.8,2.9,.38);
  signed('VIP · BACKSTAGE','RESIDENTS AND ARTISTS',7.42,3.34,-2.85,-Math.PI/2);

  // Green room extends from the house side wall. Only the centered, 1.85 m
  // opening is passable. All surrounding panels participate in foot collision.
  solid(root,colliders,.22,3.0,4.5,wall,[7.43,1.5,-6.05],'vip-wall-north');
  solid(root,colliders,.22,3.0,3.05,wall,[7.43,1.5,-.4],'vip-wall-south');
  solid(root,colliders,5.25,3.0,.22,wall,[10.05,1.5,1.12],'vip-wall-return');
  panel(root,.22,.3,1.86,trim,[7.43,3.0,-2.85]);
  const door=box(.18,2.6,1.86,booth,[7.43,1.3,-2.85]);
  door.name='uptown-vip-door';
  root.add(door);
  const doorBlock={minX:7.31,maxX:7.55,minZ:-3.78,maxZ:-1.92,maxY:2.6,tag:door.name};
  colliders.push(doorBlock);
  solid(root,colliders,3.3,.62,.9,booth,[10.45,.31,-7.6],'vip-banquette');
  solid(root,colliders,1.55,.44,.86,wall,[11.55,.22,-6.11],'vip-table');
  panel(root,1.5,.05,.80,trim,[11.55,.465,-6.11]);
  panel(root,4.25,.025,5.2,booth,[10.05,.011,-4.6]);
  signed(club.greenRoom.split(' · ')[0],'BACKSTAGE · ARTIST LIST',10.1,2.65,-7.65);
  const vip=objectiveRing(.57);
  vip.position.set(UPTOWN_VIP_LOUNGE.x,.018,UPTOWN_VIP_LOUNGE.z);
  vip.visible=false;
  root.add(vip);

  const stageWash=material(club.color,{emissive:club.color,emissiveIntensity:.20});
  panel(root,5.6,.12,.09,stageWash,[0,1.05,-4.68]).name='uptown-steady-show-wash';
  const chorusMat=material('#ffd499',{emissive:'#ffd499',emissiveIntensity:.35});
  const chorus=panel(root,4.8,.07,.11,chorusMat,[0,1.14,-4.72]);
  chorus.name='uptown-call-and-response-strip';
  chorus.visible=false;
  // Only one additional draw call for the audience; no animated lights,
  // audio, dynamic shadows, particles or additional renderer.
  const audience=new THREE.InstancedMesh(new THREE.CapsuleGeometry(.098,.27,2,5),
    material('#8a7aa9',{emissive:'#302447',emissiveIntensity:.12}),settings?.mobile?12:28);
  audience.name='uptown-floor-audience';
  audience.visible=false;
  const at=new THREE.Object3D();
  for(let i=0;i<audience.count;i++) {
    const side=i%2 ? 1 : -1;
    const lane=Math.floor(i/2)%4;
    at.position.set(side*(2.1+lane*.36),.35,-1.55+Math.floor(i/8)*.52);
    at.scale.y=.85+((i*7)%5)*.085;
    at.updateMatrix();
    audience.setMatrixAt(i,at.matrix);
  }
  root.add(audience);
  let open=false;
  return {
    setVipDoor(value) {
      if (open===Boolean(value)) return;
      open=Boolean(value);
      const index=colliders.indexOf(doorBlock);
      if (!open && index<0) colliders.push(doorBlock);
      else if (open && index>=0) colliders.splice(index,1);
      door.position.z=open?-4.48:-2.85;
      vip.visible=open;
    },
    setPerformance(phase,energy=35,options={}) {
      const look=concertLook({phase,energy,...options});
      audience.visible=look.audience;
      audience.material.emissiveIntensity=look.crowd;
      stageWash.emissiveIntensity=look.wash;
      chorus.visible=look.chorus;
      chorusMat.emissiveIntensity=look.screen;
      audience.position.y=look.lifted?.055:0;
    },
  };
}

