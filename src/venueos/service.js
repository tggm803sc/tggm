/**
 * TGG VenueOS workspace service.
 *
 * The service composes the durable VenueOS store with the shared Engineering
 * event log, audit chain and permission policy. It is local single-writer: no
 * hosted account, no distributed lock and no external provider is implied.
 *
 * Audit policy: an accepted action writes one audit record — the domain action
 * itself, carrying the permission decision that allowed it. A denied action
 * writes one `permission.denied` record and changes nothing. If an authorised
 * action fails before it produces a domain record (validation, capacity,
 * overlap, transition or storage failure), one failure record is written for
 * that attempt instead.
 */
import { EngineeringAuditLog } from '../engineering/audit.js';
import { EngineeringEventLog, createEngineeringEvent } from '../engineering/event.js';
import { createEngineeringProject, EngineeringProjectRegistry } from '../engineering/project.js';
import {
  LOCAL_OWNER,
  PermissionError,
  authorize,
} from '../engineering/permissions.js';
import {
  VENUEOS_ENVIRONMENT,
  VENUEOS_EVENT_TYPES,
  VENUEOS_SOURCE,
  VENUEOS_STORAGE_KEY,
  venueProjectId,
} from './contracts.js';
import { VenueOSStore } from './store.js';

function actorFrom(actor) {
  return {
    kind: actor?.kind || 'human',
    id: actor?.id || LOCAL_OWNER.id,
    name: actor?.name || LOCAL_OWNER.name,
  };
}

function policyOf(decision) {
  return {
    role: decision.role,
    action: decision.action,
    reason: decision.reason,
  };
}

function failureDetail(error) {
  return {
    code: error?.code || 'venueos_action_failed',
    message: String(error?.message || error).slice(0, 240),
  };
}

export class VenueOSWorkspace {
  constructor({
    storage = globalThis.localStorage,
    now = Date.now,
    role = null,
    actor = null,
  } = {}) {
    this.storage = storage;
    this.now = now;
    this.role = role || LOCAL_OWNER.role;
    this.actor = actorFrom(actor || LOCAL_OWNER);
    this.store = new VenueOSStore({ storage, now, key: VENUEOS_STORAGE_KEY });
    this.eventLog = new EngineeringEventLog({ storage, now });
    this.audit = new EngineeringAuditLog({ storage, now });
    this.registry = new EngineeringProjectRegistry();
    this.registryError = null;
    this.auditError = null;
    this.syncRegistry();
  }

  get owner() {
    return { actor: { ...this.actor }, role: this.role, authenticated: false };
  }

  syncRegistry() {
    this.registry = new EngineeringProjectRegistry();
    this.registryError = null;
    for (const venue of this.store.listVenues()) {
      this.safeRegister(venue);
    }
  }

  safeRegister(venue) {
    try {
      return this.registerVenueProject(venue);
    } catch (error) {
      this.registryError = error.message;
      return null;
    }
  }

  registerVenueProject(venue) {
    const spaces = this.store.listSpaces(venue.id);
    const events = this.store.listEvents({ venueId: venue.id });
    const project = createEngineeringProject({
      name: venue.name,
      productNamespace: 'engineering.venueos',
      native: { sourceSystem: VENUEOS_SOURCE.system, sourceProjectId: venue.id },
      environment: VENUEOS_ENVIRONMENT,
      lifecycle: venue.status === 'archived' ? 'archived' : 'active',
      metadata: {
        timezone: venue.timezone,
        venueStatus: venue.status,
        spaceCount: spaces.length,
        eventCount: events.length,
      },
      createdAt: venue.createdAt,
      updatedAt: venue.updatedAt,
    });
    this.registry.register(project);
    return project;
  }

  projectIdFor(venueId) {
    if (!this.registry.has(venueProjectId(venueId))) {
      const venue = this.store.getVenue(venueId);
      if (!venue) return null;
      this.safeRegister(venue);
    }
    return venueProjectId(venueId);
  }

  /**
   * Decide and audit the denial. An allow is not written here; it travels on
   * the single domain record the accepted action writes, or on the single
   * failure record if the action never reaches its domain record.
   */
  async authorizeAction(action, projectId = null) {
    const decision = await authorize({
      role: this.role,
      action,
      actor: this.actor,
      projectId,
    });
    if (decision.allowed) return decision;
    try {
      await this.audit.append({
        action: 'permission.denied',
        outcome: 'denied',
        actor: this.actor,
        projectId,
        details: {
          requestedAction: action,
          role: this.role,
          reason: decision.reason,
        },
      });
      this.auditError = null;
    } catch (error) {
      this.auditError = `VenueOS denial audit failed: ${error.message}`;
    }
    throw new PermissionError({ role: this.role, action, reason: decision.reason });
  }

