# Original-music campaign input

The engine reads the project-owned catalog at
`src/world/story/custom-music-missions.json`. Audio paths are relative to this
World bundle and must point to an already present file under
`public/audio/tgg-catalog/`. An absent manifest is an honest unavailable
state, not an empty catalog that passed playback.

Keep recordings in that ignored, local-only folder. Default builds and their
ZIP/deploy artifacts include validated mission metadata, not the recordings.
For private playback while developing, start the game on loopback with
`npm run dev -- --host 127.0.0.1`. Build previews intentionally have no
catalog audio even if the local folder is present.

Keep raw album imports, working transcripts, and repair reports outside the
repository and all served folders. For example, on Windows use the repair
tool's private output folder, `%LOCALAPPDATA%\TGG\AlbumPipelinePrivate`. The
old `world/public/music/` folder is ignored by Git and excluded from release
builds; it is not a game playback catalog. A stale folder in build output
stops packaging without deleting it. Build into a clean output folder instead;
this does not move or delete the originals. Vite dev serves public assets, so
keep raw music outside its public directory rather than relying on the release
filter for privacy during local development.

The supported manifest shape is an array of track rows or an object with a
`tracks` array. A track has a stable `id`, a display `title`, and an
`audioPath` relative to `./audio/tgg-catalog/` (or a filename alone).
An artist label and authored venue IDs can be included as supported by the
runtime catalog validator. IDs should stay stable across metadata edits so
the career can locate the same rollout after Continue.

Run this from `world/` before binding real tracks:

```sh
node scripts/check-custom-music-catalog.mjs
```

The check reads the manifest and file metadata only. It reports missing or
unusual paths without opening the recordings. A successful file check means
the named files are present, not that a browser decoded them, that their
rights were reviewed, or that the game has shipped. Use `--allow-missing`
only for a source-only fixture or checkout where the catalog is deliberately
absent. No replacement track should ever stand in for a real-catalog proof.

The five playable milestones are Write/Rehearse, Studio 808 Recording,
Location Video, the in-game 98.7 Charlotte Heat/TGG Stream drop, and a live
stage performance. A drop is a game state, not distribution to an outside
station or streaming platform.
