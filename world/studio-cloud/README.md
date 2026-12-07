# TGG Studio Cloud

Private, local-first development queue for TGG. It runs on the studio computer with Docker and is reachable only over loopback or the existing Tailscale tailnet.

## Services

| Service | Container | Address | Purpose |
| --- | --- | --- | --- |
| Autopilot API | `studio-cloud-autopilot-1` | `127.0.0.1:8789` | Authenticated queue, worker registry, health |
| Ollama worker | `studio-cloud-worker-1` | internal only | Claims model jobs and calls local Ollama |
| Tailnet route | Tailscale Serve | `https://the-studio.tail5d0d84.ts.net/studio-cloud` | Private HTTPS access to the API |

The worker has no published ports and no Docker socket. It reaches Ollama through `host.docker.internal:11434`.

## Start

```powershell
cd world/studio-cloud
if (-not (Test-Path secrets/studio-token)) {
  New-Item -ItemType Directory -Force secrets | Out-Null
  # Generate a local bearer token; never commit it.
  -join ((48..57) + (97..102) | Get-Random -Count 64 | ForEach-Object { [char]$_ }) | Set-Content secrets/studio-token -NoNewline
}
docker compose -f compose.yaml up -d --wait
```

PowerShell example only writes a token. On Git Bash, use `openssl rand -hex 32 > secrets/studio-token`.

The API process reads the token as a Docker secret at `/run/secrets/studio_token`. Editing `server.mjs` through the read-only bind mount does not hot-reload Node; run `docker compose restart autopilot` after API changes.

## Private access

The service stays on loopback. Tailscale Serve adds a tailnet-only path without Funnel:

```powershell
tailscale serve --bg --set-path /studio-cloud http://127.0.0.1:8789
```

Do **not** run `tailscale funnel`. Verify with:

```powershell
tailscale serve status
tailscale funnel status   # must report tailnet only
curl.exe https://the-studio.tail5d0d84.ts.net/studio-cloud/health
```

`/status` requires the bearer token:

```powershell
$token = Get-Content secrets/studio-token -Raw
curl.exe -H "Authorization: Bearer $token" https://the-studio.tail5d0d84.ts.net/studio-cloud/status
```

Never put the token in a URL, screenshot, log or commit.

## API

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | no | Liveness, worker count, auth mode |
| GET | `/status` | yes | Queue counts, jobs, worker presence |
| GET | `/jobs/<id>` | yes | Job payload, logs and evidence |
| POST | `/workers/register` | yes | `{id, capabilities}` |
| POST | `/workers/heartbeat` | yes | `{id}` |
| POST | `/jobs/enqueue` | yes | `{id, type, priority, requires, payload}` |
| POST | `/jobs/claim` | yes | `{worker, ttl}` |
| POST | `/jobs/lease` | yes | `{id, worker, attempt, ttl}` |
| POST | `/jobs/log` | yes | `{id, worker, attempt, line}` |
| POST | `/jobs/finish` | yes | `{id, worker, attempt, evidence}` |
| POST | `/jobs/requeue` | yes | `{id, worker, attempt, error}` |

Workers are online for 90 seconds after their last heartbeat. Leases expire, jobs can be reclaimed with a higher attempt, and `finish` only accepts a job when commit, tests, build, review and acceptance evidence are all valid. Incomplete evidence stays in `review`.

## Worker

`studio-cloud/worker.mjs` registers `studio-ollama-qwen` with capabilities `ollama`, `qwen2.5-coder:3b` and `model-probe`. It:

1. Retries registration until the API is reachable.
2. Sends a heartbeat every 15 seconds.
3. Claims the highest-priority ready job whose dependencies are accepted.
4. Runs a model probe through Ollama (`/api/generate`, non-streaming).
5. Writes logs and evidence, then finishes the job.
6. Requeues the job with `lastError` if the probe fails.
7. Keeps polling after an API restart instead of exiting.

Run one job by hand with `--once`; the Compose service runs continuously. Only `model-probe` is implemented. Jobs that would run arbitrary commands are deliberately refused.

## Security and limits

- Autopilot: read-only root, non-root user `1000:1000`, all capabilities dropped, `no-new-privileges`, 512 MB memory, 64 PIDs.
- Worker: read-only root, all capabilities dropped, 256 MB memory, 32 PIDs, no ports.
- Only `127.0.0.1:8789` is published. There is no public bind and no Funnel.
- The Docker socket is not mounted. There is no remote shell or command endpoint.
- The queue is a single-host JSON store with an exclusive lock. It is not a multi-host database.
- The bearer token is a shared operator/worker secret, not per-user authorization or an OAuth identity.
- Tailscale supplies private transport and device authentication. The app adds its own bearer check for API reads and mutations.
- C: currently has limited free space. Queue data is small; do not point model storage or large build caches at C:.

## Verification performed

- `autopilot-queue.test.js`, `autopilot-store.test.js`, `studio-cloud-server.test.js`: 6 pass, 0 fail.
- Container health: `{"status":"ok","workerConnected":true}`.
- Real jobs `studio-model-probe-1`–`3` executed by `qwen2.5-coder:3b` and finished in `review` with logs and evidence.
- Autopilot restart preserved the queue and worker registry; the worker reconnected and remained up.
- Tailnet `/health` returned 200, `/status` returned 401 without auth and 200 with auth.
