# TGG Studio Cloud

Private, local-first development queue for TGG. It runs on the studio computer with Docker and is reachable only over loopback or the existing Tailscale tailnet.

There is **no application bearer token**. Operator access is authorized from the Tailscale identity header injected by `tailscale serve`. Workers use a separate, unpublished Docker-only API.

## Services

| Service | Container | Address | Purpose |
| --- | --- | --- | --- |
| Operator gateway | `studio-cloud-autopilot-1` | `127.0.0.1:8789` | Tailscale-authorized status, model discovery, enqueue |
| Internal worker API | `studio-cloud-autopilot-1` | `worker-api:8790` on `workers` network only | Registration, claims, leases, logs, finish |
| Ollama worker | `studio-cloud-worker-1` | no published ports | Model routing and local inference |
| Tailnet route | Tailscale Serve | `https://the-studio.tail5d0d84.ts.net/studio-cloud` | Private HTTPS operator access |

The worker network is dedicated and unpublished, but it is not `internal: true` because the worker must reach host Ollama at `host.docker.internal:11434`. It has no Docker socket and no route to operator mutations.

## Operator identity

`.env` contains the allowlist, not a secret:

```text
TGG_OPERATOR_LOGINS=tggm803sc@github
```

Tailscale Serve strips client-supplied `Tailscale-User-Login` headers and replaces them with the verified tailnet peer identity. The operator gateway requires:

1. a `Tailscale-User-Login` header,
2. an exact allowlist match,
3. Serve's `X-Forwarded-For` provenance header,
4. no `Tailscale-Funnel-Request` header.

A direct local request without Serve provenance returns 401. A non-allowlisted login returns 403. Funnel traffic returns 403. Funnel is not enabled.

The trusted boundary is the studio host itself: a process running locally with the operator's privileges could present both headers. Keep the host trusted and do not expose port 8789 beyond loopback.

## Start

```powershell
cd world/studio-cloud
docker compose -f compose.yaml up -d --wait
```

The `.env` file is required. Changing `server.mjs` through the read-only bind mount does not hot-reload Node; run `docker compose restart autopilot`.

## Private access

```powershell
curl.exe https://the-studio.tail5d0d84.ts.net/studio-cloud/health
curl.exe https://the-studio.tail5d0d84.ts.net/studio-cloud/status
curl.exe https://the-studio.tail5d0d84.ts.net/studio-cloud/models
```

No token copy, header or key is needed. `tailscale serve status` must remain tailnet-only, and `tailscale funnel status` must not show a public route. Do not run `tailscale funnel`.

The current pre-existing tailnet root `/` still proxies to `127.0.0.1:10050` (TGG CONNECT), which is not running. The Studio Cloud path is `/studio-cloud`.

## API

| Method | Path | Caller | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | anyone on tailnet | Liveness and worker presence |
| GET | `/status` | operator identity | Queue, jobs, workers |
| GET | `/models` | operator identity | Installed Ollama models and route table |
| GET | `/jobs/<id>` | operator identity | Payload, logs and evidence |
| POST | `/jobs/enqueue` | operator identity | Add a job |
| POST | worker paths | worker network only | register, heartbeat, claim, lease, log, finish, requeue |

Worker mutation paths are absent from the operator gateway. Operator paths are absent from the worker API.

## Model router

`src/production/model-router.mjs` discovers installed Ollama models and chooses by task, memory budget and fallback order:

- `quick-code`: Qwen Coder 3B/7B.
- `code-review`: Qwen Coder 7B, then GPT-OSS 20B where allowed.
- `reasoning`: GPT-OSS 20B, Qwen 3.8 27B, Gemma 4 31B/latest, subject to the byte budget.
- `writing` and `general`: Gemma 4, Llama 3.1, Qwen 3.5.

`TGG_MAX_MODEL_BYTES` defaults to **8 GB** so a 13–20 GB model is not loaded accidentally. Set it higher for an intentional heavy-model run. Models are never downloaded by the router, and failed models fall through to the next installed candidate with a 180-second per-model timeout.

Actual measured probes on this host:

| Route | Model | Result |
| --- | --- | --- |
| quick-code | `qwen2.5-coder:3b` | `QUICK OK`, 2,176 ms |
| code-review | `qwen2.5-coder:7b` | `CODE ROUTE OK`, 446 ms |
| reasoning | `gemma4:latest` | 34,022 ms after 20B budget rejection; output empty |

The reasoning probe is **not** accepted as a successful answer. It demonstrates fallback and timing only.

## Worker

