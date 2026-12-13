# Local Device Lab driving capture

On an already authorized candidate serving the real World build, open `world.html?tggFrameCapture=1`. Enter the car normally, tap **Record drive (15 sec)**, and drive the agreed route. Changing tabs stops a capture rather than counting background timer throttling. Record the same route and quality profile on baseline and candidate. The panel shows sample count, median and tail callback gaps, plus 50/100/250 ms hitch counts. These gaps reflect browser scheduling, not GPU duration, memory, input latency, device identity or scene coordinates.

There is no network reporting, user identifier, storage, or save access. The test is opt-in, manual, bounded and stays in the page. Close or reload to discard its result. Do not put a shared/private preview credential into this query string. No new preview host or access route is created by this feature.
