# TGG World · Complete world review

A single agenda for reviewing the existing game, not a replacement game or a claim that every draft is finished. This index covers all 150 formal ideas; it does not pretend to be a complete transcript of private chats. The five-act Story Bible remains canon. The New Life family-house and apartment opening stays a distinct entry flow until the Story Bible resolves its placement.

## Open the original work

- [All 150 ideas, with full wording and intent](TGG-WORLD-CINEMATIC-100.md) and [production tracker](TGG-WORLD-REALITY-150-TRACKER.md).
- [Official Story Bible](TGG-WORLD-STORY-BIBLE.md), [master shot/asset storyboard](TGG-WORLD-MASTER-STORYBOARD.md), and [mission dependency graph](../world/docs/TGG-WORLD-MISSION-GRAPH.md).
- [Graphics quality notes](TGG-WORLD-GRAPHICS-QUALITY.md), [2027 environment work and measured tradeoffs](../world/docs/TGG-REALITY-ENGINE-2027.md), [permanent asset placement plan](../world/docs/TGG-WORLD-PERMANENT-PLACEMENT.md), and [legacy city/design notes](TGG-WORLD-DESIGN-BIBLE.md). The legacy notes are a reference, not an alternate canon or proof of built map coverage.
- [2B recording desk concept-to-model example](storyboard-assets/NEW-2B-DESK-01/README.md). Prototype and rendered reference, separate from the [in-game comparison draft #563](https://github.com/tggm803sc/tggm/pull/563).
- [TGG OS production handoff draft](https://github.com/tggm803sc/tgg-os/pull/44) and [TGG Higgsfield asset pipeline](../tgg-higgsfield/README.md). Asset plans and generated models do not count as installed game geometry or production provider access.
- [Current public game](https://tggm803sc.github.io/tggm/world/world.html) · [Current shipped starter car](https://github.com/tggm803sc/tggm/pull/559) · [Moving Day integrated chapter in review](https://github.com/tggm803sc/tggm/pull/561) · [Richburg paint live](https://github.com/tggm803sc/tggm/pull/557).

## Review the actual map in order

1. **Family house → garage → driveway → Main Street.** Check doors, room and prop scale, materials, window/exterior light, roadside shoulders, lot grades, parked/car clearance, feet and hands, and first approach reads. Use the upgraded Horizon as the visual and performance benchmark.
2. **Chester → I‑77 → Richburg → toward the regional cities.** Lay out roadbeds, bridges and ramps first; run entrances and exits in both directions. Then plan signs, curb cuts, patched asphalt, tree clusters, grass, roadside visibility, hills and skyline. [Item 23 is already live](https://github.com/tggm803sc/tggm/pull/557); it does not certify all routes or every interchange. Rock Hill, Fort Mill, Charlotte and Meridian need their own eyes-on verification.
3. **City blocks and 721 East.** Review skyline versus playable blocks separately: street grade, road ties, recognizable storefronts, facade depth, door thresholds, nighttime readability, roofs and accessible interiors. Do not copy a legacy map’s locations into the playable story or mark a decorative door enterable.
4. **2B, shops, studios and daily life.** Match furniture to collision footprints and entry aisles. Review each interactive surface, lighting by time and weather, objective legibility, sound, and persistence when returning from another scene. Distinguish dressed rooms from usable rooms.
5. **People, vehicles, career scenes, and camera.** Ground proportions and movement; no new textures or draw cost without checking baselines. Give each playable mission a shot, player choice, interaction and checkpoint. Review all seven careers; do not treat a staged camera or teaser as a playable route.

## Multiplayer stays in the world review · item 97

- [Existing private walking co-op #421](https://github.com/tggm803sc/tggm/pull/421) is in the game source, **off on public GitHub Pages**. Its isolated two-browser test proved invite, on-foot movement, leave and reconnect in the family area, and independent solo saves. Browser touch was emulated. The [private playtest guide](../world/docs/private-coop.md) explains the current opt-in boundaries.
- **First playable multiplayer slice:** two invited players can join the same private Chester/family-home build, see both 3D guests walk, leave and reconnect, and keep separate disposable careers. Repeat on distinct real devices over a verified private host before considering public access. A room code is not host authentication.
- **World-art acceptance:** check doors and walkable width with both players, spawn clearance, guest silhouettes at normal camera distance, motion visibility, and frame pacing on Android before and after the same map change. World rendering stays consistent across both clients; do not couple room presence to a player's solo progression.
- **Still separate:** driving together, shared missions, inventory, furniture, purchases, and public matchmaking or chat are not proved by presence. Keep them off until their own authority, privacy, save and reconnect tests pass. No public relay or phone pairing added.

## What qualifies as finished

- Capture the same starting point, camera, time, weather and quality settings before and after; use an actual playable route in addition to staged visuals.
- Check roads and ground continuity, asset placement and collisions, entrances and vehicle clearance, navigation, and return/reload on disposable saves. Verify Android on physical hardware separately from hosted Chromium. Keep higher desktop visual quality without silently dropping Android details.
- Record the exact source/build, proof links, hardware or browser, comparison and remaining caveats. Do not close broad tracker items on a partial ship. The Richburg fix raised verified live coverage to **8 of 150 (5.3%)**; [#560](https://github.com/tggm803sc/tggm/pull/560) records that evidence in the tracker.

## All 150 ideas, in original numeric order

The titles and statuses below index the existing tracker. Use the original entries for full acceptance language. This is a dated review snapshot; the official tracker remains the source of truth.

## 01–10 · Garage and first departure

- **1. The car belongs at home.** · Live · [Idea details](TGG-WORLD-CINEMATIC-100.md#L21) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L13)
- **2. Clear the opening.** · Live · [Idea details](TGG-WORLD-CINEMATIC-100.md#L22) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L14)
- **3. Fit the whole vehicle.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L23) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L15)
- **4. A real garage door.** · Live · [Idea details](TGG-WORLD-CINEMATIC-100.md#L24) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L16)
- **5. A meaningful load.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L25) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L17)
- **6. Storage where it belongs.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L26) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L18)
- **7. Read the exit.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L27) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L19)
- **8. Wait for the street.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L28) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L20)
- **9. The same car after Continue.** · Live · [Idea details](TGG-WORLD-CINEMATIC-100.md#L29) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L21)
- **10. Arrive home on your feet.** · Live · [Idea details](TGG-WORLD-CINEMATIC-100.md#L30) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L22)

## 11–20 · Direct Moving Day like a film

- **11. Play before the exposition.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L34) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L23)
- **12. Tell it with objects.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L35) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L24)
- **13. Let the room wake first.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L36) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L25)
- **14. Make breakfast a choice.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L37) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L26)
- **15. Give packing a visual payoff.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L38) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L27)
- **16. Cue the farewell with action.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L39) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L28)
- **17. Hold one quiet shot.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L40) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L29)
- **18. Carry a sound across the cut.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L41) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L30)
- **19. Make objectives conversational.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L42) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L31)
- **20. Give the first evening an ending.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L43) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L32)

