/**
 * TGG Merge Intelligence
 * Component-aware merge strategies, conflict detection, dependency graphs.
 */

export interface Component {
  id: string;
  name: string;
  repository: string;
  dependencies: string[];
}

export interface Change {
  id: string;
  componentId: string;
  author: string;
  files: string[];
  additions: number;
  deletions: number;
}

export interface Conflict {
  file: string;
  type: 'content' | 'rename' | 'delete-modify' | 'dependency';
  ours?: Change;
  theirs?: Change;
  severity: 'low' | 'medium' | 'high';
}

export interface MergeRecommendation {
  safe: boolean;
  strategy: 'fast-forward' | 'squash' | 'rebase' | 'manual';
  conflicts: Conflict[];
  impactedComponents: string[];
  message: string;
}

export function buildDependencyGraph(
  components: Component[]
): Map<string, Set<string>> {
  const g = new Map<string, Set<string>>();
  for (const c of components) g.set(c.id, new Set(c.dependencies));
  return g;
}

export function computeImpact(componentId: string, components: Component[]): string[] {
  const graph = buildDependencyGraph(components);
  const impacted = new Set<string>([componentId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, deps] of graph) {
      if (impacted.has(id)) continue;
      for (const dep of deps) {
        if (impacted.has(dep)) {
          impacted.add(id);
          changed = true;
          break;
        }
      }
    }
  }
  return [...impacted];
}

export function detectConflicts(ours: Change[], theirs: Change[]): Conflict[] {
  const conflicts: Conflict[] = [];
  const theirsByFile = new Map<string, Change>();
  for (const t of theirs) for (const f of t.files) theirsByFile.set(f, t);
  for (const o of ours) {
    for (const f of o.files) {
      const t = theirsByFile.get(f);
      if (t && t.id !== o.id) {
        conflicts.push({ file: f, type: 'content', ours: o, theirs: t, severity: 'high' });
      }
    }
  }
  return conflicts;
}

export function recommendMerge(
  ours: Change[],
  theirs: Change[],
  components: Component[]
): MergeRecommendation {
  const conflicts = detectConflicts(ours, theirs);
  const impacted = new Set<string>();
  for (const c of [...ours, ...theirs]) {
    for (const id of computeImpact(c.componentId, components)) impacted.add(id);
  }
  if (conflicts.length > 0) {
    return {
      safe: false,
      strategy: 'manual',
      conflicts,
      impactedComponents: [...impacted],
      message: `${conflicts.length} conflict(s) require manual resolution`,
    };
  }
  if (impacted.size > 1) {
    return {
      safe: true,
      strategy: 'rebase',
      conflicts: [],
      impactedComponents: [...impacted],
      message: 'Rebase recommended due to cross-component impact',
    };
  }
  return {
    safe: true,
    strategy: 'squash',
    conflicts: [],
    impactedComponents: [...impacted],
    message: 'Safe to squash-merge',
  };
}