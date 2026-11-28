/**
 * TGG Workbench execution boundary.
 *
 * An agent is a governed record, not a running worker. This module declares the
 * adapter surface a runtime will eventually fill and refuses every execution
 * request until such a runtime exists and has its own permission boundary.
 *
 * Nothing here imports a runtime, opens a socket or starts a process. When TGG
 * DevSpaces is connected, it replaces `assertExecutionAvailable` with a real
 * guarded call and this module gains a tested adapter; until then the refusal is
 * the correct behaviour.
 */
import { EngineeringContractError } from '../engineering/contracts.js';

export const WORKBENCH_EXECUTION_ADAPTERS = Object.freeze([
  Object.freeze({
    id: 'not-connected',
    label: 'No adapter connected',
    connected: false,
    capabilities: Object.freeze([]),
    note: 'Records only. Assigning a task to this adapter starts nothing.',
  }),
  Object.freeze({
    id: 'tgg-devspaces',
    label: 'TGG DevSpaces',
    connected: false,
    capabilities: Object.freeze(['isolated-workspace', 'process', 'files']),
    note: 'Declared for a future slice. The DevSpaces runtime is not built and nothing here calls it.',
  }),
]);

export const EXECUTION_ADAPTER_IDS = Object.freeze(
  WORKBENCH_EXECUTION_ADAPTERS.map((adapter) => adapter.id),
);

export const EXECUTION_UNAVAILABLE_MESSAGE =
  'Task execution is unavailable: no runtime adapter is connected. A task record is a governed plan; recording it starts nothing.';

/** What the page may show: the boundary as it actually is, with no claim of a run. */
export function executionBoundary() {
  return {
    available: false,
    adapter: 'not-connected',
    reason: EXECUTION_UNAVAILABLE_MESSAGE,
    adapters: WORKBENCH_EXECUTION_ADAPTERS.map((adapter) => ({
      id: adapter.id,
      label: adapter.label,
      connected: adapter.connected,
      capabilities: [...adapter.capabilities],
      note: adapter.note,
    })),
  };
}

export function getAdapter(adapterId) {
  return WORKBENCH_EXECUTION_ADAPTERS.find((adapter) => adapter.id === adapterId) || null;
}

/**
 * The single refusal point. Every execution path must call this first, so a
 * future adapter cannot be wired in by accident from a view layer.
 */
export function assertExecutionAvailable({ taskId = null } = {}) {
  const boundary = executionBoundary();
  if (!boundary.available) {
    throw new EngineeringContractError(
      'execution_unavailable',
      `${EXECUTION_UNAVAILABLE_MESSAGE}${taskId ? ` Requested for task ${taskId}.` : ''}`,
    );
  }
  return boundary;
}
