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


### Optional private Workshop revision repository (Node 24)

`world/src/builder/private-workshop-store.mjs` is a private service module, not
an HTTP listener or default Builder dependency. It opens only with an explicit
private `.sqlite` location and two configured callbacks: a trusted host session
authorizer, and a live approval broker for opaque handles bound to that session.
Use a pre-provisioned non-shared local directory; verify ACLs on Windows.
An unrelated or unrecognized database is never migrated in place. No checkout,
game save, browser storage, or deployment state is used for authority.

A distinct operator-only scope provisions an owner and initial typed primitive
revision. No first-use owner binding exists. Scene lookup/history are scoped to
the authenticated owner. An authorized write rechecks the live session and
unique approval, requires the exact expected revision and approved before
values, and appends the next revision and receipt atomically. Undo is separately
authorized, only reverses the latest exact apply, and appends a new revision
rather than rewinding the version. Only the six bounded Workshop fields approved
by AI Studio can be changed through the apply method.

The legacy Builder has no authenticated principal or durable store configuration.
Keep the #502/#506 routes closed until the operator chooses and verifies an
existing identity source. A future trusted host may call this module's
`resolveOwnedScene({credential,id})` for #506 using its private server credential;
it must not treat the browser subject or localStorage record as authentication.
It must redeem the actual #506 review grant in a session-bound broker before
calling `applyApproved`; a browser receipt or reviewer JSON is not that broker.
The module is not activated, attached to a route, or a storage safety clearance.

Dedicated test: `node --test world/test/private-workshop-store.test.mjs` on
Node 24. It uses only fresh disposable SQLite state and mock host identity/broker.
