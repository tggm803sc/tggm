import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { summarizeBetaEvidence } from '../scripts/lib/beta-evidence.mjs';

const expectedBuild = 'a'.repeat(40);
const pr = { number: 463, head: 'b'.repeat(40) };
const stamp = 'base=' + 'c'.repeat(40) + '\nhead=' + pr.head + '\nmerge=' + expectedBuild;
const anyValid = {
  buildRef: expectedBuild,
  physicalAndroid: false,
  input: 'touch',
  viewport: { width: 390, height: 844 },
  route: 'fresh-garage-through-first-paid-producer-gig',
  normalControlsOnly: true,
  debugTeleportUsed: false,
  passed: true,
  failures: [],
  steps: [{ name: 'life:start' }],
};
const one = (report, extra = {}, args = {}) =>
  summarizeBetaEvidence({ expectedBuild, pr, artifactSets: [{ report, ...extra }], ...args });
const persistedFixture = {
  ...anyValid,
  steps: [
    { name: 'life:start', profile: 'PRIVATE_FIXTURE_ID' },
    { name: 'evidence:family-home', screenshot: '/private/runner/path/family-home.png' },
    ...Array.from({ length: 124 }, () => ({ name: 'walk:unpublished-private-title' })),
    { name: 'chapter:continue-preserved', keys: true, lease: '2B', studio: true, furniture: [{}] },
    { name: 'career:first-producer-paid', payout: 40, receipt: { day: 1, at: 123 } },
    { name: 'career:first-producer-receipt-preserved', cash: 1170, receipt: { day: 1, at: 123 } },
  ],
};
const roomNames = ['family-home', 'apartments', 'chester', 'wild-kingdom', 'i77-corridor'];
const goodLog = roomNames.map(name => 'PASS ' + name + ' · 20 solids · 5 floors · 5 room walks · 3 doorways').join('\n') +
  '\nWalkability gate passed: every environment is standable, reachable and clear.';

test('129-step known-shape pass keeps build identity, milestones, screenshot presence and no device claims', () => {
  const z = one(persistedFixture, { pngs: new Set(['family-home.png']) });
  const r = z.runs[0];
  assert.equal(z.status, 'pass');
  assert.deepEqual(z.build, { checkout: expectedBuild, pr: { ...pr, association: 'caller-supplied' } });
  assert.equal(z.releaseReadiness, 'not-assessed');
  assert.equal(r.stepCount, 129);
  assert.equal(r.mode.device, 'emulated-touch');
  assert.equal(r.mode.physicalAndroid, false);
  assert.deepEqual(r.lastPassed, { checkpoint: 'career:first-producer-receipt-preserved', step: 129 });
  assert.equal(r.lastFailed, null);
  assert.equal(r.milestones.apartmentReload.status, 'pass');
  assert.equal(r.milestones.careerPayout.status, 'pass');
  assert.equal(r.milestones.careerReload.status, 'pass');
  assert.equal(r.milestones.homeReturnReload.status, 'unknown');
  assert.equal(r.collision.status, 'unknown');
  assert.equal(r.routeScreenshots.status, 'pass');
  assert.deepEqual(r.routeScreenshots.present, ['family-home.png']);
  for (const secret of ['PRIVATE_FIXTURE_ID', 'unpublished-private-title', '/private/runner', '1170']) {
    assert.ok(!JSON.stringify(z).includes(secret), secret);
  }
});

test('timeout preserves the last completed checkpoint, last failure class and missing payout evidence', () => {
  const z = one({
    ...anyValid, route: undefined, passed: false,
    base: 'https://private.example.com/?token=SECRET', failures: [{ name: 'run', reason: 'Timeout 45000ms at personal_data@example.com' }],
    steps: [{ name: 'career:meridian-road' }, { name: 'cinematic:skip' }, { name: 'walk:stalled-diagnostic' }],
  }, { pngs: new Set(['acceptance-failure.png']) });
  assert.equal(z.status, 'fail');
  const r = z.runs[0];
  assert.deepEqual(r.lastPassed, { checkpoint: 'career:meridian-road', step: 1 });
  assert.deepEqual(r.lastFailed, { checkpoint: 'run', reason: 'timeout' });
  assert.equal(r.milestones.careerPayout.status, 'unknown');
  assert.ok(!JSON.stringify(z).includes('SECRET'));
  assert.ok(!JSON.stringify(z).includes('personal_data'));
});

