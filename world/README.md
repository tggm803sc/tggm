# TGG Creative Universe

> This application lives at `world/` in the TGG repository and is the official playable TGG World browser game. The commands below run from `world/`; from the repository root use `npm --prefix world ci`, `npm --prefix world test` and `npm --prefix world run build`.

One browser-native studio for **3D creation, scanning, character design, rigging, animation, motion capture, VFX, filmmaking, games and asset management** — built on Three.js, with a local-first AI registry and optional TGG-controlled inference.

Everything runs on the device: photos are never uploaded for scanning, mocap is processed locally, projects autosave to the browser, and no API key is required. The TGG Local Director and an OpenAI-compatible local endpoint are the default inference routes. External providers stay disabled unless an administrator enables a real server-side route, and this build never asks for a key.

![The studio running the Nova demo](docs/screenshot.png)

---

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # production bundle in dist/
npm run preview      # serve the production build at http://localhost:3000
npm test             # 1,545 regression checks across the studios, Forge, Engineering contracts and Pulse, agency, registry, consent, identity library, TGG World and TGG Server
```

Requirements: a modern browser with WebGL 2. Camera, microphone and WebM recording support vary by browser. No backend is required.

## TGG Server (first-party hosting)

`server/` is the first milestone of TGG's own hosting layer: a local HTTP runtime, content-addressed asset storage, immutable deployments with rollback, an authenticated management API and a responsive control panel. It hosts static and Three.js applications and keeps large assets outside the application bundle. TGG World — Living City is imported with 65 code files (4.88 MB) and 80 assets (60.9 MB) stored separately.

```bash
npm run server          # loopback only: http://127.0.0.1:8787/admin
npm run server:token    # print or create the admin token
npm run server:living-city -- --dist dist
node server/cli.mjs deploy-zip <app-id> <archive.zip>
node server/cli.mjs retention <app-id> --keep 5          # preview cleanup
node server/cli.mjs retention <app-id> --keep 5 --apply  # execute cleanup
# optional strict control/app origins:
node server/cli.mjs serve --control-host panel.example.com --app-host apps.example.com
```

The full game has been loaded in a real browser through the server: WebGL 2, the 13 MB canonical avatar and 1.75 MB HDR came from TGG Storage while the deployment contained no heavy files, and PC (1280×720) and phone (412×915) layouts rendered. The management API is Bearer-only; no ambient cookie can be borrowed by a hosted app.

The server has no npm dependencies of its own and does not claim unlimited capacity or public reachability. See [docs/tgg-server/README.md](docs/tgg-server/README.md), [INSTALL.md](docs/tgg-server/INSTALL.md) and [API.md](docs/tgg-server/API.md).

`npm test` runs the Node regression suite for save/load, undo/redo, real GLB file round-trips, material texture persistence, render profiles, shared hub/studio wiring and the Forge ledger, gameplay and validation modules; it needs no browser or WebGL.

---

## The creative workspaces

| Mode | What it does |
| --- | --- |
| **Universe** | Production hub and shared pipeline. Live project assets and saved library assets in one searchable catalog, with direct launches into every studio. |
| **Create** | 12 parametric primitives, 21 props, modifiers (tessellate, simplify, relax, displace, mirror, spherify, twist, flatten), sculpt brushes, 22 material presets, six PBR texture slots, validated GLB/glTF/OBJ import and export, a 3D Asset Studio for catalog/validation/library work, a scene builder with groups, collections and starter templates, editable terrain with sculpt/layer tools, user lights, multiple perspective/orthographic cameras, environments and Auto/High/Balanced/Mobile render profiles. |
| **Character** | Procedural humanoid with a 19-bone skinned rig, proportional body controls, face morphs, four mouth blendshapes, brow/blink controls, wardrobe colours, five hair styles, expressions and one-click generated performances. Characters are stored as parameters + pose, so files stay small and editable. |
| **Scan** | Face fitting from a portrait, full-body turntable silhouette capture, object photogrammetry-style carving, and environment capture from photos or a panorama. The solver intersects silhouettes into a voxel volume, extracts a surface with surface nets and samples vertex colours from the photos. |
| **Animate** | Keyframe timeline with transform, bone-quaternion and expression tracks. Generate eight procedural clips, key poses, drag/scrub time, loop and adjust speed. |
| **VFX** | Nine particle systems, six animated surface shaders, ten environment presets, live light/fog/exposure controls and bloom tuning. |
| **Film** | AI/local storyboard generation, shot list, per-shot camera A→B moves, clip selection, transitions, full-film playback with letterboxing, PNG stills, WebM shot and film recording. |
| **Game** | Third-person Play mode (WASD/arrows, Shift, Space, orbit drag), collectible tagging and rings, score HUD, touch joystick, and a standalone-HTML game export with the scene baked to GLB. |
| **Game Production Supervisor** | Dedicated game lifecycle, 24 departments, milestone gates, production backlog, budgets, risk register, QA/release gates and production-pack export. |
| **Game Concept Designer Supervisor** | Original world, character, environment, vehicle, prop, system, UI, VFX and audio briefs plus level/mission blueprints and structured concept prompts. |
| **Library** | IndexedDB asset library for characters, objects, clips, films, games and recorded renders. Thumbnails, search, insert and delete. |
| **3D Forge** | A separate `forge.html` workspace for local procedural characters/props, GLB/glTF import, real inspection, geometry/rig validation, IndexedDB storage and a validated GLB or embedded glTF export. It is not an AI generator. |
| **Gameplay Forge** | The connected browser-game stage: attach a validated asset to a patrol or prop-collect scenario, run a deterministic headless playtest, watch the live Three.js runtime, commit/roll back the scenario and download the game manifest. |
| **AI** | Chat-style director. The built-in local planner works with no key; a local OpenAI-compatible endpoint can be selected for real local inference. External providers are disabled by default. The Model Library shows catalog status, routing and usage. |

The viewport is shared across every mode, so work never leaves the universe.

## Privacy: Revisit Consent

A persistent **Revisit Consent** button sits above the footer in every studio mode. It reopens the privacy panel even after a choice has been saved. The panel provides **Accept all**, **Reject optional**, **Customize preferences**, **Save my choices** and **Close**, with six independent categories: strictly necessary, analytics, personalisation, functional features, AI processing and marketing.

Strictly necessary storage is always on where the service needs it; every optional category starts off. Choices are versioned with a timestamp and a source application, and withdrawal updates the record and switches off the associated legacy analytics gate. Records are local to this device in this browser-only build; there is no server database or admin-wide report, and no legal-compliance certification is claimed. Use **Settings → Privacy & consent → Consent audit** to inspect or export this device's records.

The panel works without any AI provider, network request or API key.

---

## AI: local first, no API key required

Open **Settings** (gear icon) → **AI providers**, or **Settings → Model library**.

- **TGG Local Director** — no key, no network, always available. It is a deterministic intent planner, not a claimed language model.
- **Local / TGG-controlled endpoint** — an OpenAI-compatible server such as `http://127.0.0.1:11434/v1`. TGG discovers `/models` and calls `/chat/completions` **without an Authorization header**. Plain HTTP is accepted only on loopback; remote endpoints must use HTTPS. Nothing is downloaded or started by the page.
- **Kimi K3** — registered in the TGG Model Registry with Moonshot AI as provider, Fireworks AI as serving provider, the standard/fast/US-only paths, ~1.04M context, text and image input, function calling, and unverified pricing. It remains **planned and not connected**: no weights, credentials or paid calls are present. A model of this class cannot run on ordinary hardware.
- **Local alternatives** — Qwen2.5 7B Instruct, Llama 3.2 3B Instruct and Phi-3.5 Mini Instruct are catalog entries only. Their weights are not bundled or downloaded; install them in a compatible runtime first.

