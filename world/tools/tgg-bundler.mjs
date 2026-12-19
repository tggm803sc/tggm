#!/usr/bin/env node
// TGG's supported Vite entry point. No GPU use, no live-server takeover.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PRIVATE_NAMES = new Set(['save', 'saves', 'savegames', 'save-games', 'checkpoints', 'builder-workspaces',
  '.tgg', '.tgg-server', '.tgg-studio-qa', 'qa-state', 'secrets', 'artifacts', '.git', 'face-scan-kit']);
const cleanPart = part => part.toLowerCase().replace(/[. ]+$/g, '');
const denied = [
  '**/.env*', '**/.git/**', '**/.npmrc', '**/*.{crt,pem,key}', '**/public/[Mm][Uu][Ss][Ii][Cc]/**',
  '**/audio/tgg-catalog/**', '**/face-scan-kit/**', '**/save/**', '**/saves/**', '**/savegames/**',
  '**/save-games/**', '**/checkpoints/**', '**/builder-workspaces/**', '**/qa-state/**',
  '**/.tgg/**', '**/.tgg-server/**', '**/.tgg-studio-qa/**', '**/secrets/**', '**/artifacts/**',
  '**/studio-cloud/data/**',
];

function pathParts(value) {
  return value.replace(/\\/g, '/').split('/').filter(Boolean).map(cleanPart);
}
export function isPrivatePath(value) {
  const parts = pathParts(value);
  return parts.some((p, i) => PRIVATE_NAMES.has(p) || p.startsWith('.env') || p === '.npmrc' ||
    /\.(pem|crt|key)$/.test(p) || (p === 'music' && (i === 0 || parts[i - 1] === 'public' || parts[i - 1] === 'dist')) ||
    (p === 'tgg-catalog' && parts[i - 1] === 'audio') ||
    (p === 'data' && parts[i - 1] === 'studio-cloud'));
}

export function parseCommand(args) {
  const [command, ...options] = args;
  if (!['dev', 'build', 'preview'].includes(command)) throw new Error('Use npm run dev, build, or preview.');
  let port = command === 'dev' ? 5173 : 3000;
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    if (command === 'build') throw new Error('Build overrides are not supported.');
    if (opt === '--strictPort' || opt === '--strict-port') continue;
    if (opt === '--host' && options[i + 1] === '127.0.0.1') { i++; continue; }
    if (opt === '--port') {
      const val = options[++i];
      if (!/^\d+$/.test(val || '')) throw new Error('Invalid port.');
      port = Number(val);
      if (port < 1024 || port > 65535 || port === 4173) throw new Error('Invalid or reserved port (4173 is live).');
      continue;
    }
    throw new Error('Unsupported option; only loopback host, strictPort and a non-live port are allowed.');
  }
  return { command, port };
}

export function assertSafeTree(root) {
  if (!existsSync(root)) return;
  function visit(dir, rel = '') {
    const info = lstatSync(dir);
    if (info.isSymbolicLink()) throw new Error('A symlink is not a safe build asset.');
    if (rel && isPrivatePath(rel)) throw new Error('Private path in release output; use an isolated clean directory.');
    if (info.isDirectory()) {
      for (const entry of readdirSync(dir)) visit(join(dir, entry), rel ? rel + '/' + entry : entry);
    } else if (!info.isFile()) throw new Error('Non-file build asset refused.');
  }
  visit(root);
}

export function stagePublic(source, destination) {
  mkdirSync(destination, { recursive: true });
  if (!existsSync(source)) return;
  if (lstatSync(source).isSymbolicLink()) throw new Error('Symlinked public root refused.');
  cpSync(source, destination, {
    recursive: true,
    filter(path) {
      const rel = relative(source, path);
      if (rel && isPrivatePath(rel)) return false;
      const info = lstatSync(path);
      if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile())) throw new Error('Unsafe public asset alias refused.');
      return true;
    },
  });
  assertSafeTree(destination);
}