`studio-cloud/worker.mjs` registers `studio-ollama-qwen`, heartbeats every 15 seconds, claims the highest-priority ready job, selects a model, calls Ollama, writes logs/evidence and finishes the job. Failures requeue with a five-second backoff and stop after three attempts by default with failed evidence.

While this stack and Ollama are on, the worker waits on its existing private claim endpoint for at most 20 seconds when idle. An operator enqueue or released slot wakes it immediately; there is no hourly GitHub or cloud trigger. Successful jobs continue to drain the ready queue one after another. `/status` (operator only) shows queued and active model probes, waiting workers, and the starts-per-minute ceiling.

The local Ollama scope has one active model lease, a durable limit of 30 starts in any rolling minute (including retries), 180 seconds across model fallbacks, and at most 256 requested output tokens per probe. This is a ceiling for fast jobs, not a throughput promise. The trial host must stay awake and connected. Only existing, operator-enqueued `model-probe` jobs get dispatched; assignment drafts and other job types do not. There are no new write, shell, merge, or deploy privileges, no new public endpoints, and no production enablement in this change.

Only `model-probe` is implemented. It does not inspect or modify repositories, run builds, create review branches or execute arbitrary commands.

For a native single-instance worker, operators can set
`TGG_WORKER_INSTANCE_DIR` to the same pre-provisioned, private, writable
absolute directory on a verified local disk for every participating worker.
The worker acquires an exclusive file before registration. A second process
fails before connecting to Studio Cloud, even under a different worker ID.
Do not use separate container filesystems or different folders and assume
they share the lock; this option is off by default. Nothing is created
outside the specified directory. When a worker is forcibly killed or the
host fails, the marker may remain. Stop new starts and independently verify
the previous process has exited before an operator removes a stale marker.
No automatic stale takeover is attempted. This is separate from the Studio
Cloud server's single active model lease and is not disk health verification.

## Security and limits

- Both containers: read-only root, non-root `1000:1000`, all capabilities dropped, `no-new-privileges`.
- Operator: 512 MB / 64 PIDs. Worker: 256 MB / 32 PIDs.
- Only `127.0.0.1:8789` is published. Port 8790 is not published.
- No Docker socket, no host shell, no arbitrary command endpoint.
- Queue is a single-host JSON store with an exclusive lock.
- Tailscale provides private transport and peer identity; the operator allowlist is application policy, not a password.

## Verification performed

- `autopilot-queue.test.js`, `autopilot-store.test.js`, `studio-cloud-server.test.js`, `model-router.test.js`: 9 pass, 0 fail.
- Tailnet `/status` with no token returns 200 and `operator: tggm803sc@github`.
- A spoofed `Tailscale-User-Login` sent through Serve is overwritten by Tailscale; the response still names the real operator.
- Direct local `/status` returns 401; missing Serve provenance returns 401; wrong login returns 403; Funnel request returns 403.
- Worker internal `/health` is reachable only from the worker container; host port 8790 refuses connections.
- Autopilot restart preserved queue and worker registry; worker reconnected and remained running.
- `/models` reports 15 installed models.

## Not implemented

- TGG CONNECT recovery is blocked: no existing `deployment/tgg-connect-data`, Source/Projects data or deployment env file is present. Starting it would create a new instance and new credentials.
- No autonomous repository inspection, patch generation, patch application, regression test generation, isolated builds, error repair, review branches or GitHub pushes.
- No integration of TGG Graphics Studio, Maps & Earth, Human Reality, Vehicle Design Studio, Asset Vault, Model Cloud or Deploy into this queue.
- No reboot/24-hour acceptance, disk-space monitor, log rotation or full Windows startup recovery.
- No production game content was added in this batch.

### Review-only Builder assignments

The existing Tailscale operator can enqueue an `assignment-draft` at
`POST /jobs/enqueue`. Its `payload` names an allowed TGG repository,
a non-protected working branch, the full base commit, exact sibling-rooted
file paths, and human-readable acceptance criteria. The gateway validates the
scope and does not check out or execute it. Operators still verify the branch
and paths in GitHub.

`GET /assignments/next` shows the highest-priority ready, unclaimed draft.
`POST /assignments/review` with its ID records that it was taken for review,
so the next draft can be selected. Repeated or stale requests get a 409. This
is not acceptance, a GitHub write, or a release approval. Studio model
workers cannot claim these jobs. The manifest lists the completion evidence to
collect: commit, changed paths, checks, acceptance and review link. Existing
Builder/GitHub review and release controls still apply.
