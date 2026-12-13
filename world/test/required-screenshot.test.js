import assert from 'node:assert/strict';
import test from 'node:test';
import { captureRequiredScreenshot } from '../scripts/lib/required-screenshot.mjs';

function evidence(width=1440,height=900) {
  const png=Buffer.alloc(4096);
  Buffer.from([137,80,78,71,13,10,26,10]).copy(png);
  png.writeUInt32BE(13,8);
  png.write('IHDR',12,'ascii');
  png.writeUInt32BE(width,16);
  png.writeUInt32BE(height,20);
  return png;
}
const timeout=()=>Object.assign(Error('capture deadline'),{name:'TimeoutError'});
const dims={width:1440,height:900};
test('retries only the required screenshot once without repeating game assertions',async()=>{
  const calls=[];
  const png=await captureRequiredScreenshot({...dims,settle:async()=>calls.push('settle'),log:m=>calls.push(m),
    capture:async limit=>{calls.push(limit);if(limit===16000)throw timeout();return evidence();}});
  assert.equal(png.length,4096);
  assert.deepEqual(calls,['settle',16000,'Required screenshot timed out; retrying only the evidence capture once.','settle',25000]);
});
test('wrong output, a closed browser, and two timeouts still fail acceptance',async()=>{
  let count=0;
  const settle=async()=>{};
  await assert.rejects(()=>captureRequiredScreenshot({...dims,settle,capture:async()=>{count++;return evidence(1280,720);}}),/full-size PNG/);
  assert.equal(count,1);
  await assert.rejects(()=>captureRequiredScreenshot({...dims,settle,capture:async()=>{count++;throw Error('browser closed');}}),/browser closed/);
  assert.equal(count,2);
  await assert.rejects(()=>captureRequiredScreenshot({...dims,settle,capture:async()=>{count++;throw timeout();}}),/capture deadline/);
  assert.equal(count,4);
});
