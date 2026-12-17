# TGG World Act II · Batch A

Off-main draft following the [Hollywood roadmap](TGG-WORLD-HOLLYWOOD-MASTER-ROADMAP.md). Neither this draft nor its evidence is a public deployment.

| Proposed tracker ID | Entry and player outcome |
| --- | --- |
| HW-A2-A01 | **Studio 808 Headphone Cuts.** At the studio desk, publish a master from the recording console and choose **Put on headphones**. Qualified booked takes can also opt in after scoring. Play Floating Neon Highway or Zero-Gravity Turntable Arena using the on-screen pads or Left/Space/Right. Keep a finished cut for track hype and an earned cosmetic at the existing TGG Boutique. Cancel any time and keep the original track; the video is optional, has no music/file/network requirement of its own, no payout, and no story prerequisite. |
| HW-A2-A02 | **Stadium Stage Director.** From the TGG Phone, book a fictional CLT round trip, travel to the authored venue and finish soundcheck. Open **Stage Director** near the stage. Save a lighting/effect preset, call the five cues using buttons or 1/2/3, and return normally. Untimed cues are available. A single local show receipt is stored in the current itinerary, with no travel fee, story flag, public multiplayer service or shared economy added. |
| HW-A2-A03 | **Chart cover campaign.** A qualifying #1 career release is promoted on the next city-hour refresh: Chester's roadside sign and moving 77X bus, plus the Charlotte Douglas terminal curb sign and parked local coach. The artwork is an original procedural cover generated from the current career release, with no asset provider, upload or extra save ledger. |

The video suspends the hidden 3D studio until Jordan returns. Mobile Low uses still music-video scenery, captioned effects and a smaller instanced audience. Ultra Realistic can show restrained, non-flashing visual effects on supported desktop profiles and still honors system/game reduced-motion settings. No real pyrotechnics, airport service, music streaming, or public online capacity is represented. A fixed small set of cover meshes shares one lazily allocated static canvas texture per participating scene; none is allocated for the cover before a qualifying campaign.

## Repeat the isolated browser check

```sh
cd world
npm ci
node --test --test-concurrency=2 test/*.test.js
VITE_TGG_ACT2_QA=1 npm run build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 43674
# In another terminal: install Playwright Chromium or set CHROMIUM_EXECUTABLE_PATH.
node scripts/accept-act2-batch-a.mjs http://127.0.0.1:43674/world.html
```

The gate uses a disposable career and a separate QA save key. It stages the Studio location (not a full moving-day-to-studio walk), then follows production release, dream-set inputs, city cover art, real venue navigation, return and Continue. Chromium Mobile Low evidence is not physical Android certification.
