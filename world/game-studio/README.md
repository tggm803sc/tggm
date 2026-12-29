# TGG Game Production & Concept Designer Supervisors

**Version:** 0.1.0 MVP · local-first · adapters pending.

Two coordinated supervisors for the full game-development lifecycle. The Production Supervisor coordinates scope, phases, departments, backlog, milestone gates and release readiness. The Concept Designer Supervisor builds original design briefs and level/mission blueprints, then exports structured prompts for a real connected TGG Model Cloud route.

## Lifecycle
1. Vision & feasibility
2. Pre-production
3. Vertical slice
4. Full production
5. Alpha / content complete
6. Beta / release candidate
7. Certification & launch
8. Live operations & growth

## 24 departments
Executive production; game direction; game design and systems; level and mission design; narrative; world building and environment art; character and creature art; vehicles and props; UI/UX and accessibility; concept art; technical art; animation and mocap; VFX and destruction; audio and music; gameplay engineering; engine/rendering engineering; AI/NPC simulation; online/backend/security; build/release/DevOps; QA; localization; legal/rights/compliance; marketing/community/publishing; player support/live operations.

## Supervisor workspaces
- Project profile with production scale, engine, platforms, genre, rating and a planned budget.\n- Scale-based budget allocation baseline with contingency and post-launch reserves; this is planning guidance, not a finance quote.\n- Risk register with category, probability, impact, owner, mitigation and status.
- Eight-stage lifecycle map with deliverables and attestation checkboxes.
- Cross-department task backlog with phase, owner, priority and status.
- Concept brief builder for districts, levels, characters, vehicles, props, creatures, gameplay systems, UI, environments, VFX and audio identity.
- Structured concept prompt package; this prepares prompts only and does not claim connected AI generation.
- Level / mission blueprint with player goal, location, beat flow and success/failure validation.
- Release checklist covering playable critical path, saves, PC/Android performance, QA, security/privacy, accessibility, localization, rights, platform certification, operations and approvals.
- JSON production pack export.

## Existing TGG systems and boundaries
This suite coordinates existing TGG World and Creative Universe systems; it does not replace the playable game, Game Studio, Gameplay Forge, Animators Supervisor, VFX Supervisor, or canonical assets. Unreal and browser/Three.js remain distinct runtime targets. It does not write gameplay code, alter saves, change source assets, connect TGG FLOW, generate AI assets, certify platforms or clear IP rights. Local storage is device/browser-specific, not team collaboration.

## Run and test
Open `index.html` from the Vite-served world app at `/game-studio/index.html`. Run:
```sh
node --test game-studio/test/*.test.mjs
npm run build
```

### Local candidate review board

The existing AI Director & Build Desk now includes one private candidate comparison screen. Public GitHub checks still report only the latest exact passing draft build and unexpired artifact, not verified gameplay or live monitor state. Record the exact current SHA from an observed build receipt; unknown current stays unknown. The candidate's full SHA and evidence source remain visible.

To offer a playable private link, open Game Studio from the same existing built disposable Family House QA package (loopback only), and explicitly select that package's existing BUILD.json. The review board compares the selected exact SHA against its actual compiled clean checkout identity and dedicated compiled family-house QA save namespace. After explicit file selection, it reads only a bounded static same-origin /world.html response as inert text and matches the two QA-build identity markers emitted by Vite. The only eligible launch is that fixed same-origin /world.html. No URL entry, guessed port, arbitrary preview link, iframe, automatic gameplay execution or background probe. Standard, dirty, mismatched, remote and unsupported packages hold the link; contradictory public draft check evidence also holds. Matching package metadata is identity evidence, not actual device gameplay or save-sentinel proof.

Locally select before/after PNG/JPEG/WebP evidence for the exact comparison, record concise changes, observable gameplay/visual/performance/save checks and feedback. Pass/Fail without evidence is held; the board does not attest a test merely by viewing it. Save or download metadata only, isolated to a dedicated local browser storage key. Private image bytes, filenames and playable origin are never stored or uploaded; page exit/revision change clears in-memory imagery. No merge, publish, release or game-save actions.

### Automatic review timeline (read-only)

The candidate review board has a separate live receipt timeline. Existing production backlog rows are team-entered work records, never automatic test passes. Watching a selected official public draft polls only exact GitHub workflow receipts for its latest head (bounded public rate budget); queued/running/passed/failed states are the actual API state, not inferred progress. A moved draft, conflicting preview check or expired evidence cannot silently switch the playable candidate. New exact results update the timeline while your active comparison, notes, screenshots and scroll stay pinned; explicit Review latest archives prior metadata locally before changing the comparison. No game page reload or editor duplication. Pause updates pauses receipt polling, not gameplay.

For private/offline walkthroughs, explicitly select the worker's bounded `tgg.game-studio.review-feed.v1` JSON: `{schema,sha,pr?,updatedAt,items:[{id,kind,title,state,evidence,proof}]}`. Kinds are work/build/test/walkthrough; states queued/running/passed/failed/blocked/unverified. Proof is null except for a reported walkthrough `{renderedFrames,saveIsolation,route}`. A passed walkthrough without a positive rendered-frame count, confirmed save isolation, actual route and evidence is shown unverified. These are selected exact-source metadata, not authenticated remote or live-monitor attestation. Where the browser supports it, the explicitly selected file handle is read-only and refreshed every two seconds, without browsing directories or following paths/links. Otherwise use Load receipt once. Invalid/older/conflicting reports are held. The board never auto-launches a walkthrough or changes Build/Buy.

The equal-width local Reference and QA Game panels stack on small displays. The supplied official YouTube link opens separately on user click; no embedded player, asset copying, downloading, automatic playback or external request. Use split screen alongside the fixed verified private QA candidate. Fullscreen review affects only this board, not the actual game. Named game camera/editor controls remain in the actual game, not fabricated here.


### Opt-in sealed package receipt watch

An isolated QA package may explicitly pin a local manifest digest with
node scripts/slice5-localhost.mjs --solo <port> --review-receipts=<sha256>.
Default solo and coop serve no receipt API. The closed manifest is
evidence/review-receipts-manifest.json beside the approved package BUILD.json,
outside the served dist. It declares schema
tgg.game-studio.sealed-receipts-manifest.v1, sourcePR, packageCommit,
runtimeBuiltFrom, packageSha256 (recorded archive digest), buildSha256,
buildBytes and exactly two receipt entries {id,sha,sha256,bytes}. The only
accepted IDs are upper and lower and they resolve to fixed filenames
upper-partial-review-feed.json and lower-verified-review-feed.json.
No manifest path, URL, query, file locator, directory listing or arbitrary
name is used. The server verifies the pinned manifest, exact BUILD.json
digest/byte length and disposable QA identity, exact receipt bytes/digests
and v1 receipt SHA/PR. No symlinks or unverified receipt substitution.
The recorded archive digest is metadata, not a new archive hash operation.

Click **Watch sealed package receipts** in the existing review board.
The fixed same-origin GET requires the explicit watch header, omits cookies
and auth, checks digest again in the browser, and runs at 60-second intervals.
Pause/stop and unavailable/tamper states retain last validated evidence as
stale; a different manifest does not silently take over. To review different
sealed package metadata, prepare an explicitly new opt-in package/manifest;
the independently selected local receipt-file watch still supports a worker
updating that exact selected file. Upper/lower exact receipts stay distinct;
no aggregate continuous-route pass, no game navigation/reload, no switch of
active comparison, private feedback or screenshot. No live game monitor,
arbitrary file reads, desktop control, release or production change.
