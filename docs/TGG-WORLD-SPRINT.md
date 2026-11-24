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
| `038b08f` | Day 4: five additional playable missions with decisions, consequences and retry. 605 suite, build green. |
| `38e1e4b` | Day 4 playtest fixes: Flats Invite triggers, venue-aware sequencer copy, van reverse-out. 607 suite. |
| `364e457` | Day 5: seven career tracks with ranks, venue work, payouts and a phone career card. 615 suite, build green. |
| `6071597` | Day 5 review: one career surface in Jobs, career work moved to the work station. 614 suite, build green. |
| `6267a12` | Day 5 payoff: Day 4 flags move pay/XP, gate three ranks and unlock side work; prompt priority extracted and unit-tested. 624 suite, build green. |
| `8f00fde` | Payoff review: one shared payout path for both kinds of career day, dead leverage notes dropped, unlocked side work listed on the Jobs card. 625 suite, build green. |
| `cb13c6d` | Mission starts cancel the open conversation; a stale beat continuation is ignored once the run is replaced. 625 suite, build green. |
| `7741127` | Dialogue-cancel review: all six conversation continuations guard their run, and the fix is verified in the browser. 625 suite, build green. |
| `47ab4e3` | Mission/session lifecycle audit: scene+run guards on every async continuation, completion/phone and door/dialogue locks, sequencer banking guard, save-isolation tests. 628 suite, build green. |
| (this batch) | Garage service: paid repair/refuel, fuel burn from driving and condition wear from fines, mobile service buttons, garage tests. 633 suite, build green. |
| (this batch) | Review fix: reviewer release is ownership-aware. Expansion: Harborline and West Depot enterable, two hosts, two sidewalk routes, three more playable missions and depot career work. 731 suite, build green. |
| (this batch) | Venue/host correction: Meridian Sound plays at The Neon Room with Marisol booked as host; Signature books Maya into the Harborline boardroom. Room-scene and story-venue consistency test. 732 suite, build green. |
| `d44149e` | Host-booking audit: all indoor host beats now spoken by the mission giver booked into the room; Crown Offer and The Vault Set giver Rome, Harborline Money giver Skye, Live at The Current host Zara. Host-speaker/giver regression test, three browser replays. 733 suite, build green. |
| (this batch) | Atmosphere: deterministic weather blocks with transitions, rain streaks, wet-road materials, venue room tone with rain layer, weather-aware pedestrians, Weather effects setting. Browser rain/drive/venue/toggle evidence. 742 suite, build green. |
| (this batch) | Mobile pass: 360/390/landscape/desktop layout, touch driving, phone, pause and avatar creator. Fixed mission Play targets, phone close/tabs and creator field/chip sizing. 742 suite, build green. |
| (this batch) | Weather transition status: blended condition now drives label, HUD summary and toast; wet Clear no longer claims dry. Review fixed muted ambience startup. 744 suite, build green. |
| (this batch) | TV/full-screen: edge-to-edge menu, Fullscreen API controls, display profiles with persisted UI scale, TV render budget, live viewport reflow. 747 suite, build green. |
| (this batch) | TV launch route: `play.html` / `?launch=full` branded entry, one-tap full screen, direct career play, TV-mode menu link and windowed fallback. 749 suite, build green. |
| (this batch) | TV launch resume: routes forward from the furthest completed mission, resumes the latest mission for a completed career, and reuses the shared career summary. 750 suite, build green. |
| (this batch) | Auto-Route Director v3: launch screen names the resume mission and offers Resume / Explore Midtown / Choose Destination. Mission cards keep progression prerequisites; job, business and activity cards open their real venue interior and ring instead of borrowing a story mission. Free roam verified for door entry, van entry and restart. 754 suite, build green. |
| (this batch) | Payout-once venue routes: activity payouts are limited to one per venue per in-game day and persist through reload; a completed career shift blocks the same room's fallback shift that day. Browser payout, repeat-interaction and reload checks pass. 754 suite, build green. |
| (this batch) | Mandatory payout guard: no venue activity can pay without an explicit in-game day. Batch 1 audit also added the missing Harborline pier-brief and West Depot rehearsal sequences. Harborline browser interaction paid once and gated. 755 suite, build green. |
| (this batch) | Venue activity scripts extracted to `src/world/venue-activities.js`. A table-driven regression proves all eight venues have dialogue/choice/outcome and same-day lock. West Depot browser-walked: $140 once, then locked. 757 suite, build green. |
| (this batch) | Fresh review found no stale inline scripts or bypassed payout paths. Neon Room sequencer browser-walked: approved live set, +$180 once, `sets: 1`, same-day ring lock held. 757 suite, build green. |
| (this batch) | FreeBuff Specialist Skills: 27 definitions, deterministic assignment, independent review, coordinated work orders and a working dashboard. Session payout path now uses one planner for dialogue and sequencer branches. 769 suite, build green. |
| (this batch) | Seven-career production loops: 21 venue gigs, cash/XP/reputation, three milestones and unlocks per career, persistent progress, same-day replay protection, session-level venue branch tests and phone progression board. All seven careers browser-walked. 781 suite, build green. |
| (this batch) | Specialist simplification: removed the unused demo alias and a redundant definition lookup, and made one reviewer-independence check serve both assignment and work-order gates. 781 suite, build green. |
| (this batch) | Story Bible canon audit + Phase 2: five homecoming characters and the existing Otis Bram / Dee Marchetti NPCs added as cast records; Otis/Dee naming, Flats giver, Neon Room staging and decision flags reconciled; legacy 12-id projects still load. 812 suite, build green. |
| (this batch) | Phase 2 career storylines: seven full career narratives built on the 21 existing gigs, the new homecoming cast and the Act 3/4/5 modules; runtime venue-NPC canon recorded (Nia at The Neon Room, Skye at The Current, Marisol at Vega Casting); Cass Rowan's missing cast record flagged. Docs only, no runtime change, 812 suite green. |
| (this batch) | Phase 2 close-out: five backgrounds reconciled as returns — `outsider` relabelled *The Long Way Back*, all five blurbs reframed, career entry points mapped across the seven paths; ids, districts and effects unchanged. Background copy + docs only, 812 suite green. |
| (this batch) | Phase 3 Act 1 screenplay: 25 scenes across chapters 1.1–1.5 in the existing `SCENES` shape, 17 of 19 cast on screen, backgrounds spent as dialogue only, 17 ledger flags assigned, Gate 9 overlap reduced to one dialogue retrofit (R1). Docs only, 812 suite green. |
| (this batch) | Phase 3 mission graph: 13 missions, 3 runtime chapters, Act 1's 5 chapters, 7 career ladders and 14 career chapters in one graph plus a machine-readable twin; 14 prerequisite conflicts registered, 4 of them decisions that gate Act 4. Docs + data only, no runtime file changed, 812 suite green. |
| (this batch) | Phase 3 decisions + Act 4: D1–D5 accepted and recorded in the graph (derived mission access, Midtown removed, `gate9-called`, 4.3 as festival container, festival/catalog flag families). Act 4 written as 24 scenes across 4.1–4.5 against the graph's entry and exit contracts, 19/19 cast on screen including Voss and Rae, 21:08, 30 flags. Docs only, 812 suite green. |

## Phase 2 — narrative foundation (complete)

Delivered across `af1633e`, `b473db4`, `c403f53` and this pass:

- Story Bible 1.0 canon-audited against the runtime missions, flags, venue NPCs and cast.
- 19 cast records: the original twelve plus Nadine Rowe, Imani Rowe, Dre Whitfield, Keon Mercer, Rae Sloane, Otis Bram and Dee Marchetti.
- Seven career storylines with doors, nine-room paths, Act 3/4 chapters, finales and epilogue poles.
- Five backgrounds reconciled as returns, with career entry points in bible §3.3.1 and `outsider` relabelled *The Long Way Back*.

Not delivered, and not to be reported as playable: missions, scenes, dialogue, decisions, flags, NPC placements, phone contacts or save changes. Cass Rowan's cast record stays open for a separate explicit pass. Phase 3 starts with the Acts 1, 4 and 5 screenplays and the mission dependency graph.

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

### Day 4 playtest — the three missions that had never run

All three were played in the browser on this build (software rendering,
~10–15 fps):

- ***First Drop*** (Neon Room set): soundcheck hold opened `play-set`; the
  sequencer open, pads programmed and "Play to the room" approved advanced to
  `aftermath` ("Set closed. The room stayed past one."); tapping Rome and
  choosing *Leave it on the table* completed the mission — $900 · +20 rep ·
  +450 XP, rows including the decision, with `independent` written to
  `world.story.flags`.
- ***The Vault Set*** (console + encore): the console beat opened the sequencer
  headed **THE VAULT · MIDTOWN** with "Save the set"; saving advanced to
  `hold-room`; holding E at 2.2 s advanced to `encore`; Rome's dialogue and
  *Play the encore* completed it — $1,500 · +18 rep · +500 XP, decision
  `play-encore` persisted through a reload.
- ***Flats Invite*** (the drive): taking the van started `meet-crew`; arriving
  at the venue ring opened Nia's terms; *Run for the card* advanced to
  `run-route` and reaching the stage-door ring completed the mission — $1,800 ·
  +16 rep · +480 XP, "Chapter 2 complete", decision persisted.

