#!/usr/bin/env node
/**
 * TGG Server command line.
 *
 *   tgg serve                 start the server (loopback by default)
 *   tgg token                 create or show the admin token
 *   tgg app-create <id>       register an application
 *   tgg deploy <id> <dir>     snapshot a build and make it current
 *   tgg retention <id>        preview or apply old-deployment cleanup
 *   tgg protect <id> <ver>    pin or unpin a deployment from cleanup
 *   tgg asset-put <key> <f>   store one asset
 *   tgg assets [prefix]       list stored assets
 *   tgg backup                verified backup of the whole installation
 *   tgg backups               list complete backups
 *   tgg backup-verify <dir>   re-hash a backup and check references
 *   tgg restore <dir> --to <new-dir>  restore into a separate directory
 *   tgg living-city [--dist]  deploy Living City code and upload its packs
 *
 * Everything uses the same storage and deployment classes as the HTTP server;
 * this is a local operator tool, not a second implementation.
 */
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import { createStudioConnector } from './lib/studio-connector.mjs';
import { createStudioWindowView } from './lib/studio-window-view.mjs';
import { existsSync, promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, relative, resolve } from 'node:path';

import {
  createFullBackup,
  listBackups,
  restoreFullBackup,
  verifyBackup,
} from './lib/backup.mjs';
import { DeploymentEngine } from './lib/deploy.mjs';
import { deployZip } from './lib/deploy-zip.mjs';
import { LocalStorage } from './lib/storage.mjs';
import { createTggServer, mimeType } from './lib/tgg-server.mjs';
import { runTggPrivateRouteCli } from './lib/private-studio-route-plan.mjs';

const HEAVY = new Set(['.glb', '.gltf', '.bin', '.hdr', '.exr', '.ktx2', '.jpg', '.jpeg', '.png', '.webp', '.avif', '.mp4', '.webm', '.mp3', '.ogg', '.wav', '.zip']);

function parse(argv) {
  const positional = [];
  const flags = {};
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value.startsWith('--')) {
      const key = value.slice(2);
      const next = argv[index + 1];
      if (next && !next.startsWith('--')) {
        flags[key] = next;
        index += 1;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(value);
    }
  }
  return { positional, flags };
}

const dataDir = (flags) => resolve(flags.data || process.env.TGG_DATA_DIR || '.tgg-server');
const tokenPath = (dir) => join(dir, 'admin.token');

