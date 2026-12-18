# TGG World passenger rail

Carolina Link is a compressed, fictional **in-game** passenger route through Chester Depot, Rock Hill, and Charlotte South End. Its Charlotte South End–Uptown leg is marked City Lynx. These stops and timetables do not describe real rail service. Chester's historic freight depot and Walnut Street crossing operate separately, with their existing signals and freight train.

- **Find a station:** Look for Passenger Rail pins on the local minimap. Chester's platform is behind the freight depot; Rock Hill's is beside the Exit 82 service area. Charlotte's two platforms sit at the opposite ends of the playable district.
- **Board:** Walk up to the edge of the marked platform beside the open carriage doors. Press **E**, **Xbox X**, or **ACT**. At a middle stop, hold **Shift** or **LB** while boarding for the reverse direction. Jordan enters to a first-person passenger view. The seated camera nudges toward the windows with the right stick.
- **Get off:** Press **B** on Xbox, **E** on keyboard, or tap the ride status button. On the move this requests the next platform, never an exit onto the tracks. You can wait through intermediate stops or stay on to the terminal. The career simulation pauses while the compressed rail timeline runs.
- The coach uses the same Three.js renderer with mobile geometry limits. Live trackside scenery moves past the real window openings. Getting off returns to the playable station, and a mid-ride Continue uses the safe boarding checkpoint instead of placing you on the tracks. Rail service doesn't charge in-game currency or complete a campaign route for you.

Disposable QA: `node --test world/test/passenger-rail.test.js`; build with Vite as usual. For the end-to-end Chromium check, serve a `VITE_TGG_FAMILY_HOUSE_QA=1` build on loopback and run `node world/scripts/accept-passenger-rail.mjs http://127.0.0.1:4173/world.html <output-directory>`.
