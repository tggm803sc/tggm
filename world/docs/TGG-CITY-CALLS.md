# TGG World: City Calls

After clearing a real scripted chapter, open **TGG Phone → City Calls**. The board checks the canonical completed mission IDs, including alternate artist/producer paths, not a story flag. A deterministic city-day window offers one optional contact; the native game activity remains authoritative. No real phone call, network system, lyrics, audio, assets, or real charges are added.

Hear the optional local briefing, accept one call at a time, then use **Route to City Call**. Cross-city routes use the existing regional GPS first; use **Route** again in the destination region if needed for the activity marker. No route button teleports or completes a task. Contracts expire after three city days including the acceptance day; drop a contract any time with no bonus. The next regular window can open without recovering an expired contract. The last 12 completions/drops are kept in the current career only.

| Story family | Actual in-game verification |
| --- | --- |
| Emergency feature | A successful scored Studio 808 booked take on the live console in the late-night window; no new recorded verse or generated lyrics. |
| Rival crew challenge | Win the real three-round local plaza cypher in Chester or West End, not merely opening its panel. No territory system. |
| VIP escort | Complete the native Chester-to-Rock-Hill VIP chauffeur handoff in the correct stopped vehicle. |
| Surprise pop-up show | Land the quality bar for a real Crown set or successful booked Neon Room circuit set. |
| Competing label terms | If already signed and holding an unreleased master, compare native Northside and independent terms at the release desk, then actually release. Not a new bidding auction among multiple labels. |
| Grudge match | Win a played pickup game on the named Chester or West End court. |

Any eligible win adds one bonus to the normal native result in the same career save, never a second base payout. Ordinary campaign completion and authored dialogue stay independent. Choices and receipts are fictional.

## Checks

- From `world`: `node --test --test-concurrency=2 test/world-procedural-stories.test.js test/side-hustles-session.test.js`.
- Against an isolated built game: `TGG_CHROMIUM=/path/to/chromium node scripts/accept-city-calls.mjs http://127.0.0.1:48931/world.html?qa=family-house`. The browser runner seeds a disposable profile and chapter prerequisite, uses the regular phone and Continue menu, and stages coordinates at the actual road work bays. It is not an uninterrupted Chester-to-Rock-Hill drive.
