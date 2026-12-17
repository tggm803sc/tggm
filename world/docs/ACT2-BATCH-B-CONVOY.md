# Act II Batch B · Convoy Desk

Open **TGG Phone → Convoy** in an active career. These two playable sections use an original, closed-course backlot, not the regular drivable map:

- **Master-Tape Escort:** protect Studio 808's fictional master-tape van through two legs.
- **Paparazzi Escape:** take the VIP shuttle through three legs with an extra starting pressure point.

Choose an unused route at each leg. Glasslight Parking Deck, Echo Subway Shortcut, and Neon Spine have authored visuals and different checkpoint sequences. The road shows the escort, the rival camera car advancing with pressure, and a chopper when the course is outside. Use the left/right arrows or steer buttons to line up; use Down / Drive steady or Up / Boost to pass the displayed checkpoint. An incorrect pace or lane raises camera pressure; boosting through the wrong lane also separates the shuttle. All controls are keyboard and touch compatible, and reduced motion removes road animation.

Leaving or failing a run does not mutate the active career. After delivery, file the receipt to earn the mission's one-time fictional credit reward. Continue restores finished receipts and the credited balance; unfinished runs restart. The normal save writer checks save revisions and reports failed writes without crediting the live session. No music files, external maps, recording, real-world locations, or real money are used.

`node --test test/batch-b-convoy.test.js` covers route rules, loss, rejection of altered receipts, one-time settlement and the save boundary. The Batch B browser acceptance drives the visible course, files both receipts, and takes the ordinary Continue path.
