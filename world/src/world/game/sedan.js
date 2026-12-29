/**
 * The Meridian GT — a four-door performance sedan.
 *
 * The exterior is a distinct low fastback body: separate sills, cowl, roof,
 * raked A/C pillars, four door skins with shut lines and handles, 19-inch
 * wheels and a full-width rear light bar. The cabin is deliberately open above
 * the beltline so the cockpit camera sees the interior through real glass
 * instead of a painted box.
 *
 * The builder returns the same `userData` contract as the cargo van. The
 * session, driver animation, cameras, instruments and contact solver do not
 * know which vehicle they are driving.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildSedanCockpit, updateSedanInstruments } from './sedan-cockpit.js';
import { vehicleConfig, VEHICLE_TYPES } from './vehicle-config.js';
import { material, box } from './meshes.js';
import { attachVehicleLighting, updateVehicleLighting } from './vehicle-lighting.js';
import { lampHalo, vehicleChrome, vehicleGlass, vehiclePaint } from './vehicle-finish.js';
import { updateVehicleMotion } from './vehicle-motion.js';
import { buildHorizonRear } from './horizon-rear.js';
import { buildHorizonFront } from './horizon-front.js';
import { horizonBonnet, horizonWindshield, horizonFender, horizonDoorSkin, horizonDoorGlass, horizonQuarterGlass, horizonMirrorCap, horizonCrown, horizonTyre, fillHorizonAlloy, buildHorizonBrakeHardware } from './horizon-bodywork.js';

const config = vehicleConfig(VEHICLE_TYPES.PERFORMANCE_SEDAN);

// The shell is built from the body's own metrics, not from numbers typed here.
// The boot, the cabin and the overhangs are a sedan by construction: a lid that
// closes across the full width at the beltline, and a roof that stops short of
// the tail. The pickup keeps the same table shape with a bed instead of a deck.
const body = config.bodyMetrics || {};
const BELT_Y = body.beltY ?? 0.96;
const DECK_Y = body.deckY ?? 0.985;
const BOOT_FRONT_Z = body.bootFrontZ ?? -1.12;
const BOOT_BACK_Z = body.bootBackZ ?? -2.34;
const ROOF_BACK_Z = body.roofBackZ ?? -1.0;

// Only named callers supply the compatible material handles. Never move a
// mesh through another transform owner: body uses the sprung pivot; spokes
// use each independent spin pivot. Glass, lenses, hands, controls, doors
// and authored name/fit anchors remain individually addressable.
function batchFixedSiblings(parent, materials, keep = null, { ownsGeometry = false } = {}) {
  const buckets = new Map();
  for (const mesh of parent.children) {
    if (!mesh.isMesh || !mesh.visible || mesh.name || mesh === keep || mesh.children.length ||
        !materials.has(mesh.material) || mesh.material.transparent ||
        mesh.geometry.drawRange.start !== 0 || mesh.geometry.drawRange.count !== Infinity) continue;
    const attributes = Object.entries(mesh.geometry.attributes).sort(([a], [b]) => a.localeCompare(b))
      .map(([name, a]) => [name, a.array.constructor.name, a.itemSize, a.normalized]);
    const key = JSON.stringify([mesh.material.id, Boolean(mesh.geometry.index), attributes,
      mesh.castShadow, mesh.receiveShadow, mesh.renderOrder, mesh.frustumCulled, mesh.layers.mask]);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(mesh);
  }
  for (const sources of buckets.values()) {
    if (sources.length < 2) continue;
    const geometries = sources.map(mesh => {
      mesh.updateMatrix();
      return mesh.geometry.clone().applyMatrix4(mesh.matrix);
    });
    const geometry = mergeGeometries(geometries);
    for (const part of geometries) part.dispose();
    if (!geometry) continue;
    const first = sources[0];
    const batch = new THREE.Mesh(geometry, first.material);
    batch.name = 'horizon-fixed-surface-batch';
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.renderOrder = first.renderOrder;
    batch.frustumCulled = first.frustumCulled;
    batch.layers.mask = first.layers.mask;
    parent.remove(...sources);
    if (ownsGeometry) for (const source of sources) source.geometry.dispose();
    parent.add(batch);
  }
}

export function makeSedan(variant = config, { batchHorizon = true, legacyHorizonFront = false } = {}) {
  const horizon = variant.id === VEHICLE_TYPES.FAMILY_SEDAN;
  const batch = horizon && batchHorizon;
  const group = new THREE.Group();
  group.name = config.meshName;

  // Two-layer finish: a coloured metallic base under a clear coat, so the GT's
  // flanks carry a moving highlight instead of a flat metallic sheen.
  const paint = vehiclePaint(horizon ? variant.paint : config.paint, { roughness: horizon ? .285 : .22, metalness: horizon ? .38 : .66, envMapIntensity: horizon ? 1.15 : 1.5, ...(horizon && { clearcoat: 1, clearcoatRoughness: .09 }) });
  const roofPaint = horizon ? null : vehiclePaint('#12151a', { roughness: 0.3, metalness: 0.4, clearcoatRoughness: 0.08 });
  const dark = material('#0c0e12', { roughness: 0.72, metalness: 0.18 });
  const trim = vehicleChrome({ color: '#8e979f' });
  const interior = material('#181b20', { roughness: 0.94, metalness: 0.02 });
  const glass = vehicleGlass({ color: '#0a1219', opacity: horizon ? 0.43 : 0.56, metalness: horizon ? 0.21 : 0.5, envMapIntensity: horizon ? 1.55 : 2.4 });
  const windshieldGlass = vehicleGlass({
    color: '#0c1720',
    opacity: horizon ? 0.22 : 0.3,
    metalness: 0.18,
    roughness: 0.05,
    envMapIntensity: 2,
    ...(horizon && { side: THREE.DoubleSide }),
  });
  const sideGlassMaterial = horizon ? vehicleGlass({ color: '#9fbbbe', opacity: 0.28,
    roughness: 0.07, metalness: 0.10, envMapIntensity: 1.35, side: THREE.DoubleSide }) : glass;
  // One render per sheet, with illumination on either viewing side.
  if (horizon) sideGlassMaterial.forceSinglePass = true;
  const hatchGlass = horizon ? windshieldGlass.clone() : glass;
  if (horizon) {
    hatchGlass.opacity = 0.28;
    hatchGlass.forceSinglePass = true;
    windshieldGlass.opacity = 0.22;
    windshieldGlass.forceSinglePass = true;
  }

  // The cabin is built before the side panels so each interior door card can
  // be attached to its exterior hinge as one assembly.
  const cockpit = buildSedanCockpit({
    horizon,
    batchFixedCabin: batch ? (parent, materials, keep) =>
      batchFixedSiblings(parent, materials, keep, { ownsGeometry: true }) : undefined,
  });
  const doors = {};

  // --------------------------------------------------------------- lower body
  // Separate front, rear and sill volumes leave a real cabin cavity. A single
  // solid box would put the dashboard and pedals inside the paint.
  if (horizon) {
    const nose = new THREE.Mesh(new RoundedBoxGeometry(1.86, .61, 1.48, 3, .075), paint);
    nose.position.set(0,.58,1.655);
    nose.name = 'horizon-rounded-front-quarters';
    group.add(nose);
  } else group.add(box(1.86, 0.52, 1.32, paint, [0, 0.55, 1.72]));
  // The rear volume is a closed body under a deck, not a tray with sides: it
  // runs from the boot's front edge to the tail and its top is the beltline.
  const rearHeight = BELT_Y - 0.28;
  const rearLength = Math.abs(BOOT_BACK_Z - BOOT_FRONT_Z) + 0.06;
  const rearPosition = [0, 0.28 + rearHeight / 2, (BOOT_FRONT_Z + BOOT_BACK_Z) / 2];
  if (horizon) {
    const quarter = new THREE.Mesh(new RoundedBoxGeometry(1.86, rearHeight, rearLength, 2, 0.085), paint);
    quarter.name = 'horizon-rear-quarter';
    quarter.position.set(...rearPosition);
    group.add(quarter);
  } else {
    group.add(box(1.86, rearHeight, rearLength, paint, rearPosition));
  }
  [-0.86, 0.86].forEach((x) => {
    // The original .94m outer sill pierced the sculpted door sheet and
    // produced the large visible rectangular slab. Tuck the rocker structure
    // entirely behind the animated skin; the unchanged chassis owns collision.
    group.add(horizon ? box(.085,.23,2.12,paint,[Math.sign(x)*.854,.365,.10])
      : box(.16,.5,2.12,paint,[x,.55,.34]));
  });
  group.add(box(1.86, 0.04, 2.16, interior, [0, 0.29, 0.34]));
  // Front and rear bulkheads close the cabin from the engine bay and boot.
  group.add(box(1.72, 0.62, 0.05, dark, [0, 0.58, 1.1]));
  group.add(box(1.72, 0.52, 0.05, dark, [0, 0.54, -1.24]));

  // ------------------------------------------------------------------- bonnet
  const bonnet = horizon ? horizonBonnet(paint) : box(1.82, 0.09, 1.28, paint, [0, 0.84, 1.68]);
  if (!horizon) {
    bonnet.rotation.x = -0.025;
    group.add(box(1.62, 0.012, 0.028, trim, [0, 0.892, 1.42]));
    group.add(box(1.62, 0.012, 0.028, trim, [0, 0.9, 2.0]));
  }
  group.add(bonnet);

  // ---------------------------------------------------------------- greenhouse
  const roofShape = new RoundedBoxGeometry(horizon ? 1.78 : 1.84, horizon ? 0.085 : 0.06, 1.56, horizon ? 7 : 3, horizon ? 0.039 : 0.045);
  if (horizon) horizonCrown(roofShape, 0.89, 0.78, 0.050, 0.017);
  const roof = new THREE.Mesh(roofShape, paint);
  if (horizon) roof.name = 'horizon-crowned-roof';
  roof.position.set(0, 1.4, -0.18);
  group.add(roof);
  // Roof rails close the gap between the side glass and the roof. Without
  // them the greenhouse reads as a roll cage rather than a four-door cabin.
  [-0.905, 0.905].forEach((x) => {
    if (horizon) {
      const rail = new THREE.Mesh(new RoundedBoxGeometry(0.054, 0.073, 1.61, 2, 0.024), paint);
      rail.position.set(x * 0.958, 1.354, -0.16);
      group.add(rail);
    } else group.add(box(0.05, 0.1, 1.6, paint, [x, 1.335, -0.16]));
  });
  if (!horizon) group.add(box(1.84, 0.03, 0.12, paint, [0, 1.36, 0.54]));

  if (horizon) {
    group.add(horizonWindshield(windshieldGlass), horizonWindshield(hatchGlass, true));
  } else {
    const windshield = box(1.74, 0.58, 0.03, windshieldGlass, [0, 1.16, 0.99]);
    windshield.rotation.x = -0.55;
    group.add(windshield);
    const rearWindow = box(1.7, 0.5, 0.03, glass, [0, 1.14, ROOF_BACK_Z - 0.04]);
    rearWindow.rotation.x = 0.55;
    group.add(rearWindow);
  }

  [-0.9, 0.9].forEach((x) => {
    const sideSign = x < 0 ? -1 : 1;
    const side = sideSign < 0 ? 'left' : 'right';
    // The body keeps the fixed quarter glass, shut lines, trim and skirt.
    group.add(horizon ? horizonQuarterGlass(sideGlassMaterial,sideSign) : box(0.025, 0.26, 0.28, glass, [x, 1.12, -1.0]));
    group.add(horizon ? box(.008,.56,.009,dark,[x*1.019,.653,.0175]) : box(.012,.48,.018,dark,[x*1.043,.72,.045]));
    group.add(horizon ? box(.008,.56,.009,dark,[x*1.019,.653,-.957]) : box(.012,.46,.018,dark,[x*1.043,.71,-.98]));
    // Window dividers continue the door shut lines through the glass.
    if(!horizon){
      group.add(box(.012,.34,.018,dark,[x*1.043,1.14,.045]));
      group.add(box(.012,.32,.018,dark,[x*1.043,1.13,-.98]));
    }
    group.add(horizon ? box(.008,.56,.009,dark,[x*1.019,.653,1.005]) : box(.012,.5,.02,dark,[x*1.043,.72,.98]));
    // Horizon belt seals are attached to each real door below: no rail
    // hanging across the seat opening when the door swings out.
    if(!horizon)group.add(box(.03,.035,1.94,trim,[x*1.035,.965,.16]));
    // Mirror mounts sit outside the glass, ahead of the A-pillar.
    if (!horizon) group.add(box(0.1, 0.025, 0.03, trim, [x * 1.0, 0.98, 0.78]));
    // Side skirt.
    group.add(box(0.1, 0.1, 2.2, dark, [x * 1.02, 0.3, 0.2]));

    const doorSpecs = [
      {
        id: `front-${side}`,
        hingeZ: 0.975,
        sign: -sideSign,
        openAngle: 1.02,
        glassZ: 0.5,
        glassDepth: 0.82,
        glassY: 1.14,
        glassHeight: 0.32,
        skinZ: horizon ? .510 : .5,
        skinDepth: horizon ? .980 : .95,
        handleZ: 0.34,
      },
      {
        id: `rear-${side}`,
        hingeZ: -0.95,
        sign: sideSign,
        openAngle: 0.95,
        glassZ: -0.5,
        glassDepth: 0.72,
        glassY: 1.13,
        glassHeight: 0.3,
        skinZ: horizon ? -.470 : -.52,
        skinDepth: horizon ? .960 : .86,
        handleZ: -0.45,
      },
    ];
    doorSpecs.forEach((spec) => {
      const door = new THREE.Group();
      door.name = `sedan-door-${spec.id}`;
      // Hinge on the door's leading edge (front doors) or trailing edge (rear
      // doors); the free edge is what swings away from the body.
      door.position.set(sideSign * 0.91, 0, spec.hingeZ);
      door.add(horizon
        ? horizonDoorSkin(paint, sideSign, spec.skinDepth, spec.skinZ - spec.hingeZ)
        : box(0.05, 0.5, spec.skinDepth, paint, [sideSign * 0.0053, 0.72, spec.skinZ - spec.hingeZ]));
      const sideGlass = horizon ? horizonDoorGlass(sideGlassMaterial, sideSign, spec)
        : box(0.025, spec.glassHeight, spec.glassDepth, glass, [
          sideSign * -0.01, spec.glassY, spec.glassZ - spec.hingeZ,
        ]);
      door.add(sideGlass);
      const handle = new THREE.Mesh(new RoundedBoxGeometry(horizon?.028:.025,horizon?.029:.035,horizon?.15:.16,2,.012),trim);
      handle.position.set(sideSign * (horizon?.044:.035),.86,spec.handleZ-spec.hingeZ);
      if (horizon) {
        handle.name = `horizon-handle-${spec.id}`;
        handle.rotation.x = -0.11;
        handle.rotation.y = sideSign * 0.13;
        const cup = new THREE.Mesh(new RoundedBoxGeometry(0.023, 0.052, 0.188, 2, 0.01), dark);
        cup.position.copy(handle.position);
        cup.position.x -= sideSign * 0.011;
        cup.position.y -= 0.011;
        // Combine the moving rubber window seal with its existing dark
        // handle recess. No extra draw call; both follow the leaf's hinge.
        const seal = new THREE.BoxGeometry(.018,.021,spec.skinDepth-.017).toNonIndexed();
        seal.translate(sideSign*.017-cup.position.x,.966-cup.position.y,(spec.skinZ-spec.hingeZ)-cup.position.z);
        const oldCup=cup.geometry;
        cup.geometry=mergeGeometries([oldCup,seal]);
        oldCup.dispose();seal.dispose();
        cup.name='horizon-door-seal-'+spec.id;
        door.add(cup);
        if (spec.id.startsWith('front')) {
          const mount = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.048, 0.075, 2, 0.019), dark);
          mount.position.set(sideSign * 0.045, 1.037, -0.055);
          const cap = new THREE.Mesh(horizonMirrorCap(new RoundedBoxGeometry(0.228, 0.091, 0.154, 2, 0.041), sideSign), paint);
          cap.name = `horizon-mirror-${side}`;
          cap.position.set(sideSign * 0.155, 1.057, -0.085);
          const view = new THREE.Mesh(new RoundedBoxGeometry(0.190, 0.062, 0.022, 2, 0.009), trim);
          view.position.set(0, 0.003, -0.088);
          view.rotation.y = sideSign * 0.14;
          cap.add(view);
          door.add(mount, cap);
        }
      }
      door.add(handle);
      // The interior card is hinge-local already, so it joins the same group
      // without a second transform or a per-door animation branch.
      const card = cockpit.doorCards?.[spec.id];
      if (card) {
        door.add(card);
        card.position.set(sideSign * (0.855 - 0.91), 0, 0);
      }
      group.add(door);
      doors[spec.id] = { group: door, sign: spec.sign, openAngle: spec.openAngle };
    });
  });

  // Slimmer pillars connect exactly to the new glazing's corners: no bright
  // square ends protruding through the roof. The shared sedan keeps its rig.
  if (horizon) {
    const yAxis = new THREE.Vector3(0, 1, 0);
    const pillar = (from, to) => {
      const a = new THREE.Vector3(...from);
      const b = new THREE.Vector3(...to);
      const root = new THREE.Mesh(new RoundedBoxGeometry(0.052, a.distanceTo(b), 0.053, 2, 0.019), dark);
      root.position.copy(a).lerp(b, 0.5);
      root.quaternion.setFromUnitVectors(yAxis, b.sub(a).normalize());
      group.add(root);
    };
    for (const sign of [-1, 1]) {
      pillar([0.893 * sign, 0.962, 1.12], [0.865 * sign, 1.38, 0.60]);
      pillar([0.905 * sign, 0.96, 0.02], [0.870 * sign, 1.35, 0.02]);
      pillar([0.892 * sign, 0.965, -1.16], [0.865 * sign, 1.38, -0.91]);
    }
  } else {
    // A, B and C pillars. The roof is carried by these, not by a solid cabin.
    [-0.78, 0.78].forEach((x) => {
      const aPillar = box(0.07, 0.64, 0.07, paint, [x * 1.115, 1.17, 0.86]);
      aPillar.rotation.x = -0.55;
      group.add(aPillar);
      group.add(box(0.12, 0.52, 0.12, paint, [x * 1.135, 1.13, 0.02]));
      const cPillar = box(0.08, 0.58, 0.08, paint, [x * 1.13, 1.16, -0.99]);
      cPillar.rotation.x = 0.52;
      group.add(cPillar);
      // Window frame along the roof edge.
      group.add(box(0.035, 0.035, 1.56, trim, [x * 1.025, 1.3, -0.16]));
    });

  }

  // ------------------------------------------------------------- front / rear
  // Wheel arches and dark wells break up the slab side and read as real
  // openings around the 19-inch wheels.
  [-1, 1].forEach((side) => {
    [1.55, -1.5].forEach((z) => {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.395, 0.035, 8, 28, Math.PI), paint);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(side * 0.95, 0.34, z);
      if (horizon) {
        arch.geometry.dispose();
        group.add(horizonFender(paint, side, z > 0));
      } else group.add(arch);
      const well = new THREE.Mesh(new THREE.CircleGeometry(0.37, 28), dark);
      well.rotation.y = (side * Math.PI) / 2;
      well.position.set(side * 0.947, 0.34, z);
      group.add(well);
    });
  });
  if (!horizon) group.add(box(1.76, 0.05, 0.16, dark, [0, 0.31, -2.38]));
  const headMat = new THREE.MeshBasicMaterial({ color: '#eaf7ff', toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#c4242c', toneMapped: false });
  let headlightLamps;
  if (horizon && !legacyHorizonFront) {
    headlightLamps = buildHorizonFront(group, { paint, dark, trim, headMat });
  } else {
    headlightLamps = [];
    group.add(box(0.96, 0.2, 0.07, dark, [0, 0.67, 2.4]));
    for (let bar = 0; bar < 4; bar += 1) {
      group.add(box(0.9, 0.012, 0.02, trim, [0, 0.6 + bar * 0.045, 2.44]));
    }
    group.add(box(1.24, 0.14, 0.06, dark, [0, 0.47, 2.41]));
    group.add(box(1.74, 0.05, 0.16, dark, [0, 0.31, 2.38]));
    const badge = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 6, 20), trim);
    badge.position.set(0, 0.67, 2.445);
    group.add(badge);
    [-0.64, 0.64].forEach((x) => {
      const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.07, 0.05, 2, 0.02), headMat);
      lamp.position.set(x, 0.82, 2.405);
      group.add(lamp);
      headlightLamps.push(lamp);
      // A daytime running-light wash: small, additive and round, so it reads as a
      // lit lens rather than a white rectangle on the nose.
      group.add(lampHalo({ color: '#eaf7ff', width: 0.9, height: 0.42, opacity: 0.36, x, y: 0.82, z: 2.44 }));
    });
  }
  const reverseMat = new THREE.MeshBasicMaterial({ color: '#2b3038', toneMapped: false });
  let brakeLights;
  let reverseLamps;
  if (horizon) {
    ({ brakeLights, reverseLamps } = buildHorizonRear(group, { paint, dark, trim, tailMat, reverseMat }));
  } else {
    const tailBar = new THREE.Mesh(new RoundedBoxGeometry(1.62, 0.055, 0.045, 2, 0.015), tailMat);
    tailBar.position.set(0, 0.87, -2.405);
    group.add(tailBar);
    group.add(lampHalo({ color: '#ff2f2f', width: 1.9, height: 0.4, opacity: 0.26, y: 0.87, z: -2.44, facing: -1 }));
    brakeLights = [tailBar];
    group.add(box(1.5, 0.035, 0.12, dark, [0, BELT_Y, -2.34]));
    reverseLamps = [-0.42, 0.42].map((x) => {
      const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.08, 0.04, 2, 0.015), reverseMat);
      lamp.position.set(x, 0.76, -2.405);
      group.add(lamp);
      return lamp;
    });
  }
  [-0.52, 0.52].forEach((x) => {
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 14), trim);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(x, 0.34, -2.42);
    group.add(exhaust);
  });
  // Rear diffuser.
  if (!horizon) group.add(box(1.3, 0.08, 0.1, dark, [0, 0.34, -2.4]));

  // Boot lid: one full-width panel from the base of the backlight to the tail
  // lamp bar, closed at the beltline and raked a fraction down to the rear. A
  // sedan reads as a sedan because this panel is unbroken: the old shape put a
  // sunken lid between two 20 cm shoulders, and that is the shallow tray the
  // rear quarter showed from a chase camera.
  const bootLength = Math.abs(BOOT_FRONT_Z - BOOT_BACK_Z);
  const deckShape = new RoundedBoxGeometry(1.82, 0.06, bootLength - 0.04, horizon ? 5 : 3, horizon ? 0.028 : 0.022);
  if (horizon) horizonCrown(deckShape, 0.91, (bootLength - 0.04) * 0.5, 0.026, 0.012);
  const bootLid = new THREE.Mesh(deckShape, paint);
  bootLid.name = 'sedan-boot-lid';
  bootLid.position.set(0, DECK_Y, (BOOT_FRONT_Z + BOOT_BACK_Z) / 2);
  bootLid.rotation.x = 0.014;
  group.add(bootLid);
  // Shut line down both flanks of the lid and the chrome strip across the deck
  // edge, so the panel is a lid with a gap, not a paint seam.
  [-0.906, 0.906].forEach((x) => {
    group.add(box(0.012, 0.02, bootLength - 0.06, dark, [x, DECK_Y + 0.012, (BOOT_FRONT_Z + BOOT_BACK_Z) / 2]));
  });
  group.add(box(1.62, 0.014, 0.02, trim, [0, DECK_Y + 0.03, BOOT_FRONT_Z - 0.01]));
  if (!horizon) {
    const spoiler = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.025, 0.12, 2, 0.01), roofPaint);
    spoiler.position.set(0, DECK_Y + 0.045, BOOT_BACK_Z + 0.06);
    group.add(spoiler);
  }

  const headlight = new THREE.SpotLight('#eaf4ff', 0, 62, Math.PI / 5.2, 0.5, 1.7);
  headlight.position.set(0, 0.82, 2.34);
  headlight.target.position.set(0, 0, 24);
  group.add(headlight, headlight.target);

  // ------------------------------------------------------------------ wheels
  // Same pivot contract as the cargo van: a steering pivot per front corner and
  // a spin child per wheel, so the rim, spokes and tyre roll as one wheel.
  const wheelPivots = new Set();
  const wheels = [];
  const wheelGeometry = horizon ? horizonTyre() : new THREE.CylinderGeometry(0.34, 0.34, 0.24, 28);
  const rimGeometry = horizon ? null : new THREE.CylinderGeometry(0.225, 0.225, 0.25, 24);
  const wheelMat = material('#0b0c0f', { roughness: 0.96 });
  const rimMat = vehicleChrome({ color: '#8f99a2', roughness: 0.2, envMapIntensity: 1.4 });
  const brakes = horizon ? {
    rotor: new THREE.MeshStandardMaterial({ color: '#a9adb2', metalness: 0.71, roughness: 0.34, vertexColors: true }),
    caliper: new THREE.MeshStandardMaterial({ color: '#bb642f', metalness: 0.23, roughness: 0.37 }),
  } : null;
  [
    [0.9, 1.55, true],
    [-0.9, 1.55, true],
    [0.9, -1.5, false],
    [-0.9, -1.5, false],
  ].forEach(([x, z, front]) => {
    const steer = new THREE.Group();
    steer.name = `${config.id}-wheel-${x > 0 ? 'r' : 'l'}${front ? 'f' : 'r'}`;
    steer.position.set(x, 0.34, z);
    const spin = new THREE.Group();
    spin.name = `${steer.name}-spin`;
    steer.add(spin);
    const wheel = new THREE.Mesh(wheelGeometry, wheelMat);
    wheel.rotation.z = Math.PI / 2;
    spin.add(wheel);
    if (horizon) {
      fillHorizonAlloy(spin, Math.sign(x), rimMat);
      const { disc, cast } = buildHorizonBrakeHardware(Math.sign(x), front, brakes);
      spin.add(disc);
      // Keep the rear wheel's established carrier and local/world coordinates.
      // The stationary rear caliper mounts beside it, not on the spinning rim.
      if (front) steer.add(cast);
      else {
        cast.position.x += x;
        cast.position.y += 0.34;
        cast.position.z += z;
        group.add(cast);
        wheelPivots.add(cast);
      }
    }
    else {
      const rim = new THREE.Mesh(rimGeometry, rimMat);
      rim.rotation.z = Math.PI / 2;
      spin.add(rim);
      for (let spoke = 0; spoke < 5; spoke += 1) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.17, 0.024), rimMat);
        bar.rotation.z = Math.PI / 2;
        bar.rotation.x = (spoke / 5) * Math.PI * 2;
        spin.add(bar);
      }
    }
    if (batch) batchFixedSiblings(spin, new Set([rimMat]), null, { ownsGeometry: true });
    if (front) {
      group.add(steer);
      wheelPivots.add(steer);
      wheels.push({ steer, spin });
    } else {
      group.add(spin);
      spin.position.set(x, 0.34, z);
      wheelPivots.add(spin);
      wheels.push({ steer: null, spin });
    }
  });

  // ------------------------------------------------------------------- cabin
  group.add(cockpit.group);

  // The cockpit camera looks through this glass; keep the cowl below the eye.
  group.add(box(1.78, 0.03, horizon ? 0.174 : 0.22, dark, [0, horizon ? 0.954 : 1.01, horizon ? 1.056 : 0.96]));

  // The exterior light bar follows the same brake state as the cluster. The
  // cockpit module owns the interior lamps, so the vehicle wrapper is the one
  // place that knows both surfaces.
  const updateInstruments = (vehicle, state = {}) => {
    updateSedanInstruments(vehicle, state);
    // Wheels, dive and roll. The instrument state carries speed and brake but
    // not steering, so the sedan rolls on its own turn rate once the session
    // forwards `steer` here as well.
    updateVehicleMotion(vehicle, state.dt ?? 0, {
      speed: state.speed ?? 0,
      brake: state.brake ?? 0,
      steer: state.steer ?? 0,
      throttle: state.throttle ?? 0,
    });
    // The cluster and the exterior light bar answer the same state. With a
    // frame delta the session owns the lamp ramp (so it keeps running outside
    // the driver seat); a direct call with no delta answers immediately.
    if (!(Number(state.dt) > 0)) {
      updateVehicleLighting(vehicle, {
        dt: 0,
        brake: state.brake ?? 0,
        speed: state.speed ?? 0,
        ...(state.lighting || {}),
      });
    }
    return true;
  };

  group.userData.body = bonnet;
  group.userData.driverSeat = config.driverSeat;
  group.userData.seats = config.seats;
  group.userData.vehicleId = config.id;
  group.userData.vehicleConfig = config;
  group.userData.paint = paint;
  group.userData.chrome = trim;
  group.userData.rimMaterial = rimMat;
  group.userData.dashboard = cockpit.dashboard;
  group.userData.controls = cockpit.controls;
  group.userData.instruments = cockpit.instruments;
  group.userData.updateInstruments = updateInstruments;
  group.userData.cockpitHands = cockpit.cockpitHands;
  group.userData.wheelGrips = cockpit.wheelGrips;
  group.userData.pedalContacts = cockpit.pedalContacts;
  group.userData.lights = { headlight, headlightLamps, brakeLights, brakeMaterial: tailMat, reverseLamps, reverseMaterial: reverseMat };
  // The GT sits 1.88 m wide and 4.86 m long with its lamps at 0.82 m.
  attachVehicleLighting(group, { width: 1.88, length: 4.86, lampY: 0.82, brakeRest: '#c4242c', brakeLit: '#ff5a4f' });
  group.userData.seatCushions = cockpit.group.userData.seatCushions;
  group.userData.seatCount = config.seats.length;
  group.userData.doorCount = 4;
  group.userData.doors = doors;
  // The shell gets its own group so the body can pitch and roll over wheels
  // that stay on the road. Every userData handle survives the re-parent.
  const bodyGroup = new THREE.Group();
  bodyGroup.name = `${config.id}-shell`;
  for (const child of [...group.children]) {
    if (!wheelPivots.has(child)) bodyGroup.add(child);
  }
  if (batch) batchFixedSiblings(bodyGroup, new Set([paint, dark, trim, interior]), bonnet);
  group.add(bodyGroup);
  group.userData.motionRig = {
    wheels,
    body: bodyGroup,
    wheelRadius: config.dimensions?.wheelRadius ?? 0.34,
    wheelbase: config.dimensions?.wheelbase ?? 3.05,
    track: (config.dimensions?.width ?? 1.88) - 0.24,
  };
  return group;
}
