import { TggCoordinationClient } from '../tgg-coordination/client.mjs';

/**
 * Adapts the TGG-owned coordination provider to TGG FLOW's L1 mutex shape.
 * No fallback is performed: when selected, provider errors remain failures.
 */
export class TggCoordinationMutexClient {
  constructor({ baseUrl = process.env.TGG_COORDINATION_URL, token = process.env.TGG_COORDINATION_TOKEN } = {}) {
    this.client = new TggCoordinationClient({ baseUrl, token });
  }

  async acquire({ resource, ttlMs = 30000, agentId } = {}) {
    const result = await this.client.acquire({ resource, owner: agentId, ttl_ms: ttlMs });
    if (!result.ok || !result.lease) return { ok: false, error: result.error || 'tgg_coordination_acquire_failed' };
    return {
      ok: true,
      fence_token: String(result.lease.fencing_token),
      lease_id: result.lease.lease_id,
      holder: result.lease.owner,
      expires_at: result.lease.expires_at,
      source: 'tgg-coordination',
    };
  }

  async verify({ resource, owner } = {}) {
    const result = await this.client.status(resource);
    if (!result.ok) return { verified: false, reason: result.error || 'tgg_coordination_status_unavailable' };
    if (result.status === 'free') return { verified: true, status: 'free', holder: null, fence_token: null, source: 'tgg-coordination' };
    if (result.status !== 'held' || !result.lease) return { verified: false, reason: 'tgg_coordination_status_invalid' };
    return {
      verified: true,
      status: 'held',
      holder: result.lease.owner,
      fence_token: String(result.lease.fencing_token),
      lease_id: result.lease.lease_id,
      expires_at: result.lease.expires_at,
      source: 'tgg-coordination',
      owner_matches: result.lease.owner === owner,
    };
  }

  async release({ resource, owner, fence_token } = {}) {
    const status = await this.verify({ resource, owner });
    if (!status.verified) return { ok: false, error: status.reason || 'tgg_coordination_status_unverifiable' };
    if (status.status === 'free') return { ok: true, expired_or_already_released: true, source: 'tgg-coordination' };
    if (status.holder !== owner || status.fence_token !== String(fence_token)) {
      return { ok: false, error: 'tgg_coordination_lease_not_owned' };
    }
    const result = await this.client.release({
      resource,
      owner,
      lease_id: status.lease_id,
      fencing_token: Number(fence_token),
    });
    return result.ok ? { ok: true, source: 'tgg-coordination' } : { ok: false, error: result.error || 'tgg_coordination_release_failed' };
  }
}
