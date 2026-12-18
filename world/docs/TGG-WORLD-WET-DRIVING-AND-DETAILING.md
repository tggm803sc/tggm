# Wet driving and Palmetto detailing

The city clock already schedules rain and preserves pavement wetness after a shower. This change reads that same forecast. It does not add a weather renderer, reflection pass, or texture budget. Braking and turning at parking speeds or with measured steering remain stock. On an exposed, wet road a hard stop from speed takes longer and an aggressive turn has less bite. Disabling the existing Weather Effects setting disables the linked traction and wiper effects as well, so a dry-looking road does not behave unexpectedly.

The van and sedan cockpit wipers automatically sweep during rain and park together under a roof, after rain eases, or after the driver leaves the car. The wipers are the existing vehicle parts, including on Mobile Low. Indoor bays use the existing rain exclusion volumes.

## Visit Palmetto

1. Drive SC-9 / Lancaster Highway east out of Chester. Look for the **Car Wash ↑ Palmetto** sign just after the Fuel & Go market and before Exit 65.
2. Take the paved turnoff, pull through the covered detailing bay, and stop on the marked service pad.
3. Press **E**, **ACT**, or the visible prompt for a **$24 in-game** wash and detail. The paved turn behind the bay reconnects to SC-9 by the separate exit.
4. Continue after reloading. The same car should still be clean; the service does not change condition, fuel, rims, paint selection, or career progress. A clean car does not incur another fee. Without enough in-game cash, the service is refused.

Meters driven accrue road dust, and a hard hit adds cosmetic scuffs separate from mechanical wear. Both share the owned vehicle's existing save and old saves start clean. Mobile Low and Reduced Motion omit the short overhead wash spray; they still restore the same paint finish and retain cockpit wipers.

## Verify

From `world`:

- `node --test test/weather-tire-grip-and-car-wash.test.js`
- Build with `VITE_TGG_FAMILY_HOUSE_QA=1` and serve on loopback. `node scripts/accept-weather-car-wash.mjs http://127.0.0.1:4173/world.html <evidence-dir>` runs the seeded wet-day family sedan via keyboard and the van via emulated touch, drives into the physical bay, pays in game and verifies Continue without touching a normal save.