Fixed because of the playtest:

1. **Flats Invite could never finish.** Its beats pointed at `sceneInfo.triggers
   .pickup` and `.delivery`, which the district scene does not define, so the
   objective never resolved. The beats now use the venue and stage-door points
   the scene actually has, and the rings follow them.
2. **The sequencer said the wrong room.** Open at The Vault it still read
   "THE NEON ROOM · 8TH STREET" and promised "Maya listens twice". The heading,
   venue label and reviewer now come from the scene, so First Drop and The Vault
   Set read differently in each room.
3. **A van could wedge itself permanently.** Contact damped speed every frame
   the van touched a collider, so nosing into a wall left it at zero with
   reverse also damped away. Speed now only drops when the van is moving into
   the obstacle; `test/world-driving-recovery.test.js` covers both directions.

Not verified: the drive was completed with the van parked at the finish ring
after the traffic-lane route boxed the autopilot in twice (`debugSetVan`
hook), so the hand-driven last 30 m and the general feel of a full run are
still open. The drive physics, van entry, arrival rings, dialogue, choice and
completion were all exercised.

## Day 5 — Seven careers with progression (complete)

`src/world/careers.js` gives each of the seven careers a track:

| Career | Home venue | Work | Ranks |
| --- | --- | --- | --- |
| Music Artist | The Neon Room | Play your own set | Open mic → Support act → Headliner → Name on the bill |
| Music Producer | The Vault | Run a session | Beat maker → Session producer → Credited producer → Executive producer |
| DJ | The Vault | Take the late slot | Warm-up → Resident → Guest slot → Room mover |
| Actor & Filmmaker | Vega Casting | Read for the part | Extra → Callback → Principal → Lead |
| Content Creator | 91.7 The Current | Record the segment | First post → Segment → Series → Platform |
| Entertainment Entrepreneur | The Vault | Close a deal | Hustler → Operator → Partner → Owner |
| Event Promoter | The Neon Room | Run the night | Flyer run → Night promoter → Series promoter → Market maker |

- **Work** happens at the venue's work station (the ring that used to hold only
  the door/load-in shift). At the career's home venue the station offers the
  career first — "Press E to run a session for a paying artist · $260 · Beat
  maker" — and the ordinary shift on any day the career has already paid. It
  pays once per in-game day, only inside that room and only while the venue is
  open. The room's activity ring is untouched: you can always pitch, audition,
  broadcast or play the set.
- **Progression** is career XP with four ranks (0 / 120 / 320 / 700). Each rank
  multiplies pay (1 → 1.35 → 1.8 → 2.4) and carries its own perk, which the
  phone prints as the next unlock. A rank-up adds reputation on top of the
  usual +2 and is announced as a subtitle.
- **State** lives in `world.career` (`careerId`, `xp`, `gigs`, `lastWorkDay`,
  last 12 history entries) and survives save/reload; the work also raises a
  phone alert with the rank and the pay.
- **Phone → Jobs** has one career surface: a career card with the label and
  rank, a progress bar to the next rank, the perk behind it, the venue and work
  detail, today's status ("Working · $260" / "Done for today" / "Closed · doors
  21:00") and a Go button that navigates to the venue. It replaces the old
  seven-row "Career work" list, which repeated the same information and
  competed with the card (`CAREER_GIGS`, `careerJobs` and `careerRows` are
  gone). Profile rows carry `careerRank` and `careerXp`. When a decision
  unlocks work in a second room, the same card lists it under "Unlocked in
  another room": venue, work, pay, career XP, today's status and a Go button
  that navigates there, so the payoff is findable without walking every venue.

### What the Day 4 decisions are worth

The five missions end in flags (`independent`, `crown-deal`, `vault-encore`,
`harborline-equity`/`harborline-control`, `flats-card`, …). Careers read
`world.story.flags` three ways:

| Mechanism | Data | What the player feels |
| --- | --- | --- |
| **Leverage** | `CAREER_LEVERAGE`: a flag moves pay by a fraction and adds flat career XP for the careers it belongs to (e.g. Independent +20% and +2 XP for artist/dj/producer/creator; Crown money −15% for artist/dj/producer; the Vault encore +15%/+1 for artist/dj/promoter; Harborline equity +20%; the Flats card +15%) | The same night pays differently because of what you did in the story; leverage stacks and is printed on the phone card |
| **Rank gates** | `rank.requires` on Headliner (artist: Independent **or** the Vault encore), Guest slot (dj: the Vault encore) and Owner (entrepreneur: Harborline equity **or** control) | XP keeps counting, but the title and its multiplier hold until the decision that earns them. The phone card says "Next rank needs …", and the promotion (with its reputation) lands on the first day of work after the flag is earned (`world.career.rankIndex` remembers the banked title) |
| **Side work** | `CAREER_SIDE_WORK`: the Vault encore unlocks "Play the encore slot" at The Vault for artists ($180, +8 XP); Harborline signed unlocks "Run the station night" at The Current for promoters ($200, +8 XP) | A flag buys work in a second room, offered at that room's work station ahead of the door shift, once per day (`world.career.sideDay`), and listed on the Jobs card with a Go button to that room |

Both kinds of career day — the home-venue day and the side room — settle
through one private `settleWork()`, so pay, career XP, reputation, rank and
history cannot drift apart between them. The unused `note` strings on the
leverage entries are gone; the label on the phone card was always what the
player read.

Prompt priority inside a venue is now one pure function,
`src/world/game/venue-prompt.js` `ringPrompt()`: the activity ring always offers
the room's own activity, and the work station offers home career → flag-unlocked
side work → ordinary shift, with "closed" and "shift done" as terminal states.

Browser evidence (this build): a Music Producer save at 23:00 walked into The
Vault. Standing on the work station the prompt read "Press E to run a session
for a paying artist · $260 · Beat maker"; pressing E paid $260, +2 rep and 12
career XP, wrote `world.career` to `tgg-world:saves:v1` (`gigs: 1`,
`lastWorkDay: 3`) and toasted "Run a session: paid. Career +12 XP.". The same
day the station fell back to "Press E to work the door · $90", and the
activity ring still read "Press E to pitch the room". Phone → Jobs showed four
venue shifts + one career card ("Music Producer · Beat maker · Working · $260 ·
12 career XP · Session producer at 120 · Artists book hours, not favours.", bar
at 10%) and no second career list.

Tests: `test/world-careers.test.js` → 13/13 (the seven tracks; venue- and
schedule-gated work; one paid day per venue; no pay from the wrong room; twelve
days promoting the artist; rank maths; leverage moving pay and XP including the
Crown cut and stacking; rank gates capping a title, paying through the gate and
releasing the promotion once the flag lands; flag-unlocked side work limited to
its room, career and day; the phone card and the side work it lists; the save
round trip). New
`test/world-venue-prompt.test.js` → 6/6 covers the prompt priority (activity ring
never yields to career work; station order career → side → shift; closed venues;
the way out). Full suite **625/625**, build exit 0 (`world` 355.27 kB / 121.38 kB
gzip).

Not verified: career work from a brand-new career created through the creation
flow (the playthrough used an existing producer save), and the four rank-ups
were driven by the unit tests rather than by twelve in-game days in the browser.

### Mission starts close the old conversation

Starting a mission from the phone while another mission's dialogue was open
left that overlay on screen and kept input blocked in the new mission. The HUD
now exposes `cancelDialogue()`, which resolves the pending `playDialogue()` with
null, and `session.start()` calls it before `loadScene()`. Cancelling alone was
not enough: every conversation continuation ran against whatever `run` was live
when it resumed, so an abandoned line could dispatch its old event — or a venue
activity could pay its old outcome — on the mission that replaced it. All six
continuations (airport intro, venue activity, Day 4 beat dialogue, Zara, Maya,
collect-pay) now capture their run and return through one
`runStillActive(activeRun)` check.

Browser evidence: with the `m1-01` airport intro still on screen,
Phone → Missions → The Vault Set closed the conversation
(`hud.dialogueOpen` false, overlay hidden) and landed on `m2-02` at step 0
without advancing it. Separately, the pitch dialogue was open at The Vault while
standing on the activity ring; starting The Vault Set from the phone closed it
and left cash at $3,230 and `venues['the-vault']` at `deals: 0`,
`lastOutcome: null` — the abandoned pitch paid nothing. Both checks used the
real phone and mission UI; reaching the rings used `debugEnterVenue` and
`debugTeleport`.

Dialogue cancellation is DOM-bound, so it has no unit test; the 625-test suite
is unchanged and build exit 0 (`world` 355.49 kB / 121.43 kB gzip).

### Mission/session lifecycle audit

Searched every asynchronous continuation that can outlive a mission or scene:
the six `hud.playDialogue()` continuations, the two delayed scene-subtitle
chains on cargo arrival/delivery, the sequencer's `onSave` callback, the
completion card's buttons, venue doors, and the per-frame world clock. All
mission-bound work now checks `stillLive(activeRun, activeScene)`: a mission
start replaces the run, a door replaces the scene, and neither a stale beat, a
venue payout, a release nor a delayed subtitle is allowed through. Entering or
leaving a venue is refused while a conversation is open, so a modal cannot
survive a door. The completion card can no longer be undercut by the phone: P
is ignored while it is up, and `session.start()` hides it as well as cancelling
dialogue. The sequencer closes without banking a release or beat if its mission
or room is gone.

