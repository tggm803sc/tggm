# Local Device Lab driving capture

On an already authorized candidate serving the real World build, open `world.html?tggFrameCapture=1`. Enter the car normally, tap **Record drive (15 sec)**, and drive the agreed route. Changing tabs stops a capture rather than counting background timer throttling. Record the same route and quality profile on baseline and candidate. The panel shows sample count, median and tail callback gaps, plus 50/100/250 ms hitch counts. These gaps reflect browser scheduling, not GPU duration, memory, input latency, device identity or scene coordinates.

There is no network reporting, user identifier, storage, or save access. The test is opt-in, manual, bounded and stays in the page. Close or reload to discard its result. Do not put a shared/private preview credential into this query string. No new preview host or access route is created by this feature.

## Chester → I-77 timing

Start the capture immediately before the normal Chester exit to SC-9/I-77. A trace crossing this boundary labels the whole handoff, load, prior-scene cleanup, corridor attach and corridor construction. These synchronous scopes nest; do not add them. First scene render measures wall time until Three submits the first scene draw calls, not GPU completion, display presentation, or a frame-time diagnosis. Real-place tags appear only for successful asynchronous I-77/Rock Hill/Fort Mill mounts that both start and finish within the same visible capture; absence is not a zero. Nothing reads engine coordinates, user data, or save state. Compare repeated matched drives in the same build/profile before attributing a cause.
