# Live city pop-ups

Chester Park and West End have optional court-side pop-ups. The local round
rotates after about 60 seconds of eligible on-foot free roam near a court.
Named missions, transit, cinematics, pause menus, and other interactions
suspend the clock. A pop-up only uses an authored point on walkable ground;
its low-volume synthesized cue obeys ordinary sound settings. No audio file,
camera device, network, or recording is involved.

Go to the colored ring. Use **E**, touchscreen **ACT**, or Xbox **A** to accept
and perform local actions. Click **Decline** / **Leave** or press Xbox **B** in
range. The offer can also expire naturally. Declining, leaving, or missing the
deadline does not debit a career.

| Pop-up | Player action |
|---|---|
| Courtside Cypher | Hit at least three of four visible and audible beat cues. One press scores at most once per cue. |
| Rival Footwork Relay | Run through three in-order court gates before the clock expires. No vehicles or street racing. |
| Pop-Up Video · Jump Take | Opt into one low physics hop from the camera mark. Keep the shot in frame and land inside the ring. This is a game effect, not a rendered or uploaded video. |
| VIP Kit Assist | Physically collect the marked kit and then hand it off at the crew ring. No chase or aggression. |

The first verified finish of each pop-up adds one bounded career cash/REP
receipt. Starting or declining does not write an event receipt. A later
practice finish never adds a duplicate reward, including after Reload →
Continue. Rewards use the same World career and ordinary save path.

## Verification

From `world/`:
`node --test test/live-city-events.test.js test/foot-physics.test.js test/world-radio.test.js`.

Build an isolated QA copy with `VITE_TGG_FAMILY_HOUSE_QA=1 npm run build`. Run
`node scripts/accept-live-city-events.mjs 'http://127.0.0.1:4173/world.html?qa=family-house' ./live-city-events-proof.json`.
The proof uses a fresh browser context, simulated normal Xbox inputs, the
existing test clock to skip the minute of idle time, and a fake regular-save
sentinel. It is not proof of performance or controller pairing on a physical TV.
