# TGG Live Mode review (draft)

This module is an opt-in, pure reviewer for existing TGG World data, not another game or wallet. It is not wired into the production HUD, saves, clocks, character movement or Unreal. It returns recommendation/quote objects only. No payments, stock commitments, inferred movement or skill credit.

- **Seat choice:** Uses the existing room validator, furniture slots and native browser foot-collision/short seat approach validator. Existing scene colliders and current player stand location must be supplied. Energy, comfort and stress use the real 0–100 needs conventions; hunger/hygiene/other interaction needs are deliberately not claimed. A recommendation does not mean the character has walked.
- **Boutique:** Explicit review assumptions (stock count, wholesale unit cost, markup, visitor count), one eligible owned property and authentic catalog display. Deterministic visitor decisions; finite inventory, gross sales less cost-of-goods. Stock is hypothetical, neither objects nor store stock are changed. Storefront's existing career income is separate.
- **Royalties:** Existing release formula and ledger are the sole reference. A unique track/day ID yields a single statement; existing ledger entries aren't counted in estimate totals. Historic ledger retention means a missing entry is not proof that anything is owed. Never invokes the existing settlement function.
- **Power:** Clearly labeled scenario estimate using explicit assumed operating hours/rate and fixture use labels; omitted/unknown wattages counted. No tax, utility bill, or payment applied.

Run the focused tests with `node --test world/test/tgg-live-mode-review.test.js`. Hosted evidence does not certify native Unreal, physical NPC motion, a deployed UI or a production save.

## Route extension

A bounded 0.25 m four-neighbor A* graph can propose a collision-swept route from a supplied stand position to the selected actual seat’s clear approach. It rejects an occupied seat, blocked start, sealed wall, missing scene data and excessive grid size. The explicit rectangular floor bounds are from the caller, and actual terrain support, door state changes, animation and walking are not verified by this report.

Next integration: add a read-only dashboard to the existing Live/Build Buy interaction surface, use a disposable scene with actual ground-support data for physical walking, then guest shoppers/producers with explicit reservations and stock checkouts acknowledged by the existing career authorities. Named lot checkpoints need the existing disposable save-slot integration and must not be a second production save writer. No physical shopper/guest arrival, stock payment, utility tax, skill credit, save-slot UI or runtime lifecycle is implemented in this draft.