The registry stores routing and enable/disable preferences only, never a credential. External providers are disabled by default; local models remain available with every external provider disconnected. The Model Library shows source, actual status, hardware requirements, credential requirement, cost mode and real provider-reported usage. Usage history stores token counts, never prompts or responses.

---

## TGG Engineering Phase A contracts (2026-11-27)

The first Engineering layer is **contracts only**, isolated under `src/engineering/` and imported only by tests. It defines the versioned `tgg-engineering-project`, `tgg-engineering-event` and `tgg-engineering-audit` formats; a durable event log with idempotency, filtering and replay; a SHA-256 audit chain; explicit viewer/operator/reviewer/admin permissions with default deny; and read-only adapter interfaces for Forge, Creative Universe, repository metadata and test/build results.

A real Forge store project maps through the Forge adapter into the Engineering registry without changing its native record. Adapter health reports connected only after a real read. The local owner is explicitly unauthenticated, and hash chaining is described as local tamper detection, not proof of identity or remote immutability.

No existing Engineering navigation was changed in Phase A. See `docs/engineering/TGG-ENGINEERING-PHASE-A-CONTRACTS-2026-11-27.md`.

## TGG Engineering Phase B — control plane and Pulse foundation (2026-11-28)

A new direct page, `engineering.html`, adds the first local control plane and Pulse activity surface. It does not modify existing pages or add a navigation link to them. The page reads the real local `tgg-forge-v1` workspace through a read-only projection, maps each Forge project into the shared Engineering registry, turns project-scoped Forge audit rows into versioned Pulse events, persists those events separately under `tgg-engineering-events:v1`, and records imports in the hash-chained `tgg-engineering-audit:v1` log.

The control plane shows adapter health from actual reads, the shared project registry with native IDs and revisions, audit verification, the local owner's explicit unauthenticated admin role, and unavailable Sentinel/Quality/repository/CI adapter slots. Pulse shows project filters, an activity trend, signal mix, an evidence stream and an inspector with source event IDs, adapter provenance and payloads. Global account/billing audit rows are skipped rather than attached to a guessed project.

This phase is activity intelligence, not threat detection. There are no runtime process/network sensors, AI proxy, anomaly engine, incident claims or response actions. Existing Forge and Creative Universe pages remain untouched. After review hardening and Pulse audit recovery, focused Engineering tests are **35 pass / 0 fail**; the full suite is **1102 pass / 0 fail**; `npm run build` completed in **5.32 s**. See `docs/engineering/TGG-ENGINEERING-PHASE-B-PULSE-2026-11-28.md` and the [Phase B review note](docs/engineering/TGG-ENGINEERING-PHASE-B-REVIEW-2026-11-28.md).

## TGG VenueOS foundation (2026-11-28)

`src/venueos/` is the first VenueOS increment: an additive Engineering product under the `engineering.venueos` namespace. It stores venues, spaces, programming windows, seat holds and bookings in one revisioned local document (`tgg-venueos:v1`), enforces capacity and same-space overlap rules, cascades event cancellation to active bookings, and rolls a mutation back in memory when the storage write fails. Every accepted change is written through the existing `venueos.*` event types and a single hash-chained Engineering audit record that carries the permission allow, while denials keep their own record and an authorised action that fails before its domain record writes one failure record; venues map into the shared project registry as `engineering-tgg-venueos-<slug>`.

It is a domain foundation, not a venue console: there is no page or navigation entry, no ticket sales, payments, external ticketing or hosted identity, and no Flow workflow was added — the completed Flow runtime and its audit-delivery gate are untouched at `885da33`. Focused tests are **16 pass / 0 fail**, the Engineering suite is **65 pass / 0 fail**, the full suite is **1148 pass / 0 fail**, and `npm run build` completed in **5.76 s**. See `docs/engineering/TGG-VENUEOS-FOUNDATION-2026-11-28.md` and the acceptance record `docs/acceptance/TGG-VENUEOS-FOUNDATION-2026-11-28.json`.

## TGG ProjectForge data foundation (2026-11-28)

`src/projectforge/` is the first ProjectForge increment: an additive Engineering product under `engineering.projectforge`. It stores projects, file version history and one generation receipt per version in a revisioned local document (`tgg-projectforge:v1`); rebuilds exactly one file at a time and reports its dependency impact without rewriting dependents; restores an earlier version as a new version; validates JSON strictly and scripts/CSS structurally; and exports portable JSON containing the real source files and an export hash.

Generation is honest by construction. The only working generator is the deterministic TGG template engine (`static-site`, `react-vite`), whose receipts record `generationMode: 'template'` with `model`, `provider` and `usage` all `null`. The model registry lists `tgg-local-endpoint` and `google-ai-studio` as **unavailable** with the reason, and requesting one fails with `model_unavailable` rather than falling back. There is no console or route, no AI code generation, no build/test execution and no ZIP export, and the Flow runtime is untouched. Focused tests are **15 pass / 0 fail** (31 with VenueOS), the Engineering suite is **65 pass / 0 fail**, the full suite is **1163 pass / 0 fail**, and `npm run build` completed in **6.86 s**. See `docs/engineering/TGG-PROJECTFORGE-FOUNDATION-2026-11-28.md` and the acceptance record `docs/acceptance/TGG-PROJECTFORGE-FOUNDATION-2026-11-28.json`.

## TGG World Character Identity 2.0 (first increment)

The player can now select a real body from `src/world/game/identity-library.js`, not just a single default:

