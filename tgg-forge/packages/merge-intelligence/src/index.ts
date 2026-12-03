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

export interface FileChange {
  path: string;
  operation: 'add' | 'modify' | 'delete' | 'rename';
  /** Required for rename; identifies the previous repository path. */
  previousPath?: string;
}

export interface Change {
  id: string;
  componentId: string;
  author: string;
  files: string[];
  /** Optional Git-aware operation metadata; legacy files default to modify. */
  fileChanges?: FileChange[];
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
  const normalized = file.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[A-Za-z]:\//.test(normalized)) {
    throw new Error(\`absolute path is not allowed in repository changes: \${file}\`);
  }
  const parts: string[] = [];
  for (const part of normalized.split('/')) {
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

function changePaths(change: Change): Map<string, FileChange['operation']> {
  const paths = new Map<string, FileChange['operation']>();
  for (const file of change.files) paths.set(normalizeRepoPath(file), 'modify');
  for (const fileChange of change.fileChanges ?? []) {
    const file = normalizeRepoPath(fileChange.path);
    paths.set(file, fileChange.operation);
    if (fileChange.operation === 'rename') {
      if (!fileChange.previousPath) throw new Error(`rename metadata for ${file} requires previousPath`);
      paths.set(normalizeRepoPath(fileChange.previousPath), 'rename');
    }
  }
  return paths;
}


/**
 * Parse Git's NUL-delimited --name-status output into explicit file operations.
 * Use: git diff --name-status -z <base>...<head>
 */
export function parseGitNameStatus(output: string): FileChange[] {
  if (!output) return [];
  const tokens = output.split('\0');
  if (tokens[tokens.length - 1] === '') tokens.pop();
  const changes: FileChange[] = [];
  for (let index = 0; index < tokens.length;) {
    const status = tokens[index++];
    if (!status || !/^(?:[AMDT]|R(?:100|[1-9]?\d)|C(?:100|[1-9]?\d))$/.test(status)) {
      throw new Error(`unsupported Git name-status token: ${status}`);
    }
    if (status.startsWith('R')) {
      const previousPath = tokens[index++];
      const path = tokens[index++];
      if (!previousPath || !path) throw new Error('truncated Git rename record');
      changes.push({ path, previousPath, operation: 'rename' });
      continue;
    }
    if (status.startsWith('C')) {
      const sourcePath = tokens[index++];
      const path = tokens[index++];
      if (!sourcePath || !path) throw new Error('truncated Git copy record');
      changes.push({ path, operation: 'add' });
      continue;
    }
    const path = tokens[index++];
    if (!path) throw new Error('truncated Git file-change record');
    const operation: FileChange['operation'] =
      status === 'A' ? 'add' : status === 'D' ? 'delete' : 'modify';
    changes.push({ path, operation });
  }
  return changes;
}

export function detectConflicts(ours: Change[], theirs: Change[]): Conflict[] {
  const conflicts: Conflict[] = [];
  const seen = new Set<string>();
  for (const oursChange of ours) {
    const oursPaths = changePaths(oursChange);
    for (const theirsChange of theirs) {
      if (oursChange.id === theirsChange.id) continue;
      const theirsPaths = changePaths(theirsChange);
      for (const [file, oursOperation] of oursPaths) {
        const theirsOperation = theirsPaths.get(file);
        if (!theirsOperation) continue;
        const type: Conflict['type'] =
          (oursOperation === 'delete' && theirsOperation !== 'delete') ||
          (theirsOperation === 'delete' && oursOperation !== 'delete')
            ? 'delete-modify'
            : oursOperation === 'rename' || theirsOperation === 'rename'
              ? 'rename'
              : 'content';
        const key = `${type}:${file}:${oursChange.id}:${theirsChange.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        conflicts.push({
          file,
          type,
          ours: oursChange,
          theirs: theirsChange,
          severity: 'high',
        });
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