# #532 driver-view QA

Owner: Star. Isolated QA only, no changes to #532 or the TV drafts. The runner reuses the existing verified #420 artifact, stages a disposable save at both Richburg southbound ramps, and writes pictures under `results/` for direct GitHub review. This branch is not a release or merge candidate.

## Driver-view visual review (staged, exact #420 build)

- [Cockpit frames](./results/README.md) ([capture run](https://github.com/tggm803sc/tggm/actions/runs/49124850151)).
- [Cockpit glances and unobstructed hood frames](./detail/README.md) ([detail run](https://github.com/tggm803sc/tggm/actions/runs/49125873366)).
- Looked at both southbound mouths. In the available frames the white/yellow service stripes stop at the carriageway boundary and remain visible and continuous on the service road beyond the mouth. The straight-ahead cockpit display obscures the near seam; the hood frames supplement it. No crossing paint or obvious competing paint surfaces were visible in the inspected frames. Static frames cannot rule out transient flicker while driving.
- Status: staged visual alignment and continuity **pass**. Moving-camera flicker and physical Android/Samsung remain **unverified**. This was hosted Chromium with staged disposable saves, not a continuous drive or a public preview. No build, original workflow rerun, release, or change to the draft source.
