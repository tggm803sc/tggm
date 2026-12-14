// Deterministic evidence maker; this does not infer a pass from screenshots.
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile, appendFile } from 'node:fs/promises';
import { join } from 'node:path';

const out=process.env.TGG_EVIDENCE_DIR;
if(!out) throw new Error('TGG_EVIDENCE_DIR is required');
await mkdir(out,{recursive:true});
const read=async name=>readFile(join(out,name),'utf8').catch(()=>null);
const json=async name=>{const body=await read(name);return body?JSON.parse(body):null;};
const origin=await read('build-origin.txt');
const boot=await read('android-os.txt');
const nativeChrome=await json('android-native-chrome-start.json');
const chrome=await json('android-browser-launch.json');
const route=await json('batch17-acceptance.json');
const log=await read('route.log');
const saw=(pattern)=>pattern.test(log||'');
const failed=saw(/FAIL run|RUN ERROR/);
const state=(ok,attempted=false)=>ok?'passed':attempted?'failed':'not-run';
const packageMatch=boot?.match(/package:[^\n]+chrome[^\n]*/i)?.[0] || null;
const lines=boot?.trim().split(/\r?\n/) || [];
const receipt={
  verifier:'TGG Device Cloud / Moving Day Android OS verifier',
  physicalDeviceVerified:false,
  run:{id:process.env.GITHUB_RUN_ID,attempt:process.env.GITHUB_RUN_ATTEMPT,workflowSha:process.env.GITHUB_SHA},
  image:'Android API 35 Google Play x86_64 disposable emulator',
  source:origin?Object.fromEntries(origin.trim().split('\n').map(line=>line.split('='))):null,
  os:boot?{release:lines[0],api:lines[1],reportedQemu:lines[2],chromePackage:packageMatch,
    chromeVersion:boot.match(/versionName=([^\s]+)/)?.[1] || null}:null,
  nativeChrome,
  browser:chrome,
  assertions:{
    archiveDigest:state(Boolean(origin)),
    androidBoot:state(Boolean(boot),Boolean(origin)),
    chromePackage:state(Boolean(packageMatch),Boolean(boot)),
    nativeChromeGameTab:state(Boolean(nativeChrome?.localGameTab),Boolean(packageMatch)),
    gameMenuInAndroid:state(Boolean(chrome?.menuReady),Boolean(packageMatch)),
    newCareer:state(saw(/STEP life:start\b/),Boolean(chrome?.menuReady)&&failed),
    outdoorContinue:state(saw(/STEP family-door:continued-outside\b/),saw(/STEP evidence:family-door-outside-saved\b/)&&failed),
    heldTouchDoorRoundTrip:state(Boolean(route?.passed)&&saw(/STEP family-door:normal-touch-round-trip\b/),
      saw(/STEP family-door:continued-outside\b/)&&failed),
  },
  caveat:'Android OS runs inside a GitHub-hosted emulator with software GPU rendering; this does not certify physical Android, Samsung, frame-rate, or personal-save behavior.',
  route:route?{passed:route.passed,failures:route.failures,steps:route.steps,observedRenderer:route.persisted?.perf?.graphics?.renderer??null}:null,
  artifacts:(await Promise.all(['build-origin.txt','android-os.txt','android-native-chrome-start.json','android-chrome-start-blocker.txt','android-browser-launch.json','android-os-game-menu.png','android-os-route-complete.png','android-device-final.png','route.log','emulator.log','http.log','batch17-acceptance.json'].map(async name=>await access(join(out,name)).then(()=>name,()=>null)))).filter(Boolean),
};
receipt.fileEvidence=Object.fromEntries(await Promise.all(receipt.artifacts.map(async name=>{
  const bytes=await readFile(join(out,name));
  return [name,{bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}];
})));
await writeFile(join(out,'tgg-android-verification.json'),JSON.stringify(receipt,null,2)+'\n');
const summary=[
  '## TGG verification: Moving Day on Android OS',
  '- Physical device verified: **no** (GitHub emulator).',
  '- Pinned archive: '+(receipt.source?.artifact || 'not verified'),
  '- Android / Chrome: '+(receipt.os?`${receipt.os.release} / API ${receipt.os.api} / ${receipt.os.chromeVersion||'unverified'}`:'not verified'),
  ...Object.entries(receipt.assertions).map(([k,v])=>`- ${k}: **${v}**`),
  '',
  receipt.caveat,
  'See the moving-day-actual-android-os artifact for the machine-readable receipt and any screenshots or logs.',
  '',
].join('\n');
if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,summary);
console.log(summary);
