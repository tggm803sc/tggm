export const PROFILES = Object.freeze({
  'tv-1080p': { width:1920, height:1080, input:'keyboard', quality:'low', displayProfile:'performance', deviceScaleFactor:0.75 },
  'desktop-720p': { width:1280, height:720, input:'keyboard', quality:'low', displayProfile:'performance', deviceScaleFactor:0.75 },
  'mobile': { width:390, height:844, input:'touch', quality:'low', displayProfile:'performance', deviceScaleFactor:1 },
  'xbox': { width:1280, height:720, input:'gamepad', quality:'low', displayProfile:'performance', deviceScaleFactor:0.75 },
});

export const SMOKE_CHECKS = Object.freeze([
  { id:'title', scene:'title-screen', tier:'smoke', actions:'Native Continue opens a disposable Chester career' },
  { id:'house', scene:'scene-family-home', tier:'smoke', actions:'Walk in the house, check HUD, open and close phone home' },
  { id:'driving', scene:'scene-neighborhood', tier:'smoke', actions:'Continue in car, accelerate, check instruments and clear windshield' },
]);

export function scorecardMarkdown(report) {
  const esc = value => String(value ?? '').replace(/[\r\n]/g,' ').replace(/\|/g,'\\|').replace(/</g,'&lt;');
  const lines = ['# TGG Playtest device scorecard', '', `Mode: ${report.mode}. ${report.summary.passed} passed, ${report.summary.failed} failed, ${report.summary.untested} untested.`,
    ...(report.inProgress ? ['', 'Partial report; the run has not finished.'] : []),
    ...(report.setupError ? ['', 'Setup error: '+esc(report.setupError)] : []),
    '', 'Chromium viewport/input emulation only. FPS is measured requestAnimationFrame cadence in this runner, not a physical device benchmark.',
    'Software-renderer smoke checks use the Performance display preset and lower desktop/TV/Xbox pixel density. Layout assertions still use the full CSS viewport.',
    'Scene-bank checks use the existing QA scene-entry hook. They do not verify every quest, transition, or interaction in a scene.',
    '', '| Profile | Scene / check | Outcome | Measured FPS | Evidence / notes |', '|---|---|---|---:|---|'];
  for (const row of report.rows) lines.push(
    `| ${esc(row.profile)} | ${esc(row.scene)} / ${esc(row.id)} | ${row.status} | ${row.frames?.meanObservedFps ?? '—'} | ${[row.screenshot,row.reason,...(row.errors || [])].filter(Boolean).map(esc).join('; ')} |`
  );
  return lines.join('\n')+'\n';
}