## 21–30 · Roads that feel built

- **21. One lane layout, many users.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L47) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L33)
- **22. Calm the Interstate split.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L48) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L34)
- **23. Fix the Richburg branch seam.** · Verified live; tracker update in #560 · [Idea details](TGG-WORLD-CINEMATIC-100.md#L49) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L35)
- **24. Tell drivers twice, differently.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L50) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L36)
- **25. Finish the shoulders.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L51) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L37)
- **26. Make bridges join real roads.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L52) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L38)
- **27. Give traffic a merge plan.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L53) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L39)
- **28. Make rain legible.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L54) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L40)
- **29. Service areas work both ways.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L55) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L41)
- **30. Prove every link can be reversed.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L56) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L42)

## 31–40 · Home, apartment and daily life

- **31. 721 East is an address, not a menu.** · Live · [Idea details](TGG-WORLD-CINEMATIC-100.md#L60) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L43)
- **32. Make keys a moment.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L61) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L44)
- **33. Carry fewer, meaningful loads.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L62) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L45)
- **34. Start with a reason to furnish.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L63) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L46)
- **35. An apartment that remembers.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L64) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L47)
- **36. Make appliances finish a task.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L65) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L48)
- **37. Family stays reachable.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L66) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L49)
- **38. Make stairs a backup.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L67) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L50)
- **39. Let neighbors have lives.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L68) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L51)
- **40. Show bills before charges.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L69) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L52)

## 41–50 · Places worth exploring

- **41. Give Chester a walkable center.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L73) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L53)
- **42. Make Chester Market feel stocked.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L74) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L54)
- **43. Show what a shift does.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L75) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L55)
- **44. Use local landmarks to orient players.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L76) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L56)
- **45. Give Richburg its own character.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L77) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L57)
- **46. Build distinct arrivals.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L78) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L58)
- **47. Connect Meridian to purpose.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L79) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L59)
- **48. Populate entrances, not just geometry.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L80) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L60)
- **49. Make a block change with time.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L81) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L61)
- **50. Hide loading with better loading.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L82) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L62)

