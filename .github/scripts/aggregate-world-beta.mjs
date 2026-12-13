import { cp, mkdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

const [root, output, sha] = process.argv.slice(2);
if (![root, output].every(Boolean) || !/^[a-f0-9]{40}$/.test(sha ?? '')) {
  throw new Error('usage: aggregate-world-beta.mjs SHARD_ROOT OUTPUT_DIR CANDIDATE_SHA');
}
const definitions = [['keyboard', 'marked'], ['touch', 'shallow']];
const errors = [];
const requireFile = async file => {
  const s = await stat(file);
  if (!s.isFile() || !s.size) throw new Error('missing or empty: ' + file);
};
await mkdir(output, { recursive: true });
for (const [input, stop] of definitions) {
  const shard = join(root, 'tgg-beta-shard-' + sha + '-' + input);
  const visit = 'family-return-' + stop;
  // Collect partial logs/screenshots even when another file or an upstream job fails.
  for (const [source, target] of [[input, input], [visit, visit],
    ['server.log', input === 'keyboard' ? 'server.log' : 'server-touch.log']]) {
    try { await cp(join(shard, source), join(output, target), { recursive: true, force: false, errorOnExist: true }); }
    catch (error) { errors.push(input + ': could not collect ' + source + ' (' + error.code + ')'); }
  }
  try {
    for (const path of [join(input, 'run.log'), join(visit, 'run.log'),
      join(visit, 'touch-family-return-inside.png'), 'server.log']) await requireFile(join(shard, path));
    const json = JSON.parse(await readFile(join(shard, input, 'batch17-acceptance.json'), 'utf8'));
    if (json.buildRef !== sha || json.input !== input || json.route !== 'unit-2b-recording-studio' ||
        json.passed !== true || json.normalControlsOnly !== true || json.physicalAndroid !== false ||
        json.debugTeleportUsed !== false || !Array.isArray(json.failures) || json.failures.length ||
        !Array.isArray(json.steps) || !json.steps.length) throw new Error('missing or mismatched exact gameplay proof');
    const log = (await readFile(join(shard, visit, 'run.log'), 'utf8')).split('\n');
    const end = log.flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } }).at(-1);
    if (end?.input !== 'emulated touch' || end.walkedIntoKitchen !== true ||
        end.scene !== 'scene-family-home') throw new Error('missing garage return proof');
  } catch (error) { errors.push(input + ': ' + error.message); }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
