# TGG World — 7-day sprint log

Persistent queue and evidence log. Resume from the newest entry; never redo a
verified checkpoint unless a later change creates regression risk.

Branch: `tgg-world/phase-3` · No push, deploy or release in this sprint.

## Checkpoints

| Commit | Work |
| --- | --- |
| `d129ca9` | Review trim of `src/world/traffic-ai.js` (16/16 traffic tests, 578 suite). |
| `3b03fcd` | Traffic law AI finished + all four Midtown venues enterable. 586 suite, build green. |

## Day 1 — City traffic system (complete)

- Intersections: signal phases drive stop-line behaviour at all six junctions.
  Cars only enter on green/amber clearance; `junctionInside` tracks cars already
  inside so a phase change never counts as a violation.
- Deadlock prevention: `junctionOccupied()` blocks entry when cross traffic is
  within 7.5 m of the centre, so a queued car cannot stop inside the box.
- Following/braking: lane-projection braking plus a hard `MIN_CAR_GAP` of 4.9 m
  between cars; the player van is included in the leader search.
- Lane changes: blocked cars signal for 3 s, then blend 0.9 s into an adjacent
  lane when the gap is clear (2.2–6 m projection, heading aligned < 0.35 rad,
  9 m clear ahead / 5 m behind, 9 s cooldown, suppressed within 26 m of a
  junction).
- Player law enforcement: entering a junction on red ($50) or speeding ($25),
  reported through `lawViolation()` → session fines with a 10 s cooldown, cash
  deduction, toast and persistence. Toggle: phone → Settings → Traffic fines.
- Pedestrians/vehicles/player keep separate space: player-on-foot collision
  rollback, hit counter and cooldown toast; parked cars sit outside lanes.

Tests: `node --test test/world-traffic.test.js` → 20/20. Full suite 586/586.
Build: `npm run build` exit 0 (`world` 292.92 kB / 101.31 kB gzip).

Playtest: district driven in the cloud browser on foot and in the van; signals,
queueing, lane changes and fines observed. Limitation: cloud software rendering
(~7–13 fps at mobile profile, 260×340 canvas) — not a phone GPU benchmark.

## Day 2 — Enterable Midtown businesses (complete)

- `src/world/venues.js`: data for The Neon Room, 91.7 The Current, Vega Casting
  and The Vault (door, spawn, exit, host, activity ring, props, rewards), plus
  `readVenueState`, `markVenueVisit`, `applyVenueAction`.
- `src/world/game/interiors.js`: generic 26×18 m interior builder — walls,
  counters/stage/desks as colliders, exit door, activity ring, per-venue props,
  two point lights and a minimap payload.
- `session.js`: `attachScene`/`swapScene` door transitions that keep the running
  mission, timer, dialogue flags and van state; door prompts on foot (NPCs in
  front take priority so Mission 3 dialogue still works); `interiorObjectives`
  for exit/activity prompts; activity runners (sequencer set, interview,
  audition, pitch); `commitVenueOutcome`.
- `main.js`: `onVenue` callback merging `save.world.venues` and applying cash,
  reputation, XP and level, then persisting.
- `save.js`: `world.venues` default.

Tests: `test/world-venues.test.js` → 4/4 (data integrity, action counters and
rewards, visit counting, save round-trip). Full suite 586/586. Build exit 0.

Browser playtest (mission 3 running, mobile profile):

- Entered The Neon Room by walking to the door and pressing E; mission stayed at
  `get-in-van`; visits persisted 1 → 2 across a reload.
- Ran a set in the sequencer: approved, saved → `sets: 1`, cash +180,
  reputation +3, XP +90, level 3 → 4, release saved.
- Left through the exit (player back on the sidewalk at the door, van restored
  at its curb), re-entered, then The Vault: dialogue + "A cut of the door" →
  `deals: 1`, +220 cash, +5 rep, +100 XP.
- 91.7 The Current: "Tell the truth" → `interviews: 1`, +90 cash, +4 rep.
- Vega Casting: "Play it exhausted" → `auditions: 1`, +120 cash, +3 rep.
- Save after all four: cash 4,610, rep 60, XP 1,610, venues block intact in
  `tgg-world:saves:v1` after a page reload. Console: zero errors or warnings;
  all network requests 200.
- Fixed during playtest: exit radius 1.6 → 2.3 m (standing in the doorway
  measured 1.61 m and refused the prompt) and the club activity ring moved from
  the stage (unreachable behind the stage collider) to the floor in front of it.

Limitations: interior walking legs were driven by scripted key presses at ~7 fps
under software rendering; long legs were steered, not hand-played. No physical
Android device test.

## Backlog after Day 2

Day 3 phone systems · Day 4 five new missions · Day 5 seven careers · Day 6
open-world/graphics pass with PC and Android profiles · Day 7 integration and
final report. Then street racing, more districts, avatar customisation.

Known gaps: venue NPCs have no daily schedule yet; venue interiors have no
traffic (by design); the phone still lacks contacts/map/missions screens built
from live save data.

Next task: Day 3 — in-game phone (contacts, messages, map, mission list, jobs,
profile, cash/reputation/XP, garage, settings, notifications).
