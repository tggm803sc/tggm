/**
 * Durable local VenueOS workspace.
 *
 * One JSON document holds every venue record. Mutations run inside a
 * transaction that is rolled back in memory when the storage write fails, so a
 * reload never observes a change that was not persisted.
 */
import {
  EngineeringContractError,
  clonePlain,
  isPlainObject,
  toIso,
} from '../engineering/contracts.js';
import {
  VENUEOS_BOOKING_FORMAT,
  VENUEOS_DEFAULT_HOLD_MS,
  VENUEOS_EVENT_FORMAT,
  VENUEOS_EVENT_STATUSES,
  VENUEOS_SPACE_FORMAT,
  VENUEOS_STORAGE_KEY,
  VENUEOS_VENUE_FORMAT,
  VENUEOS_WORKSPACE_FORMAT,
  VENUEOS_WORKSPACE_VERSION,
  assertBooking,
  assertEvent,
  assertSpace,
  assertVenue,
  createBookingRecord,
  createEventRecord,
  createSpaceRecord,
  createVenueRecord,
  overlaps,
  sameContent,
} from './contracts.js';

const VENUE_FIELDS = ['name', 'timezone', 'address', 'status'];
const SPACE_FIELDS = ['venueId', 'name', 'kind', 'capacity', 'status'];
const EVENT_FIELDS = ['venueId', 'spaceId', 'title', 'startsAt', 'endsAt', 'capacity'];
const BOOKING_FIELDS = ['eventId', 'seats', 'holderRef', 'expiresAt'];

function emptyState() {
  return {
    format: VENUEOS_WORKSPACE_FORMAT,
    version: VENUEOS_WORKSPACE_VERSION,
    revision: 0,
    updatedAt: null,
    venues: [],
    spaces: [],
    events: [],
    bookings: [],
  };
}

function assertRecord(record, format) {
  if (!isPlainObject(record) || record.format !== format) {
    throw new EngineeringContractError('invalid_venueos_workspace', `A stored ${format} record is malformed.`);
  }
}

function activeStatuses() {
  return ['held', 'confirmed'];
}

export class VenueOSStore {
  constructor({
    storage = null,
    key = VENUEOS_STORAGE_KEY,
    now = Date.now,
  } = {}) {
    this.storage = storage;
    this.key = key;
    this.now = now;
    this.state = emptyState();
    this.loadError = null;
    this.load();
  }

  load() {
    this.state = emptyState();
    this.loadError = null;
    if (!this.storage) {
      this.loadError = { code: 'venueos_storage_unavailable', message: 'VenueOS storage is unavailable.' };
      return this.state;
    }
    let raw;
    try {
      raw = this.storage.getItem(this.key);
    } catch (error) {
      this.loadError = { code: 'venueos_storage_unavailable', message: error.message };
      return this.state;
    }
    if (!raw) return this.state;
    try {
      const document = JSON.parse(raw);
      if (document?.format !== VENUEOS_WORKSPACE_FORMAT) {
        throw new EngineeringContractError('invalid_venueos_workspace', 'Stored VenueOS workspace has an unknown format.');
      }
      if (Number(document.version) > VENUEOS_WORKSPACE_VERSION) {
        throw new EngineeringContractError(
          'unsupported_venueos_workspace',
          `Stored VenueOS version ${document.version} is newer than ${VENUEOS_WORKSPACE_VERSION}.`,
        );
      }
      for (const field of ['venues', 'spaces', 'events', 'bookings']) {
        if (!Array.isArray(document[field])) {
          throw new EngineeringContractError('invalid_venueos_workspace', `Stored VenueOS workspace has no ${field} array.`);
        }
      }
      document.venues.forEach((record) => {
        assertRecord(record, VENUEOS_VENUE_FORMAT);
        assertVenue(record);
      });
      document.spaces.forEach((record) => {
        assertRecord(record, VENUEOS_SPACE_FORMAT);
        assertSpace(record);
      });
      document.events.forEach((record) => {
        assertRecord(record, VENUEOS_EVENT_FORMAT);
        assertEvent(record);
      });
      document.bookings.forEach((record) => {
        assertRecord(record, VENUEOS_BOOKING_FORMAT);
        assertBooking(record);
      });
      this.state = {
        format: VENUEOS_WORKSPACE_FORMAT,
        version: VENUEOS_WORKSPACE_VERSION,
        revision: Number.isInteger(document.revision) ? document.revision : 0,
        updatedAt: document.updatedAt ?? null,
        venues: clonePlain(document.venues),
        spaces: clonePlain(document.spaces),
        events: clonePlain(document.events),
        bookings: clonePlain(document.bookings),
      };
    } catch (error) {
      this.loadError = {
        code: error.code || 'invalid_venueos_workspace',
        message: error.message,
      };
      this.state = emptyState();
    }
    return this.state;
  }