test('wrong/missing build, explicit skips and unauthorized movement never become a pass', () => {
  for (const report of [
    { ...anyValid, buildRef: 'c'.repeat(40) }, { ...anyValid, buildRef: undefined },
    { ...anyValid, debugTeleportUsed: undefined }, { ...anyValid, normalControlsOnly: false },
    { ...anyValid, steps: [...anyValid.steps, { name: 'career:first-producer-paid', skipped: true }] },
    { ...anyValid, steps: [...anyValid.steps, { name: 'life:start', status: 'SKIPPED' }] },
  ]) assert.equal(one(report).status, 'blocked');
  assert.equal(one({ ...anyValid, passed: undefined }).status, 'unknown');
  assert.equal(one(undefined).status, 'unknown');
  assert.equal(one(undefined, { reportError: true }).status, 'blocked');
});

test('a console self-test, unmatched receipt or screenshot never stands in for actual payout/reload', () => {
  const z = one({ ...anyValid, steps: [
    { name: 'studio:self-test', careerPayoutVerified: false },
    { name: 'career:first-producer-paid', payout: 15, receipt: { day: 1, at: 200 } },
    { name: 'career:first-producer-receipt-preserved', cash: 40, receipt: { day: 1, at: 201 } },
  ] }).runs[0];
  assert.equal(z.milestones.careerPayout.status, 'pass');
  assert.equal(z.milestones.careerReload.status, 'unknown');
  assert.equal(one({ ...anyValid, steps: [{ name: 'studio:self-test' }] }).runs[0].milestones.careerPayout.status, 'unknown');
});

test('browser modes differ and an unsupported physical-device label is blocked', () => {
  assert.equal(one({ ...anyValid, input: 'keyboard' }).runs[0].mode.device, 'browser-keyboard');
  const z = one({ ...anyValid, physicalAndroid: true, rendererMode: 'Chromium SwiftShader software rendering' });
  assert.equal(z.status, 'blocked');
  assert.equal(z.runs[0].mode.device, 'physical-android-unverified');
  assert.equal(z.runs[0].mode.physicalAndroid, null);
});

test('comparison pairing requires existing safe filenames and the checkout and PR head stamp', () => {
  const pngs = new Set(['before-cockpit-idle.png', 'after-cockpit-idle.png']);
  const z = one(anyValid, { pngs, stamp }).runs[0].matchedScreenshots;
  assert.equal(z.status, 'pass');
  assert.equal(z.visualQuality, 'unknown');
  assert.deepEqual(z.present, [{ before: 'before-cockpit-idle.png', after: 'after-cockpit-idle.png' }]);
  assert.equal(one(anyValid, { pngs }).status, 'blocked');
  assert.equal(one(anyValid, { pngs: new Set(['after-cockpit-idle.png']), stamp }).status, 'blocked');
  assert.equal(one(anyValid, { pngs, stamp: stamp.replace(pr.head, 'e'.repeat(40)) }).status, 'blocked');
});

test('walkability report accepts only complete same-build scope and shows an exact failing environment', () => {
  assert.equal(one(anyValid, { walkability: goodLog, stamp }).runs[0].collision.status, 'pass');
  assert.equal(one(anyValid, { walkability: goodLog }).status, 'blocked');
  assert.equal(one(anyValid, { walkability: goodLog.split('\n')[0], stamp }).runs[0].collision.status, 'unknown');
  const failed = one(anyValid, { walkability: goodLog.replace('PASS chester', 'FAIL chester'), stamp });
  assert.equal(failed.status, 'fail');
  assert.deepEqual(failed.runs[0].collision.failed, ['chester']);
});

