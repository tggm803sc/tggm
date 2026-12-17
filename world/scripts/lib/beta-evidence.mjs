/**
 * Read-only index for the existing Playwright acceptance and walkability
 * evidence. Never emit runner URLs, absolute paths, raw diagnostics, save
 * records, profiles or capture contents. This is not a release decision.
 */
const sha = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const seen = (status, reason, extra = {}) => ({ status, reason, ...extra });
const keys = text => new Set(text.trim().split(/\s*;\s*/));
const routes = keys(`fresh-garage-through-first-paid-producer-gig;
  fresh-garage-to-furnished-2b-and-recording;fresh-bedroom-to-garage-to-main-street;
  southbound-richburg-and-chester-return;unit-2b-recording-studio;
  fresh-garage-paid-producer-and-back-inside-family-home`);
const screenshotKinds = keys(`family-home;garage-starter-car;garage-main-street;interstate;charlotte-arrival;
  chapter-purchased-chair;apartment-2b;chapter-first-paid-producer-after-reload;batch17-acceptance-studio;
  acceptance-failure;richburg;chester-return;family-return;kitchen-return;homeward-721-east-crossing;
  homeward-parked-in-family-garage;homeward-family-kitchen;homeward-family-kitchen-after-continue;
  cockpit-idle;drive-low;reverse-balanced;rear-on;rear-quarter;
  house-frontage;street-day;porch-day;porch-dusk;frontage-day;frontage-dusk`);
const mainCheckpoints = keys(`run;chapter:startup;life:start;garage:starter-parked;phone:checked;
  moving-day:house;moving-day:load;garage:continue-resumed-car-and-load;garage:physical-main-street-handoff;
  garage:eastbound-turn;garage:eastbound-alignment;garage:legacy-town-handoff;garage:street-reveal;garage:street-reveal-skipped;
  vehicle:seated;chester:i77-lane-follow;i77:entered;i77:arrival;apartments:legacy-arrival-on-foot;apartments:eastbound-drive-to-lot;
  apartments:eastbound-stop;apartments:eastbound-parked-on-foot;apartments:parked;apartments:on-foot;
  apartment:lease;apartment:boxes;apartment:studio;chapter:chair-purchased;chapter:chair-used;chapter:continue-preserved;
  studio:console-open;studio:self-test;career:producer-gig-routed;career:meridian-road;career:8th-street-drive;
  career:vault-parking;career:vault-curb-approach;career:first-producer-paid;career:first-producer-receipt-preserved;
  walk:career: Vault entrance;walk:career: clear Vault pitch approach;walk:career: parked car;interact:enter the real Vault;
  interact:pitch the real room;interact:career 721 East car;cinematic:skip;screenshot;
  homeward:meridian-to-721-east;homeward:family-driveway-handoff;homeward:family-garage-approach;
  homeward:family-garage-stopped;walk:homeward: inside family kitchen;homeward:opening-chapter-preserved`);
const scopes = keys('run;walk;interact;drive;camera;apartment;apartments;career;chapter;collision;homeward;return;garage;i77;evidence;studio;phone;life');
const rooms = keys('family-home;apartments;chester;wild-kingdom;i77-corridor');
const historicReport = 'batch17-acceptance.json';

function checkpoint(name) {
  if (mainCheckpoints.has(name)) return name;
  if (typeof name !== 'string') return 'unclassified';
  if (name.startsWith('evidence:') && screenshotKinds.has(name.slice(9))) return name;
  const scope = name.split(':', 1)[0];
  return scopes.has(scope) ? scope + ':other' : 'unclassified';
}

const stepStatus = step => typeof step?.status === 'string' ? step.status.toLowerCase() : '';
const omittedStep = step => step?.skipped === true || step?.blocked === true ||
  ['skip', 'skipped', 'blocked', 'unknown', 'not-run'].includes(stepStatus(step));
const failedStep = step => step?.passed === false || ['fail', 'failed', 'error', 'timeout'].includes(stepStatus(step));

function skipStep(step) {
  return omittedStep(step) || failedStep(step) ||
    step?.name === 'cinematic:skip' || step?.name?.endsWith?.('-skipped') ||
    step?.name?.includes?.('diagnostic') || step?.name === 'screenshot' ||
    step?.name?.startsWith?.('evidence:');
}