async function loadToken(dir, { create = true } = {}) {
  if (process.env.TGG_ADMIN_TOKEN) return { token: process.env.TGG_ADMIN_TOKEN, source: 'TGG_ADMIN_TOKEN' };
  try {
    const token = (await fs.readFile(tokenPath(dir), 'utf8')).trim();
    if (token) return { token, source: tokenPath(dir) };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (!create) return null;
  const token = randomBytes(24).toString('base64url');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(tokenPath(dir), `${token}\n`, { mode: 0o600 });
  return { token, source: `${tokenPath(dir)} (new)` };
}

async function openStores(dir) {
  const storage = await new LocalStorage({ dataDir: dir, quotaBytes: Number(process.env.TGG_QUOTA_BYTES) || 10 * 1024 ** 3 }).init();
  const deploy = await new DeploymentEngine({ dataDir: dir }).init();
  // Finish a deploy, rollback or retention cleanup a previous process left
  // half done. Skipped when the server holds the data lock, because that
  // operation is not interrupted.
  const recovery = await deploy.recover({ waitMs: 0 }).catch((error) => ({ error: error.message }));
  const actions = [...(recovery.deploy || []), ...(recovery.rollback || []), ...(recovery.retention || [])];
  const label = (entry) => `${entry.operation} ${entry.appId} ${entry.action}`;
  const settled = actions.filter((entry) => entry.action !== 'conflict' && entry.action !== 'skipped');
  const unresolved = actions.filter((entry) => entry.action === 'conflict' || entry.action === 'skipped');
  if (settled.length) console.log(`Recovered interrupted operation: ${settled.map(label).join(', ')}`);
  if (unresolved.length) console.log(`Recovery left work behind: ${unresolved.map(label).join(', ')}`);
  return { storage, deploy };
}

function usage() {
  console.log(`TGG Server ${process.env.npm_package_version || ''}

  node server/cli.mjs serve [--host 127.0.0.1] [--port 8787] [--data .tgg-server]
    [--control-host panel.example.com --app-host apps.example.com]
    [--control-origin https://panel.example.com --app-origin https://apps.example.com]
  node server/cli.mjs tgg-serve plan|status|revoke  (read-only JSON via stdin)
  node server/cli.mjs tgg-funnel  (public access disabled)
  node server/cli.mjs token
  node server/cli.mjs app-create <id> [--name "Display name"]
  node server/cli.mjs deploy <app-id> <build-directory> [--version name]
  node server/cli.mjs deploy-zip <app-id> <archive.zip> [--version name]
  node server/cli.mjs retention <app-id> [--keep 5] [--protect v1,v2] [--apply]
  node server/cli.mjs protect <app-id> <version> [--off]
  node server/cli.mjs asset-put <storage-key> <file>
  node server/cli.mjs assets [prefix]
  node server/cli.mjs backup [--dest <dir>] [--retain 5]
  node server/cli.mjs backups
  node server/cli.mjs backup-verify <backup-dir>
  node server/cli.mjs restore <backup-dir> --to <new-directory>
  node server/cli.mjs living-city [--dist dist] [--app living-city] [--skip-assets]
  node server/cli.mjs status

Environment: TGG_ADMIN_TOKEN, TGG_VIEWER_TOKEN, TGG_DATA_DIR, TGG_QUOTA_BYTES,
  TGG_CONTROL_HOST, TGG_APP_HOST, TGG_CONTROL_ORIGIN, TGG_APP_ORIGIN.

Strict plane separation is enabled only when both hosts are supplied. The
control host serves /admin and /api; the application host serves /apps and
/assets; unknown hosts are rejected.

Defaults: loopback only, 10 GiB storage quota, no public access.`);
}

async function walk(dir) {
  const files = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const file = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(file));
    else if (entry.isFile()) files.push(file);
  }
  return files;
}

async function livingCity(flags) {
  const dir = dataDir(flags);
  const { storage, deploy } = await openStores(dir);
  const dist = resolve(flags.dist || 'dist');
  if (!existsSync(dist)) throw new Error(`No build at ${dist}. Run "npm run build" first.`);
  const appId = flags.app || 'living-city';
  if (!deploy.getApp(appId)) await deploy.createApp({ id: appId, name: 'TGG World — Living City' });

  const staging = await fs.mkdtemp(join(tmpdir(), 'tgg-living-city-'));
  const files = await walk(dist);
  let codeFiles = 0;
  for (const file of files) {
    const rel = relative(dist, file);
    if (HEAVY.has(extname(file).toLowerCase())) continue;
    const target = join(staging, rel);
    await fs.mkdir(join(target, '..'), { recursive: true });
    await fs.copyFile(file, target);
    codeFiles += 1;
  }
  const entry = existsSync(join(dist, 'world.html')) ? 'world.html' : 'index.html';
  const manifest = {
    name: 'TGG World — Living City',
    entry,
    assets: { fallback: true, base: `/apps/${appId}/assets/` },
    cache: { immutable: ['assets/'] },
  };
  await fs.writeFile(join(staging, 'tgg.app.json'), JSON.stringify(manifest, null, 2));
  const deployment = await deploy.deploy({ appId, directory: staging, manifest });
  await fs.rm(staging, { recursive: true, force: true });
  console.log(`Deployed ${appId} ${deployment.version}: ${codeFiles} code files (${deployment.bytes} bytes).`);

  if (flags['skip-assets']) {
    console.log('Skipped heavy assets (--skip-assets). The full game will request them from storage when present.');
    return { appId, deployment, assets: 0 };
  }
  let assets = 0;
  let bytes = 0;
  for (const file of files) {
    if (!HEAVY.has(extname(file).toLowerCase())) continue;
    const rel = relative(dist, file).split('\\').join('/');
    const key = `${appId}/${rel}`;
    const stored = await storage.putFile(key, file, { type: mimeType(file) });
    assets += 1;
    bytes += stored.size;
    if (assets % 25 === 0) console.log(`  uploaded ${assets} assets (${(bytes / 1024 ** 2).toFixed(1)} MiB)`);
  }
  console.log(`Stored ${assets} heavy assets (${(bytes / 1024 ** 2).toFixed(1)} MiB) under ${appId}/. Application: http://<host>:<port>/apps/${appId}/${entry}`);
  return { appId, deployment, assets, bytes };
}

