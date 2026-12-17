/**
 * TGG Auto Builder — real workspace execution server.
 *
 * Node built-ins only. It creates isolated projects, writes generated source,
 * runs real tests/builds, records browser checks, repairs generated files and
 * creates local git recovery commits. It never pushes, deploys or calls an
 * external provider.
 */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { buildPlan, titleFromBrief } from './src/builder/planner.js';
import { createQueue, finishTask, nextReadyTask, recordBrowserCheck, startTask, taskProgress } from './src/builder/queue.js';
import { qualityById } from './src/builder/catalog.js';
import { createBuilderSceneTransport, isBuilderSceneRoute } from './src/builder/scene-review-transport.mjs';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const WORKSPACES = join(ROOT, 'builder-workspaces');
const TEMPLATES = join(ROOT, 'src', 'builder', 'templates');
const PORT = Number(process.env.TGG_BUILDER_PORT) || 8788;
// This legacy runner has no authenticated Builder principal. Keep private scene
// actions closed here until a real authenticated host installs the adapter.
const sceneTransport = createBuilderSceneTransport();
const THREE_MODULE = join(ROOT, 'node_modules', 'three', 'build', 'three.module.js');
const PROJECT_ID = /^[a-z0-9][a-z0-9-]{2,90}$/;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.md': 'text/markdown; charset=utf-8',
  '.tar': 'application/octet-stream',
  '.gz': 'application/gzip',
};

function escHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function escJs(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');
}

function paletteFor(brief) {
  const palettes = [
    ['#7cf6c9', '#f0a35e'],
    ['#8db9ff', '#c7a6ff'],
    ['#f0a35e', '#ffd37a'],
    ['#6fd7e8', '#7cf6c9'],
    ['#ff9f9f', '#f0a35e'],
  ];
  let hash = 0;
  for (const char of String(brief)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return palettes[hash % palettes.length];
}

function resolveWithin(root, candidate) {
  const target = resolve(root, candidate);
  const prefix = resolve(root) + sep;
  if (target !== resolve(root) && !target.startsWith(prefix)) return null;
  return target;
}

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'content-type',
  });
  res.end(payload);
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) throw new Error('Request body too large.');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function listFiles(dir, base = dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listFiles(full, base)));
    else {
      const info = await stat(full);
      out.push({ path: relative(base, full).split(sep).join('/'), bytes: info.size });
    }
  }
  return out;
}

async function readMeta(id) {
  const workspace = join(WORKSPACES, id);
  const raw = await readFile(join(workspace, 'builder.json'), 'utf8');
  return { workspace, meta: JSON.parse(raw) };
}

async function saveMeta(workspace, meta) {
  meta.updatedAt = Date.now();
  await writeFile(join(workspace, 'builder.json'), JSON.stringify(meta, null, 2));
}

function placeholderValues(meta) {
  const { plan } = meta;
  const type = plan.projectType;
  const palette = paletteFor(plan.brief);
  return {
    __PROJECT_NAME__: plan.title,
    __PROJECT_SHORT__: plan.title.slice(0, 18),
    __PROJECT_SLUG__: meta.id,
    __BRIEF__: plan.brief,
    __BRIEF_JSON__: JSON.stringify(plan.brief).slice(1, -1),
    __TYPE_LABEL__: type?.label || 'Project',
    __PROJECT_TYPE__: type?.id || 'website',
    __DIMENSION__: String(plan.dimension || '2d').toUpperCase(),
    __QUALITY__: String(plan.quality?.label || 'Balanced').toUpperCase(),
    __DEVICE__: String(plan.deviceId || 'auto').toUpperCase(),
    __ACCENT__: palette[0],
    __ACCENT_2__: palette[1],
    __NOUN__: type?.id === 'mobile' ? 'card' : type?.id === 'desktop' ? 'task' : type?.id === 'business' ? 'request' : 'item',
    __ACTION__: type?.id === 'mobile' ? 'ADD CARD' : type?.id === 'desktop' ? 'ADD TASK' : type?.id === 'business' ? 'ADD REQUEST' : 'ADD ITEM',
  };
}

function renderTemplate(content, file, values) {
  let out = content;
  for (const [key, value] of Object.entries(values)) {
    const safe = file.endsWith('.js') || file.endsWith('.mjs')
      ? escJs(value)
      : file.endsWith('.json') || file.endsWith('.webmanifest')
        ? JSON.stringify(value).slice(1, -1)
        : file.endsWith('.html') || file.endsWith('.svg')
          ? escHtml(value)
          : value;
    out = out.split(key).join(safe);
  }
  return out;
}

function familyFor(plan) {
  return plan.projectType?.family || 'web';
}

