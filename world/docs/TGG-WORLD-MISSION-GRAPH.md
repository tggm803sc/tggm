# TGG World — Mission Dependency and Unlock Graph

**Status:** design document + machine-readable graph. **No runtime file changed.**
**Scope:** the 13 existing missions, the three runtime chapters, Act 1's five chapters, the seven career ladders and their Act 3/4 chapters, and the proposed Act 3.6 → Act 5 chain.
**Machine-readable twin:** [`docs/TGG-WORLD-MISSION-GRAPH.json`](TGG-WORLD-MISSION-GRAPH.json) — 13 mission nodes, 18 chapter nodes (3 runtime, 5 Act 1, 10 proposed), 7 ladders, 14 career chapters, 5 asset nodes, 72 edges, 14 conflicts.
**Purpose:** make prerequisite conflicts visible *before* Act 4 is written, so Act 4 does not inherit an order nobody chose.
**Decisions:** D1–D5 are **accepted** and recorded in §7. Act 4 is written against this contract in [`docs/TGG-WORLD-ACT4-SCREENPLAY.md`](TGG-WORLD-ACT4-SCREENPLAY.md). D6 stays open for Act 5.

---

## 0. Scope and sources

### 0.1 What this document is

A graph of what must happen before what, in three layers:

| Layer | What it answers | Authority |
| --- | --- | --- |
| **Recorded** | what the data *says* should unlock what (`mission.unlocks`, `progress.missionsUnlocked`) | `src/world/data/story.js`, `src/world/save.js` |
| **Enforced** | what the game *actually* stops the player from doing | `src/world/auto-route.js`, `src/world/career-loops.js`, `src/world/game/session.js` |
| **Proposed** | what Acts 1, 3.6, 4 and 5 need in order to make sense | `docs/TGG-WORLD-STORY-BIBLE.md`, `docs/TGG-WORLD-CAREER-STORYLINES.md`, `docs/TGG-WORLD-ACT1-SCREENPLAY.md` |

The three layers do not agree. That disagreement is the finding, and §6 is the register.

### 0.2 What this document is not

- It is not a runtime change. Nothing imports `TGG-WORLD-MISSION-GRAPH.json`; no mission, scene, save field, career or flag was edited.
- It is not a mission redesign. Every mission id, order, objective, reward, unlock and branch below is copied from `story.js` as it stands.
- It is not a promise that the recorded order is the intended order. Where the record looks wrong, the conflict is listed rather than silently corrected.

### 0.3 Sources

| Source | What was taken from it |
| --- | --- |
| `src/world/data/story.js` | 3 chapters, 13 missions, orders, givers, locations, `unlocks`, branch ids, scene ids |
| `src/world/save.js` | new-save seed (`missionsUnlocked`), `applyMissionResult` union, `districtsUnlocked` |
| `src/world/auto-route.js` | the only derived prerequisite rule (`prerequisitesMet`) |
| `src/world/generators.js` | a second, independent prerequisite derivation (`missionPrerequisites`) |
| `src/world/continuity.js` | which parts of `unlocks` are validated |
| `src/world/main.js` | district unlocks hardcoded outside mission data |
| `src/world/day4-missions.js` | where mission branch choices actually write flags |
| `src/world/career-loops.js` | 7 ladders × 3 gigs, `unlockAt`, milestones, lock enforcement |
| `src/world/careers.js` | rank gates that read story flags |
| `docs/TGG-WORLD-STORY-BIBLE.md` | five-act outline, chapter 3.6 and Acts 4–5, decision ledger |
| `docs/TGG-WORLD-CAREER-STORYLINES.md` | seven Act 3 chapters, seven Act 4 chapters, 41 career choice flags |
| `docs/TGG-WORLD-ACT1-SCREENPLAY.md` | 25 scenes, five chapters, 17 flags, the 1.5.3 exit |

### 0.4 Reading an edge

Every edge points **backwards**: `from` is the later thing (or the thing being unlocked), `to` is what it needs (or the mission that records the unlock). `m1-02 → m1-01` reads "m1-02 needs m1-01".

| Edge kind | Meaning | Enforced today? |
| --- | --- | --- |
| `requires` | hard prerequisite; `from` should not be playable before `to` | only for the derived mission chain and the career ladder |
| `records-unlock` | `from` is the string `to.unlocks` writes into `progress.missionsUnlocked` | **no** — written, never read (CG-01) |
| `optional` | chapter can be skipped without breaking the spine | n/a |

### 0.5 Node kinds

| Kind | Id shape | Count | Status |
| --- | --- | --- | --- |
| `mission` | `m<act>-<nn>-<slug>` (runtime) | 13 | playable |
| `chapter` (runtime) | `ch1-arrival`, `ch2-signal`, `ch3-room-808` | 3 | playable |
| `chapter` (Act 1) | `ch-a1-01` … `ch-a1-05` | 5 | scripted, not built |
| `chapter` (proposed) | `ch-a3-06`, `ch-a4-01` … `ch-a4-05`, `ch-a5-01` … `ch-a5-04` | 10 | outlined |
| `career-ladder` | `ladder-<careerId>` | 7 | playable |
| `career-chapter` | `cc-a3-<careerId>`, `cc-a4-<careerId>` | 14 | proposed |
| `unlock-asset` | `district-*`, `vehicle-*`, `landmark-*`, `studio-session-tool` | 5 | recorded, read by nothing |

All `ch-a*`, `cc-a*` and `ladder-*` ids are **new naming only**. No runtime id changes. If a build later wants different ids, the JSON is the only place to change them.

---

## 1. What actually gates play today

### 1.1 The six surfaces

