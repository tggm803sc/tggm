# TGG Provider Network — Directory Foundation

This folder establishes a first-party TGG provider descriptor and process-local discovery/health utility.

## Current components

- `directory.mjs`: validates TGG-owned provider descriptors, registers service instances, accepts instance-bound heartbeats, filters by capability, and probes health endpoints.
- The directory deliberately does **not** claim to be a shared or durable registry. Its state is process-local and disappears when the process exits.

## Safety boundaries

- Only descriptors with `owner: "TGG"` are accepted.
- Provider URLs must be HTTP(S) origins without embedded credentials, query strings, or fragments.
- Health paths must be absolute local paths and cannot contain traversal segments.
- Health status is observational only. It is not a lock, leader-election, failover, or authorization decision.
- A provider must not be marked HA merely because it is listed or healthy.
- Production shared discovery still requires durable shared storage, authenticated service identity, TLS, access policy, and multi-instance tests.

## Coordination provider status

TGG Coordination is the first implemented provider. Its current JSON storage is durable on one host and serialized by one active authority process. It supports multiple HTTP clients but is **not multi-host HA**. Do not deploy multiple coordination authority instances against the same JSON file.

## Next production gates

1. Transactional shared database adapter and schema migrations.
2. Service identity and rotation for internal credentials.
3. Authenticated directory API and durable registration/heartbeat state.
4. TLS deployment, backups, monitoring, and restore drills.
5. Two-host contention and failover certification before advertising HA.
