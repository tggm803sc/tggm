/**
 * ONE TGG OS: one read-only integration registry, not an alternate deployment
 * control plane. Source of truth remains GitHub plus TGG CONNECT/Projects.
 */
export const REPOSITORY='tggm803sc/tggm';
export const TRACKS=Object.freeze([
  Object.freeze({
    id:'connect',pr:602,branch:'codex/connect-security-queue-integration',
    base:'dot/connect-private-sandbox-binding',
    expectedHead:'b6d16b6505df602110e55b304f8c8b15724dd330',
    name:'TGG CONNECT Security and Worker Queue',owner:'Star',
    contract:'tgg-connect/workflow-policy.mjs',
    workflows:['TGG CONNECT MCP and Worker'],
    gate:'Independent human security review and owner approval; private relay workflow policy defaults to deny.',
    integration:'Authentication, scoped worker queue, and immutable workflow verification.',
    launch:'owner-gated'
  }),
  Object.freeze({
    id:'native',pr:592,branch:'star/tgg-native-coding-agents',base:'main',
    name:'TGG Native Coding Agents',owner:'Star',
    contract:'tgg-native-agents/agent.mjs',
    workflows:[
      'TGG World App Check','TGG Cinematic Studio Acceptance',
      'TGG Native Coding Agents','TGG Framework Build Automation','TGG FLOW Regression'
    ],
    gate:'Verify Actions-created-PR repository permission; owner approves separate activation.',
    integration:'Bounded issue-patch preview; draft PR creation requires opt-in after activation.',
    launch:'owner-gated'
  }),
  Object.freeze({
    id:'fish',pr:594,branch:'star/tgg-fish-cloud-browser',base:'main',
    name:'TGG Fish Browser',owner:'Star',
    contract:'world/tools/tgg-browser/fish/policy.mjs',
    workflows:[
      'TGG Live Preview','TGG Server Verification','TGG Fish Cloud Browser',
      'TGG Framework Build Automation','TGG FLOW Regression','TGG World Pages',
      'TGG World App Check','TGG World Extended Beta','TGG Cinematic Studio Acceptance'
    ],
    gate:'Owner privacy/scope review before allowing public-site workflow dispatch.',
    integration:'Read-only approved public site inspections and evidence.',
    launch:'owner-gated'
  }),
  Object.freeze({
    id:'review',pr:595,branch:'star/tgg-review-suite',base:'main',
    name:'TGG Review Suite',owner:'Star',
    contract:'tgg-review/engine.mjs',
    workflows:[
      'TGG PR Review Suite','TGG FLOW Regression','TGG Framework Build Automation',
      'TGG World App Check','TGG Cinematic Studio Acceptance'
    ],
    gate:'Human review of findings and owner approval before PR-review activation.',
    integration:'Risk, governance, code-signal and verification evidence.',
    launch:'owner-gated'
  }),
  Object.freeze({
    id:'tv',pr:606,branch:'codex/tv-world-context-teardown',
    base:'codex/tv-menu-city-teardown',
    expectedHead:'6d8919b940ead1735b3759cc0739f51c05be6bc9',
    name:'TGG TV Renderer Lifecycle',owner:'Freebuff',
    contract:'world/scripts/acceptance-tv-remote.mjs',
    workflows:['TGG World TV Creator Comparison','TGG Live Preview',
      'TGG Server Verification','TGG World Pages'],
    gate:'Draft stack #606 → #604 → #589 → #537. Native Samsung browser and remote acceptance require owner authorization.',
    integration:'Hosted Chromium evidence for menu and World context release and replacement-session controls.',
    launch:'owner-gated'
  })
]);
export const TRACK_IDS=Object.freeze(TRACKS.map(t=>t.id));
export const PROTECTED_PRS=Object.freeze([522,531,537]);
export const SAFE_OPERATIONS=Object.freeze([
  'status','review-report','fish-inspect','native-preview','connect-status','tv-evidence'
]);
export function getTrack(id){
  const found=TRACKS.find(t=>t.id===id);
  if(!found)throw new Error('one_os_unknown_track');
  return found;
}
