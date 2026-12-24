import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {startMissionControl} from './mission-control.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const instance = await startMissionControl();
    console.log(JSON.stringify({
      ok: true,
      service: 'tgg-auto',
      name: 'TGG Mission Control',
      url: instance.url,
      host: instance.host,
      port: instance.port,
      terminal_enabled: instance.tokenConfigured,
    }));
    const stop = async () => {
      await instance.close().catch(() => {});
      process.exit(0);
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  } catch (error) {
    console.error(JSON.stringify({ok: false, service: 'tgg-auto', error: String(error?.message || error)}));
    process.exit(1);
  }
}
