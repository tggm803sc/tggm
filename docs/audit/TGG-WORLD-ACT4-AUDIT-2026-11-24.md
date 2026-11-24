# TGG World — Act 4 runtime audit

**Date:** 2026-11-24
**Branch:** `tgg-world/phase-3`
**Scope:** audit `docs/TGG-WORLD-ACT4-SCREENPLAY.md` (28 scenes) against the runtime mission, chapter, scene, save and career contracts, then define the first implementable slice.

## 1. What the runtime already provides

| Contract | Runtime fact | Consequence for Act 4 |
| --- | --- | --- |
| Chapters | `CHAPTERS` in `src/world/data/story.js`; mission access is a derived linear chain (`progression.missionPrerequisites`) | Act 4 needs chapter rows appended after `ch3-room-808`; it cannot sit beside Act 3 without breaking the chain |
| Missions | `MISSIONS`; `status: 'implemented'` plus `playableSceneId`; availability via `missionAvailable` | Act 4 missions need story rows, objective chains, rewards, branches and an additional story-position gate |
| Playable scenes | `day4-missions.js` beat engine + `mission-state.js`; interiors exist for eight venues only | A scene is playable only in an existing interior (venue) or the bespoke airport / studio / district scenes |
| Decisions | `applyDecision` writes `world.story.decisions[missionId]`, pays once, records `paid: false` on replay | Act 4 choices persist with no save-format change |
| Flags | `world.story.flags`; `SAVE_VERSION` 1 | Act 4.3/4.5 flag families fit, but are not part of this slice |
| Career ladders | `careers.js` + `career-loops.js`: 7 tracks × 3 venue gigs, ranks, milestones, leverage flags, once-per-day work | **Already implemented and tested** (`world-careers`, `world-career-loops`, `world-venue-activities`). Act 4 career rooms now gate on the current career and award career XP through `awardCareerXp`, the same rank block as venue work |
| Scene registration | `SCENES` holds 5 screenplay scenes used for intro/continuity; most missions use beat data rather than `SCENES` rows | Act 4 scenes should be added to `SCENES` only when their sets exist; the playable layer owns dialogue meanwhile |

## 2. Scene-by-scene audit of Act 4.1

| Screenplay scene | Set | Runtime set? | Decision |
| --- | --- | --- | --- |
| 4.1.1 The Current — green room | `studio-row` | Yes: `the-current` interior | **Implement** as `m4-01-the-price-of-a-name` |
| 4.1.2 Voss's office — Crown Heights | `crown-heights` | **Built:** `voss-office` executive interior, `(-40, 136)` door | **Implemented** as `m4-02-the-better-version` |
| 4.1.3 Nadine's salon — Old Meridian | `old-meridian` | **Built:** `nadine-salon` salon interior, `(-72, 136)` door | **Implemented** as `m4-03-the-letter` |
| 4.1.4 The Vault — bar | `the-vault` | Yes: `the-vault` interior | **Implement** as `m4-02-the-second-page` |

Act 4.1 writes no flags by design (the flag families start in 4.3), so holding 4.1.2/4.1.3 does not block a later chapter's flag contract. Their choices move cash/reputation only.

## 3. Other Act 4 chapters

| Chapter | Runtime readiness | Blocker |
| --- | --- | --- |
| 4.2 Rooms of Your Own | Partial: Harborline, The Vault, Studio 808 exist; community hall and the block do not | 4.2.4/4.2.5 need Old Meridian sets |
| 4.3 The Meridian Festival | **Built:** `meridian-festival` yard, stage, gate, bar, merch, eleven NPCs and nine missions | **Implemented** — site, seven career rooms and shared finale |
| 4.4 The Long Straight | Salt Flats drive exists in district data; diner exists | Needs a race/stunt mission design and Dre flags |
| 4.5 The Offer | Voss office missing; Harborline, Studio 808, Vault exist; Pier 12 missing | Needs Voss office and Pier 12, plus catalogue flags |

## 4. First slice implemented

**Act 4 chapter 4.1 is complete: all four scenes are playable missions, in screenplay order.**

- `m4-01-the-price-of-a-name` — The Current; Zara, Imani and the station's release line.
- `m4-02-the-better-version` — Voss's Crown Heights office; Voss, Deuce, distribution and the low chair.
- `m4-03-the-letter` — Nadine's salon; the Harborline building offer, Imani's tuition and the family answer.
- `m4-02-the-second-page` — The Vault; Deuce, Rome and the split between the festival slot and the paper.

Both use the existing beat engine, host substitution (the mission giver stands at the venue host point), dialogue branches, `applyDecision` persistence and normal mission rewards. The chapter is appended after Act 3 and additionally requires one of `signature-own` / `signature-share` / `signature-sell`, enforced in `missionAvailable` so menu, phone, Auto-Route and the session start path agree.

**Preserved:** the airport/cargo opening and the cargo van remain the only route into Maya/Studio 808 and Act 3; Act 4 cannot start from a new save; `SAVE_VERSION` stays 1.

## 5. Next slices

1. Build Old Meridian sets and 4.2; connect the block/hall decisions to existing `hall-*` and `harborline-*` flags.
3. Build the festival container (4.3) and the seven `cc-a4-*` career chapters, writing the `festival-*` and career-detail flags the graph already defines.
4. Optional 4.4 and 4.5, then Act 5.
