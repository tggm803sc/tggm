import path from 'node:path';
import { createDeployBackup, restoreDeployBackup, verifyDeployBackup } from './backup.mjs';

const [command, ...args] = process.argv.slice(2);
const option = (name) => { const index = args.indexOf(name); return index < 0 ? undefined : args[index + 1]; };

if (command === 'create') {
  const dataDirectory = option('--data') || process.env.TGG_DEPLOY_DATA || path.resolve('.tgg-deploy-data');
  const backupDirectory = option('--output');
  if (!backupDirectory) throw new Error('Usage: node tgg-deploy/backup-cli.mjs create --output <new-backup-directory> [--data <live-data-directory>]');
  console.log(JSON.stringify(await createDeployBackup({ dataDirectory, backupDirectory }), null, 2));
} else if (command === 'verify') {
  const backupDirectory = option('--source');
  if (!backupDirectory) throw new Error('Usage: node tgg-deploy/backup-cli.mjs verify --source <backup-directory>');
  console.log(JSON.stringify(await verifyDeployBackup({ backupDirectory }), null, 2));
} else if (command === 'restore') {
  const backupDirectory = option('--source');
  const destinationDirectory = option('--destination');
  if (!backupDirectory || !destinationDirectory) throw new Error('Usage: node tgg-deploy/backup-cli.mjs restore --source <backup-directory> --destination <new-data-directory>');
  console.log(JSON.stringify(await restoreDeployBackup({ backupDirectory, destinationDirectory }), null, 2));
} else {
  throw new Error('Commands: create, verify, restore');
}
