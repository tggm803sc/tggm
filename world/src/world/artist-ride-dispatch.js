import { passengerRequest } from './transport-ai.js';
import { stopById } from './transport-data.js';
import { isVenueOpen, venueById, venueHoursLabel } from './venues.js';

const MERIDIAN_APPROACHES = new Set(['scene-neighborhood', 'scene-apartments', 'scene-corridor']);

/**
 * A route card, not a booking or a new dispatch state. The caller supplies the
 * current Bookings view, because its resolver already handles midnight rollover.
 * Regional and indoor positions are not expressed in Meridian street coordinates.
 */
export function artistRideDispatch({ bookings, sceneId, here, day, hour, cash } = {}) {
  const gig = bookings?.activeId
    ? bookings.groups?.find((group) => group.offer?.id === bookings.activeId && group.offer.status === 'accepted')?.offer
    : null;
  const booking = gig || (bookings?.studio?.status === 'booked' ? bookings.studio : null);
  const venue = booking && venueById(booking.venueId);
  const destination = venue && stopById(venue.id);
  if (!destination) return null;
  const onStreet = sceneId === 'scene-district';
  const from = onStreet && here ? stopById(here.id) : null;
  const estimate = from && from.id !== destination.id
    ? passengerRequest({ fromId: from.id, toId: destination.id, classId: 'city-taxi', day, hour })
    : null;
  return {
    title: booking.title,
    venue: destination.name,
    hours: venueHoursLabel(venue),
    doorsOpen: isVenueOpen(venue, hour),
    from: from?.name ?? null,
    sameStop: from?.id === destination.id,
    route: onStreet
      ? { marker: `venue:${destination.id}`, label: `Route to ${destination.name}` }
      : MERIDIAN_APPROACHES.has(sceneId)
        ? { marker: 'journey:meridian', label: 'Route to Meridian' }
        : null,
    onStreet,
    estimate: estimate?.ok
      ? { fare: estimate.fare, pickupMinutes: estimate.eta, tripMinutes: estimate.minutes, affordable: Number(cash || 0) >= estimate.fare }
      : null,
  };
}