- **Casual Man** — Grab3D, CC0 1.0, 54-joint rig, 244k triangles, authored walk/run and generated idle/talk/perform/sit.
- **Quaternius Male** — the CC0 modular male mesh, 62-joint CharacterArmature, hoodie or suit as a real file swap.
- **Quaternius Female** — the distinct CC0 female mesh, 62-joint CharacterArmature, tailored suit or punk outfit as a real file swap.
- **Studio 2026** — the editable procedural body. It is the identity with a face rig: continuous jaw, cheek, eye spacing/size, nose, mouth and hairline controls plus neutral/smile/frown/surprised/thinking/listening expression presets. The rig moves a jaw pivot, eyelids, gaze and brow pivots; it is not blendshape animation and there is no lip sync.

The two Quaternius entries are different meshes and proportions, not one mesh duplicated under two names. Every licensed file has licence, credit, source, byte length and SHA-256 pinned in code; the checksums are re-read from disk by `test/identity-library.test.js`. Choose an identity and outfit in Avatar Studio; the choice is saved as `identityId` and `castOutfit`, while `bodySource` remains compatible with pre-2.0 saves.

**Preserved:** old saves resolve to Casual Man without migration; `bodySource: 'procedural'` still selects Studio 2026; the procedural body is planted synchronously while any licensed asset streams in and remains if loading fails. The van path seats all identities: Casual Man and Studio 2026 use their generated poses, and the cast rig gets an explicit generated seated clip over its authored idle.

Honest limits: the licensed heads are fixed authored geometry with no facial bones or blendshapes; only Studio 2026 has the expression rig. The face rig is pivot-based, not a blendshape library. This increment does not add multiple saved identity slots, NPC identity assignment, or wardrobe layering beyond the authored outfit files. Mobile profiles still carry the full 244k-triangle Casual Man mesh; the cloud browser's software renderer is not a real-device benchmark.

**Evidence:** `/identity.html` renders the player asset at front, side and three-quarter angles. Browser captures from the real Avatar Studio and world are under `artifacts/2026/identity-*`.

## TGG World Vehicle Immersion 2.0

The cargo van is now a playable space rather than a body attached to a vehicle:

- **Camera system** — four modes: `chase` (left-shoulder, beside the cab so the cargo box does not hide the driver), `driver` (outside the driver window), `cockpit` (driver eye with first-person hands on the wheel), and `cinematic` (optional low front-quarter drift). Press `C` / `V`, or tap **CAM** on touch, to cycle. Camera changes blend, and the boom pulls in front of scene colliders. Entering resets the orbit yaw and pitch, so the cockpit always starts level through the windshield and chase returns to the authored cab-side boom instead of inheriting a street camera drag.
- **Driving animation** — an explicit procedural layer over the seated pose: both hands are solved onto grip points on the wheel rim every frame, the wheel and elbows answer steering, the accelerator and brake feet move, the head glances to the mirrors, and the body slides through the driver door on entry. The authored and Studio 2026 procedural rigs are both supported. A 6 cm seated forward lean keeps the wheel inside the rig's reach. Casual Man's authored hand chain is certified in the browser through a contact profile that targets the proximal middle-finger joint; contact stayed within 15 mm through idle, acceleration, both steering locks and braking, with the wrist correctly 15 cm behind the rim. The procedural fallback measured 1 mm. This is not an authored driving clip.
- **Interior** — dashboard gauges and screen, steering wheel, seats and headrests, pedals and gear lever, door cards and side glass, wing/rear-view mirrors, headlights and brake lights. The cockpit hides the player body to avoid eye-camera clipping and shows a first-person hand pair instead.

**Preserved:** vehicle handling, cargo, missions, saves, identity loading, the procedural fallback and the protected `67d5b37` vehicle-occupancy milestone. Chase is deliberately a side-biased shoulder camera: a centered rear camera sits inside the cargo silhouette and cannot show the driver. The driving layer is procedural, not a replacement authored animation set; cab door hinges remain static while the body slides in through the open side. See `docs/acceptance/TGG-WORLD-VEHICLE-2.0-2026-11-27.json` for the ten-step acceptance record `docs/acceptance/TGG-WORLD-VEHICLE-2.1-2026-11-27.json` for the orbit-reset, hand-fit and normal-controls drive record, and `docs/acceptance/TGG-WORLD-VEHICLE-2.2-2026-11-27.json` for the licensed Casual Man contact certification.

## TGG World Vehicle Immersion 2.3 (driving-state and cluster increment)

The driver now has reusable, blended states: entering, seated idle, starting, accelerating, cruising, braking, stopping, reversing, steering left/right, mirror checks and exiting. Each state changes the procedural body/limb emphasis; the existing two-bone hand reach is solved afterwards, so a state change cannot pull a hand off the rim. This is still a presentation layer over the generated seated pose, not authored driving clips.

The cockpit cluster is now live: analog speed and fuel gauges, a digital screen showing speed, **DRIVE** direction, engine and brake state, and brake/engine lamps. Speed and brake come from the simulation, engine state comes from whether the van is drivable, and fuel is the existing save value. No fuel, engine or gearbox system was invented. D/N/R is derived from actual motion and is not a selectable transmission; the animated lever is not a gear lever for a gearbox.

Leg reach now lands each ankle over its pedal, and the pedal meshes were mounted at the seated ankle landing points. Measured ankle-to-pedal-centre offsets are 9.2 cm left and 11.7 cm right, mostly ankle height above the pedal face; toe contact was not directly measured. Door exit now slides the seated body out for 0.38 s before detaching it instead of teleporting to the kerb.

The external camera fallback resolves the 2.2 wall pull-in: if the collision boom would be shorter than 1.55 m, the driver/chase camera uses the cockpit pose, hides the seated body, shows the cockpit hands and announces the move once. Cockpit framing, driver-side chase and orbit reset still pass their existing checks.

**Evidence:** `docs/acceptance/TGG-WORLD-VEHICLE-2.3-2026-11-27.json` records the browser states, cluster readings, hand and foot measurements, camera fallback, console/network result, test totals and limitations. Screenshots are under `artifacts/2026/vehicle2-3*` and `vehicle2-4*`.

**Honest limits:** no authored driving animation; no selectable gearbox; no new fuel system; the cockpit remains a stylized primitive interior with canvas instruments, not a photoreal or authored-texture interior; mirrors are not live reflections; the camera fallback is not a general wall-height solver; and there is no physical mobile-device acceptance. Touch accel/steer/brake/camera/exit use the existing joystick, BRAKE, CAM and ACT controls and are covered by headless integration tests only.

