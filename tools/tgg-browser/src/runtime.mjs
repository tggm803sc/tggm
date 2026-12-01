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

export function chromiumExecutable() {
  if (process.env.TGG_CHROMIUM && existsSync(process.env.TGG_CHROMIUM)) return process.env.TGG_CHROMIUM;
  return chromium.executablePath();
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
