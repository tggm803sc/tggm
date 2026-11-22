/**
 * __PROJECT_NAME__ — 4D event scheduler.
 * Time drives an event, and an event changes what the world does next.
 */
import { EVENTS, eventAt, weatherFactor, dayFactor } from './world.js';

export function activeEvent(world) {
  return eventAt(world.time);
}

export function eventModifiers(world) {
  const event = activeEvent(world);
  const night = 1 - dayFactor(world.time);
  const rain = weatherFactor(world.weather);
  return {
    event,
    traffic: event.id === 'rush-hour' ? 1.8 : event.id === 'late-set' ? 0.35 : 1,
    crowd: event.id === 'night-market' ? 1.7 : night > 0.6 ? 0.7 : 1,
    glow: Math.min(1, night * 1.2 + rain * 0.2),
    audio: event.id === 'late-set' ? 0.42 : event.id === 'night-market' ? 0.8 : 0.62,
    next: EVENTS[(EVENTS.findIndex((entry) => entry.id === event.id) + 1) % EVENTS.length],
  };
}

export function describeMoment(world) {
  const event = activeEvent(world);
  return `${event.label} · Day ${world.day} · ${event.copy}`;
}
