
# Slice 5: TGG World Tours (HW-S5-02)

Use an isolated local World build and start a disposable career. On foot with no active mission, open **TGG Phone → Tours**. Pick one of eight destinations, choose a commercial ticket or private charter, and reserve the fictional round trip. No cash or real travel is involved.

1. Take the landside shuttle to Charlotte Douglas. Follow the amber marker through the terminal doors to check-in, then to A1 (commercial) or C2 (charter). Walk to the marker and press **E**, or use the touch interaction prompt.
2. The flight takes you to the selected small, authored tour district. Walk to the venue and check in. Open **Tours** to book one of the venue's two fictional local call times. Walk to the stage mark and use **E** to run the scheduled soundcheck; play is not gated by wall-clock waiting.
3. Take the return gate after soundcheck. Claim your bags at CLT Arrivals, then go outside to the landside pickup lane for the ride back to your original walking spot and parked car. The world itinerary, choice and stop persist in the current career through ordinary Continue.

Atlanta, Miami, New York, Los Angeles, London, Tokyo, Paris and Jamaica (Kingston) have distinct offline authored skyline silhouettes, palettes, destination signs and fictional venues. These small districts are not navigation maps or full city replicas. There are no map requests, Google Photorealistic 3D Tiles, real flight searches, keys, feeds, payments, or co-op career writes. Phone during an active mission cannot start or advance a tour. Nothing is added to a career until a player makes a reservation.

- Focused state proof: `node --test test/world-tour.test.js` from `world/`
- Browser proof: `CHROMIUM_EXECUTABLE_PATH=/path/to/chromium node scripts/check-world-tour.mjs http://127.0.0.1:3000/world.html` from `world/` against the candidate built entry URL. The fixture uses a fresh browser context, real phone/keyboard input and ordinary Continue.
