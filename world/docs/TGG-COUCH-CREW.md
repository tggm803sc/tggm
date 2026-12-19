# Chester Couch Crew

From the title menu, select **Game Modes → Couch Crew**, choose 2, 3 or 4 seats, then
choose whether Player 1 uses the keyboard. All remaining seats use distinct
connected standard-mapped controllers. Connect the controllers before
starting; physical devices may need one initial button press before the
browser exposes them. Slot assignment is stable for that session. If a pad
disconnects or this browser loses focus, the affected inputs stop and must
return to neutral before movement resumes. Replace controllers by starting
a fresh session rather than moving another player into the empty seat.

- **Controller**: left stick walks, right stick turns the view, **X** checks
  in. First controller **Start**, keyboard **Escape** or **Back to title**
  ends the session.
- **Keyboard**: **WASD** walks, **Left/Right arrows** turn the view and **E**
  checks in. Only Player 1 may select keyboard; it never also drives a pad's
  seat.
- The two gold circles form one local crew objective. Move every player
  into the active circle and check in separately. Leave the court through its
  north opening to reach the finish outside the west fence. Each player has their own
  chase camera and an approved character model in the same Chester world,
  drawn through a single WebGL canvas. Players share scenery collision but
  do not block or push one another.

This is a bounded, offline, on-foot session. It has no career, real save
writes, vehicle or court-match bindings, and no camera/microphone use. Return
to the title to Continue an ordinary career. Couch Crew and the online room
are separate modes; local players and progress are never sent to the relay.

For private multiplayer, the existing **Private co-op** panel remains
available in an explicitly opted-in server build. It can host or join a
2- or 4-seat invite-only city hangout or synchronized-in-room *cues* in a
studio jam. Cues are polled, not sample-synchronized audio. The staged relay
retains the same local security boundaries: no public ingress, no Internet
matchmaking, no account/profile credentials, no career replication, no
online vehicle cruising and no shared 3v3 court match. See
[Private co-op](private-coop.md) and [TGG Server local co-op](tgg-server/LOCAL-COOP.md).

## Two-seat Chester Driving Practice

Choose **Chester Driving Practice (2)** instead of Crew Walk. The two local
cars start already assigned and seated: Player 1 has the Meridian Horizon
and Player 2 has the Crown Summit. They are separate temporary practice cars,
not purchases, borrowed career vehicles, or additions to either garage.
Both chase cameras render the same Chester Motors Yard, and the painted lane
rails keep the full vehicle footprints in separate low-speed lanes.

- **Keyboard** (Player 1 only, optional): **W** accelerates, **A/D** steer,
  **S** brakes then reverses, **Space** brakes only.
- **Controller:** **RT** accelerates, left stick steers, **LT** brakes then
  reverses, **LB** brakes only.
- A disconnect brakes the affected car. Release that controller’s stick and
  triggers to neutral before it can move again. Start, Escape, or Back to
  title ends the session and discards both practice cars.

This is local practice, not co-op free roam. It does not attach to solo
traffic, pedestrians, vehicle ownership, fares, races, or network rooms. The
existing walking mode still supports up to four seats.

Focused verification:
`node --test world/test/couch-driving-practice.test.js world/test/couch-crew.test.js`.
For native browser verification use an isolated `VITE_TGG_FAMILY_HOUSE_QA=1`
build on literal localhost and run `world/scripts/accept-couch-driving.mjs`
with its game entry URL and a proof directory.
