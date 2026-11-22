# TGG World — 7-day sprint log

Persistent queue and evidence log. Resume from the newest entry; never redo a
verified checkpoint unless a later change creates regression risk.

Branch: `tgg-world/phase-3` · No push, deploy or release in this sprint.

## Checkpoints

| Commit | Work |
| --- | --- |
| `d129ca9` | Review trim of `src/world/traffic-ai.js` (16/16 traffic tests, 578 suite). |
| `3b03fcd` | Traffic law AI finished + all four Midtown venues enterable. 586 suite, build green. |
| `7596875` | Sprint log for the traffic + venue work. |
| `4a578cc` | Day 2 gaps closed (touch prompts, venue hours, paid shifts) + Day 3 phone. 598 suite, build green. |
| (this batch) | Day 4: five additional playable missions with decisions, consequences and retry. 605 suite, build green. |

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

## Day 2 gaps closed

- **Touch prompts.** The HUD prompt is now a real button: tapping it (or the touch
  ACT pad) sets the same interact flag as E, so doors, activities, exits and the
  staff ring all work on a phone. The chip shows a `tap` hint in touch mode.
- **Hour-based schedules.** Each venue has opening hours (Neon Room 21:00–05:00,
  The Current 18:00–02:00, Vega Casting 09:00–18:00, The Vault 20:00–03:00,
  wrapping midnight). The host is only on the floor while the doors are open:
  walking in at noon shows an empty, dark room and a closed prompt; opening time
  brings the host back. The city clock advances one hour every 24 real seconds
  and the day now increments at midnight, persisting hour + day.
- **Repeatable paid shift.** Every venue has a staff ring (marked "Staff only")
  that pays once per in-game day: Load-in $70, Call screening $60, Session
  runner $80, Door shift $90. `applyVenueShift` refuses closed hours and repeat
  shifts, the prompt says "Shift done today · back tomorrow", and the payout
  writes `shifts`/`lastShiftDay` into `save.world.venues`, plus a phone alert.
- **Review pass.** Removed the unused `venueSummary` helper and the seven dead
  settings handlers in `main.js` that the old phone UI used (the phone now owns
  settings through `onPhone`). Extracted `makeNpc` and `syncVenueHost` so host
  schedules are one place. Traffic code untouched.

## Day 3 — In-game smartphone (complete)

Nine working sections in `src/world/phone.js` (data/rules) and
`src/world/game/phone-ui.js` (UI), rendered by `hud.js` from a payload the
session rebuilds on every scene, clock, save and phone action.

- **Contacts** — seven cast members with role, number, bio, venue; per-contact
  detail with Message, Call (logged, contact answers) and Navigate.
- **Messages** — seeded threads, unread counts, bubble history, quick replies and
  a text field; sending appends the message plus a scripted reply, raises an
  alert and persists.
- **Map** — SVG Midtown map with venue/van/objective markers, opening state,
  waypoint list and Go buttons that set a real navigation target: the minimap
  gets a nav marker, the HUD shows the distance, arrival is announced at 6 m.
- **Missions** — live run with per-objective progress, catalogue with rewards,
  completed count and mission history.
- **Jobs** — venue shifts with hours, pay, reputation, open/closed/done state,
  plus seven career gigs gated on reputation; Go routes to the venue.
- **Profile** — avatar, background, career, cash/reputation/XP/level with a
  progress bar, skills, missions and releases, Save career.
- **Garage** — owned vehicle with plate/condition/fuel, "Retrieve here" (van
  spawns in front of the player, refused indoors or while driving) and Navigate.
- **Settings** — audio, graphics profile, time of day, look sensitivity, touch
  controls, reduced motion, large text, traffic fines; every change writes to
  `save.settings` and applies live (large text, touch pads, fines, sound).
- **Alerts** — mission/venue/fine/message/job notifications with unread styling,
  open-to-section, mark all read and clear.

Phone behaviour: opens with P or the ☎ button, closes with P/Escape/✕, lives in
an overlay so it never feeds the movement stick, ignores movement keys while
open (and clears them), shows a badge with the unread count, animates in, and
remembers the active section. Data lives in `save.world.phone` and survives a
reload; `ensurePhone` seeds threads once.

Tests: `test/world-phone.test.js` → 11/11 (sections, contacts, seeding, send/
reply, read, calls, alerts, shifts+hours, career gates, map points, profile,
save round trip) plus a new venue schedule/shift test. Full suite 598/598.
Build: exit 0 (`world` 324.91 kB / 111.51 kB gzip).

Browser evidence (mission 3 running, mobile profile):

- All nine tabs rendered with live data; console empty.
- Sent "I have the loop." to Maya → thread 2 → 4 messages, reply "Bring it to
  the room.", alert created, unread badge 3 → 4.
- Contact detail → Call → call log entry and the contact's line as a toast.
- Map → Go (The Neon Room) → phone closed, "The Neon Room · 111 m" toast, banner
  "Navigating · The Neon Room", Clear worked; mission objective row appeared
  once the run advanced to "Drive to The Neon Room".
- Garage → Retrieve here → van moved from (-38, -96.5) to 8 m in front of the
  player (visible), toast confirmed.
- Settings → traffic fines off + large text on → `save.settings` and
  localStorage both updated, body class applied; after reload both persisted.
- Alerts → mark all read (badge 4 → 2, the two unread messages remain) → clear
  alerts (0 alerts, 7 threads kept).
