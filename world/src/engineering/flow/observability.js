/**
 * Structured Flow runtime events.
 *
 * The core only knows this small event stream. Pulse and Sentinel adapters are
 * optional consumers and are not imported by the engine or runtime.
 */
import { makeId } from '../contracts.js';

export class FlowObserver {
  constructor({ now = Date.now, limit = 1000, sinks = [] } = {}) {
    this.now = now;
    this.limit = limit;
    this.sinks = sinks.filter((sink) => typeof sink === 'function');
    this.events = [];
  }

  emit(type, data = {}) {
    const event = {
      id: makeId('flow-event-log'),
      at: new Date(this.now()).toISOString(),
      type,
      ...data,
    };
    this.events.push(event);
    if (this.events.length > this.limit) this.events.splice(0, this.events.length - this.limit);
    for (const sink of this.sinks) {
      try {
        sink(event);
      } catch {
        // Observers must never break execution or recovery.
      }
    }
    return event;
  }

  list({ type = null, limit = null } = {}) {
    let events = type ? this.events.filter((event) => event.type === type) : this.events;
    if (limit != null) events = events.slice(-Math.max(0, Number(limit)));
    return events.map((event) => ({ ...event }));
  }
}

/** Optional adapter shape for a Pulse event sink; no Pulse dependency. */
export function createPulseAdapter({ emit }) {
  if (typeof emit !== 'function') throw new Error('A Pulse emit function is required.');
  return (event) => emit({
    type: `pulse.flow.${event.type}`,
    at: event.at,
    data: { ...event },
  });
}

/** Optional adapter shape for a Sentinel event sink; no Sentinel dependency. */
export function createSentinelAdapter({ emit }) {
  if (typeof emit !== 'function') throw new Error('A Sentinel emit function is required.');
  return (event) => emit({
    type: `sentinel.flow.${event.type}`,
    at: event.at,
    severity: event.type === 'worker.lease_expired' ? 'warn' : 'info',
    data: { ...event },
  });
}