Failure/death: there is no player-death or mission-failure state in the game
(the mission timer is descriptive), and mission restart goes through
`session.start()`, so the same guards cover it. Save/load does not carry live
callbacks.

Tests: new `test/world-saves.test.js` (3) proves two careers keep separate
money, career XP, flags and side-work state, that paying one slot does not
rewrite the other, that deleting a slot leaves the rest, and that the
`SLOT_LIMIT` cap keeps the first slots. Full suite **628/628**, build exit 0
(`world` 355.73 kB / 121.49 kB gzip).

Browser evidence: completing The Vault Set left the mission-complete card up;
P did not open the phone. A programmatic restart hid the card and returned to
`build-set` step 0. Opening the pitch dialogue at The Vault and pressing E on
the exit ring left the scene at `scene-venue-the-vault` with the dialogue still
open (the door is refused) instead of swapping scenes underneath it. Save
separation at the same moment: active `Buffy` / producer with $17,340, career XP
12 and no side-day; stashed `Encore Test` / artist with $3,230, career XP 8 and
`sideDay['vault-encore-slot'] = 1`.

Limitations: career creation still writes `slot-1` only, so two careers cannot
both live in the menu even though the save format and `writeSave` support
`slot-1..slot-3`; the artist profile used for browser tests is a separate
localStorage blob (`tgg-world:saves:artist-e2e`). There is no mission-death path
to test.

## Garage service and vehicle wear (complete)

`src/world/garage.js` owns the maths, `main.js` persists it and the phone only
renders quotes. Repair is $6 per missing condition point, refuel $4 per missing
fuel point; both refuse when cash is short and leave the save untouched. The
van burns 0.05% fuel per metre (banked in 20 m steps so the save is not written
every frame) and loses 2 condition points per traffic fine. The active vehicle
id is preserved when a service creates the garage block on an older save.

Tests: `test/world-garage.test.js` (5 tests) covers quotes, clamping, refusal
without cash, refused-service immutability, fuel burn, wear and active-vehicle
preservation. `npm test` → **633/633**; build exit 0
(`world-BH7HlVTi.js` 358.47 kB / 122.27 kB gzip).

Browser evidence at 390 px and 1280 px: refuel took $72 for 82→100 fuel;
repairing 40→100 condition took $360; both updated the card, showed a toast and
were written to `tgg-world:saves:v1`. After a full reload the tank and condition
stayed at 100. A red-light run (teleported to the Studio Row/Meridian junction,
traffic laws on) raised violations to 1, fined $50 and dropped condition
100→98; driving 21 m dropped fuel 100→99. With $50 cash and a damaged van the
Repair button was disabled, clicking it changed neither cash nor condition, and
the stored save still read condition 100 (the in-memory damage was QA setup).
The mobile repair button re-verified at 390 px ($12 from 98 condition, persisted).
Retrieval still answers "You are already in the van" without charging. The phone
tab rail is wider than a phone and scrolls horizontally (613 px of tabs in a
410 px rail); the last tab is reachable, so no tab is clipped out of existence.
Screenshots: `artifacts/garage-mobile.png`, `artifacts/garage-desktop.png`.

Limitations: condition wear was verified through a real red-light violation with
the van teleported to the junction rather than driven there, because the cloud
browser renders this scene at ~1–3 fps; fuel burn was driven for real. There is
no Android device test — mobile layout is a browser viewport check only.

## Paint customisation (complete)

`src/world/garage.js` holds a fixed five-colour catalogue (Bone `#e6e2d6`,
Midnight `#1f2a3a`, Marigold `#d58a2a`, Teal `#2f6f6a`, Oxblood `#6e2a2e`).
Painting is free, validates the vehicle and colour id, never touches cash,
condition, fuel or ownership, and persists as a hex string on the vehicle.
`session.setVehiclePaint` recolours the van's painted body material immediately;
the saved colour is reapplied on every spawn, including after a reload.

Browser evidence (rebuilt preview): all five swatches set both the save and the
live material to the same hex in order — `#e6e2d6`, `#1f2a3a`, `#d58a2a`,
`#2f6f6a`, `#6e2a2e` — with the active ring following the selection and the
toast naming the colour. Cash stayed $850, condition 100, fuel 82, one owned
vehicle, `activeVehicleId` still `cargo-van`. Driving moved the van and kept
Oxblood on the mesh; a full reload restored Oxblood from `tgg-world:saves:v1`
and the Garage card showed its swatch active. No console errors.

Tests: `test/world-garage.test.js` now covers the catalogue, free painting and
refusal of unknown colours or vehicles.

Limitations: paint is one body colour (no liveries, decals or per-panel work);
the visual check reads the material hex and the browser render, not a calibrated
screen capture. No Android device is available.

## Phone layout on small screens (complete)

The nine-tab rail is now a fixed five-column, two-row grid inside the phone
shell at every width, so every section is on screen without a horizontal hunt.
The shell is sized against its padded container (`min(420px, 100%)` plus
`min-width: 0`) instead of raw `100vw`, which previously pushed the 360 px shell
past the right edge.

Measured with CDP device emulation (the cloud browser otherwise reports a
440 px window): at 360×740, 390×844, 844×390 and 1280×800 the rail has zero
horizontal overflow, all nine tabs sit inside the rail, the shell fits the
viewport, and the document has no horizontal scroll. Touch targets are at least
57×46 px at 360 px (46 px tall in landscape, raised to 50 px by the coarse-
pointer rule on real touch devices). Every tab was clicked at 390 px and
rendered its section (Contacts, Messages, Map, Missions, Jobs, Profile, Garage,
Settings, Alerts); Profile shows Buffy, $850 and 14 reputation. Console clean.

Limitations: viewport emulation, not a physical Android device.

## Vehicle feel, damage and fuel (complete)

`src/world/driving.js` now tapers torque near top speed, adds engine braking
while coasting, stops the van cleanly on the brake without reversing it, speeds
up low-speed steering for parking, and keeps speed-sensitive steering authority.
`resolveObstacles` reports the speed a collision shed; a hard hit (≥4 m/s)
costs 2–8 condition points through `impactWear` and shows a toast, with a
critical-condition warning below 25%. Condition now affects handling: below 30%
the van tops out at 18 m/s with weaker acceleration; at 0% it is limited to
6 m/s and the HUD says to repair it. An empty tank cuts the throttle entirely
and tells the player to call the vehicle in. Fuel burns at 0.015% per metre
(~6.7 km per full tank) instead of 0.05% (2 km), banked every 20 m.

Tests: 638/638 (`test/world-driving-recovery.test.js` adds torque taper,
engine braking, braking, low-speed steering and collision-impact coverage;
`test/world-garage.test.js` adds impact-to-wear and the new fuel rate). Build
exit 0 (`world-ChHbqcIk.js` 360.99 kB / 123.28 kB gzip).

Limitations: impact damage and the limp/wrecked profiles are covered by unit
tests and the runtime code path, not by a scripted high-speed crash in the
cloud browser (it renders this scene at ~1–3 fps). The van still cannot be
towed from the world; recovery is the phone's retrieval/refuel flow.

## Backlog after Day 2

Day 5 seven careers · Day 6 open-world/graphics pass with PC and Android
profiles · Day 7 integration and final report. Then street racing, more
districts, avatar customisation.

Known gaps: venue interiors have no traffic (by design); one owned vehicle;
career payoffs beyond cash, rank gates and side work (releases, venue ownership)
are not built; there is no tow truck or fuel-can item.

Next task: Day 6 — the open-world and graphics pass, with the PC and Android
profiles, the remaining career payoffs (release and venue ownership hooks per
track), more traffic routes and a second ownable vehicle. Then street racing,
crews and car meets; more NPC schedules.

## Sprint status after the paint, phone and agency batch

Counted from the source data, not from the plan: `src/world/data/story.js`
marks **eight missions implemented and playable** (1.1–1.4 and 2.1–2.4) and four
chapter-three missions designed; `src/world/careers.js` defines **seven career
tracks** (artist, producer, DJ, actor, creator, entrepreneur, promoter), each
with rank gates, work and side work. That satisfies the five additional
playable missions and the seven careers queued for this sprint. The browser
also shows eight Play buttons on the main menu.

The remaining sprint work is the open-world/city expansion, the graphics and
performance pass, and the final integration regression run. It is queued, not
claimed as done.

A separate expansion now lives beside TGG World: the **TGG AI Production
Agency** (`src/agency/`, `docs/TGG-AGENCY.md`), reached from the main menu as
Agency HQ. It has 1,107 agent configurations, fifty departments, a working
dispatcher and review workflow, and its own storage key, so it never mixes with
TGG World saves, projects, the studio or release artifacts.

Verification for this batch: `npm test` → 658/658; build exit 0
(`world-CxQVvKti.js` 442.46 kB / 147.77 kB gzip). The browser confirmed the
TGG World menu (8 playable missions), paint persistence (Marigold restored),
the two-row nine-tab phone rail and the Agency HQ example project (8/8 tasks,
8 reviews, delivery record) at desktop and a true 390 px viewport, with no
console errors.

## City expansion: Meridian Diner and Crown Records (complete)

