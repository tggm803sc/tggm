/** Throwaway probe: the production build's live game under strict CSP. */
import { chromium } from 'playwright';

const ORIGIN = process.env.TGG_DRIVE_ORIGIN || 'http://127.0.0.1:5281';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newContext({ viewport: { width: 1280, height: 800 } }).then((c) => c.newPage());
page.on('pageerror', (error) => console.log('PAGEERROR', String(error).slice(0, 400)));
page.on('console', (message) => {
  if (message.type() === 'error') console.log('CONSOLE', message.text().slice(0, 240));
});
await page.goto(`${ORIGIN}/world.html#debug`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__TGG_GATE__?.ready, null, { timeout: 60000, polling: 200 });
console.log('READY', JSON.stringify(await page.evaluate(() => ({ keys: Object.keys(window.__TGG_GATE__), continueLife: typeof window.__TGG_GATE__.continueLife, world: !!window.__TGG_WORLD__ }))));
// Seed a career *in this page*; continuing it here avoids the reload that loses the write.
await page.evaluate(() => window.__TGG_GATE__.seedCareer({ id: 'probe', name: 'Probe', careerId: 'music', districtId: 'runway', vehicleId: 'suv' }));
await page.waitForTimeout(500);
console.log('CAREER', JSON.stringify(await page.evaluate(() => window.__TGG_GATE__.careerOnScreen())));
const continued = await page.evaluate(() => {
  try {
    window.__TGG_GATE__.continueLife();
    return 'called';
  } catch (error) {
    return String(error);
  }
});
console.log('CONTINUE', continued);
await page.waitForFunction(() => !!window.__TGG_WORLD__, null, { timeout: 60000, polling: 200 }).catch(() => console.log('no world'));
await page.waitForTimeout(3000);
const bodies = await page.evaluate(() => {
  const handle = window.__TGG_WORLD__?.session?.debugVehicleObject?.() || null;
  const vehicles = [];
  for (const child of document.querySelectorAll('canvas')) vehicles.push(child.width);
  return { world: Object.keys(window.__TGG_WORLD__ || {}).slice(0, 40), handle: handle ? { id: handle.id, name: handle.name, inScene: handle.inScene } : null, canvases: vehicles };
});
console.log('BODIES', JSON.stringify(bodies));
await page.screenshot({ path: 'artifacts/phase6/probe-csp-drive.png' });
await browser.close();