  /**
   * Run an authorised mutation. A throw before the domain record exists is the
   * gap this closes: the attempt gets one failure audit record, then rethrows.
   */
  async authorizedStep(action, projectId, step) {
    const decision = await this.authorizeAction(action, projectId);
    try {
      return await step(decision);
    } catch (error) {
      await this.recordFailure(action, projectId, decision, error);
      throw error;
    }
  }

  async recordFailure(action, projectId, decision, error) {
    const detail = failureDetail(error);
    try {
      await this.audit.append({
        action,
        outcome: 'failure',
        actor: this.actor,
        projectId,
        details: { policy: policyOf(decision), ...detail },
      });
      this.auditError = null;
    } catch (auditError) {
      this.auditError = `VenueOS failure audit write failed: ${auditError.message}`;
    }
  }

  async appendDecision(type, projectId, payload, decision, { outcome = 'success', details = {} } = {}) {
    const at = new Date(this.now()).toISOString();
    const event = createEngineeringEvent({
      type,
      occurredAt: at,
      recordedAt: at,
      projectId,
      actor: this.actor,
      source: VENUEOS_SOURCE,
      severity: outcome === 'failure' ? 'warn' : 'info',
      correlationId: projectId,
      payload,
      provenance: {
        adapter: 'venueos-store',
        transport: 'local-storage',
        ingestedAt: at,
      },
    });
    const ingested = this.eventLog.ingest(event);
    try {
      await this.audit.append({
        action: type,
        actor: this.actor,
        projectId,
        outcome,
        eventId: event.id,
        details: { ...details, policy: policyOf(decision) },
      });
      this.auditError = null;
    } catch (error) {
      this.auditError = `VenueOS audit write failed: ${error.message}`;
    }
    return { event: ingested.event, duplicate: ingested.duplicate };
  }

  async createVenue(input = {}) {
    return this.authorizedStep('venueos.manage', null, async (decision) => {
      const result = this.store.createVenue(input);
      this.safeRegister(result.venue);
      const projectId = venueProjectId(result.venue.id);
      if (!result.duplicate) {
        await this.appendDecision(VENUEOS_EVENT_TYPES.venueCreated, projectId, {
          venueId: result.venue.id,
          name: result.venue.name,
          timezone: result.venue.timezone,
          status: result.venue.status,
        }, decision);
      }
      return { ...result, projectId };
    });
  }

  async addSpace(input = {}) {
    const projectId = this.projectIdFor(input.venueId) || venueProjectId(input.venueId);
    return this.authorizedStep('venueos.manage', projectId, async (decision) => {
      const result = this.store.addSpace(input);
      this.safeRegister(this.store.getVenue(result.space.venueId));
      if (!result.duplicate) {
        await this.appendDecision(VENUEOS_EVENT_TYPES.spaceCreated, projectId, {
          venueId: result.space.venueId,
          spaceId: result.space.id,
          kind: result.space.kind,
          capacity: result.space.capacity,
        }, decision);
      }
      return { ...result, projectId };
    });
  }

  async scheduleEvent(input = {}) {
    const projectId = this.projectIdFor(input.venueId) || venueProjectId(input.venueId);
    return this.authorizedStep('venueos.manage', projectId, async (decision) => {
      const result = this.store.scheduleEvent(input);
      this.safeRegister(this.store.getVenue(result.event.venueId));
      if (!result.duplicate) {
        await this.appendDecision(VENUEOS_EVENT_TYPES.eventScheduled, projectId, {
          venueId: result.event.venueId,
          spaceId: result.event.spaceId,
          eventId: result.event.id,
          startsAt: result.event.startsAt,
          endsAt: result.event.endsAt,
          capacity: result.event.capacity,
        }, decision);
      }
      return { ...result, projectId };
    });
  }

  async publishEvent(eventId) {
    const existing = this.store.getEvent(eventId);
    const projectId = existing ? this.projectIdFor(existing.venueId) : null;
    return this.authorizedStep('venueos.publish', projectId, async (decision) => {
      const result = this.store.publishEvent(eventId);
      if (!result.duplicate) {
        await this.appendDecision(VENUEOS_EVENT_TYPES.eventPublished, projectId, {
          venueId: result.event.venueId,
          eventId,
          publishedAt: result.event.publishedAt,
        }, decision);
      }
      return { ...result, projectId };
    });
  }

  async cancelEvent(eventId, { reason = null } = {}) {
    const existing = this.store.getEvent(eventId);
    const projectId = existing ? this.projectIdFor(existing.venueId) : null;
    return this.authorizedStep('venueos.publish', projectId, async (decision) => {
      const result = this.store.cancelEvent(eventId, { reason });
      if (!result.duplicate) {
        await this.appendDecision(VENUEOS_EVENT_TYPES.eventCancelled, projectId, {
          venueId: result.event.venueId,
          eventId,
          reason: result.event.cancelReason,
          cancelledBookings: result.cancelledBookings,
        }, decision, { details: { cancelledBookings: result.cancelledBookings } });
      }
      return { ...result, projectId };
    });
  }