function failureCode(raw) {
  if (typeof raw !== 'string') return 'reported-failure';
  if (/strict mode violation/i.test(raw)) return 'locator-ambiguous';
  if (/timeout|timed out|deadline/i.test(raw)) return 'timeout';
  if (/collision|collider|obstruct/i.test(raw)) return 'collision';
  if (/pageerror|page closed|browser closed/i.test(raw)) return 'browser-error';
  if (/lost or duplicated|no positive cash payout/i.test(raw)) return 'save-or-payout';
  return 'reported-failure';
}

function checkMode(report) {
  const input = ['touch', 'keyboard'].includes(report?.input) ? report.input : 'unknown';
  if (report?.physicalAndroid === true) {
    return { input, device: 'physical-android-unverified', physicalAndroid: null };
  }
  if (report?.physicalAndroid !== false || input === 'unknown') return { input, device: 'unknown', physicalAndroid: null };
  return { input, device: input === 'touch' ? 'emulated-touch' : 'browser-keyboard', physicalAndroid: false };
}

function receipt(value) {
  return record(value) && Number.isSafeInteger(value.day) && value.day >= 0 &&
    ((Number.isFinite(value.at) && value.at > 0) ||
      (typeof value.at === 'string' && value.at.length <= 40 && Number.isFinite(Date.parse(value.at))));
}

function summarizeMilestones(steps) {
  const find = name => steps.findLast(step => step.name === name && !skipStep(step));
  const apartment = find('chapter:continue-preserved');
  const paid = find('career:first-producer-paid');
  const reloaded = find('career:first-producer-receipt-preserved');
  const homeward = find('homeward:opening-chapter-preserved');
  const payoutPresent = receipt(paid?.receipt) && Number.isSafeInteger(paid?.payout) && paid.payout > 0;
  const receiptSurvived = payoutPresent && receipt(reloaded?.receipt) && Number.isFinite(reloaded?.cash) &&
    reloaded.receipt.day === paid.receipt.day && reloaded.receipt.at === paid.receipt.at;
  const homeReceiptSurvived = payoutPresent && receipt(homeward?.receipt) && Number.isFinite(homeward?.payout) &&
    homeward.keys === true && Number.isFinite(homeward.position?.x) && Number.isFinite(homeward.position?.z) &&
    homeward.receipt.day === paid.receipt.day && homeward.receipt.at === paid.receipt.at;
  return {
    apartmentReload: apartment
      ? apartment.keys === true && typeof apartment.lease === 'string' && apartment.lease.length > 0 &&
          apartment.studio === true && Array.isArray(apartment.furniture) && apartment.furniture.length > 0
        ? seen('pass', 'furnishing-lease-keys-and-studio-checkpoint')
        : seen('unknown', 'reload-fields-missing')
      : seen('unknown', 'reload-checkpoint-missing'),
    careerPayout: payoutPresent ? seen('pass', 'positive-payout-with-receipt') : seen('unknown', 'paid-checkpoint-missing-or-incomplete'),
    careerReload: receiptSurvived || homeReceiptSurvived ? seen('pass', 'same-receipt-after-continue') : seen('unknown', 'matching-post-reload-receipt-missing'),
    homeReturnReload: homeReceiptSurvived ? seen('pass', 'family-home-keys-and-same-receipt-after-continue') : seen('unknown', 'return-reload-checkpoint-missing-or-incomplete'),
  };
}

/** A reported absolute source path is never opened; require the expected known
 * basename and check only the separately scanned, safe sibling artifact names. */
