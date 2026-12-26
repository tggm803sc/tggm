/**
 * TGG Auto Suite 2027 - read-only GitHub integration.
 * Every call is a read. The module never merges, pushes, creates or edits.
 * Uses the local free GitHub CLI (gh) when available; injectable for tests.
 */
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {loadOwnership, summarizeBranches} from './ownership.mjs';

const execFileAsync = promisify(execFile);
export const DEFAULT_REPO = 'tggm803sc/tggm';
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export async function defaultRunGh(args, {timeoutMs = 20000} = {}) {
  try {
    const {stdout} = await execFileAsync('gh', args, {
      timeout: timeoutMs,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
      env: {...process.env, GH_PROMPT_DISABLED: '1'},
    });
    return String(stdout || '');
  } catch (error) {
    if (error?.code === 'ENOENT') throw new Error('gh_not_available');
    throw new Error('gh_read_failed:' + String(error?.message || error).split('\n')[0].slice(0, 160));
  }
}

function safeRepo(repo) {
  const value = String(repo || DEFAULT_REPO);
  if (!REPO_RE.test(value)) throw new Error('invalid_repo');
  return value;
}

export async function getRepoInfo({repo = DEFAULT_REPO, runGh = defaultRunGh} = {}) {
  const target = safeRepo(repo);
  const text = await runGh(['repo', 'view', target, '--json', 'nameWithOwner,defaultBranchRef,isPrivate,url']);
  const data = JSON.parse(text);
  return {
    repo: data.nameWithOwner || target,
    defaultBranch: data.defaultBranchRef?.name || null,
    isPrivate: data.isPrivate === true,
    url: data.url || null,
    readOnly: true,
  };
}

export async function listBranches({repo = DEFAULT_REPO, runGh = defaultRunGh} = {}) {
  const target = safeRepo(repo);
  const text = await runGh(['api', '--paginate', 'repos/' + target + '/branches?per_page=100', '--jq', '.[].name']);
  const branches = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return branches;
}

export async function listRecentRuns({repo = DEFAULT_REPO, limit = 8, runGh = defaultRunGh} = {}) {
  const target = safeRepo(repo);
  const n = Math.max(1, Math.min(30, Number(limit) || 8));
  const text = await runGh(['run', 'list', '-R', target, '-L', String(n), '--json', 'databaseId,workflowName,status,conclusion,headSha,createdAt']);
  const data = JSON.parse(text);
  if (!Array.isArray(data)) throw new Error('github_run_list_invalid');
  return data;
}

export async function githubStatus({repo = DEFAULT_REPO, runGh = defaultRunGh, registry = loadOwnership(), includeBranches = true} = {}) {
  try {
    const info = await getRepoInfo({repo, runGh});
    const [runs, branches] = await Promise.all([
      listRecentRuns({repo, runGh}),
      includeBranches ? listBranches({repo, runGh}) : Promise.resolve(null),
    ]);
    const branchSummary = branches ? summarizeBranches(branches, registry) : null;
    return {
      ok: true,
      service: 'tgg-auto',
      source: 'gh-cli-read-only',
      repo: info.repo,
      defaultBranch: info.defaultBranch,
      isPrivate: info.isPrivate,
      url: info.url,
      writesAllowed: false,
      readOnly: true,
      recentRuns: runs.map((run) => ({
        id: run.databaseId,
        workflow: run.workflowName,
        status: run.status,
        conclusion: run.conclusion,
        headSha: String(run.headSha || ''),
        createdAt: run.createdAt,
      })),
      branches: branchSummary,
    };
  } catch (error) {
    return {
      ok: false,
      service: 'tgg-auto',
      source: 'gh-cli-read-only',
      writesAllowed: false,
      readOnly: true,
      error: String(error?.message || error).slice(0, 240),
    };
  }
}

export async function branchOwnershipReport({repo = DEFAULT_REPO, runGh = defaultRunGh, registry = loadOwnership()} = {}) {
  try {
    const branches = await listBranches({repo, runGh});
    return {ok: true, repo: safeRepo(repo), readOnly: true, writesAllowed: false, ...summarizeBranches(branches, registry)};
  } catch (error) {
    return {ok: false, repo: safeRepo(repo), readOnly: true, writesAllowed: false, error: String(error?.message || error).slice(0, 240)};
  }
}
