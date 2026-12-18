# TGG Coordination Provider Client SDK

Import `TggCoordinationClient` from `tgg-coordination/client.mjs` in a TGG service.

```js
import { TggCoordinationClient } from './tgg-coordination/client.mjs';

const coordination = new TggCoordinationClient({
  baseUrl: process.env.TGG_COORDINATION_URL,
  token: process.env.TGG_COORDINATION_TOKEN,
});

const acquired = await coordination.acquire({
  resource: 'tgg-project:my-project',
  owner: 'tgg-flow-worker-01',
  ttl_ms: 30_000,
  idempotency_key: 'task-123-acquire',
});
if (!acquired.ok) throw new Error(acquired.error);

// Carry both the lease ID and fencing token with every mutation.
const renewed = await coordination.renew({
  resource: acquired.lease.resource,
  owner: acquired.lease.owner,
  lease_id: acquired.lease.lease_id,
  fencing_token: acquired.lease.fencing_token,
  ttl_ms: 30_000,
});
if (!renewed.ok) throw new Error(renewed.error);

await coordination.release({
  resource: acquired.lease.resource,
  owner: acquired.lease.owner,
  lease_id: acquired.lease.lease_id,
  fencing_token: acquired.lease.fencing_token,
});
```

The client has no fallback behavior. Missing configuration, authentication errors, timeouts, and provider errors remain explicit failures. It never pretends a local lock is a TGG Coordination lease.