## TGG World Vehicle Immersion 2.4 (cockpit, toe contact and mobile pass)

The 2.3 increment was reviewed with fresh eyes and simplified first: unused camera stats, driving bone names, an unused chase pose and misleading debug timing fields were removed; animator telemetry was deduplicated; `resolveVehicleCamera` now returns one pose object; and the entire interior moved out of `meshes.js` into `src/world/game/van-cockpit.js`. A later close-out review removed the `debugVanParts`, `debugSetVanPartVisible` and `debugPick` hooks that had been added only to trace the grey dash surface, and replaced the toe reach sweep with an exact triangle solve.

The cockpit itself is rebuilt: a sculpted dash with printed canvas gauge faces, centre stack and vents, HVAC panel, detailed wheel and first-person hands, seats and seatbelts, door cards, headliner, visors, rear-view mirror, dome light, floor mats and pedals with exposed contact anchors. The cab footwell is now a real cut in the lower body, sealed from the street by a firewall, floor pan and kick panels. A shallow dash lip replaces the deep top pad that used to fill the lower cockpit view with a pale shelf, and the glass is clear enough to read the dash through it.

Leg contact is measured at the **toe**, not the ankle. The licensed Casual Man's `LeftToeBase`/`RightToeBase` joints are solved directly to the pedal-face contact anchors, so the ankle stays behind the pad. The reach is solved as a rigid triangle (hip-knee-toe) instead of a fixed-pass sweep, which closes the near-extension stall that left the right toe 12 mm short in the first 2.4 run. Measured gaps are now **0 mm on both toes while idle, accelerating and braking**; a blended entry pose reports no contact, and no bone is scaled. The toe tests assert a gap under 10 mm, the ankle behind the pedal, and the no-scaling rule, and a near-extension case covers the old stall.

**Mobile pass:** the existing touch controls were exercised in Chromium at a 390x844 CSS viewport with touch emulation (not a physical phone). A 46 px joystick drag moved the player 2.45 m; ACT entered the van; CAM cycled chase → driver → cockpit; the joystick drove at 16 km/h with the right toe at 7 mm; and holding BRAKE produced 0.99 brake, 0 km/h, the stopping state and 0 mm left-toe contact. The 844x390 landscape layout was re-measured after the fix: no overflow, no control outside the viewport, the minimap is `display: none`, and in the cockpit the CAM button sits clear of BRAKE and ACT. Fresh screenshots are `vehicle24-mobile-landscape-fixed.png`, `vehicle24-mobile-landscape-cockpit.png` and `vehicle24-mobile-portrait-fixed.png`. Portrait cockpit framing remains tight at the 72-degree FOV, so landscape is the usable driving orientation.

**Evidence:** `docs/acceptance/TGG-WORLD-VEHICLE-2.4-2026-11-27.json` records the cockpit architecture, toe measurements and thresholds, driving states, mobile touch trace and layout re-check, console/network result, 1020-test run, build and limitations. Final screenshots are under `artifacts/2026/vehicle24-*`.

**Honest limits:** no authored driving clips; the cockpit is still stylized primitives with canvas gauges; mirrors use a static environment cube; the mobile evidence is touch emulation, not hardware; the layout close-out was a viewport check rather than a new touch-event run; Android hardware remains uncertified; and portrait cockpit framing stays tight at 72 degrees. No fuel, gearbox or engine system was added.

## TGG World Vehicle Architecture 2.5 (shared configuration and performance sedan)

The van is no longer special-cased. `src/world/game/vehicle-config.js` owns every vehicle-specific number — dimensions, seats, driver lean, door entry/exit, collision radius, four camera poses, control tuning, instrument type and garage defaults. `src/world/game/vehicle-factory.js` builds and disposes a vehicle by id and stamps the same `userData` contract on both: driver seat, seats, paint, dashboard, controls, instruments, `updateInstruments`, cockpit hands, wheel grips, pedal contacts, lights, seat count and door count. The session reads that contract, so the driver state, hand IK, exact two-bone leg solve, instruments and cameras have no vehicle-name branches.

The cargo van was migrated without retuning: its driver seat, 1.45 m collision radius, entry/exit offsets, camera poses and all thirteen tuning values are the 2.4 numbers, and `VAN_SPEC` is built from the shared definition. `vehicle-camera.js` defaults to the van profile, so the existing five camera tests pass without editing their expectations.

The Meridian GT is a genuinely separate second vehicle: a 4.86 × 1.88 × 1.42 m four-door body on a 3.05 m wheelbase, with four door skins and shut lines, an open cabin, glass, a painted roof and rails, wheel arches and dark wells, 19-inch wheels, LED headlights and a full-width tail bar. Its cockpit is a separate module with a digital cluster, portrait centre screen, four sport seats and belts, aluminium pedals with named toe contacts, a leather wheel and grips, door cards, footwell, headliner and mirrors. The sedan subtree has 249 meshes on foot; the van has 164.

Calibration used the licensed Casual Man. In the cloud browser the sedan reached both rim grips with **0.000 m** hand gaps and put the toes **0.000 m left / 0.001 m right** from their contacts at idle; acceleration, steering, braking and reverse kept the same contacts. The van still measures **0.000 m on both toes while idle, accelerating and braking**. The first sedan build left the right toe 0.010 m short; moving the accelerator contact 6 mm up and 7 mm toward the driver closed it to 0.001 m without moving the pedal mesh or relaxing the existing 10 mm assertion.

`debugSetVehicleType(id)` swaps the single active mesh, forces a seated or exiting body onto the kerb first, disposes the old subtree, preserves the vehicle's position and heading, and adds or activates the garage row so fuel, condition, paint and the mileage callback address the right entry. Normal play still uses the van; there is no garage picker. The existing touch HUD drove the sedan at 27 km/h, steered, braked to 0 km/h with the brake lamp lit, reversed at 19 km/h and exited on foot. Headless tests cover both vehicles, the licensed and procedural bodies, switching while seated, repeated cleanup and the save row.

**Cabin close-out (same baseline):** the three sedan limitations were closed before 2.6. A shared `src/world/game/vehicle-doors.js` controller now drives real hinge groups: the front doors hinge at their leading edge, the rear doors at their trailing edge, and each door carries its exterior skin, glass, handle and a hinge-local interior card. The session picks the seat nearest the player from their vehicle-space position, opens that seat's door for entry, seats the body, closes the door, and reopens the matching door for exit on the kerb side; E/ACT works for all four sedan seats, and `debugEnterVehicle()` still defaults to the driver for the older tests. Passenger and rear bodies are parented to the vehicle, hidden from their cockpit cameras and blocked from driving. The cluster pod was raised above the wheel rim with a 0.30 × 0.14 m screen that reads at 15–30° from the cockpit eye, while the wheel stayed at y 0.92 and −0.3 tilt so the existing hand reach did not change.