  assertUsable() {
    if (this.loadError) throw new EngineeringContractError(this.loadError.code, this.loadError.message);
  }

  persist() {
    if (!this.storage) {
      throw new EngineeringContractError('venueos_storage_unavailable', 'VenueOS storage is unavailable.');
    }
    if (this.loadError) throw new EngineeringContractError(this.loadError.code, this.loadError.message);
    const document = {
      format: VENUEOS_WORKSPACE_FORMAT,
      version: VENUEOS_WORKSPACE_VERSION,
      revision: this.state.revision,
      updatedAt: new Date(this.now()).toISOString(),
      venues: this.state.venues,
      spaces: this.state.spaces,
      events: this.state.events,
      bookings: this.state.bookings,
    };
    try {
      this.storage.setItem(this.key, JSON.stringify(document));
      this.state.updatedAt = document.updatedAt;
    } catch (error) {
      throw new EngineeringContractError('venueos_storage_failed', error.message);
    }
  }

  transaction(fn) {
    this.assertUsable();
    const before = clonePlain(this.state);
    try {
      const result = fn();
      this.state.revision = before.revision + 1;
      this.state.updatedAt = new Date(this.now()).toISOString();
      this.persist();
      return result;
    } catch (error) {
      this.state = before;
      throw error;
    }
  }

  get venueCount() {
    return this.state.venues.length;
  }

  listVenues() {
    return clonePlain(this.state.venues);
  }

  listSpaces(venueId = null) {
    const records = venueId
      ? this.state.spaces.filter((space) => space.venueId === venueId)
      : this.state.spaces;
    return clonePlain(records);
  }

  listEvents({ venueId = null, spaceId = null, status = null } = {}) {
    const records = this.state.events.filter((event) => (
      (!venueId || event.venueId === venueId)
      && (!spaceId || event.spaceId === spaceId)
      && (!status || event.status === status)
    ));
    return clonePlain(records);
  }

  listBookings({ eventId = null, status = null, statuses = null } = {}) {
    const records = this.state.bookings.filter((booking) => (
      (!eventId || booking.eventId === eventId)
      && (!status || booking.status === status)
      && (!statuses || statuses.includes(booking.status))
    ));
    return clonePlain(records);
  }

  getVenue(venueId) {
    const record = this.state.venues.find((venue) => venue.id === venueId);
    return record ? clonePlain(record) : null;
  }

  getSpace(spaceId) {
    const record = this.state.spaces.find((space) => space.id === spaceId);
    return record ? clonePlain(record) : null;
  }

  getEvent(eventId) {
    const record = this.state.events.find((event) => event.id === eventId);
    return record ? clonePlain(record) : null;
  }

  getBooking(bookingId) {
    const record = this.state.bookings.find((booking) => booking.id === bookingId);
    return record ? clonePlain(record) : null;
  }

  createVenue(input = {}) {
    this.assertUsable();
    const record = createVenueRecord({ ...input, at: input.at || this.now() });
    const existing = this.state.venues.find((venue) => venue.id === record.id);
    if (existing) {
      if (sameContent(existing, record, VENUE_FIELDS)) return { venue: clonePlain(existing), duplicate: true };
      throw new EngineeringContractError('venue_exists', `Venue ${record.id} already exists with different details.`);
    }
    this.transaction(() => {
      this.state.venues.push(record);
    });
    return { venue: clonePlain(record), duplicate: false };
  }