Two more businesses are now enterable from the district, bringing the venue
table to six. `src/world/venues.js` adds `meridian-diner` (lunch rush, breakfast
prep shift, Cass Rowan on the line) and `crown-records` (listening session,
counter shift, Otis Bram on the floor). Both have their own hours, activity and
shift rings, payout tables (`meals` +$90 / +2 rep / +60 XP; `sales` +$110 /
+3 rep / +70 XP) and three-choice dialogue. `src/world/data/district.js` places
the buildings, landmarks, hosts, routes (`diner-walk`, `crown-walk`) and two new
neon signs; `src/world/game/interiors.js` builds their counters, booths, crates
and listening-room props.

`src/world/game/city.js` renders the new neon, and `src/world/game/engine.js`
adds adaptive quality: when frame time stays above budget it lowers render
scale toward 0.6, clamps the pixel ratio at 0.75 and the draw distance at 70 m,
with hysteresis so it does not oscillate. The HUD performance stats expose the
live result.

Tests: `test/world-city-expansion.test.js` (6) covers the new venue data,
outcomes, hours, hosts, routes, landmarks and adaptive floor; the updated
`test/world-venues.test.js` asserts six venues. Affected world tests: 43/43.
Full suite: **688/688**; build exit 0 (`world-rKPvX-dA.js` 514.13 kB /
170.05 kB gzip).

Browser evidence (rebuilt preview, 1280×800):