The seat/leg fit replaced the root drop. The licensed sit pose kept the hips at standing height, so a whole-body drop cleared the roof but dragged the knees and feet through the floor. The sedan now moves the body root to −0.27 m, lowers the cushion 4 cm to 0.55 m, and reclines the pelvis and spine under the roof without scaling a bone or touching the original GLB. In the real Casual Man GLB the lowest pelvis vertex is **0.549–0.570 m** on the 0.55 m cushion, the highest vertex is **1.324–1.331 m** under the 1.365 m headliner, both knees are **0.758–0.838 m** above the floor, and every sole is **0.306–0.320 m** over the 0.305 m footwell pan. The driver's hand and toe contacts remain **0.000 m**; the passenger and rear hands rest on the lap and both feet reach their floor targets with **0.000 m** gaps. A real-GLB test parses the actual asset and measure the headliner, cushion, floor pan, knees, toes and pelvis in all four seats, not a proxy body.

**Evidence:** `docs/acceptance/TGG-WORLD-VEHICLE-2.5-2026-11-27.json` records the shared contract, both vehicle definitions, the calibrated contact measurements, the switch trace, the original 1027-test run, the cabin close-out and the 1031-test seat/roofline run (0 fail), the 4.96 s build and the remaining limits. Screenshots are under `artifacts/2026/vehicle25-*`, including day and dusk sedan exterior views, the open driver door, the readable cluster, the rear-seat view, the fitted seat and legs, a driving chase view and the van at night.

**Honest limits:** the sedan interior is stylized primitives with canvas screens; the cluster is raised above the rim but remains a procedural display, and mirrors use a static environment cube. All four seats are enterable, but only the driver drives; passenger and rear seats are entry/exit and camera positions. The sedan doors are procedural hinged groups while the van's cab hinges remain static. The rear cockpit eye is a lean-in presentation pose, not a neck animation, and the front seatbacks still fill much of a square-seated rear view. The seat fit lowers the cushion 4 cm but does not re-author the seatback or headrest; the rear pelvis sits 1 mm into the soft cushion, and passenger hands rest on the lap rather than a belt-specific pose. The procedural fallback keeps the earlier root drop and is outside the licensed seat measurement. Switching is still a QA hook, not a garage UI, and there is no sedan-specific mission or cargo content. The measurements come from Chromium in the cloud with the existing touch HUD state, not a physical phone, and the cloud frame rate is not a hardware performance claim. The sedan's worst toe gap is 0.001 m; the van remains at 0.000 m.

## TGG 3D Forge and TGG Gameplay Forge (connected local pipeline)

`forge.html` is the additive production entry for the two new Forge departments. It does not replace the existing nine workspaces, TGG World or the 2.5 vehicle work. The Universe hub exposes **TGG 3D Forge** and **TGG Gameplay Forge** cards (the cards open a named Forge tab), and the Forge sidebar links to the existing Character Studio, MotionForge, VFX Supervisor, World Builder, Destruction Lab, Sound FX and the parent Universe.

The shared project registry, asset library, job queue, append-only credit ledger, project memory and audit trail live in `src/forge/store.js`; asset bytes live in IndexedDB (`tgg-forge-assets-v1`) and metadata in `localStorage` (`tgg-forge-v1`). A project and its assets are a local owner workspace, not a hosted account.

### What is real and local

- **Create.** **TGG Local Procedural** is a rule-based mesh, material and node-rig builder — explicitly **not an AI model**. It makes a Courier Mech character, Relay Beacon prop and Cargo Crate prop from a prompt/seed. The Courier in the acceptance run measured **21 meshes, 504 vertices, 252 triangles, 3 materials, one 256×256 panel texture, 17 node-hierarchy joints and two clips** (Idle 2.00 s / 5 tracks, Walk 1.00 s / 8 tracks; 0.82 × 2.08 × 0.4925 m). It is a **node rig**, not a skinned mesh; skin weights and facial rigs are not generated.
- **Process.** Local **Image Relief** (2 credits) turns a supplied image into a displaced textured mesh; it is not AI multi-view reconstruction. GLB and self-contained glTF can be imported and inspected; external buffers/images are rejected rather than silently fetched. The Edit tab exposes supported scale, material and weld/optimise controls; automatic retopology is not implemented.
- **Validate.** The inspector reports geometry, UVs, material/PBR slots, texture dimensions, clips, joints and mesh names. `validate.js` checks the GLB container and glTF document structurally (asset version, meshes, buffers, image references) — it is **not a full Khronos conformance validator**.
- **Export.** `exporter.js` serializes with Three.js `GLTFExporter`, then **reopens the bytes with `GLTFLoader` and measures the scene again** before offering the download. GLB binary and glTF JSON with embedded images are available. FBX is not available.
- **Gameplay.** A validated asset is attached to a project scenario (NPC patrol or prop collect), with speed, time budget, arena and route. The deterministic fixed-step test records rig, animation, route, bounds, time and motion checks; the live Three.js runtime uses the same scenario and asset metadata. A project version is committed with a playtest and can be rolled back. The game manifest records asset id/format/hash/licence/provenance, dependencies, scenario and the recorded playtest; Unreal, Unity and the licensed TGG World runtime are **not connected or verified import targets**.
- **Library and provenance.** Assets retain source/model/prompt, generation date, owner, format, dimensions, polygon counts, textures, clips, licence, commercial-use status, hash and revision. The generated-output licence is project use; this is not a blanket commercial licence over third-party assets.

### Verified acceptance (2026-11-27)

The browser run created **Courier Mech 27** from “Courier mech for a night-market patrol” at seed 27 for **3 credits**, previewed it in the real Three.js viewport, exported and reopened a **59,420-byte GLB** (`sha256:719725df…f2bf3`; stored revision 1 is 57,872 bytes, `sha256:f28c561b…8d932`), and opened it in Gameplay Forge. The **NPC patrol** playtest passed **8/8 checks**: 3/3 waypoints in **4.65 s** of a 12 s budget, **8.35 m** travelled, maximum **4.03 m** from origin inside the 6 × 6 m arena; version 1 was committed. The downloaded game manifest is 6,473 bytes and records the asset hash, licence, dependency and playtest. Screenshots are under `artifacts/2026/tgg-forge-*`; the full record is `docs/acceptance/TGG-3D-FORGE-2026-11-27.json`.

