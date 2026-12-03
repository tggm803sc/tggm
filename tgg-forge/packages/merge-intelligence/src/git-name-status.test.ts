import { describe, expect, it } from 'vitest';
import { parseGitNameStatus } from './index.js';

describe('parseGitNameStatus', () => {
  it('parses add, modify, delete, rename and copy records from git -z output', () => {
    const output = [
      'A', 'src/new.ts',
      'M', 'src/changed.ts',
      'D', 'src/deleted.ts',
      'R100', 'src/old.ts', 'src/renamed.ts',
      'C100', 'src/source.ts', 'src/copied.ts',
    ].join('\0') + '\0';
    expect(parseGitNameStatus(output)).toEqual([
      { path: 'src/new.ts', operation: 'add' },
      { path: 'src/changed.ts', operation: 'modify' },
      { path: 'src/deleted.ts', operation: 'delete' },
      { path: 'src/renamed.ts', previousPath: 'src/old.ts', operation: 'rename' },
      { path: 'src/copied.ts', operation: 'add' },
    ]);
  });

  it('rejects unsupported and truncated Git records', () => {
    expect(() => parseGitNameStatus('X\0file.ts\0')).toThrow(/unsupported/);
    expect(() => parseGitNameStatus('R100\0old.ts\0')).toThrow(/truncated/);
  });

  it('accepts empty output', () => {
    expect(parseGitNameStatus('')).toEqual([]);
  });

  it('rejects similarity scores outside Git’s 0–100 range', () => {
    expect(() => parseGitNameStatus('R101\\0old.ts\\0new.ts\\0')).toThrow(/unsupported/);
    expect(() => parseGitNameStatus('C999\\0source.ts\\0copy.ts\\0')).toThrow(/unsupported/);
  });
});
