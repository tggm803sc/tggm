# TGG CONNECT ChatGPT MCP Bridge

This is an MCP-facing adapter for the existing TGG CONNECT service. It does not replace the relay, task ledger, TGG Source, or TGG Projects.

## Tools exposed to ChatGPT

- `tgg_connect_status` — inspect CONNECT health and adapter/service status.
- `tgg_list_tasks` — inspect the durable task ledger.
- `tgg_plan_next_batch` — select the next queued task and group compatible tasks (read-only).
- `tgg_create_task` — enqueue a task for a registered adapter.
- `tgg_approve_task` — approve a blocked task after reviewing its exact scope.

The MCP bridge does not execute shell commands or arbitrary code. It delegates task storage and policy checks to TGG CONNECT. Actual work is performed only by registered, scoped workers using the existing claim/lease/status protocol. Sensitive operations remain subject to TGG CONNECT approval rules.

## Run locally

Node.js 20+; no additional npm packages are required.

```bash
export TGG_MCP_TOKEN="$(openssl rand -hex 32)"
export TGG_CONNECT_URL="http://127.0.0.1:10050"
export TGG_CONNECT_TOKEN="<TGG CONNECT master token>"
node tgg-connect/mcp-server.mjs
```

The bridge listens on `127.0.0.1:10051` and exposes `/mcp`. Keep it private until deployed behind HTTPS and an authenticated edge. Use a dedicated MCP bearer token; do not reuse the public-facing TGG CONNECT master token.

## Connect from ChatGPT

ChatGPT's custom MCP server connection requires a reachable HTTPS endpoint (or a supported secure tunnel). Use:

`https://YOUR-SECURE-HOST/mcp`

Authentication: Bearer token = `TGG_MCP_TOKEN`.

In ChatGPT, open **Plugins / Apps → Add custom MCP server**, enter the server name **TGG Auto-Builder**, the HTTPS endpoint, and its bearer authentication. Review the discovered tools and permission prompts before enabling write tools. The exact menu and availability depend on the ChatGPT account/workspace plan; custom MCP server setup is currently web-based and requires a supported workspace.

## Verification

```bash
node --check tgg-connect/mcp-server.mjs
node --test tgg-connect/test/mcp-server.test.mjs
```

This first version is a secure task-control bridge, not an always-on autonomous worker. For continuous progress, deploy a TGG worker alongside CONNECT and configure an explicit schedule/lease policy. Keep approvals for merge, publish, deployment, credential, delete, release, and restore actions.


## TGG Auto-Worker

The CONNECT worker claims only queued tasks assigned to its adapter credential and only operations explicitly listed in `TGG_CONNECT_WORKER_OPERATIONS`. The default allowlist is `artifact.verify`. It verifies transferred artifact hashes and records structured evidence in the task ledger.

Run a persistent worker:

```bash
export TGG_CONNECT_URL="http://127.0.0.1:10050"
export TGG_CONNECT_TOKEN="<scoped worker credential>"
export TGG_CONNECT_WORKER_ADAPTER="tgg-relay"
export TGG_CONNECT_WORKER_POLL_MS="2500"
node tgg-connect/worker.mjs
```

Run one queue pass and exit:

```bash
TGG_CONNECT_WORKER_ONCE=1 node tgg-connect/worker.mjs
# or
npm run tgg:connect:worker:once
```

Controls: `TGG_CONNECT_WORKER_MAX_PER_CYCLE` (1–20, default 4), `TGG_CONNECT_WORKER_COMMAND_TIMEOUT_MS` (1–300 seconds, default 60 seconds), and `TGG_CONNECT_WORKER_OPERATIONS` (comma-separated exact operation allowlist, default `artifact.verify`). Child processes use argument arrays without a shell, a one-megabyte combined output cap, and a timeout. Give the worker only a scoped adapter token for the projects and scopes it needs. Do not run it with the master token in production.

This worker is a task executor, not an autonomous code-writing agent. It will not invent tasks or run unregistered capabilities. A separate planner (including the MCP read-only batch planner) can enqueue tasks; sensitive tasks stay blocked until explicitly approved.