function captureFiles(steps, failureCount, pngs) {
  const expected = new Set();
  let unexpected = 0;
  for (const item of steps) {
    const name = item.name === 'screenshot' ? 'batch17-acceptance-studio' :
      typeof item.name === 'string' && item.name.startsWith('evidence:') ? item.name.slice(9) : null;
    if (name === null || !('screenshot' in item || 'path' in item)) continue;
    const source = item.screenshot ?? item.path;
    if (!screenshotKinds.has(name) || typeof source !== 'string' || source.includes('://') || source.split(/[\\/]/).at(-1) !== name + '.png' || /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(source)) {
      unexpected++;
    } else expected.add(name + '.png');
  }
  if (failureCount) expected.add('acceptance-failure.png');
  const present = [...expected].filter(file => pngs.has(file));
  const missing = [...expected].filter(file => !pngs.has(file));
  const extra = { present, missing, unrecognizedReferenceCount: unexpected };
  return missing.length || unexpected ? seen('blocked', 'referenced-capture-unavailable', extra)
    : expected.size ? seen('pass', 'referenced-files-present', extra)
      : seen('unknown', 'no-capture-references', extra);
}

function parseStamp(input) {
  if (typeof input !== 'string') return null;
  const entries = {};
  for (const line of input.trim().split(/\r?\n/)) {
    const row = line.match(/^(base|head|merge|build)=([0-9a-f]{40})$/);
    if (!row || entries[row[1]]) return null;
    entries[row[1]] = row[2];
  }
  if (!entries.build && !entries.merge) return null;
  if (entries.build && entries.merge && entries.build !== entries.merge) return null;
  return entries;
}

function collision(log, stamp, build) {
  if (typeof log !== 'string') return seen('unknown', 'walkability-log-missing', { scope: 'walkability-only' });
  if ((stamp?.build ?? stamp?.merge) !== build) return seen('blocked', 'walkability-build-unverified', { scope: 'walkability-only' });
  const checks = new Map();
  let duplicate = false;
  for (const line of log.split(/\r?\n/)) {
    const match = line.match(/^(PASS|FAIL) ([a-z-\d]+) · \d+ solids · \d+ floors · \d+ room walks · \d+ doorways$/);
    if (!match || !rooms.has(match[2])) continue;
    if (checks.has(match[2])) duplicate = true;
    checks.set(match[2], match[1]);
  }
  const failed = [...checks].filter(([, result]) => result === 'FAIL').map(([room]) => room);
  const extra = { scope: 'walkability-only', environmentCount: checks.size, failed };
  if (failed.length || /\b[1-9]\d* environment\(s\) failed the walkability gate\./.test(log)) return seen('fail', 'walkability-finding', extra);
  if (duplicate || checks.size !== rooms.size || !log.includes('Walkability gate passed: every environment is standable, reachable and clear.')) return seen('unknown', 'walkability-log-incomplete', extra);
  return seen('pass', 'complete-walkability-gate-log', extra);
}

function pairedCaptures(pngs, stamp, build, pr) {
  const present = [];
  const missing = [];
  for (const label of screenshotKinds) {
    const before = 'before-' + label + '.png';
    const after = 'after-' + label + '.png';
    if (pngs.has(before) && pngs.has(after)) present.push({ before, after });
    else if (pngs.has(before) || pngs.has(after)) missing.push(pngs.has(before) ? after : before);
  }
  const info = { present, missing, visualQuality: 'unknown', baseline: stamp?.base ?? null };
  if (!present.length && !missing.length) return seen('unknown', 'no-comparison-captures', info);
  if (!sha(stamp?.base) || stamp.base === build || (stamp.build ?? stamp.merge) !== build ||
    (pr && stamp.head !== pr.head)) {
    return seen('blocked', 'comparison-revision-unverified', info);
  }
  if (missing.length) return seen('blocked', 'incomplete-comparison-pair', info);
  return seen('pass', 'revision-scoped-file-pair-present', info);
}