  updateVenue(venueId, changes = {}) {
    this.assertUsable();
    const existing = this.state.venues.find((venue) => venue.id === venueId);
    if (!existing) throw new EngineeringContractError('venue_not_found', `Venue ${venueId} does not exist.`);
    const next = {
      ...existing,
      ...changes,
      id: existing.id,
      format: VENUEOS_VENUE_FORMAT,
      version: existing.version,
      createdAt: existing.createdAt,
      updatedAt: toIso(changes.at || this.now(), 'venue.updatedAt'),
    };
    delete next.at;
    assertVenue(next);
    const changed = VENUE_FIELDS.some((field) => (existing[field] ?? null) !== (next[field] ?? null));
    if (!changed) return { venue: clonePlain(existing), duplicate: true };
    this.transaction(() => {
      const index = this.state.venues.findIndex((venue) => venue.id === venueId);
      this.state.venues[index] = next;
    });
    return { venue: clonePlain(next), duplicate: false };
  }

  addSpace(input = {}) {
    this.assertUsable();
    const record = createSpaceRecord({ ...input, at: input.at || this.now() });
    const venue = this.state.venues.find((item) => item.id === record.venueId);
    if (!venue) throw new EngineeringContractError('venue_not_found', `Venue ${record.venueId} does not exist.`);
    if (venue.status === 'archived') {
      throw new EngineeringContractError('venue_archived', `Venue ${venue.id} is archived and cannot gain spaces.`);
    }
    const existing = this.state.spaces.find((space) => space.id === record.id);
    if (existing) {
      if (sameContent(existing, record, SPACE_FIELDS)) return { space: clonePlain(existing), duplicate: true };
      throw new EngineeringContractError('space_exists', `Space ${record.id} already exists with different details.`);
    }
    this.transaction(() => {
      this.state.spaces.push(record);
    });
    return { space: clonePlain(record), duplicate: false };
  }

  scheduleEvent(input = {}) {
    this.assertUsable();
    const venueId = input.venueId;
    const space = this.state.spaces.find((item) => item.id === input.spaceId);
    if (!space) throw new EngineeringContractError('space_not_found', `Space ${input.spaceId} does not exist.`);
    if (venueId && space.venueId !== venueId) {
      throw new EngineeringContractError('space_venue_mismatch', `Space ${space.id} does not belong to venue ${venueId}.`);
    }
    const venue = this.state.venues.find((item) => item.id === space.venueId);
    if (!venue) throw new EngineeringContractError('venue_not_found', `Venue ${space.venueId} does not exist.`);
    if (venue.status === 'archived') {
      throw new EngineeringContractError('venue_archived', `Venue ${venue.id} is archived and cannot be scheduled.`);
    }
    if (space.status !== 'active') {
      throw new EngineeringContractError('space_closed', `Space ${space.id} is closed.`);
    }
    const record = createEventRecord({
      ...input,
      venueId: space.venueId,
      capacity: input.capacity ?? space.capacity,
      at: input.at || this.now(),
    });
    if (record.capacity > space.capacity) {
      throw new EngineeringContractError(
        'event_capacity_exceeded',
        `Event capacity ${record.capacity} exceeds space ${space.id} capacity ${space.capacity}.`,
      );
    }
    const clash = this.state.events.find((event) => (
      event.spaceId === record.spaceId
      && event.status !== 'cancelled'
      && overlaps(record.startsAt, record.endsAt, event.startsAt, event.endsAt)
    ));
    if (clash) {
      throw new EngineeringContractError(
        'event_overlap',
        `Space ${record.spaceId} is already booked from ${clash.startsAt} to ${clash.endsAt}.`,
      );
    }
    const existing = this.state.events.find((event) => event.id === record.id);
    if (existing) {
      if (sameContent(existing, record, EVENT_FIELDS)) return { event: clonePlain(existing), duplicate: true };
      throw new EngineeringContractError('event_exists', `Event ${record.id} already exists with different details.`);
    }
    this.transaction(() => {
      this.state.events.push(record);
    });
    return { event: clonePlain(record), duplicate: false };
  }

  publishEvent(eventId, { at = null } = {}) {
    this.assertUsable();
    const event = this.state.events.find((item) => item.id === eventId);
    if (!event) throw new EngineeringContractError('event_not_found', `Event ${eventId} does not exist.`);
    if (event.status === 'published') return { event: clonePlain(event), duplicate: true };
    if (event.status !== 'draft') {
      throw new EngineeringContractError('invalid_event_transition', `Event ${eventId} is ${event.status} and cannot be published.`);
    }
    const timestamp = toIso(at || this.now(), 'publishedAt');
    const next = { ...event, status: 'published', publishedAt: timestamp, updatedAt: timestamp };
    this.transaction(() => {
      const index = this.state.events.findIndex((item) => item.id === eventId);
      this.state.events[index] = next;
    });
    return { event: clonePlain(next), duplicate: false };
  }