- Layouts: 360×640 portrait shell 338×582, icon-only tabs, no page overflow;
  720×380 landscape shell 560×362 with label tabs; 1280×800 centered 420×628.
- Moving keys while the phone was open did not move the van or player.
- Day 2 gaps in the same session: tapped the door prompt to enter the Neon Room
  (visits 3), took the load-in shift ($70, `shifts: 1`, "done today" prompt),
  and at 12:00 saw "The Neon Room is closed · doors 21:00 – 05:00" with 0 hosts;
  at 23:00 the host returned.

Limitations: still software rendering (~3–7 fps in the cloud browser, 12 fps at
mobile profile with a tiny canvas) — not a phone GPU benchmark. Phone layout was
measured in a same-origin iframe at exact viewports, not on a physical device.
No screenshots were taken.

## Day 4 — Five additional missions (complete)

`src/world/day4-missions.js` holds the five missions as pure data (beats,
dialogue, choices, consequences); `mission-state.js` maps their objectives to
runtime events; the session runs them inside the rooms and streets that already
existed. Nothing in traffic, venues or the phone was replaced.

| Mission | Where | Objectives (beats) | Decision |
| --- | --- | --- | --- |
| First Drop | The Vault | soundcheck (hold), play set (sequencer), aftermath (talk) | envelope: take / leave / call Maya |
| Crown Offer | The Vault | read contract (hold), call Maya (phone), decide (talk) | sign / counter / walk |
| The Vault Set | The Vault | build set (console), hold the room (hold), encore (talk) | encore / walk off |
| Harborline Money | The Current | tour the room (walk), negotiate (talk), sign or walk (talk) | equity / control / walk, then sign / don't |
| Flats Invite | Midtown drive | take the van, meet the crew (dialogue), run the straight | clean run / run for the card |

How it works:

- **Beats** are `hold` (press and hold E at a ring), `walk` (reach the ring),
  `perform` (live sequencer), `console` (sequencer save advances the mission),
  `call` (the objective completes when the player actually calls that contact
  from the phone) and `talk` (dialogue with a branch).
- **Rings** move to the current beat's point (`desk`, `stage`, or the live host
  position) and the minimap/phone map marker follows the same point.
- **Choices** are authorized by the mission's `branches`, pay their effects once
  through `applyDecision` into `profile.cash/reputation/xp` plus
  `world.story.decisions` and `world.story.flags`, raise a phone alert, and
  cannot be farmed: replaying to change the answer rewrites the decision and its
  flag but pays nothing (`paid: false`).
- **Leaving** a venue mid-mission keeps the run: the street offers only the way
  back into the mission venue, and stepping back in resumes the same step.
- **Retry** is on the completion screen ("Replay mission") and in Phone →
  Missions, which lists every implemented mission with Play/Replay.
- New missions appear in the phone's mission log, the HUD objective list and the
  structural playtest report (8 implemented missions).

Browser evidence (this build, software rendering, ~11–15 fps):

- Phone → Missions listed 12 missions with 8 Play/Replay buttons; Play on
  *Harborline Money* closed the phone and loaded The Current at `tour-pier`.
- Walking to the console advanced `tour-pier`; Skye's dialogue offered three
  options; picking *Take the control* wrote the decision, `harborline-control`,
  +$300, +10 rep, a "Decision · Harborline Money" alert, and advanced to
  `sign-or-walk`.
- Advancing a branch line without choosing is refused (the continue button is
  hidden; the player must pick).
- Completion: $2,200 · +14 rep · +420 XP, rows including
  "Decision · Take the control", and a Replay button that restarted at step 0.
- *Crown Offer*: holding E at the front desk passed `read-contract`; calling
  Maya from Contacts → Call passed `consult-maya` ("Objective: Decide");
  tapping the prompt at Rome opened his dialogue; *Counter the offer* completed
  the mission ($5,000 · +10 rep · +400 XP, +$400 and +6 rep from the decision).
- After a reload both decisions, their flags and the completed list were still
  in `tgg-world:saves:v1`.

Tests: `test/world-day4.test.js` → 7/7 (chapter counts and scene wiring, every
objective has an event and a beat, every choice is authorized/voiced/paying,
decisions persist once, all five missions run end to end through the state
machine, phone list exposes them). Full suite **605/605**, build exit 0
(`world` 344.13 kB / 117.45 kB gzip).

Fixed during playtest: a branch line could be skipped with the continue key
(hud now refuses), and a tap on a talk prompt now acts on the beat immediately
instead of waiting for the next frame.

Not verified in the browser: the live-set beats (First Drop's set, The Vault
Set's console/encore) and the Flats drive to the finish marker — they are
covered by the end-to-end state-machine tests, not by a playthrough. Software
rendering (~11–15 fps) makes a 130 m drive impractical to script.

## Backlog after Day 2

Day 5 seven careers · Day 6 open-world/graphics pass with PC and Android
profiles · Day 7 integration and final report. Then street racing, more
districts, avatar customisation.

Known gaps: venue interiors have no traffic (by design); garage purchases and
repairs are not implemented (retrieval only); job shifts are venue shifts and
career gigs are tracked, not yet separate activities (Day 5).

Next task: Day 5 — the seven careers, each with its own progression, work and
payoffs, built on the venue shifts, career gigs and Day 4 decision flags.
