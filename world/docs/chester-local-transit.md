# Chester Local bus

The city bus runs five stops on the existing Chester Main Street pavement in the connected Family House / neighbourhood, serving the south sidewalk westbound and north sidewalk eastbound. Green posts and minimap pins mark the curbs. The original ambient 77X remains traffic and the existing Travel app is unchanged.

* At a stopped bus on the sidewalk, press **E/ACT** or Xbox **X/A** to board. The fare is $2, charged once after both boarding and save succeed. A reload restores the safe curb checkpoint, not a half-saved moving seat.
* The cabin follows the actual moving bus. Drag or use the right stick to look out over the pavement. The corner panel calls the next stop, and the request-stop button, **E** or Xbox **B** exit only at a stopped bus with a clear sidewalk. Requests in motion are held for the next stop.
* At a curb, **G** or **LB+RB** takes the guided operator seat. **W/S**, Xbox **RT/LT**, or the touch stick control throttle and braking while the bus follows its route. It stops for boarding at each curb. Leave the route to collect $12 per completed segment.
* No new map loading, backend, online payment, or persistent service state is required.

Chester is one of the local services for #1064. The simulated regional coach in ambient traffic and the travel itinerary are not claimed as playable.

## Local checks

    cd world
    node --test test/chester-bus-service.test.js test/chester-traffic.test.js test/chester-connected-world.test.js test/chester-lane-clearance.test.js
    VITE_TGG_FAMILY_HOUSE_QA=1 npm run build -- --outDir /tmp/chester-bus-qa

Serve that disposable build on loopback. Then run:

    TGG_CHROME=/path/to/chromium node scripts/accept-chester-local-bus.mjs http://127.0.0.1:42864/world.html /tmp/chester-bus-proof

The harness stages a disposable career at the curb, then requires actual gamepad input, bus movement, a clear curb exit, and a persisted fare. It also exercises a guided operator shift.

## Rock Hill and Charlotte local routes

* **Rock Hill Local:** Fuel & Go Center ↔ Exit 82 North Approach on the built Rock Hill service pavement.
* **Charlotte Local:** Studio Row → Meridian Avenue → 8th Street → West End → Studio Row on the existing Midtown district grid. The bus watches traffic at the live junctions and other vehicles respect its physical body.

Both are free-roam routes with the same $2 fare, controller inputs, cabin, and safe curb persistence. The regional stops are separate from the mounted train platforms, and only one passenger mode owns the controls at a time. The Chester route and 77X driveway clearance are unchanged. The corner panel stays out of the central road view. These are in-game local routes, not real-life operating timetables. They do not substitute for the planned cross-city 77X coach, charter vans or Columbia.

With the disposable QA bundle from above:

    node --test test/carolinas-bus-routes.test.js test/carolinas-bus-session.test.js test/chester-bus-service.test.js test/passenger-rail-session.test.js test/rideshare-cabins.test.js
    TGG_CHROME=/path/to/chromium node scripts/accept-carolinas-local-buses.mjs http://127.0.0.1:42864/world.html /tmp/carolinas-bus-proof