| # | Surface | File | What it does |
| --- | --- | --- | --- |
| 1 | New-save seed | `save.js:50` | `missionsUnlocked: ['m1-01-deadline-gate-9']` — one mission is open from character creation |
| 2 | Completion union | `save.js:168` | unions `rewards.unlocks` into `progress.missionsUnlocked` |
| 3 | Mission → rewards bridge | `main.js:243-258` | passes `mission.unlocks` plus two **hardcoded** districts: `studio-row` after `m1-01`, `midtown` after `m1-03` |
| 4 | Story menu | `src/world/ui/menu.js:103-127` | lists every mission by chapter; shows **Play** for any `status: 'implemented'` mission, checked only against `missionsCompleted` to decide Play vs Replay |
| 5 | Phone catalogue | `src/world/phone.js:343-350` | marks every implemented mission `available`; `startMission` (`session.js:795-800`) validates only that the id exists |
| 6 | Auto-Route | `auto-route.js:13-24` | derives prerequisites from chapter + order and sets each card's `available` flag |

### 1.2 Verdict

Only two orderings are actually enforced:

1. **The career ladder.** `applyCareerActivity` (`career-loops.js:493+`) refuses a gig that is still locked (`unlockAt`) or already completed, so gig 1 → 2 → 3 cannot be skipped. This is real.
2. **Auto-Route's derived mission chain.** It is a *card availability* flag, not a door. The menu and the phone start any implemented mission directly, so a determined player can play `m3-04-signature` as their first mission.

`progress.missionsUnlocked` is **write-only**. Nothing in `src/` reads it. It records intent; it does not gate.

`progress.districtsUnlocked` is **also write-only**. Nothing in `src/` reads it either, so every district is reachable from the first frame.

### 1.3 What that means for Act 4

Adding `unlocks: ['ch-a4-01']` to `m3-04-signature` would change nothing. Act 4 would be reachable from a fresh save on day one, exactly as Act 3 is today. Before Act 4 is written, one of these must be chosen:

- **(A)** accept menu-accessible chapters and stop describing `unlocks` as a gate (cheapest, weakest);
- **(B)** add one shared prerequisite check and use it in the menu, the phone and Auto-Route (one function, no save change, derives from `missionsCompleted`);
- **(C)** add a real gate flag per chapter (needs the flag store, still no save-format change).

This is decision **D1** in §7.

---

## 2. The 13-mission spine

### 2.1 Graph as built

```
(ch-a1-05 First Night)
        │  PROPOSED edge, no mechanism (CG-07)
        ▼
m1-01 Deadline at Gate 9 ──records──▶ m1-02 · district-studio-row · vehicle-cargo-van
        │
        ▼
m1-02 The Room ────────────records──▶ m1-03 · studio-session-tool
        │
        ▼
m1-03 Play It for the City ─records──▶ m1-04 · landmark-neon-room · landmark-the-current
        │
        ▼
m1-04 First Drop ──────────records──▶ ch2-signal        ◀── chapter only, no m2-01 (CG-03)
        │
        ▼
m2-01 Crown Offer ─────────records──▶ m2-02
        │
        ▼
m2-02 The Vault Set ───────records──▶ m2-03
        │
        ▼
m2-03 Harborline Money ────records──▶ m2-04
        │
        ▼
m2-04 Flats Invite ────────records──▶ ch3-room-808      ◀── chapter before m2-05 finishes (CG-03)
        │
        ▼
m2-05 Depot Session ───────records──▶ m3-01
        │
        ▼
m3-01 The Split ───────────records──▶ m3-02
        │
        ▼
m3-02 Live at The Current ─records──▶ m3-03
        │
        ▼
m3-03 Meridian Sound ──────records──▶ m3-04
        │
        ▼
m3-04 Signature ───────────records──▶ (nothing)
```

### 2.2 Mission table

`requires` is the enforced/deduced prerequisite; `records` is the literal `unlocks` array.

| # | Mission | Ch | Order | Giver | `locationId` | Scene | Requires | Records | Branch flags |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `m1-01-deadline-gate-9` | `ch1-arrival` | 1 | `tariq-vaughn` | `runway` | `scene-airport` | *entry; seeded unlocked* | `m1-02`, `district-studio-row`, `vehicle-cargo-van` | — (call choices move trust and reputation only) |
| 2 | `m1-02-the-room` | `ch1-arrival` | 2 | `maya-osei` | `studio-row` | `scene-studio` | `m1-01` | `m1-03`, `studio-session-tool` | — |
| 3 | `m1-03-play-it-for-the-city` | `ch1-arrival` | 3 | `zara-kade` | `studio-row` | `scene-district` | `m1-02` | `m1-04`, `landmark-neon-room`, `landmark-the-current` | — |
| 4 | `m1-04-first-drop` | `ch1-arrival` | 4 | `rome-castellanos` | `the-vault` | `scene-venue-the-vault` | `m1-03` | `ch2-signal` | `independent` / `crown-deal` / `crown-pending` |
| 5 | `m2-01-crown-offer` | `ch2-signal` | 1 | `rome-castellanos` | `the-vault` | `scene-venue-the-vault` | `m1-04` (derived) | `m2-02` | `crown-signed` / `crown-countered` / `crown-walked` |
| 6 | `m2-02-the-vault-set` | `ch2-signal` | 2 | `rome-castellanos` | `the-vault` | `scene-venue-the-vault` | `m2-01` | `m2-03` | `vault-encore` / `vault-walkoff` |
| 7 | `m2-03-harborline-money` | `ch2-signal` | 3 | `skye-adeyemi` | `studio-row` | `scene-venue-the-current` | `m2-02` | `m2-04` | `harborline-*` family (5) |
| 8 | `m2-04-flats-invite` | `ch2-signal` | 4 | `juno-reyes` | `salt-flats` | `scene-district` | `m2-03` | `ch3-room-808` | `flats-clean` / `flats-card` |
| 9 | `m2-05-depot-session` | `ch2-signal` | 5 | `nia-bellamy` | `west-depot` | `scene-venue-west-depot` | `m2-04` | `m3-01` | `depot-crew` / `depot-solo` / `depot-walk` |
| 10 | `m3-01-the-split` | `ch3-room-808` | 1 | `nia-bellamy` | `studio-row` | `scene-venue-neon-room` | `m2-05` (derived) | `m3-02` | `split-even` / `split-major` / `split-bought` |
| 11 | `m3-02-live-at-the-current` | `ch3-room-808` | 2 | `zara-kade` | `studio-row` | `scene-venue-the-current` | `m3-01` | `m3-03` | `voss-named` / `voss-ducked` / `voss-called-out` |
| 12 | `m3-03-meridian-sound` | `ch3-room-808` | 3 | `marisol-vega` | `old-meridian` | `scene-venue-neon-room` | `m3-02` | `m3-04` | `hall-funded` / `hall-press` / `hall-sold` |
| 13 | `m3-04-signature` | `ch3-room-808` | 4 | `maya-osei` | `harborline` | `scene-venue-harborline` | `m3-03` | — | `signature-own` / `signature-share` / `signature-sell` |

