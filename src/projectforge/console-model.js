/**
 * ProjectForge Console model helpers.
 *
 * Pure functions behind the console: deterministic template selection, the
 * static preview document, and the read-only command console. Keeping them
 * here means the console's behaviour is testable without a DOM, and none of it
 * claims a build, a bundler or a model that is not there.
 */
import { validateSource } from './validate.js';

export const CONSOLE_COMMAND_HELP = Object.freeze([
  'help                 list commands',
  'ls                   list project files with versions',
  'cat <path>           show a file',
  'history <path>       show one file\'s versions',
  'validate             run the structural checks',
  'project              show the open project',
  'clear                clear this output',
]);

const APPLICATION_SIGNAL = /(dashboard|admin|portal|application|\bapp\b|react|component|login|sign[- ]?in|crud|form|table|search|playlist|profile|catalog|checkout)/i;
const PAGE_SIGNAL = /(landing|one[- ]page|\bpage\b|website|\bsite\b|brochure|portfolio)/i;

/** Deterministic template choice: keyword match, with the reason shown to the user. */
export function recommendTemplate(description = '') {
  const text = String(description || '').trim();
  if (!text) {
    return { template: 'static-site', reason: 'No description yet; static-site is the smallest starting point.' };
  }
  const application = text.match(APPLICATION_SIGNAL);
  if (application) {
    return {
      template: 'react-vite',
      reason: `"${application[0]}" reads as an application, which fits the React + Vite template.`,
    };
  }
  const page = text.match(PAGE_SIGNAL);
  if (page) {
    return {
      template: 'static-site',
      reason: `"${page[0]}" reads as a page or site, which fits the static-site template.`,
    };
  }
  return {
    template: 'static-site',
    reason: 'No application signals found; static-site is the smallest fit.',
  };
}

/** Root files first, then by depth and name. */
export function sortFilePaths(paths) {
  return [...paths].sort((left, right) => {
    const depth = left.split('/').length - right.split('/').length;
    if (depth !== 0) return depth;
    return left.toLowerCase().localeCompare(right.toLowerCase()) || left.localeCompare(right);
  });
}

function isComponentProject(files) {
  if (files.some((file) => /\.(jsx|tsx)$/.test(file.path))) return true;
  const manifest = files.find((file) => file.path === 'package.json');
  if (!manifest) return false;
  try {
    const parsed = JSON.parse(manifest.content);
    const dependencies = { ...(parsed.dependencies || {}), ...(parsed.devDependencies || {}) };
    return Boolean(dependencies.react || dependencies.vue || dependencies.svelte);
  } catch {
    return false;
  }
}

function normaliseHref(value) {
  return String(value).replace(/^\.?\//, '');
}

/**
 * Build one self-contained preview document from stored files. Only plain HTML
 * projects can be previewed: there is no bundler, no dev server and no
 * isolated execution in this build, and the caller is told that instead of
 * being shown a broken page.
 */
export function buildPreview(files = []) {
  const list = files.filter((file) => typeof file?.path === 'string' && typeof file?.content === 'string');
  const byPath = new Map(list.map((file) => [file.path, file.content]));
  if (!byPath.has('index.html')) {
    return { ok: false, html: null, inlined: [], reason: 'This project has no index.html, so there is no page to preview.' };
  }
  if (isComponentProject(list)) {
    return {
      ok: false,
      html: null,
      inlined: [],
      reason: 'React/JSX needs a bundler. No bundler, dev server or isolated execution is connected, so this console will not fake a preview.',
    };
  }

  const inlined = [];
  let html = byPath.get('index.html');
  html = html.replace(/<link\b[^>]*href=["']([^"']+)["'][^>]*>/gi, (match, href) => {
    const path = normaliseHref(href);
    if (!byPath.has(path)) return match;
    inlined.push(path);
    return `<style>\n${byPath.get(path)}\n</style>`;
  });
  html = html.replace(/<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (match, src) => {
    const path = normaliseHref(src);
    if (!byPath.has(path)) return match;
    inlined.push(path);
    return `<script>\n${byPath.get(path)}\n</script>`;
  });
  return { ok: true, html, inlined, reason: null };
}

function findFile(files, path) {
  const wanted = normaliseHref(String(path || '').trim());
  return files.find((file) => file.path === wanted) || null;
}

/**
 * Read-only command console. It answers from the open project's stored files;
 * it never executes a process, installs a dependency or runs a build.
 */
export function runConsoleCommand(line, { project = null, files = [], validation = null } = {}) {
  const input = String(line || '').trim();
  if (!input) return { lines: [], action: null };
  const [command, ...rest] = input.split(/\s+/);
  const argument = rest.join(' ');

  switch (command.toLowerCase()) {
    case 'help':
      return { lines: CONSOLE_COMMAND_HELP, action: null };
    case 'clear':
      return { lines: [], action: 'clear' };
    case 'ls':
      return {
        lines: sortFilePaths(files.map((file) => file.path)).map((path) => {
          const file = files.find((item) => item.path === path);
          return `${path}  v${file?.version ?? 1}`;
        }),
        action: null,
      };
    case 'cat': {
      const file = findFile(files, argument);
      if (!file) return { lines: [`cat: ${argument || '(missing path)'}: no such file`], action: null };
      const body = file.content.length > 4000
        ? `${file.content.slice(0, 4000)}\n… ${file.content.length - 4000} more characters`
        : file.content;
      return { lines: body.split('\n'), action: null };
    }
    case 'history': {
      const file = findFile(files, argument);
      if (!file) return { lines: [`history: ${argument || '(missing path)'}: no such file`], action: null };
      return {
        lines: (file.versions || []).map((version) => (
          `v${version.version}  ${version.createdAt}  ${version.mode || 'version'}  ${String(version.receiptId || '').slice(0, 18)}`
        )),
        action: null,
      };
    }
    case 'validate': {
      const results = validation || { files: files.map((file) => ({ path: file.path, ...validateSource(file.path, file.content) })) };
      const passed = results.files.every((file) => file.ok);
      return {
        lines: [
          `structural check: ${passed ? 'passed' : 'failed'} (not a build)`,
          ...results.files.map((file) => (
            `${file.ok ? 'ok  ' : 'FAIL'} ${file.path}${file.check ? `  [${file.check}]` : ''}`
          )),
          ...results.files.flatMap((file) => (file.issues || []).map((issue) => (
            `  ${file.path}:${issue.line ?? '?'}:${issue.column ?? '?'} ${issue.code} ${issue.message}`
          ))),
        ],
        action: null,
      };
    }
    case 'project':
      if (!project) return { lines: ['No project is open.'], action: null };
      return {
        lines: [
          `name      ${project.name}`,
          `id        ${project.id}`,
          `template  ${project.template}`,
          `status    ${project.status}`,
          `files     ${files.length}`,
        ],
        action: null,
      };
    default:
      return { lines: [`${command}: unknown command. Type "help".`], action: null };
  }
}