The same run exercised the sandbox ledger (no money): 200 Free credits → 197 after the 3-credit generation → **697** after a confirmed 500-credit sandbox pack → the replayed webhook was ignored (one idempotency key, no second grant) → **4,297** after the Studio sandbox started (+3,600) → cancellation set to period end → an injected failed generation held and released 3 credits with **no change** → a succeeded generation was refunded 3 credits → **4,297**, ledger `balanced`. The focused suite is **24 pass / 0 fail**; the full suite is **1055 pass / 0 fail**; `npm run build` completed in **5.87 s**. The mobile layout was checked at **390 × 844** in Chromium (`scrollWidth 375`, no horizontal overflow after a `min-width: 0` panel fix); this is emulation, not a physical Android device.

### Review and live-edit acceptance (2026-11-27, pre-determinism baseline)

The Forge core was reviewed and simplified in **09326d9** before this run. Repeated store lookups and deep clones became helpers; user imports and the CC0 sample share one save path; viewport mounting and inspector tabs use single dispatchers; and the deterministic test and live preview share `moveToward`. Two defects were fixed: a validated revision could be rejected at the 50-asset cap because the asset-count check also ran during an update, and a passing playtest could leave the scenario marked UNCOMMITTED because the raw scenario was committed instead of the staged one. The focused suite is **25 pass / 0 fail**, the full suite is **1056 pass / 0 fail**, and `npm run build` completed in **6.55 s**.

The live-edit run generated **Courier Mech 27** again for 3 credits, then set uniform scale **1.15**, roughness **0.32** and metalness **0.62** in the real Three.js scene. **Validate & save revision** re-exported the edited scene, reopened the GLB and stored **revision 2 at 59,276 bytes**, `sha256:1fa1616c…9c8637` (revision 1: 57,872 bytes, `sha256:16556bf4…ff71d`). The downloaded GLB revalidated as GLB v2 with 21 meshes, 40 nodes, 3 materials, 1 image, **0 skins**, Idle/Walk animations and no issues. Gameplay Forge loaded revision 2 and the NPC patrol passed **8/8 twice** with identical results: 3/3 waypoints, **4.65 s**, **8.35 m**, 279 frames, final position (-2.2, -3.4), maximum **4.03 m** inside the 6 × 6 m arena; versions 1 and 2 were committed. The balance stayed **197** (grant 200, generation hold/capture 3, playtest 0) and the ledger stayed balanced. The full record is `docs/acceptance/TGG-FORGE-LIVE-EDIT-2026-11-27.json`; screenshots and the downloaded revision are `artifacts/2026/tgg-forge-live-edit-*`. These bytes are retained as the pre-determinism baseline; the later integrity run below supersedes them.

### Export determinism and missing-byte recovery (2026-11-27)

The integrity pass in **354d443** closes the two gaps exposed by that acceptance. Export now captures the loaded bind/rest pose as plain JSON, clones the scene (including a SkeletonUtils clone for skinned assets), applies the captured pose, and exports the clone; the live Three.js scene and mixer are untouched. A uniform root scale edit is preserved. The exporter also unwraps GLTFLoader's single-root `AuxScene` wrapper and strips duplicate `userData.name` / `userData.clips` metadata so reopening does not add nodes or embed random clip UUIDs.

The final Courier run stored revision 1 at **54,072 bytes**, `sha256:bf88e21f…efaa0`, and revision 2 at **53,936 bytes**, `sha256:a3928a0d…25853` (scale **1.15**, roughness **0.32**, metalness **0.62**; dimensions **0.943 × 2.392 × 0.5664 m**). Two exports at different animation frames were byte-identical, and reopening revision 2 then exporting twice reproduced the **same stored hash** both times. The independently validated GLB has 21 meshes, **39 nodes**, 3 materials, 1 image, **0 skins**, Idle/Walk clips, no duplicate extras and no validator issues. The NPC patrol passed **8/8 twice** with identical checks and metrics (3/3 waypoints, **4.65 s**, **8.35 m**, 279 frames, maximum **4.03 m**).

Missing-byte reconciliation runs before the first render. It checks each metadata record against IndexedDB, rebuilds local procedural assets from their stored `seed` and `templateId`, and flags unrecoverable imports individually instead of forcing a workspace reset. The acceptance deleted the IndexedDB key for **Relay Beacon 31** (70,632 bytes, `sha256:7c142ac6…39fac`), reloaded, and the boot pass rebuilt it to the **same hash and revision 1**, recorded `recovered` in its history, reopened it, and re-exported the same hash. The workspace finished with **2 assets**, **194 credits** (two 3-credit generations and two 0-credit playtests), **2 project versions**, and a balanced ledger. The focused suite is **32 pass / 0 fail**, the full suite is **1063 pass / 0 fail**, and `npm run build` completed in **5.69 s**. A regression now loads the real 13 MB CC0 Casual Man GLB, verifies its one `SkinnedMesh`, **54-bone skeleton** and weighted vertices, exports at two different live animation times, then reopens and re-exports the GLB to the **same hash** with the skin intact. Export-only weight canonicalization prevents GLTFLoader's load-time renormalization from drifting the bytes. The full record is `docs/acceptance/TGG-FORGE-INTEGRITY-2026-11-27.json`; evidence is under `artifacts/2026/tgg-forge-integrity-*`.

### Playtest status and Project handoff (2026-11-27, `b9f1b30` baseline)

Gameplay Forge now resolves stored playtest status through one canonical accessor, `playtestStatus` in `gameplay.js`. Current records use `playtest.result.status`; older flat records with a top-level `status`, `checks` and `metrics` are read in place and are never rewritten. The manifest, runtime verification, result panel and Project handoff badge all use that contract. A pass reads **BROWSER VERIFIED** and **TGG Browser Runtime**; fail, incomplete and missing records read **PLAYTEST FAILED**, **PLAYTEST INCOMPLETE** and **NO PLAYTEST** respectively.

Regression coverage includes passing, failed, incomplete, missing and legacy records, manifest generation and the handoff labels. Focused Forge tests are **36 pass / 0 fail** (including the real CC0 Casual Man skinned-rig export), the full suite is **1067 pass / 0 fail**, and the production build completed in **5.24 s**. Browser acceptance on `b9f1b30` confirmed the passing and failing handoff states. The full record is `docs/acceptance/TGG-FORGE-PLAYTEST-HANDOFF-2026-11-27.json`; screenshots are `artifacts/2026/tgg-forge-handoff-pass-current-5d8c55d.png` and `artifacts/2026/tgg-forge-handoff-fail-b9f1b30.png`.

### Draft plans and sandbox billing