### 2.3 Chapter-level edges

Only two chapter ids appear in mission data: `ch2-signal` (from `m1-04`) and `ch3-room-808` (from `m2-04`). The Act 2 and Act 3 chapter boundaries in the bible are therefore half-recorded:

| Boundary | Recorded by | Problem |
| --- | --- | --- |
| Act 2 → Act 3 (`ch1-arrival` → `ch2-signal`) | `m1-04` unlocks the chapter id | `m2-01` itself is never unlocked, so a consumer built on `unlocks` sees an open chapter with no playable first mission |
| Act 3 `ch2-signal` → `ch3-room-808` | `m2-04` unlocks the chapter id | the chapter opens while `m2-05` is still pending, and `m3-01` is unlocked separately by `m2-05` |
| Act 3 end | nothing | `m3-04` records no unlock at all, so the Act 3.6 / Act 4 handoff has no data edge |

### 2.4 Non-mission unlocks

17 strings sit in `unlocks`: 10 mission ids, 2 chapter ids and 5 assets of four different kinds.

| Unlock string | Kind | Source mission | Read by |
| --- | --- | --- | --- |
| `district-studio-row` | district | `m1-01` | nobody (CG-05) |
| `vehicle-cargo-van` | vehicle | `m1-01` | nobody |
| `studio-session-tool` | tool | `m1-02` | nobody (the tool gates on `m1-02` completion directly) |
| `landmark-neon-room` | landmark | `m1-03` | nobody |
| `landmark-the-current` | landmark | `m1-03` | nobody |
| `studio-row` (hardcoded) | district | `m1-01`, in `main.js` | nobody |
| `midtown` (hardcoded) | **not a district** | `m1-03`, in `main.js` | nobody (CG-05) |

---

## 3. Act 1 handoff

### 3.1 Entry conditions

Act 1 begins on a save created by `createCareerSave`: profile with name, background and `careerId`; `missionsUnlocked: ['m1-01']`; empty flags; night, day 1, hour 23.

So Act 1's *narrative* precondition (a person who has just landed) and its *data* precondition (a mission already unlocked) disagree by construction. See CG-07.

### 3.2 Five chapters

| Node | Chapter | Scenes | Cast | Duration | Writes | Unlocks |
| --- | --- | --- | --- | --- | --- | --- |
| `ch-a1-01` | 1.1 The 6:40 Home | `sc-a1-01`…`sc-a1-05` | Tariq, Nadine, Imani, Zara (radio) | 3:30 | `why-left-*` (3), `promise-*` (4) | none |
| `ch-a1-02` | 1.2 The Block | `sc-a1-06`…`sc-a1-09` | Marisol, Dre, Keon, Imani | 3:10 | `keon-respect` / `keon-rivalry` | none |
| `ch-a1-03` | 1.3 A Room and a Ride | `sc-a1-10`…`sc-a1-13` | Nadine, Dre, Rome, Tariq | 2:50 | `home-*` (3), `ride-*` (3) | none |
| `ch-a1-04` | 1.4 Seven Doors | `sc-a1-14`…`sc-a1-22` | Rome, Zara, Maya, Otis, Skye, Marisol, Lena, Juno, Ade, Dee | 7:10 | none | **none, by design** |
| `ch-a1-05` | 1.5 First Night | `sc-a1-23`…`sc-a1-25` | Nia, Imani, Keon, Deuce, Tariq (phone) | 2:40 | `nia-*` (2), `keon-*` (2) | none |

Total: 25 scenes, 17 flags, **zero unlocks**. Act 1 is a gate-less prologue in the data model.

### 3.3 Exit edge

`ch-a1-05` ends on a choice with three responses (`sc-a1-25`):

| Choice | Effect | Prerequisite consequence |
| --- | --- | --- |
| Go now | starts `m1-01` | needs `m1-01` to be *closed* until here |
| Ask what it pays, then go | starts `m1-01` | same |
| Say not tonight | defers `m1-01` | requires `m1-01` to be deferrable, i.e. a defer flag the ledger does not have |

Neither the deferred path nor the immediate path has a data mechanism. The Act 1 screenplay documents this as R1 + "the call is the lead-in"; the graph records it as a **missing edge with a contradictory seed** (CG-07).

### 3.4 Flags and their downstream readers

The 17 Act 1 flags are PROPOSED and unimplemented. Where they are *supposed* to matter:

| Flag family | Written | Read (proposed) |
| --- | --- | --- |
| `why-left-*` (3) | 1.1.1 | Keon and Nadine dialogue; Act 4 press chapter |
| `promise-*` (4) | 1.1.4 | Act 5 epilogue; 3.6 salon letter |
| `home-*` (3) | 1.3.1 | rent/curfew beats; Act 5 house ending |
| `ride-*` (3) | 1.3.4 | mobility and upkeep; Act 4 festival logistics |
| `nia-*` (2) | 1.5.1 | `m3-01` split path; Act 3 artist chapter |
| `keon-*` (2) | 1.2.4, 1.5.2 | Act 3.6 showcase; Act 4 headline choice |

No Act 1 flag gates a mission. That is correct: Act 1 must not be able to lock the spine.

### 3.5 The career door

