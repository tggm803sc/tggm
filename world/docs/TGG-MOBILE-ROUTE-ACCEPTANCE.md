# TGG World connected route: Android release evidence

Use a fresh career and start at the Stackhouse family home. Record the exact
Git commit and identify the device or browser before reporting any result.
Check the published build by opening [the public build manifest](https://tggm803sc.github.io/tggm/world/tgg-preview-build.json),
then [open TGG World](https://tggm803sc.github.io/tggm/world/). A green PR is not proof
that Pages has published that revision.

## The physical trip to verify

1. Wake up and finish Moving Day. Walk out of the family house, enter the car
   on the driveway, and drive east along Main Street and SC-9 to I-77.
2. Follow I-77 north to 721 East. Confirm the game leaves you in the driver’s
   seat. Drive into the lot, brake, get out, then get back into the same car.
3. Drive east into Meridian and back to the 721 East lot. Park and get out.
   For the apartment check, walk to the leasing office, collect the keys, carry
   boxes through the 2B door, and open the recording studio.
4. For the return check, leave by the west driveway in the car. Drive I-77
   south, pull into and stop at Richburg, rejoin I-77, and take Exit 78 to
   Chester. On hardware, continue to the family driveway or garage and confirm
   you can exit and reenter the parked car.

## What the current browser runners prove

From the `world` directory, with the build served locally on port 4173 and
Playwright Chromium installed:

```sh
TGG_VIEWPORT_WIDTH=640 TGG_VIEWPORT_HEIGHT=400 TGG_INPUT=keyboard TGG_EVIDENCE_DIR=artifacts/route-keyboard \
  node scripts/acceptance-continuous.mjs http://127.0.0.1:4173/world.html
TGG_VIEWPORT_WIDTH=640 TGG_VIEWPORT_HEIGHT=400 TGG_INPUT=touch TGG_EVIDENCE_DIR=artifacts/route-touch \
  node scripts/acceptance-continuous.mjs http://127.0.0.1:4173/world.html
TGG_RETURN_RICHBURG=1 TGG_INPUT=touch TGG_EVIDENCE_DIR=artifacts/route-return-touch \
  node scripts/acceptance-continuous.mjs http://127.0.0.1:4173/world.html
```

The default route goes through Meridian, back to 721 East, and on to 2B and
the studio. The optional Richburg route returns to Chester **instead of**
playing the lease and studio portion. Neither report alone proves one
continuous trip through all four steps. The separate garage runner starts
from a staged approach; it can show the gate and normal garage controls,
but it does not extend a fresh-save journey. These are Chromium tests,
not tests on a physical Android device, even when using touch and phone-sized
viewports.

Save the acceptance JSON with the build revision and the individual run's
screenshots. Check the route name, input type, failures, final scene and
checkpoint poses. For a stall, capture the last known scene, prompt, car
position/heading, and whether the controls still respond; identify whether
a pose was staged. If reporting a frame rate, identify the device, viewport,
graphics preset and capture method. SwiftShader software-rendering numbers
do not predict handset frame rate.