test('known full homeward receipt depends on same actual post-reload receipt and keys', () => {
  const z = one({ ...anyValid, route: 'fresh-garage-paid-producer-and-back-inside-family-home', steps: [
    { name: 'career:first-producer-paid', payout: 25, receipt: { day: 1, at: 123 } },
    { name: 'homeward:opening-chapter-preserved', keys: true, payout: 50, position: { x: 8, z: 3 }, receipt: { day: 1, at: 123 } },
  ] });
  assert.equal(z.runs[0].milestones.homeReturnReload.status, 'pass');
  assert.equal(z.runs[0].milestones.careerReload.status, 'pass');
});

test('CLI never follows embedded paths or symlink captures, and never prints raw source paths', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'tgg-beta-test-'));
  const cli = new URL('../scripts/summarize-beta-evidence.mjs', import.meta.url);
  try {
    const report = { ...anyValid, steps: [
      { name: 'life:start' }, { name: 'evidence:family-home', screenshot: '/private/source/family-home.png' },
    ] };
    await writeFile(join(dir, 'batch17-acceptance.json'), JSON.stringify(report));
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVQIHWP4DwABAQEAGN2NSAAAAABJRU5ErkJggg==', 'base64');
    await writeFile(join(dir, 'capture.png'), png);
    await symlink(join(dir, 'capture.png'), join(dir, 'family-home.png'));
    const invoke = () => spawnSync(process.execPath, [cli.pathname, '--build', expectedBuild, dir], { encoding: 'utf8' });
    const blocked = invoke();
    assert.equal(blocked.status, 2);
    assert.deepEqual(JSON.parse(blocked.stdout).runs[0].routeScreenshots.missing, ['family-home.png']);
    assert.ok(!blocked.stdout.includes('/private/source') && !blocked.stdout.includes(dir));
    await rm(join(dir, 'family-home.png'));
    await writeFile(join(dir, 'family-home.png'), png);
    assert.equal(invoke().status, 0);
    report.steps[1].screenshot = '../other/family-home.png';
    await writeFile(join(dir, 'batch17-acceptance.json'), JSON.stringify(report));
    assert.equal(invoke().status, 2);
    report.steps[1].screenshot = 'https://private.example.com/family-home.png';
    await writeFile(join(dir, 'batch17-acceptance.json'), JSON.stringify(report));
    assert.equal(invoke().status, 2);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('verified supplemental comparison does not make a known route unknown', () => {
  const z = summarizeBetaEvidence({ expectedBuild, pr, artifactSets: [
    { report: anyValid },
    { pngs: new Set(['before-cockpit-idle.png', 'after-cockpit-idle.png']), stamp },
  ] });
  assert.equal(z.status, 'pass');
  assert.equal(z.runs[1].run.status, 'unknown');
  assert.equal(z.runs[1].matchedScreenshots.status, 'pass');
});

test('partial beta evidence survives a missing touch shard and cannot pass', async t => {
  const root = await mkdtemp(join(tmpdir(),'beta-incomplete-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const {mkdir,readFile} = await import('node:fs/promises');
  const {fileURLToPath} = await import('node:url');
  const shard = join(root,'tgg-beta-shard-'+expectedBuild+'-keyboard');
  await mkdir(join(shard,'keyboard'),{recursive:true});
  await writeFile(join(shard,'keyboard','run.log'),'drive interrupted');
  const output=join(root,'out');
  const script=fileURLToPath(new URL('../../.github/scripts/aggregate-world-beta.mjs',import.meta.url));
  const result=spawnSync(process.execPath,[script,root,output,expectedBuild],{encoding:'utf8'});
  assert.equal(result.status,1);
  assert.match(result.stderr,/touch:/);
  assert.equal(await readFile(join(output,'keyboard','run.log'),'utf8'),'drive interrupted');
});