- `debugEnterVenue('meridian-diner')` entered `scene-venue-meridian-diner`
  with one NPC; at 12:00 the ring read **Press E to cover the lunch rush**. The
  full dialogue (Cass's three lines, then the `fast` choice) paid **+$90** and
  recorded `meals: 1`.
- `debugEnterVenue('crown-records')` entered the shop with one NPC; at 12:00
  the ring read **Press E to run the listening session**. The `story` choice paid
  **+$110** and recorded `sales: 1`.
- After both activities and a save flush, `tgg-world:saves:v1` held cash
  **$1,050**, diner `meals: 1` and shop `sales: 1` in the same career slot.
- Interior performance read 21 fps at 105 draw calls / 10,288 triangles in the
  cloud browser, which is a software-rendered VM and not a frame-rate target.

Limitations: no physical Android device is available; mobile remains a viewport
check. The cloud browser renders the district at 1–3 fps, so city neon and
adaptive scaling are verified through the rendered scene, debug stats and unit
tests rather than a calibrated timed run. The two businesses have no unique
mission chain yet; they use the shared venue activity and shift systems.

## Agency factory batch (complete)

`src/agency/factories.js` adds ten production templates: game, website, mobile,
desktop, backend, music, film, 3D, brand and client. Each factory names the
department for every stage, adds an asset package where the work needs one, and
plans 8–9 dependent work packages assigned to registered specialists. Mobile and
desktop now have runnable code layouts alongside web, game, app and backend.

This batch also reviewed the provider path: task-specific model selection now
reaches the actual request (it was previously only named in the prompt), every
successful call records request and response size, HTTP status, model, request
id, attempts and elapsed time, and the adapter/dispatch code no longer uses
redundant dynamic imports or a duplicate endpoint branch. A new plan will not
staff an agent that is still blocked or working on an older project.

Verification: `npm test` → **696/696** (at that commit); build exit 0. Browser: all ten factories
created through the real intake form and run to delivery on fresh agency state —
10/10 delivered, 26 generated code files, executed suites (4/4 web, mobile,
desktop and game; 3/3 backend), asset manifests for the eight asset factories,
88 local runs and 0 model calls. No console errors.

No live provider credential is configured, so no successful model call is
claimed. Provider failure, cancellation, timeout, retry, redaction and usage
paths remain covered by the injected-fetch tests.

Next queue: multi-agent team configurations and structured handoffs; client
operations (intake, estimates, proposals and invoices behind authorization);
then TGG World city/NPC/mission expansion and the five remaining playable
missions.

## Agency teams, handoffs and client operations (complete)

The next sprint made the agency behave like a production company instead of a
collection of factory dashboards.

**Teams and reservation.** Planning now records a coordinating manager and one
team per department with its own manager, members, task ids and task kinds. Every
selected specialist is reserved for that project, so a second project cannot
staff the same agent; a blocked or failed agent is never staffed onto a new
plan. Each task carries written instructions, required inputs, acceptance
criteria, expected outputs and an assigned reviewer.

**Handoffs and dependencies.** Approving a task creates a handoff for every
dependent task in the same project, carrying the real artifact id, path,
revision, quality, file count, the review that passed it, the receiving task's
criteria and the expected outputs. The receiver's inputs gain the artifact path,
it cannot dispatch with a rejected handoff, and dispatch accepts each delivered
handoff with an audit event. Integration now requires an accepted handoff on
every dependency edge. The asset stage depends on research rather than design,
so design and asset dispatch in parallel while build waits for both.

**Overwrite protection.** An artifact path has one owning task. A second task
writing the same path fails as an explicit `artifact-conflict` instead of
silently replacing another agent's deliverable. Revisions append; earlier
artifact versions and the review that judged them are kept.

**Review.** The reviewer is always a different agent. Decisions are approve,
request-revision and reject. A rejected or revision-requested task returns to
its owner with feedback, a preserved previous artifact and a recorded decision;
approval is the only path to completion, handoff delivery and integration.

**Lifecycle.** Explicit assignment and acceptance are recorded, blocked work can
be reassigned, a project can be cancelled (open tasks stop, agents are released,
completed artifacts stay) and resumed (stopped tasks are re-staffed).

**Client operations.** `src/agency/clients.js` adds client intake and onboarding,
requirements and scope, estimates with computed contingency, quotes, approvals
and change requests, milestones and progress, invoice records with payment
status, delivery handoff from a real delivered project, support tickets, and
client audit. It uses its own storage key and never mutates a project. Every
financial or external step needs an explicit authorization naming an actor.
Authorizations record `externalEffect: 'none'`: no email, message or charge is
performed, and the UI and audit log say so.

**Visibility.** HQ gains **Teams & handoffs** (manager, teams, dependencies,
inbound handoff status, handoff ledger, review decisions, artifact versions and
execution evidence, blocked work, resume) and **Clients** (all client operations
behind one authorization block). Local artifacts, provider artifacts and model
calls are shown separately; an unchanged local record never becomes a model
claim.

Verification: `npm test` → **727/727**; build exit 0
(`world-C-3fxemT.js` 574.05 kB / 185.42 kB gzip). Browser (cloud Chrome, fresh
state): a `game` project ran through the real intake form to delivery with 9/9
tasks, 9 department teams, 9/9 accepted handoffs, 9 local artifacts, 0 model
calls and $0.00. Crown Records was then created and linked to that delivery: a
checklist-gated onboarding, requirements, a $3,300 estimate and draft quote,
an authorization refusal followed by approval, an approved change, a completed
milestone, `INV-0001` drafted → sent → paid behind authorization, a resolved
ticket and a delivery record. Five authorizations were recorded, all with no
external effect. Reload restored the project, teams, handoffs, review decisions
and every client record. No console errors.

No live provider credential is configured, so no successful model call is
claimed: the provider-call count in this batch is **0**. Live provider
verification, rendered music/film/3D assets, native mobile packages and signed
desktop installers remain unproven.

Next queue: connect an email/e-signature/payment provider to client operations
behind the existing authorization gates (still with no automatic sending), then
finish the remaining TGG World expansion lanes.

## Expansion batch — two rooms, three missions and a review fix (complete)

**Agency review.** `releaseReviewer` now clears an agent only when it owns no
task. Approval, rejection and project cancellation all use it, so a QA agent
that is also the owner of another task keeps its reservation across projects.
The regression test forces that exact overlap and also cancels the reviewed
project. Small cleanups: one client collection list instead of two duplicate
field arrays, one `priceLines` helper for estimates and invoices, a simpler
invoice audit line, and dead test/helpers removed.

**New enterable locations.**

- `harborline` (office) — pier-room briefs ($200, +4 reputation), front-desk
  shift, 09:00–23:00, host Ade Okonkwo. The office interior has a meeting table,
  glass wall and pier model.
- `west-depot` (warehouse) — rehearsals ($140, +3 reputation), gear-haul shift,
  08:00–22:00, host Dee Marchetti. The rehearsal room has a riser, amp stacks,
  flight cases and mic stands.
- Both are real buildings with lit storefronts, map landmarks, blade signs, and
  doors and loiter points outside every collider.

**City life.** Two new scheduled sidewalk routes (`depot-walk`,
`harborline-walk`) with load-in and office schedules plus three barks each, and
two named NPCs in the city cast with work/idle windows, proximity lines and
host identities matching their venues.

**Playable missions (three new, all with a real decision).**

- `m2-05-depot-session` (West Depot): clear the riser → run the rehearsal →
  credit the crew, buy the room, or walk the session out.
- `m3-01-the-split` (The Neon Room): hear Nia out → cut the record on the
  console → sign an even split, keep the majority, or buy her out.
- `m3-02-live-at-the-current` (91.7 The Current): build the show → go live →
  name Voss, duck the call, or take him apart on air.

Each mission has a matching story-catalogue entry, objective event, playable
scene mapping and completion card. The catalogue now has 11 implemented
missions (8 beat-driven).

**Career progression.** `split-even` and `depot-crew` are career leverage for
artist/producer/promoter pay and XP, and `depot-crew` unlocks a paid producer
rehearsal slot at West Depot through the existing once-per-day side-work path.

Verification: `npm test` → **731/731**; build exit 0
(`world-BcSjiqWj.js` 588.94 kB / 189.70 kB gzip). One unrelated recent-projects
test flaked on a 1 ms timestamp on the first run and passed on the clean rerun;
no assertion was changed.

Browser smoke (cloud Chrome, production preview): the menu loaded the new
bundle with no console errors, listed **11 playable missions**, showed Depot
Session, The Split and Live at The Current with Play buttons, moved CH 2 and
CH 3 to IN PRODUCTION, and the footer now derives “11 playable missions” from
the catalogue instead of a stale project document. Starting Depot Session from
the menu correctly opened the existing new-career avatar gate, so a full
mission playthrough was not completed in this batch and no playable-mission
browser evidence is claimed yet.

Next queue: browser playtest of Harborline, West Depot and the three missions;
remaining designed mission (`m3-03`, `m3-04`); more interiors on existing
buildings; traffic/vehicle customization; weather and audio pass; Android
viewport, touch, frame-rate and memory measurements; street racing stays a
later expansion.

## Browser playtest — the three expansion missions (complete)

**Test profile (normal gameplay path).** A fresh career was created through the
real four-step avatar gate on the production preview: name `Test Driver`,
background Hometown Hero (Old Meridian), career Producer. No save was seeded and
no gate was bypassed; the profile was written to `tgg-world:saves:v1` by the
normal creation flow.

**Depot Session (`m2-05-depot-session`).** Started from the menu. Held E at the
riser through `load-gear`, held E again for `hold-rehearsal`, then talked to Nia
and chose **Put the crew on the record** (`depot-crew`). Objectives advanced
`load-gear → hold-rehearsal → answer-crew`; the decision was saved with
`paid: true`, `depot-crew` was set in flags, and the completion card showed
$1,400 +14 reputation. Observed career movement: $1,100 → $2,800, reputation
12 → 34, XP 0 → 480 (mission payout plus the $300/+8 choice and the release).

**The Split (`m3-01-the-split`).** Heard Nia out (`hear-nia`), opened the room
console at the desk, pressed **Save the set** to cut the record
(`studio-session`), then negotiated the sheet and chose **Split it even**
(`split-even`). Objectives reached `split-sheet`; flags `depot-crew` and
`split-even` persisted, completion card showed $2,500 +25 reputation. Observed:
$2,800 → $6,100, reputation 37 → 72, XP 600 → 1,320 (mission, $800/+10 choice
and console release).

**Live at The Current (`m3-02-live-at-the-current`).** Built the run order on
the studio console (`prep-show`), held E at the live mic for 2.4 s
(`go-live`), took Skye's call and chose **Name him** (`name-voss`). Objectives
reached `handle-call`; flag `voss-named` persisted, completion card showed
$1,200 +30 reputation. Observed: $6,100 → $7,700, reputation 75 → 113, XP
1,440 → 2,190 (mission, $400/+8 choice and console release).

**Persistence after reload.** A full page reload restored $7,700, reputation
113, XP 2,190, all three mission ids in `missionsCompleted`, all three decisions
(`depot-crew`, `split-even`, `name-voss`), all three consequence flags, and the
menu showed all three missions as **Replay**.

**Replay and duplicate rewards.** Replaying Depot Session through the menu
(second real start) and completing it with **Walk the session out** left cash,
reputation, XP and `missionsCompleted` unchanged at $7,700 / 113 / 2,190 / 3,
changed the recorded decision to `depot-walk` with `paid: false`, and wrote the
same values to localStorage. The playthrough exposed one UI honesty bug: the
replay completion card still advertised the first-clear payout even though
nothing was paid. Fixed in `finishMission`/`showComplete`: a replay now shows
“Replay — cash, reputation and XP were paid on your first clear.” and no reward
figures. Rebuilt and re-verified in the browser; the replayed card showed the
replay notice, no `.w-rewards` block and unchanged totals.

**Console.** No JavaScript errors during the playthrough; only Chrome's
`GL_CLOSE_PATH_NV` ReadPixels performance warnings.

**Flaky recent-projects test.** `test/program-wave49.test.js` W1-03 compared two
`loadRecentProjects()` calls whose junk `at: 'soon'` normalized to
`Date.now()` independently, so a 1 ms clock tick could fail it. The test now
asserts one normalized entry with finite `at`, name, mode and object count,
instead of comparing generated timestamps.

Verification: `node --test test/program-wave49.test.js` → 5/5; `npm test` →
**731/731**; `npm run build` → exit 0 (`world-CxG9FPG5.js` 589.12 kB /
189.76 kB gzip).

## Chapter 3 completed — Meridian Sound and Signature (browser-verified)

**`m3-03-meridian-sound`** plays at The Neon Room. Marisol has booked the room
from Nia and turns it into a benefit for the community hall: rally the room →
run the benefit on the console → decide the hall's future. The branch offers
`hall-funded` (+$500, +18 rep), `hall-press` (+26 rep) and `hall-sold`
(+$2,500, −20 rep), each stored as a world flag and career leverage
(`hall-press` boosts artist/producer/promoter pay and XP).

**`m3-04-signature`** closes chapter three in the Harborline boardroom, with
Maya booked into the room as its host. Cut the final master → sign the future →
let the record play out. `signature-own`
(+$3,000, +20 rep), `signature-share` (+$1,500, +30 rep) and `signature-sell`
(+$8,000, −15 rep) persist as flags; `signature-own` and `signature-share` are
career leverage for artists, producers, DJs and promoters.

Both missions are in the story catalogue as `implemented`, in the beat-driven
mission list, mapped to real scenes and objective events, and count toward the
menu and schema totals. The playable catalogue is now **13 missions** (10
beat-driven).

**Venue and host correction.** A review found the staging contradicted the
story: Meridian Sound was played inside the Vega Casting office, a casting room
whose host is a casting director, even though the mission is a community-hall
benefit; and Signature gave its lines to Maya while Ade, Harborline's normal
host, was the NPC standing at the host point. Meridian Sound now plays in The
Neon Room, and both missions book their giver into the room as the active host
(`roomHost`), so the room, the NPC, the host prompt, the dialogue speaker and
the sequencer reviewer all resolve to the same person. Nia is named in the
opening line as the person who gave Marisol the room. Marisol's venue role now
reads "Casting director · community hall" so her casting job and her hall work
agree. A regression test asserts every indoor beat mission's scene, story
playable scene and implementation venue match.

**Browser evidence (corrected staging).** Created a fresh career through the
real four-step gate: `Host Check`, Hometown Hero, Music Producer.

- Meridian Sound: scene `scene-venue-neon-room`, **MARISOL VEGA** opened the
dialogue with "Nia gave us the room…", the host prompt read "Marisol is holding
the buyer's letter", and the sequencer read "THE NEON ROOM · MIDTOWN" with
**Play it for Marisol**. Chose **Put it in the papers**. Card: $0, +35
reputation, +700 XP; career $1,100 / 76 reputation / 1,000 XP; decision
`hall-press` with `paid: true`.
- Signature: scene `scene-venue-harborline`, **MAYA OSEI** stood at the head of
  the table (Ade was not substituted), and the sequencer reviewer read **Play
  it for Maya**. Chose **Open the library**. Card: $10,000, +50 reputation,
  +1,200 XP; career $12,600 / 159 reputation / 2,540 XP; decision
  `signature-share` with `paid: true`.
- Reload: the menu restored both missions as Replay and kept $12,600 / 159 /
  2,540, both completion ids and both `paid: true` decisions.
- Replay: Signature choosing **Take Crown's deal** and Meridian Sound choosing
  **Fund the hall yourself** left the totals and the two completion ids
  unchanged, rewrote both decisions with `paid: false`, and showed the replay
  notice with no reward block on either card.
- Post-review smoke check against the rebuilt bundle repeated the host check:
  Marisol in The Neon Room, Maya in the Harborline boardroom.
- No JavaScript console errors; only the same WebGL ReadPixels warnings.

Verification: `npm test` → **732/732**; focused day-4/venue/production/district/
phone/careers tests → **72/72**; `npm run build` → exit 0
(`world-DnDrNKUL.js` 595.09 kB / 191.44 kB gzip).

**Host-booking audit (indoor beat missions).** Once `roomHost` began booking
the mission giver into the venue, every indoor `talk` beat at `host` was audited
against both the mission giver and the NPC now standing at the host point. Four
mismatches were found and fixed:

- **Crown Offer (`m2-01`)** — Vault host Rome spoke, but the giver was Deuce.
  Giver and story giver are now Rome; the story location is The Vault, and the
  logline keeps Deuce as the person who wrote Crown's paper.
- **The Vault Set (`m2-02`)** — Rome spoke; the giver was Skye. Giver and story
  giver are now Rome.
- **Harborline Money (`m2-03`)** — Current host Skye spoke; the giver was Ade.
  Giver and story giver are now Skye, the story location is Studio Row (The
  Current), and the logline says Ade sends the number to The Current.
- **Live at The Current (`m3-02`)** — the giver was Zara, but Skye held the host
  beat. The host lines, away text, prompt and the duck-Voss reaction now all
  name Zara.

First Drop, Depot Session, The Split, Meridian Sound and Signature already
agreed. A new regression test asserts every indoor host beat's `speakerId`
equals its mission's `giverId`, so a later staging edit cannot silently give the
lines to a different NPC.

**Browser evidence (host-booking replay).** Continued the `Host Check` career
and replayed the three previously verified missions through the real UI:

- **Depot Session** — scene `scene-venue-west-depot`, **NIA BELLAMY** spoke at
  the freight door. Chose **Put the crew on the record**; card $1,400, +14
  reputation, +380 XP, decision bonus +$300 / +8 reputation; career $14,300 /
  181 / 3,020.
- **The Split** — scene `scene-venue-neon-room`, **NIA BELLAMY** spoke at both
  the opening and the split sheet. Chose **Split it even**; card $2,500, +25
  reputation, +600 XP, decision bonus +$800 / +10 reputation; career $17,600 /
  216 / 3,740.
- **Live at The Current** — scene `scene-venue-the-current`; the sequencer read
  **Play it for Zara**, and **ZARA KADE** (not Skye) spoke at the host point.
  Chose **Name him**; card $1,200, +30 reputation, +650 XP, decision bonus
  +$400 / +8 reputation; career $19,200 / 254 / 4,490.
- **Reload** — the menu restored all three missions as Replay, and storage kept
  $19,200 / 254 / 4,490, five completion ids and five `paid: true` decisions.
- The cloud tab was backgrounded during the first start; Chrome paused
  `requestAnimationFrame` (0 fps, no prompt) until the tab was brought to the
  front. After focus the scene ran at 14 fps / 73.8 ms in software rendering —
  VM measurement, not a physical-device claim.
- No JavaScript console errors.

**Browser evidence (corrected chapter two hosts).** Continued the same
`Host Check` career and replayed the three chapter two missions through the
menu and real dialogue UI:

- **Crown Offer** — scene `scene-venue-the-vault`, **ROME CASTELLANOS** held the
  host beat. Chose **Counter the offer**; card $5,000, +10 reputation, +400 XP,
  decision bonus +$400 / +6 reputation; career $24,600 / 270 / 5,010.
- **The Vault Set** — the sequencer read **Play it for Rome**, and **ROME
  CASTELLANOS** spoke at the encore beat. Chose **Play the encore**; card
  $1,500, +18 reputation, +500 XP, decision bonus +$300 / +8 reputation;
  career $26,400 / 296 / 5,630.
- **Harborline Money** — scene `scene-venue-the-current`; **SKYE ADEYEMI**
  spoke at both host beats (negotiation and the signature). Chose **Take the
  equity**, then **Sign it**; card $2,200, +14 reputation, +420 XP; career
  $29,800 / 314 / 6,140. Only the first branch pays by design, so the decision
  record correctly shows `paid: false` for the second choice while the totals
  include the $1,200 equity bonus from the first.
- **Reload** — all three restored as Replay with $29,800 / 314 / 6,140, eight
  completion ids and eight decisions persisted.

Verification: `node --test` → **733/733**; focused day-4/venue/production/
expansion/district tests → **44/44**; `npm run build` → exit 0
(`world-DA4-fpv0.js` 595.15 kB / 191.44 kB gzip).

Still queued from the wider sprint: Android-sized layout/touch optimisation and
device measurements; more driving activities and vehicle opportunities; street
racing remains a later expansion. No API keys, provider calls, payments,
deployment or publishing were used in this batch.

## Atmosphere batch — weather, wet roads and room tone (complete)

**Weather model.** `src/world/weather.js` divides the day into four six-hour
blocks. A stable seed (the save's `world.weatherSeed`, with a fallback for older
saves) chooses clear, overcast, rain or storm for each block; the first 45
minutes of a block blend the previous condition into the new one, so rain
arrives over time. Wetness is separate from rain and remembers the previous
four blocks, decaying through a dry block, which is what keeps asphalt glossy
after a shower. The module also owns the rain-particle budget and the wet-road
surface values, all without Three.js.

**Rendering.** `src/world/game/weather-fx.js` draws one recycled `LineSegments`
buffer: 1,100 drops on desktop, 360 on the mobile profile, with streaks falling
around the player and respawning nearby. The city now returns its asphalt
materials, and the session darkens/smooths/reflects them as wetness rises.
`engine.applyWeather` layers sky tint, fog distance and exposure over the
existing clock lighting; adaptive quality includes the weather fog factor, and
rain is hidden indoors. The old street ambience is unaffected in dry weather.

**Room tone.** `src/world/ambience.js` adds eleven authored profiles (street,
airport, studio, and eight venues) with their own filter, bed level, hum and
rain attenuation. `audio.startAmbience` now rebuilds the bed when the room key
changes instead of keeping the street tone inside a venue, and adds a synthesized
rain layer driven by the weather. Rain on a diner roof is quieter than rain on
the depot loading dock.

**City life and settings.** Rain raises pedestrian pace by up to 18% and makes
sidewalk pairs less likely to stop and chat; the traffic layer derives both from
the weather context. The phone's Graphics section gains **Weather effects**,
persisted as `settings.weatherFx` (default true) and applied immediately: off
hides streaks, dries the roads and mutes the rain layer without changing the
forecast.

**Browser evidence (existing `Host Check` career, $29,800 / 314 / 6,140).**
Started Flats Invite into `scene-district` and set the city clock to 03:00 for a
rain block:

- Weather read **Rain · 61% · roads 49% wet**, city ambience **0.61**, 220 rain
  streaks (the cloud browser reports the mobile profile), and road roughness
  **0.30** against the dry **0.42**.
- Held W in the van for 1.2 s: 26 km/h, 16.7 m travelled, with 7 traffic cars
  and 10 pedestrians active. No JavaScript console errors.
- Entered Meridian Diner: ambience switched to **meridian-diner**, rain ambience
  fell to **0.248**, streaks hid (`drops: 0`) and road materials were absent
  because the room is indoors.
- The phone Settings row **Weather effects** toggled off: effects false, rain
  ambience 0, road roughness back to **0.42**, streaks 0; the setting persisted
  through reload. Toggling it back on through the phone restored effects and
  persisted `true` through a second reload.
- This is state-level browser evidence and a software-rendered VM measurement
  (about 14–22 fps in the rainy district), not a visual pixel review and not a
  physical-device claim.

Tests: new `test/world-weather.test.js` covers determinism, ranges, continuous
block transitions, wetness memory/decay, wet-road values, rain budgets, venue
ambience and summaries (8). `test/world-npc.test.js` adds the rain-pace check.
Full suite **742/742**; affected suites **61/61**; `npm run build` exit 0
(`world-DvjFCRLg.js` 604.16 kB / 194.99 kB gzip).

Next queue: more driving activities and vehicle opportunities; then the
remaining integration playthrough across every business, mission and save.
Street racing stays a later expansion.

## Mobile and viewport pass (complete)

Tested the built preview in the cloud browser at **360×740**, **390×844**,
**844×390 landscape** and **1280×800 desktop**. These are emulated viewports,
not physical Android or iOS hardware.

**Fixed.**

- Mission Play/Replay buttons were 39×22 px at 360 px. They are now **52×44**
  on narrow screens.
- The phone close button was 34×34. It is now **44×44** on narrow and short
  screens; phone tabs rise to **44 px** in short landscape.
- The avatar name field rendered **393 px** wide inside a 360 px viewport because
  its width excluded padding. Form controls now use `border-box`/`max-width`,
  and the field measures **313 px** at 360 px.
- Avatar option chips were 31 px tall. They are now **44 px**, creator buttons
  44 px, and range inputs 32 px on narrow screens.

**Results.**

- 360×740 menu: no horizontal overflow; Play buttons 52×44. In-game HUD fits:
  interact prompt 332×61, phone/pause 48×48, brake/ACT 74×74, objectives and
  stats do not overlap.
- 360 phone: shell 316×672, tabs 57×46, close 44×44, no overflow.
- 844×390 landscape: shell 560×372, tabs 105×44, close 44×44; HUD controls all
  inside the viewport.
- 1280×800 desktop: phone 420×677 and all HUD controls inside.
- 360 avatar creator: no horizontal overflow; name field 313×50; chips 44 px;
  the page scrolls vertically through the four steps.
- Simulated touch pointer events on the movement stick drove the van to
  **31 km/h** and moved it **4.5 m**; releasing the stick returned input to zero.
- 390×844 rainy district: 23 fps / 44.4 ms, 201 draw calls, 11,816 triangles,
  25 MB used JS heap (40 MB total, 4,192 MB limit), mobile profile. The VM is
  software-rendered, so these numbers are not device targets.

No physical device, multitouch pinch, iOS Safari or real touch hardware was
available, so none of those are claimed. Full suite stays **742/742**; build
exit 0 (`world-Dscj7m8O.js` 604.16 kB / 194.99 kB gzip; `world-DSPDsjvb.css`
63.29 kB / 13.00 kB gzip).

## Weather transition status (complete)

A block boundary used the incoming block's `id` and `label` while `rain` was
still blended from the outgoing block. On day 2, seed 17 at 06:00 the world had
**49% rain** but reported **Clear** in the HUD and toast.

- A single derived condition now drives `id`, `label`, `storm` and `skyTint`
  from the blended rain/cloud amounts. Rain stays named until it falls below
  8%; 80% or more is a Storm.
- `weatherSummary` uses the same 8% threshold. A clear sky with wet roads says
  **“Clear · roads 32% wet”** instead of **“Clear · dry”**.
- The transition toast calls `weatherNotice`, which is exactly the HUD summary
  plus “ · Midtown”, so the two cannot drift apart.
- Two regression tests cover a real rain-to-dry boundary and sample 40 seeds ×
  5 days at quarter-hour resolution for label/rain/summary agreement.

Browser evidence at the boundary: 06:00 → **“Rain · 49% · roads 65% wet”**
with the identical toast; 06:36 → **“Clear · roads 32% wet”** with the same
toast. No false “Clear” while rain was falling.

Fresh review also found that ambience started while audio was muted never built
its WebAudio nodes, leaving unmute silent until the next door. The last
ambience request is now stored and rebuilt on unmute. Full suite **744/744**;
build exit 0 (`world-XxHcW6hj.js` 604.32 kB / 195.09 kB gzip).

## TV full-screen and display profiles (complete)

- The menu no longer centres inside a 1560 px column on big screens. Auto treats
  **1600 px or wider** as TV/Big Screen, so both 1920 and 3840 use the full
  width. 1920 measured **1920 px**, 4K measured **3840 px**, and 3440 ultrawide
  measured **3440 px**; none had horizontal overflow.
- The 3D canvas fills the viewport at every tested size: 1920×1080, 3840×2160,
  3440×1440 and 390×844. The renderer and camera use ResizeObserver; UI class,
  UI scale and HUD reflow update immediately on viewport changes, with the
  renderer profile following after 180 ms.
- A visible **FULL SCREEN** button sits in the main menu and pause dialog. It
  uses the Fullscreen API from a real click, handles vendor fallbacks, and
  reports unsupported or blocked requests in place. Verified in the cloud
  browser: entering full screen changed the control to **EXIT FULL SCREEN**, and
  exiting returned it to **FULL SCREEN**.
- Display profiles: Auto / TV / Desktop / Mobile / Performance. TV uses a 260 m
  draw distance, 2048 shadows and a 1.5 pixel-ratio ceiling; Performance drops
  to 120 m, no shadows and 30 Hz. **UI scale** offers Auto, 90%, 100%, 115% and
  130%, persisted with the save.
- Persistence verified by selecting TV in phone Settings (body `tv`, renderer
  `tv`, saved `tv`), reloading to the same state, then selecting Auto at 390 px
  and getting body/renderer `mobile` again. Career stayed **$29,800 / 8
  missions**; no mission, reward or decision changed.
- Resize while playing: 390 → 1920 moved renderer from `mobile` to `tv` and the
  canvas to 1920×1080; 1920 → 390 returned both to `mobile` with every HUD
  control inside and no overflow.

Full suite **747/747**; build exit 0 (`world-BInfxlLb.js` 609.30 kB / 196.70
kB gzip; `world-ChFeltAu.css` 64.44 kB / 13.24 kB gzip).

Limitations: the cloud browser is software-rendered Chromium, so 4K frame rate
is not representative. No physical TV, Android device or TV browser was
available. Fullscreen was exercised in Chromium only; Safari/iOS fallbacks are
implemented but untested. 3840, 3440 and 1920 were emulated viewports, not real
panels.

### UI scale and pause full-screen follow-up

- UI-scale changes ran before `RUNTIME.save` was replaced, so the handler read
  the previous value. The pending scale is now passed explicitly: selecting
  130% at 1920 updated `--w-ui-scale` to **1.3** immediately, and the TV prompt
  and toast grew from 14 px to **18.2 px** without a reload.
- The setting saved `uiScale: 1.3`, survived reload, and reverting to Auto
  returned the live variable to **1.0** and saved `uiScale: 0`.
- Pause full-screen at **1920×1080**: modal 520×509, button 466×44 inside the
  viewport; clicked to `fullscreen: true` with **EXIT FULL SCREEN**, clicked back
  to `false` with **FULL SCREEN**.
- Pause full-screen at **390×844**: mobile modal 354×526, button 300×44 inside;
  entered and exited with the same label changes.
- Career unchanged throughout: **$29,800 / 8 missions**. Full suite
  **747/747**; build exit 0 (`world-DRgyrXfx.js` 609.34 kB / 196.71 kB gzip).

### Display-setting review

`applyDisplaySettings` now accepts the settings object directly instead of
reading `RUNTIME.save` and accepting a separate pending-scale override. The
phone handler passes `next.settings` before commit, so no setting effect depends
on assignment order and the override is gone. The boot-time call was redundant
with `showMenu` and was removed. Fullscreen buttons now rely on the helper's
default `w-btn` class, eliminating the duplicated `w-fullscreen-btn` class.

Re-verified after refactor at 1920: 130% gives `--w-ui-scale: 1.3`, saved 1.3,
18.2 px prompt; Auto gives 1.12, saved 0, 15.68 px prompt. Pause full-screen
still enters with EXIT FULL SCREEN and exits with FULL SCREEN; DOM class is
`w-btn w-fullscreen-btn`. Full suite **747/747**; build exit 0 (`world-BlO06YVV.js` 609.24 kB / 196.68 kB gzip).

## TGG TV launch route (complete)

- `play.html` is a real branded launch destination with its own TGG title,
  route label, career summary and one large entry control. `world.html?launch=full`
  (and `?play=1`) uses the same route.
- The entry tap requests browser full screen first, then starts the career
  directly, skipping the menu. It follows the furthest completed mission
  forward: a partial career advances to the next implemented mission, while a
  completed career resumes its latest mission instead of walking backward to
  an unfinished opening. Full-screen rejection or unsupported browsers still
  launch windowed and show a recovery toast.
- The main menu has a visible **TV mode** link to `play.html`.
- Verified at 1920: launch screen rendered, entry button 470×58 inside, click
  produced `fullscreen: true`, canvas 1920×1080, renderer `tv`, mission started,
  and cash remained $29,800. At 390: 354×52 button, inside, no horizontal
  overflow. `world.html?launch=full` rendered the launch screen with no menu.
- Browser full screen still requires the entry tap; a page cannot legally enter
  full screen on load without a user gesture.

Completed-career verification: the Host Check save (chapters 2–3 complete, chapter
1 opening missing) launched `m3-04-signature`, its latest mission, with cash
unchanged at $29,800. The regression test covers completed, out-of-order and
chapter-skipping completion lists.

Full suite **750/750**; build exit 0 (`main-C5PIssiD.js` 611.72 kB / 197.64 kB
gzip; `main-CEe1I_RN.css` 67.50 kB / 13.81 kB gzip).

## Auto-Route Director v3 (complete)

- The TV launch screen prints **RESUMES · Signature · ch3-room-808** under the
  career line, using the same progression-aware mission selection as the entry
  button.
- `src/world/auto-route.js` is a pure director over save progress, implemented
  missions, venue hours and the player's career. It returns the resume mission
  plus playable **MISSION / JOB / BUSINESS / ACTIVITY / EXPLORE** cards.
- Mission cards keep chapter and mission prerequisites. Job, business and
  activity cards carry a real `venueId` instead of a mission id, so they open
  the room that actually owns the activity rather than a story mission in the
  same building. Closed venues are disabled with their hours.
- Job cards focus the venue's staff ring (career work first, then side work and
  the daily shift). Activity cards focus the venue activity ring (set, interview,
  audition, pitch, lunch rush, listening session or rehearsal). Business cards
  open the venue interior without a focus ring.