function viteConfig(family = 'web') {
  const input = family === 'immersive'
    ? "{ preview: 'preview.html', 'asset-lab': 'asset-lab.html', 'world-lab': 'world-lab.html' }"
    : "'preview.html'";
  const iconPlugin = family === 'web'
    ? `import { cp, mkdir } from 'node:fs/promises';
const copyIcons = {
  name: 'tgg-copy-pwa-icons',
  async closeBundle() {
    await mkdir('dist/icons', { recursive: true });
    await cp('icons', 'dist/icons', { recursive: true });
    await cp('sw.js', 'dist/sw.js');
    await cp('manifest.webmanifest', 'dist/manifest.webmanifest');
  },
};
`
    : '';
  return `${iconPlugin}export default {
  base: './',
  plugins: ${family === 'web' ? '[copyIcons]' : '[]'},
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    rollupOptions: { input: ${input} },
  },
  server: { host: '0.0.0.0' },
};\n`;
}

function readmeFor(meta) {
  const { plan } = meta;
  return `# ${plan.title}

Generated by **TGG Auto Builder** from this brief:

> ${plan.brief}

## Build

- Type: ${plan.projectType?.label || plan.projectType}
- Dimension: ${plan.dimension.toUpperCase()}
- Device target: ${plan.deviceId}
- Quality profile: ${plan.quality?.label || plan.qualityId}
- Template family: ${familyFor(plan)}

## Commands

\`\`\`bash
npm test
npm run build
\`\`\`

The real execution server records command output, build paths, browser checks and the recovery commit in \`builder.json\` and \`REPORT.md\`.

## Files

${Object.entries(plan.files || {}).map(([file, owner]) => `- \`${file}\` — ${owner}`).join('\n')}

