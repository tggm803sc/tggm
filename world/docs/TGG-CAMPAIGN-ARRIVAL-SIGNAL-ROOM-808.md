# Chapter 2 · Flats Invite playability patch (#1073)

The Local Engine generates 13 chapter arcs from `data/story.js` and 20 character arcs from `data/cast.js`; `generators.js` reads the live authored tables, not a separate script. Breakdown: Arrival, Signal and Room 808 comprise three arcs with 4/5/4 missions. The other ten arcs are Chapter 4’s five acts and Chapters 5–9, covered by separate queue items. The native Phone and progression already use the prior completed mission to gate the first three chapters. Mission `unlocks` entries are not that gate.

This patch does not recreate those chapters. It repairs the existing Signal mission `m2-04-flats-invite`:

1. Continue Story in Phone → Missions after Harborline Money. The GPS first marks your ride, then Nia’s existing check-in, then the finish marker. These positions come from the current scene and vehicle.
2. Be the driver and stop inside the check-in marker. Use E / ACT to radio Nia. Not yet neither records a choice nor opens the finish. Use the prompt again to choose.
3. Finish the announced terms and drive to the existing finish marker. Normal career save retains the choice and existing once-per-mission award. The next mission is Depot Session, not Room 808.

This is the existing Meridian qualifier for the Salt Flats crews, not a new geographic Salt Flats map or replacement for Act IV’s Route 9 Gate sequence. Nia speaks over the radio, not as a newly spawned 3D actor. No other chapters, saves, source recordings, map assets, or dialogue presentation systems were changed. The exact focused read-through of the mission state and Phone does not certify every existing chapter or the 20 cast NPCs.

The runtime and Story Bible name Nia as the inviter. The mission-structure metadata still labels Juno; the chapter-arcs projection names neither. This draft preserves Nia’s playable role rather than resolving that separate metadata ambiguity. Historical Chromium evidence for the former Juno variant does not verify this variant.
