# TGG Projects

TGG Projects is the TGG-owned project registry, durable checkpoint ledger and unified project dashboard.

It tracks TGG Source, TGG CONNECT, TRU GO GETTA WORLD, TGG Runtime, TGG Cloud, TGG CI, TGG Creator OS, TGG Game Studio, TGG VFX, TGG Avatar Maker, TGG Recording Studio, TGG Higgsfield and TGG App.

## Capabilities
- canonical project registry
- durable snapshots, assets and source-service events
- sealed Save Everything manifests and latest-save pointers
- SHA-256 verification for saved repository bundles
- Source, CONNECT, Higgsfield and CI dashboard bridges

Default port: `10020`; default data root: `/data/tgg-projects`.

Start the complete local TGG platform with `npm run tgg:platform:start`. This starts Projects, Source and Deploy together, builds TGG OS/Hub and browser TGG World as separate releases, then runs live API certification.

The local launcher binds Projects to loopback. Its current REST API is a trusted-local service, not a public multi-user endpoint; do not expose it directly to the internet before the TGG identity and authorization gateway is complete.
