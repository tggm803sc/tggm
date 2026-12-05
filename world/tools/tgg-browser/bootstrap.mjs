#!/usr/bin/env node
/**
 * Bootstrap the TGG Browser Engine on a fresh clone.
 *
 * Installs Playwright's own Chromium and the system libraries it links against.
 * With root (or passwordless sudo) it uses `playwright install-deps`; without
 * root it downloads the same distribution packages and extracts them into
 * tools/tgg-browser/.runtime/rootfs, which src/runtime.mjs puts on
 * LD_LIBRARY_PATH. It then writes the fontconfig file Chromium needs and proves
 * the browser can render text.
 *
 *   node tools/tgg-browser/bootstrap.mjs [--check] [--force]
 *
 * Nothing paid is downloaded: this is the open-source Chromium Playwright manages.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOTFS = join(HERE, '.runtime', 'rootfs');
const MARKER = join(ROOTFS, '.complete');
const args = new Set(process.argv.slice(2));
const checkOnly = args.has('--check');
const force = args.has('--force');

// The libraries Chromium needs on Debian/Ubuntu. Names differ across releases
// (libasound2 → libasound2t64), so each candidate is checked before use.
const CANDIDATES = [
  'libnss3', 'libnspr4', 'libatk1.0-0', 'libatk-bridge2.0-0', 'libatspi2.0-0',
  'libcups2', 'libdrm2', 'libgbm1', 'libxkbcommon0', 'libxcomposite1',
  'libxdamage1', 'libxfixes3', 'libxrandr2', 'libpango-1.0-0', 'libcairo2',
  'libasound2', 'libasound2t64', 'libglib2.0-0', 'libx11-6', 'libxcb1',
  'libxext6', 'libxrender1', 'libxi6', 'libxtst6', 'libexpat1',
  'fonts-liberation', 'fonts-dejavu-core',
];

function run(command, argv, options = {}) {
  return execFileSync(command, argv, { stdio: 'inherit', ...options });
}

function quiet(command, argv, options = {}) {
  try {
    return execFileSync(command, argv, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options }).trim();
  } catch {
    return null;
  }
}

function isRoot() {
  return typeof process.getuid === 'function' && process.getuid() === 0;
}

function hasSudo() {
  return quiet('sudo', ['-n', 'true']) !== null;
}

let runtime = null;

async function ensureChromium() {
  runtime = await import('./src/runtime.mjs');
  const { chromiumExecutable } = runtime;
  const executable = chromiumExecutable();
  if (existsSync(executable)) {
    console.log(`chromium: ${executable}`);
    return executable;
  }
  if (checkOnly) throw new Error(`Chromium is missing at ${executable}; run without --check to install it.`);
  console.log('chromium: installing Playwright Chromium…');
  run('npx', ['playwright', 'install', 'chromium']);
  const installed = chromiumExecutable();
  if (!existsSync(installed)) throw new Error('Playwright reported success but the Chromium executable is still missing.');
  return installed;
}

function missingLibraries(executable) {
  const { localLibraryPath } = runtime;
  const env = { ...process.env };
  const libs = localLibraryPath();
  if (libs) env.LD_LIBRARY_PATH = [libs, env.LD_LIBRARY_PATH].filter(Boolean).join(':');
  const out = quiet('ldd', [executable], { env }) || '';
  return out.split('\n').filter((line) => /not found/.test(line)).map((line) => line.trim().split(' ')[0]);
}

function aptOptions(state) {
  const lists = join(state, 'lists');
  const cache = join(state, 'cache');
  const dpkg = join(state, 'dpkg');
  mkdirSync(join(lists, 'partial'), { recursive: true });
  mkdirSync(join(cache, 'archives', 'partial'), { recursive: true });
  mkdirSync(dpkg, { recursive: true });
  if (existsSync('/var/lib/dpkg/status')) writeFileSync(join(dpkg, 'status'), readFileSync('/var/lib/dpkg/status'));
  const sources = ['/etc/apt/sources.list', '/etc/apt/sources.list.d/ubuntu.sources', '/etc/apt/sources.list.d/debian.sources']
    .find((file) => existsSync(file));
  return [
    `-o`, `Dir::State::lists=${lists}`,
    `-o`, `Dir::Cache=${cache}`,
    `-o`, `Dir::State::status=${join(dpkg, 'status')}`,
    ...(sources ? ['-o', `Dir::Etc::sourcelist=${sources}`, '-o', 'Dir::Etc::sourceparts=/dev/null'] : []),
    `-o`, 'Debug::NoLocking=1',
  ];
}

function installWithApt(state) {
  const opts = aptOptions(state);
  run('apt-get', [...opts, 'update', '-qq']);
  const available = CANDIDATES.filter((name) => quiet('apt-cache', [...opts, 'show', name]) !== null);
  if (!available.length) throw new Error('apt found none of the Chromium runtime packages.');
  const plan = quiet('apt-get', [...opts, '-s', 'install', '--no-install-recommends', ...available]) || '';
  const packages = [...new Set(plan.split('\n').filter((line) => /^Inst /.test(line)).map((line) => line.split(' ')[1]))];
  if (!packages.length) throw new Error('apt produced an empty install plan.');
  console.log(`rootfs: ${packages.length} packages → ${ROOTFS}`);
  const debs = join(state, 'debs');
  mkdirSync(debs, { recursive: true });
  writeFileSync(join(state, 'packages.txt'), packages.join('\n'));
  run('bash', ['-c', `xargs -a ${JSON.stringify(join(state, 'packages.txt'))} -n 20 apt-get ${opts.map((part) => JSON.stringify(part)).join(' ')} download -qq`], { cwd: debs });
  const files = quiet('bash', ['-c', `ls ${JSON.stringify(debs)}/*.deb`]) || '';
  mkdirSync(ROOTFS, { recursive: true });
  for (const deb of files.split('\n').filter(Boolean)) run('dpkg-deb', ['-x', deb, ROOTFS]);
  writeFileSync(MARKER, `${new Date().toISOString()} ${packages.length} packages\n`);
}

function installWithDeps() {
  const sudo = isRoot() ? null : 'sudo';
  const argv = ['playwright', 'install-deps', 'chromium'];
  if (sudo) run(sudo, ['-n', 'npx', ...argv]);
  else run('npx', argv);
}

async function verify() {
  const { launchEnv, chromiumArgs, chromiumExecutable } = runtime;
  const { chromium } = await import('playwright');
  // Playwright validates host libraries using this process's environment, not
  // the env handed to the browser, so export the extracted root first.
  const env = launchEnv();
  if (env.LD_LIBRARY_PATH) process.env.LD_LIBRARY_PATH = env.LD_LIBRARY_PATH;
  if (env.FONTCONFIG_FILE) process.env.FONTCONFIG_FILE = env.FONTCONFIG_FILE;
  const browser = await chromium.launch({ executablePath: chromiumExecutable(), args: chromiumArgs(), env });
  try {
    const page = await browser.newPage();
    await page.setContent('<main style="font:16px sans-serif">TGG browser ready</main>');
    const text = (await page.locator('main').innerText()).trim();
    if (!text.includes('TGG browser ready')) throw new Error('Chromium launched but did not render text.');
    return text;
  } finally {
    await browser.close();
  }
}

async function main() {
  const executable = await ensureChromium();
  // The font configuration is required even for --check: Chromium aborts the
  // renderer without it, which would look like a library problem.
  runtime.prepareRuntime();
  const missing = missingLibraries(executable);
  if (!missing.length) {
    console.log('libraries: all present');
  } else if (checkOnly) {
    throw new Error(`missing libraries: ${missing.join(', ')}`);
  } else if (!force && existsSync(MARKER)) {
    console.log(`libraries: using extracted rootfs at ${ROOTFS} (system still misses ${missing.join(', ')})`);
  } else if (isRoot() || hasSudo()) {
    console.log(`libraries: installing system packages for ${missing.join(', ')}`);
    installWithDeps();
  } else {
    console.log(`libraries: no root — extracting packages locally (${missing.join(', ')})`);
    installWithApt(mkdtempSync(join(tmpdir(), 'tgg-browser-')));
  }

  const { prepareRuntime } = await import('./src/runtime.mjs');
  const { conf } = prepareRuntime();
  console.log(`fonts: ${conf}`);

  const rendered = await verify();
  console.log(`verified: Chromium renders "${rendered}" with text shaping and local libraries`);
}

main().catch((error) => {
  console.error(`bootstrap failed: ${error.message}`);
  process.exitCode = 1;
});
