# TGG World: 100 delivery tasks
This is the execution queue for the existing game, alongside the [Reality 150 tracker](./TGG-WORLD-REALITY-150-TRACKER.md) and [story bible](./TGG-WORLD-STORY-BIBLE.md). A checked task needs an exact build plus evidence. Keep browser, physical-device and live results separate. If blocked by a dependency, mark what is missing and move to independent work. No live-save edits, private-file uploads, paid jobs, forced merges, or skipped independent review.

**Starting point:** On the local Windows Chrome build `c32305a`, the opening through 2B, the console self-test, The Vault drive, Rome's one-time $380 payout, and the payout after Continue passed. The Jobs badge passed in a separate focused fixture. #001 passed the focused Windows Chrome return test and Continue. #002 reproduced the direct West End collision on the local build. #460's detour and direct West End blockage remain distinct. Nothing in this queue declares a release.

## 1. Opening and return
| ID | Deliverable |
|---|---|
| 001 | Drive The Vault → 721 East → Richburg → Chester garage; reload and verify the same car, 2B lease/keys, wallet and Rome receipt. **Focused Windows Chrome pass:** the staged starting approach earned the actual payout, then drove the full return on normal controls. Two $50 traffic fines explain the wallet delta. Continue restored the post-drive balance, original car, lease/keys and payout receipt. |
| 002 | Check the direct West End frontage separately and record the exact blockage or pass. **Verified blocked:** three northbound approaches stopped at z = -59.16 on local build `c32305a`. |
| 003 | Verify every starter vehicle fits the garage gate without changing vehicle dimensions. **Centered approach passed:** all three choices available in a fresh Music Producer career crossed the fence and overhead door and parked on `c32305a`. Other backgrounds and angled approaches were not tested. |
| 004 | Check that the garage door’s collision matches its visible open and closed position. **Windows Chrome verified:** solid at idle, clear through the centered approach, held above a stopped vehicle, and closed only when the sill cleared. |
| 005 | Show loaded boxes and gear in the trunk, including after Continue. **Sedan draft proof:** [#755](https://github.com/tggm803sc/tggm/pull/755) passed ten hosted workflows. A focused disposable Chromium run loaded the cargo with normal interaction, restored the visible sedan cargo state on Continue, and closed the trunk when the driver entered. Cargo van presentation and a matched image receipt remain open. |
| 006 | Verify garage props leave the walk aisle, trunk and doors usable. **Partial focused Windows Chrome pass (`c32305a`):** from a staged sedan parked in the marked bay, normal emulated touch exited the driver’s door and walked past the garage props through the kitchen doorway. Nine scene collision checks passed separately on the cargo source. Passenger-door clearance and a hands-on walk to the trunk remain open. |
| 007 | Verify the driveway pull-out works behind moving street traffic without a reset. **Partial focused Windows Chrome pass (`c32305a`):** from the marked bay, normal keyboard input crossed onto Chester Main Street and braked without a reset or traffic hit. The street simulation showed moving cars and the 77X bus. A lane merge directly behind those vehicles is not yet verified. |
| 008 | Save and Continue before load, after load and after departure with one starter car. **Windows Chrome localhost pass (`c32305a`):** staging only the packed departure approach in a fresh career, normal Save/Continue passed before load, after pressing E to load, and after driving onto Chester Main Street. Each restore matched slot, plate, active ID, one owned car, scene, mode, and Moving Day steps. |
| 009 | Verify porch visibility, collision and camera framing through the house/street seam in both directions. **Partial Windows Chrome localhost proof (`c32305a`):** from the front hall, emulated touch walked out through the porch to the street; the center-line return reached the porch coordinate but remained in the street scene. Bidirectional framing and collision are not verified on this build. The [clean #762 draft](https://github.com/tggm803sc/tggm/pull/762) ports the narrow bidirectional seam: cloud Chromium passed both directions with real emulated touch (no ACT) on its tested runtime. A test-only follow-up needs fresh hosted checks. Do not conflate it with the current localhost build. |
| 010 | Generate one exact-build opening beta receipt with stage timings and a last-good checkpoint. **Windows Chrome localhost receipt (`c32305a`):** 72 recorded events through normal New Life, all 10 Moving Day steps, I-77, the 2B lease, boxes and one $120 chair purchase. Last verified gameplay milestone: the purchase. The next walk timed out at `(12.4, 5.19)` before sitting; no blocked-physics flag was reported. Receipt is recorded, but this route is not a complete pass. |

## 2. Roads and travel
| ID | Deliverable |
|---|---|
| 011 | Align lanes, signs, traffic and GPS at the Chester I-77 split. **Outbound Windows Chrome localhost pass (`c32305a`):** the matching driver frame shows SC-9 East / I‑77 North and Charlotte straight ahead; GPS counted 24 m down to the gate and carried the car into the northbound lane at x=2.6. The three observed street traffic vehicles moved, and the staged approach crossed with no collision. The continuous #010 run independently reached 721 East. This does not verify every lane or the southbound approach. |
| 012 | Finish remaining Richburg southbound ramp markings and compare matched driver views. **Localhost visual check started (`c32305a`):** both staged southbound mouths rendered and Chester GPS identified Exit 78; the entry frame shows the service stripe tracking the road edge. The rejoin camera did not give a matched view of the paint seam, so current two-mouth visual proof is not complete. The [older #532 candidate](https://github.com/tggm803sc/tggm/pull/532) has passing matched stills on its separate build. |
| 013 | Check Exit 78 sign readability in daylight, rain and headlights. **Windows Chrome staged views (`c32305a`):** Exit 78’s advance board was readable from the same hood pose in overcast daylight, at night, and under the measured storm preset (88–89% rain, 75% road wetness). The HUD matched Exit 78 / Chester / SC-9. Headlights and visible raindrops were not confirmed, and the final exit marker needs its own view. |
| 014 | Fix shoulder and guardrail transitions without narrowing real lanes. **Source proof:** [#759](https://github.com/tggm803sc/tggm/pull/759) passed 126 poses across six ramp mouths; checked paved shoulders and guardrail clearance without narrowing lanes. No defect in those samples; no runtime change or moving-camera claim. |
| 015 | Test bridge approaches for wheel jolts, clipped views and invisible collisions. **Source proof:** [#759](https://github.com/tggm803sc/tggm/pull/759) passed four scenic deck seams and 444 poses across all six drivable lanes below two bridges. No source change; moving suspension/camera behavior still separate. |
| 016 | Verify NPC merge gaps when the player stops, accelerates or changes lanes. **Visible Windows Chrome localhost proof (`c32305a`):** the eastbound estate stopped behind the player and kept at least 5.03 m center-to-center in 24 samples. It resumed after normal acceleration. In a second trial actual steering moved the player 3.38 m sideways, and the estate released its stop and passed in its own lane. Both had zero traffic hits or violations. This covers the staged Chester estate, not every traffic merge. |
| 017 | Reduce distracting wet-road streaks while keeping reflective markings legible. **Cloud Chromium baseline on exact main `99f889e`:** lane stripes remained readable in matching hood frames, overcast 6% versus storm 75% wetness. No precipitation streaks rendered and the dark edge line was not conclusively isolated, so no shader or road change was made. |
| 018 | Park and return to the proper carriageway at both Richburg stops. **Both directions passed in disposable cloud Chromium on exact main `99f889e`:** normal input from each staged approach parked, exited and re-entered by E, and rejoined the same carriageway. North stopped after rejoin at x2.63/z454.98; south at x25.63/z211.29. [QA runner #761](https://github.com/tggm803sc/tggm/pull/761) also passed both directional reruns. No physical hardware or release claim. |
| 019 | Prove two-way Rock Hill → Fort Mill → Charlotte travel through real road seams. **Two visible Windows Chrome localhost legs passed (`c32305a`):** each was staged once at its entry. Normal controls drove north past Rock Hill and Fort Mill into Charlotte/721 East, and south from 721 East through the Fort Mill and Rock Hill corridor landmarks. Both held the correct lane and recorded zero hits; no teleport inside either leg. The turnaround between the two legs and local-city exit streets were not under test. |
| 020 | Verify GPS recovers from a missed exit without routing through a wall or closed door. **Visible localhost baseline (`c32305a`):** normal steering from a staged southbound Richburg parking detour got back onto the service lane with no traffic hit. Guide stayed on that road, lateral error fell from 22.6 m to 0.32 m, and Exit 78 remained the next turn. The actual missed-turn replan flag never fired; walls/closed doors still need a dedicated scenario. |

## 3. Family home and Apartment 2B
| ID | Deliverable |
|---|---|
| 021 | On the seated-breakfast candidate, test Cancel, finish, one daily meal and Continue. **Hosted keyboard and emulated touch passed** on [seated breakfast #719](https://github.com/tggm803sc/tggm/actions/runs/49600509383), 29 steps each: early Cancel, one free meal, duplicate refusal, and Continue. #719 stays stacked on #717 and blocked for release pending independent approval. |
| 022 | Verify keyboard and touch can enter and leave the breakfast chair without snagging. **Partial #719 proof:** normal keyboard/touch approach to the chair and automatic return to the same clear standing position passed. A separate normal walk away after the stand and physical phone testing were not exercised. |
| 023 | Reflect packed belongings in the bedroom without advancing Moving Day early. **Draft:** [#760](https://github.com/tggm803sc/tggm/pull/760) shows tape and labels on the original bedroom cartons after Pack without adding an objective or changing collisions. [Both hosted inputs passed 11/11](https://github.com/tggm803sc/tggm/actions/runs/49691507208), including restoring packed details on Continue without cash or chapter change. |
| 024 | Tie the farewell to normal gameplay and return control cleanly. **Baseline (`c32305a`):** the continuous opening used normal pack/gear actions, then existing family interaction and breakfast; walking and departure remained available. This verifies the existing interaction, not a new explicit post-pack farewell or animation. |
| 025 | Keep the 2B lease, door and mailbox consistent when keys are issued. **Localhost baseline:** the #010 fresh opening obtained the lease and keys, used the physical 2B door and carried boxes. Mailboxes were decorative on current main; authoritative status interaction in development. |
| 026 | Add one selectable first-evening apartment task without a mandatory cinematic. **Existing draft proof:** [#624](https://github.com/tggm803sc/tggm/pull/624) passed 10 hosted checks and 157 route steps for explicit no-charge finish, Continue and physical return home. Alternative bed route passed separately on #561. Unmerged; [Current-main integration #763](https://github.com/tggm803sc/tggm/pull/763) is awaiting its own proofs. |
| 027 | Verify the intended 3D fridge model rotates in preview without charging. **Exact simulated-touch draft proof:** [#706](https://github.com/tggm803sc/tggm/actions/runs/49541462104/job/152531465720) rendered the original 3D fridge, placed it at 270°, charged $145 once, and restored it on Continue. Preview/rotation source checks passed; not physical Android or live. |
| 028 | Verify furniture Cancel, placement, one charge, seating collision and restoration. **Exact simulated-touch draft proof:** [#706](https://github.com/tggm803sc/tggm/actions/runs/49541462104/job/152531465720) canceled preview, bought the layout once for $120, used the stool and restored the layout on Continue. |
| 029 | Verify washer/dryer cycles survive leaving and reload without charging twice. **Prior released browser proof:** [#409](https://github.com/tggm803sc/tggm/pull/409), shipped at `d08c79c`, passed staged Chromium wash → save/reload → dry → collect, $5 exactly once. Not replayed on current localhost. |
| 030 | Show apartment charges before confirmation and let the player decline without losing cash. **Verified UX gap on `c32305a`:** fresh staged office visit showed only ‘speak to the leasing office,’ then first E signed a 12-month $860/month lease and issued keys. This First Key case had a $0 deposit and no immediate charge. The terms appeared only on a subsequent interaction, with no pre-sign quote or decline. [Draft #765](https://github.com/tggm803sc/tggm/pull/765) adds a quote and explicit Decline/Sign. Disposable Chromium keyboard and simulated touch passed unchanged cash/lease/keys on decline, then one confirmed sign. Hosted full checks pending. |

## 4. Locations and world life
| ID | Deliverable |
|---|---|
| 031 | Finish a continuous Chester sidewalk route past stores, a crossing and the family home. **Visible Windows Chrome localhost pass (`c32305a`):** one continuous emulated-touch walk from Second Spin Records past Chester Market, through the marked crossing and along the north apron to the family frontage. The straight sidewalk center at the market hits the real storefront wall; the curbside path at z16.67 passes. At the north side turn along the apron at z8.25 instead of steering into the house wall. |
| 032 | Make Chester Market shelves, register and queue support one shopping visit. **Visible Windows Chrome localhost pass (`c32305a`):** staged inside Chester Market’s entrance, walked to the checkout with the keyboard, opened the labeled wallet/price sheet, canceled without paying, then bought one $8 sandwich. Continue retained exactly one and the same debit. Queue behavior beyond that checkout is not covered. |
| 033 | Verify one local shift pays the wallet exactly once. **Hosted-source cloud Chromium pass:** [#766 QA](https://github.com/tggm803sc/tggm/pull/766) used the real City Market roster. Stock the shelves paid $66 once for the 180-minute shift; same-day retry remained disabled after Continue. This is the ledger action, not a separate stocking minigame. |
| 034 | Verify Chester map pins, zoom and reset in the public Studio candidate. **Browser draft pass:** [#725](https://github.com/tggm803sc/tggm/pull/725) verified both Chester pins, zoom and reset at desktop and phone widths with no network requests. All nine exact hosted runs passed. Optional Studio planning map only; not published. |
| 035 | Give both Richburg stops distinct arrivals and unambiguous signage. **Separate access proved:** the [#761 browser runner](https://github.com/tggm803sc/tggm/pull/761) parked and rejoined the correct Richburg carriageway both ways on exact main. Current localhost southbound GPS names Chester/SC‑9. Matched north/south arrival-sign visibility checks are still open. |
| 036 | Check real entry paths at Studio 808, The Vault, Neon Room and The Crown. **Visible Windows Chrome localhost doorway proof (`c32305a`):** starting once on each venue sidewalk, emulated touch walked to the Neon Room and The Crown. At normal opening hour the real prompts took Jordan into the correct interiors. Studio 808 and The Vault already have separate drive/entry proof. A single continuous four-stop tour has not been run. |
| 037 | Give one 721 East neighbor a routine that survives scene re-entry. |
| 038 | Verify a usable alternative route to leasing and 2B when the elevator is unavailable. |
| 039 | Show one Meridian block changing from daytime deliveries to nighttime venue queues. |
| 040 | Identify what draws or loads at the measured Chester doorway hitch and fix the confirmed cause. |

## 5. CGI, characters and vehicles
| ID | Deliverable |
|---|---|
| 041 | Keep the optional CGI candidate behind matched nonblank frames, Android fallback and independent review. **Exact [#723](https://github.com/tggm803sc/tggm/pull/723) draft proof:** matched nonblank Chester bedroom, Meridian and Studio 808 frames and unchanged default Android fallback passed. All nine hosted checks passed; independent human review is still outstanding. Not published. |
| 042 | Carry the approved lighting into one extra house room with matched-camera comparison. |
| 043 | Compare road, building, jacket, vehicle and furniture materials under reference lighting. |
| 044 | Verify car, wet-road and wood-floor reflections at normal gameplay distance. |
| 045 | Compare Chester planting variants on the same route and quality preset. **Existing three-way draft [#651](https://github.com/tggm803sc/tggm/pull/651):** six matched static driving-camera windows compare original/global/per-clump grass under Mobile Low. This is not a matched walking route or a production winner decision; keep the original draw-call gate. |
| 046 | Match the selected car’s exterior with its cabin, dashboard, wheel and mirrors. **Visible Windows Chrome localhost (`c32305a`):** family sedan remained selected in chase and cockpit at both widths. Wide cockpit showed the steering wheel and live instrument cluster; portrait used the [documented windshield/compact HUD](https://github.com/tggm803sc/tggm/pull/454) rather than hiding the view behind the dash. Mirrors and physical phone still need checks. |
| 047 | Verify trunk, doors, wheels, suspension, brake and reverse lamps follow game state. **Scoped visible Windows Chrome localhost (`c32305a`):** actual steering moved the wheel (−0.42), stop reached zero speed, brake lamps brightened, and reverse reached −5.05 m/s without a hit. Task 005 separately verified the sedan trunk closes on driver entry. Reverse lamp direction, suspension, and individual wheel proof still separate. |
| 048 | Verify Jordan’s materials and silhouette indoors, outdoors and at night. **Windows Chrome visual baseline (`c32305a`):** rear views kept hair and jacket visible in indoor, daylight and night captures. The first outdoor staging point hid the shoes behind nearby geometry, and the face was turned away. A correctly placed front/full-body capture is still needed. |
| 049 | Verify existing wardrobe looks while seated, driving, walking and after reload. |
| 050 | Give three recurring NPCs distinct fully 3D silhouettes with mobile fallbacks. |

## 6. Animation, sound and accessibility
| ID | Deliverable |
|---|---|
| 051 | Fix or verify bed-exit camera/body clipping with a normal Wake action. **Visible localhost baseline (`c32305a`):** the owner saw the separate Chrome test window. Normal E triggered Wake, then keyboard input walked Jordan 3.6 m. Body/camera clipping across individual frames was not measured. The follow-up showed the actual avatar already stands beside the bed at the get-out-of-bed prompt. This reproduces the missing lying start on `c32305a`; it does not prove the animation is fixed. Existing #519/#608 wake work is being checked against current main. |
| 052 | Verify foot contact in turns, stops, stairs and door approaches. **Visible Windows Chrome localhost physics pass (`c32305a`):** normal emulated touch ascended the 721 East stairs, stopped on treads at heights 0.69, 2.07 and 2.99 m, turned, descended and returned through the hallway opening to floor height. All six checkpoints were grounded. This checks the walking capsule, not individually animated feet. |
| 053 | Align hands to one door handle and one packed box at gameplay distance. |
| 054 | Verify NPC look-at during dialogue and return to their prior activity. |
| 055 | Verify departure cinematics support Skip, reduced motion and normal steering afterward. |
| 056 | Blend bedroom, garage and street ambience across departure. |
| 057 | Verify engine, tires and door audio match speed, surface and interaction. **Source proof on `99f889e`:** 36 vehicle mechanics/controller/audio tests cover engine and tyre descriptors, Web Audio node bindings and sedan door entry/exit mechanics. This does not yet certify the audible mix through a normal street drive. |
| 058 | Check subtitle readability in bright, dark and narrow views. **Disposable game HUD passed in cloud Chromium:** the same long QA caption wrapped at 390×844 and remained inside the viewport without overlapping its prompt in bright and dark desktop views and a narrow daylight view. 13 px text, dark translucent backplate. This is the actual HUD with a staged QA line, not dialogue/audio or physical-phone proof. |
| 059 | Give essential actions equivalent keyboard, touch and supported TV focus labels. **Scoped existing draft evidence:** [#521](https://github.com/tggm803sc/tggm/actions/runs/49089382197/job/151002182033) verified keyboard/touch and emulated TV D-pad, OK/Back, one wake, menu/save and garage throttle on its exact draft. No physical Samsung pass or live claim. |
| 060 | Check approved menu music controls and gameplay stop behavior separately from silent missions. **Exact [#704 playlist draft](https://github.com/tggm803sc/tggm/pull/704) passed all nine hosted workflows.** Browser checks used two synthetic local tracks (not a user recording), checked separate 23% volume, switching, and audio stopped on starting gameplay. Separate from the silent mission. Not live. |

## 7. Campaign and music story
| ID | Deliverable |
|---|---|
| 061 | Reconcile the separate New Life and bus/Tariq entry lanes before changing either. **Production separation already documented:** current [Story Bible §11](https://github.com/tggm803sc/tggm/blob/99f889ef8bc4efad054c135c2e055f2579e131e0/docs/TGG-WORLD-STORY-BIBLE.md#opening-reconciliation-for-production) keeps shipped New Life/Moving Day distinct from canonical bus/Local/Tariq. [#562](https://github.com/tggm803sc/tggm/pull/562) maps the scene beats and requires cargo delivery and van return before Maya. No chronology invented or existing save converted. |
| 062 | Polish the approved bus arrival and first player-controlled movement. **Existing story specification, not playable proof:** Story Bible canonical bus curb arrival precedes Local/Tariq. Shipped New Life starts in Chester’s family home, and the working legacy airport scene does not substitute for the approved bus beat. Reuse authored work only; no change to the New Life entry. |
| 063 | Stage the changed street and returning familiar face without inventing identities or dialogue. |
| 064 | Verify Tariq’s Gate 9 offer occurs only after all intended opening beats. |
| 065 | Verify assigned van pickup and normal-control travel to the airport. |
| 066 | Verify loading, correct cargo handoff and required van return before Maya unlocks. |
| 067 | Test alternate doors, navigation and Continue cannot bypass Maya’s prerequisites. |
| 068 | Implement only approved beats of The Room; keep unapproved scripts out of releases. |
| 069 | Verify the exact silent Digital Mindset mission and Continue; track physical proof separately. **Exact [#720 silent Studio 808 draft](https://github.com/tggm803sc/tggm/pull/720):** hosted simulated touch passed 66 steps through Maya and saving Jordan’s Digital Mindset session without playing the song. Also separate from #704 menu audio. Still requires independent review; no physical-device/live claim. |
| 070 | Separate Studio 808 recording, review and approval without uploading private audio. **Source/domain proof:** combined studio booking, recording, career settlement and release tests passed: a scored take settles once, no-take pays nothing, and release itself does not charge or duplicate a master. Existing browser console self-test is synthetic. Full authored review/approval/export with a real take is not implied. |

## 8. Careers and progression
| ID | Deliverable |
|---|---|
| 071 | Artist: record, review and credit one approved test take exactly once. |
| 072 | Producer: verify an approved arrangement and credit beyond Rome’s first payout. |
| 073 | DJ: test a playable crowd-reactive set with a clear result and receipt. |
| 074 | Actor/filmmaker: test audition through shot using existing production tools. |
| 075 | Creator: complete one brief → edited story → scored result without external posting. |
| 076 | Entrepreneur: verify one venue shift, visible costs and single settlement. |
| 077 | Promoter: test one in-game event’s planning, booking, turnout and settlement. |
| 078 | Link two careers through one job without combining or duplicating their rewards. |
| 079 | Verify local reputation changes the intended venue but not unrelated districts. |
| 080 | Verify changing careers preserves earlier credits and save identity. |

## 9. Android, TV and co-op
| ID | Deliverable |
|---|---|
| 081 | Measure cold/warm load time and data use under a representative mobile connection. |
| 082 | Time matched doorway runs on physical Android before changing graphics budgets. |
| 083 | Verify Android draw, texture and memory budgets; keep heavier PC/TV effects optional. |
| 084 | Verify physical Android New Life → Wake → walk → Continue on an exact approved build. |
| 085 | Verify touch driving, brakes, reverse and pause survive focus loss without replaying input. |
| 086 | Verify physical Samsung remote focus, OK and Back from menu through gameplay and Continue. |
| 087 | Verify physical TV fullscreen, reconnect and immediate local Take Back on the exact candidate. |
| 088 | Prove one motion, Stop, lock/reconnect and revocation for opt-in Android control on the approved private route. |
| 089 | Verify owner-only access, build stamp and expiry before requesting a device run. |
| 090 | Verify private two-player movement, reconnection, separate saves and control revocation. |

## 10. Build, evidence and release
| ID | Deliverable |
|---|---|
| 091 | Map exact heads, owners and dependencies in Headquarters without duplicating projects. |
| 092 | Give each active scene a production card with entrypoint, owner and acceptance checks. |
| 093 | Save a disposable checkpoint and receipt only after major verified routes. |
| 094 | Require the running app, test receipt and private shelf to agree on the exact build ID. |
| 095 | Reject blank, HUD-only or mismatched-camera visual comparisons. |
| 096 | Distinguish setup outages, gameplay failures and artifact upload failures in Autopilot. |
| 097 | Verify private installer bytes, checksum, revision, expiry and allowed recipient. |
| 098 | Test a delta update and rollback in a disposable setup without changing ordinary saves. |
| 099 | Attach exact-head evidence and keep genuinely independent approval mandatory. |
| 100 | Verify public smoke and deployed build stamp before counting any milestone as live. |

Existing lanes: [drive-home detour #460](https://github.com/tggm803sc/tggm/pull/460), [seated breakfast #719](https://github.com/tggm803sc/tggm/pull/719), [silent Studio 808 #720](https://github.com/tggm803sc/tggm/pull/720), [optional CGI #723](https://github.com/tggm803sc/tggm/pull/723), [PR Stack #753](https://github.com/tggm803sc/tggm/pull/753).
