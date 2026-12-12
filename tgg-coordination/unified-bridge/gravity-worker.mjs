/**
 * TGG Gravity — Durable worker coordinator for Android/Termux and desktop runners.
 */
import { DurableTaskQueue } from './durable-queue.mjs';

export class GravityCoordinator extends DurableTaskQueue {
  heartbeat(workerId) {
    const worker = this.workers.get(workerId);
    if (!worker) throw new Error(`Unknown worker: ${workerId}`);
    worker.lastHeartbeat = new Date().toISOString();
    this._persist();
    return worker;
  }
}
