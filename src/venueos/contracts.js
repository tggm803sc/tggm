/**
 * TGG VenueOS domain contracts.
 *
 * VenueOS is an additive Engineering product. These records describe a local
 * venue workspace — venues, spaces, programming and holds — and nothing here
 * imports the Flow runtime or mutates an existing product's state.
 */
import {
  EngineeringContractError,
  clonePlain,
  isPlainObject,
  makeId,
  optionalString,
  requiredString,
  toIso,
} from '../engineering/contracts.js';

export const VENUEOS_WORKSPACE_FORMAT = 'tgg-venueos-workspace';
export const VENUEOS_WORKSPACE_VERSION = 1;
export const VENUEOS_STORAGE_KEY = 'tgg-venueos:v1';

export const VENUEOS_VENUE_FORMAT = 'tgg-venueos-venue';
export const VENUEOS_SPACE_FORMAT = 'tgg-venueos-space';
export const VENUEOS_EVENT_FORMAT = 'tgg-venueos-event';
export const VENUEOS_BOOKING_FORMAT = 'tgg-venueos-booking';
export const VENUEOS_RECORD_VERSION = 1;

export const VENUEOS_SOURCE = Object.freeze({
  system: 'tgg-venueos',
  product: 'engineering.venueos',
  version: '0.1.0',
});

export const VENUEOS_ENVIRONMENT = Object.freeze({
  id: 'tgg-venueos-local',
  name: 'TGG VenueOS local workspace',
});

export const VENUEOS_VENUE_STATUSES = Object.freeze(['draft', 'active', 'archived']);
export const VENUEOS_SPACE_KINDS = Object.freeze(['stage', 'room', 'outdoor', 'studio', 'other']);
export const VENUEOS_SPACE_STATUSES = Object.freeze(['active', 'closed']);
export const VENUEOS_EVENT_STATUSES = Object.freeze(['draft', 'published', 'cancelled', 'completed']);
export const VENUEOS_BOOKING_STATUSES = Object.freeze(['held', 'confirmed', 'cancelled', 'expired']);

export const VENUEOS_EVENT_TYPES = Object.freeze({
  venueCreated: 'venueos.venue.created',
  venueUpdated: 'venueos.venue.updated',
  spaceCreated: 'venueos.space.created',
  eventScheduled: 'venueos.event.scheduled',
  eventPublished: 'venueos.event.published',
  eventCancelled: 'venueos.event.cancelled',
  bookingHeld: 'venueos.booking.held',
  bookingConfirmed: 'venueos.booking.confirmed',
  bookingCancelled: 'venueos.booking.cancelled',
  bookingExpired: 'venueos.booking.expired',
});

export const VENUEOS_DEFAULT_HOLD_MS = 15 * 60 * 1000;

const MAX_CAPACITY = 100000;

function slug(value) {
  const normalized = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return normalized || 'venue';
}

/** Stable Engineering project identity for a native VenueOS venue. */
export function venueProjectId(venueId) {
  return `engineering-tgg-venueos-${slug(venueId)}`;
}

export function assertTimeZone(value, field = 'timezone') {
  const zone = requiredString(value, field);
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
  } catch {
    throw new EngineeringContractError('invalid_timezone', `${field} is not a recognized IANA time zone: ${zone}.`);
  }
  return zone;
}

export function assertCapacity(value, field = 'capacity') {
  const capacity = Number(value);
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_CAPACITY) {
    throw new EngineeringContractError(
      'invalid_capacity',
      `${field} must be a whole number between 1 and ${MAX_CAPACITY}.`,
    );
  }
  return capacity;
}

export function assertSeatCount(value, field = 'seats') {
  const seats = Number(value);
  if (!Number.isInteger(seats) || seats < 1 || seats > MAX_CAPACITY) {
    throw new EngineeringContractError(
      'invalid_seat_count',
      `${field} must be a whole number between 1 and ${MAX_CAPACITY}.`,
    );
  }
  return seats;
}

export function overlaps(aStart, aEnd, bStart, bEnd) {
  return Date.parse(aStart) < Date.parse(bEnd) && Date.parse(bStart) < Date.parse(aEnd);
}

