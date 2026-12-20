// Hosted CI only: use the package's lockfile-pinned Playwright CLI, not an
// implicit npx download. Avoid refreshing unrelated apt repositories when the
// hosted image already has the libraries. Never skip an actual browser launch.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function missingLibraries(error) {
  return /host system is missing dependencies|error while loading shared libraries|cannot open shared object file/i.test(String(error?.message ?? error));
}

export async function ensureChromium({ install, probe, log = console.log }) {
  install(['install', 'chromium']);
  try {
    await probe();
    log('Chromium launch verified with existing runner libraries');
    return 'existing-libraries';
  } catch (error) {
    if (!missingLibraries(error)) throw error;
    log('Chromium reports missing system libraries; installing Playwright dependencies once');
  }
  install(['install', '--with-deps', 'chromium']);
  await probe();
  log('Chromium launch verified after dependency installation');
  return 'installed-libraries';
}

async function main() {
  const require = createRequire(join(process.cwd(), 'package.json'));
  const cli = join(dirname(require.resolve('playwright/package.json')), 'cli.js');
  const { chromium } = require('playwright');
  await ensureChromium({
    install(args) {
      const result = spawnSync(process.execPath, [cli, ...args], {
        cwd: process.cwd(), stdio: 'inherit', timeout: 240_000,
      });
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error('Playwright install failed: ' + (result.signal ?? result.status));
    },
    async probe() {
      const browser = await chromium.launch({ headless: true, timeout: 20_000 });
      try {
        const page = await browser.newPage();
        await page.setContent('<title>TGG Chromium readiness</title>', { timeout: 10_000 });
        if (await page.title() !== 'TGG Chromium readiness') throw new Error('Chromium probe title mismatch');
      } finally {
        await browser.close();
      }
    },
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error('Chromium readiness failed:', error);
    process.exitCode = 1;
  });
}
