# TGG Browser & Automation Engine — engineering notes

## Why it exists

Living City needed repeatable, evidence-based verification instead of one-off
browser sessions. The engine is Playwright + Chromium owned by this repository,
with no paid browser API, hosted browser account or AI planning key.

## Architecture

```
tools/tgg-browser/
  run.mjs                 CLI: args → suite → report → exit status
  src/runtime.mjs         Chromium path, local library root, fontconfig, launch args
  src/engine.mjs          BrowserEngine + Session (instrumented Playwright page)
  src/agent.mjs           declarative steps, assertions, orchestration
  src/report.mjs          JSON + Markdown + HTML evidence
  src/adapters.mjs        optional browser-use / Stagehand probing (no hard dep)
  suites/index.mjs        suite registry
  suites/living-city.mjs  the Living City production suite
  skills/                 reusable verification recipes
```

### Session instrumentation

A `Session` subscribes before the first navigation to `console`, `pageerror`,
`requestfailed` and `response` (≥400), and counts requests. Evidence is attached
to the task result, so a passing task still shows the console and network state
it passed in. `screenshot()`, `saveHtml()` and `saveText()` write into the run's
evidence directory; `video: true` records a WebM per session.

### Agent

`TggBrowserAgent.run(task)` opens a session, runs `setup`, then executes each
declarative step (`goto`, `click`, `tap`, `fill`, `press`, `hold`, `scroll`,
`waitFor`, `screenshot`, `evaluate`, `saveAs`, `assert/check`, `run`). Assertions
receive `{ session, page, values, agent }` and must throw or return a failing
verdict. A failed step stops the task unless `optional` or `continueOnError` is
set; optional steps are recorded as `optional` and never counted as passed work.

### Reports

`EvidenceReport.write()` emits `runId.json`, `.md` and `.html` from the executed
task list only. The summary counts tasks and steps, not intentions. Screenshots
and videos are linked by file name beside the report.

## Running on an unprivileged host

`npx playwright install-deps` requires root and this container blocks sudo. The
missing libraries were fetched with the user's own APT state (no system writes)
and extracted into `tools/tgg-browser/.runtime/rootfs` (git-ignored, ~211 MB):

```bash
mkdir -p /tmp/apt/lists/partial /tmp/apt/cache/archives/partial /tmp/debs /tmp/dpkg
cp /var/lib/dpkg/status /tmp/dpkg/status
OPTS="-o Dir::State::lists=/tmp/apt/lists -o Dir::Cache=/tmp/apt/cache \
 -o Dir::State::status=/tmp/dpkg/status \
 -o Dir::Etc::sourcelist=/etc/apt/sources.list.d/ubuntu.sources \
 -o Dir::Etc::sourceparts=/dev/null -o Debug::NoLocking=1"
apt-get $OPTS update -qq
apt-get $OPTS -s install --no-install-recommends <packages> | awk '/^Inst /{print $2}' > /tmp/pkgs.txt
(cd /tmp/debs && xargs -a /tmp/pkgs.txt -n 25 apt-get $OPTS download -qq)
for d in /tmp/debs/*.deb; do dpkg-deb -x "$d" tools/tgg-browser/.runtime/rootfs; done
```

`src/runtime.mjs` resolves that root and `prepareRuntime()` writes a
`fonts.conf`. **The font configuration is not optional:** without it Chromium
131/133 aborts the renderer on text-heavy pages (`Page crashed`). With it, all
13 routes load normally.

## Living City production verification

Target: `https://tgg-world-living-city-zymq5w.freebuff.site` (Sites production).

| Task | What it actually does |
|---|---|
| `routes-13` | Loads all 13 routes in Chromium, asserts HTTP 200, title, rendered text, landmarks, no page errors/failed requests |
| `assets-95` | Hashes every dist asset, fetches all 95 from production in parallel, compares bytes and SHA-256, rejects HTML fallbacks |
| `career-profile` | Walks the real avatar wizard (name → background → career → profile), asserts the career save and the runtime profile, reloads and re-reads `tgg-world:saves:v1` |
| `mission-rewards` | Starts mission 1.1 through the app's `#debug` hook, drives the mission state machine by its own expected events, asserts objectives 6/6, cash and XP increase, mission recorded, reward persisted across reload |
| `vehicle-controls` | Closes the real gate conversation by clicking through 13 lines/choices, un-pauses, seats the driver, advances the 0.9 s entry animation, holds **W** and measures metres travelled and speed, brakes with **S**, cycles the camera with **C** |
| `mobile-touch` | iPhone 13 emulation, closes the gate conversation, asserts the touch layer and ACT/BRAKE/CAM buttons, taps ACT and BRAKE |
| `regressions` | Switches mission while the Gate 9 call is open, asserts the game survives and the dialogue flag matches the overlay, closes the intro and asserts the objective advanced via `dialogue-complete`, then ticks the walking simulation and seats the driver |
| `builder-api` | Calls the production `/builder-api` health/create/step/get/list and asserts the plan persisted in R2 |

Assets are served from the site's R2 bucket by the Worker (see the deployment
notes): Sites caps a deployment at 10 MiB total, so only the 4.6 MiB app shell is
uploaded and the 60.9 MB release package lives in R2 byte-for-byte.

## Production Builder API

`src/builder/production-api.js` is bundled into the Worker (`builder-api.mjs`,
64 KB) and mounted at `/builder-api`:

- `GET /builder-api/health` — capabilities, storage, executor and an explicit
  note that workspace execution is local-only.
- `GET|POST /builder-api/projects` — list and create; creation runs the real
  `buildPlan()` and `createQueue()` from `src/builder/`, producing a 17-stage
  queue.
- `GET /builder-api/projects/:id` — plan and queue.
- `POST /builder-api/projects/:id/step` and `/run` — advance deterministic
  planning stages; execution stages return `blocked` with the reason.

Projects are stored in R2 (`builder/projects/<id>.json`, `builder/index.json`).
Unreadable records are skipped by the list instead of breaking it. The
preview and export URLs advertised by a project summary return an explicit
`501` (they need workspace files), so no advertised route is a hidden 404.

What is **not** implemented in production, by design: `npm test`, `npm run
build`, browser checks, packaging and git commits. A Worker has no filesystem or
child processes; claiming otherwise would be a lie. The local executor remains
`builder-server.mjs`.

## Findings from the first full run

- The renderer crash on `/` was fontconfig, not Playwright or WebGL.
- `debugStartMission()` sets `hud.dialogueOpen` without any dialogue UI, which
  blocks the simulation loop indefinitely. Suite vehicle tests therefore start
  from free roam and close the real gate conversation instead of using that hook.
- The mobile CAM touch button is hidden on foot and only shown in a vehicle; the
  mobile test taps ACT/BRAKE and records CAM visibility instead of failing.
- `Session` must be kept in sync with the app's debug API; the exposed
  `__TGG_WORLD__.session` is a snapshot, so a new `startGame()` creates a new
  session object.

## Reproduce

```bash
node tools/tgg-browser/bootstrap.mjs --check   # browser, libraries, fonts, text render
node tools/tgg-browser/run.mjs --label production-verification
```

The 2026-12-01 run passed **8/8 tasks and 31/31 steps** in 258.8 s, with the
route and Builder steps asserting page content and live API responses rather
than only recording a navigation.
