#!/usr/bin/env node
/*
 * TGG FLOW Ecosystem Adapters — modular adapters connecting TGG FLOW to
 * existing TGG services through their supported HTTP APIs.
 *
 * No existing TGG system is replaced or duplicated. Adapters use the
 * standard TGG service APIs (TGG Source :10030, TGG Projects :10020).
 * No external credentials, no paid services, no Gemini runtime.
 */

import { FlowStore } from './workflow-store.mjs';

const store = new FlowStore();

const DEFAULT_SOURCE_URL = 'http://127.0.0.1:10030';
const DEFAULT_PROJECTS_URL = 'http://127.0.0.1:10020';

async function fetchJson(url, init = {}) {
  const res = await fetch(url, {
    headers: { 'content-type': 'application/json', ...(init.headers || {}) },
    ...init,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  let data;
  try { data = await res.json(); } catch { data = {}; }
  return { status: res.status, ok: res.ok, data };
}

/*
 * TGG Source Adapter
 *
 * Connects to TGG Source (:10030) to:
 * - Fetch repository info, branches, commits
 * - Report check-runs for workflow tasks
 * - Record commit hashes as execution evidence
 *
 * Uses TGG Source's standard API endpoints.
 */
class TggSourceAdapter {
  constructor({ baseUrl } = {}) {
    this.baseUrl = baseUrl || DEFAULT_SOURCE_URL;
  }

  async getRepo(owner, repo) {
    const r = await fetchJson(`${this.baseUrl}/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
    return r;
  }

  async listBranches(owner, repo) {
    const r = await fetchJson(`${this.baseUrl}/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches`);
    return r;
  }

  async getCommit(owner, repo, ref) {
    const r = await fetchJson(`${this.baseUrl}/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(ref)}`);
    return r;
  }

  /*
   * Report a check-run for a workflow task. Records the task's status,
   * commit hash, and output as evidence in TGG Source.
   */
  async reportCheckRun(owner, repo, input) {
    const r = await fetchJson(`${this.baseUrl}/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/check-runs`, {
      method: 'POST',
      body: {
        name: input.name || 'tgg-flow-task',
        head_sha: input.head_sha || null,
        status: input.status || 'completed',
        conclusion: input.conclusion || 'success',
        output: {
          title: input.title || 'TGG FLOW task',
          summary: input.summary || '',
          text: input.text || '',
        },
        ...(input.task_id ? { task_id: input.task_id } : {}),
      },
    });
    return r;
  }
}

/*
 * TGG Projects Adapter
 *
 * Connects to TGG Projects (:10020) to:
 * - Save project snapshots
 * - Record workflow artifacts
 * - Track project state
 *
 * Uses TGG Projects' standard API endpoints.
 */
class TggProjectsAdapter {
  constructor({ baseUrl } = {}) {
    this.baseUrl = baseUrl || DEFAULT_PROJECTS_URL;
  }

  async getProject(projectId) {
    const r = await fetchJson(`${this.baseUrl}/v1/projects/${encodeURIComponent(projectId)}`);
    return r;
  }

  /*
   * Save a workflow execution artifact to TGG Projects. Records the
   * task output, commit evidence, and verification results as a project
   * snapshot.
   */
  async saveArtifact(projectId, input) {
    const r = await fetchJson(`${this.baseUrl}/v1/projects/${encodeURIComponent(projectId)}/artifacts`, {
      method: 'POST',
      body: {
        name: input.name || 'tgg-flow-artifact',
        type: input.type || 'workflow-output',
        payload: input.payload || {},
        commit_hash: input.commit_hash || null,
        task_id: input.task_id || null,
        execution_id: input.execution_id || null,
        verified: input.verified || false,
        verification_evidence: input.verification_evidence || null,
      },
    });
    return r;
  }

  /*
   * Record a project snapshot capturing the current state of all
   * workflow tasks and artifacts.
   */
  async saveSnapshot(projectId, input) {
    const r = await fetchJson(`${this.baseUrl}/v1/projects/${encodeURIComponent(projectId)}/snapshots`, {
      method: 'POST',
      body: {
        name: input.name || `tgg-flow-snapshot-${Date.now()}`,
        execution_id: input.execution_id || null,
        task_states: input.task_states || [],
        artifacts: input.artifacts || [],
        verified: input.verified || false,
      },
    });
    return r;
  }
}

/*
 * TGG FLOW Ecosystem Coordinator
 *
 * Combines adapters to coordinate work across TGG Source and TGG
 * Projects. Used by the worker and project planner to record
 * verifiable evidence of task completion.
 */
class TggEcosystemCoordinator {
  constructor({ sourceUrl, projectsUrl } = {}) {
    this.source = new TggSourceAdapter({ baseUrl: sourceUrl });
    this.projects = new TggProjectsAdapter({ baseUrl: projectsUrl });
  }

  /*
   * Record task completion evidence across TGG Source and TGG Projects.
   * Reports a check-run to TGG Source and saves an artifact to TGG Projects.
   */
  async recordTaskEvidence(input) {
    const {
      task_id, execution_id, project_id, task_name, task_status,
      commit_hash, output, error, owner = 'TGG', repo = 'tgg-world',
    } = input;

    const results = { source: null, projects: null, errors: [] };

    // Report check-run to TGG Source
    try {
      const sourceResult = await this.source.reportCheckRun(owner, repo, {
        name: task_name,
        head_sha: commit_hash || null,
        status: 'completed',
        conclusion: task_status === 'completed' ? 'success' : 'failure',
        output: {
          title: `TGG FLOW: ${task_name}`,
          summary: task_status === 'completed' ? 'Task completed successfully' : 'Task failed',
          text: JSON.stringify({ output, error, task_id, execution_id }, null, 2),
        },
        task_id,
      });
      results.source = sourceResult;
    } catch (e) {
      results.errors.push({ service: 'tgg-source', error: String(e.message || e) });
    }

    // Save artifact to TGG Projects
    try {
      const projectResult = await this.projects.saveArtifact(project_id || 'tgg-world', {
        name: task_name,
        type: 'workflow-task-output',
        payload: output || {},
        commit_hash: commit_hash || null,
        task_id,
        execution_id,
        verified: task_status === 'completed',
        verification_evidence: error ? { error } : { output },
      });
      results.projects = projectResult;
    } catch (e) {
      results.errors.push({ service: 'tgg-projects', error: String(e.message || e) });
    }

    return results;
  }

  /*
   * Record project-level snapshot after workflow completion.
   */
  async recordProjectSnapshot(input) {
    const { project_id, execution_id, task_states, artifacts, verified } = input;

    try {
      const result = await this.projects.saveSnapshot(project_id || 'tgg-world', {
        name: `tgg-flow-snapshot-${execution_id || Date.now()}`,
        execution_id,
        task_states,
        artifacts,
        verified: verified || false,
      });
      return result;
    } catch (e) {
      throw new Error(`projects snapshot failed: ${e.message}`);
    }
  }
}

export { TggSourceAdapter, TggProjectsAdapter, TggEcosystemCoordinator, fetchJson, DEFAULT_SOURCE_URL, DEFAULT_PROJECTS_URL };