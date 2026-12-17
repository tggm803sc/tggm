/**
 * Read-only import check for a shipped TGG World asset.
 * Usage: npm run check:native-asset -- [all|blender|godot] [mobile|pc]
 * Set TGG_BLENDER or TGG_GODOT to an installed executable path if needed.
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const local = (path) => fileURLToPath(new URL(path, import.meta.url));
const [selection = 'all', profile = 'mobile'] = process.argv.slice(2);
const marker = 'TGG_ASSET_CHECK ';
const engines = {
  blender: {
    executable: process.env.TGG_BLENDER || 'blender',
    args: (asset) => [
      '--background', '--disable-autoexec', '--threads', '1', '--python-exit-code', '1',
      '--python', local('./native-engine/inspect-blender.py'), '--', asset,
    ],
  },
  godot: {
    executable: process.env.TGG_GODOT || 'godot',
    async prepare(scratch) {
      await writeFile(join(scratch, 'project.godot'), 'config_version=5\n');
      await copyFile(local('./native-engine/inspect-godot.gd'), join(scratch, 'inspect.gd'));
    },
    args: (asset, scratch) => ['--headless', '--path', scratch, '--script', 'inspect.gd', '--', asset],
  },
};

async function check(engine, config, asset, expected) {
  const scratch = await mkdtemp(join(tmpdir(), 'tgg-native-asset-'));
  try {
    await config.prepare?.(scratch);
    const { stdout } = await run(config.executable, config.args(asset, scratch), {
      timeout: 60_000,
      windowsHide: true,
      env: { ...process.env, XDG_DATA_HOME: scratch, APPDATA: scratch },
    });
    const line = stdout.split(/\r?\n/).find((entry) => entry.startsWith(marker));
    if (!line) throw new Error('The engine exited without reporting imported geometry.');
    const measured = JSON.parse(line.slice(marker.length));
    const passed = measured.meshes === expected.meshes && measured.triangles === expected.triangles;
    return { engine, status: passed ? 'passed' : 'mismatch', measured, expected };
  } catch (error) {
    const status = error.code === 'ENOENT' ? 'unavailable' : 'failed';
    const reason = status === 'unavailable'
      ? `Executable unavailable. Set TGG_${engine.toUpperCase()} to its installed path.`
      : String(error.stderr || error.message).trim().split(/\r?\n/).slice(-6).join('\n');
    return { engine, status, reason };
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

async function main() {
  if ((selection !== 'all' && !Object.hasOwn(engines, selection)) ||
      !['mobile', 'pc'].includes(profile) || process.argv.length > 4) {
    throw new Error('Usage: npm run check:native-asset -- [all|blender|godot] [mobile|pc]');
  }
  const report = JSON.parse(await readFile(local('../public/assets/studio/studio-monolith-report.json'), 'utf8'));
  const { file, after } = report.profiles[profile];
  if (basename(file) !== file || !file.endsWith('.glb') ||
      !Number.isInteger(after.meshes) || after.meshes < 1 ||
      !Number.isInteger(after.triangles) || after.triangles < 1) {
    throw new Error('The shipped asset report has no valid GLB and mesh budget.');
  }
  const asset = local(`../public/assets/studio/${file}`);
  const expected = { meshes: after.meshes, triangles: after.triangles };
  const results = [];
  for (const engine of selection === 'all' ? Object.keys(engines) : [selection]) {
    results.push(await check(engine, engines[engine], asset, expected));
  }
  console.log(JSON.stringify({ asset: file, profile, results }, null, 2));
  if (results.some((result) => result.status !== 'passed')) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