`ch-a1-04` (Seven Doors) is where the career track is *shown*. It cannot be where the career is *set*, because `createCareerSave` requires `profile.careerId` before Act 1 starts. Act 1 §0.3/§7.3 already resolves the reading: the created career gets the full vignette, the other six are errands. The single permitted switch has no save representation (CG-10).

---

## 4. Career handoffs

### 4.1 What is enforced: the ladder

Seven ladders, three gigs each, `unlockAt` 0/1/2 and milestones at 1/2/3 completed gigs. `applyCareerActivity` refuses a locked or already-completed gig; `careerLoopView` reports `unlocked` from the completed count. This is the only real progression gate in the game.

| Career | Gig 1 (unlock 0) | Gig 2 (unlock 1) | Gig 3 (unlock 2) | Milestones at |
| --- | --- | --- | --- | --- |
| `artist` | `artist-neon-set` | `artist-current-interview` | `artist-crown-session` | 1, 2, 3 |
| `producer` | `producer-vault-pitch` | `producer-depot-rehearse` | `producer-crown-side` | 1, 2, 3 |
| `dj` | `dj-vault-slot` | `dj-neon-set` | `dj-current-mix` | 1, 2, 3 |
| `actor` | `actor-vega-audition` | `actor-current-interview` | `actor-harborline-scout` | 1, 2, 3 |
| `creator` | `creator-current-segment` | `creator-neon-film` | `creator-harborline-series` | 1, 2, 3 |
| `entrepreneur` | `entrepreneur-vault-deal` | `entrepreneur-harborline-lease` | `entrepreneur-diner-counter` | 1, 2, 3 |
| `promoter` | `promoter-neon-night` | `promoter-depot-loadin` | `promoter-vault-late` | 1, 2, 3 |

The ladder has **no mission prerequisite**. A player can finish all three gigs before `m1-01`, because the gigs are free-roam venue activities gated only by venue opening hours. That is fine for the loop and is the root of CG-09.

### 4.2 Career chapter prerequisites

| Node | Career | Room | Hard prerequisites | Flag prerequisites |
| --- | --- | --- | --- | --- |
| `cc-a3-artist` | artist | `neon-room` | `m3-04`, `ch-a3-06`, 2 gigs | `nia-trust` or `nia-distance` (proposed) |
| `cc-a3-producer` | producer | `crown-records` | `m3-04`, `ch-a3-06`, 2 gigs | `depot-*` (existing) |
| `cc-a3-dj` | dj | `the-vault` | `m3-04`, `ch-a3-06`, 2 gigs | `vault-encore` (existing) |
| `cc-a3-actor` | actor | `vega-casting` | `m3-04`, `ch-a3-06`, 2 gigs | none |
| `cc-a3-creator` | creator | `the-current` | `m3-04`, `ch-a3-06`, 2 gigs | `keon-*` (proposed) |
| `cc-a3-entrepreneur` | entrepreneur | `harborline` | `m3-04`, `ch-a3-06`, 2 gigs | `harborline-signed` (existing) |
| `cc-a3-promoter` | promoter | `neon-room` | `m3-04`, `ch-a3-06`, 2 gigs | `hall-*`, `depot-*` (existing) |
| `cc-a4-*` (all seven) | — | — | its `cc-a3-*`, `ch-a4-01`, 3 milestones | **implemented:** one career room per playthrough, gated by the save's career; awards career XP through the existing ladder |

Two rules are being asserted at once and they do not fully agree:

- the bible places the career chapter in **3.6**, after `m3-04`;
- the career document places it **between gig two and gig three**.

Both can be true only if gig three is held back until the chapter has run (CG-09).

### 4.3 The seven Act 3 and Act 4 chapters

Act 3 chapters write 3 flags each; Act 4 chapters write 3 each. 42 choices, 41 distinct flags (`festival-independent-bill` is shared by artist and promoter).

| Career | Act 3 chapter | Flags | Act 4 chapter | Flags |
| --- | --- | --- | --- | --- |
| Artist | The Set That Sticks | `artist-bill-support` / `-split` / `-headline` | The Headline | `festival-crown-headline` / `festival-independent-bill` / `festival-keon-headline` |
| Producer | The Credit | `producer-fee` / `-points` / `-credit-shared` | The Executive Room | `producer-exec-crown` / `-collective` / `-hired-gun` |
| DJ | Four Hours | `dj-safe-set` / `-room-read` / `-risk-set` | The Guest Slot | `dj-residency` / `-crown-tour` / `-flats-drive` |
| Actor | The Callback | `actor-take-part` / `-negotiate-part` / `-walk-part` | The Lead | `actor-lead-voss` / `-refuse` / `-keon` |
| Creator | The Series | `creator-juno-company` / `-own-channel` / `-station-show` | The Platform | `creator-post-dre` / `-hold-dre` / `-crown-show` |
| Entrepreneur | The First Venue | `owner-vault-share` / `-salon-building` / `-hall-community` | The Block | `owner-ade-partnership` / `-community-plan` / `-sell-block` |
| Promoter | The Night With a Name | `promoter-refund` / `-local-bill` / `-oversell` | The Festival | `festival-voss-headline` / `festival-independent-bill` / `festival-local-closer` |

Note the prefix smear: the career id is `entrepreneur`, but every flag is `owner-*`. Harmless today, a lookup bug later.

### 4.4 Career chapters versus the spine

The bible's Act 4 career chapter is unlocked by **4.1**, before the festival chapter (4.3) exists — and for two careers the career chapter *is* the festival:

- Artist *The Headline*: headline the Crown stage at the festival.
- Promoter *The Festival*: run the whole festival.

For those two, `cc-a4-*` and `ch-a4-03` are the same event. For the other five they are separate rooms. This is CG-08, and it must be settled before the Act 4 screenplay picks a shape.

---

## 5. Proposed Act 3.6 → Act 5 graph

### 5.1 Act 3.6 and Act 4

