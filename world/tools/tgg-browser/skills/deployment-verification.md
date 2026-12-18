---
name: tgg-deployment-verification
description: Verify a TGG deployment with real browser evidence — routes, assets, console errors and screenshots. Use when a site is published or assets move hosts.
---

# Deployment verification

Use the TGG Browser Engine, not a one-off script.

1. Pick the base URL and run:
   ```bash
   node tools/tgg-browser/run.mjs --base <url> --suite living-city --only routes,assets --label deploy-check
   ```
2. Read the generated `.md`/`.html` report. A route passes only with HTTP 200,
   a title, rendered text and zero page errors/failed requests.
3. Asset verification compares **bytes and SHA-256** of every local dist asset
   against the live URL, and rejects `text/html` fallbacks (an SPA rewrite that
   hides a missing file).
4. If a task fails, the report names the first differing asset or the route's
   console error. Fix the cause, rerun only that task, then the full suite.
5. Attach the report path and the screenshot paths to the deployment note.

Never report a deployment as verified from HTTP 200 alone.
