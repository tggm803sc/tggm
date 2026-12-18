# TGG World — Seven-Career Natural Progression Audit

**Date:** 2026-11-24  
**Starting commit:** `c53aa9b`  
**Branch:** `tgg-world/phase-3`  
**Deployment:** not authorized; none performed.

## Certification status

All seven careers were created through the real UI and completed their three-gig ladders with ordinary movement, `E`, HUD dialogue and the sequencer save. No career XP, cash, mission completion or `careerId` was seeded. The QA clock (`debugSetHour`) was used only to put the player inside each venue’s opening hours.

| Career | New career | Gigs | Career XP | Rank | Cash | REP | Festival 120-XP gate | Career room run | Ending run | Save/reload |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Music Producer | Cert Producer | 3/3 | **245** | Session producer (rank 2) | $2,310 | 35 | Passed | Not run this batch | Not run this batch | Automated round trip |
| Actor & Filmmaker | Cert Actor | 3/3 | **240** | Callback (rank 2) | $2,095 | 36 | Passed | Not run this batch | Not run this batch | Automated round trip |
| Entertainment Entrepreneur | Cert Entrepreneur | 3/3 | **255** | Operator (rank 2) | $3,960 | 34 | Passed | Not run this batch | Not run this batch | Automated round trip |
| Music Artist | Cert Artist Loop | 3/3 | **230** | Support act (rank 2) | $1,910 | 39 | Passed | Not run this batch | Not run this batch | Automated round trip |
| DJ | Cert DJ | 3/3 | **235** | Resident (rank 2) | $2,075 | 40 | Passed | Not run this batch | Not run this batch | Automated round trip |
| Content Creator | Cert Creator | 3/3 | **245** | Segment (rank 2) | $1,865 | 41 | Passed | Not run this batch | Not run this batch | Automated round trip |
| Event Promoter | Cert Promoter | 3/3 | **245** | Night promoter (rank 2) | $2,615 | 40 | Passed | Not run this batch | Not run this batch | Browser reload |

**Acceptance result:** the seven **activity ladders** are naturally earned end to end. The seven **festival rooms** are gated correctly and their gates are passed by earned XP, but no room was entered in these fresh runs because the festival story line was not rerun. Therefore this is not a claim that the full seven-career festival campaign is complete.

## Audit: ladders, ranks and rooms

| Career | Home venue | Rank XP | Pay multipliers | Gated rank | Career room |
| --- | --- | --- | --- | --- | --- |
| artist | neon-room (base pay 220) | Open mic 0, Support act 120, Headliner 320, Name on the bill 700 | 1.0, 1.35, 1.8, 2.4 | Headliner (independent/vault-encore) | `m4-21-artist-headline` |
| producer | the-vault (base pay 260) | Beat maker 0, Session producer 120, Credited producer 320, Executive producer 700 | 1.0, 1.3, 1.75, 2.3 | none | `m4-22-producer-room` |
| dj | the-vault (base pay 240) | Warm-up 0, Resident 120, Guest slot 320, Room mover 700 | 1.0, 1.4, 1.9, 2.5 | Guest slot (vault-encore) | `m4-23-dj-booth` |
| actor | vega-casting (base pay 250) | Extra 0, Callback 120, Principal 320, Lead 700 | 1.0, 1.35, 1.85, 2.4 | none | `m4-24-actor-lead` |
| creator | the-current (base pay 200) | First post 0, Segment 120, Series 320, Platform 700 | 1.0, 1.3, 1.75, 2.3 | none | `m4-25-creator-edit` |
| entrepreneur | the-vault (base pay 320) | Hustler 0, Operator 120, Partner 320, Owner 700 | 1.0, 1.3, 1.8, 2.4 | Owner (harborline-equity/harborline-control) | `m4-26-owner-block` |
| promoter | neon-room (base pay 280) | Flyer run 0, Night promoter 120, Series promoter 320, Market maker 700 | 1.0, 1.35, 1.85, 2.4 | none | `m4-27-promoter-gate` |

Every career has four ranks and three career gigs; the first 120 XP reaches rank 2 and opens the career room. Rank 3 at 320 XP is flag-gated for Artist, DJ and Entrepreneur, which is intended story leverage, not missing XP.

### Activities completed

