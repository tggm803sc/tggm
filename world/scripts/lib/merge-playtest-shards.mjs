import { PROFILES, scorecardMarkdown } from './playtest-scorecard.mjs';

// The caller supplies canonical rows and one full, independently produced report per profile.
export function mergeShards(expected, shards, all) {
  const profiles = Object.keys(PROFILES);
  const rows = expected.map(row => ({...row, status:'untested', reason:'shard did not provide evidence'}));
  const errors = [];
  const key = row => JSON.stringify([row.profile,row.id]);
  const canonical = new Map(rows.map(row => [key(row),row]));
  if (rows.length !== 172 || canonical.size !== 172) errors.push('canonical matrix is not 172 unique checks');
  for (const profile of profiles) {
    const report = shards[profile];
    if (!report || report.version !== 1 || report.inProgress !== false ||
        report.mode !== (all?'scene-bank':'smoke') || !Array.isArray(report.rows)) {
      errors.push(profile+': missing or incomplete report');
      continue;
    }
    const records = new Map();
    let invalid = report.rows.length !== rows.length;
    for (const row of report.rows) {
      const k = key(row);
      if (!canonical.has(k) || row.tier !== canonical.get(k).tier || row.scene !== canonical.get(k).scene || records.has(k) || !['passed','failed','untested'].includes(row.status) ||
          (row.profile !== profile && row.status !== 'untested')) invalid = true;
      records.set(k,row);
    }
    const actual = Object.fromEntries(['passed','failed','untested'].map(status=>[status,report.rows.filter(row=>row.status===status).length]));
    if (Object.keys(actual).some(status=>actual[status]!==report.summary?.[status])) invalid=true;
    if (invalid) { errors.push(profile+': invalid or inconsistent rows'); continue; }
    if (report.setupError) errors.push(profile+': '+report.setupError);
    for (const row of rows.filter(row=>row.profile===profile)) {
      const source = records.get(key(row));
      if (source) Object.assign(row,source);
    }
  }
  const summary = Object.fromEntries(['passed','failed','untested'].map(status=>[status,rows.filter(row=>row.status===status).length]));
  const selected = rows.filter(row=>all || row.tier==='smoke');
  const complete = !errors.length && selected.length === (all?172:12) &&
    selected.every(row=>row.status==='passed') && summary.passed===selected.length && summary.failed===0;
  return {complete, report:{version:1,createdAt:new Date().toISOString(),mode:all?'scene-bank':'smoke',
    inProgress:false,engine:'Chromium (four separate profiles)',renderer:'SwiftShader',physicalDevicesTested:false,
    setupError:errors.length?errors.join('; '):null,profiles:PROFILES,summary,rows}};
}
export { scorecardMarkdown };
