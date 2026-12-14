# TGG CONNECT #637 — OWNER-GATED disposable Docker/private sandbox proof
**Status: SPECIFICATION ONLY. NOT RUN. NOT APPROVED.**
**Pinned code:** [CONNECT PR #637](https://github.com/tggm803sc/tggm/pull/637)
at `ddc3feee1a46715e35f8a19a5150ae93e429db0f` (47 hosted cross-platform tests passed; no real Docker proof).

This file and the neighboring `compose.yaml` are a **future operator review recipe**.
Do **not** run them on The-Studio. The-Studio is **offline in Safe Recovery
Mode**, and these files do **not** authorize leaving that mode, starting a
service, exposing a port, creating a private GitHub repository or merging any PR.

## Owner authorizations REQUIRED *before* execution

The owner must independently sign off **each** of the following:
- [ ] Exact `#637` code/security review, full stacked-PR provenance and
      dependency/SBOM inspection.
- [ ] A separate, explicitly approved **disposable** Linux Docker host/VM
      with no Studio disks, TGG production mounts or live saves; documented
      host identity and rollback.
- [ ] The Docker Engine/Compose versions, local firewall, rootless-mode
      availability and trustworthy prebuilt/pinned Node 22 image; deny
      unreviewed base-image pulls. Docker daemon access itself is privileged.
- [ ] In this disposable VM **only**, permit container-internal
      `TGG_SAFE_RECOVERY_MODE=false`, `TGG_CONNECT_ALLOW_NON_LOOPBACK=1`,
      `TGG_CONNECT_HOST=0.0.0.0` while restricting the **host-published**
      port to `127.0.0.1:10050`. These are not permissions for The-Studio.
- [ ] Confirm no production services/hosts/volumes, Docker socket, actual
      GitHub credentials or paid accounts are accessible.
- [ ] An operator-led test of the **isolated non-code** `artifact.verify`
      task flow, with real SHA-256 evidence and a one-time test token.
- [ ] Optional private GitHub draft-creation proof is a **separate approval**
      with a known owner-created private repo ID and independent review.

A missing approval means **STOP**, not permission to fall back to the
existing `deployment/TGGDeployCompose.yml`.

## Phase A — exact isolated Docker configuration (do not execute now)

Source: `deployment/proofs/connect-private-sandbox/compose.yaml`.
Only **one profiled service** (`connect-proof`) exists. Runtime hardening:
`read_only:true`, UID 1000:GID 1000, `cap_drop:ALL`,
`no-new-privileges`, no auto restart, CPU/memory/PID limits, restricted
temporary filesystem and a dedicated named disposable data volume. There
is **no bind mount** of a host home directory, no Docker socket, no
host filesystem, no TGG Source, Projects, Edge or Studio services.

The Compose project name must be unique to this proof and **never equal**
a live deployment project. The network is `internal:true`, named only
within that disposable project, with no external network and no default
shared network. Container DNS alias `tgg-connect` is for a future
one-shot **same-private-network worker** only. No ports other than
`127.0.0.1:10050:10050` are published. Prevent LAN/WAN access using
host firewall rules too; **Docker loopback binding by itself is not a
firewall or cross-host isolation guarantee**. Test outside-host denial on
the actual host/Engine version, including IPv6, and stop on any exposure.

The container necessarily listens on `0.0.0.0:10050` *inside* the
private bridge. `server.mjs` rejects that unless both proof-local
non-loopback opt-in and proof-local Safe Recovery override are set.
The manifest declares them explicitly; no other Compose service inherits
this configuration. If the bind is publicly reachable, the proof **FAILS**
even if the HTTP bearer authorization behaves correctly.

The existing base Dockerfile uses `node:22-alpine` as a mutable tag.
For an authorized run, review and pin its immutable digest or verify an
approved preloaded image **in a separate future sandbox-only patch**.
No image pull, container creation or startup was done for this draft.

## Phase B — ephemeral token and data lifecycle (future only)

On the **disposable operator-controlled host** after owner approval:
1. Prepare an owner-only temporary working directory (`0700`) outside
   the repo and a unique Docker Compose project name. Confirm port 10050
   is unused and that `docker compose config` resolves no unexpected
   hosts/volumes. Do not print the full environment to CI logs.
2. Generate a fresh **32-byte `tgm_` master token** using the actual
   `generateMasterToken()` from `tgg-connect/master-token.mjs`. Export
   it privately as `TGG_CONNECT_PROOF_TOKEN` for this proof only;
   no token should be committed, shown in command arguments, added to
   `.env` under the repo, placed in screenshot/video, or copied to
   The-Studio. Use `umask 077`; never enable shell `set -x`.
3. With the approved pinned image, opt into
   `--profile owner-approved-proof` for the distinct proof Compose
   project. Confirm `/health` is locally reachable and reports
   `auth_required:true`. The token appears in Docker environment
   metadata in this version: restrict host/Docker-admin access and
   erase containers after testing. It is **not** a Docker secret mount.
4. Confirm missing/malformed master token fails server startup. Confirm
   Safe Recovery `true` + container `0.0.0.0` fails with
   `non_loopback_bind_forbidden`. Confirm explicit non-loopback opt-in
   omitted also fails. Use **separate disposable containers** for these
   negative startups, not edits to the running proof/Studio.
5. `TGG_CONNECT_WORKFLOW_POLICY_FILE` is **unset**, so GitHub code-mutation
   policy remains unconfigured. `TGG_CONNECT_GITHUB_VERIFY_TOKEN`
   and legacy migration are also disabled. External Source/Projects
   health checks should report `offline`: expected, not a failure.
6. Before cleanup, collect only **redacted** versions, verdicts, SHA-256
   digests and server audit events. Never collect bearer tokens,
   credential-store hashes, raw Docker environment values or user saves.

## Phase C — owner-gated approve → claim → real receipt

Use a 1–4 KiB random, **non-sensitive** fixture created solely in the
disposable host; compute its actual SHA-256 with an independent hashing
utility. Transfer through the relay using the existing
`POST /v1/transfers`, `PUT /v1/transfers/:id/chunks/0`,
`POST /v1/transfers/:id/finalize` routes. Require the relay's completed
transfer size/hash to match the original fixture. This does not touch a
Git repo or live game files.

**Real task envelope to submit by an owner-authorized master client**:
```json
{
  "schema":"tgg.connect.task.v1",
  "task_id":"<fresh UUID v4>",
  "created_at":"<current ISO 8601 UTC timestamp>",
  "requested_by":"owner-authorized-disposable-proof",
  "project_id":"connect-proof",
  "operation":"artifact.verify",
  "target_adapter":"tgg-relay",
  "inputs":{"transfer_id":"<completed disposable transfer UUID>"},
  "approval":{"required":true,"policy":"owner-authorized-private-proof-only"},
  "idempotency_key":"sandbox-verify-<unique nonsecret value>"
}
```

Check the actual API's responses in this exact order:

| Step | Real route | Expected result | Failure to reject |
| --- | --- | --- | --- |
| Create | `POST /v1/tasks` | `201`; `blocked`, approval false | Unauthorized code-mutation tasks must not queue |
| Preapproval claim | `POST /v1/tasks/:id/claim` | `409`, not claimable | Never obtain lease before approval |
| Scope check | adapter token, wrong project | `403` | Never read another project |
| Approve | `POST /v1/tasks/:id/approve` **master only** | `200`; `queued`; actor audit | Scoped token must be denied |
| Claim | `POST /v1/tasks/:id/claim` by `tgg-relay` | `200`; `running`; unique `claim_id` + lease | Second claim `409` |
| Receipt | `POST /v1/tasks/:id/status` | Valid `succeeded` only with matching lease + nonempty real worker evidence | Missing/stale lease/evidence `409` |
| Readback | `GET /v1/tasks/:id` | `succeeded`, redacted `claim_id:null`, verifiable `sha256`/bytes | Cannot expose internal lease to viewer |
| Audit | disposable `core/audit.jsonl` | created/approved/claimed/status-changing events | No secret or cross-project disclosure |

**Do not manufacture the receipt with a caller-supplied `verified:true`.**
A real one-shot worker is provided by `tgg-connect/worker.mjs --once`:
its `artifact.verify` operation downloads the completed fixture and
independently validates SHA-256/bytes, then reports
`evidence:[{type:'artifact.sha256',transfer_id,sha256,bytes}]`.
The worker must run in a separate disposable container in the same
private proof network with `TGG_CONNECT_WORKER_OPERATIONS=artifact.verify`,
`TGG_CONNECT_WORKER_ADAPTER=tgg-relay`,
`TGG_CONNECT_URL=http://tgg-connect:10050` and a **distinct scoped
`tgc_` credential** with only `tasks:read`, `tasks:write` and
`artifacts:read` for `connect-proof`; never supply the master token.
The test operator must separately validate the worker's real receipt
against the independently computed fixture hash and the ledger audit.

Provision and revoke the scoped credential using the master-only
`POST /v1/credentials` and `DELETE /v1/credentials/:id`. The
credential grant is confined to `connect-proof`; `tasks:approve`
is **not** an assignable adapter scope (enforced in
`credential-store.mjs`). Prove revocation returns `401`.

Negative test cases must include malformed master token, unauthenticated
access, forbidden Host/Origin, wrong project/adapter ID, replayed claim,
wrong lease `claim_id`, missing evidence, forged server-GitHub
attestation, forbidden task operation, secret embedded in `inputs`,
and attempted path escape. No task may push/merge/deploy or operate
on production files. Audit each expected rejection without logging
the refused credentials.

## Phase D — optional separate PRIVATE GitHub identity proof

**Not included in Phase A or its Compose network.** GitHub verification
requires controlled egress and an additional owner-approved sandbox
policy/token. Do not loosen the Phase A `internal:true` network to
work around outbound access.

The owner must independently create/approve a distinct **private**
repository and record its exact `owner/name` and immutable positive
GitHub `repository_id`. A protected, owner-only, relay-owned policy
file (0600 on POSIX, owner-only protected ACL on Windows) must pin the
expected workflow ID, workflow path, `pull_request` event, draft
author, base branch and top-level `sandbox_target:{repository,
repository_id}`. The policy's POSIX file **UID must equal relay EUID**,
immediate parent and ancestors must meet #637's owner/mode restrictions;
symlinks, reparse paths and changes of inode/UID/mode must fail closed.

A separately authorized workflow must prove the draft PR is in that
**same exact private repo ID**, at the approved exact commit, changed
file SHA-256 and independently reviewed artifact SHA-256. The run must
link to that PR; every head/base/run/artifact/repository identity must
match. Receipt artifact format:
`tgg-connect-<task UUID>-<40-char commit SHA>`, unexpired, at most
1 MiB; exactly one approved changed added/modified file up to 256 KiB.
No fallback to `tggm803sc/tggm`, no caller-selected
`sandbox_target`, no stale task snapshot reuse, no public or internal
visibility, no unreviewed binary archive and no auto-merge. Separate
authoritative read-only GitHub API checks are required; access to a
real private repo is **NOT** yet authorized.

## Phase E — cleanup and no-leak sign-off

After the future **owner-authorized** test: stop only the unique proof
Compose project; delete its disposable containers, network, volume,
image if authorized, worker temp files, scoped credential and ephemeral
master-token secret material. Verify port `127.0.0.1:10050` is closed
on the **disposable host**, no proof volumes/networks remain, and
`The-Studio` was never touched or started. Never run
`docker compose down -v` in any production project.

Retain only a redacted evidence report:
`{head_sha,approved_by,host_is_disposable,engine_version,
loopback_only,external_probe_blocked,bind_fail_closed,
policy_owner_acl_proven,task_id,transfer_sha256,approval_audit,
claim_exclusive,receipt_sha256_verified,negative_tests,cleanup_proven}`.
All result values default to **UNVERIFIED** before authorized execution.

## Decision

**This draft is a reviewed blueprint, not a security certification.**
No service was started, no Docker proof ran, no private repo was created,
no owner sign-off was granted, and The-Studio remains offline in
Safe Recovery Mode. A future **separate owner action** is mandatory
before any sandbox execution or activation.