  cancelEvent(eventId, { reason = null, at = null } = {}) {
    this.assertUsable();
    const event = this.state.events.find((item) => item.id === eventId);
    if (!event) throw new EngineeringContractError('event_not_found', `Event ${eventId} does not exist.`);
    if (event.status === 'cancelled') {
      return { event: clonePlain(event), cancelledBookings: 0, duplicate: true };
    }
    if (event.status === 'completed') {
      throw new EngineeringContractError('invalid_event_transition', `Event ${eventId} is completed and cannot be cancelled.`);
    }
    const timestamp = toIso(at || this.now(), 'cancelledAt');
    const next = {
      ...event,
      status: 'cancelled',
      cancelReason: reason ? String(reason).slice(0, 240) : 'event_cancelled',
      updatedAt: timestamp,
    };
    let cancelledBookings = 0;
    this.transaction(() => {
      const eventIndex = this.state.events.findIndex((item) => item.id === eventId);
      this.state.events[eventIndex] = next;
      this.state.bookings = this.state.bookings.map((booking) => {
        if (booking.eventId !== eventId || !activeStatuses().includes(booking.status)) return booking;
        cancelledBookings += 1;
        return {
          ...booking,
          status: 'cancelled',
          cancelledAt: timestamp,
          cancelReason: 'event_cancelled',
          updatedAt: timestamp,
        };
      });
    });
    return { event: clonePlain(next), cancelledBookings, duplicate: false };
  }

  /** Seats already committed to an event, counting unexpired holds and confirmations. */
  committedSeats(eventId, at = this.now()) {
    const nowMs = Number(at);
    return this.state.bookings
      .filter((booking) => booking.eventId === eventId)
      .filter((booking) => booking.status === 'confirmed'
        || (booking.status === 'held' && (!booking.expiresAt || Date.parse(booking.expiresAt) > nowMs)))
      .reduce((sum, booking) => sum + booking.seats, 0);
  }

  availableSeats(eventId, at = this.now()) {
    const event = this.state.events.find((item) => item.id === eventId);
    if (!event) throw new EngineeringContractError('event_not_found', `Event ${eventId} does not exist.`);
    const capacity = event.capacity ?? this.state.spaces.find((space) => space.id === event.spaceId)?.capacity ?? 0;
    return Math.max(0, capacity - this.committedSeats(eventId, at));
  }

  placeHold({
    id = null,
    eventId,
    seats,
    holderRef,
    expiresAt = null,
    at = null,
  } = {}) {
    this.assertUsable();
    const nowMs = Number(at || this.now());
    const event = this.state.events.find((item) => item.id === eventId);
    if (!event) throw new EngineeringContractError('event_not_found', `Event ${eventId} does not exist.`);
    if (event.status !== 'published') {
      throw new EngineeringContractError('event_not_published', `Event ${eventId} is ${event.status}; holds need a published event.`);
    }
    if (Date.parse(event.startsAt) <= nowMs) {
      throw new EngineeringContractError('event_started', `Event ${eventId} has already started.`);
    }
    const record = createBookingRecord({
      id,
      eventId,
      seats,
      holderRef,
      expiresAt: expiresAt || new Date(nowMs + VENUEOS_DEFAULT_HOLD_MS).toISOString(),
      at: new Date(nowMs).toISOString(),
    });
    if (Date.parse(record.expiresAt) <= nowMs) {
      throw new EngineeringContractError('invalid_hold_expiry', 'A hold must expire after it is created.');
    }
    const existing = this.state.bookings.find((booking) => booking.id === record.id);
    if (existing) {
      if (sameContent(existing, record, BOOKING_FIELDS)) return { booking: clonePlain(existing), duplicate: true };
      throw new EngineeringContractError('booking_exists', `Booking ${record.id} already exists with different details.`);
    }
    const available = this.availableSeats(eventId, nowMs);
    if (record.seats > available) {
      throw new EngineeringContractError(
        'event_capacity_exceeded',
        `Event ${eventId} has ${available} seat${available === 1 ? '' : 's'} available; ${record.seats} were requested.`,
      );
    }
    this.transaction(() => {
      this.state.bookings.push(record);
    });
    return { booking: clonePlain(record), duplicate: false };
  }