export function validateManifest(manifest, lock) {
  const expected = { vite: '6.4.6', esbuild: '0.25.12' };
  for (const [name, version] of Object.entries(expected)) {
    if (manifest.devDependencies?.[name] !== version || lock.packages?.['']?.devDependencies?.[name] !== version ||
      lock.packages?.['node_modules/' + name]?.version !== version) throw new Error('Unverified bundler dependency manifest: ' + name);
    for (const [path, item] of Object.entries(lock.packages || {})) {
      if (path.endsWith('/node_modules/' + name) && item.version !== version) throw new Error('Unexpected nested bundler version: ' + name);
    }
  }
}

export function validateAudit(result) {
  if (result.error || result.status !== 0) throw new Error('npm audit did not pass; build/server blocked.');
  let report;
  try { report = JSON.parse(result.stdout); } catch { throw new Error('Invalid npm audit receipt; build/server blocked.'); }
  if (report.error || report.metadata?.vulnerabilities?.total !== 0) throw new Error('npm audit must show zero vulnerabilities.');
  return 0;
}

function audit(root) {
  validateManifest(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')),
    JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')));
  for (const name of ['vite', 'esbuild']) {
    const installed = JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8'));
    const expected = name === 'vite' ? '6.4.6' : '0.25.12';
    if (installed.version !== expected) throw new Error('Installed dependency differs from the approved lock: ' + name);
  }
  const npm = process.env.npm_execpath;
  if (!npm || !existsSync(npm)) throw new Error('Use npm run so TGG can verify the dependency audit.');
  validateAudit(spawnSync(process.execPath, [npm, 'audit', '--package-lock-only', '--audit-level=low', '--json'], {
    cwd: root, encoding: 'utf8', timeout: 120000, maxBuffer: 4 * 1024 * 1024, windowsHide: true,
  }));
  console.log('TGG bundler dependency receipt: 0 vulnerabilities (registry npm audit).');
}

function isWithin(root, path) {
  const offset = relative(root, path);
  return offset === '' || (!isAbsolute(offset) && offset !== '..' && !offset.startsWith('..' + sep));
}
function physicalPath(path) {
  if (existsSync(path)) return realpathSync(path);
  const parent = dirname(path);
  return parent === path ? path : resolve(physicalPath(parent), relative(parent, path));
}

export function requestPath(raw) {
  let path = String(raw || '/').split(/[?#]/, 1)[0];
  if (!path.startsWith('/')) throw new Error('Invalid request path.');
  for (let i = 0; i < 5 && path.includes('%'); i++) path = decodeURIComponent(path);
  if (path.includes('%') || /[\x00-\x1f\\]/.test(path) ||
    path.split('/').some(p => p === '..' || p === '.' || /[. ]$/.test(p))) throw new Error('Invalid request path.');
  return path;
}

export function guardRequest(raw, host, root, allow) {
  if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(host || '')) return false;
  try {
    const path = requestPath(raw);
    if (path.startsWith('/@fs/')) {
      let absolute = path.slice(4);
      if (process.platform === 'win32' && /^\/[a-z]:\//i.test(absolute)) absolute = absolute.slice(1);
      if (!isAbsolute(absolute)) return false;
      const actual = physicalPath(absolute);
      return !isPrivatePath(relative(root, actual)) && allow.some(dir => isWithin(physicalPath(dir), actual));
    }
    if (isPrivatePath(path) || /^\/public(?:\/|$)/i.test(path)) return false;
    if (path === '/') return true;
    // Block public-root aliases and symlinks in ordinary Vite source requests.
    const candidate = resolve(root, '.' + path);
    if (existsSync(candidate)) {
      const actual = physicalPath(candidate);
      if (!allow.some(dir => isWithin(physicalPath(dir), actual)) || isPrivatePath(relative(root, actual))) return false;
    }
    return true;
  } catch { return false; }
}

export function sourceGuard(root, allow, requestRoot = root) {
  function middleware(server) {
    server.middlewares.use((req, res, next) => {
      if (guardRequest(req.url, req.headers.host, requestRoot, allow)) return next();
      res.statusCode = 403;
      res.end('TGG private path or host refused');
    });
  }
  return {
    name: 'tgg-bundler-private-paths',
    enforce: 'pre',
    configureServer: middleware,
    configurePreviewServer: middleware,
    load(id) {
      if (id.startsWith('\0')) return;
      const path = id.split(/[?#]/, 1)[0];
      if (isAbsolute(path) && (isPrivatePath(relative(root, path)) || isPrivatePath(relative(root, physicalPath(path)))))
        throw new Error('Local-only files cannot be imported into a TGG bundle.');
    },
  };
}

function allowPaths(root, staged) {
  return [join(root, 'src'), join(root, 'node_modules'), ...['animators-supervisor', 'game-studio', 'film-studio'].map(p => join(root, p)),
    ...readdirSync(root).filter(p => p.endsWith('.html')).map(p => join(root, p)), join(root, 'xbox_gamepad.mjs'), staged];
}

async function main() {
  const { command, port } = parseCommand(process.argv.slice(2));
  process.chdir(ROOT);
  audit(ROOT);
  // Private inputs are excluded before reading/copying them. The generated
  // runtime is written into the staged public tree, never the real public tree.
  const temp = mkdtempSync(join(tmpdir(), 'tgg-bundler-'));
  const cleanup = () => rmSync(temp, { recursive: true, force: true });
  let server;
  try {
    const publicDir = join(temp, 'public');
    const dist = join(ROOT, 'dist');
    assertSafeTree(dist);
    if (command !== 'preview') {
      stagePublic(join(ROOT, 'public'), publicDir);
      const { build } = await import('esbuild');
      await build({
        stdin: { contents: "import * as THREE from 'three'; import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; globalThis.THREE = THREE; globalThis.GLTFLoader = GLTFLoader;", resolveDir: ROOT, sourcefile: 'game-runtime-entry.js' },
        bundle: true, minify: true, format: 'iife', target: ['es2020'], outfile: join(publicDir, 'game-runtime.js'), legalComments: 'none',
      });
    }
    const allow = command === 'preview' ? [dist] : allowPaths(ROOT, publicDir);
    const config = {
      root: ROOT, configFile: join(ROOT, 'vite.config.js'), publicDir: command === 'preview' ? false : publicDir,
      plugins: [sourceGuard(ROOT, allow, command === 'preview' ? dist : ROOT)],
      server: { host: '127.0.0.1', port, strictPort: true, fs: { strict: true, allow, deny: denied } },
      preview: { host: '127.0.0.1', port, strictPort: true },
    };
    const vite = await import('vite');
    if (command === 'build') {
      // A sibling stage permits rename on Windows and protects the prior dist
      // from a failed build. Only a verified generated output is replaced.
      const output = mkdtempSync(join(ROOT, '.tgg-bundler-output-'));
      const backup = join(output, 'prior');
      const next = join(output, 'next');
      try {
        await vite.build({ ...config, build: { outDir: next, emptyOutDir: true } });
        assertSafeTree(next);
        for (const p of ['index.html', 'world.html', 'game-runtime.js']) {
          if (!lstatSync(join(next, p)).isFile()) throw new Error('Required build entry missing.');
        }
        assertSafeTree(dist);
        if (existsSync(dist)) renameSync(dist, backup);
        try { renameSync(next, dist); }
        catch (error) { if (existsSync(backup)) renameSync(backup, dist); throw error; }
        console.log('TGG bundler receipt: staged output manifest passed; dist updated.');
      } finally {
        // If rollback itself failed, retain rather than delete the prior dist.
        if (existsSync(backup) && !existsSync(dist)) console.error('Prior dist retained in isolated build stage.');
        else rmSync(output, { recursive: true, force: true });
      }
      cleanup();
      return;
    }
    if (command === 'preview' && !existsSync(join(dist, 'world.html'))) throw new Error('Run the verified build before preview.');
    server = command === 'dev' ? await vite.createServer(config) : await vite.preview(config);
    if (command === 'dev') await server.listen();
    server.printUrls();
    const stop = async () => {
      if (command === 'dev') await server.close();
      else await new Promise(done => server.httpServer.close(done));
      cleanup();
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    server.httpServer.once('close', cleanup);
  } catch (error) {
    if (server?.close) await server.close();
    cleanup();
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error('TGG bundler:', error.message); process.exitCode = 1; });
}
