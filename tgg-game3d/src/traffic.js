import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BLOCKS, HALF, ROAD_LINES } from './city.js';
import { signalState } from './signals.js';
import { createSeededRandom } from './random.js';
import { isTrafficSignalLit, resolveTurnSignalSide } from './traffic-signals.js';

// Cars keep to the right of the centreline and turn at junctions.
const LANE = 4.3;
const CAR_COUNT = 16;
const PED_COUNT = 60;
const PED_INSET = 3.2;
const SIDEWALK_HALF = 30 - PED_INSET;

const CAR_COLORS = [
  0xe6ecf5, 0x54657a, 0xb02a3e, 0x3f6f96, 0xc9a95f, 0x62705f, 0x8b96a5, 0xd21b31,
];

const PED_COLORS = [
  0xe8edf4, 0x2b3746, 0xc7ff00, 0xffd700, 0xff3048, 0x93a2b4, 0x37424f,
];

function nearestRoad(value) {
  let best = ROAD_LINES[0];
  for (const line of ROAD_LINES) {
    if (Math.abs(line - value) < Math.abs(best - value)) best = line;
  }
  return best;
}

function nextCrossing(s, dir) {
  let bestGap = null;
  for (const line of ROAD_LINES) {
    const gap = (line - s) * dir;
    if (gap > 0 && (bestGap === null || gap < bestGap)) bestGap = gap;
  }
  return bestGap === null ? s : s + dir * bestGap;
}

function makeDummy() {
  return new THREE.Object3D();
}

function makeIndicatorGeometry(side) {
  const pieces = [];
  for (const z of [2.14, -2.14]) {
    const lens = new THREE.PlaneGeometry(0.13, 0.095);
    lens.translate(side * 0.82, 0.78, z);
    if (z < 0) lens.rotateY(Math.PI);
    pieces.push(lens);
  }
  const geometry = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return geometry;
}

export class Traffic {
  constructor(seed = 861307) {
    this.random = createSeededRandom(seed);
    this.group = new THREE.Group();
    this.group.name = 'traffic';
    this.cars = [];
    this.peds = [];
    this.positions = [];
    this.dummy = makeDummy();
    this.pedDummy = makeDummy();
    this.hit = false;
    this.buildCars();
    this.buildPeds();
  }

  buildCars() {
    const bodyGeometry = new THREE.BoxGeometry(1.94, 0.6, 4.24);
    bodyGeometry.translate(0, 0.68, 0);

    const cabinGeometry = new THREE.BoxGeometry(1.66, 0.5, 1.76);
    cabinGeometry.translate(0, 1.16, -0.16);

    const headGeometry = new THREE.PlaneGeometry(1.5, 0.16);
    headGeometry.translate(0, 0.76, 2.13);

    const tailGeometry = new THREE.PlaneGeometry(1.62, 0.14);
    tailGeometry.rotateY(Math.PI);
    tailGeometry.translate(0, 0.77, -2.13);

    // Four wheels merged into one geometry, so a whole car is 5 instanced draws.
    const wheelTemplate = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 10);
    wheelTemplate.rotateZ(Math.PI / 2);
    const wheelGeometries = [];
    for (const [wheelX, wheelZ] of [
      [-0.95, 1.38],
      [0.95, 1.38],
      [-0.95, -1.4],
      [0.95, -1.4],
    ]) {
      const wheel = wheelTemplate.clone();
      wheel.translate(wheelX, 0.36, wheelZ);
      wheelGeometries.push(wheel);
    }
    const wheelsGeometry = mergeGeometries(wheelGeometries);

