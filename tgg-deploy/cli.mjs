import path from 'node:path';
import { parseArgs } from 'node:util';
import { createDeployRuntime } from './runtime.mjs';
import { buildProject } from './build.mjs';

const [command, ...args] = process.argv.slice(2);
const { values, positionals } = parseArgs({
  args,
  allowPositionals: true,
  options: {
    project: { type: 'string' },
    release: { type: 'string' },
    sha256: { type: 'string' }
  }
});
const runtime = createDeployRuntime();
const { project, release: releaseId, sha256: expectedSha256 } = values;
const [target] = positionals;

let result;
switch (command) {
  case 'build':
    if (!target) throw new Error('Usage: npm run tgg:deploy:build -- <project-id>');
    result = await buildProject({ projectId: target, runtime });
    break;
  case 'status':
    result = await runtime.status(project);
    break;
  case 'releases':
    result = await runtime.list(project);
    break;
  case 'deploy':
    if (!target) throw new Error('Usage: npm run tgg:deploy:publish -- <artifact-dir> [--project name] [--sha256 digest]');
    result = await runtime.deploy({ artifactPath: path.resolve(target), project: project || 'tgg-site', expectedSha256 });
    break;
  case 'verify':
    result = await runtime.verifyRelease({ project, releaseId });
    break;
  case 'rollback':
    result = await runtime.rollback({ project, releaseId });
    break;
  default:
    throw new Error('Commands: status, releases, build <project-id>, deploy <dir>, verify, rollback');
}
console.log(JSON.stringify(result, null, 2));
