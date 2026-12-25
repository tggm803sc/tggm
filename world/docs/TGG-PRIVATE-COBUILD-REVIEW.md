# TGG private co-build review contract (v1)
   
Existing co-op room authority already authenticates room members, uses timed presence pulses, separates guest visuals from solo saves, and supports moderation. This isolated contract reuses that authority and existing canonical Build/Buy `validateRoom` for an empty, disposable Family House furnishing board. **No actual game furniture, account, career save, inventory, cash, file, endpoint, or public room changes.** The HTTP `COOP_ROUTE` whitelist is unchanged and default `createCoopRooms()` cannot dispatch review operations.

An explicitly created in-process review host can call `createCoopRooms({reviewAuthority:createCoBuildReviewAuthority()})`. This is not installed or called by the browser/runtime. No network server is needed. Only direct authenticated room dispatch is exercised.

## Protocol

Each command has `format:"tgg.coop-build-review.v1"`, existing `room` and `member` credentials; responses never return membership credentials. The authority gets its actor/host/scene data from the existing room, not caller-claimed identities. `review-start` accepts exactly the supported unit `family-living`, only a live on-foot city-room host in `scene-family-home`. It generates an empty canonical blueprint and a room-scoped review ID. No solo or live layout is read.

- `review-view`: specific reviewId, owner-approved viewer or editor, live presence and no host block.
- `review-grant`: owner only; explicit peer ID from existing roster, role viewer/editor/none. Grant requires peer's live on-foot same-scene presence; revoke works even away. Leaving, expiry and blocking revoke or close; unblock does not restore.
- `review-edit`: owner/editor; `change` kind add/move/remove. Quarter-metre coordinates, cardinal rotations, listed catalog IDs and existing swatches; strict fields, finite bounded values and canonical room validation. No arbitrary scripts or file/path/save/cash fields. Max 16 review placements.
- `review-close`: owner only, destroys board; host migration never inherits the old review.
- `review-export`: owner only, exact baseVersion and explicit `approveReviewExport:true`; returns a data-only review package, canonical blueprint SHA-256 and bounded last 32 receipt hashes. No file creation or applying it. Final collision/scene tests and separately approved Save/Build ownership required.

Every mutation requires exact `reviewId`, `baseVersion`, and strictly next per-participant `sequence`. A concurrent stale, duplicate or skipped command is rejected, never consumed. A rejected invalid layout leaves both version and sequence unchanged. Accepted changes increment authoritative version and create a deterministic hash receipt. Old review IDs cannot control new boards. Resume rotates existing credentials and requires another same-scene pulse before any access. No token or profile data beyond existing room alias/outfit visibility is exposed.

This v1 is a review-only contract, not a multiplayer construction UI or network release. Next phase would be an independently reviewed private UI and real physical two-client test on disposable accounts, then explicit host-only apply gate using the real authored scene collider and gameplay checks. Do not enable a public route or apply a review to a real save.
