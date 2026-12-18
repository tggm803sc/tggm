import assert from 'node:assert/strict';
import { randomBytes, randomUUID, generateKeyPairSync } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBetaPortal } from './server.mjs';
import { hashPassword, sha256 } from './portal-policy.mjs';
import { BETA_REPORT_SCHEMA, verifyBetaReport } from './reports.mjs';

const module = process.env.TGG_PLAYWRIGHT_MODULE ||
  new URL('../../world/node_modules/playwright/index.mjs', import.meta.url).href;
const { chromium } = await import(module);
const root = await mkdtemp(join(tmpdir(), 'tgg-beta-browser-'));
const policyBlocksSave = process.env.TGG_BETA_EXPECT_POLICY_BLOCKED_DOWNLOADS === '1';
let portal, browser;
try {
  const artifactDirectory = join(root, 'staging');
  const stateDirectory = join(root, 'state');
  await mkdir(artifactDirectory);
  const file = randomUUID();
  const archive = Buffer.from('PK\x03\x04fixture browser test');
  const invite = randomBytes(32).toString('base64url');
  await writeFile(join(artifactDirectory, file + '.zip'), archive);
  const pass = 'browser-fixture-track-password';
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  portal = await createBetaPortal({
    artifactDirectory, stateDirectory, signKeyId: 'browser-fixture', signPrivateKey: privateKey.export({ format: 'pem', type: 'pkcs8' }),
    manifest: {
      trackPasswordHashes: { 'closed-beta': await hashPassword(pass) },
      invites: [{ track: 'closed-beta', digest: sha256(invite), expiresAt: new Date(Date.now() + 60_000).toISOString() }],
      releases: [{ id: 'browser-fixture', track: 'closed-beta', title: 'Branch playtest', changelog: ['Checked the route'],
        commit: 'ab'.repeat(20), artifact: { id: file, filename: 'desktop.zip', bytes: archive.length, sha256: sha256(archive) } }],
    },
  });
  const origin = await portal.listen(0);
  browser = await chromium.launch({
    executablePath: process.env.TGG_CHROMIUM_BIN || undefined,
    headless: true, downloadsPath: root, args: ['--disable-dev-shm-usage', '--disable-gpu'],
  });
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
  const errors = [];
  desktop.on('pageerror', (error) => errors.push(error.message));
  await desktop.goto(origin + '/beta');
  await desktop.getByText('Release tracks loaded.').waitFor();
  assert.equal(await desktop.getByText('Branch playtest').count(), 0);
  await desktop.getByLabel('Release track').selectOption('closed-beta');
  await desktop.getByLabel('Account action').selectOption('signup');
  await desktop.getByLabel('Tester handle').fill('browser-test');
  await desktop.getByLabel('Your tester password').fill('browser-fixture-personal-password');
  await desktop.getByLabel('Track password', { exact: true }).fill(pass);
  await desktop.getByLabel('One-time invite key').fill(invite);
  await desktop.getByRole('button', { name: 'Create tester account' }).click();
  await desktop.getByText('Tester account created.').waitFor();
  await desktop.getByText('Checked the route').waitFor();
  const [build] = await Promise.all([
    desktop.waitForEvent('download'), desktop.getByRole('link', { name: /Download ZIP/ }).click(),
  ]);
  assert.equal(build.suggestedFilename(), 'desktop.zip');
  if (!policyBlocksSave) assert.deepEqual(await readFile(await build.path()), archive);
  else {
    const result = await desktop.request.get(origin + '/api/beta/download/browser-fixture');
    assert.equal(result.status(), 200);
    assert.deepEqual(await result.body(), archive);
  }

  await desktop.getByLabel('Allow automatic crash counts for this session').check();
  await desktop.getByRole('button', { name: 'Save crash preference' }).click();
  await desktop.getByText('Crash counts enabled for this session.').waitFor();
  const crash = desktop.waitForResponse((response) => response.url().endsWith('/api/beta/crash') && response.status() === 201);
  await desktop.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'not uploaded', filename: 'https://private.invalid/' })));
  await crash;
  const persisted = await readFile(join(stateDirectory, 'portal-state.json'), 'utf8');
  assert.match(persisted, /runtime-error/);
  assert.doesNotMatch(persisted, /not uploaded|private\.invalid/);

  const report = { schema: BETA_REPORT_SCHEMA, report: { id: 'browser-report', createdAt: new Date().toISOString() }, signature: null };
  await desktop.getByLabel('Unsigned TGG Beta Report', { exact: false }).setInputFiles({
    name: 'unsigned.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(report)),
  });
  await desktop.getByLabel('Send this file to TGG for signing').check();
  const [signed, signatureResponse] = await Promise.all([
    desktop.waitForEvent('download'),
    desktop.waitForResponse((response) => response.url().endsWith('/api/beta/report/seal')),
    desktop.getByRole('button', { name: 'Sign and download copy' }).click(),
  ]);
  assert.equal(signed.suggestedFilename(), 'tgg-beta-report-signed.json');
  assert.equal(signatureResponse.status(), 200);
  const sealed = policyBlocksSave ? (await signatureResponse.json()).envelope : JSON.parse(await readFile(await signed.path(), 'utf8'));
  assert.equal(verifyBetaReport(sealed, publicKey, 'browser-fixture'), true);
  await desktop.getByRole('button', { name: 'Sign out' }).click();
  await desktop.getByText('Signed out.').waitFor();
  assert.equal(await desktop.getByText('Branch playtest').count(), 0);

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  mobile.on('pageerror', (error) => errors.push(error.message));
  await mobile.goto(origin + '/beta');
  await mobile.getByText('Release tracks loaded.').waitFor();
  await mobile.getByLabel('Release track').selectOption('closed-beta');
  await mobile.getByLabel('Account action').selectOption('signup');
  await mobile.getByLabel('One-time invite key').waitFor({ state: 'visible' });
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'mobile portal has horizontal overflow');
  assert.deepEqual(errors, []);
  console.log('TGG beta portal Chromium: desktop signup, gated ZIP, opt-in redacted crash, signed export and sign-out; portrait form no overflow; no page errors.' +
    (policyBlocksSave ? ' Protected browser environment: download events and verified HTTP bytes checked, not a saved local file.' : ' Both saved downloads verified.'));
} finally {
  await browser?.close();
  await portal?.close();
  await rm(root, { recursive: true, force: true });
}