```
m3-04 Signature ──▶ ch-a3-06 After the Pen ──▶ ch-a4-01 The Price of a Name
                        │                              │
                        └──▶ cc-a3-<career> ───────────┤
                                                       ▼
                                             ch-a4-02 Rooms of Your Own
                                                │              │
                                                ▼              ▼
                                     ch-a4-03 Festival   ch-a4-04 The Long Straight (optional)
                                                │              │
                                                └──────▶ ch-a4-05 The Offer
                                                       │
                                          cc-a4-<career> runs inside / beside 4.3 (CG-08)
```

| Node | Label | Hard requires | Writes | Exits to |
| --- | --- | --- | --- | --- |
| `ch-a3-06` | After the Pen | `m3-04` | none named | Act 4, `cc-a3-*` |
| `ch-a4-01` | The Price of a Name | `ch-a3-06` | none named in the bible | 4.2, career chapter — **chapter 4.1 complete:** all four scenes playable |
| `ch-a4-02` | Rooms of Your Own | 4.1 | none named (career document puts property flags in its own chapter) | 4.3, 4.4 |
| `ch-a4-03` | The Meridian Festival | 4.2 | `festival-crown` / `-independent` / `-split` + `festival-stake` (D5) | 4.5 |
| `ch-a4-04` | The Long Straight | 4.2 + `flats-clean`/`flats-card` | `dre-cover` / `dre-exposed` | optional; feeds 5.1 |
| `ch-a4-05` | The Offer | 4.3 | `catalog-crown` / `-collective` / `-ade` / `-masters` (D5) | Act 5 |

### 5.2 Act 5

| Node | Label | Hard requires | Exits to |
| --- | --- | --- | --- |
| `ch-a5-01` | What the City Owes | `ch-a4-05` | 5.2 |
| `ch-a5-02` | The Last Session | 5.1 + career work variant | 5.3 |
| `ch-a5-03` | The Signature | 5.2 | 5.4, ending |
| `ch-a5-04` | After the City | 5.3 | post-game, free roam |

The career work variant of 5.2 is the career's own climax: a record (`artist`, `producer`), a set (`dj`, `promoter`), a film (`actor`), a series (`creator`), a room (`entrepreneur`). Only the first two fit the bible's location list (CG-14).

### 5.3 Act 4 entry contract

Before the Act 4 screenplay is written, Act 4 must be able to assume exactly this, and no more:

1. `m3-04-signature` is completed.
2. Exactly one of `signature-own`, `signature-share`, `signature-sell` is set (existing flags).
3. `ch-a3-06` has run (or is skippable by decision — currently it is **not** marked optional).
4. The player has a `careerId`; it may have changed once since creation (CG-10).
5. Nothing else. In particular Act 4 must **not** read any of the 17 Act 1 flags, because none is implemented and none is guaranteed.

### 5.4 Act 4 exit contract

Act 4 must hand Act 5: `festival-stake` or its replacement, `catalog-stance`, `dre-cover`/`dre-exposed` (if 4.4 ran), the career's Act 4 flag, and the standing of `flats-*`, `nia-*`, `keon-*`, `crown-*`, `harborline-*`. If any of those names change, §4.3 and the bible ledger must change with them.

---

## 6. Conflict register

14 conflicts. Severity: **critical** blocks any Act 4 work; **high** changes Act 4's shape; **medium** changes wording, ids or one scene; **low** is a canon tidy-up.

| Id | Severity | Conflict | Blocks |
| --- | --- | --- | --- |
| CG-01 | critical | `missionsUnlocked` is written, never read | all chapter gating |
| CG-02 | high | two prerequisite implementations | Act 4 mixed playable/designed nodes |
| CG-03 | high | chapter unlock ≠ chapter complete | Act 3 → 3.6 handoff |
| CG-04 | medium | `unlocks` untyped, partly unvalidated | any typed graph build |
| CG-05 | high | `midtown` is not a district; districts unread | Act 4 property/festival gates |
| CG-06 | medium | Neon Room has no district; location fields disagree | Act 3/4 venue addressing |
| CG-07 | high | Act 1 exits into an already-unlocked mission | Act 1 chapter build |
| CG-08 | high | career Act 4 chapters duplicate 4.3 | Act 4 screenplay |
| CG-09 | medium | career chapter cannot sit between gig 2 and 3 | career chapter build |
| CG-10 | medium | Act 1.4 door vs career-at-creation | Act 1.4 |
| CG-11 | medium | two flag vocabularies for Act 4 | Act 4 dialogue and saves |
| CG-12 | high | finale has no flag namespace | Act 5 screenplay |
| CG-13 | low | giver and room NPC disagree | Act 3.3/3.2 text |
| CG-14 | medium | Act 5.2 staged in music rooms for all careers | Act 5 screenplay |

### CG-01 — `missionsUnlocked` is written, never read (critical)

**Evidence.** `save.js:50` seeds `m1-01`; `save.js:168` unions `mission.unlocks`; `menu.js:103-127` offers Play for any implemented mission; `phone.js:343-350` marks them `available`; `session.js:795-800` checks only that the id exists. No file reads `progress.missionsUnlocked`.

**Effect.** Every implemented mission is playable from a new save. Act 4 and Act 5 would be playable on day one, and the whole dependency graph would be decorative. `districtsUnlocked` has the same problem: written at `save.js:169`, read nowhere.

**Resolution — settled as D1-B (§7).** One `missionAvailable(save, mission)` helper derived from `missionsCompleted` + chapter/order, used by the story menu, the phone, Auto-Route **and the mission-start path** (not just hidden in the UI). No save-format change. Not implemented in this pass.

### CG-02 — two prerequisite implementations (high)

**Evidence.** `auto-route.js:13-24` walks the *implemented* missions by chapter; `generators.js:39-48` walks `CHAPTERS` by index. Identical results while all 13 missions are `implemented`; different results the moment Act 4 ships a mix of `implemented` and `designed` nodes, because one skips unimplemented chapters and the other does not.

**Effect.** Act 4's first mission could be reported available by one surface and locked by another.

