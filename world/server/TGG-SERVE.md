# TGG Serve: private local planning

The TGG Server CLI reuses the existing #667 disposable Studio and the scoped
host/pad claim model. TGG Deploy already owns app builds, and the separate
TGG Cloud private artifact shelf is not a traffic relay. First slice:
JSON-only planning, status, and a revoke recipe. No provider connection,
network configuration, listener, file upload, external storage or runtime
game controls. There is no apply command or private-to-public switch.

Provide a JSON request with app `disposable`, origin (exact private
`https://…​.ts.net:<non-default-port>` with no path), a different high
`loopbackPort`, `seconds` (30–300), and `inventory` with
`source: "operator-observation"`, `observedAt` (epoch milliseconds), and
numeric arrays `httpsPorts` and `loopbackPorts`. The inventory is supplied by
the operator; it cannot verify actual reachability or effective policy.

```sh
node world/server/cli.mjs tgg-serve plan < local-request.json
node world/server/cli.mjs tgg-serve status < local-proposal.json
node world/server/cli.mjs tgg-serve revoke < local-proposal.json
node world/server/cli.mjs tgg-funnel
```

Save the plan output yourself if you want to reuse it. Status validates a
proposal, never reports a live route, and distinguishes expiration. Revoke
prints a recipe only. The Funnel command exits disabled without reading
input. Reusing occupied ports, the default and Funnel-capable HTTPS ports,
or the known Studio Cloud and TGG CONNECT loopback ports is rejected.

A future live test requires separate approval and proof that only the
approved phone and Studio host can reach a dedicated port, that management
cannot be reached through it, and that expiry cleanup is arranged.
Planning expiry does not stop a live route; use Take Back, revoke the
scoped claims, and remove only the exact temporary mapping.