async function main() {
  if (await runTggPrivateRouteCli(process.argv.slice(2))) return;
  const { positional, flags } = parse(process.argv.slice(2));
  const command = positional[0] || 'serve';
  const dir = dataDir(flags);

  if (command === 'help' || flags.help) {
    usage();
    return;
  }

  if (command === 'token') {
    const { token, source } = await loadToken(dir);
    console.log(`Admin token (${source}):\n${token}`);
    return;
  }

  if (command === 'serve') {
    const { token, source } = await loadToken(dir);
    const host = flags.host || process.env.TGG_HOST || '127.0.0.1';
    const port = Number(flags.port || process.env.TGG_PORT || 8787);
    const quotaBytes = Number(flags.quota || process.env.TGG_QUOTA_BYTES) || 10 * 1024 ** 3;
    const controlHost = flags['control-host'] || process.env.TGG_CONTROL_HOST || null;
    const appHost = flags['app-host'] || flags['apps-host'] || process.env.TGG_APP_HOST || process.env.TGG_APPS_HOST || null;
    const controlOrigin = flags['control-origin'] || process.env.TGG_CONTROL_ORIGIN || null;
    const appOrigin = flags['app-origin'] || flags['apps-origin'] || process.env.TGG_APP_ORIGIN || process.env.TGG_APPS_ORIGIN || null;
    let studioConnector=null;
    let studioWindowView=null;
    if(flags['studio-connector']){
      if(!process.stdin.isTTY||!process.stdout.isTTY||!appOrigin||!controlHost||!appHost
          ||!['127.0.0.1','::1'].includes(host)){
        throw new Error('Studio connector requires a local terminal, a loopback bind, and separate app/control hosts.');
      }
      studioConnector=createStudioConnector({origin:appOrigin});
      if(flags['studio-window-view'])studioWindowView=createStudioWindowView({origin:appOrigin});
    }
    if(flags['studio-window-view']&&!studioWindowView)throw new Error('Window View requires the private Studio connector.');
    const server = await createTggServer({
      dataDir: dir, adminToken: token, viewerToken: process.env.TGG_VIEWER_TOKEN || null,
      host, port, quotaBytes, controlHost, appHost, controlOrigin, appOrigin, studioConnector, studioWindowView,
    });
    console.log(`TGG Server listening on ${server.url}`);
    console.log(`Control panel: ${server.url}/admin`);
    if (server.strictPlanes) {
      console.log(`Control plane: ${server.controlOrigin}`);
      console.log(`Application plane: ${server.appOrigin}`);
    }
    console.log(`Data directory: ${dir}`);
    console.log(`Admin token: ${source}`);
    if (!/^(127\.0\.0\.1|localhost|::1)$/.test(host)) {
      console.log('WARNING: this host is not loopback. Put TLS and authentication in front before exposing it; the panel is not a public service.');
    }
    const consoleInput=studioConnector?createInterface({input:process.stdin,output:process.stdout}):null;
    if(consoleInput){
      console.log('Private room connector ready. Type pair to issue one-use codes, or revoke to end access.');
      consoleInput.on('line',line=>{
        if(line.trim()==='pair'){
          const {host,pad}=studioConnector.issuePair();
          console.log('Disposable game claim: '+host);
          console.log('Controller claim: '+pad);
          console.log('Codes expire in 2 minutes. Share only with the intended operator; do not post publicly.');
        }else if(line.trim()==='view' && studioWindowView){
          const {owner,viewer}=studioWindowView.issue();
          console.log('Studio window owner claim: '+owner);
          console.log('Studio window view-only claim: '+viewer);
          console.log('Codes expire in 2 minutes. Share viewer code privately only.');
        }else if(line.trim()==='stop-view' && studioWindowView){
          studioWindowView.revoke();console.log('Window sharing stopped.');
        }else if(line.trim()==='revoke'){
          studioConnector.revoke();studioWindowView?.revoke();console.log('Private room access revoked.');
        }
      });
      consoleInput.on('close',()=>{studioConnector.revoke(); studioWindowView?.revoke();});
    }
    const stop = async () => {
      studioConnector?.revoke();
      studioWindowView?.revoke();
      consoleInput?.close();
      console.log('\nStopping TGG Server…');
      await server.close();
      process.exit(0);
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    return;
  }

  if (command === 'app-create') {
    const id = positional[1];
    if (!id) throw new Error('Usage: app-create <id> [--name "Display name"]');
    const { deploy } = await openStores(dir);
    const app = await deploy.createApp({ id, name: flags.name || id });
    console.log(`Created ${app.id} (${app.name}).`);
    return;
  }

  if (command === 'deploy') {
    const [appId, directory] = positional.slice(1);
    if (!appId || !directory) throw new Error('Usage: deploy <app-id> <build-directory> [--version name]');
    const { deploy } = await openStores(dir);
    const result = await deploy.deploy({ appId, directory: resolve(directory), version: flags.version || null });
    console.log(`Deployed ${appId} ${result.version}: ${result.files} files, ${result.bytes} bytes, entry ${result.entry}.`);
    return;
  }

  if (command === 'deploy-zip') {
    const [appId, archive] = positional.slice(1);
    if (!appId || !archive) throw new Error('Usage: deploy-zip <app-id> <archive.zip> [--version name]');
    const { deploy, storage } = await openStores(dir);
    const result = await deployZip({
      deploy,
      storage,
      dataDir: dir,
      appId,
      archive: resolve(archive),
      version: flags.version || null,
    });
    console.log(`Deployed ${appId} ${result.deployment.version}: ${result.deployment.files} files, ${result.deployment.bytes} bytes, entry ${result.entry}.`);
    console.log(`Archive: ${result.inspection.files} files, ${result.inspection.uncompressedBytes} expanded bytes.`);
    if (result.warnings.length) console.log(`Warnings: ${result.warnings.length} unresolved HTML reference(s).`);
    return;
  }

  if (command === 'retention') {
    const appId = positional[1];
    if (!appId) throw new Error('Usage: retention <app-id> [--keep 5] [--protect v1,v2] [--apply]');
    const { deploy } = await openStores(dir);
    const protect = String(flags.protect || '').split(',').map((value) => value.trim()).filter(Boolean);
    const result = await deploy.retention(appId, {
      retain: Number(flags.keep || 5),
      apply: Boolean(flags.apply),
      protect,
    });
    console.log(`${result.applied ? 'Applied' : 'Preview'} retention for ${appId}: keep ${result.keep.length}, remove ${result.remove.length}, reclaim ${result.reclaimedBytes} bytes.`);
    console.log(`Current: ${result.current || '(none)'}; protected: ${result.protected.join(', ') || '(none)'}.`);
    if (result.remove.length) console.log(`Remove: ${result.remove.map((item) => `${item.version} (${item.bytes} bytes)`).join(', ')}`);
    if (result.unavailable.length) console.log(`Skipped incomplete records: ${result.unavailable.map((item) => item.version).join(', ')}`);
    if (result.orphanDirectories.length) console.log(`Unregistered directories: ${result.orphanDirectories.map((item) => item.version).join(', ')} (not deleted).`);
    if (result.failed?.length) console.log(`Failed: ${result.failed.map((item) => `${item.version}: ${item.error}`).join('; ')}`);
    if (!result.applied && result.remove.length) console.log('Dry run only. Re-run with --apply to delete these snapshots.');
    return;
  }

  if (command === 'protect') {
    const [appId, version] = positional.slice(1);
    if (!appId || !version) throw new Error('Usage: protect <app-id> <version> [--off]');
    const { deploy } = await openStores(dir);
    const result = await deploy.setProtected(appId, version, !flags.off);
    console.log(`${result.protected ? 'Protected' : 'Unprotected'} ${appId} ${version}.`);
    return;
  }

  if (command === 'asset-put') {
    const [key, file] = positional.slice(1);
    if (!key || !file) throw new Error('Usage: asset-put <storage-key> <file>');
    const { storage } = await openStores(dir);
    const entry = await storage.putFile(key, resolve(file), { type: mimeType(file) });
    console.log(`Stored ${entry.key}: ${entry.size} bytes, sha256 ${entry.sha256}.`);
    return;
  }

  if (command === 'assets') {
    const { storage } = await openStores(dir);
    const files = storage.list(positional[1] || '');
    files.forEach((file) => console.log(`${String(file.size).padStart(12)}  ${file.sha256.slice(0, 12)}  ${file.key}`));
    console.log(`${files.length} files, ${(await storage.usage()).bytes} bytes.`);
    return;
  }

  if (command === 'backup') {
    const destinationRoot = flags.dest ? resolve(flags.dest) : join(dir, 'backups');
    const retain = flags.retain == null ? undefined : Number(flags.retain);
    const result = await createFullBackup({ dataDir: dir, destinationRoot, retain });
    console.log(`Backup: ${result.destination}`);
    console.log(`  ${result.manifest.files.length} files, ${result.manifest.bytes} bytes`);
    console.log(`  ${result.manifest.counts.apps} app(s), ${result.manifest.counts.deployments} deployment(s), ${result.manifest.counts.storageObjects} storage object(s)`);
    console.log('  admin.token is excluded; keep the token in its separate secret store.');
    const recovered = [...result.recovery.completed, ...result.recovery.discarded].map((entry) => entry.id);
    if (recovered.length) console.log(`  Recovered interrupted backup: ${recovered.join(', ')}`);
    if (result.recovery.removedPartials.length) console.log(`  Removed ${result.recovery.removedPartials.length} partial backup director(ies).`);
    if (result.warnings.missingDeployments.length || result.warnings.missingObjects.length) {
      console.log(`  WARNING: ${result.warnings.missingDeployments.length} missing deployment(s), ${result.warnings.missingObjects.length} missing object(s).`);
    }
    return;
  }

  if (command === 'backups') {
    const backups = await listBackups(join(dir, 'backups'));
    backups.forEach((backup) => console.log(`${backup.id}  ${backup.files} files  ${backup.bytes} bytes  ${backup.apps} app(s)`));
    console.log(`${backups.length} complete backup(s).`);
    return;
  }

  if (command === 'backup-verify') {
    const source = positional[1] ? resolve(positional[1]) : null;
    if (!source) throw new Error('Usage: backup-verify <backup-dir>');
    const result = await verifyBackup(source);
    console.log(`Verified: ${result.ok ? 'ok' : 'FAILED'} (${result.filesChecked} files)`);
    if (!result.ok) {
      console.log(JSON.stringify({ missingFiles: result.missingFiles, hashMismatches: result.hashMismatches, missingDeployments: result.missingDeployments, missingObjects: result.missingObjects }, null, 2));
      process.exitCode = 1;
    }
    return;
  }

  if (command === 'restore') {
    const sourceArg = positional[1];
    const target = flags.to ? resolve(flags.to) : null;
    if (!sourceArg || !target) throw new Error('Usage: restore <backup-dir> --to <new-directory>');
    const source = existsSync(resolve(sourceArg)) ? resolve(sourceArg) : resolve(dir, 'backups', sourceArg);
    const result = await restoreFullBackup({ source, target, liveDir: dir });
    console.log(`Restored into ${result.target}`);
    console.log(`  ${result.filesChecked} files verified, ${result.storage.bytes} storage bytes, ${result.apps.length} app(s).`);
    console.log('  Start it with a token you supply: TGG_ADMIN_TOKEN=… node server/cli.mjs serve --data <target> --port <port>');
    return;
  }

  if (command === 'status') {
    const { storage, deploy } = await openStores(dir);
    const usage = await storage.usage();
    console.log(`Data: ${dir}`);
    console.log(`Apps: ${deploy.listApps().map((app) => `${app.id}@${app.current || 'not deployed'}`).join(', ') || 'none'}`);
    console.log(`Storage: ${usage.files} files, ${usage.objects} objects, ${usage.bytes}/${usage.quotaBytes} bytes.`);
    const locks = await deploy.lockStatus();
    const held = locks.locks.map((entry) => `${entry.operation} (pid ${entry.pid}, ${entry.live ? 'held' : 'stale'})`);
    console.log(`Lock: ${held.join(', ') || 'free'}`);
    return;
  }

  if (command === 'living-city') {
    await livingCity(flags);
    return;
  }

  usage();
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(`TGG Server: ${error.message}`);
  process.exitCode = 1;
});
