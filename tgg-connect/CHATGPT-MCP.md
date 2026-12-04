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