export function createVenueRecord({
  id = null,
  name,
  timezone = 'UTC',
  address = null,
  status = 'active',
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'venue.at');
  if (!VENUEOS_VENUE_STATUSES.includes(status)) {
    throw new EngineeringContractError('invalid_venue_status', `Unknown venue status: ${status}.`);
  }
  return {
    format: VENUEOS_VENUE_FORMAT,
    version: VENUEOS_RECORD_VERSION,
    id: id ? requiredString(id, 'venue.id') : makeId('venue'),
    name: requiredString(name, 'venue.name').slice(0, 120),
    timezone: assertTimeZone(timezone, 'venue.timezone'),
    address: optionalString(address),
    status,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createSpaceRecord({
  id = null,
  venueId,
  name,
  kind = 'stage',
  capacity,
  status = 'active',
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'space.at');
  if (!VENUEOS_SPACE_KINDS.includes(kind)) {
    throw new EngineeringContractError('invalid_space_kind', `Unknown space kind: ${kind}.`);
  }
  if (!VENUEOS_SPACE_STATUSES.includes(status)) {
    throw new EngineeringContractError('invalid_space_status', `Unknown space status: ${status}.`);
  }
  return {
    format: VENUEOS_SPACE_FORMAT,
    version: VENUEOS_RECORD_VERSION,
    id: id ? requiredString(id, 'space.id') : makeId('space'),
    venueId: requiredString(venueId, 'space.venueId'),
    name: requiredString(name, 'space.name').slice(0, 120),
    kind,
    capacity: assertCapacity(capacity, 'space.capacity'),
    status,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createEventRecord({
  id = null,
  venueId,
  spaceId,
  title,
  startsAt,
  endsAt,
  capacity = null,
  status = 'draft',
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'event.at');
  const start = toIso(startsAt, 'event.startsAt');
  const end = toIso(endsAt, 'event.endsAt');
  if (Date.parse(end) <= Date.parse(start)) {
    throw new EngineeringContractError('invalid_event_window', 'event.endsAt must be after event.startsAt.');
  }
  if (!VENUEOS_EVENT_STATUSES.includes(status)) {
    throw new EngineeringContractError('invalid_event_status', `Unknown event status: ${status}.`);
  }
  return {
    format: VENUEOS_EVENT_FORMAT,
    version: VENUEOS_RECORD_VERSION,
    id: id ? requiredString(id, 'event.id') : makeId('event'),
    venueId: requiredString(venueId, 'event.venueId'),
    spaceId: requiredString(spaceId, 'event.spaceId'),
    title: requiredString(title, 'event.title').slice(0, 160),
    startsAt: start,
    endsAt: end,
    capacity: capacity == null ? null : assertCapacity(capacity, 'event.capacity'),
    status,
    publishedAt: null,
    cancelReason: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createBookingRecord({
  id = null,
  eventId,
  seats,
  holderRef,
  expiresAt,
  status = 'held',
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'booking.at');
  if (!VENUEOS_BOOKING_STATUSES.includes(status)) {
    throw new EngineeringContractError('invalid_booking_status', `Unknown booking status: ${status}.`);
  }
  return {
    format: VENUEOS_BOOKING_FORMAT,
    version: VENUEOS_RECORD_VERSION,
    id: id ? requiredString(id, 'booking.id') : makeId('booking'),
    eventId: requiredString(eventId, 'booking.eventId'),
    seats: assertSeatCount(seats, 'booking.seats'),
    holderRef: requiredString(holderRef, 'booking.holderRef').slice(0, 120),
    expiresAt: expiresAt == null ? null : toIso(expiresAt, 'booking.expiresAt'),
    status,
    confirmedAt: null,
    cancelledAt: null,
    cancelReason: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function issuesFor(record, format, requiredFields) {
  const issues = [];
  if (!isPlainObject(record)) return ['Record must be an object.'];
  if (record.format !== format) issues.push(`format must be ${format}.`);
  if (Number(record.version) !== VENUEOS_RECORD_VERSION) issues.push(`version must be ${VENUEOS_RECORD_VERSION}.`);
  if (typeof record.id !== 'string' || !record.id.trim()) issues.push('id is required.');
  for (const field of requiredFields) {
    if (typeof record[field] !== 'string' || !record[field].trim()) issues.push(`${field} is required.`);
  }
  return issues;
}

export function validateVenue(record) {
  const issues = issuesFor(record, VENUEOS_VENUE_FORMAT, ['name', 'timezone']);
  if (!isPlainObject(record)) return { ok: false, issues };
  if (!VENUEOS_VENUE_STATUSES.includes(record.status)) issues.push('status is unknown.');
  if (!issues.length) {
    try {
      assertTimeZone(record.timezone);
    } catch (error) {
      issues.push(error.message);
    }
  }
  return { ok: issues.length === 0, issues };
}

export function validateSpace(record) {
  const issues = issuesFor(record, VENUEOS_SPACE_FORMAT, ['venueId', 'name']);
  if (!isPlainObject(record)) return { ok: false, issues };
  if (!VENUEOS_SPACE_KINDS.includes(record.kind)) issues.push('kind is unknown.');
  if (!VENUEOS_SPACE_STATUSES.includes(record.status)) issues.push('status is unknown.');
  if (!Number.isInteger(record.capacity) || record.capacity < 1) issues.push('capacity must be a positive integer.');
  return { ok: issues.length === 0, issues };
}

export function validateEvent(record) {
  const issues = issuesFor(record, VENUEOS_EVENT_FORMAT, ['venueId', 'spaceId', 'title']);
  if (!isPlainObject(record)) return { ok: false, issues };
  if (!VENUEOS_EVENT_STATUSES.includes(record.status)) issues.push('status is unknown.');
  if (Number.isNaN(Date.parse(record.startsAt))) issues.push('startsAt must be an ISO date.');
  if (Number.isNaN(Date.parse(record.endsAt))) issues.push('endsAt must be an ISO date.');
  if (Date.parse(record.endsAt) <= Date.parse(record.startsAt)) issues.push('endsAt must be after startsAt.');
  if (record.capacity != null && (!Number.isInteger(record.capacity) || record.capacity < 1)) {
    issues.push('capacity must be a positive integer or null.');
  }
  return { ok: issues.length === 0, issues };
}

export function validateBooking(record) {
  const issues = issuesFor(record, VENUEOS_BOOKING_FORMAT, ['eventId', 'holderRef']);
  if (!isPlainObject(record)) return { ok: false, issues };
  if (!VENUEOS_BOOKING_STATUSES.includes(record.status)) issues.push('status is unknown.');
  if (!Number.isInteger(record.seats) || record.seats < 1) issues.push('seats must be a positive integer.');
  if (record.expiresAt != null && Number.isNaN(Date.parse(record.expiresAt))) issues.push('expiresAt must be an ISO date.');
  return { ok: issues.length === 0, issues };
}

export function assertVenue(record) {
  const result = validateVenue(record);
  if (!result.ok) throw new EngineeringContractError('invalid_venue', result.issues.join(' '), result.issues);
  return record;
}

export function assertSpace(record) {
  const result = validateSpace(record);
  if (!result.ok) throw new EngineeringContractError('invalid_space', result.issues.join(' '), result.issues);
  return record;
}

export function assertEvent(record) {
  const result = validateEvent(record);
  if (!result.ok) throw new EngineeringContractError('invalid_event', result.issues.join(' '), result.issues);
  return record;
}

export function assertBooking(record) {
  const result = validateBooking(record);
  if (!result.ok) throw new EngineeringContractError('invalid_booking', result.issues.join(' '), result.issues);
  return record;
}

/** Compare the caller-controlled content of two records, ignoring timestamps. */
export function sameContent(left, right, fields) {
  return fields.every((field) => {
    const a = left?.[field] ?? null;
    const b = right?.[field] ?? null;
    if (a === b) return true;
    if (isPlainObject(a) || isPlainObject(b)) return JSON.stringify(clonePlain(a)) === JSON.stringify(clonePlain(b));
    return false;
  });
}