- Launch choices stay one tap each: Resume opens the resume mission, Explore
  Midtown starts true free roam, and Choose Destination expands the grid. Free
  roam uses a null mission with no objectives, while district doors and the van
  stay usable. Pause/restart returns to free roam.
- Browser verification against the Host Check save:
  - activity card **pitch the room** entered `scene-venue-the-vault` with
    `missionId: null`; walking to the ring and pressing E opened the real Vault
    pitch dialogue.
  - job card **Run a session** entered The Vault; the staff ring prompted
    `run a session for a paying artist · $429 · Beat maker`.
  - business card **The Neon Room** entered `scene-venue-neon-room` with
    `missionId: null`.
  - free roam: the van prompt appeared, E changed the session to `vehicle`, the
    door prompt opened The Vault, and `restart()` returned to `scene-district`
    with `missionId: null`.
- Cash stayed **$29,800** throughout. Console output contained only WebGL
  readback performance warnings from the browser check.

Full suite **754/754**; build exit 0 (`main-DTXpBi2k.js` 616.09 kB / 199.16 kB
gzip; `main-D-wJfMeW.js` game runtime 1,159.26 kB / 397.16 kB gzip).

## Payout-once venue routes (complete)

- `applyVenueAction` now records `lastActivityDay` and refuses a second paid
  outcome for the same venue on the same in-game day. The pure tests cover all
  eight venues, next-day payouts, closed rooms, and save round-tripping of the
  day marker.
