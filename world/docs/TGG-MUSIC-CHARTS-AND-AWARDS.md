# TGG Top 40, plaques, and Carolina Music Awards

Open **TGG Phone → TGG Top 40**. The chart ranks the most recent seven city days of settled streams. Real career releases use the existing daily royalty settlement; deterministic authored competitors fill the remaining rows. None of the chart, imagery, payouts, or award standings represents real-world listeners, money, tracks, or organizations.

**Career plaques** unlock when one released career master reaches 100,000 (Gold), 1,000,000 (Platinum), or 10,000,000 (Diamond) lifetime in-game streams. Studio 808 and the owned Uptown Penthouse show the same career collection. There is one permanent display piece per tier and no plaque cash bonus. Historical records without tracked stream totals use their existing gross as a legacy in-game estimate.

**Carolina Music Awards:** The Crown in Charlotte hosts the ceremony on days 26–28 of every 28-day game year. A released master must be Gold and in the current Top 40; use the phone’s route action, enter on foot, and complete three stage choices. Two correct choices win Record of the Year, 300 career credits and 5 reputation. The ceremony choice progress and result persist in the career slot. Reopening, Continue and repeated button events do not settle a city year twice. No audio files, external services or network calls.

Automated checks:
- `node --test test/world-music-awards.test.js test/world-studio-release.test.js`
- `npm run build` then serve the build on a disposable `127.0.0.1` origin, and run `TGG_CHROMIUM=/path/to/chromium node scripts/accept-music-awards.mjs http://127.0.0.1:48918/world.html`.
- The browser script uses a private test context with fictional seeded chart prerequisites, uses the real save constructor and starts through ordinary Continue, exercises real phone and ceremony controls, and verifies both meshes through actual scene entry. It stages venue placement, not a full drive or physical device run.
