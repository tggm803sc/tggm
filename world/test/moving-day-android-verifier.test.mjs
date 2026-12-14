import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyEvidence, digest } from '../scripts/verify-moving-day-android-evidence.mjs';

const expect={run:{id:'9',attempt:'1',workflowSha:'checkout'},source:{source:'commit','tested-merge':'merge',artifact:'27',sha256:'archive'}};
const encode=x=>Buffer.from(JSON.stringify(x));
function fixture() {
  const png=Buffer.alloc(38,0);
  Buffer.from('89504e470d0a1a0a','hex').copy(png);
  png.write('IHDR',12);png.writeUInt32BE(600,16);png.writeUInt32BE(1080,20);
  const files={
    'build-origin.txt':Buffer.from(Object.entries(expect.source).map(([k,v])=>k+'='+v).join('\n')),
    'android-os.txt':Buffer.from('15\n35\n1\npackage:/system/product/Chrome/com.android.chrome/base.apk\nversionName=124'),
    'android-native-chrome-start.json':encode({serial:'emulator-5554',app:'com.android.chrome',localGameTab:true,ua:'Android Chrome/124'}),
    'android-browser-launch.json':encode({serial:'emulator-5554',menuReady:true,touch:1,ua:'Android Chrome/124'}),
    'android-os-game-menu.png':png,'android-os-route-complete.png':Buffer.from(png),
    'batch17-acceptance.json':encode({actualAndroidOS:true,physicalAndroid:false,normalControlsOnly:true,
      debugTeleportUsed:false,passed:true,failures:[],input:'touch'}),
    'route.log':Buffer.from('ACTUAL_ANDROID_GAME_MENU\nSTEP life:start\nSTEP family-door:continued-outside\nSTEP family-door:normal-touch-round-trip\nRESULT PASS 32 steps 0 failures'),
  };
  const receipt={run:{...expect.run},source:{...expect.source},physicalDeviceVerified:false,
    fileEvidence:{},assertions:Object.fromEntries('a b c d e f g h'.split(' ').map(k=>[k,'passed']))};
  const stamp=()=> {
    for(const [name,bytes] of Object.entries(files)) if(name!=='tgg-android-verification.json') {
      receipt.fileEvidence[name]={bytes:bytes.length,sha256:digest(bytes)};
    }
    files['tgg-android-verification.json']=encode(receipt);
  };
  stamp();
  return {files,receipt,stamp,read:async name=>{if(!files[name])throw Error('missing '+name);return files[name];}};
}
test('accepts only complete matching proof',async()=>assert((await verifyEvidence(expect,fixture().read)).complete));
test('rejects missing screenshot',async()=>{
  const f=fixture();delete f.files['android-os-route-complete.png'];await assert.rejects(verifyEvidence(expect,f.read),/missing/);
});
test('rejects a different CI run',async()=>{
  const f=fixture();f.receipt.run.id='10';f.stamp();await assert.rejects(verifyEvidence(expect,f.read),/CI run/);
});
test('rejects a different game digest even when files are self-consistent',async()=>{
  const f=fixture();f.receipt.source.sha256='wrong';f.stamp();await assert.rejects(verifyEvidence(expect,f.read),/compiled game origin/);
});
test('rejects modified evidence bytes',async()=>{
  const f=fixture();f.files['route.log']=Buffer.from('fake');await assert.rejects(verifyEvidence(expect,f.read),/changed evidence/);
});
test('does not upgrade a partial launch to a route pass',async()=>{
  const f=fixture();f.files['batch17-acceptance.json']=encode({actualAndroidOS:true,passed:false});f.stamp();
  await assert.rejects(verifyEvidence(expect,f.read),/route not passed/);
});
