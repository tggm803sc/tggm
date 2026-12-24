/**
 * TGG Auto Suite 2027 - browser-based automated testing.
 * Uses Playwright (local package, TGG_PLAYWRIGHT_ROOT, or the global npm root).
 * Runs a disposable headless browser at a 390x844 phone viewport. Fails closed
 * with an explicit blocked reason when Playwright is not installed.
 */
import path from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';

export async function loadPlaywright(env = process.env) {
  try {
    const mod = await import('playwright');
    if (mod?.chromium) return mod;
  } catch {}
  const roots = [];
  if (env.TGG_PLAYWRIGHT_ROOT) roots.push(env.TGG_PLAYWRIGHT_ROOT);
  try {
    const globalRoot = execFileSync('npm', ['root', '-g'], {encoding: 'utf8', timeout: 15000, windowsHide: true}).trim();
    if (globalRoot) roots.push(globalRoot);
  } catch {}
  if (env.APPDATA) roots.push(path.join(env.APPDATA, 'npm', 'node_modules'));
  for (const root of [...new Set(roots.filter(Boolean))]) {
    try {
      const requireFromRoot = createRequire(path.join(root, 'package.json'));
      const mod = requireFromRoot('playwright');
      if (mod?.chromium) return mod;
    } catch {}
  }
  return null;
}

export async function runBrowserSmoke({baseUrl, token = '', headless = true, interact = true, timeoutMs = 30000, env = process.env, screenshotPath = null} = {}) {
  const checks = [];
  const check = (name, ok, detail = null) => checks.push({name, ok: Boolean(ok), detail});
  const playwright = await loadPlaywright(env);
  if (!playwright) return {ok: false, blocked: 'playwright_not_installed', checks, pageErrors: [], consoleErrors: []};
  let browser;
  try {
    browser = await playwright.chromium.launch({headless});
    const context = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, isMobile: true, hasTouch: true});
    const page = await context.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error?.message || error)));
    page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    // Poll from Node with page.evaluate instead of page.waitForFunction.
    // waitForFunction injects an eval-based predicate, which the dashboard
    // Content-Security-Policy (script-src 'self') blocks.
    const waitFor = async (fn, arg = null, timeout = timeoutMs) => {
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        if (await page.evaluate(fn, arg)) return true;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error('wait_timeout');
    };

    await page.goto(baseUrl + '/', {waitUntil: 'domcontentloaded', timeout: timeoutMs});
    await waitFor(() => document.getElementById('connection-state')?.textContent === 'Online');
    check('mission_control_title', (await page.title()).includes('TGG MISSION CONTROL'));
    check('connection_online', (await page.textContent('#connection-state')) === 'Online');
    check('no_horizontal_overflow', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    const buttons = await page.locator('button').count();
    check('action_buttons_present', buttons >= 5, 'buttons=' + buttons);
    const connectionCards = await page.locator('section.card').count();
    check('dashboard_cards_present', connectionCards >= 4, 'cards=' + connectionCards);
    check('mobile_link_to_terminal', await page.locator('a[href="/terminal"]').count() >= 1);

    if (interact) {
      if (!token) throw new Error('token_required_for_interaction');
      await page.fill('#token', token);
      await page.click('#btn-run-next');
      await waitFor(() => {
        const text = document.getElementById('message')?.textContent || '';
        return text.startsWith('next:') || text.startsWith('error:');
      });
      const message = await page.textContent('#message');
      check('run_next_from_dashboard', message.startsWith('next: task=') && message.includes('receipt='), message);
    }

    await page.goto(baseUrl + '/terminal', {waitUntil: 'domcontentloaded', timeout: timeoutMs});
    check('terminal_title', (await page.title()).includes('Mobile Terminal'));
    check('terminal_token_field', await page.locator('#token').count() === 1);
    check('terminal_input_present', await page.locator('#terminal-input').count() === 1);
    if (token) {
      await page.fill('#token', token);
      await page.fill('#terminal-input', 'status');
      await page.click('#terminal-run');
      await waitFor(() => (document.getElementById('terminal-output')?.textContent || '').includes('service=tgg-auto'));
      check('terminal_status_command', true);
      await page.fill('#terminal-input', 'not-a-command');
      await page.click('#terminal-run');
      await waitFor(() => (document.getElementById('terminal-output')?.textContent || '').includes('unknown_command'));
      check('terminal_unknown_command_blocked', true);
      check('terminal_no_horizontal_overflow', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    }
    if (screenshotPath) await page.screenshot({path: screenshotPath, fullPage: true});
    await context.close();
    const ok = checks.every((row) => row.ok) && pageErrors.length === 0 && consoleErrors.length === 0;
    return {ok, checks, pageErrors, consoleErrors, viewport: {width: 390, height: 844}, buttons, baseUrl};
  } catch (error) {
    return {ok: false, error: String(error?.message || error), checks};
  } finally {
    await browser?.close().catch(() => {});
  }
}
