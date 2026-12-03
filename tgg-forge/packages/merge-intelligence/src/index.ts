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

/** Returns structural dependency errors (unknown nodes, duplicate IDs and cycles). */
export function validateDependencyGraph(components: Component[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const component of components) {
    if (!component.id.trim()) errors.push('component id must not be empty');
    if (ids.has(component.id)) errors.push(`duplicate component id: ${component.id}`);
    ids.add(component.id);
  }
  const graph = buildDependencyGraph(components);
  for (const [id, dependencies] of graph) {
    for (const dependency of dependencies) {
      if (!ids.has(dependency)) errors.push(`unknown dependency ${dependency} referenced by ${id}`);
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string): void => {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      errors.push(`dependency cycle detected at ${id}`);
      return;
    }
    visiting.add(id);
    for (const dependency of graph.get(id) ?? []) {
      if (graph.has(dependency)) visit(dependency);
    }
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of graph.keys()) visit(id);
  return [...new Set(errors)];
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

function normalizeRepoPath(file: string): string {
  // Git paths use forward slashes. Normalize equivalent ./ and repeated
  // separators without lowercasing: case sensitivity is repository-dependent.
  const parts: string[] = [];
  for (const part of file.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (parts.length === 0) throw new Error(`path escapes repository root: ${file}`);
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  if (parts.length === 0) throw new Error('change file path must identify a file');
  return parts.join('/');
}

export function detectConflicts(ours: Change[], theirs: Change[]): Conflict[] {
  const conflicts: Conflict[] = [];
  const theirsByFile = new Map<string, Change[]>();
  for (const change of theirs) {
    for (const file of change.files) {
      const normalized = normalizeRepoPath(file);
      const matches = theirsByFile.get(normalized) ?? [];
      matches.push(change);
      theirsByFile.set(normalized, matches);
    }
  }
  for (const oursChange of ours) {
    for (const file of oursChange.files) {
      const normalized = normalizeRepoPath(file);
      for (const theirsChange of theirsByFile.get(normalized) ?? []) {
        if (theirsChange.id !== oursChange.id) {
          conflicts.push({
            file: normalized,
            type: 'content',
            ours: oursChange,
            theirs: theirsChange,
            severity: 'high',
          });
        }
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
  const graphErrors = validateDependencyGraph(components);
  if (graphErrors.length > 0) {
    conflicts.push({
      file: 'component-dependency-graph',
      type: 'dependency',
      severity: 'high',
    });
  }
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
      message: graphErrors.length > 0
        ? `Invalid dependency graph: ${graphErrors.join('; ')}`
        : `${conflicts.length} conflict(s) require manual resolution`,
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