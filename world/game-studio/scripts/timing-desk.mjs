/**
 * TGG Timing Desk, offline receipt-only trace. No capture, network, filesystem
 * paths, raw logs or device commands. Feed a JSON receipt via stdin, e.g.:
 *   node world/game-studio/scripts/timing-desk.mjs < controller-receipt.json
 *
 * schema: tgg-timing-receipt-1; clock: local-monotonic; observedAtMs: relative
 * end time; events: ordered {atMs,type} on ONE observer's monotonic clock.
 * type: ready | handoff | feed | stale | revoke | input | motion | measurement.
 * input/motion: numerical seq (0..65535); motion: observed distanceCm.
 * measurement: metric ("frame-gap" or "edit-to-preview"), startMs.
 * A feed event means the local observer saw a new frame, not that a vehicle moved.
 * Do not combine sender/receiver wall clocks or process raw relay/server logs.
 */
import { pathToFileURL } from 'node:url';

const MAX_BYTES = 128 * 1024;
const MAX_EVENTS = 1024;
const MAX_MS = 60 * 60 * 1000;
const FRESH_MS = 1500;
const TYPES = new Set(['ready','handoff','feed','stale','revoke','input','motion','measurement']);
const DIRECT = new Set(['frame-gap','edit-to-preview']);
const goodMs = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= MAX_MS;
const goodSeq = n => Number.isInteger(n) && n >= 0 && n <= 65535;
const round = n => Math.round(n * 1000) / 1000;

function summary(values) {
  const s = [...values].sort((a,b) => a-b);
  const rank = q => round(s[Math.ceil(s.length * q) - 1]);
  return { count:s.length, p50Ms:s.length >= 5 ? rank(.5) : null,
    p95Ms:s.length >= 20 ? rank(.95) : null };
}

export function timingDesk(receipt) {
  if (!receipt || receipt.schema !== 'tgg-timing-receipt-1' ||
      receipt.clock !== 'local-monotonic' || !goodMs(receipt.observedAtMs) ||
      !Array.isArray(receipt.events) || receipt.events.length > MAX_EVENTS) {
    throw new Error('Invalid local timing receipt.');
  }
  let ready=false, handoff=false, revoked=false, lastFeed=null, lastAt=-1;
  let eraMotion=false, checkedMotion=0;
  const pending=new Map();
  const metrics={'frame-gap':[], 'edit-to-preview':[], 'input-to-observed-motion':[]};
  const fresh = now => lastFeed !== null && now-lastFeed <= FRESH_MS;
  for (const e of receipt.events) {
    if (!e || !TYPES.has(e.type) || !goodMs(e.atMs) ||
        e.atMs < lastAt || e.atMs > receipt.observedAtMs) throw new Error('Invalid trace event.');
    lastAt=e.atMs;
    if (e.type==='ready') ready=true;
    if (e.type==='handoff') {
      if (!ready) throw new Error('Handoff before preview ready.');
      handoff=true; revoked=false; lastFeed=null; pending.clear(); eraMotion=false;
    }
    if (e.type==='revoke') {
      handoff=false; revoked=true; lastFeed=null; pending.clear(); eraMotion=false;
    }
    if (e.type==='stale') { lastFeed=null; pending.clear(); eraMotion=false; }
    if (e.type==='feed' && handoff) {
      if (!fresh(e.atMs)) { pending.clear(); eraMotion=false; }
      lastFeed=e.atMs;
    }
    if (e.type==='input' || e.type==='motion') {
      if (!goodSeq(e.seq)) throw new Error('Invalid input or motion sequence.');
      if (e.type==='motion' && (typeof e.distanceCm !== 'number' ||
          !Number.isFinite(e.distanceCm) || e.distanceCm < 0 ||
          e.distanceCm > 100000)) throw new Error('Invalid observed motion.');
      if (handoff && fresh(e.atMs)) {
        if (e.type==='input') {
          // Reused, in-flight sequence numbers make a correlation ambiguous.
          pending.set(e.seq, pending.has(e.seq) ? null : e.atMs);
        } else if (pending.has(e.seq)) {
          const started=pending.get(e.seq);
          pending.delete(e.seq);
          if (started !== null && e.atMs > started && e.distanceCm >= 1) {
            metrics['input-to-observed-motion'].push(e.atMs-started);
            eraMotion=true; checkedMotion++;
          }
        }
      }
    }
    if (e.type==='measurement') {
      if (!DIRECT.has(e.metric) || !goodMs(e.startMs) || e.startMs >= e.atMs)
        throw new Error('Invalid local timing measurement.');
      metrics[e.metric].push(e.atMs-e.startMs);
    }
  }
  const state=!ready ? 'startup-not-ready' : revoked ? 'handoff-revoked' :
    !handoff ? 'no-handoff' : !fresh(receipt.observedAtMs) ?
    lastFeed===null ? 'feed-missing-or-stale' : 'feed-stale' : 'feed-fresh';
  const verified=state==='feed-fresh' && eraMotion;
  const next={
    'startup-not-ready':'Verify that the disposable preview starts.',
    'no-handoff':'Verify a handoff in the disposable test before timing controls.',
    'handoff-revoked':'Treat controls as off. Use a newly consented handoff for another test.',
    'feed-missing-or-stale':'Verify fresh feed separately before timing controller motion.',
    'feed-stale':'Verify feed freshness before testing controller timing.',
    'feed-fresh':verified ? 'Repeat matched motion checks to collect comparable samples.' :
      'Use an observed motion check; feed alone does not verify control.',
  };
  return {schema:'tgg-timing-report-1', scope:'local receipt only; no cross-device latency or physical-device inference',
    state, motion:verified?'observed-and-correlated':'unverified', completedMotionChecks:checkedMotion,
    next:next[state], metrics:Object.fromEntries(Object.entries(metrics).map(([key,v])=>[key,summary(v)]))};
}

async function cli() {
  if (process.argv.length !== 2) throw new Error('Pass one local receipt via stdin.');
  let bytes=0;
  const chunks=[];
  for await (const chunk of process.stdin) {
    bytes+=chunk.length;
    if (bytes>MAX_BYTES) throw new Error('Local receipt exceeds the size limit.');
    chunks.push(chunk);
  }
  const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  console.log(JSON.stringify(timingDesk(parsed),null,2));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  cli().catch(() => {
    console.error('Timing Desk: rejected receipt. Use local monotonic timing JSON (max 128 KiB, 1024 events).');
    process.exitCode=1;
  });
}
