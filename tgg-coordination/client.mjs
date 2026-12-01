/**
 * TGG Coordination Provider client SDK.
 * This SDK speaks only to the TGG-owned coordination API; it does not
 * silently fall back to FreeBuff, local files, or another provider.
 */
export class TggCoordinationClient {
  constructor({ baseUrl = process.env.TGG_COORDINATION_URL, token = process.env.TGG_COORDINATION_TOKEN, timeoutMs = 5000 } = {}) {
    if (!baseUrl) throw new Error('tgg_coordination_url_required');
    if (!token || token.length < 32) throw new Error('tgg_coordination_token_required');
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.token = token;
    this.timeoutMs = timeoutMs;
  }

  async request(path, { method = 'GET', body } = {}) {
    try {
      const response = await fetch(this.baseUrl + path, {
        method,
        headers: { authorization: 'Bearer ' + this.token, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const data = await response.json().catch(() => ({ ok: false, error: 'invalid_provider_response' }));
      return { ...data, http_status: response.status, ok: response.ok && data.ok === true };
    } catch (error) {
      return { ok: false, error: 'tgg_coordination_unreachable', detail: error?.name === 'TimeoutError' ? 'timeout' : 'network_error' };
    }
  }

  capabilities() {
    return this.request('/v1/leases');
  }

  acquire({ resource, owner, ttl_ms = 30000, idempotency_key } = {}) {
    return this.request('/v1/leases/acquire', { method: 'POST', body: { resource, owner, ttl_ms, ...(idempotency_key ? { idempotency_key } : {}) } });
  }

  status(resource) {
    return this.request('/v1/leases/' + encodeURIComponent(resource) + '/status');
  }

  renew({ resource, owner, lease_id, fencing_token, ttl_ms = 30000, idempotency_key } = {}) {
    return this.request('/v1/leases/' + encodeURIComponent(resource) + '/renew', {
      method: 'POST',
      body: { owner, lease_id, fencing_token, ttl_ms, ...(idempotency_key ? { idempotency_key } : {}) },
    });
  }

  release({ resource, owner, lease_id, fencing_token, idempotency_key } = {}) {
    return this.request('/v1/leases/' + encodeURIComponent(resource) + '/release', {
      method: 'POST',
      body: { owner, lease_id, fencing_token, ...(idempotency_key ? { idempotency_key } : {}) },
    });
  }
}
