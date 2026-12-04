/**
 * TGG Visual Intelligence — Project Lens snapshot normalizer.
 *
 * Pure/read-only boundary: accepts already-fetched TGG Source / TGG Projects
 * payloads and produces a UI-safe snapshot. It performs no network or writes.
 */

const SECRET_KEY = /(authorization|cookie|token|secret|password|private.?key|credential|api.?key)/i;
const SECRET_VALUE = /(Bearer\s+\S+|gh[pousr]_[A-Za-z0-9_]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i;

function safeText(value, fallback = null) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function redact(value, depth = 0) {
  if (depth > 8) return '[truncated]';
  if (Array.isArray(value)) return value.slice(0, 100).map(item => redact(item, depth + 1));
  if (!value || typeof value !== 'object') {
    if (typeof value === 'string' && SECRET_VALUE.test(value)) return '[REDACTED]';
    return value;
  }
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    if (SECRET_KEY.test(key)) result[key] = '[REDACTED]';
    else result[key] = redact(item, depth + 1);
  }
  return result;
}

function serviceState(record) {
  if (!record || typeof record !== 'object') return { state: 'unknown', detail: 'No health evidence supplied' };
  if (record.ok === true) return { state: 'healthy', detail: safeText(record.service) };
  if (record.ok === false) return { state: 'degraded', detail: safeText(record.error, safeText(record.service)) };
  const status = safeText(record.status)?.toLowerCase();
  if (status === 'healthy' || status === 'ok' || status === 'pass') return { state: 'healthy', detail: safeText(record.service) };
  if (status === 'degraded' || status === 'failed' || status === 'error') return { state: 'degraded', detail: safeText(record.error, safeText(record.service)) };
  return { state: 'unknown', detail: 'Health payload did not contain an authoritative status' };
}

/**
 * @param {{registry?: object, repositories?: object[], health?: object, revision?: string|null}} input
 * @returns {object} Stable, secret-redacted, read-only UI snapshot.
 */
export function buildProjectLensSnapshot(input = {}) {
  const registry = input.registry && typeof input.registry === 'object' ? input.registry : {};
  const projects = Array.isArray(registry.projects) ? registry.projects : [];
  const repositories = Array.isArray(input.repositories) ? input.repositories : [];
  const reposByName = new Map(repositories
    .filter(repo => repo && typeof repo.name === 'string')
    .map(repo => [repo.name, repo]));

  const projectRows = projects
    .filter(project => project && typeof project.id === 'string')
    .map(project => {
      const repoName = safeText(project.source_repository, safeText(project.repository));
      const repo = repoName ? reposByName.get(repoName) : null;
      return {
        id: project.id,
        name: safeText(project.name, project.id),
        lifecycle: safeText(project.status, 'unspecified'),
        repository: repoName,
        branch: safeText(repo?.branch),
        revision: safeText(repo?.head),
        source: repo ? 'tgg-source' : 'not-linked',
        purpose: safeText(project.purpose),
      };
    });

  const health = input.health && typeof input.health === 'object' ? input.health : {};
  const services = Object.fromEntries(
    ['tgg-source', 'tgg-projects', 'tgg-agent', 'tgg-connect', 'tgg-deploy', 'tgg-ci']
      .map(name => [name, serviceState(health[name])])
  );

  return redact({
    schema: 'tgg.visual-intelligence.project-lens.v1',
    mode: 'read-only',
    generated_at: safeText(input.generatedAt),
    registry_revision: safeText(input.revision),
    project_count: projectRows.length,
    projects: projectRows,
    services,
    evidence: {
      registry_loaded: Array.isArray(registry.projects),
      repository_list_loaded: Array.isArray(input.repositories),
      health_loaded: Object.keys(health).length > 0,
    },
  });
}
