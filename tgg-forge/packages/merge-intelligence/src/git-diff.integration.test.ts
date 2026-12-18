import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { detectConflicts, parseGitNameStatus } from './index.js';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

function git(root: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

describe('real Git diff integration', () => {
  it('parses staged add, modify, delete and rename records from Git -z output', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'tgg-merge-git-'));
    roots.push(root);
    git(root, 'init', '--quiet');
    git(root, 'config', 'user.email', 'tgg-forge-test@example.invalid');
    git(root, 'config', 'user.name', 'TGG FORGE test');

    await mkdir(path.join(root, 'src'), { recursive: true });
    await writeFile(path.join(root, 'src', 'old name.ts'), 'rename me\n');
    await writeFile(path.join(root, 'src', 'delete.ts'), 'delete me\n');
    await writeFile(path.join(root, 'src', 'modify.ts'), 'before\n');
    git(root, 'add', '-A');
    git(root, 'commit', '--quiet', '-m', 'baseline');

    await rename(path.join(root, 'src', 'old name.ts'), path.join(root, 'src', 'new name.ts'));
    await rm(path.join(root, 'src', 'delete.ts'));
    await writeFile(path.join(root, 'src', 'modify.ts'), 'after\n');
    await writeFile(path.join(root, 'src', 'added file.ts'), 'new\n');
    git(root, 'add', '-A');

    const raw = git(root, 'diff', '--cached', '--name-status', '-z', '--find-renames', 'HEAD');
    const changes = parseGitNameStatus(raw);

    expect(changes).toEqual(expect.arrayContaining([
      { path: 'src/new name.ts', previousPath: 'src/old name.ts', operation: 'rename' },
      { path: 'src/delete.ts', operation: 'delete' },
      { path: 'src/modify.ts', operation: 'modify' },
      { path: 'src/added file.ts', operation: 'add' },
    ]));

    const renameChange = {
      id: 'rename-branch', componentId: 'editor', author: 'test',
      files: [], fileChanges: changes.filter((change) => change.operation === 'rename'),
      additions: 1, deletions: 1,
    };
    const competingChange = {
      id: 'other-branch', componentId: 'editor', author: 'test',
      files: ['src/new name.ts'], additions: 1, deletions: 0,
    };
    expect(detectConflicts([renameChange], [competingChange]).some(
      (conflict) => conflict.type === 'rename' && conflict.file === 'src/new name.ts',
    )).toBe(true);
  });
});
