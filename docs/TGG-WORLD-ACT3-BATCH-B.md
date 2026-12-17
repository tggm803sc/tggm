# TGG World · Act III Batch B

This is a free-roam career expansion. It does not change the canonical opening or require external audio, maps, flight services, or paid APIs.

## Playing the slice

- **Phone → Tours:** Reserve London O2 Arena or Lagos Eko Festival. The CLT shuttle reaches the departures curb; walk through check-in and the corresponding A1 commercial or C2 charter gate. At the destination, choose a local soundcheck, walk to the stage and run the Stage Director crowd cues. Each city keeps its best show as chart evidence. Returning and replaying a weaker show does not stack chart rewards.
- **Uptown Exotics & Wrap Studio:** Find the showroom in the district using the map, then approach the counter on foot. Inspect or buy the Aster R or Veyra X with career credits. Change an owned exotic's colour and metallic or matte finish, then review and confirm a drift setup. The Pink slips section lists showroom and Midnight Ladder title receipts. Finance, vehicle ownership and paint are still career-local.
- **Phone → Crew:** Recruit a local AI Producer, Hype Man and Security member. Board the tour coach at the Studio 808 forecourt or the CLT departures curb without an active flight itinerary, advance the seat manifest through the stops, and leave at the arrival curb. Hype and Security offer bounded rhythm assists in Chester and Charlotte. At the real Studio 808 desk, start a crew session and save a nonempty recorded take to file the Producer's one-time quality review. This doesn't pay a second royalty or persist audio. Private co-op visibility is unchanged; network players aren't assigned crew positions by the solo roster.

## Verification

From `world/`, run `node --test --test-concurrency=2 test/*.test.js`. Build for the isolated acceptance harness with `VITE_TGG_ACT3_BATCH_B_QA=1 npm run build`, serve the build on loopback, then run `node scripts/accept-act3-batch-b.mjs http://127.0.0.1:43839/world.html`. A QA build writes only the dedicated Batch B save key. The browser test uses a fresh career, fake regular-save sentinel, fictional credits and a synthetic mic, never a real save or microphone.
