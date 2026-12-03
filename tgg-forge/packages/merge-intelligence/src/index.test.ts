import { describe, it, expect } from 'vitest';
import { buildDependencyGraph, computeImpact, detectConflicts, recommendMerge, validateDependencyGraph } from './index.js';

const components = [
  { id: 'core', name: 'Core', repository: 'tggm', dependencies: [] },
  { id: 'world', name: 'World', repository: 'tggm', dependencies: ['core'] },
  { id: 'ui', name: 'UI', repository: 'tggm', dependencies: ['world'] },
];

describe('Merge Intelligence', () => {
  it('builds a dependency graph', () => {
    const g = buildDependencyGraph(components);
    expect(g.get('world')).toEqual(new Set(['core']));
  });

  it('validates unknown dependencies and dependency cycles', () => {
    expect(validateDependencyGraph([
      { id: 'a', name: 'A', repository: 'tggm', dependencies: ['missing'] },
    ])).toEqual(expect.arrayContaining([expect.stringContaining('unknown dependency')]));
    expect(validateDependencyGraph([
      { id: 'a', name: 'A', repository: 'tggm', dependencies: ['b'] },
      { id: 'b', name: 'B', repository: 'tggm', dependencies: ['a'] },
    ])).toEqual(expect.arrayContaining([expect.stringContaining('dependency cycle')]));
  });

  it('refuses a merge when the component dependency graph is invalid', () => {
    const invalid = [{ id: 'core', name: 'Core', repository: 'tggm', dependencies: ['missing'] }];
    const result = recommendMerge([], [], invalid);
    expect(result.safe).toBe(false);
    expect(result.strategy).toBe('manual');
    expect(result.conflicts[0].type).toBe('dependency');
  });

  it('computes transitive impact', () => {
    expect(computeImpact('core', components)).toEqual(
      expect.arrayContaining(['core', 'world', 'ui'])
    );
    expect(computeImpact('ui', components)).toEqual(['ui']);
  });

  it('detects same-file conflicts', () => {
    const ours = [{ id: 'a', componentId: 'core', author: 'kilo', files: ['x.ts'], additions: 1, deletions: 0 }];
    const theirs = [{ id: 'b', componentId: 'core', author: 'freebuff', files: ['x.ts'], additions: 1, deletions: 1 }];
    const c = detectConflicts(ours, theirs);
    expect(c).toHaveLength(1);
    expect(c[0].severity).toBe('high');
  });

  it('detects delete-modify conflicts from explicit Git operation metadata', () => {
    const ours = [{
      id: 'delete-a', componentId: 'core', author: 'kilo', files: ['src/a.ts'],
      fileChanges: [{ path: 'src/a.ts', operation: 'delete' as const }], additions: 0, deletions: 10,
    }];
    const theirs = [{
      id: 'modify-a', componentId: 'core', author: 'freebuff', files: ['src/a.ts'],
      fileChanges: [{ path: 'src/a.ts', operation: 'modify' as const }], additions: 3, deletions: 1,
    }];
    expect(detectConflicts(ours, theirs).map((conflict) => conflict.type)).toEqual(['delete-modify']);
  });

  it('detects rename collisions against edits to the old path', () => {
    const ours = [{
      id: 'rename-a', componentId: 'core', author: 'kilo', files: ['src/new.ts'],
      fileChanges: [{ path: 'src/new.ts', previousPath: 'src/old.ts', operation: 'rename' as const }],
      additions: 1, deletions: 1,
    }];
    const theirs = [{
      id: 'edit-old', componentId: 'core', author: 'freebuff', files: ['src/old.ts'],
      additions: 2, deletions: 0,
    }];
    expect(detectConflicts(ours, theirs).map((conflict) => conflict.type)).toContain('rename');
  });

  it('requires previousPath for explicit renames', () => {
    const changes = [{
      id: 'bad-rename', componentId: 'core', author: 'kilo', files: ['src/new.ts'],
      fileChanges: [{ path: 'src/new.ts', operation: 'rename' as const }],
      additions: 1, deletions: 1,
    }];
    expect(() => detectConflicts(changes, [])).toThrow(/requires previousPath/);
  });

  it('no conflict for disjoint files', () => {
    const ours = [{ id: 'a', componentId: 'core', author: 'kilo', files: ['a.ts'], additions: 1, deletions: 0 }];
    const theirs = [{ id: 'b', componentId: 'core', author: 'freebuff', files: ['b.ts'], additions: 1, deletions: 0 }];
    expect(detectConflicts(ours, theirs)).toHaveLength(0);
  });

  it('recommends manual on conflict', () => {
    const ours = [{ id: 'a', componentId: 'core', author: 'kilo', files: ['x.ts'], additions: 1, deletions: 0 }];
    const theirs = [{ id: 'b', componentId: 'core', author: 'freebuff', files: ['x.ts'], additions: 1, deletions: 0 }];
    const r = recommendMerge(ours, theirs, components);
    expect(r.safe).toBe(false);
    expect(r.strategy).toBe('manual');
  });

  it('recommends rebase on cross-component impact', () => {
    const ours = [{ id: 'a', componentId: 'core', author: 'kilo', files: ['a.ts'], additions: 1, deletions: 0 }];
    const theirs = [{ id: 'b', componentId: 'ui', author: 'freebuff', files: ['b.ts'], additions: 1, deletions: 0 }];
    const r = recommendMerge(ours, theirs, components);
    expect(r.safe).toBe(true);
    expect(r.strategy).toBe('rebase');
  });
  it('normalizes equivalent Git path spellings', () => {
    const ours = [{ id: 'a', componentId: 'core', author: 'kilo', files: ['src\\\\feature.ts'], additions: 1, deletions: 0 }];
    const theirs = [{ id: 'b', componentId: 'core', author: 'freebuff', files: ['./src//feature.ts'], additions: 1, deletions: 0 }];
    expect(detectConflicts(ours, theirs)).toHaveLength(1);
  });

  it('reports every overlapping change instead of silently overwriting one', () => {
    const ours = [{ id: 'a', componentId: 'core', author: 'kilo', files: ['src/a.ts'], additions: 1, deletions: 0 }];
    const theirs = [
      { id: 'b', componentId: 'core', author: 'freebuff', files: ['src/a.ts'], additions: 1, deletions: 0 },
      { id: 'c', componentId: 'world', author: 'agent', files: ['src/a.ts'], additions: 2, deletions: 0 },
    ];
    expect(detectConflicts(ours, theirs)).toHaveLength(2);
  });

  it('rejects paths that escape the repository root', () => {
    const ours = [{ id: 'a', componentId: 'core', author: 'kilo', files: ['../outside.ts'], additions: 1, deletions: 0 }];
    expect(() => detectConflicts(ours, [])).toThrow(/escapes repository root/);
  });


  it('rejects absolute POSIX and Windows paths instead of normalizing them into repository-relative paths', () => {
    const absolutePosix = [{ id: 'a', componentId: 'core', author: 'kilo', files: ['/etc/passwd'], additions: 1, deletions: 0 }];
    const absoluteWindows = [{ id: 'b', componentId: 'core', author: 'kilo', files: ['C:\\\\outside\\\\secret.ts'], additions: 1, deletions: 0 }];
    expect(() => detectConflicts(absolutePosix, [])).toThrow(/absolute path/);
    expect(() => detectConflicts(absoluteWindows, [])).toThrow(/absolute path/);
  });
});