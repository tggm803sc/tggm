# TGG Pro Wrestling: World Collide — Phase 1 (0.2.0)
Original offline wrestling vertical slice. Open index.html directly in a hardware-accelerated browser.
No network, music, real-world promotion assets or account required. Local storage uses only
`tgg-ring-2027-v1`; existing TGG World career saves are not opened or changed.

## Play
Choose a territory and combat style, wrestlers and stipulation. WASD/arrows move; J strikes; K grapples;
I uses a momentum-powered signature, L covers, Shift guards and Space dodges. Touch and gamepad mappings
are provided. Arcade speeds up action; precision timing rewards grapples near the beat; underground
increases damage (not yet weapon/environment physics). Tactical opens promotion booking.
The gauntlet is three sequential opponents, not simultaneous local multiplayer. Promotion mode books
up to three matches and calculates revenue; career has XP, credits and training.

## Shared runtime
The canonical contract is `game/contracts/tgg-wrestling-v1/wrestling.v1.json`. The HTML embeds the exact
contract for offline operation; the contract test prevents drift. The deterministic fixed-tick integer
simulation exercises multi-actor collisions, finisher gates and ring-out elimination separately from
the real-time browser game. Three.js adapter creates a disposable ring and consumes millimeter snapshots;
the standalone front end uses its own small WebGL renderer. The portable C++ kernel implements the same
collision/ring-out/finisher primitive and is a candidate for an opt-in UE adapter, NOT an Unreal module.
Do not register a module, switch Unreal startup, or edit tgg.life.v1 or personal saves until the owning
branch is handed off. The territory selector is not yet physical travel in TGG World. No deployed or
native gameplay, couch co-op, custom arenas or 6-sided ring claimed.

## Tests
From the repository root:
```
node --test game/contracts/tgg-wrestling-v1/contract.test.mjs
g++ -std=c++17 game/contracts/tgg-wrestling-v1/native-kernel.test.cpp -o /tmp/tgg-kernel
/tmp/tgg-kernel
npm ci --prefix world --ignore-scripts
node --test world/games/tgg-world-collide/three-adapter.test.mjs
node world/games/tgg-world-collide/browser.test.mjs
```
The isolated workflow writes screenshot and SHA-256 scorecard receipts. Do not mark gameplay as
PLAY-TESTED without a successful browser job and receipt. No merges/deployments.