**Resolution.** Keep `auto-route.js`'s version (it is the one the player sees), delete or delegate the generator copy, and derive both from the same function.

### CG-03 — chapter unlock ≠ chapter complete (high)

**Evidence.** `m1-04` records `ch2-signal` but not `m2-01`; `m2-04` records `ch3-room-808` while `m2-05` is still pending; `m2-05` records `m3-01`; `m3-04` records nothing.

**Effect.** Any consumer built on `unlocks` sees chapter 3 open before chapter 2 is finished, and sees `ch2-signal` with no playable first mission. The Act 3 → 3.6 → Act 4 handoff has no edge at all.

**Resolution.** Either (a) record the first mission of the next chapter on the last mission of the previous one (`m1-04 → m2-01`, `m3-04 → ch-a3-06`) and drop the premature `ch3-room-808` from `m2-04`, or (b) stop using chapter ids in `unlocks` and derive chapters from completion. (a) is a data-only change to `story.js` — **not** made here, because missions are frozen.

### CG-04 — `unlocks` is untyped and partly unvalidated (medium)

**Evidence.** `continuity.js:55-62` validates an unlock only when `unlock.startsWith('m')`. That means `ch2-signal`, `ch3-room-808`, `district-studio-row`, `vehicle-cargo-van`, `studio-session-tool`, `landmark-neon-room` and `landmark-the-current` are never checked. `applyMissionResult` puts every string into `missionsUnlocked`, so `district-studio-row` sits in a list of mission ids.

**Effect.** A typo in a chapter or asset unlock cannot fail a test. Act 4 adding `ch-a4-01` would be equally unchecked.

**Resolution.** Type the strings in the graph (done here via node kinds), and extend continuity to validate every namespace — including the `ch*` and asset prefixes. This is a test/continuity change, so it belongs to the chapter build.

### CG-05 — `midtown` is not a district (high)

**Evidence.** `LORE.districts` has eight ids: `runway`, `studio-row`, `the-vault`, `harborline`, `crown-heights`, `west-depot`, `salt-flats`, `old-meridian`. `main.js:249-255` grants `midtown` after `m1-03`, and `test/world-district.test.js:181` asserts it. Nothing reads `districtsUnlocked`, so the wrong id has never mattered.

**Effect.**
- `m1-03` drives to The Neon Room "into Midtown", and Midtown is not a district — so the destination has no district id.
- If `districtsUnlocked` is ever enforced, `m1-03`'s own destination district is granted only by completing `m1-03`: an unreachable prerequisite.
- Act 4's property and festival chapters describe "the block", "the waterfront" and "the Flats"; only Harborline and the Salt Flats are real district ids.

**Resolution — settled as D2-B (§7).** The Neon Room is `studio-row`, which bible §8.1 already states. `midtown` is deleted as a district grant; `m1-03` keeps `studio-row` and stops granting its own destination; `test/world-district.test.js` is corrected in the implementation pass. Not applied in this pass.

### CG-06 — the Neon Room has no district (medium)

**Evidence.** `VENUES` has no `district` field. The Neon Room is not in any district's landmark list. `m1-03` logline and objectives place it in Midtown. `m3-01` has `locationId: 'studio-row'` but plays at `scene-venue-neon-room`; `m3-03` has `locationId: 'old-meridian'` and also plays at `scene-venue-neon-room` (the hall is the stake, not the room).

**Effect.** Three missions stage in a room the location model cannot name. A district-based gate or map route cannot resolve it.

**Resolution.** Give venues an explicit district, and make `mission.locationId` the *primary district of play* rather than the giver's district. `m3-01` reads as `studio-row` because Nia's story is Studio Row; `m3-03` reads as `old-meridian` because the hall is the subject. Neither is wrong narratively, but both are wrong as routing data.

### CG-07 — Act 1 exits into an already-unlocked mission (high)

**Evidence.** Act 1 grants no unlocks and ends at `sc-a1-25`, whose choices start or defer `m1-01`. A new save already has `m1-01` unlocked (`save.js:50`).

**Effect.** The Gate 9 mission is available before Act 1 starts, so:
- the promised "no paid job before 1.5.3" guard cannot hold;
- the "say not tonight" option needs a deferral the ledger does not have;
- R1 (the dialogue retrofit that makes `sc-air-01` the *second* airport pass) is still unapplied, so `m1-01` reads as a first meeting that Act 1.1.1 duplicates.

**Resolution — settled as D3-A (§7).** Keep the seed. `sc-a1-25` writes `gate9-called`; the deferral option also writes `gate9-deferred`; `m1-01` reads `gate9-called`, so the mission is unreachable from the story path until Tariq's call has happened, and the defer decision persists. No save-format change. The graph records both flags on `ch-a1-05`. Both are implemented: `src/world/gate9-call.js` holds the call and the final-decision rule, `session.openGate9Call()` plays it before `m1-01` loads, and browser acceptance on 2026-11-24 observed both flags in persisted v1 saves.

### CG-08 — career Act 4 chapters duplicate 4.3 (high)

**Evidence.** Bible 4.1 unlocks "festival lineup, Act 4 career chapter"; 4.3 is the festival; the artist's Act 4 chapter is "headline the Crown stage", the promoter's is "run the whole festival". The other five careers have distinct rooms (Executive Room, Guest Slot, The Lead, The Platform, The Block).

**Effect.** Writing Act 4 as five linear chapters plus seven career chapters gives the artist and the promoter two versions of the same night, in two different places, with two different flag sets (`festival-stake` vs `festival-*`).

**Resolution — settled as D4-B (§7).** 4.3 is the container. The artist's and promoter's Act 4 chapters are its two authored headline variants (4.3.3, 4.3.4); the other five careers make their own Act 4 decision in one short scene each (4.3.5–4.3.9). `cc-a4-artist` and `cc-a4-promoter` carry `containerId: ch-a4-03`; all seven `cc-a4-*` nodes require `ch-a4-01`.

### CG-09 — the Act 3 career chapter cannot sit between gig 2 and gig 3 (medium)