These are proposed launch prices stored in `src/forge/catalog.js`, editable from the local admin console. **No provider is configured, no checkout exists and no money moves.**

| Plan | Proposed price | Monthly credits | Saved assets |
| --- | --- | --- | --- |
| TGG Free | $0 | 200 | 50 |
| TGG Creator | $12/month | 1,200 | 200 |
| TGG Studio | $29/month | 3,600 | 500 |
| TGG Enterprise | Custom | usage-based | custom |

| Credit pack | Proposed price |
| --- | --- |
| 500 credits | $5 |
| 1,200 credits | $10 |
| 3,000 credits | $22 |
| 8,000 credits | $50 |

The ledger implements monthly allocation guarded by the open period, job holds/captures/releases, retry without a second charge, cancellation of a queued job, one-time refunds, plan changes, cancellation at period end, entitlements, storage/concurrency limits, idempotent sandbox webhooks, price configuration and a tamper check. Stripe and PayPal are explicitly **not configured**; the sandbox is a local test surface, not a production payment system.

### Honest limits and unavailable surfaces

- **No external AI provider** is connected: text-to-3D AI, multi-view reconstruction, AI concept images, AI animation, AI texturing, video motion capture and automatic retopology are labelled unavailable in the model registry. The local procedural generator and image relief are real local tools, not AI models. **TGG MotionForge/Motion Studio** and **Scanner Studio** are separate existing surfaces; this Forge links to them but does not import their captures.
- **Auto-rigging** means the generated node hierarchy only. No imported-mesh auto-rig, skin-weight authoring or facial rig is implemented.
- **Unreal, Unity and TGG World** are not verified import targets. The game manifest is generated; it is not proof of an engine import. **FBX** is unavailable. There is no hosted HTTP API, sign-in, team permission system or multi-user sync; `window.TGGForge` is a **local JavaScript API** in the page.
- **No real payments or subscriptions** are active. Plan prices are draft; credits are not purchasable with money in this build; no invoices, tax or entitlement provider is connected. The local workspace is a single owner with no authentication; it is not a production billing or auth system.
- The Forge is **additive**: a repository audit found **no dedicated Gameplay Forge module** before this work, so this is its first implementation, not a replacement of an existing module. The existing TGG studios, licensed Casual Man GLB, TGG World and prior vehicle milestones are unchanged.
- The generated Courier is deliberately stylized and low-poly; the node rig is not a skinned production character. The browser/GLTFLoader validation is not a third-party viewer guarantee. The cloud browser is not a hardware performance benchmark; Android hardware is uncertified.
- Export uses a serialized rest-pose clone, so bounds and hashes are stable across animation frames and reopen/re-export. The live scene is not mutated. Single-root GLTFLoader wrappers are unwrapped and duplicate name/clip metadata is stripped; imported multi-root scenes are not normalized.
- Missing IndexedDB bytes are reconciled at boot. Local procedural assets with a stored seed and template are rebuilt deterministically; imported assets and records without a recipe are flagged `MISSING BYTES` and can be re-imported or removed individually. Imported bytes cannot be reconstructed from metadata alone.

## Scanning tips

1. Use even light and a plain background.
2. Keep the whole subject in frame.
3. For body/object scans, take 8–24 photos around the subject at the same height. You can also import a short orbit video; its decoded frames become the views.
4. Keep at least four usable views and avoid gaps over 120°; the studio refuses a reconstruction that cannot produce a validated mesh.
5. Face scans work best with a front-facing, neutral expression portrait.

All reconstruction runs in the browser: silhouette carving → mesh cleanup → polygon reduction → cylindrical texture atlas → validated GLB. Higher scan resolutions produce denser meshes and take longer. A scan can be saved to the shared catalog, re-imported as a GLB, or used as the basis of a rigged character while the raw scan stays a separate asset. Depth hardware is detected but is not simulated; without it, scans use ordinary RGB photos.

---

## Filmmaking and export

- **Storyboard** — choose 3–6 shots and generate boards with camera moves, or let the AI director plan the film.
- **Camera moves** — frame the viewport and press **Set A**, then **Set B**. Shots interpolate between them.
- **Play film** — letterboxed playback with captions and progress.
- **Record** — captures the live canvas with `MediaRecorder` to WebM (video only; record audio separately if needed).
- **Export** — top-bar Export offers GLB, OBJ, 2560×1440 PNG, the complete `.tggcu.json` project, a playable HTML game, plus import for GLB/glTF/OBJ/project files.

The Film workspace also saves renders to the Library and can send a DAW cue sheet to a host TGG system through the integration bridge.

---

## Controls

| Input | Action |
| --- | --- |
| `Q` `W` `E` `R` | Select / move / rotate / scale |
| `F` | Frame selection |
| `Space` | Play or pause the timeline |
| `Cmd/Ctrl + Z`, `Shift + Cmd/Ctrl + Z` | Undo / redo |
| `Cmd/Ctrl + S` | Save on this device |
| `0` | Open the Universe production hub |
| `1`–`9` | Jump to a workspace |
| `G`, `B` | Toggle grid, bloom |
| `Delete` | Delete selection |
| `Shift` + click | Multi-select |
| `Esc` | Exit play, direction or a studio overlay |
| Drag & drop | Import GLB/glTF/OBJ/project files |

Touch devices get a joystick and jump button in Play mode, larger controls, and slide-in docks.

### TGG World on a TV browser

Open the existing **TV mode** (`play.html`) or use `world.html?controls=tv` from the normal title screen and move focus into the page. A Samsung browser that reports both Smart TV and Tizen enables this mode automatically. Use the D-pad to move, accelerate/brake/reverse and steer, or step through menu actions with a highlighted focus ring. **OK** activates the focused menu action or the same location action as **E/ACT**; hold OK when the prompt comes with a hold bar. **Back/Return** goes back or pauses/resumes when the browser forwards the key. Text fields keep the browser’s usual editing behavior. Add `?controls=keyboard` to force the normal keyboard mode. For a local-only input check, append `&tvdiag=1` to `world.html?controls=tv` (or use `play.html?tvdiag=1`). The page shows only the direction and delivered down/up counts for the current load. It stores or sends nothing and cannot see events intercepted by TV firmware.

