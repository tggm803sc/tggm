import { auditWorldRoads, probeWorldRoads } from '../src/world/geo/world-survey.mjs';

const report={...auditWorldRoads(),gateProbes:probeWorldRoads()};
if(process.argv.includes('--json')) console.log(JSON.stringify(report,null,2));
else {
  console.log('# TGG World Survey: opening route');
  console.log('\nStatic road-link and gate audit. This is not a playthrough, region-completion claim, or device result.\n');
  for(const row of report.itinerary)
    console.log('- '+row.segment+' — '+row.state+' (out: '+(row.forward??'missing')+', return: '+(row.reverse??'missing')+').');
  for(const row of report.problems)console.log('- Source issue '+(row.id??'unknown')+': '+row.reason);
  console.log('\nNext per segment: inspect road surface, terrain grade, visibility, lighting and actual drive on phone.');
  console.log('Number of real gate predicates checked: '+report.gateProbes.length);
}
if(report.problems.length||report.itinerary.some(r=>!r.forward||!r.reverse)
    ||report.gateProbes.some(r=>!r.pass||!r.approachBlocked||!r.sideBlocked||!r.onFootBlocked))process.exitCode=1;
