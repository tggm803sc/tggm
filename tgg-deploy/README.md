# TGG Deploy

TGG Deploy is the TGG-owned deployment control plane. It coordinates source snapshots, validation, infrastructure planning, provisioning, host configuration, live certification, promotion and recovery.

## Current implementation

- Reads the canonical TGG production-readiness record and OCI source/validation/apply contracts.
- Exposes a machine-readable status report.
- Verifies safety invariants before infrastructure planning.
- Keeps planning separate from Apply and production promotion.
- Does not store credentials, print secrets, or mutate cloud infrastructure.

## Commands

```bash
npm run tgg:deploy:status
npm run tgg:deploy:preflight
npm run check:tgg-deploy
```

The preflight result `PLAN_READY_NOT_APPLIED` means the checked-in deployment contracts are safe to take to a plan review. It does not mean a cloud stack exists or that production is deployed.

## Deployment stages

1. Source snapshot — pin repository, branch and candidate SHA.
2. Validate — tests, build, Terraform validation and artifact checks.
3. Plan — generate and review infrastructure changes without mutation.
4. Apply — explicit operator-approved provisioning.
5. Configure — secure Host Agent token, DNS and HTTPS.
6. Verify — live health, browser smoke, worker health and same-SHA evidence.
7. Promote — sealed release, approval and verified rollback point.

## Current external boundary

The checked-in OCI Terraform stack has passed validation. Terraform Plan is blocked in GitHub Actions because OCI API credentials are absent; the OCI Resource Manager plan-first path is available. OCI Apply has not been run. Host Agent token and HTTPS are not configured. Live readiness and production promotion remain blocked.

Do not bypass the plan-first runbook or promote from a static preflight.
