# TGG Film and Game Supervisor — FLOW Import Plan

## What the export contains

The Film Production and Game Production supervisor exports now include a `flowImportPlan` (game) or `flowImportPlans` (film) object using schema `tgg.flow-import-plan.v1`.

Each plan contains:
- A TGG FLOW workflow definition with stable, sanitized identifiers.
- A workflow execution envelope with the supervisor and source-project context.
- Pending human task payloads for unfinished production work and unapproved concept/level reviews.
- Idempotency keys for each source task.
- Source-completed work retained as advisory metadata.
- Explicit safeguards and no credentials or network configuration.

## Safe task mapping

The plan deliberately uses `task_type: "human"`, `max_attempts: 1`, and `project_id: null` until a real TGG FLOW project mapping exists. Tasks marked Done/Approved in the source workspace are not recreated as completed FLOW work. They appear in `completedSourceTasks` so a human can review the prior status.

This is an import plan, not a live connection. It does not claim that a worker is online, that a task has been accepted, or that execution has started.

## Import sequence

When a private, authenticated TGG FLOW endpoint is available, an operator-side importer can:

1. POST `definition` to `/v1/flow/definitions`.
2. POST `execution` to `/v1/flow/executions`.
3. POST each item in `tasks` to `/v1/flow/tasks` in order.
4. Persist returned definition, execution and task IDs as the source-to-FLOW mapping.
5. Reconcile duplicates using each task's `idempotency_key`; do not mark any task complete without evidence and an authorized reviewer.

## Security gate before live dispatch

The current TGG FLOW HTTP server does not yet provide a per-integration scoped authentication contract at its workflow routes. Therefore these plans are export-only: do not point a browser app at a public FLOW host, do not embed a bearer token in browser code, and do not expose the service directly to the public internet.

Live dispatch requires a private service-to-service gateway with:
- server-side credential storage and rotation;
- app identity and project-level scopes;
- authenticated, audited task creation;
- bounded request size, timeout and rate limits;
- idempotent creation and safe duplicate handling;
- human approval before execution or completion;
- negative authorization tests and private-network deployment evidence.

The FLOW service remains the owner of durable workflow state. The supervisor remains the owner of creative/production planning. This export is the handoff contract between them, not a second workflow engine.
