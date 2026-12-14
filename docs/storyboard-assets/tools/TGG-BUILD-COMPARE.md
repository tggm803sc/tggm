# TGG Build Compare · first working tool

Use two matched captures from the actual game, not a concept frame. The tool compares identical before/after camera, viewport and device receipts, pins the original Actions archive SHA-256 and source revisions, and composes a labeled panel without editing the original captures. Cropping is optional and applies equally to both sides. It refuses wrong hashes, mismatched cameras, missing images, unsupported sizes and overwrites. No game state or deployment access.

## First proof: Unit 2B recording desk

[Candidate #563](https://github.com/tggm803sc/tggm/pull/563) — [matched evidence run](https://github.com/tggm803sc/tggm/actions/runs/49181508089), artifact 16704895664. Source baseline `2176ce6`, tested merge `7838408`. Reviewed both matches from a staged camera and hosted Chromium mobile viewport: the open leg structure and individual keys are visible, and the same recording prompt is in the images. This is not an Android timing or in-game action test. Actual unit/route checks remain separate.

```sh
python docs/storyboard-assets/tools/tgg_build_compare.py capture.zip be90d0998a0061c67faca5963b0b4beb00b28c8df88d046eee1ec00d0af51197 compare.png --title "TGG Build Compare · 2B recording desk" --crop 0 155 520 635
```

Requires an existing Python/Pillow environment and the expected comparison artifact format: `revisions.txt`, `before.json`, `after.json`, and paired PNGs named by the receipt. The team tested this real archive plus wrong-checksum and modified-camera cases. No new paid service or dependencies in the game.
