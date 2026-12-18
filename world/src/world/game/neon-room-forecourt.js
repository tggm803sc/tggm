import * as THREE from 'three';
import { animateAvatar, box, makeAvatar, material } from './meshes.js';
import { createCrowd } from './crowd-figures.js';
import { batchStaticScene } from './static-batch.js';
import { isVenueOpen, venueById } from '../venues.js';

export const NEON_ROOM_ID = 'neon-room';
const venue = venueById(NEON_ROOM_ID);
// These offsets follow the actual south face, on the 8th Street pavement.
// Keep the delivery and idle queue east of the existing door and bookings.
export const NEON_FRONTAGE = Object.freeze({
  cartX: venue.entrance.x + 7,
  curbZ: venue.entrance.z + 2.8,
  doorZ: venue.entrance.z - 2.5,
  queue: Object.freeze([5, 6.2, 7.4, 8.6].map(dx => Object.freeze({
    x: venue.entrance.x + dx, z: venue.entrance.z - 1.2, heading: -Math.PI / 2,
  }))),
});

export function neonForecourtMode(hour, booked = false) {
  if (!Number.isFinite(hour)) return 'quiet';
  const h = ((hour % 24) + 24) % 24;
  if (isVenueOpen(venue, h)) return booked ? 'booking' : 'queue';
  return h >= 8 && h < 16 ? 'delivery' : 'quiet';
}

export function neonDeliveryPose(seconds, reducedMotion = false) {
  const { cartX, curbZ, doorZ } = NEON_FRONTAGE;
  const cycle = Number.isFinite(seconds) ? ((seconds % 24) + 24) % 24 : 0;
  const returning = cycle >= 9 && cycle < 16;
  const arriving = cycle < 7;
  const delivered = reducedMotion || (cycle >= 7 && cycle < 22);
  const ratio = reducedMotion ? 1 : arriving ? cycle / 7 : returning ? (16 - cycle) / 7 : cycle < 9 ? 1 : 0;
  const heading = cycle >= 9 && !reducedMotion ? 0 : Math.PI;
  return {
    x: cartX,
    z: THREE.MathUtils.lerp(curbZ, doorZ, ratio),
    heading,
    speed: !reducedMotion && (arriving || returning) ? Math.abs(curbZ - doorZ) / 7 : 0,
    delivered,
  };
}

export function buildNeonRoomForecourt(root, { mobile = false } = {}) {
  const layer = new THREE.Group();
  layer.name = 'neon-room-forecourt-life';
  root.add(layer);

  const delivery = new THREE.Group();
  const line = new THREE.Group();
  delivery.name = 'neon-room-day-delivery';
  line.name = 'neon-room-night-queue';
  layer.add(delivery, line);

  const loader = makeAvatar({ outfit: 'workwear' }, { simple: true, scale: 0.97 });
  loader.name = 'neon-room-delivery-worker';
  const trolley = new THREE.Group();
  trolley.name = 'neon-room-delivery-trolley';
  const frame = material('#45504b');
  const tire = material('#1a1b1a');
  trolley.add(box(0.6, 0.1, 0.72, frame, [0, 0.2, 0]));
  trolley.add(box(0.55, 0.85, 0.06, frame, [0, 0.56, -0.35]));
  for (const x of [-0.29, 0.29]) {
    for (const z of [-0.25, 0.25]) trolley.add(box(0.13, 0.24, 0.19, tire, [x, 0.12, z]));
  }
  batchStaticScene(trolley);
  const cases = () => {
    const group = new THREE.Group();
    const cardboard = material('#9b7149');
    const tape = material('#dbbd8f');
    group.add(box(0.53, 0.34, 0.53, cardboard, [0, 0.17, 0]));
    group.add(box(0.4, 0.24, 0.38, cardboard, [0.035, 0.46, -0.035]));
    group.add(box(0.08, 0.01, 0.38, tape, [0.035, 0.585, -0.035]));
    batchStaticScene(group);
    return group;
  };
  const loaded = cases();
  loaded.name = 'neon-room-delivery-on-cart';
  loaded.position.y = 0.25;
  trolley.add(loaded);
  const unloaded = cases();
  unloaded.name = 'neon-room-delivery-at-door';
  unloaded.position.set(NEON_FRONTAGE.cartX + 0.72, 0, NEON_FRONTAGE.doorZ);
  delivery.add(loader, trolley, unloaded);

  const queue = NEON_FRONTAGE.queue.slice(0, mobile ? 3 : 4);
  const crowd = createCrowd({ count: queue.length, seed: 81, coats: ['#364558', '#824855', '#655342', '#3c5560'] });
  queue.forEach((person, index) => crowd.place(index, person));
  crowd.setVisible(queue.length);
  crowd.flush();
  crowd.addTo(line);

  let mode = 'quiet';
  delivery.visible = false;
  line.visible = false;
  let renderedDelivery = null;
  function update({ hour, time = 0, reducedMotion = false, booked = false }) {
    mode = neonForecourtMode(hour, booked);
    delivery.visible = mode === 'delivery';
    line.visible = mode === 'queue';
    if (!delivery.visible) { renderedDelivery = null; return; }
    const pose = neonDeliveryPose(time, reducedMotion);
    trolley.position.set(pose.x, 0, pose.z);
    trolley.rotation.y = pose.heading;
    loader.position.set(pose.x, 0, pose.z - Math.cos(pose.heading) * 0.62);
    loader.rotation.y = pose.heading;
    animateAvatar(loader, { speed: pose.speed, time });
    loaded.visible = !pose.delivered;
    unloaded.visible = pose.delivered;
    renderedDelivery = { x: trolley.position.x, z: trolley.position.z, loaded: loaded.visible, unloaded: unloaded.visible };
  }
  return {
    update,
    snapshot: () => ({ mode, delivery: renderedDelivery, queueCount: line.visible ? queue.length : 0 }),
  };
}
