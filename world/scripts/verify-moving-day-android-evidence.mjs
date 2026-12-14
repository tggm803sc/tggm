import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFile, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const required=[
  'build-origin.txt','android-os.txt','android-native-chrome-start.json','android-browser-launch.json','android-os-game-menu.png',
  'android-os-route-complete.png','route.log','batch17-acceptance.json',
];
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const parsed = bytes => JSON.parse(String(bytes));

export async function verifyEvidence(expect, read) {
  const receipt=parsed(await read('tgg-android-verification.json'));
  for(const [key,value] of Object.entries(expect.run)) {
    assert(value && receipt.run?.[key]===value,'Wrong CI run identity: '+key);
  }
  assert.ok(!receipt.physicalDeviceVerified && receipt.physicalDeviceVerified===false,'Emulator must not claim physical verification');
  const files={};
  for(const name of required) {
    const bytes=await read(name);
    const entry=receipt.fileEvidence?.[name];
    assert.ok(bytes.length>0 && entry?.bytes===bytes.length && entry.sha256===digest(bytes),'Missing or changed evidence: '+name);
    files[name]=bytes;
  }
  const origin=Object.fromEntries(String(files['build-origin.txt']).trim().split('\n').map(line=>line.split('=')));
  for(const [key,value] of Object.entries(expect.source)) {
    assert(value && origin[key]===value && receipt.source?.[key]===value,'Wrong compiled game origin: '+key);
  }
  const guest=parsed(files['android-native-chrome-start.json']);
  assert(guest.serial==='emulator-5554' && guest.app==='com.android.chrome' && guest.localGameTab===true && /Android/i.test(guest.ua),'Missing native Chrome local game tab');
  const chrome=parsed(files['android-browser-launch.json']);
  const boot=String(files['android-os.txt']).trim().split(/\r?\n/);
  assert(boot[1]==='35' && boot[2]==='1' && /^package:/.test(boot[3]||'') && /Chrome|chrome/i.test(boot[3]),'Android 35 emulator and Chrome package not proven');
  assert(chrome.serial==='emulator-5554' && chrome.menuReady && chrome.touch>0 &&
    /Android/i.test(chrome.ua+' '+chrome.platform) && /Chrome\//.test(chrome.ua),'Actual Android Chrome menu was not proved');
  const route=parsed(files['batch17-acceptance.json']);
  assert(route.actualAndroidOS===true && route.physicalAndroid===false && route.input==='touch' &&
    route.normalControlsOnly===true && route.debugTeleportUsed===false && route.passed===true &&
    Array.isArray(route.failures) && route.failures.length===0,'Full normal Android route not passed');
  const log=String(files['route.log']);
  for(const pattern of [/ACTUAL_ANDROID_GAME_MENU/, /STEP life:start\b/, /STEP family-door:continued-outside\b/,
    /STEP family-door:normal-touch-round-trip/, /RESULT PASS \d+ steps 0 failures/]) {
    assert(pattern.test(log),'Missing route evidence '+pattern);
  }
  for(const name of ['android-os-game-menu.png','android-os-route-complete.png']) {
    const b=files[name];
    assert(b.length>32 && b.subarray(0,8).toString('hex')==='89504e470d0a1a0a' &&
      b.subarray(12,16).toString()==='IHDR' && b.readUInt32BE(16)>0 && b.readUInt32BE(20)>0,'Invalid Android screenshot: '+name);
  }
  assert(Object.keys(receipt.assertions||{}).length>=8 && Object.values(receipt.assertions).every(state=>state==='passed'),
    'Maker omitted or did not pass an assertion');
  return {complete:true,run:receipt.run,source:receipt.source,physicalDeviceVerified:false};
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const env=process.env;
    const result=await verifyEvidence({
      run:{id:env.TGG_EXPECT_RUN,attempt:env.TGG_EXPECT_ATTEMPT,workflowSha:env.TGG_EXPECT_WORKFLOW_SHA},
      source:{source:env.TGG_EXPECT_SOURCE,'tested-merge':env.TGG_EXPECT_MERGE,artifact:env.TGG_EXPECT_ARCHIVE,sha256:env.TGG_EXPECT_DIGEST},
    },name=>readFile(join(env.TGG_EVIDENCE_DIR,name)));
    console.log('TGG independent evidence PASS',JSON.stringify(result));
    if(env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY,'## Independent verifier: PASS — exact Android emulator run and complete evidence matched.\n');
  }catch(error){
    console.error('TGG independent evidence BLOCKED:',error.message);
    if(process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,'## Independent verifier: BLOCKED — complete matching evidence was not proved.\n');
    process.exitCode=1;
  }
}