    this.carBody = new THREE.InstancedMesh(
      bodyGeometry,
      new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.55 }),
      CAR_COUNT,
    );
    this.carCabin = new THREE.InstancedMesh(
      cabinGeometry,
      new THREE.MeshStandardMaterial({ color: 0x0a121a, roughness: 0.16, metalness: 0.9 }),
      CAR_COUNT,
    );
    this.carHead = new THREE.InstancedMesh(
      headGeometry,
      new THREE.MeshBasicMaterial({ color: 0xfff3d2, transparent: true, opacity: 1, depthWrite: false, toneMapped: false }),
      CAR_COUNT,
    );
    this.carTail = new THREE.InstancedMesh(
      tailGeometry,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, toneMapped: false }),
      CAR_COUNT,
    );
    this.carWheels = new THREE.InstancedMesh(
      wheelsGeometry,
      new THREE.MeshStandardMaterial({ color: 0x080a0d, roughness: 0.95, metalness: 0.1 }),
      CAR_COUNT,
    );
    const indicatorMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    this.carSignalLeft = new THREE.InstancedMesh(makeIndicatorGeometry(-1), indicatorMaterial, CAR_COUNT);
    this.carSignalRight = new THREE.InstancedMesh(makeIndicatorGeometry(1), indicatorMaterial.clone(), CAR_COUNT);
    this.signalLitColor = new THREE.Color(0xffa52b);
    this.signalOffColor = new THREE.Color(0x35200c);

    const color = new THREE.Color();
    this.tailLightColor = new THREE.Color();
    this.brakeLightColor = new THREE.Color(0xff3048);
    for (let i = 0; i < CAR_COUNT; i += 1) {
      this.carTail.setColorAt(i, this.tailLightColor.setHex(0x68121f));
      const axis = this.random() < 0.5 ? 'x' : 'z';
      const dir = this.random() < 0.5 ? 1 : -1;
      const road = ROAD_LINES[Math.floor(this.random() * ROAD_LINES.length)];
      const lane = axis === 'z' ? road - dir * LANE : road + dir * LANE;

      // Keep the spawn junction clear so the run never starts in a collision.
      let s = -HALF + 30 + this.random() * (HALF * 2 - 60);
      for (let guard = 0; guard < 12; guard += 1) {
        const x = axis === 'z' ? lane : s;
        const z = axis === 'z' ? s : lane;
        if (Math.hypot(x - 39, z - 39) > 34) break;
        s = -HALF + 30 + this.random() * (HALF * 2 - 60);
      }

      const base = 8.5 + this.random() * 5;
      this.cars.push({ axis, dir, lane, s, speed: base * 0.7, base, turnReady: true, turnPlan: null, signalSide: 0, signalStart: 0, brakeGlow: 0 });
      color.setHex(CAR_COLORS[i % CAR_COLORS.length]);
      this.carBody.setColorAt(i, color);
    }
    if (this.carBody.instanceColor) this.carBody.instanceColor.needsUpdate = true;

    this.group.add(
      this.carBody,
      this.carCabin,
      this.carHead,
      this.carTail,
      this.carWheels,
      this.carSignalLeft,
      this.carSignalRight,
    );
  }

  setNightFactor(value = 1) {
    const night = THREE.MathUtils.clamp(Number(value) || 0, 0, 1);
    this.carHead.material.opacity = 0.04 + night * 0.96;
    this.carTail.material.opacity = 0.48 + night * 0.52;
    return night;
  }

  buildPeds() {
    const bodyGeometry = new THREE.CapsuleGeometry(0.27, 0.82, 3, 8);
    bodyGeometry.translate(0, 0.86, 0);

    const headGeometry = new THREE.SphereGeometry(0.19, 10, 8);
    headGeometry.translate(0, 1.58, 0);

    this.pedBody = new THREE.InstancedMesh(
      bodyGeometry,
      new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0.04 }),
      PED_COUNT,
    );
    this.pedHead = new THREE.InstancedMesh(
      headGeometry,
      new THREE.MeshStandardMaterial({ color: 0xe8bf9a, roughness: 0.8 }),
      PED_COUNT,
    );

    const color = new THREE.Color();
    for (let i = 0; i < PED_COUNT; i += 1) {
      this.peds.push({
        block: BLOCKS[Math.floor(this.random() * BLOCKS.length)],
        p: this.random() * 4,
        speed: 1.1 + this.random() * 0.9,
        dir: this.random() < 0.5 ? 1 : -1,
        phase: this.random() * Math.PI * 2,
      });
      color.setHex(PED_COLORS[i % PED_COLORS.length]);
      this.pedBody.setColorAt(i, color);
    }
    if (this.pedBody.instanceColor) this.pedBody.instanceColor.needsUpdate = true;

    this.group.add(this.pedBody, this.pedHead);
  }

  update(dt, player, time) {
    let hit = false;

    for (let i = 0; i < this.cars.length; i += 1) {
      const car = this.cars[i];
      let x = car.axis === 'z' ? car.lane : car.s;
      let z = car.axis === 'z' ? car.s : car.lane;

      // Yield to the player ahead instead of driving through them.
      const aheadX = car.axis === 'z' ? 0 : car.dir;
      const aheadZ = car.axis === 'z' ? car.dir : 0;
      const toPlayerX = player.x - x;
      const toPlayerZ = player.z - z;
      const forwardDistance = toPlayerX * aheadX + toPlayerZ * aheadZ;
      const lateral = Math.abs(toPlayerX * aheadZ - toPlayerZ * aheadX);
      const yielding = forwardDistance > 0 && forwardDistance < 14 && lateral < 3.7;

      // Signals only let one axis through at a time; cars queue behind the stop line.
      const onGreen = signalState(time, car.axis) === 'green';
      const toStopLine = (nextCrossing(car.s, car.dir) - car.s) * car.dir - 5;
      const redAhead = !onGreen && toStopLine > -1 && toStopLine < 18;

      let queued = false;
      for (let j = 0; j < this.cars.length; j += 1) {
        if (j === i) continue;
        const other = this.cars[j];
        if (other.axis !== car.axis || Math.abs(other.lane - car.lane) > 1.6) continue;
        const gap = (other.s - car.s) * car.dir;
        if (gap > 0 && gap < 9) {
          queued = true;
          break;
        }
      }

      const stopping = yielding || redAhead || queued;
      const targetSpeed = stopping ? 0 : car.base;
      car.speed += (targetSpeed - car.speed) * Math.min(1, dt * (stopping ? 8 : 2.2));

      const previousS = car.s;
      car.s += car.dir * car.speed * dt;

      if (car.s > HALF - 10) car.s = -HALF + 10;
      if (car.s < -HALF + 10) car.s = HALF - 10;

      const distanceToCrossing = (nextCrossing(previousS, car.dir) - previousS) * car.dir;
      if (car.turnReady && car.turnPlan === null && distanceToCrossing >= 0 && distanceToCrossing < 14) {
        if (this.random() < 0.4) {
          const nextAxis = car.axis === 'x' ? 'z' : 'x';
          const nextDir = this.random() < 0.5 ? 1 : -1;
          car.turnPlan = { axis: nextAxis, direction: nextDir };
          car.signalSide = resolveTurnSignalSide(car.axis, car.dir, nextAxis, nextDir);
          car.signalStart = time;
        } else {
          car.turnPlan = { axis: car.axis, direction: car.dir };
          car.signalSide = 0;
        }
      }

      const crossing = nearestRoad(previousS);
      if (car.turnReady && Math.abs(previousS - crossing) < 2) {
        car.turnReady = false;
        if (car.turnPlan && car.turnPlan.axis !== car.axis) {
          const oldLane = car.lane;
          car.axis = car.turnPlan.axis;
          car.dir = car.turnPlan.direction;
          car.s = oldLane;
          car.lane = car.axis === 'z' ? crossing - car.dir * LANE : crossing + car.dir * LANE;
          car.speed *= 0.55;
        }
        car.turnPlan = null;
        car.signalSide = 0;
      } else if (Math.abs(previousS - nearestRoad(previousS)) > 9) {
        car.turnReady = true;
        car.turnPlan = null;
        car.signalSide = 0;
      }

      x = car.axis === 'z' ? car.lane : car.s;
      z = car.axis === 'z' ? car.s : car.lane;

      let heading = 0;
      if (car.axis === 'z') heading = car.dir > 0 ? 0 : Math.PI;
      else heading = car.dir > 0 ? Math.PI / 2 : -Math.PI / 2;

      const dummy = this.dummy;
      dummy.position.set(x, 0, z);
      dummy.rotation.y = heading;
      dummy.updateMatrix();
      this.carBody.setMatrixAt(i, dummy.matrix);
      this.carCabin.setMatrixAt(i, dummy.matrix);
      this.carHead.setMatrixAt(i, dummy.matrix);
      this.carTail.setMatrixAt(i, dummy.matrix);
      car.brakeGlow += ((stopping ? 1 : 0) - car.brakeGlow) * Math.min(1, dt * 8);
      this.tailLightColor.setHex(0x68121f).lerp(this.brakeLightColor, car.brakeGlow);
      this.carTail.setColorAt(i, this.tailLightColor);
      this.carWheels.setMatrixAt(i, dummy.matrix);
      const signalElapsed = Math.max(0, time - car.signalStart);
      const signalLit = car.signalSide !== 0 && isTrafficSignalLit(signalElapsed);
      this.carSignalLeft.setMatrixAt(i, dummy.matrix);
      this.carSignalRight.setMatrixAt(i, dummy.matrix);
      this.carSignalLeft.setColorAt(i, car.signalSide < 0 && signalLit ? this.signalLitColor : this.signalOffColor);
      this.carSignalRight.setColorAt(i, car.signalSide > 0 && signalLit ? this.signalLitColor : this.signalOffColor);

      this.positions[i] = { x, z };

      if (!hit) {
        const dx = player.x - x;
        const dz = player.z - z;
        if (dx * dx + dz * dz < 13.7) hit = true;
      }
    }

    this.carBody.instanceMatrix.needsUpdate = true;
    this.carCabin.instanceMatrix.needsUpdate = true;
    this.carHead.instanceMatrix.needsUpdate = true;
    this.carTail.instanceMatrix.needsUpdate = true;
    if (this.carTail.instanceColor) this.carTail.instanceColor.needsUpdate = true;
    this.carWheels.instanceMatrix.needsUpdate = true;
    this.carSignalLeft.instanceMatrix.needsUpdate = true;
    this.carSignalRight.instanceMatrix.needsUpdate = true;
    if (this.carSignalLeft.instanceColor) this.carSignalLeft.instanceColor.needsUpdate = true;
    if (this.carSignalRight.instanceColor) this.carSignalRight.instanceColor.needsUpdate = true;

    for (let i = 0; i < this.peds.length; i += 1) {
      const ped = this.peds[i];
      ped.p = (ped.p + (ped.dir * ped.speed * dt) / (SIDEWALK_HALF * 2) + 4) % 4;
      const side = Math.floor(ped.p);
      const along = -SIDEWALK_HALF + (ped.p - side) * SIDEWALK_HALF * 2;
      const block = ped.block;

      let x = block.x;
      let z = block.z;
      let heading = 0;
      if (side === 0) {
        x += along;
        z -= SIDEWALK_HALF;
        heading = ped.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else if (side === 1) {
        x += SIDEWALK_HALF;
        z += along;
        heading = ped.dir > 0 ? 0 : Math.PI;
      } else if (side === 2) {
        x -= along;
        z += SIDEWALK_HALF;
        heading = ped.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      } else {
        x -= SIDEWALK_HALF;
        z -= along;
        heading = ped.dir > 0 ? Math.PI : 0;
      }

      const dummy = this.pedDummy;
      // Sidewalk slabs are raised 0.5, so pedestrians stand on the curb, not in it.
      dummy.position.set(x, 0.5 + Math.abs(Math.sin(time * 5 + ped.phase)) * 0.06, z);
      dummy.rotation.y = heading;
      dummy.updateMatrix();
      this.pedBody.setMatrixAt(i, dummy.matrix);
      this.pedHead.setMatrixAt(i, dummy.matrix);
    }

    this.pedBody.instanceMatrix.needsUpdate = true;
    this.pedHead.instanceMatrix.needsUpdate = true;

    this.hit = hit;
    return hit;
  }
}