Tested with browser-emitted remote-equivalent keys in Chromium. This is not a native Tizen app or a claim of physical TV compatibility. Browser-owned Back, unsupported WebGL, and TV firmware restrictions cannot be changed by the page. See the [Samsung remote-control event reference](https://developer.samsung.com/smarttv/develop/guides/user-interaction/remote-control.html).


---

## Architecture

```
src/
  core/         state bus, scene/renderer, project model, persistence, demo
  create/       primitives, materials, mesh modifiers, sculpt brush
  character/    procedural humanoid, face parts, rig, IK
  anim/         keyframe timeline, procedural clips, MediaPipe mocap
  scan/         capture sessions, depth capability, silhouette solver, texture atlas, reconstruction, body/face fitting
  vfx/          environments, particles, shaders
  film/         storyboard, director, canvas recorder
  game/         play runtime, standalone exporter
  forge/        local 3D Forge + Gameplay Forge: catalog, ledger, store, IndexedDB bytes, procedural generator, validation, GLB export, deterministic gameplay, Three.js viewport
  assets/       import/export, GLB/glTF validation, IndexedDB library, shared Universe catalog
  ai/           local-first model registry, no-key endpoint adapter, providers, local planner, usage, scene ops, context
  integrations/ TGG bridge (manifest, postMessage, DAW cue sheet)
  agency/       1,107-agent production agency: departments, factories, teams, handoffs, clients, provider adapters, code scaffolds, HQ
  ui/           shell, viewport chrome, panels, modes, studios, hub/studio wiring plans, settings
docs/PHASES.md  delivery phases and module status
docs/TGG-AGENCY.md  agency organization, workflow, HQ and verification
```

- **Scene is the source of truth.** Projects serialize the Three.js world; characters serialize parameters and bone poses rather than baked meshes.
- **Undo is snapshot-based** (`app.hooks.snapshot`), with autosave to `localStorage` and a 24-step history.
- **Modular ops.** AI plans are arrays of scene operations (`addCharacter`, `addProp`, `addVfx`, `setEnvironment`, `planFilm`, `setupGame`, …) executed by `ai/ops.js`.
- **No framework.** Vanilla ES modules and a typed DOM helper keep the bundle self-contained.

---

## Integrations and limits

- **TGG systems** are reused through `integrations/tgg.js`: it reads a manifest at `/tgg-assets/manifest.json` (or `localStorage`), imports compatible assets, and posts cue sheets/assets to a host window. It never edits another project.
- **MediaPipe** pose/face models download from jsDelivr on first mocap use (~6 MB). Without network or camera access, procedural clips and rig controls still work.
- **Recording** is WebM and depends on `MediaRecorder`; Safari support varies. Audio is not captured.
- **WebGL memory** limits very dense scans; export a project file before experimenting with high resolutions.
- **Texture maps** are stored as data URLs in the project and library, so very large images inflate save size. Compress textures before importing them.
- **glTF import** accepts single-file `.glb` or embedded `.gltf`; external buffers and image files are rejected rather than silently dropped.
- **Asset validation** checks GLB/glTF structure (container, JSON, scenes, meshes, accessors, buffers and image references). It is not a full Khronos conformance validator, and it does not guarantee that a third-party viewer renders a file identically.
- **Render profiles** apply immediately to the live renderer; Auto chooses once at boot from viewport width and touch capability. Pick a profile manually after changing devices or window class.
- **AI providers** are local by default. A local OpenAI-compatible endpoint is called from the browser without a key; it must allow the studio origin. External provider routes are disabled and require an administrator-configured server adapter plus a saved AI-processing choice.

---

## Status

v0.1 — all existing workspaces are implemented and wired to the shared scene, with the connected 3D Forge and Gameplay Forge added as a separate `forge.html` entry. Creative Universe Phases 1–4 are verified; Phase 5 adds scene building, editable terrain, environment foundations, scene lighting, multiple cameras and complexity reporting. The 2026 local-first model registry and Revisit Consent are implemented without any API key or external provider dependency. See [docs/PHASES.md](docs/PHASES.md) for exact evidence and the camera/depth/character limitations that remain unverified. The 250-task expansion program is tracked in [docs/PROGRAM-250.md](docs/PROGRAM-250.md), [docs/LEDGER.md](docs/LEDGER.md) and [docs/CHECKPOINTS.md](docs/CHECKPOINTS.md); the host contract is [docs/INTEGRATION.md](docs/INTEGRATION.md).


## TGG Animators Supervisor

The animation department production-control workspace is available at `animators-supervisor/index.html` and is built as a separate Vite entry. It reuses the current TGG clip catalog and retarget-profile definitions as a clearly labelled snapshot; it does not replace the live timeline or Motion Capture studio. Shot approval is evidence-gated, and TGG FLOW / Unreal / live browser runtime adapters remain explicitly pending until their real interfaces are connected. Run its isolated domain tests with `node --test animators-supervisor/test/*.test.mjs`.


The Animators Supervisor now maps 12 animation specialist departments and 10 production workspaces. The dashboard and shot planner are active MVP surfaces; performance scrubbing, mocap review, facial/dialogue review and live runtime adapters remain explicitly planned.


## TGG Game Production & Concept Designer Supervisors

The dedicated production workspace is available at `game-studio/index.html` and is linked from the Creative Universe hub and Forge department map. It coordinates eight game-development phases (vision, pre-production, vertical slice, production, alpha, beta, certification/launch and live operations), 24 specialist departments, project profiles, task backlog, concept briefs, mission/level blueprints and release gates. The Concept Designer exports structured prompts for a future real TGG Model Cloud image/3D adapter; it does not claim to generate assets. The workspace is local-first and does not mutate TGG World gameplay, canonical assets or saves. Unreal and browser/Three.js remain separate runtime targets. Run isolated domain tests with `node --test game-studio/test/*.test.mjs`.


## TGG Film Production & Concept Designer Supervisors

The two film production workspaces are available at `film-studio/digital-production.html` and `film-studio/concept-designer.html`. The production supervisor coordinates the five-phase feature lifecycle, production planning, budgets, department roles, task gates and risk tracking. The Concept Designer manages visual-development briefs, continuity, storyboard/previs shot cards and evidence-gated approvals. The suite is local-first: TGG Model Cloud, TGG FLOW, image generation, shared storage, legal and finance adapters require real configured services and human approvals. See `film-studio/README.md` and `docs/TGG-FILM-STUDIO-MASTER-PLAYBOOK.md`. Run tests with `node --test film-studio/test/*.test.mjs`.


## TGG FLOW supervisor import plans

The Film Production, Film Concept Designer, Game Production and Game Concept Designer workspaces now include an offline `tgg.flow-import-plan.v1` in their exported production packages. Plans map unfinished work to pending human tasks, include deterministic idempotency keys, and preserve source-completed work as advisory metadata rather than marking FLOW tasks complete. No live push or browser-held FLOW credential is used. See `docs/TGG-SUPERVISOR-FLOW-IMPORT.md` for the import sequence and the authenticated-gateway requirement.