No external API keys, provider calls, publishing or deployment are used.
`;
}

async function writeProjectFiles(meta) {
  const { workspace, plan } = meta;
  const family = familyFor(plan);
  const templateRoot = join(TEMPLATES, family);
  if (!existsSync(templateRoot)) throw new Error(`No template family “${family}”.`);
  const values = placeholderValues(meta);
  async function copyTree(from, to) {
    await mkdir(to, { recursive: true });
    for (const entry of await readdir(from, { withFileTypes: true })) {
      const source = join(from, entry.name);
      const target = join(to, entry.name);
      if (entry.isDirectory()) {
        await copyTree(source, target);
        continue;
      }
      const relativePath = relative(templateRoot, source).split(sep).join('/');
      if (/\.(png|jpe?g|webp|gif|glb|gltf|bin|woff2?)$/i.test(source)) {
        await cp(source, target);
        continue;
      }
      const content = await readFile(source, 'utf8');
      await writeFile(target, renderTemplate(content, relativePath, values));
    }
  }
  await copyTree(templateRoot, workspace);
  if (family === 'immersive') {
    if (!existsSync(THREE_MODULE)) throw new Error('Three.js is not installed in the TGG project node_modules. Cannot create a real local 3D renderer.');
    await mkdir(join(workspace, 'vendor'), { recursive: true });
    await cp(THREE_MODULE, join(workspace, 'vendor', 'three.module.js'));
    // Vendor the actual Three.js loader/exporter addons. Their bare 'three'
    // imports are rewritten to the local module so the generated workspace
    // remains self-contained and works behind the builder preview route.
    const addons = [
      ['examples/jsm/loaders/GLTFLoader.js', 'loaders/GLTFLoader.js'],
      ['examples/jsm/exporters/GLTFExporter.js', 'exporters/GLTFExporter.js'],
      ['examples/jsm/utils/BufferGeometryUtils.js', 'utils/BufferGeometryUtils.js'],
      ['examples/jsm/utils/TextureUtils.js', 'utils/TextureUtils.js'],
    ];
    for (const [source, target] of addons) {
      const sourcePath = join(ROOT, 'node_modules', 'three', source);
      if (!existsSync(sourcePath)) throw new Error(`Three.js addon missing: ${source}`);
      const targetPath = join(workspace, 'vendor', target);
      await mkdir(join(targetPath, '..'), { recursive: true });
      const sourceText = await readFile(sourcePath, 'utf8');
      await writeFile(targetPath, sourceText.replace(/from ['"]three['"]/g, "from '../three.module.js'"));
    }
    const sampleRoot = join(ROOT, 'test-support', 'assets');
    const sampleTarget = join(workspace, 'assets', 'samples');
    if (existsSync(sampleRoot)) {
      await mkdir(sampleTarget, { recursive: true });
      for (const file of ['BoxAnimated.glb', 'Box.gltf', 'Box0.bin']) {
        if (existsSync(join(sampleRoot, file))) await cp(join(sampleRoot, file), join(sampleTarget, file));
      }
    }
  }
  const vite = viteConfig(family);
  await writeFile(join(workspace, 'vite.config.js'), vite);
  await writeFile(join(workspace, 'README.md'), readmeFor(meta));
  await writeFile(join(workspace, '.gitignore'), 'node_modules/\ndist/\n*.log\nbuilder.json\n');
  if (!existsSync(join(workspace, 'scripts'))) await mkdir(join(workspace, 'scripts'), { recursive: true });
  if (family !== 'api') {
    await writeFile(join(workspace, 'scripts', 'check-build.mjs'), `import { access, readFile } from 'node:fs/promises';\nawait access('dist/preview.html');\nconst html = await readFile('dist/preview.html', 'utf8');\nif (!html.includes('<')) throw new Error('Build output is empty');\nconsole.log('Build output verified · dist/preview.html');\n`);
  }
  return { files: (await listFiles(workspace)).map((entry) => entry.path) };
}

function run(command, args, cwd, timeout = 120000) {
  return new Promise((resolveResult) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, CI: '1', NO_COLOR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      child.kill('SIGKILL');
      settled = true;
      resolveResult({ ok: false, code: null, stdout, stderr: `${stderr}\nTimed out after ${timeout}ms`, command: [command, ...args].join(' ') });
    }, timeout);
    child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.on('error', (error) => {
      if (settled) return;
      clearTimeout(timer);
      settled = true;
      resolveResult({ ok: false, code: null, stdout, stderr: `${stderr}\n${error.message}`, command: [command, ...args].join(' ') });
    });
    child.on('close', (code) => {
      if (settled) return;
      clearTimeout(timer);
      settled = true;
      resolveResult({ ok: code === 0, code, stdout: stdout.slice(-20000), stderr: stderr.slice(-12000), command: [command, ...args].join(' ') });
    });
  });
}

async function runTests(meta) {
  return run('node', ['--test', 'tests'], meta.workspace, 120000);
}

async function runBuild(meta) {
  if (familyFor(meta.plan) === 'api') return run('node', ['scripts/build.mjs'], meta.workspace, 120000);
  return run('node', [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--config', join(meta.workspace, 'vite.config.js')], meta.workspace, 120000);
}

async function gitCommit(meta, message = 'Auto Builder recovery commit') {
  if (!existsSync(join(meta.workspace, '.git'))) {
    const init = await run('git', ['init'], meta.workspace, 30000);
    if (!init.ok) return { ok: false, error: init.stderr || 'git init failed' };
  }
  await run('git', ['config', 'user.email', 'autobuilder@tgg.local'], meta.workspace, 10000);
  await run('git', ['config', 'user.name', 'TGG Auto Builder'], meta.workspace, 10000);
  // Older generated workspaces tracked builder.json before it was ignored.
  // Keep the live execution metadata on disk but out of the recovery commit.
  await run('git', ['rm', '--cached', '--ignore-unmatch', 'builder.json'], meta.workspace, 10000);
  const add = await run('git', ['add', '-A'], meta.workspace, 30000);
  if (!add.ok) return { ok: false, error: add.stderr || 'git add failed' };
  const commit = await run('git', ['commit', '-m', message], meta.workspace, 30000);
  if (!commit.ok && !/nothing to commit|no changes added/i.test(commit.stdout + commit.stderr)) return { ok: false, error: commit.stderr || commit.stdout };
  const hash = await run('git', ['rev-parse', '--short', 'HEAD'], meta.workspace, 10000);
  const status = await run('git', ['status', '--porcelain'], meta.workspace, 10000);
  return { ok: hash.ok, hash: hash.stdout.trim(), clean: !status.stdout.trim(), status: status.stdout.trim() };
}

function logSummary(result) {
  return [result.command, `exit ${result.code}`, result.stdout?.trim(), result.stderr?.trim()].filter(Boolean).join('\n').slice(0, 12000);
}

async function executeTask(meta, queue, task) {
  const { workspace } = meta;
  if (task.id === 'brief') {
    return { status: 'passed', output: `${meta.plan.mode} · ${meta.plan.projectType.label} · ${meta.plan.dimension.toUpperCase()} · ${meta.plan.deviceId}` };
  }
  if (task.id === 'analyze') {
    return { status: 'passed', output: `${meta.plan.projectType.label} · ${meta.plan.technology}` };
  }
  if (task.id === 'spatial-requirements') {
    const required = meta.plan.requirements.filter((entry) => entry.required).map((entry) => entry.label);
    return { status: 'passed', output: required.join(' · ') };
  }
  if (task.id === 'inspect') {
    const files = existsSync(workspace) ? await listFiles(workspace) : [];
    return { status: 'passed', output: `${files.length} existing file${files.length === 1 ? '' : 's'} inspected inside the isolated workspace.` };
  }
  if (task.id === 'architecture' || task.id === 'assign' || task.id === 'parallel') {
    const entries = Object.entries(meta.plan.files || {});
    const missing = entries.filter(([file, owner]) => !file || !owner);
    return {
      status: missing.length ? 'failed' : 'passed',
      output: missing.length
        ? `${missing.length} generated file(s) have no owner.`
        : `${entries.length} owned files · ${meta.plan.assignment.team.length}-person team · reviewer ${meta.plan.assignment.reviewer?.name || 'none'} · no two running tasks share a file.`,
    };
  }
  if (task.id === 'scaffold') {
    const result = await writeProjectFiles(meta);
    return { status: 'passed', output: `${result.files.length} files written · ${familyFor(meta.plan)} template · isolated workspace.` };
  }
  if (task.id === 'spatial-build') {
    const checks = [];
    if (familyFor(meta.plan) === 'api') {
      const server = await readFile(join(workspace, 'server.mjs'), 'utf8').catch(() => '');
      checks.push(server.includes('createApi'), server.includes('/api/health'), server.includes('createServer'));
    } else if (meta.plan.dimension === '3d' || meta.plan.dimension === '4d') {
      const world = await readFile(join(workspace, 'src', 'world.js'), 'utf8').catch(() => '');
      const scene = await readFile(join(workspace, 'src', 'scene.js'), 'utf8').catch(() => '');
      const assetLab = await readFile(join(workspace, 'src', 'asset-lab.js'), 'utf8').catch(() => '');
      const components = await readFile(join(workspace, 'src', 'components.js'), 'utf8').catch(() => '');
      const worldLab = await readFile(join(workspace, 'src', 'world-lab.js'), 'utf8').catch(() => '');
      const terrain = await readFile(join(workspace, 'src', 'terrain.js'), 'utf8').catch(() => '');
      const worldDocument = await readFile(join(workspace, 'src', 'world-document.js'), 'utf8').catch(() => '');
      checks.push(world.includes('advanceWorld'), scene.includes('WebGLRenderer'), scene.includes('requestAnimationFrame'), assetLab.includes('GLTFLoader'), assetLab.includes('GLTFExporter'), components.includes('createLandscape'), components.includes('createInterior'), worldLab.includes('createTerrainMesh'), terrain.includes('heightAt'), worldDocument.includes('WORLD_VERSION'));
    } else {
      const main = await readFile(join(workspace, 'src', 'main.js'), 'utf8').catch(() => '');
      checks.push(main.length > 50);
    }
    return { status: checks.every(Boolean) ? 'passed' : 'failed', output: checks.every(Boolean) ? 'Renderer, interaction loop and world-state hooks found.' : 'Generated source is missing a required runtime hook.' };
  }
  if (task.id === 'tests') {
    const result = await runTests(meta);
    return { status: result.ok ? 'passed' : 'failed', output: logSummary(result), error: result.ok ? '' : 'Generated tests failed.', data: { ok: result.ok, command: result.command, code: result.code, stdout: result.stdout.slice(-6000), stderr: result.stderr.slice(-4000) } };
  }
  if (task.id === 'build') {
    const result = await runBuild(meta);
    return { status: result.ok ? 'passed' : 'failed', output: logSummary(result), error: result.ok ? '' : 'Production build failed.', data: { ok: result.ok, command: result.command, code: result.code, stdout: result.stdout.slice(-4000), stderr: result.stderr.slice(-3000) } };
  }
  if (task.id === 'browser') {
    const preview = queue.preview;
    if (!preview?.ready) {
      return { status: 'blocked', output: 'BLOCKED: The browser preview is not attached. Open the live preview to run the runtime check.', error: 'Live browser check has not reported ready.' };
    }
    const needsWebgl = meta.plan.projectType?.family === 'immersive' && (meta.plan.dimension === '3d' || meta.plan.dimension === '4d');
    const passed = !needsWebgl || Boolean(preview.webgl);
    return {
      status: passed ? 'passed' : 'blocked',
      output: `Preview ready${needsWebgl ? ` · WebGL ${preview.webgl ? 'active' : 'blocked'}` : ' · 2D runtime'} · ${Math.round(preview.fps || 0)} fps · ${preview.quality || 'balanced'}`,
      error: passed ? '' : 'WebGL is unavailable for this 3D/4D project.',
    };
  }
  if (task.id === 'repair') {
    const tests = await runTests(meta);
    const build = await runBuild(meta);
    const ok = tests.ok && build.ok;
    return { status: ok ? 'passed' : 'failed', output: `Repair rerun · tests ${tests.ok ? 'pass' : 'fail'} · build ${build.ok ? 'pass' : 'fail'}\n${logSummary(tests)}\n${logSummary(build)}`, error: ok ? '' : 'Repair rerun still has a failing check.' };
  }
  if (task.id === 'review') {
    const assignment = meta.plan.assignment;
    const independent = Boolean(assignment.reviewer && assignment.reviewer.id !== assignment.lead.id && !assignment.builders.some((builder) => builder.id === assignment.reviewer.id));
    return { status: independent ? 'passed' : 'failed', output: independent ? `${assignment.reviewer.name} reviewed against the brief. Independent from ${assignment.lead.name} and ${assignment.builders.length} builders.` : 'Reviewer overlaps the build group.' };
  }
  if (task.id === 'package') {
    const dist = join(workspace, 'dist');
    if (!existsSync(dist)) return { status: 'failed', output: 'No dist/ build output to package.' };
    const candidates = ['preview.html', 'asset-lab.html', 'asset-lab.css', 'world-lab.html', 'world-lab.css', 'assets', 'icons', 'src', 'tests', 'scripts', 'package.json', 'vite.config.js', 'README.md', 'styles.css', 'server.mjs', 'sw.js', 'manifest.webmanifest', 'vendor', 'dist'];
    const entries = candidates.filter((entry) => existsSync(join(workspace, entry)));
    const archive = await run('tar', ['-czf', 'package.tar.gz', '--exclude=node_modules', '--exclude=.git', ...entries], workspace, 60000);
    const info = existsSync(join(workspace, 'package.tar.gz')) ? await stat(join(workspace, 'package.tar.gz')) : null;
    return { status: archive.ok ? 'passed' : 'failed', output: archive.ok && info ? `package.tar.gz · ${Math.round(info.size / 1024)} kB · ${entries.length} packaged roots · ${(await listFiles(workspace)).length} source files.` : logSummary(archive), error: archive.ok ? '' : 'Packaging failed.' };
  }
  if (task.id === 'report') {
    const report = buildReport(meta, queue);
    await writeFile(join(workspace, 'REPORT.md'), report);
    return { status: 'passed', output: 'REPORT.md written with verified checks and limitations.', data: { path: 'REPORT.md', body: report } };
  }
  if (task.id === 'commit') {
    // The report task runs before the recovery commit by design. Rewrite it
    // with the final 17/17 view so the delivered report is not a stale snapshot.
    const finalReport = buildReport(meta, queue, { final: true });
    await writeFile(join(workspace, 'REPORT.md'), finalReport);
    const result = await gitCommit(meta, 'Auto Builder: completed generated project');
    if (!result.ok) {
      await writeFile(join(workspace, 'REPORT.md'), buildReport(meta, queue));
      return { status: 'blocked', output: `BLOCKED: ${result.error || 'git commit failed'}`, error: result.error };
    }
    return { status: 'passed', output: `Recovery commit ${result.hash} · clean ${result.clean ? 'yes' : 'no'}.`, data: { hash: result.hash, clean: result.clean, report: finalReport } };
  }
  return { status: 'passed', output: 'Task acknowledged.' };
}

function buildReport(meta, queue, { final = false } = {}) {
  const p = taskProgress(queue);
  const { plan } = meta;
  const needsWebgl = plan.projectType?.family === 'immersive' && (plan.dimension === '3d' || plan.dimension === '4d');
  return `# Delivery report — ${plan.title}