- The activity ring shows **done today · back tomorrow** after the first payout
  and does not reopen the activity. The Neon Room live-set save path uses the
  same gate.
- At a career's home venue, once the career shift has paid, the work station no
  longer offers the ordinary fallback shift that day. It shows **Shift done
  today · back tomorrow**. Side work remains its own unlocked route.
- Browser verification on the Host Check career:
  - job card → staff ring paid **$429**, cash went **$29,800 → $30,229**;
    the same station then showed `Shift done today` instead of another payout.
  - activity card → Vault pitch completed once, paid **$220**, cash became
    **$30,449**; a repeat E press left cash and `deals: 1` unchanged.
  - reload preserved `cash: 30449`, `lastWorkDay: 3`, `lastActivityDay: 3`,
    `deals: 1`, and the job card showed **Done for today**.

Full suite **754/754**; build exit 0 (`main--fm6Yilr.js` 616.60 kB / 199.27 kB
gzip; `main-D-wJfMeW.js` game runtime 1,159.26 kB / 397.16 kB gzip).

## Mandatory activity guard and Batch 1 venue coverage

- `applyVenueAction` now refuses to resolve without a finite in-game day. Empty,
  null, whitespace and non-numeric days cannot pay. The day is stored on the
  venue state, so every caller is forced through the same once-per-day guard.
