# Yung Superstar · 21-release library

Open **Phone → Missions → Yung Superstar · 21-release library**. The roster
keeps the catalog's editorial groups and separately labels each release's
actual game role. Six titles point to the existing Music Chapters 2 & 3
routes. Eight stay as radio/boombox listings; a listing does not include a
recording or claim automatic airplay.

After finishing Music Chapters 2 & 3, Jordan can track two release stories
(*The Demon Inside*, *Free Me*) and five release gigs (*Music and Numbers*,
*Demon House*, *Can't Tune Me Out*, *Party of the Year*, *Feeling Like a OG*).
They are original gameplay inspired by titles, not reconstructions of lyrics.
*Free Me* requires and acknowledges the saved outcome of *The Demon Inside*.

The same phone route control and in-person interaction markers used by the
music chapters lead to a Verse, a Hook choice, and two on-location tasks. Each
Hook offers a distinct venue and outcome. Any cost is shown before the Hook
and charged only at the final task; the other options can be free or pay a
gig fee. Untracking or reconsidering before the final task costs nothing.
One receipt per release carries the named credit, cash/REP, and venue across
ordinary Continue without a second payment or charge. Active and completed
arcs stay separate from normal story progress and audio.

## Verification

- From `world/`: `node --test test/release-arcs.test.js test/next-albums-chapters.test.js`.
- Build an isolated test copy with `VITE_TGG_FAMILY_HOUSE_QA=1 npm run build`.
  Serve it on loopback, then run
  `node scripts/accept-release-arcs.mjs 'http://127.0.0.1:4173/world.html?qa=family-house' <output-directory>`.
  The browser proof seeds earlier chapter completion, then plays the new
  *Demon House* gig through real phone and family-table controls, reloads
  mid-arc and after settlement, and protects a fake regular-save sentinel.