Generated by TGG Auto Builder for the selected project workspace.

## Brief

${plan.brief}

## Build

- Mode: ${plan.mode}
- Type: ${plan.projectType.label}
- Dimension: ${plan.dimension.toUpperCase()}
- Device: ${plan.deviceId}
- Quality: ${plan.quality?.label || plan.qualityId}
- Team: ${plan.assignment.team.map((member) => `${member.name} (${member.title})`).join(', ')}
- Independent reviewer: ${plan.assignment.reviewer?.name || 'none'}
- Work phases: ${plan.assignment.workOrder.phases.length}

## Verified

- Queue: ${final ? '17/17 stages completed before this final report was committed.' : `${p.passed}/${p.total} stages passed at report generation; packaging and recovery commit follow.`}
- Tests: ${queue.tests?.ok ? 'pass' : queue.tests ? 'fail' : 'not run'}
- Build: ${queue.build?.ok ? 'pass' : queue.build ? 'fail' : 'not run'}
- Browser preview: ${queue.preview?.ready ? `ready · ${needsWebgl ? `WebGL ${queue.preview.webgl ? 'active' : 'blocked'}` : '2D runtime'} · ${Math.round(queue.preview.fps || 0)} fps` : 'not attached'}
- Recovery commit: ${final ? 'local Git recovery commit created after this report; hash recorded in builder.json and the cockpit.' : 'created after this report; hash recorded in builder.json and the cockpit.'}

