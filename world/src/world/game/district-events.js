/**
 * Street dressing for tonight's bookings.
 *
 * Kept free of three.js so the placement maths can be tested directly: a
 * booking becomes a marquee above the door, a queue along that facade and one
 * practical light. Venues that already build their own door furniture are
 * excluded — stacking a second queue on The Crown made it read as a bug.
 */
export const SELF_DRESSED_VENUES = ['the-crown'];

export const QUEUE_LENGTH = 10;
export const QUEUE_STEP = 0.95;
export const QUEUE_OFFSET = 2.3;

export function planEventDressing(events = []) {
  return (events || [])
    .filter((event) => event?.entrance && !SELF_DRESSED_VENUES.includes(event.venueId))
    .map((event) => {
      const { x: ex, z: ez } = event.entrance;
      const onXFace = Math.abs(ex) >= Math.abs(ez);
      const outward = onXFace ? -Math.sign(ex || 1) : -1;
      const queue = Array.from({ length: QUEUE_LENGTH }, (_, index) => {
        const along = (index - (QUEUE_LENGTH - 1) / 2) * QUEUE_STEP;
        const x = ex + (onXFace ? outward * QUEUE_OFFSET : along);
        const z = ez + (onXFace ? along : outward * QUEUE_OFFSET);
        return { x, z, heading: Math.atan2(ex - x, ez - z) };
      });
      return {
        venueId: event.venueId,
        venueName: event.venueName,
        label: event.label,
        onXFace,
        outward,
        queue,
        sign: {
          x: ex + (onXFace ? outward * 0.4 : 0),
          y: 6.2,
          z: ez + (onXFace ? 0 : outward * 0.4),
          rotationY: onXFace ? (outward > 0 ? Math.PI / 2 : -Math.PI / 2) : outward > 0 ? 0 : Math.PI,
        },
        light: {
          x: ex + (onXFace ? outward * 3 : 0),
          y: 4.2,
          z: ez + (onXFace ? 0 : outward * 3),
        },
      };
    });
}

/** One string that changes only when the street should change. */
export function eventSignature(events = []) {
  return planEventDressing(events)
    .map((entry) => `${entry.venueId}|${entry.label}`)
    .join(';');
}

/** Bookable venue frontages that get an authored cast walking them. */
export const CAST_VENUES = ['neon-room', 'the-vault', 'the-crown', 'meridian-festival'];

/** One walking beat per venue, offset off the door and along the facade. */
export function castSpots(venues = [], venueIds = CAST_VENUES) {
  const byId = new Map((venues || []).map((venue) => [venue.id, venue]));
  return venueIds
    .map((id) => byId.get(id))
    .filter((venue) => venue?.entrance)
    .map((venue) => {
      const { x, z } = venue.entrance;
      const onXFace = Math.abs(x) >= Math.abs(z);
      const outward = onXFace ? -Math.sign(x || 1) : -1;
      return {
        venueId: venue.id,
        x: x + (onXFace ? outward * 3.6 : 0),
        z: z + (onXFace ? 0 : outward * 3.6),
        dirX: onXFace ? 0 : 1,
        dirZ: onXFace ? 1 : 0,
      };
    });
}
