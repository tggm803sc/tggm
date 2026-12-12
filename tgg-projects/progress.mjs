export function projectProgress(registry, plan) {
  const projectIds = new Set(registry.projects.map(project => project.id));
  for (const id of Object.keys(plan)) {
    if (!projectIds.has(id)) throw new Error('unknown_progress_project');
  }

  const projects = registry.projects.map(project => {
    const entry = Object.hasOwn(plan, project.id) ? plan[project.id] : undefined;
    const ids = new Set();
    const milestones = (entry?.milestones ?? []).map(milestone => {
      const { id, title, evidence, blocker } = milestone;
      if (!id || !title || ids.has(id) || (evidence && blocker)) {
        throw new Error('invalid_progress_milestone');
      }
      ids.add(id);
      if (!evidence) return { id, title, status: blocker ? 'blocked' : 'pending', blocker: blocker ?? null };
      const { run_id, commit, verified_at } = evidence;
      if (!Number.isSafeInteger(run_id) || run_id <= 0 ||
          !/^[a-f0-9]{40}$/.test(commit) || !Number.isFinite(Date.parse(verified_at))) {
        throw new Error('invalid_progress_evidence');
      }
      return {
        id,
        title,
        status: 'verified',
        evidence: {
          commit,
          verified_at,
          url: `https://github.com/${registry.primary_repository}/actions/runs/${run_id}`
        }
      };
    });

    const verified = milestones.filter(milestone => milestone.status === 'verified').length;
    return {
      id: project.id,
      name: project.name,
      registry_status: project.status,
      scope: entry?.scope ?? null,
      verified_milestones: verified,
      total_milestones: milestones.length,
      completion_percent: milestones.length ? Math.round(100 * verified / milestones.length) : null,
      milestones
    };
  });

  return { schema: 'tgg.projects.progress.v1', projects };
}