  async placeHold(input = {}) {
    const existing = this.store.getEvent(input.eventId);
    const projectId = existing ? this.projectIdFor(existing.venueId) : null;
    return this.authorizedStep('venueos.book', projectId, async (decision) => {
      const result = this.store.placeHold({ ...input, at: input.at || this.now() });
      if (!result.duplicate) {
        await this.appendDecision(VENUEOS_EVENT_TYPES.bookingHeld, projectId, {
          venueId: existing?.venueId || null,
          eventId: result.booking.eventId,
          bookingId: result.booking.id,
          seats: result.booking.seats,
          expiresAt: result.booking.expiresAt,
        }, decision);
      }
      return { ...result, projectId };
    });
  }

  async confirmBooking(bookingId) {
    const booking = this.store.getBooking(bookingId);
    const event = booking ? this.store.getEvent(booking.eventId) : null;
    const projectId = event ? this.projectIdFor(event.venueId) : null;
    return this.authorizedStep('venueos.book', projectId, async (decision) => {
      const result = this.store.confirmBooking(bookingId, { at: this.now() });
      if (!result.ok) {
        await this.appendDecision(VENUEOS_EVENT_TYPES.bookingExpired, projectId, {
          eventId: result.booking.eventId,
          bookingId,
          seats: result.booking.seats,
        }, decision, { outcome: 'failure', details: { reason: result.code } });
        return { ...result, projectId };
      }
      if (!result.duplicate) {
        await this.appendDecision(VENUEOS_EVENT_TYPES.bookingConfirmed, projectId, {
          eventId: result.booking.eventId,
          bookingId,
          seats: result.booking.seats,
        }, decision);
      }
      return { ...result, projectId };
    });
  }

  async cancelBooking(bookingId, { reason = null } = {}) {
    const booking = this.store.getBooking(bookingId);
    const event = booking ? this.store.getEvent(booking.eventId) : null;
    const projectId = event ? this.projectIdFor(event.venueId) : null;
    return this.authorizedStep('venueos.book', projectId, async (decision) => {
      const result = this.store.cancelBooking(bookingId, { reason });
      if (!result.duplicate) {
        await this.appendDecision(VENUEOS_EVENT_TYPES.bookingCancelled, projectId, {
          eventId: result.booking.eventId,
          bookingId,
          seats: result.booking.seats,
          reason: result.booking.cancelReason,
        }, decision);
      }
      return { ...result, projectId };
    });
  }

  /**
   * Append audit records for stored VenueOS events that have no audit record.
   * Reconciliation is derived from the existing event log; it is not a second
   * queue and it never duplicates a record that already carries the event id.
   */
  async reconcileAudit() {
    const recorded = new Set(this.audit.list()
      .map((record) => record.eventId)
      .filter(Boolean));
    const missing = this.eventLog.query({ typePrefix: 'venueos.', order: 'asc' })
      .filter((event) => !recorded.has(event.id));
    let appended = 0;
    const failures = [];
    for (const event of missing) {
      try {
        await this.audit.append({
          action: event.type,
          actor: this.actor,
          projectId: event.projectId,
          outcome: event.severity === 'warn' ? 'failure' : 'success',
          eventId: event.id,
          details: { ...event.payload, reconciled: true },
        });
        appended += 1;
      } catch (error) {
        failures.push({ eventId: event.id, message: error.message });
      }
    }
    this.auditError = failures.length ? `VenueOS audit reconciliation failed: ${failures[0].message}` : null;
    return { appended, pending: failures.length, failures };
  }

  snapshot({ venueId = null } = {}) {
    const venues = this.store.listVenues().filter((venue) => !venueId || venue.id === venueId);
    const spaces = venueId ? this.store.listSpaces(venueId) : this.store.listSpaces();
    const events = this.store.listEvents({ venueId });
    const eventsById = new Map(events.map((event) => [event.id, event]));
    const bookings = this.store.listBookings()
      .filter((booking) => eventsById.has(booking.eventId));
    return {
      source: VENUEOS_SOURCE,
      venues,
      spaces,
      events: events.map((event) => ({
        ...event,
        availableSeats: this.store.availableSeats(event.id, this.now()),
      })),
      bookings,
      projects: this.registry.list().filter((project) => (
        !venueId || project.native.sourceProjectId === venueId
      )),
      counts: this.store.snapshot(),
      auditCount: this.audit.list().length,
      auditHead: this.audit.last()?.hash || null,
      eventCount: this.eventLog.query({ typePrefix: 'venueos.' }).length,
      storageError: this.store.loadError,
      auditError: this.auditError,
      registryError: this.registryError,
      owner: this.owner,
    };
  }

  async verifyAudit() {
    return this.audit.verify();
  }

  availableSeats(eventId) {
    return this.store.availableSeats(eventId, this.now());
  }
}

export { VENUEOS_STORAGE_KEY };