## 51–60 · Playable story

- **51. Give homecoming its visual contrast.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L86) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L63)
- **52. Hold the old-face beat.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L87) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L64)
- **53. Make Tariq’s offer actionable.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L88) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L65)
- **54. Stage Gate 9 geographically.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L89) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L66)
- **55. Track freight, not a fake timer.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L90) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L67)
- **56. Make the van return matter.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L91) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L68)
- **57. Translate The Room into scene work.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L92) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L69)
- **58. Show Dante only at the right beat.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L93) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L70)
- **59. Separate the take from the release.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L94) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L71)
- **60. Pay off choices across acts.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L95) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L72)

## 61–70 · Seven careers

- **61. Music Artist: make a take.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L99) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L73)
- **62. Music Producer: make the credit count.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L100) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L74)
- **63. DJ: read the room.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L101) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L75)
- **64. Actor / Filmmaker: shoot the scene.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L102) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L76)
- **65. Content Creator: deliver a story.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L103) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L77)
- **66. Entertainment Entrepreneur: run something.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L104) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L78)
- **67. Event Promoter: keep the night moving.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L105) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L79)
- **68. Let careers meet without flattening them.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L106) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L80)
- **69. Make reputation local.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L107) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L81)
- **70. Let the player pivot.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L108) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L82)

## 71–80 · Acting, cameras and sound

- **71. Plant the feet.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L112) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L83)
- **72. Fix the action pose before the close-up.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L113) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L84)
- **73. Give NPCs listening poses.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L114) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L85)
- **74. Make roles visible without caricature.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L115) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L86)
- **75. Use body language as subtext.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L116) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L87)
- **76. Block doors for cameras.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L117) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L88)
- **77. Animate vehicles around real contact.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L118) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L89)
- **78. Use audio perspective.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L119) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L90)
- **79. Score actions, not menus.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L120) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L91)
- **80. Make subtitles part of the performance.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L121) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L92)

## 81–90 · Phone performance and controls

- **81. Start under slow data.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L125) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L93)
- **82. Protect the main character on mobile.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L126) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L94)
- **83. Keep turn control predictable.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L127) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L95)
- **84. Follow the thumb’s intent.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L128) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L96)
- **85. Label before acting.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L129) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L97)
- **86. Test reset and resume.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L130) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L98)
- **87. Make reduced motion real.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L131) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L99)
- **88. Measure the slowest parts.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L132) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L100)
- **89. Keep saves recoverable.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L133) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L101)
- **90. Offer one reliable Play link.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L134) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L102)

## 91–100 · Production and the playable chapter

- **91. Give each scene a production card.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L138) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L103)
- **92. Plan shots where level geometry matters.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L139) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L104)
- **93. Record before and after from the same position.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L140) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L105)
- **94. Make ideas claimable, not all active.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L141) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L106)
- **95. Have Autopilot surface exact blockers.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L142) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L107)
- **96. Keep the Studio worker honest.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L143) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L108)
- **97. Test real multiplayer modestly.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L144) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L109)
- **98. Use a playtest diary.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L145) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L110)
- **99. Protect releases and recovery.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L146) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L111)
- **100. Finish one film-quality chapter.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L147) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L112)

## 101–110 · Graphics and materials

- **101. Apply physically based materials to roads, buildings, vehicles, clothes and furniture.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L162) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L113)
- **102. Improve sunlight, contact shadows and ambient light.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L163) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L114)
- **103. Give cars, glass, wet asphalt and polished floors believable reflections.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L164) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L115)
- **104. Replace architectural boxes with recognizable structures.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L165) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L116)
- **105. Use layered grass, trees and roadside planting.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L166) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L117)
- **106. Add convincing horizon depth, sky, clouds and fog that respond to weather.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L167) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L118)
- **107. Give the highway asphalt, curb cuts, crack variants and patched sections at believable scale; keep the markings sharp without visible tiling or flicker.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L168) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L119)
- **108. Stage homes with practical lighting and appropriate wall, floor, metal and wood surfaces.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L169) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L120)
- **109. Budget texture sizes and filtering by importance and device.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L170) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L121)
- **110. Use one visual reference and capture setup across districts.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L171) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L122)

## 111–120 · 3D people and movement

