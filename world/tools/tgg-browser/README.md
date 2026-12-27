# TGG Browser & Automation Engine

A TGG-owned browser automation and verification engine built on **Playwright +
Chromium**. It needs no paid browser API, hosted browser service, account or API
key. Browser Use and Stagehand are optional adapters, never dependencies.

The engine is reusable across TGG projects: a project contributes a suite
(`tools/tgg-browser/suites/<project>.mjs`), the engine supplies the browser, the
task runner, the evidence capture and the report.

## What it does

| Capability | Where |
|---|---|
| Launch Chromium, desktop and mobile viewports | `src/engine.mjs`, `src/runtime.mjs` |
| Navigate, click, type, scroll, press/hold keys, tap | `src/engine.mjs` (`Session`) |
| Read page state, accessibility tree, evaluate in page | `src/engine.mjs` |
| Capture console errors, page errors, failed requests, HTTP errors | `Session` instrumentation |
| Screenshots and WebM recordings | `screenshot()`, `session({ video: true })` |
| Multi-step workflows with assertions | `src/agent.mjs` |
| Evidence report (JSON + Markdown + HTML) | `src/report.mjs` |
| Optional AI operator adapters | `src/adapters.mjs` |
| CLI + suites registry | `run.mjs`, `suites/index.mjs` |

## Run

```bash
node tools/tgg-browser/bootstrap.mjs   # Chromium + libraries + fonts, once per machine
node tools/tgg-browser/run.mjs \
  --base https://tggm803sc.github.io/tggm/world \
  --suite living-city \
  --evidence artifacts/browser-runs
```

Common options: `--only routes,assets,career,mission,vehicle,mobile,regressions,builder,interiors`,
`--label <name>`, `--video`, `--headful`.

### Watch a visible desktop playtest without a boxed game

The TGG Engine Studio 2027 launcher’s disposable Vision QA option now offers **1 desktop (fill browser)**, preserving the existing **2 Android portrait** and **3 desktop fixed QA** modes. Vision screenshots use CSS coordinates and stale-size actions are discarded if the window changes during inference.

Use `--headful --window-viewport` when watching a TGG Browser desktop run on the Studio monitor.
This asks Chromium to maximize on launch and disables Playwright's fixed viewport
for desktop/laptop sessions; the actual browser client area drives the game canvas.
If the window is resized or the page reloads, the same context continues to use that
client area. Mobile and explicitly custom viewport profiles remain emulated, and the
ordinary deterministic desktop test profile remains 1440×900 unless opted in.

For an existing TGG Browser client creating its own session, pass `windowViewport:
true` to `createEngine(...)` or use `engine.session({viewport: 'window'})`. Choose
the native window profile at context creation, before gameplay. It does not alter
any career or save key, or call the browser Fullscreen API. Browser chrome may still
be visible until the user chooses browser fullscreen (for example F11). A running
session created with an already-emulated viewport cannot be assumed to be in this
mode. Do not start a duplicate live career to switch it; apply the option to the
next approved disposable preview or have the controlling host clear its existing
emulation safely.

This is browser viewport behavior, not a native Windows/TV performance claim.

The default `--base` is the shipped GitHub Pages game, so a bare run tests the
live build; pass `--base http://127.0.0.1:8080` to test a local `world/dist`.
`npm run browser:live` runs the suite against Pages. The `interiors` task frames
the Vault's safe door and the Crown's DJ booth with `debugObserve` and raycasts
the centre pixel, so a screenshot that misses the feature fails the task.

### When Playwright's browser is not installed

`bootstrap.mjs` is the normal path. If it cannot run — no network, or the
download is too slow — the engine now falls back to a Chromium-family browser
that is already on the machine and prints which executable it chose:

```
[tgg-browser] Playwright's browser is not installed; using C:/Program Files/Google/Chrome/Application/chrome.exe
```

`TGG_CHROMIUM=/path/to/chrome` still overrides everything. Search order is
Playwright's own download, then Chrome, then Edge (or the equivalent package
paths on Linux and macOS). Nothing is downloaded at run time.

### Clean routes vs static filenames

A host may serve `/world` or `world.html` for the same page. The suite probes
both before navigating, so the same tasks run against the Sites build and the
static Pages build without editing the route list.

Exit code is `0` only when every executed task passed. The run writes
`<label>-<timestamp>.json`, `.md` and `.html` plus screenshots into the evidence
directory.

## Setup on a normal machine

```bash
npm install
npx playwright install chromium
npx playwright install-deps chromium   # needs root
```

### Setup in an unprivileged container (this workspace)

`npx playwright install-deps` needs root, so the runtime resolver supports a
locally extracted library root:

1. Download the Playwright Chromium (`npx playwright install chromium`).
2. Extract the X11/NSS packages into `tools/tgg-browser/.runtime/rootfs` (see the
   command history in `docs/automation/TGG-BROWSER-ENGINE.md`).
3. `src/runtime.mjs` adds that rootfs to `LD_LIBRARY_PATH` and writes a
   `fontconfig` file pointing at its fonts.

**Fontconfig is required.** Without it this Chromium build crashes the renderer
on pages that shape text, which looks like `page.goto: Page crashed`. The engine
now prepares the font configuration automatically before every launch.

## Add a project suite

```js
// suites/my-project.mjs
export const myProject = {
  id: 'my-project',
  title: 'My Project — production verification',
  async run({ agent, report, baseURL }) {
    report.add(await agent.run({
      name: 'home',
      steps: [
        { goto: '/', expectStatus: 200 },
        { screenshot: 'home' },
        { check: async ({ session }) => {
          const h1 = await session.evaluate(() => document.querySelector('h1')?.textContent);
          if (!h1) throw new Error('no h1');
          return h1;
        } },
      ],
    }));
  },
};
```

Register it in `suites/index.mjs`. The agent executes steps in order and records
each verdict; a failed assertion fails the task.

## Evidence

Every task keeps:

- HTTP status per navigation, final URL, viewport;
- console messages with type, page errors with stack, failed requests, HTTP ≥400;
- per-step status, detail/error, screenshot path, video path;
- content hashes where a suite verifies assets (Living City: 89 files).

Reports are generated from those records only. A task is never marked passed
because it was skipped — skipped tasks do not appear.

## Optional adapters

`src/adapters.mjs` probes `browser-use` and `@browserbasehq/stagehand` through
`import.meta.resolve` and reports `available: false` when absent. Neither is
installed or required. No FreeBuff AI key is used for planning in this engine.

## Known limitations

- Chromium runs headless with SwiftShader here; frame rate is low but WebGL 2 is
  available. `debugTick()` is used for deterministic simulation steps.
- Mobile/desktop viewport emulation, not physical devices.
- The Builder API in production plans, persists and advances deterministic
  stages; npm test/build, browser checks, packaging and git commits require the
  local `builder-server.mjs` executor and are reported as `blocked`, never passed.