export function summarizeBetaEvidence({ expectedBuild, pr = null, artifactSets = [] } = {}) {
  if (!sha(expectedBuild)) throw new TypeError('expected build must be a full lowercase SHA');
  if (pr !== null && (!Number.isSafeInteger(pr.number) || pr.number <= 0 || !sha(pr.head))) throw new TypeError('PR identity is invalid');
  const build = { checkout: expectedBuild, pr: pr ? { number: pr.number, head: pr.head, association: 'caller-supplied' } : null };
  const runs = artifactSets.map((data, index) => {
    const pngs = data.pngs instanceof Set ? data.pngs : new Set();
    const report = data.report;
    const stamp = parseStamp(data.stamp);
    const collisionAudit = collision(data.walkability, stamp, expectedBuild);
    const comparisons = pairedCaptures(pngs, stamp, expectedBuild, pr);
    const core = { artifactSet: index + 1, collision: collisionAudit, matchedScreenshots: comparisons };
    if (!record(report)) return {
      ...core, route: null,
      run: data.reportError ? seen('blocked', 'acceptance-report-unreadable') : seen('unknown', 'acceptance-report-missing'),
      source: { file: historicReport, reportedCheckout: null },
    };

    const source = { file: historicReport, reportedCheckout: sha(report.buildRef) ? report.buildRef : null };
    const route = routes.has(report.route) ? report.route : null;
    const mode = checkMode(report);
    const rawSteps = Array.isArray(report.steps) ? report.steps : null;
    const rawFail = Array.isArray(report.failures) ? report.failures : null;
    const normal = report.normalControlsOnly === true && report.debugTeleportUsed === false;
    const steps = rawSteps?.filter(record) ?? [];
    const failures = rawFail?.filter(record) ?? [];
    const safelyChecked = source.reportedCheckout === expectedBuild && normal && rawSteps && rawFail &&
      steps.length === rawSteps.length && failures.length === rawFail.length &&
      steps.every(s => typeof s.name === 'string');
    const viewport = Number.isInteger(report.viewport?.width) && Number.isInteger(report.viewport?.height) &&
      report.viewport.width > 0 && report.viewport.width <= 16384 && report.viewport.height > 0 && report.viewport.height <= 16384
      ? { width: report.viewport.width, height: report.viewport.height } : null;
    if (!safelyChecked) return { ...core, route, source, mode, viewport, run: seen('blocked',
      source.reportedCheckout !== expectedBuild ? 'acceptance-build-missing-or-mismatched' :
        !normal ? 'normal-control-proof-missing' : 'acceptance-steps-malformed') };

    const explicitStepFailures = steps.filter(failedStep);
    const skipped = steps.filter(omittedStep);
    const lastPassed = steps.findLast(s => typeof s.name === 'string' && !skipStep(s));
    const lastFailure = failures.at(-1) ?? explicitStepFailures.at(-1);
    const routeResult = failures.length || explicitStepFailures.length || report.passed === false
      ? seen('fail', 'acceptance-reported-failure')
      : mode.physicalAndroid === null ? seen('blocked', 'device-or-control-mode-unverified')
        : skipped.length ? seen('blocked', 'explicitly-skipped-or-unverified-steps')
          : report.passed === true && lastPassed && route ? seen('pass', 'reported-route-passed')
            : seen('unknown', 'route-result-or-scope-missing');
    const status = lastFailure ? {
      lastFailed: { checkpoint: checkpoint(lastFailure.name), reason: failureCode(lastFailure.reason ?? lastFailure.status) },
    } : { lastFailed: report.passed === false ? { checkpoint: null, reason: 'reported-failure' } : null };
    return {
      ...core, route, source, mode, viewport, run: routeResult, normalControls: normal,
      stepCount: steps.length, failureCount: failures.length + explicitStepFailures.length, skippedCount: skipped.length,
      lastPassed: lastPassed ? { checkpoint: checkpoint(lastPassed.name), step: steps.indexOf(lastPassed) + 1 } : null,
      ...status,
      milestones: summarizeMilestones(steps),
      routeScreenshots: captureFiles(steps, failures.length + explicitStepFailures.length, pngs),
    };
  });
  const rows = runs.filter(r => r.run.reason !== 'acceptance-report-missing' ||
    (r.matchedScreenshots.status !== 'pass' && r.collision.status !== 'pass')).map(r => r.run.status);
  const proofBlocks = runs.some(r => r.routeScreenshots?.status === 'blocked' || r.matchedScreenshots.status === 'blocked' || r.collision.status === 'blocked');
  const state = rows.includes('fail') || runs.some(r => r.collision.status === 'fail') ? 'fail'
    : rows.includes('blocked') || proofBlocks ? 'blocked'
      : rows.length && rows.every(x => x === 'pass') ? 'pass' : 'unknown';
  return { schemaVersion: 1, build, status: state, releaseReadiness: 'not-assessed', runs };
}
