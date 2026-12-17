# Local co-op in TGG Server

The normal TGG Server and official World production build keep rooms off. The
local-only verifier uses your existing static World build writer and the same staged room service as the Vite development proof. It does not use a
Vite server. Both local browser clients load the game from the application
origin, where the management API and panel remain unavailable. Room state is
temporary. The verifier's control-plane fixture bearer is not passed to either
browser or printed.

From the existing world folder, build the explicitly opted-in candidate with
`TGG_COOP=1 npm run build` (PowerShell: `$env:TGG_COOP = '1'; npm.cmd run build`). Then run
`node scripts/check-tgg-server-local-coop.mjs dist private-coop-tgg-server.png`.
Use the existing Playwright installation. The verifier starts the existing TGG
Server only on an unprivileged loopback port for the test and removes its own
temporary deployment on exit. This is a two-client local test, not a service to
leave running.

The optional constructor callback is refused unless the bind is literal
127.0.0.1 and the application and control origins are distinct and exact. The
route checks Host, Origin, the direct loopback connection, and JSON POST and
rejects proxy headers and browser management credentials. No remote, forwarded,
LAN, Internet or phone hosting is supported by this candidate. Private access for
two different devices and a release environment require separate acceptance.

## Slice 5 standalone package

For the packaged game (no Vite or management service), see
[Slice 5 localhost instructions](../SLICE-5-LOCALHOST.md). It serves only the
built game and opt-in rooms on a literal loopback origin. Simulated 32-player
load is spread across private rooms with no more than four seats each, not a
32-player room or proof of public network capacity.
