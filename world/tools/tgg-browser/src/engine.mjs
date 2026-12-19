/**
 * TGG Browser Engine — Playwright/Chromium sessions with evidence capture.
 *
 * Every session records console messages, page errors, failed requests and
 * error responses from the moment the page is created, so a passing step still
 * carries the evidence that it ran in a clean browser.
 */
import { chromium, devices } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromiumArgs, chromiumExecutable, launchEnv, prepareRuntime } from './runtime.mjs';
import { waitForCaptureReadiness } from './capture-readiness.mjs';

export const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  laptop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  iPhone13: { ...devices['iPhone 13'] },
  pixel7: { ...devices['Pixel 7'] },
};

export class Session {
  constructor({ name, context, page, evidenceDir, viewport }) {
    this.name = name;
    this.context = context;
    this.page = page;
    this.evidenceDir = evidenceDir;
    this.viewport = viewport;
    this.console = [];
    this.pageErrors = [];
    this.failedRequests = [];
    this.badResponses = [];
    this.requests = 0;
    this.video = null;
    this.startedAt = Date.now();
    this.#instrument();
  }

  #instrument() {
    const page = this.page;
    page.on('console', (message) => {
      const entry = { type: message.type(), text: message.text(), at: Date.now() };
      this.console.push(entry);
    });
    page.on('pageerror', (error) => {
      this.pageErrors.push({ message: String(error?.message || error), stack: String(error?.stack || '').slice(0, 4000), at: Date.now() });
    });
    page.on('request', () => { this.requests += 1; });
    page.on('requestfailed', (request) => {
      const failure = request.failure();
      this.failedRequests.push({ url: request.url(), method: request.method(), error: failure?.errorText || 'failed', at: Date.now() });
    });
    page.on('response', (response) => {
      const status = response.status();
      if (status >= 400) this.badResponses.push({ url: response.url(), status, at: Date.now() });
    });
  }

  consoleErrors() {
    return this.console.filter((entry) => entry.type === 'error');
  }

  /** Navigation that reports the real HTTP status instead of throwing on 404. */
  async goto(url, { waitUntil = 'domcontentloaded', timeout = 45000 } = {}) {
    const response = await this.page.goto(url, { waitUntil, timeout });
    return { status: response?.status() ?? null, url: this.page.url() };
  }

  async click(target, options = {}) {
    await this.page.locator(target).first().click({ timeout: 15000, ...options });
  }

  async fill(target, value) {
    await this.page.locator(target).first().fill(value, { timeout: 15000 });
  }

  async press(key) {
    await this.page.keyboard.press(key);
  }

  async hold(key, ms = 600) {
    await this.page.keyboard.down(key);
    await this.page.waitForTimeout(ms);
    await this.page.keyboard.up(key);
  }

  async scroll(y, x = 0) {
    await this.page.mouse.wheel(x, y);
  }

  async tap(selector) {
    await this.page.locator(selector).first().tap({ timeout: 15000 });
  }

  async waitFor(target, { timeout = 20000, state = 'visible' } = {}) {
    await this.page.locator(target).first().waitFor({ state, timeout });
  }

  async waitForFunction(fn, arg, timeout = 20000) {
    await this.page.waitForFunction(fn, arg, { timeout });
  }

  async evaluate(fn, arg) {
    return this.page.evaluate(fn, arg);
  }

  async screenshot(name, { fullPage = false, clip, timeout = 45000 } = {}) {
    const file = join(this.evidenceDir, `${this.name}-${name}.png`);
    const size = this.page.viewportSize();
    await waitForCaptureReadiness(this.page, {
      viewport: size,
    });
    await this.page.screenshot({ path: file, fullPage, clip, timeout });
    return file;
  }

  async saveHtml(name) {
    const file = join(this.evidenceDir, `${this.name}-${name}.html`);
    await writeFile(file, await this.page.content(), 'utf8');
    return file;
  }

  async saveText(name, text) {
    const file = join(this.evidenceDir, `${this.name}-${name}.txt`);
    await writeFile(file, text, 'utf8');
    return file;
  }

  /** Accessibility snapshot as plain text, for reports that must show content. */
  async accessibility() {
    try {
      const snapshot = await this.page.accessibility.snapshot({ interestingOnly: true });
      return snapshot;
    } catch {
      return null;
    }
  }

  evidence() {
    return {
      name: this.name,
      viewport: this.viewport,
      url: this.page.url(),
      requests: this.requests,
      consoleErrors: this.consoleErrors(),
      pageErrors: this.pageErrors,
      failedRequests: this.failedRequests,
      badResponses: this.badResponses,
      durationMs: Date.now() - this.startedAt,
    };
  }

  async close() {
    let videoPath = null;
    try {
      const video = this.page.video?.();
      await this.context.close();
      if (video) {
        videoPath = await video.path();
        this.video = videoPath;
      }
    } catch {
      // A context that already closed must not mask the test result.
    }
    return { video: this.video };
  }
}

export class BrowserEngine {
  constructor(browser, { evidenceDir }) {
    this.browser = browser;
    this.evidenceDir = evidenceDir;
    this.sessions = [];
  }

  async session({ name = 'session', viewport = 'desktop', video = false, storageState } = {}) {
    await mkdir(this.evidenceDir, { recursive: true });
    const profile = typeof viewport === 'string' ? VIEWPORTS[viewport] || VIEWPORTS.desktop : viewport;
    const context = await this.browser.newContext({
      ...profile,
      storageState,
      recordVideo: video ? { dir: join(this.evidenceDir, 'video'), size: { width: 1280, height: 720 } } : undefined,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const session = new Session({ name, context, page, evidenceDir: this.evidenceDir, viewport });
    this.sessions.push(session);
    return session;
  }

  async close() {
    await this.browser.close();
  }
}

export async function createEngine({ evidenceDir, headless = true, executablePath } = {}) {
  prepareRuntime();
  const browser = await chromium.launch({
    headless,
    executablePath: executablePath || chromiumExecutable(),
    args: chromiumArgs(),
    env: launchEnv(),
  });
  return new BrowserEngine(browser, { evidenceDir });
}