- Added the two missing advertised sequences:
  - **Harborline — pitch the pier brief**: Ade dialogue, a three-way pitch
    choice, then the existing `brief` outcome.
  - **West Depot — run the rehearsal**: Dee dialogue, a three-way room choice,
    then the existing `rehearse` outcome.
- The Batch 1 audit now has an activity sequence and outcome for all eight
  venues: Neon Room set, Current interview, Vega audition, Vault pitch, Diner
  lunch rush, Crown listening session, Harborline brief, Depot rehearsal.
- Browser verification: Harborline entered at hour 12, accepted the pier-brief
  interaction, paid **$200**, recorded `briefings: 1`, `lastActivityDay: 3`,
  and the ring changed to **done today · back tomorrow**. The test career cash
  reached **$30,649** from the real payouts.

Full suite **755/755**; build exit 0 (`main-DNNQ_Sm7.js` 617.69 kB / 199.69 kB
gzip; `main-D-wJfMeW.js` game runtime 1,159.26 kB / 397.16 kB gzip).

## Testable venue activity scripts (complete)

- Every venue's dialogue, choice prompt/options and outcome action now live in
  `VENUE_ACTIVITY_SCRIPTS` in `src/world/venue-activities.js`. The session reads
  that table instead of carrying inline copies.
- `test/world-venue-activities.test.js` checks every enterable venue:
  - a script exists and has a supported kind
  - dialogue scripts have at least two lines, a prompt and at least two unique
    choices
  - the named action resolves through `applyVenueAction` and pays cash/XP
  - the same action refuses a second payout on the same day
  - the script keys and venue ids are identical
- West Depot browser walkthrough at hour 12:
  - `Press E to run the rehearsal`
  - Dee dialogue, then `How do you run the room?` with three choices
  - chose `Call every cue`, finished
  - cash **$30,649 → $30,789** (+$140), `rehearsals: 1`, `lastActivityDay: 3`
  - ring changed to `run the rehearsal done today · back tomorrow`; another E
    press left cash and the counter unchanged.

Full suite **757/757**; build exit 0 (`main-BWU3Tr23.js` 617.85 kB / 199.69 kB
gzip; `main-D-wJfMeW.js` game runtime 1,159.26 kB / 397.16 kB gzip).

## Neon Room sequencer walkthrough (complete)

- Review of the extraction: the session consumes `venueActivityScript`; no stale
  inline dialogue/action map remains. The sequencer branch still opens the real
  console and its save callback now resolves through `payVenueActivity`, the
  same planner used by dialogue activities, so the payout guard cannot drift.
- Browser walkthrough at hour 23:
  - entered The Neon Room, ring showed `Press E to run the midnight set`
  - opened the `Live Set` sequencer (92 BPM, prior pattern loaded)
  - pressed Play, then `Play to the room`
  - review reported **31% arrangement density** and `Approved — save it`
  - closed the set with `Close the set`
- Result: cash **$30,789 → $30,969** (+$180), `sets: 1`,
  `lastActivityDay: 3`, releases increased to 3.
- Ring changed to `run the midnight set done today · back tomorrow`. Pressing E
  again left cash, `sets` and `lastActivityDay` unchanged and did not reopen the
  sequencer.

## FreeBuff Specialist Skills (executable)

- `src/specialists/definitions.js` declares exactly **27 specialists across nine
  departments**, each with skills, task language, outputs and review criteria.
- `src/specialists/assign.js` performs deterministic task-to-specialist scoring,
  selects a lead and builders, and adds a reviewer who is never the lead or a
  builder. It also emits five coordinated work-order phases with owners and exit
  checks.
- `specialists.html` is the working dashboard. It starts with the real Neon Room
  regression task, renders the matched skills and work order, supports example
  briefs, and filters the full directory by specialist or skill.
- Browser evidence:
  - default brief assigned Rook Mercer (lead), Bea Lin, Ivo Marek, Sana Okafor
    and Victor Ames (independent reviewer)
  - performance brief assigned Kai Mensah, Tess Moreau, Bea Lin and Victor Ames,
    with Bea Lin owning regression evidence
  - directory filter `security` narrowed to Rhea Khan
- `test/specialists.test.js` verifies the 27 definitions, deterministic ranking,
  different leads for different briefs, the independent reviewer rule, fallback
  behaviour and work-order gates.
- `test/world-venue-sequencer.test.js` covers the Neon Room branch directly:
  sequencer plan, $180 once, `sets: 1`, relock on day 3, reopen on day 4, string
  legacy day lock, and the dialogue branch for West Depot.
- These are declared capabilities and a coordination plan, not autonomous agents.
  No model call, secret or paid service is involved.

Full suite **769/769**; build exit 0 (`specialists-Dt8REB5G.js` 28.27 kB /
9.94 kB gzip; `main-B760qYUj.js` 618.52 kB / 199.92 kB gzip; game runtime
`main-D523wXx8.js` 1,159.72 kB / 397.33 kB gzip).

## Seven-career production loops (complete)

- `src/world/career-loops.js` defines all seven careers, each with an intro,
  objective, success/failure copy, three sequential venue gigs, and three
  milestones with cash, career XP, reputation and unlocks.
- Gigs reuse existing venue activities: Neon Room `set`, The Current
  `interview`, Vega Casting `audition`, The Vault `pitch`, Meridian Diner `serve`,
  Crown Records `session`, Harborline `brief` and West Depot `rehearse`.
- `applyCareerActivity` grants the career layer only after a successful venue
  result. It protects career bonuses with `completedGigs` and `lastGigDay`, while
  the venue layer keeps its own `lastActivityDay` lock. A failure records the
  attempt and failure line without career cash, career XP or milestones.
- `src/world/venue-activity-branch.js` extracts the session-level dialogue,
  sequencer and payout decision. `test/world-session-venue-branch.test.js`
  exercises the session branch directly: approved set, dialogue choice,
  no-choice failure, stale scene, locked/missing/invalid gigs and refused payout.
- The phone Jobs tab renders career progression, all three gigs, success and
  failure copy, attempted/complete state, the last outcome, milestones and
  unlocks. `test/world-career-loops.test.js` covers all 21 gigs, exact rewards,
  sequential unlocks, milestone claims, reload and duplicate protection.
- Browser evidence on the production build:
  - first gig for all seven careers completed through the real venue ring and
    dialogue/sequencer UI: artist, producer, DJ, actor, creator, entrepreneur
    and promoter
  - producer walked 3/3 across days 4–6: The Vault pitch, West Depot rehearsal
    and Crown listening session; cash **$30,969 → $32,179**, career XP **245**,
    reputation **334 → 357**, all three milestones and unlocks
  - promoter rejection walk: cleared sequencer, set rejected, failure recorded,
    **0** career XP, no completed gig, phone showed *Attempted today* and the
    failure line; retry succeeded on a later day
  - all 21 gigs completed across the seven careers; each career finished 3/3
    with all three milestones claimed, including artist **3/3** on day 58,
    **$43,809**, **230** career XP, **618** reputation, all three unlocks
  - reload after artist completion preserved the 3/3 board, all completed gigs,
    milestones and unlocks; the phone showed *Complete* for every gig
  - same-day replay after the producer session left cash, career XP and the
    completed-gig count unchanged
- Full suite **781/781**; build exit 0 (`specialists-Dt8REB5G.js` 28.27 kB /
  9.94 kB gzip; `main-3HacJvUd.js` 639.12 kB / 205.95 kB gzip; game runtime
  `main-D523wXx8.js` 1,159.72 kB / 397.33 kB gzip).

## Specialist simplification (fresh-eyes pass)

- Removed the unused `assignDemoTask` alias; the dashboard and tests already use
  `assignTeam` directly.
- Removed a redundant `specialistById` lookup from `scoreSpecialist`; ranking
  always passes full definitions, so scoring now reads the supplied specialist.
- Extracted `isIndependentReviewer` so the assignment result and the work-order
  gate share one rule instead of repeating the lead/builder comparison.
- Specialist definitions, dashboard layout and deterministic selection behaviour
  are unchanged. Full suite **781/781**; build green.
