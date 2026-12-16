# TGG World Local QA Auto Next

A manually launched, three-check pilot for the 100-task delivery queue (#754), layered on the isolated Richburg fixture in #761. It does not execute the whole backlog, edit the checklist, fix game source, open a publicly shared link, or approve a release. It uses no TGG Connect or Autopilot service.

Use a dedicated loopback server with a trusted, disposable World build. Serve `world.html` and `tgg-preview-build.json` at its root; the manifest's `commit` must record the exact commit used to build the preview. Do not point at an open game tab or public site. From `world/`, with the existing Playwright dependency and browser present:

```text
node scripts/local-qa-auto-next.mjs --url http://127.0.0.1:41918/world.html --expect-sha <full-40-char-commit> --dry-run
node scripts/local-qa-auto-next.mjs --url http://127.0.0.1:41918/world.html --expect-sha <full-40-char-commit>
node scripts/local-qa-auto-next.mjs --url http://127.0.0.1:41918/world.html --expect-sha <full-40-char-commit> --show
node --test scripts/local-qa-auto-next.test.mjs
```

- Fixed order: Richburg north, Richburg south, Chester Market checkout and Continue, using keyboard. The checks stage isolated test cases and do not reflect real-device coverage. Each child owns its own fresh Chromium profile and writes within an independent temporary evidence directory.
- Default: no browser window. Add `--show` on the machine where you run the command, in a desktop session, to watch the disposable Chromium windows. Each step opens a fresh window and closes it before the next one. Press Control+C in the launching terminal to stop. This isn't screen-sharing and does not attach to an existing Chrome window. A dry run opens no window even with `--show`.
- A normal test failure stays red in the receipt but does not stall the other checks. Control+C, a server/pin failure, a twelve-minute step ceiling, or an unexpected child exit stops the batch. The manifest commit and entry HTML hash are checked before each test, periodically during it, and afterward. This detects observed differences; it is not cryptographic verification of every game asset.
- During the batch, external requests, redirects, writes to game HTTP services, service workers, and WebSockets are blocked. Individual acceptance scripts keep their existing behavior when not invoked by the batch.
- One local JSON receipt records the pinned build and each attempt. Existing checks still produce their own local evidence. No evidence is uploaded. Exit codes: 0 pass/dry-run, 1 one or more normal failures, 2 stopped or invalid setup.

A build probe checks the commit manifest and reads the game entry again. One request deadline can trigger one retry in the whole batch, always restarting at the manifest. HTTP errors, wrong revisions, changing entry bytes and a second timeout stop immediately. The local receipt names the stage (`reasonCode`) and whether that one retry was used; a task's own time limit is distinct from a server request timeout.

To start at Richburg south without repeating north, explicitly choose that fixed task and separately pin the previously verified entry SHA-256 **and** the same full build commit from the trusted disposable package, not from an edited receipt. The runner does not load or credit a prior receipt. The remaining tasks run once in order, and a successful suffix is recorded as `partial-pass`; skipped earlier tasks are `not-selected`, never counted as passes. Do not reuse an open game, port with unidentified content, or a release target. This optional CLI mode is not wired to the desktop toolbar.

```text
node scripts/local-qa-auto-next.mjs --url http://127.0.0.1:41918/world.html --expect-sha <full-40-char-commit> --expect-entry-sha256 <trusted-64-char-entry-sha256> --start-at 018-richburg-south --show
```


## Local checkpoint pilot (owner-started, source only)

This is a separate, inert layer over the existing **fixed** runner. It does not start with Windows, run while the computer sleeps, install a service, accept outside jobs, or give ChatGPT access to the computer. It is not wired into the Studio toolbar in this draft. A future trusted local launcher may explicitly prepare an owner-approved request, call the runner, and pass a Stop signal. No recipe, command line, executable, credentials, or endpoint can be added through the request.

- The request is bound to its unique local ID, literal loopback URL, full selected build commit, exact game-entry SHA-256 and recipe hash. The recipe hash includes the existing runner, browser guard, fixed task registry and fixed task source files.
- A dedicated owner-controlled directory stores a structured checkpoint with one row for each existing allowed task. A same-directory atomic replacement and file/directory flush preserve the last confirmed receipt on the tested local filesystem. If the filesystem cannot perform the required flushes, this pilot fails closed.
- The local runner repeats only **pending** jobs. Confirmed PASS and FAIL attempts are terminal and never rerun just because a process reopened. A stale build, recipe, wrong entry, malformed checkpoint or occupied lease starts nothing.
- Stop signals cancel unfinished work and record an incomplete attempt. If a process dies after marking a job started, its lease stays and the uncertain operation cannot auto-replay. This draft deliberately does not reset an old lease or guess that a job never ran. Recovery requires owner adjudication outside this pilot.
- Disposable Node tests use fixed synthetic process hooks; they do not replay Richburg North, Richburg South, or Chester Market. Tests cover clean process restart, terminal receipt, stale identities, Stop and crash. No physical Windows app, startup, user saves, remote control, self-modifying jobs, or unattended service has been installed or verified.
