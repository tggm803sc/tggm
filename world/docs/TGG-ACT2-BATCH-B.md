# Act II Batch B — Midnight Rivals, Convoys and Storefronts

These are optional TGG World side activities in the existing career. They do not gate the opening or replace regular routes. All stakes, music rights, payouts, characters and conveyance in the new activities are fictional. No real recordings, licensed game assets, real-money exchanges or external services are involved.

- **Midnight Rivals:** Open Garage on the TGG Phone, then the Exit 78 trial and the Midnight Rivals options. The wager is explicitly confirmed before staging. Only eligible extra customized cars or the listed fictional stem rights can be staked; the required career car is protected. This is the existing Exit 78 closed course with an optional rolling start, not a change to normal I-77 traffic. A verified pre-wager copy is scoped to the career slot and is downloadable from Midnight Rivals; it never rolls back a career automatically. Settle a completed round once; a refused or stale save cannot transfer a stake.
- **Convoy:** Open the TGG Phone’s Convoy app for Master-Tape Escort or Paparazzi Escape. The rendered driving challenges are authored closed-course set pieces, not routes or shortcuts in the real city or the free-roam map. Watch convoy integrity and rival camera pressure, choose a route, and follow the game’s lane and pace indicators. Completing and filing a valid receipt pays once per mission in that career.
- **Storefronts:** Use the TGG Phone to choose a vacant property and confirm its price plus conversion cost. The three options are TGG Sneaker Boutique, Recording Studio and Nightclub. Each has an authored interior using TGG’s existing Build/Buy Pro tools. Layouts are separate from the rental apartment; income is posted once per city day, with a bounded catch-up collection for elapsed days.

## Local verification

From `world/`, install the locked dependencies with `npm ci`, then run `npm test` and `npm run build`. Install Chromium with `npx playwright install --only-shell chromium` if the Playwright browser is missing. Serve the production bundle with `npx vite preview --host 127.0.0.1 --port 48742 --strictPort` and run:

```sh
node scripts/accept-act2-batch-b.mjs http://127.0.0.1:48742/world.html
```

The acceptance runner uses disposable browser contexts, blocks off-origin requests, and starts fresh careers. Any use of synthetic offers, clock, wallet or scene setup is a test fixture, not proof of an uninterrupted Act II playthrough. The build does not establish physical-device support or a live deployment.