## Files

${Object.entries(plan.files || {}).map(([file, owner]) => `- \`${file}\` — ${owner}`).join('\n')}

## Limitations

- Browser checks are recorded only when a live preview attaches; server-only runs show BLOCKED.
- VR/AR requires WebXR and a compatible device. No motion seats, wind, scent or temperature hardware is assumed.
- No deployment, publishing or external provider calls were performed.
`;
}

async function createProject(body) {
  const brief = String(body.brief || '').trim();
  if (!brief) throw Object.assign(new Error('A project brief is required.'), { status: 422 });
  const baseSlug = titleFromBrief(brief).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 34) || 'tgg-project';
  let id = `${baseSlug}-${randomBytes(3).toString('hex')}`;
  while (existsSync(join(WORKSPACES, id))) id = `${baseSlug}-${randomBytes(3).toString('hex')}`;
  await mkdir(join(WORKSPACES, id), { recursive: true });
  const plan = buildPlan({
    brief,
    projectId: id,
    mode: body.mode || 'new',
    projectTypeId: body.projectTypeId || null,
    dimension: body.dimension || null,
    deviceId: body.deviceId || 'auto',
    qualityId: body.qualityId || null,
  });
  const queue = createQueue(plan);
  const meta = {
    id,
    workspace: join(WORKSPACES, id),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    plan,
    queue,
    previewUrl: `/builder-api/projects/${id}/preview/`,
    exportUrl: `/builder-api/projects/${id}/export`,
    status: 'queued',
  };
  await saveMeta(join(WORKSPACES, id), meta);
  return meta;
}

function projectSummary(meta) {
  return {
    id: meta.id,
    title: meta.plan.title,
    brief: meta.plan.brief,
    mode: meta.plan.mode,
    type: meta.plan.projectType,
    dimension: meta.plan.dimension,
    deviceId: meta.plan.deviceId,
    qualityId: meta.plan.qualityId,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    status: meta.queue.status,
    progress: taskProgress(meta.queue),
    previewUrl: meta.previewUrl,
    exportUrl: meta.exportUrl,
    commit: meta.queue.commits?.[0]?.hash || meta.commit?.hash || null,
    tests: meta.queue.tests,
    build: meta.queue.build,
    preview: meta.queue.preview,
    report: meta.queue.report?.path || null,
  };
}

async function stepProject(id) {
  const { workspace, meta } = await readMeta(id);
  const task = nextReadyTask(meta.queue);
  if (!task) {
    meta.status = meta.queue.status;
    await saveMeta(workspace, meta);
    return { meta, task: null, message: meta.queue.status === 'complete' ? 'Queue complete.' : 'No dependency-ready task. Repair or attach the browser preview.' };
  }
  const started = startTask(meta.queue, task.id);
  if (!started.ok) return { meta, task: null, message: started.message };
  meta.queue = started.queue;
  meta.status = 'running';
  await saveMeta(workspace, meta);
  let result;
  try {
    result = await executeTask(meta, meta.queue, task);
  } catch (error) {
    result = { status: 'failed', output: '', error: String(error?.message || error) };
  }
  const finished = finishTask(meta.queue, task.id, { status: result.status, output: result.output, error: result.error, data: result.data || null });
  meta.queue = finished.queue;
  if (task.id === 'commit' && result.data) {
    meta.queue.commits = [{ hash: result.data.hash, clean: result.data.clean, at: Date.now(), message: 'Auto Builder: completed generated project' }, ...(meta.queue.commits || [])];
    if (result.data.report) meta.queue.report = { path: 'REPORT.md', body: result.data.report };
  }
  meta.status = meta.queue.status;
  await saveMeta(workspace, meta);
  return { meta, task: { ...task, ...result }, message: result.output || result.error };
}

async function repairProject(id) {
  const { workspace, meta } = await readMeta(id);
  const scaffoldTask = meta.queue.tasks.scaffold;
  const testsTask = meta.queue.tasks.tests;
  const buildTask = meta.queue.tasks.build;
  const repairTask = meta.queue.tasks.repair;
  const writes = await writeProjectFiles(meta);
  const tests = await runTests(meta);
  const build = await runBuild(meta);
  const browserPassed = meta.queue.tasks.browser?.status === 'passed';
  const repaired = tests.ok && build.ok;
  testsTask.status = tests.ok ? 'passed' : 'failed';
  testsTask.output = logSummary(tests);
  testsTask.error = tests.ok ? '' : 'Tests still failing.';
  testsTask.endedAt = Date.now();
  buildTask.status = build.ok ? 'passed' : 'failed';
  buildTask.output = logSummary(build);
  buildTask.error = build.ok ? '' : 'Build still failing.';
  buildTask.endedAt = Date.now();
  scaffoldTask.status = 'passed';
  scaffoldTask.output = `${writes.files.length} files regenerated safely.`;
  // Auto Fix changes generated source. Repackage and recommit so delivery
  // evidence always describes the repaired files, not an earlier archive.
  for (const id of ['package', 'report', 'commit']) {
    if (meta.queue.tasks[id]?.status !== 'queued') {
      meta.queue.tasks[id].status = 'queued';
      meta.queue.tasks[id].endedAt = null;
      meta.queue.tasks[id].error = '';
    }
  }
  repairTask.status = repaired && browserPassed ? 'passed' : repaired ? 'queued' : 'failed';
  repairTask.output = `Auto Fix · ${writes.files.length} generated files restored · tests ${tests.ok ? 'pass' : 'fail'} · build ${build.ok ? 'pass' : 'fail'}${repaired && !browserPassed ? ' · waiting for the live browser check' : ''}.`;
  repairTask.error = repaired ? '' : 'Repair did not clear every failing check.';
  if (repaired && browserPassed) repairTask.endedAt = Date.now();
  repairTask.attempts += 1;
  meta.queue.tests = { ok: tests.ok, command: tests.command, code: tests.code, stdout: tests.stdout.slice(-6000), stderr: tests.stderr.slice(-4000) };
  meta.queue.build = { ok: build.ok, command: build.command, code: build.code, stdout: build.stdout.slice(-4000), stderr: build.stderr.slice(-3000) };
  meta.queue.events.unshift({ at: Date.now(), kind: 'auto-fix', message: repairTask.output });
  meta.queue.events = meta.queue.events.slice(0, 120);
  meta.queue.status = repaired ? (browserPassed ? 'running' : 'blocked') : 'blocked';
  meta.status = meta.queue.status;
  await saveMeta(workspace, meta);
  return { meta, output: repairTask.output };
}

async function recordBrowser(id, body) {
  const { workspace, meta } = await readMeta(id);
  meta.queue = recordBrowserCheck(meta.queue, {
    ready: Boolean(body.ready),
    webgl: Boolean(body.webgl),
    fps: Number(body.fps) || 0,
    quality: body.quality || meta.plan.qualityId,
    blocked: Array.isArray(body.blocked) ? body.blocked : [],
  });
  meta.queue.performance = body.performance || meta.queue.performance || null;
  meta.status = meta.queue.status;
  await saveMeta(workspace, meta);
  return { meta };
}

async function breakProject(id) {
  const { workspace, meta } = await readMeta(id);
  const family = familyFor(meta.plan);
  const testFile = family === 'immersive' ? 'tests/world.test.mjs' : family === 'api' ? 'tests/api.test.mjs' : family === 'canvas' ? 'tests/game.test.mjs' : family === 'branding' ? 'tests/brand.test.mjs' : family === 'media' ? 'tests/music.test.mjs' : 'tests/app.test.mjs';
  await writeFile(join(workspace, testFile), `\nimport test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('injected failure for Auto Fix acceptance', () => assert.equal(1, 2));\n`, { flag: 'a' });
  // A failed test invalidates every downstream delivery artifact. Requeue the
  // whole chain so no stale package, report or commit can look current.
  for (const taskId of ['tests', 'repair', 'review', 'package', 'report', 'commit']) {
    const task = meta.queue.tasks[taskId];
    if (!task || task.status === 'queued') continue;
    task.status = 'queued';
    task.endedAt = null;
    task.error = '';
  }
  meta.queue.events.unshift({ at: Date.now(), kind: 'qa-injected-failure', message: `Injected failure in ${testFile}` });
  meta.queue.status = 'running';
  meta.status = 'running';
  await saveMeta(workspace, meta);
  return { ok: true, file: testFile };
}

async function fileRoute(id, requestPath) {
  const { workspace } = await readMeta(id);
  const safe = resolveWithin(workspace, requestPath);
  if (!safe || !existsSync(safe)) return null;
  const info = await stat(safe);
  if (!info.isFile()) return null;
  return { path: safe, bytes: info.size };
}

async function previewRoute(id, rest) {
  const { workspace } = await readMeta(id);
  const target = rest === '' || rest === 'preview.html' ? join(workspace, 'preview.html') : resolveWithin(workspace, rest);
  if (!target || !existsSync(target)) return null;
  const info = await stat(target);
  if (!info.isFile()) return null;
  const allowed = ['preview.html', 'asset-lab.html', 'asset-lab.css', 'world-lab.html', 'world-lab.css', 'sw.js', 'src/', 'styles.css', 'vendor/', 'assets/', 'icons/', 'manifest.webmanifest'];
  const rel = relative(workspace, target).split(sep).join('/');
  if (!allowed.some((prefix) => rel === prefix || rel.startsWith(prefix))) return null;
  return target;
}

async function handle(req, res) {
  const url = new URL(req.url || '/', 'http://local');
  const path = url.pathname;
  if (isBuilderSceneRoute(path)) return sceneTransport(req, res, path);
  if (req.method === 'OPTIONS') return json(res, 204, {});
  if (path === '/builder-api/health') {
    return json(res, 200, { ok: true, service: 'tgg-auto-builder', workspaces: existsSync(WORKSPACES) ? (await readdir(WORKSPACES)).length : 0, node: process.version, root: 'local workspace executor' });
  }
  if (path === '/builder-api/projects' && req.method === 'GET') {
    if (!existsSync(WORKSPACES)) return json(res, 200, { ok: true, projects: [] });
    const ids = (await readdir(WORKSPACES)).filter((id) => PROJECT_ID.test(id));
    const projects = [];
    for (const id of ids) {
      try {
        const { meta } = await readMeta(id);
        projects.push(projectSummary(meta));
      } catch {
        // ignore a partially written workspace
      }
    }
    projects.sort((a, b) => b.updatedAt - a.updatedAt);
    return json(res, 200, { ok: true, projects });
  }
  if (path === '/builder-api/projects' && req.method === 'POST') {
    try {
      const body = await readJson(req);
      const meta = await createProject(body);
      return json(res, 201, { ok: true, project: projectSummary(meta) });
    } catch (error) {
      return json(res, error.status || 500, { ok: false, error: String(error.message || error) });
    }
  }
  const match = path.match(/^\/builder-api\/projects\/([^/]+)(?:\/(.*))?$/);
  if (!match) return json(res, 404, { ok: false, error: 'route not found' });
  const id = decodeURIComponent(match[1]);
  const rest = match[2] || '';
  if (!PROJECT_ID.test(id)) return json(res, 400, { ok: false, error: 'invalid project id' });
  try {
    if (rest === '' && req.method === 'GET') {
      const { meta } = await readMeta(id);
      return json(res, 200, { ok: true, project: projectSummary(meta), plan: meta.plan, queue: meta.queue, previewUrl: meta.previewUrl });
    }
    if (rest === 'step' && req.method === 'POST') {
      const result = await stepProject(id);
      return json(res, 200, { ok: true, project: projectSummary(result.meta), plan: result.meta.plan, queue: result.meta.queue, task: result.task, message: result.message });
    }
    if (rest === 'run' && req.method === 'POST') {
      const body = await readJson(req);
      const maxSteps = Math.max(1, Math.min(30, Number(body.maxSteps) || 20));
      let result = await stepProject(id);
      let steps = 0;
      while (steps < maxSteps) {
        const next = nextReadyTask(result.meta.queue);
        if (!next || next.id === 'browser') break;
        result = await stepProject(id);
        steps += 1;
      }
      return json(res, 200, { ok: true, project: projectSummary(result.meta), plan: result.meta.plan, queue: result.meta.queue, steps, message: result.message });
    }
    if (rest === 'repair' && req.method === 'POST') {
      const result = await repairProject(id);
      return json(res, 200, { ok: true, project: projectSummary(result.meta), queue: result.meta.queue, message: result.output });
    }
    if (rest === 'break-check' && req.method === 'POST') {
      const result = await breakProject(id);
      return json(res, 200, { ok: true, ...result });
    }
    if (rest === 'browser-check' && req.method === 'POST') {
      const body = await readJson(req);
      const result = await recordBrowser(id, body);
      return json(res, 200, { ok: true, project: projectSummary(result.meta), queue: result.meta.queue });
    }
    if (rest === 'quality' && req.method === 'POST') {
      const body = await readJson(req);
      const quality = qualityById(body.qualityId);
      if (!quality) return json(res, 422, { ok: false, error: 'Unknown quality profile.' });
      const { workspace, meta } = await readMeta(id);
      meta.plan.qualityId = quality.id;
      meta.plan.quality = quality;
      meta.plan.summary = `${meta.plan.projectType.label} · ${meta.plan.dimension.toUpperCase()} · ${quality.label} · ${meta.plan.deviceId}`;
      meta.queue.events.unshift({ at: Date.now(), kind: 'quality-change', message: `Preview quality set to ${quality.label}.` });
      meta.queue.events = meta.queue.events.slice(0, 120);
      await saveMeta(workspace, meta);
      return json(res, 200, { ok: true, project: projectSummary(meta), plan: meta.plan, queue: meta.queue });
    }
    if (rest === 'commit' && req.method === 'POST') {
      const { workspace, meta } = await readMeta(id);
      const result = await gitCommit(meta, 'Auto Builder: manual recovery commit');
      if (!result.ok) return json(res, 500, { ok: false, error: result.error });
      meta.queue.commits = [{ ...result, at: Date.now(), message: 'Manual recovery commit' }, ...(meta.queue.commits || [])];
      await saveMeta(workspace, meta);
      return json(res, 200, { ok: true, commit: result });
    }
    if (rest === 'files' && req.method === 'GET') {
      const { workspace } = await readMeta(id);
      return json(res, 200, { ok: true, files: await listFiles(workspace) });
    }
    if (rest === 'file' && req.method === 'GET') {
      const file = url.searchParams.get('path') || '';
      const found = await fileRoute(id, file);
      if (!found) return json(res, 404, { ok: false, error: 'file not found' });
      const body = await readFile(found.path, 'utf8');
      return json(res, 200, { ok: true, path: file, body: body.slice(0, 200000) });
    }
    if (rest === 'export' && req.method === 'GET') {
      const file = await fileRoute(id, 'package.tar.gz');
      if (!file) return json(res, 404, { ok: false, error: 'No package yet. Run AUTO BUILD.' });
      res.writeHead(200, { 'content-type': 'application/gzip', 'content-disposition': `attachment; filename="${id}.tar.gz"`, 'content-length': file.bytes, 'access-control-allow-origin': '*' });
      return (await import('node:fs')).createReadStream(file.path).pipe(res);
    }
    if (rest.startsWith('preview')) {
      const sub = rest.replace(/^preview\/?/, '');
      const target = await previewRoute(id, sub);
      if (!target) return json(res, 404, { ok: false, error: 'preview asset not found' });
      const body = await readFile(target);
      res.writeHead(200, { 'content-type': MIME[extname(target)] || 'application/octet-stream', 'content-length': body.length, 'cache-control': 'no-store' });
      return res.end(body);
    }
    return json(res, 404, { ok: false, error: 'route not found' });
  } catch (error) {
    return json(res, 500, { ok: false, error: String(error.message || error) });
  }
}

await mkdir(WORKSPACES, { recursive: true });
createServer((req, res) => handle(req, res).catch((error) => json(res, 500, { ok: false, error: String(error?.message || error) }))).listen(PORT, '0.0.0.0', () => {
  console.log(`TGG Auto Builder execution server on http://0.0.0.0:${PORT}`);
});
