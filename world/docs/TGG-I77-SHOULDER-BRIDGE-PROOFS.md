# Road queue #014–015: replayable source probe

From a disposable checkout:

```powershell
Set-Location world
npm.cmd ci
node --test test/corridor-shoulder-bridge-proofs.test.js
```

Run against the exact checkout being evaluated; record `git rev-parse HEAD` with the result. This uses the production corridor builder in Node and exits nonzero on a failed surface or collision probe. It is not a browser or visible Windows drive.

- #014: samples both mouths of northbound Richburg, southbound Richburg, and Rock Hill. Checks rendered shoulder/carriageway height continuity and pavement beneath six wheel samples at 126 axle poses, against visible rail beams and real static vehicle collision.
- #015: raycasts both render seams on both raised bridge decks and verifies rendered pavement, structural clearance, and static collision across 444 vehicle poses over all six lanes below them.

Not covered: dynamic traffic, scene-stream timing, physical device behavior, sightline/lighting, unsampled roads, and actual driving over the scenic east/west bridge decks. Those decks do not have an elevated vehicle solver; do not mark them drivable from this result. No road or collider is modified.
