# Chester Local bus

The city bus runs five stops on the existing Chester Main Street pavement in the connected Family House / neighbourhood, serving the south sidewalk westbound and north sidewalk eastbound. Green posts and minimap pins mark the curbs. The original ambient 77X remains traffic and the existing Travel app is unchanged.

* At a stopped bus on the sidewalk, press **E/ACT** or Xbox **X/A** to board. The fare is $2, charged once after both boarding and save succeed. A reload restores the safe curb checkpoint, not a half-saved moving seat.
* The cabin follows the actual moving bus. Drag or use the right stick to look out over the pavement. The corner panel calls the next stop, and the request-stop button, **E** or Xbox **B** exit only at a stopped bus with a clear sidewalk. Requests in motion are held for the next stop.
* At a curb, **G** or **LB+RB** takes the guided operator seat. **W/S**, Xbox **RT/LT**, or the touch stick control throttle and braking while the bus follows its route. It stops for boarding at each curb. Leave the route to collect $12 per completed segment.
* No new map loading, backend, online payment, or persistent service state is required.

This is the Chester portion of #1064. Regional routes/coaches, charter vans, and boardable Rock Hill/Charlotte/Columbia service are not part of this change. The simulated regional coach in ambient traffic and the travel itinerary are not claimed as playable.

## Local checks

    cd world
    node --test test/chester-bus-service.test.js test/chester-traffic.test.js test/chester-connected-world.test.js test/chester-lane-clearance.test.js
    VITE_TGG_FAMILY_HOUSE_QA=1 npm run build -- --outDir /tmp/chester-bus-qa

Serve that disposable build on loopback. Then run:

    TGG_CHROME=/path/to/chromium node scripts/accept-chester-local-bus.mjs http://127.0.0.1:42864/world.html /tmp/chester-bus-proof

The harness stages a disposable career at the curb, then requires actual gamepad input, bus movement, a clear curb exit, and a persisted fare. It also exercises a guided operator shift.