| Career | Gig 1 | Gig 2 | Gig 3 |
| --- | --- | --- | --- |
| Music Producer | `producer-vault-pitch` (+65 XP) | `producer-depot-rehearse` (+70 XP) | `producer-crown-side` (+110 XP) |
| Actor & Filmmaker | `actor-vega-audition` (+65 XP) | `actor-current-interview` (+70 XP) | `actor-harborline-scout` (+105 XP) |
| Entertainment Entrepreneur | `entrepreneur-vault-deal` (+70 XP) | `entrepreneur-harborline-lease` (+85 XP) | `entrepreneur-diner-counter` (+100 XP) |
| Music Artist | `artist-neon-set` (+65 XP) | `artist-current-interview` (+65 XP) | `artist-crown-session` (+100 XP) |
| DJ | `dj-vault-slot` (+60 XP) | `dj-neon-set` (+80 XP) | `dj-current-mix` (+95 XP) |
| Content Creator | `creator-current-segment` (+60 XP) | `creator-neon-film` (+80 XP) | `creator-harborline-series` (+105 XP) |
| Event Promoter | `promoter-neon-night` (+65 XP) | `promoter-depot-loadin` (+70 XP) | `promoter-vault-late` (+110 XP) |

The XP figures above include the milestone career XP awarded at that completion. Career bonus cash and the venue’s separate activity payout are deliberately tracked separately.

## Recurring work and rewards

- Home career shift: once per in-game day, at the career’s home venue.
- Venue work/activity: once per in-game day; it remains repeatable on later days and pays the venue reward, but cannot pay the career first-clear bonus again.
- Career gigs: three sequential first-clears. A completed gig returns no career reward; a failed attempt is day-gated and can be retried later.
- Cash, reputation, general XP and career XP are separate fields. General XP from a career gig is `round(careerXp / 2)`.
- Milestones award one-time cash, career XP, reputation and an unlock line. They are stored by id, so a reload cannot re-award them.

No unlimited career-reward loop was found: venue and shift rewards are day-gated, and the career layer independently refuses completed gigs.

## Mission locks and festival access

- All seven Act 4.3 career rooms now require `careerXp >= 120` in addition to the correct `careerId` and the existing festival-open flags.
- At 119 career XP every room is locked with `requiresCareerXp: 120`; at 120 each room opens for its own career.
- Every room rejects the other six careers. The existing completed-mission replay path is unchanged.
- The phone career view shows either “Festival room earned · 120 career XP” or the remaining XP.

## Save/reload

Event Promoter was reloaded in the real browser: career id, 245 XP, three completed gigs, three milestones, cash and reputation were identical. Only the world clock and the save `modified` timestamp advanced. A new automated test completes all seven ladders through the real rule function, writes each save, reloads it and compares the career block, cash, reputation, general XP and level.

## Performance investigation

Measured on the production `vite preview`, headless Chromium, 1280×720, mobile profile, `scene-district` (Midtown). This is not a physical-device benchmark.

| Sample | Draw calls | Triangles | FPS | Frame time |
| --- | --- | --- | --- | --- |
| Before | 534 | 32,848 | 17–19 | 51.7–57.4 ms |
| After road-paint batching | 440–450 | 32,964–33,196 | 18–20 | 50–55.6 ms |

The street scene was carrying **262 separate road-paint meshes**. They are now merged into three batches by colour/opacity, with positions unchanged. Draw calls fell roughly 18%, but the headless software renderer remains the limiting factor; the FPS change is modest and should not be sold as a fix for real hardware.

Scene inventory: 20 district buildings, 18 streetlights, 8 parked cars, 8 neon signs, 6 intersections, 10 pedestrian routes, 6 district NPCs and 5 traffic lanes. The frame is draw-call-heavy rather than triangle-heavy; static paint and repeated props dominate. NPC and lighting CPU timings were not isolated, so no claim is made about their individual cost.

Existing scalable profiles: PC (pixel ratio 2, shadows, 2048 shadow map, 220 draw distance, 8 dynamic lights, 60 fps target), Mobile (pixel ratio 1, no shadows, 95 draw distance, half props, no dynamic lights, 30 fps target), Performance (120 draw distance, 0.6 props, 2 dynamic lights) and TV. Adaptive quality lowers pixel ratio and draw distance under 45 fps and restores after eight good samples.

## Verification actually run

- Focused career and festival suites: **20/20 passed** after the new all-career gate and all-career save round-trip tests.
- Full suite: **873 passed, 0 failed** (`npm test`). Production build: **exit 0** (`npm run build`).
- Batch Four restored byte-for-byte after browser testing: SHA-256 `85e5b75d2e33ca84453032f4f78a5e90412003c8a87ebbc3c98b5000d178e5bb`, menu `Continue · Batch Four · $40,200 · REP 459`.

## Not established

- No festival room was completed by these seven fresh careers, and no ending was run. Career-room **access** is certified by earned XP and mission rules; room **completion** is not.
- Only Event Promoter received a browser reload this batch. The other six have automated save round-trip coverage.
- No physical PC, phone or tablet FPS measurement.
- No push and no deployment.