**Evidence.** Gigs are free-roam venue activities with no mission prerequisite. A player can complete all three before `m1-01`. The career chapter is gated on `m3-04` + 2 gigs, which is satisfiable long after all three are done.

**Effect.** "Between gig two and gig three" is unenforceable. The chapter becomes a retrospective for fast players and the intended midpoint for slow ones.

**Resolution.** Either hold gig 3 behind the career chapter (`unlockAt` would need a chapter flag, not just a count) or reword the career document to "after at least two gigs" (which is what the data can enforce). No save change either way.

### CG-10 — Act 1.4's career door contradicts career-at-creation (medium)

**Evidence.** `createCareerSave` requires `profile.careerId`; Act 1 §0.3 and §7.3 resolve this by reading the creation choice and allowing one switch before Act 3. No Act 1 flag covers "switched career", and `profile.careerId` is not a decision flag.

**Effect.** The one-switch limit has no representation. A player can switch repeatedly unless the UI prevents it, and Act 3's career chapters key off `careerId` at the moment they start.

**Resolution.** Keep the switch as a profile write with a UI-level once-only guard, or add one proposed flag (`career-switched`) to the ledger. Do not add a save field.

### CG-11 — two flag vocabularies for Act 4 (medium)

**Evidence.** Bible §7.1 names five Act 4/5 flags: `festival-stake`, `catalog-stance`, `dre-cover`/`dre-exposed`, `legacy-next-kid`. The career document names 41 career choice flags, 14 of which are Act 4 (`festival-crown-headline`, `festival-independent-bill`, `festival-keon-headline`, `festival-voss-headline`, `festival-local-closer`, `producer-exec-crown`, `producer-collective`, `producer-hired-gun`, `dj-residency`, `dj-crown-tour`, `dj-flats-drive`, `owner-ade-partnership`, `owner-community-plan`, `owner-sell-block`).

**Effect.** The same festival decision can write `festival-stake`, or `festival-*-headline`, or both. Ending axes read whichever exists. A save could record two contradictory positions for one night.

**Resolution.** One vocabulary. Recommended: `festival-stake` stays as the *spine* summary (set by 4.3 for every career); the career flags stay as *career detail* set inside the career variants; the ending reads the spine flag and the epilogue reads the career flag. Document the mapping table before Act 4 dialogue is written.

### CG-12 — the finale has no flag namespace (high)

**Evidence.** `m3-04-signature` already writes `signature-own`, `signature-share`, `signature-sell`. Bible 5.3 has the final choice "signs, shares, sells, burns or walks", and §7.1 lists no new flag for it. `catalog-stance` is the only candidate and is listed as Act 4/5.

**Effect.** If 5.3 reuses `signature-*`, a save cannot tell the act-break decision from the ending decision. If it invents new flags, they must be added to the ledger first.

**Resolution.** Name the finale flags now (e.g. `final-sign`, `final-share`, `final-sell`, `final-burn`, `final-walk`) and keep `signature-*` as the Act 3 record. This is a bible-ledger edit plus proposed names; no runtime effect until Act 5 is built.

### CG-13 — giver and room NPC disagree (low)

**Evidence.** `m2-04-flats-invite` has `giverId: 'juno-reyes'`; bible §9.7 claims the giver is Nia. `m2-05-depot-session` has `giverId: 'nia-bellamy'` while its room NPC is `dee-marchetti` and the career document gives the room to Dee.

**Effect.** The graph's handoff owner is ambiguous for two nodes; dialogue attribution can follow the wrong person.

**Resolution.** Runtime data wins: Juno gives the Flats invite, Nia gives the Depot session, Dee runs the room. The bible §9.7 row that claimed Nia gives Flats Invite was corrected in this pass.

### CG-14 — Act 5.2 is staged in music rooms for all careers (medium)

**Evidence.** Bible 5.2 locations: Studio 808, The Current, the community hall. Career document: each career's final work is its own (film, series, venue, festival). The actor and creator have no room in the 5.2 list; Vega Casting and Harborline are absent.

**Effect.** Writing 5.2 from the bible location list makes six careers end in somebody else's room.

**Resolution.** 5.2 takes a location variant per career (Studio 808 for artist/producer, The Current for dj/creator, Harborline for promoter/entrepreneur, Vega Casting for actor), with the hall as the shared final scene. Add the variants to the bible when Act 5 is written.

---

## 7. Decisions (settled)

D1–D5 are **accepted**. They are architecture and narrative decisions. D1 and D3 are implemented in the runtime; D2–D5 remain data, docs or screenplay, and each row names its implementation state.

| # | Status | Choice | What it settles | Implementation state |
| --- | --- | --- | --- | --- |
| **D1** | accepted | **B** — one derived `missionAvailable` helper | Prerequisite authority is derived from `missionsCompleted` + chapter/order, and is enforced in the **mission-start path**, not only in the UI | Implemented. `missionAvailable` in `progression.js`, enforced in `ui/menu.js`, `phone.js` and `game/session.js`; `test/world-mission-start.test.js` rejects a locked start on a fresh save |
| **D2** | accepted | **B** — Midtown removed as a district | The Neon Room is `studio-row` (bible §8.1); the eight-district registry stands; `m1-03` stops granting its own destination | Not implemented. Needs the `main.js` grant and `test/world-district.test.js` corrected |
| **D3** | accepted | **A** — `gate9-called` handoff flag | Act 1.5.3 writes `gate9-called`; the deferral option also writes `gate9-deferred`; `m1-01` reads `gate9-called`, so Gate 9 is unreachable from the story path until Tariq's call has happened | Implemented 2026-11-24. `gate9-call.js` + `session.openGate9Call()` + deferred intro line; covered by `test/world-progression.test.js` and `test/world-mission-start.test.js`; browser evidence in `docs/acceptance/TGG-WORLD-ACCEPTANCE-GATE9-DEFERRAL-2026-11-24.json` |
| **D4** | accepted | **B** — 4.3 is the festival container | Artist and promoter Act 4 chapters are variants **inside** 4.3; the other five run beside it after 4.2 and before 4.5. All seven `cc-a4-*` require `ch-a4-01`; artist and promoter carry `containerId: ch-a4-03` | Written as screenplay 4.3.3–4.3.9 (one scene per career); no data change |
| **D5** | accepted | **spine + career detail** | `festival-crown` / `-independent` / `-split` is the night; `festival-stake` is the leverage marker; career-detail flags describe the player's own slot. `catalog-stance` is replaced by four `catalog-*` flags | Written into Act 4; bible §7.1 ledger updated. No runtime flag added |
| **D6** | open | **new `final-*` namespace** | Finale flags; `signature-*` stays the Act 3 record | Act 5 only |

