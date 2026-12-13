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


### Private Builder scene authority (not deployed)

The legacy Builder server provides no authenticated operator sessions or
server-owned Workshop scene library and therefore returns 503 for the fixed
scene review and approval actions. For an explicitly deployed authenticated
host, the adapter needs:

- An already-verified per-request host session with an opaque server-owned
  session id, current active and revocation state, verified subject, and
  finite expiration. It cannot read actor or scope claims supplied by the
  browser. A separate server allowlist supplies the exact scene permissions.
- A server-owned scene resolver with a verified owner, current revision, and
  immutable library snapshot. The browser payload does not establish ownership
  or baseline. Review sends only the server baseline with the user's proposed
  edits.
- A fixed local AI Studio port and server-only capability token. The in-memory
  approval binding is limited in size and time, bound to the exact user, login
  session, asset, revision and both digests, and consumed before forwarding.
  A restart intentionally requires a fresh review.

The existing Cloudflare Access identity belongs to the artifact relay, not these
routes. The Steam player sign-in and FLOW operator allowlist are not permission
to modify Workshop scenes. Do not reuse another application's identity audience
or trust an arbitrary forwarded role. This seam does not add a login, move
browser scene data server-side, write a scene or grant production deployment.


### Private Workshop host composition (explicit opt-in, Node 24)

`createPrivateWorkshopHost` in `world/src/builder/private-workshop-host.mjs`
links the fixed private review transport to the SQLite Workshop repository.
The host must provide verified, revocation-aware session lookup, a server-side
authorization map, a pre-provisioned private SQLite location, and an existing
local AI Studio capability. Startup refuses missing authority. None of these
dependencies are injected into the legacy Builder.

Review substitutes the current owner's authoritative database revision. Approval
records only validated replies from the fixed, authenticated loopback AI Studio
route; it still reports `filesChanged:false`. An expiring in-memory entry binds
that response to the exact subject, login session, asset and revision. A separate
trusted in-process `applyApproved` call reauthenticates, redeems this entry once,
and runs the existing atomic guarded version update. Its write is not exposed by
either browser route. Operator provisioning and undo are separate internal
rights. Restart intentionally discards unused grants; committed revisions and undo
history remain. Pasted receipt JSON and client identity are not accepted.

The only new runtime dependency is Node 24's opt-in built-in SQLite; existing
default Node 20 workflows and servers do not load it. The focused test uses
real loopback HTTP and a disposable SQLite file with isolated authority fixtures.
A deployed identity provider, real host configuration and approval service
deployment still require independent runtime acceptance.