- **111. Replace placeholder bodies with approved, fully 3D characters; verify in Creator, house, car and street, including older saves and unavailable assets.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L175) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L123)
- **112. Improve faces, eyes, skin and hair under the game’s lighting; compare close-up and normal player distance rather than only showing a staged portrait.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L176) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L124)
- **113. Verify natural proportions and compatible outfit and appearance customizations across rigs.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L177) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L125)
- **114. Improve walking, jogging, turning and stopping.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L178) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L126)
- **115. Add or refine sit, stand, sleep and wake animations that respect collision and recover cleanly if an interaction is canceled.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L179) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L127)
- **116. Align hands to tested door handles, boxes and appliances.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L180) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L128)
- **117. Add lip synchronization for approved dialogue, with clear subtitles and a silent/reduced-motion path.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L181) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L129)
- **118. Stage NPCs looking toward the speaker, reacting at appropriate pauses, and returning to their scheduled activity when the conversation ends.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L182) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L130)
- **119. Make clothes hang and crease like fabric without a heavy simulation.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L183) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L131)
- **120. Keep the same fully 3D identity on Android at lower geometry and texture cost.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L184) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L132)

## 121–130 · Vehicles and connected driving

- **121. Improve playable vehicle bodies and cabins together; confirm each car’s exterior matches the one selected and the interior clears the wheels and driver.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L188) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L133)
- **122. Make a readable dashboard, steering wheel and mirrors in the driving view.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L189) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L134)
- **123. Animate door hinges, trunk, wheel steering, suspension and lights from the actual vehicle state, with no detached parts during entry or collision.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L190) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L135)
- **124. Tune low-speed steering, braking and acceleration for precise garage parking and ordinary highway merges.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L191) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L136)
- **125. Connect each planned interstate lane and shoulder to a usable road.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L192) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L137)
- **126. Fix overlapping decks, misleading junction paint and misplaced service-road stripes.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L193) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L138)
- **127. Make traffic keep bumper gaps, merge, yield, obey signals and stay in its lane across scene boundaries.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L194) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L139)
- **128. Sound the engine under load, tires by surface, doors by actual position, and street ambience by distance.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L195) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L140)
- **129. Start fresh Moving Day cars inside the family garage, allow a physical departure and return, and preserve older saved parking positions.** · Live · [Idea details](TGG-WORLD-CINEMATIC-100.md#L196) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L141)
- **130. Make two-way regional travel continuous through Chester, Richburg, Rock Hill, Fort Mill, Charlotte and Meridian without menu teleports.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L197) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L142)

## 131–140 · Cinematic direction in gameplay

- **131. Extend the existing TGG Director with a game-side scene beat that has a trigger, authored camera target, validation, skip and return-to-control path.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L201) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L143)
- **132. Compose readable moving shots and smooth handoffs without changing where the player stands or drives.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L202) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L144)
- **133. Make important sequences interactive first.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L203) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L145)
- **134. Frame approved story openings only after resolving the bus/airport/Moving Day order explicitly.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L204) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L146)
- **135. Use original scene-specific sound and music.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L205) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L147)
- **136. Direct cast with pauses, eye lines, posture and small actions.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L206) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L148)
- **137. Give every major mission a storyboard with player objective, blocking, asset needs, camera boundaries, sound, accessibility and a test.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L207) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L149)
- **138. Connect walking, driving and interiors without detached fades or hidden movement.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L208) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L150)
- **139. Write decisions with a visible response and saved downstream consequence.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L209) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L151)
- **140. Finish one Moving Day chapter from bedroom to independent living and return, with normal controls and honest evidence for where the run ends.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L210) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L152)

## 141–150 · Final verification and release

- **141. Finish every accessible family room: enter, navigate, use furniture or appliances and exit.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L214) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L153)
- **142. Finish the garage, driveway, backyard and neighborhood as one readable property.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L215) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L154)
- **143. Finish 721 East parking, leasing, shared areas and furnished accessible units.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L216) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L155)
- **144. Build usable businesses with actual entries, hours, staff and paid gameplay.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L217) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L156)
- **145. Make NPC schedules matter through repeatable visits and state that stays correct offscreen.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L218) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L157)
- **146. Finish all seven careers with distinct in-game tasks, advancement, outcomes and saved rewards.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L219) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L158)
- **147. Stream visible geometry ahead of the player and release distant assets safely.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L220) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L159)
- **148. Finish production menus, responsive touch controls, loading, clear settings and save recovery.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L221) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L160)
- **149. Exercise core gameplay automatically with normal controls and matched visual captures.** · In development · [Idea details](TGG-WORLD-CINEMATIC-100.md#L222) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L161)
- **150. Release one connected, playable TGG World with verified save compatibility, gameplay, campaign, visual acceptance and live revision.** · Proposed · [Idea details](TGG-WORLD-CINEMATIC-100.md#L223) · [Tracker evidence](TGG-WORLD-REALITY-150-TRACKER.md#L162)
