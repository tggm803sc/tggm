/**
 * TGG Browser runtime resolver.
 *
 * Playwright ships its own Chromium, but a bare container can be missing the
 * X11/NSS libraries it links against. When `install-deps` is unavailable (no
 * root), this module points Chromium at a locally extracted library root
 * (tools/tgg-browser/.runtime/rootfs) built from distribution packages.
 *
 * Nothing here downloads anything at run time and no paid browser service is
 * involved: it is the same open-source Chromium Playwright manages.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { chromium } from 'playwright';

const RUNTIME = fileURLToPath(new URL('../.runtime/', import.meta.url));

export function localLibraryPath() {
  const rootfs = join(RUNTIME, 'rootfs');
  const dirs = [
    join(rootfs, 'usr/lib/x86_64-linux-gnu'),
    join(rootfs, 'lib/x86_64-linux-gnu'),
    join(rootfs, 'usr/lib'),
  ].filter((dir) => existsSync(dir));
  return dirs.length ? dirs.join(':') : null;
}

/** Environment inherited by the browser process. */
/**
 * Fontconfig is not optional for Chromium: without it the renderer aborts on
 * pages that shape text. Build a local configuration that points at whatever
 * fonts this machine has (the extracted rootfs and the host, when present).
 */
export function prepareRuntime() {
  const rootfs = join(RUNTIME, 'rootfs');
  mkdirSync(join(RUNTIME, 'fontcache'), { recursive: true });
  const dirs = [join(rootfs, 'usr/share/fonts'), '/usr/share/fonts'].filter((dir) => existsSync(dir));
  const conf = join(RUNTIME, 'fonts.conf');
  writeFileSync(
    conf,
    `<?xml version="1.0"?>\n<!DOCTYPE fontconfig SYSTEM "fonts.dtd">\n<fontconfig>\n${dirs.map((dir) => `  <dir>${dir}</dir>`).join('\n')}\n  <cachedir>${join(RUNTIME, 'fontcache')}</cachedir>\n</fontconfig>\n`,
    'utf8',
  );
  mkdirSync(join(RUNTIME, 'cache'), { recursive: true });
  return { conf, dirs };
}

export function launchEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  const libs = localLibraryPath();
  if (libs) env.LD_LIBRARY_PATH = [libs, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
  const fonts = join(RUNTIME, 'fonts.conf');
  if (existsSync(fonts)) env.FONTCONFIG_FILE = fonts;
  env.XDG_CACHE_HOME = env.XDG_CACHE_HOME || join(RUNTIME, 'cache');
  return env;
}

/** Known Chromium-family installs, most preferred first. */
const INSTALLED_BROWSERS = process.platform === 'win32'
  ? [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    join(homedir(), 'AppData/Local/Google/Chrome/Application/chrome.exe'),
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ]
  : [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];

/**
 * Resolve the browser to launch.
 *
 * `TGG_CHROMIUM` wins. Next is Playwright's own download, which is the version
 * the suite was written against. When that is missing — a machine that never ran
 * `npx playwright install`, or one where the download is too slow to finish —
 * fall back to a Chromium-family browser that is already installed instead of
 * failing the run, and say which executable was chosen so a surprising pass is
 * never silent.
 */
export function chromiumExecutable() {
  if (process.env.TGG_CHROMIUM) {
    if (existsSync(process.env.TGG_CHROMIUM)) return process.env.TGG_CHROMIUM;
    console.warn(`[tgg-browser] TGG_CHROMIUM points at a missing file: ${process.env.TGG_CHROMIUM}`);
  }
  const bundled = chromium.executablePath();
  if (existsSync(bundled)) return bundled;
  for (const candidate of INSTALLED_BROWSERS) {
    if (existsSync(candidate)) {
      console.log(`[tgg-browser] Playwright's browser is not installed; using ${candidate}`);
      return candidate;
    }
  }
  return bundled;
}

export function chromiumArgs() {
  return [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ];
}
