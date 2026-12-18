import {
  BoxGeometry, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D,
} from 'three';
import { CREW_CONVOY_ROUTES, crewConvoyCourseAt, crewConvoyCue } from '../story/crew-convoy.js';

const CARS = Object.freeze([
  { name: 'Tariq', offset: 9, lane: .5, width: 1.78, length: 4.25, roof: .55, paint: '#e55f36' },
  { name: 'Dante', offset: 16, lane: -.5, width: 1.71, length: 4, roof: .52, paint: '#648ff5' },
  { name: 'Ray', offset: -8, lane: .5, width: 1.86, length: 4.4, roof: .64, paint: '#dfb44d' },
  { name: 'Vault', offset: 23, lane: -.5, width: 1.9, length: 4.6, roof: .75, paint: '#7b5679' },
]);
const CAR_COUNT = CARS.length;


/** Cosmetic stunt-film cars and solid checkpoint lights. They have no physics,
 * never modify traffic, and use at most three instanced draws on Mobile Low. */
export function mountCrewConvoy(root, { mobile = false } = {}) {
  if (!root?.isObject3D) return null;
  const group = new Group();
  group.name = 'crew-convoy-fictional-course';
  const transform = new Object3D();
  const color = new Color();
  const cuboid = new BoxGeometry(1, 1, 1);
  const cylinder = new CylinderGeometry(.31, .31, .20, mobile ? 8 : 12);
  const bodyMat = new MeshStandardMaterial({ color: '#ffffff', roughness: .71 });
  const beaconMat = new MeshBasicMaterial({ color: '#ffffff' });
  const batch = (name, geometry, material, total) => {
    const mesh = new InstancedMesh(geometry, material, total);
    mesh.name = name;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    // Moving instances don't keep a stale culling sphere from the first frame.
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const bodies = batch('crew-convoy-bodies', cuboid, bodyMat, CAR_COUNT * 3 + 2);
  const tires = batch('crew-convoy-wheels', cylinder, bodyMat, CAR_COUNT * 4);
  const glow = batch('crew-convoy-lamps', cuboid, beaconMat, CAR_COUNT * 4 + 4);
  let disposed = false;
  let passTime = 0;
  let lastHighlight = null;
  root.add(group);

  function place(mesh, position, size, rotation, shade) {
    const slot = mesh.count++;
    transform.position.set(...position);
    transform.scale.set(...size);
    transform.rotation.set(...rotation);
    transform.updateMatrix();
    mesh.setMatrixAt(slot, transform.matrix);
    mesh.setColorAt(slot, color.set(shade));
  }
  function update(run, player, dt) {
    if (disposed) return;
    const cue = crewConvoyCue(run);
    const visible = Boolean(cue && Number.isFinite(player?.x) && Number.isFinite(player?.z) &&
      Math.abs(player.z - cue.z) <= 205);
    group.visible = visible;
    if (!visible) return;
    const { gates } = CREW_CONVOY_ROUTES[run.routeId];
    if (run.status === 'approach') {
      passTime = 0;
      lastHighlight = null;
    }
    if (run.event?.type === 'highlight' && run.event !== lastHighlight) {
      lastHighlight = run.event;
      passTime = .95;
    }
    if (Number.isFinite(dt)) passTime = Math.max(0, passTime - Math.max(0, Math.min(.1, dt)));
    bodies.count = tires.count = glow.count = 0;
    const floor = .09;
    const tint = cue.showcase ? '#c997ff' : '#ffb969';
    // Side-mounted distance cues, not a banner across the windshield.
    for (const side of [-1, 1]) {
      const x = cue.x + side * (cue.halfWidth + .36);
      place(bodies, [x, floor + .24, cue.z], [.26, .48, .26], [0, 0, 0], '#353138');
      place(glow, [x, floor + .63, cue.z], [.12, .72, .15], [0, 0, 0], tint);
      place(glow, [x, floor + .99, cue.z], [.25, .08, .21], [0, 0, 0], tint);
    }
    const final = gates.at(-1).z;
    if (player.z > gates[0].z - 42) for (const car of CARS) {
      // The highlight passes a clearly dressed rival film rig, not road traffic.
      const passing = car.name === 'Vault' && Boolean(lastHighlight);
      const offset = passing ? -12 + 5 * (passTime / .95) : car.offset;
      const anchored = car.name === 'Vault' && cue.showcase && Number.isFinite(run.intercept?.z);
      const z = anchored ? run.intercept.z : player.z + offset;
      if (z >= final + 30) continue;
      const { x, heading } = crewConvoyCourseAt(gates, z);
      const side = anchored || passing ? 2.55 : car.lane;
      const sin = Math.sin(heading);
      const cos = Math.cos(heading);
      const part = (mesh, localX, y, localZ, size, shade, roll = 0) =>
        place(mesh, [x + (side + localX) * cos + localZ * sin, floor + y, z + localZ * cos - localX * sin],
          size, [0, heading, roll], shade);
      part(bodies, 0, .49, 0, [car.width, .48, car.length], car.paint);
      part(bodies, 0, .92, -.23, [car.width * .82, car.roof, car.length * .53], '#253446');
      part(bodies, 0, 1.19, -.31, [car.width * .79, .08, car.length * .44], car.paint);
      for (const sign of [-1, 1]) {
        const outer = sign * car.width * .43;
        part(glow, outer, .54, car.length * .49, [.23, .095, .04], '#fff1ce');
        part(glow, outer, .51, -car.length * .50, [.25, .094, .04], '#fa464b');
        for (const axle of [-1, 1])
          part(tires, sign * .5 * car.width, .27, axle * car.length * .3, [1, 1, 1], '#211e25', Math.PI / 2);
      }
    }
    for (const mesh of [bodies, tires, glow]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    for (const mesh of [bodies, tires, glow]) mesh.dispose();
    cuboid.dispose();
    cylinder.dispose();
    bodyMat.dispose();
    beaconMat.dispose();
  }
  return { group, update, dispose };
}
