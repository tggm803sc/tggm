-- TGG FORGE shared PostgreSQL primitives.
-- Apply once to the shared TGG FORGE database before enabling these adapters.
CREATE TABLE IF NOT EXISTS tgg_forge_task_claims (
  task_id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lease_until TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 seconds')
);
ALTER TABLE tgg_forge_task_claims
  ADD COLUMN IF NOT EXISTS lease_until TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 seconds');
CREATE INDEX IF NOT EXISTS tgg_forge_task_claims_agent_idx
  ON tgg_forge_task_claims (agent_id, claimed_at);

CREATE TABLE IF NOT EXISTS tgg_forge_releases (
  id TEXT PRIMARY KEY,
  project TEXT NOT NULL,
  version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'pending-approval', 'approved', 'deploying', 'deployed', 'failed', 'rolled-back')),
  created_at TIMESTAMPTZ NOT NULL,
  payload JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS tgg_forge_releases_project_created_idx
  ON tgg_forge_releases (project, created_at, id);