### 7.1 What acceptance changes in this graph

- `m1-01` gains `reads: ["gate9-called"]`; `ch-a1-05` gains writes for `gate9-called` and `gate9-deferred` (D3).
- `ch-a4-03` writes the four `festival-*` spine flags; `ch-a4-05` writes the four `catalog-*` flags (D5).
- Seven `cc-a4-* → ch-a4-01` edges are added; `cc-a4-artist` and `cc-a4-promoter` carry `containerId: ch-a4-03` (D4).
- The edge count rises from 65 to 72. The conflict count is unchanged: D1–D5 settle four conflict *resolutions*, not the conflicts themselves, because none of the fixes is applied in this pass.

### 7.2 What is still open

- The three structural fixes in CG-03 (`m1-04 → m2-01`, dropping the premature `ch3-room-808`, `m3-04 → ch-a3-06`) are **not** covered by D1–D5 and still need a data pass once missions are unfrozen.
- CG-09 (gig three vs the Act 3 career chapter), CG-12 (finale flags, D6), CG-14 (Act 5.2 location variants) remain open.
- D1's test — *a brand-new save cannot start a mission whose prerequisites are unmet* — is a condition of the implementation batch, not of this document.

---

## 8. Validation

| Check | Result |
| --- | --- |
| JSON parses (72 edges, 14 conflicts) | pass |
| 13 mission nodes, ids identical to `MISSIONS` | pass |
| every mission's `records-unlock` edges equal its `unlocks` array exactly | pass |
| every mission's `requires` edge equals the chain derived from chapter + order | pass |
| every edge endpoint exists as a node (mission, chapter, ladder, career chapter or asset) | pass |
| 7 ladders × 3 gigs match `CAREER_LOOPS` ids and order | pass |
| Act 1 scene ids cover 25 sequential ids across five chapters | pass |
| 14 conflicts, 5 high-severity items gating Act 4 | pass |
| bible §9.7 giver row corrected for CG-13 | pass |
| `npm test` | **812 pass, 0 fail**, exit 0 — no runtime file changed |
| `npm run build` | not run; no runtime file changed, so the build cannot be affected |
| Act 4 screenplay parity: 28 scenes, sequential `sc-a4-*` ids, 19/19 cast, 1444s, 30 expected flags, table matches the scenes | pass — throwaway script, not committed |

The graph is documentation and data; it is not imported by the game and cannot affect the 812-test suite.

---

## 9. What this document does not do

- It does not change `src/world/data/story.js`, `save.js`, `auto-route.js`, the 13 missions, the seven careers or the 21 gigs.
- It does not apply the three structural fixes it recommends (`m1-04 → m2-01`, dropping `ch3-room-808` from `m2-04`, typing the unlock strings). Missions are frozen; those are chapter-build changes.
- It does not implement any Act 1, Act 3.6, Act 4 or Act 5 flag.
- It corrects the one false bible row it surfaced (CG-13, §9.7 giver). Every other finding is registered as a conflict rather than silently fixed.
- It does not write Act 4. That is [`docs/TGG-WORLD-ACT4-SCREENPLAY.md`](TGG-WORLD-ACT4-SCREENPLAY.md), written against §5.3 and §5.4; this document defines the contract it was written to.

What it does is make the order explicit: one enforced ladder, one advisory chain, one write-only record — and the 14 places where those three disagree, ranked by whether they stop Act 4 from being written correctly.

---

## Appendix A — JSON contract

`docs/TGG-WORLD-MISSION-GRAPH.json`

| Field | Meaning |
| --- | --- |
| `nodes[]` | `{ id, kind, act, label, status }` plus kind-specific fields: `chapterId`/`order`/`giverId`/`locationId`/`sceneId`/`unlocks`/`branches` for missions; `sceneIds`/`writes` for Act 1 chapters; `careerId`/`gigs` for ladders; `venueId`/`writes` for career chapters; `assetKind` for unlock assets |
| `edges[]` | `{ from, to, kind, source }` where `kind` is `requires` or `records-unlock` and `source` is `story.data`, `auto-route`, `bible`, `career-doc`, `screenplay` or `proposed` |
| `conflicts[]` | `{ id, severity, title }`, detailed in §6 |
| `namespaces` | the id shapes above |
| `act4Ready` | `false` until D1–D4 are decided |

Adding a node: give it a `kind`, an `id` in the right namespace, and at least one `requires` edge unless it is an entry point. Adding an edge: never use `records-unlock` to mean "gates" (CG-01).

## Appendix B — flag budget

| Source | Flags | State |
| --- | --- | --- |
| Existing missions (`day4-missions.js`) | 30 | implemented |
| Act 1 chapters 1.1–1.5 | 17 | proposed, unimplemented |
| Career Act 3 chapters | 21 | proposed |
| Career Act 4 chapters | 21 (20 distinct) | proposed |
| Bible Acts 4–5 | 5 | proposed |
| Finale (CG-12) | 0 named | **missing** |

Proposed total before Act 5: 64 new flags on top of 30. The existing flag store (`world.story.flags`) holds them without a save-format change; `SAVE_VERSION` stays 1. The graph does not require all 64: Act 1's 17 are dialogue-only, and the 42 career flags can be reduced to one per chapter without losing a branch.
