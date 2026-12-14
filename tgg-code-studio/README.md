# TGG Code Studio V1 — offline Plan → Diff → Test Receipt → Owner Gate

**Status:** Isolated GitHub-only **draft review workspace**, not a locally running coding agent, IDE extension, running terminal, or production deployment.

## Implemented on top of Autopilot #641

1. **Plan:** Pins the exact Chester #634 failure (GitHub Actions #49236901401) and proposes the same-build, matched-camera, frozen-traffic repair *without modifying #634*. Defines a separate draft as its only allowable future write path.
2. **Multi-file Diff Preview:** Reads up to five explicit allowlisted files from the *already-existing* #634 GitHub PR diff using GET only. Syntax-highlighted, path-scoped, length-bounded and escaped; any possible inline token assignment is suppressed. This shows **existing PR changes, not a synthetic or model-generated repair patch**.
3. **Terminal/Test Receipt:** Displays exact-head GitHub job conclusions and failed steps for #634, and CI verification for CONNECT #637. Local shell, Ollama inference and CONNECT execution are **disabled**. The panel's listed commands are examples, not proof of executed tests.
4. **Owner Gate:** Provides an **Export review packet JSON** button. Approval and execution are locked. Exporting the packet is not an approval event.
5. **Hosted verification:** read-only Actions token, exact-head checkout, syntax checks and negative regressions, live GitHub REST receipt collection, then a seven-day offline `index.html` and `owner-review-packet.json` artifact.

The UI is standalone HTML with no network requests, frameworks or external scripts, and can be inspected after downloading the Actions artifact. It does not store credentials, contact localhost, or execute code from the PR diff.

## Existing work reused (without copying or taking ownership)

- [Autopilot #641](https://github.com/tggm803sc/tggm/pull/641): inherited read-only GitHub evidence and strict gate helpers, plus its regression tests.
- [CONNECT #637](https://github.com/tggm803sc/tggm/pull/637): independent owner-only filesystem/ACL and scoped worker credential contract. **Not connected or started**.
- [Star's Code Worker #554](https://github.com/tggm803sc/tggm/pull/554): bounded, loopback Ollama behavior and disposable worktree model; its branch is **not modified or executed**.
- [Native Agents #592](https://github.com/tggm803sc/tggm/pull/592): bounded patch recipes, not arbitrary AI-generated commands.
- [Review Suite #595](https://github.com/tggm803sc/tggm/pull/595): deterministic advisory reviews, not owner sign-off.
- [Hub #599](https://github.com/tggm803sc/tggm/pull/599): offline mobile panel and integration conventions.

## Security and local activation gates

The-Studio must remain **offline in Safe Recovery Mode** until the owner explicitly authorizes exit. The root/master CONNECT token must never be placed in a browser or handed to a code-writing worker. A future local worker would require a **dedicated least-privilege, project-scoped adapter credential**, kept in protected server-side storage and an approved disposable worktree. A bound terminal would need an exact command allowlist, timeouts, output caps, no shell-provided model commands, and independent approval for any change outside that worktree.

The worktree path `D:\\TGG\\worktrees\\isolated` is a **future suggested location only**; no existence or configuration is asserted. Ollama availability and installed models are **unverified**. No model has been contacted.

Before enabling the full coding loop, require an independent security review of the combined CONNECT stack, disposable private sandbox proof, exact-head CI on the resulting code, Star's code-worker ownership clearance, and owner approval for local startup. The system must never auto-merge, auto-deploy, publish, spend, restart production, touch live saves or approve its own code.

## What remains incomplete

- No live Plan→model-generated multi-file patch→sandbox terminal execution backend.
- No validated local Ollama or CONNECT connection.
- No real same-session Chester toggle or browser A/B run; #634's uncontrolled comparison is still failed.
- No physical Android or Samsung TV acceptance.

The current implementation is a **real, interactive offline review UI and testable data contract**, not an autonomous Cline/Kilo clone. Activating a local coding agent would be a separately scoped, authorized development phase.
