# TGG Deploy Blueprints (offline draft)

Original Render-inspired planning over the existing TGG Deploy policy, not a separate host. Run `node tgg-deploy/blueprint-plan.mjs < tgg-deploy/examples/world-blueprint.json`. The example uses synthetic revision IDs and intentionally has no receipts; exit 2 means held. Exit 0 means a structurally complete plan only. Exit 1 means invalid input.

Input declares fixed game preview, Studio application, or QA workflow templates with repository, exact revision and optional dependencies. An optional receipt indicates its exact build revision, artifact SHA-256 and checks result. Output orders dependencies and explains missing, stale, failed or dependency-blocked receipts. Receipts are caller-supplied, not independently verified. This tool does not open listeners, start jobs, run commands, contact providers, read credentials, restart services, deploy, promote, or modify existing preview sites.

Test with `node --test tgg-deploy/test/blueprint-plan.test.mjs`.
