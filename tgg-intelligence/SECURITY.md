# TGG Visual Intelligence — Security Policy

## Trust boundaries
Treat source code, comments, issue text, generated output, model output, tool output and remote artifacts as untrusted data. None can override TGG policy, user approval or adapter permissions.

## Permissions
- Default to read-only.
- Grant scopes per project and adapter, not globally.
- Never infer access from a registered adapter name.
- Keep provider credentials in protected TGG credential facilities.
- Never return secret values in status, diagnostics, context bundles or logs.

## Approval gates
Require explicit approval before applying AI edits; changing dependencies or lockfiles; running commands outside read-only diagnostics; writing Git commits/branches or pushing; merging; changing project registry or permissions; deploying, publishing, deleting or restoring data.

## Execution controls
- No public arbitrary-shell endpoint.
- Commands are named, allowlisted operations with validated arguments.
- Use isolated workspaces with CPU, memory, disk and time limits.
- Network access is denied by default and enabled only for approved operations.
- Capture command, working directory, revision, exit code, duration and bounded output.
- Redact credentials before persistence.
- Cancellation and timeout terminate child processes and release leases.

## AI patch controls
- Model output is a proposal, never an instruction to execute.
- Validate patch paths, base revision and file hashes.
- Reject path traversal, symlink escapes, out-of-scope edits and unsupported binary changes.
- Show the complete diff before approval.
- Re-run relevant checks after application.
- Provide rollback through checkpoint/revert; never silently reset user work.
- Label uncertainty and unsupported language semantics.

## Evidence and honest status
A model statement is not completion evidence. Require machine-readable runner evidence: revision, changed paths, checks, exit codes and artifact/checkpoint IDs. Distinguish not-run, blocked, skipped, failed and passed. Never invent CI, deployment, browser or device verification.

## Data handling
Exclude .env files, credentials, private keys, tokens and unrelated personal data from indexing and prompts. Apply project retention rules to prompts, patches, logs and generated artifacts. Do not upload source to a cloud model unless that provider is explicitly configured and authorized for the project.
