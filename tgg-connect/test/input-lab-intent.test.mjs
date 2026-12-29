import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const html=fs.readFileSync(new URL('../console.html',import.meta.url),'utf8');
const code=html.split('/* INPUT_LAB_CONTRACT_BEGIN */')[1].split('/* INPUT_LAB_CONTRACT_END */')[0];
const c=vm.runInNewContext(code+';nativeLabContract()', {TextEncoder,crypto:webcrypto});
const now=1800000000000;
const raw=c.makeIntent(now),request=c.parseIntent(raw,now);
const result={...request,schema:'tgg.input-lab.receipt.v1',allowed_ms:now+1,completed_ms:now+10,state:'passed',value_match:true,invoke_confirmed:true,render_pixel_changed:true};
test('only fixed exact fresh intent is accepted; no paths, duplicate fields, arbitrary input, or future/expired ticket',()=>{
 assert.ok(request);assert.equal(request.action,'own-window-fixed-sample');assert.equal(request.expires_ms-now,300000);
 for(const invalid of [raw.replace('"action":','"extra":0,"action":'),raw.replace('"action":','"schema":"wrong","action":'),raw.replace('own-window-fixed-sample','arbitrary-command'),raw.replace('"issued_ms":1800000000000','"issued_ms":1.8e12'),raw.replace(request.id,request.id+'\\n')])assert.equal(c.parseIntent(invalid,now),null);
 assert.equal(c.parseIntent(raw,now-1),null);assert.equal(c.parseIntent(raw,now+300000),null);
});
test('result must match the request, owner time window, action and all three actual proof assertions',()=>{
 const yes=JSON.stringify(result);assert.equal(c.verifyReceipt(request,yes,now+10),true);
 for(const patch of [{id:'a'.repeat(32)},{value_match:false},{invoke_confirmed:false},{render_pixel_changed:false},{state:'held'},{completed_ms:now+30001},{allowed_ms:now-1},{command:'run'},{completed_ms:now+300000}])assert.equal(c.verifyReceipt(request,JSON.stringify({...result,...patch}),now+300000),false);
 assert.equal(c.verifyReceipt(request,yes,now+9),false);assert.equal(c.verifyReceipt(request,yes,now+600001),false);
 assert.equal(c.verifyReceipt(null,yes,now+10),false);
});