  confirmBooking(bookingId, { at = null } = {}) {
    this.assertUsable();
    const nowMs = Number(at || this.now());
    const booking = this.state.bookings.find((item) => item.id === bookingId);
    if (!booking) throw new EngineeringContractError('booking_not_found', `Booking ${bookingId} does not exist.`);
    if (booking.status === 'confirmed') return { ok: true, booking: clonePlain(booking), code: null, duplicate: true };
    if (booking.status !== 'held') {
      throw new EngineeringContractError('invalid_booking_transition', `Booking ${bookingId} is ${booking.status} and cannot be confirmed.`);
    }
    if (booking.expiresAt && Date.parse(booking.expiresAt) <= nowMs) {
      const timestamp = new Date(nowMs).toISOString();
      this.transaction(() => {
        const index = this.state.bookings.findIndex((item) => item.id === bookingId);
        this.state.bookings[index] = { ...booking, status: 'expired', updatedAt: timestamp };
      });
      return { ok: false, booking: this.getBooking(bookingId), code: 'hold_expired', duplicate: false };
    }
    const timestamp = new Date(nowMs).toISOString();
    const next = { ...booking, status: 'confirmed', confirmedAt: timestamp, updatedAt: timestamp };
    this.transaction(() => {
      const index = this.state.bookings.findIndex((item) => item.id === bookingId);
      this.state.bookings[index] = next;
    });
    return { ok: true, booking: clonePlain(next), code: null, duplicate: false };
  }

  cancelBooking(bookingId, { reason = null, at = null } = {}) {
    this.assertUsable();
    const booking = this.state.bookings.find((item) => item.id === bookingId);
    if (!booking) throw new EngineeringContractError('booking_not_found', `Booking ${bookingId} does not exist.`);
    if (booking.status === 'cancelled') {
      return { booking: clonePlain(booking), duplicate: true };
    }
    if (booking.status === 'expired') {
      throw new EngineeringContractError('invalid_booking_transition', `Booking ${bookingId} is expired and cannot be cancelled.`);
    }
    const timestamp = toIso(at || this.now(), 'cancelledAt');
    const next = {
      ...booking,
      status: 'cancelled',
      cancelledAt: timestamp,
      cancelReason: reason ? String(reason).slice(0, 240) : 'booking_cancelled',
      updatedAt: timestamp,
    };
    this.transaction(() => {
      const index = this.state.bookings.findIndex((item) => item.id === bookingId);
      this.state.bookings[index] = next;
    });
    return { booking: clonePlain(next), duplicate: false };
  }

  /** Mark holds whose expiry has passed. Returns the number that changed. */
  expireHolds(at = this.now()) {
    this.assertUsable();
    const nowMs = Number(at);
    const expired = this.state.bookings.filter((booking) => (
      booking.status === 'held' && booking.expiresAt && Date.parse(booking.expiresAt) <= nowMs
    ));
    if (!expired.length) return 0;
    const timestamp = new Date(nowMs).toISOString();
    this.transaction(() => {
      this.state.bookings = this.state.bookings.map((booking) => (
        expired.some((item) => item.id === booking.id)
          ? { ...booking, status: 'expired', updatedAt: timestamp }
          : booking
      ));
    });
    return expired.length;
  }

  snapshot() {
    return {
      format: VENUEOS_WORKSPACE_FORMAT,
      version: VENUEOS_WORKSPACE_VERSION,
      revision: this.state.revision,
      updatedAt: this.state.updatedAt,
      venueCount: this.state.venues.length,
      spaceCount: this.state.spaces.length,
      eventCount: this.state.events.length,
      bookingCount: this.state.bookings.length,
      eventStatuses: VENUEOS_EVENT_STATUSES.reduce((counts, status) => {
        counts[status] = this.state.events.filter((event) => event.status === status).length;
        return counts;
      }, {}),
      loadError: this.loadError,
    };
  }

  export() {
    return JSON.stringify({
      format: VENUEOS_WORKSPACE_FORMAT,
      version: VENUEOS_WORKSPACE_VERSION,
      exportedAt: new Date(this.now()).toISOString(),
      revision: this.state.revision,
      venues: this.listVenues(),
      spaces: this.listSpaces(),
      events: this.listEvents(),
      bookings: this.listBookings(),
    }, null, 2);
  }
}
