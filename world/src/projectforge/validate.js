/**
 * Deterministic source checks and relative-import discovery.
 *
 * These checks are structural: balanced delimiters, terminated strings and
 * strict JSON parsing. They are not a compiler or a full parser, and the
 * receipts say so rather than claiming a build passed.
 */
import { languageOf } from './contracts.js';

const BRACKET_PAIRS = { '(': ')', '[': ']', '{': '}' };
const CLOSING = new Set(Object.values(BRACKET_PAIRS));
const CHECKED_LANGUAGES = new Set(['javascript', 'typescript', 'css']);

function positionOf(content, index) {
  const before = content.slice(0, Math.max(0, index));
  const lines = before.split('\n');
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

function issue(code, message, content, index) {
  return { code, message, ...positionOf(content, index) };
}

function scanDelimiters(content) {
  const issues = [];
  const stack = [];
  let quote = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;

  for (let index = 0; index < content.length; index += 1) {
    const char = content[index];
    const next = content[index + 1];
    if (lineComment) {
      if (char === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === '*' && next === '/') {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '/' && next === '/') {
      lineComment = true;
      index += 1;
      continue;
    }
    if (char === '/' && next === '*') {
      blockComment = true;
      index += 1;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      continue;
    }
    if (BRACKET_PAIRS[char]) {
      stack.push({ char, index });
      continue;
    }
    if (CLOSING.has(char)) {
      const open = stack.pop();
      if (!open || BRACKET_PAIRS[open.char] !== char) {
        issues.push(issue('unbalanced_bracket', `Unexpected "${char}".`, content, index));
        return issues;
      }
    }
  }

  if (quote) {
    issues.push(issue('unterminated_string', `Unterminated ${quote} string.`, content, content.length - 1));
  }
  if (blockComment) {
    issues.push(issue('unterminated_comment', 'Unterminated block comment.', content, content.length - 1));
  }
  const unclosed = stack.pop();
  if (unclosed) {
    issues.push(issue('unbalanced_bracket', `Unclosed "${unclosed.char}".`, content, unclosed.index));
  }
  return issues;
}

/** Validate one file. JSON is parsed strictly; script and CSS files are scanned. */
export function validateSource(path, content) {
  const language = languageOf(path);
  if (language === 'json') {
    try {
      JSON.parse(content);
      return { ok: true, issues: [], language, check: 'json-parse' };
    } catch (error) {
      return {
        ok: false,
        language,
        check: 'json-parse',
        issues: [{ code: 'invalid_json', message: String(error.message).slice(0, 240) }],
      };
    }
  }
  if (!CHECKED_LANGUAGES.has(language)) {
    return { ok: true, issues: [], language, check: 'skipped' };
  }
  const issues = scanDelimiters(content);
  return { ok: issues.length === 0, issues, language, check: 'structure-scan' };
}

const IMPORT_PATTERN = /(?:from\s*|require\s*\(\s*|import\s*\(\s*|import\s*)['"]([^'"]+)['"]/g;

/** Normalised relative import targets of one file, without extension resolution. */
export function relativeImports(path, content) {
  const found = new Set();
  for (const match of content.matchAll(IMPORT_PATTERN)) {
    const specifier = match[1];
    if (!specifier.startsWith('./') && !specifier.startsWith('../')) continue;
    const resolved = resolveRelative(path, specifier);
    if (resolved) found.add(resolved);
  }
  return [...found].sort();
}

export function resolveRelative(fromPath, specifier) {
  const segments = fromPath.split('/').slice(0, -1);
  for (const part of specifier.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (!segments.length) return null;
      segments.pop();
      continue;
    }
    segments.push(part);
  }
  return segments.join('/');
}

/** True when `dependency` refers to `target`, with or without an extension. */
export function refersTo(dependency, target) {
  if (dependency === target) return true;
  return target.startsWith(`${dependency}.`) && !target.slice(dependency.length + 1).includes('/');
}
