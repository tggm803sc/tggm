# TGG World 2027: playable completion backlog

One game, built under `world/` from official GitHub main. Retain the existing campaign, saves and art direction. Visual inspection, continuous normal input, and physical device measurements are different evidence. A passing build does not close a workstream.

| # | Workstream | Next release gate |
|---|---|---|
| 01 | Family home | Walk every room, patio, porch and driveway. Finish the garage and missing rooms without blocking Moving Day. |
| 02 | Family life | Preserve repeat visits and named conversations; add visible meals, sleep and activity cycles with correct positioning. |
| 03 | Chester streets | Inspect driveway, sidewalk crossings and SC-9 join under normal walking/driving, then expand the lived-in blocks. |
| 04 | Interstate | Drive both ways; verify the Rock Hill ramps, merges, crossings, terrain and signs from driver view. |
| 05 | Regional network | Drive Chester–721 East–Meridian–airport and return. Link the remaining venues and communities by roads or doors. |
| 06 | Geographic grounding | Publish source and license for each real-data tile; document compression. Confirm road ordering and regional landmarks. |
| 07 | Streaming | Preload adjacent playable areas and preserve speed, pose, traffic and state across seams without replacing missing roads with travel menus. |
| 08 | Moving Day | Play all normal-control steps, including physical unload and furnishing, and resume mid-stage. |
| 09 | Apartment building | Walk the lobby, hall, stairs and lift; check access and lease persistence for supported units. |
| 10 | Unit 2B interiors | Inspect bedroom/duvet, bath, kitchen, studio and living area in rendered pixels and under collision. |
| 11 | Household actions | Verify repeatable sleep, seat/stand, meals, bathroom, cleaning, TV and wardrobe interactions on the skinned avatar. |
| 12 | Build & Buy | Place, rotate, move, sell and reload furniture and finishes; verify collision and walkable approaches survive edits. |
| 13 | Meridian | Walk and drive continuous streets and public spaces; prove significant buildings are grounded and usable. |
| 14 | Businesses | Bring stores and services online one playable storefront at a time with staff, hours, entry and real transactions. |
| 15 | Entertainment | Complete an earning loop through recording, distribution and venues before expanding other careers and ownership. |
| 16 | Vehicles | Verify distinct cabins, working lights, seats, doors, ownership, fuel, parking and customization through normal input. |
| 17 | Traffic | Prove merging, junction right-of-way, parking and vehicle continuity at a district seam. |
| 18 | Humans | Keep player and nearby NPCs fully 3D through walking, running, seating, driving and daily actions. Inspect in-game. |
| 19 | Living intelligence | Extend routine persistence and relationships to shopping, employment and travel; budget distant simulation. |
| 20 | Environment | Compare indoor/outdoor and day/night rain, visibility, shadows, fog and mobile road finish. |
| 21 | Economy | Verify needs, wages, bills, rent, transactions and career effects in a single save. |
| 22 | Phone OS | Route across existing road links; verify arrival, turn guidance, contacts, business apps and reload behavior. |
| 23 | Android | Profile the BLU handset separately from browser emulation; budget player/NPC, sky, shadows, HUD, traffic, memory and distant geometry. |
| 24 | Acceptance | Record continuous routes, interiors, district save/reload, population pressure and proxy LOD pixels. Audit skipped fixtures. |
| 25 | Release | Exact-head CI, verified merge, Pages build SHA and service-worker revision. Keep the private preview separate and preserve rollback. |

## Test audit

The three skipped tests on a fresh clone all depended on the ignored generated
`public/assets/world/tgg.textured-block/1.0.1` delivery: texture slots resolving,
a corrupt embedded PNG refusing to mount, and a missing image index refusing
as malformed. The loader tests now use the checked-in authored block when the
generated package is absent, through the same loader, HTTP and ledger path.
When the generated delivery is present, the tests still use its optimized bytes.
This does not certify the packaged export on a fresh checkout.

## Regional scene inventory

[Regional inventory](TGG-WORLD-REGIONAL-INVENTORY.json) enumerates the six wired
scene builders, authored rooms, physical road links, mapped roads, doors,
interaction anchors, seats and geography provenance. Refresh it from the
repository with `node world/scripts/inventory-regional-world.mjs world/docs/TGG-WORLD-REGIONAL-INVENTORY.json`.
Source inventory does not establish every room, business, southbound stop
or stream seam is finished. Browser inspection and normal-input playthrough
remain separate gates.
