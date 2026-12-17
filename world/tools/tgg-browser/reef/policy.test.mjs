import test from 'node:test';
import assert from 'node:assert/strict';
import {MISSION_ORIGINS,validateMission,safePageUrl,validateOutboundRequest,publicText,displayUrl} from './policy.mjs';

const mission=steps=>({version:1,name:'Public smoke',origin:'https://example.com',steps});
const goto={action:'goto',path:'https://example.com/'};
const check=spec=>validateMission(mission([goto,...spec]),'example');

test('only reviewed origins and known mission identifiers are accepted',()=>{
  assert.deepEqual(Object.keys(MISSION_ORIGINS),['example','tgg-world']);
  assert.equal(check([{action:'wait',selector:'h1'}]).steps.length,2);
  assert.throws(()=>validateMission(mission([goto]),'unknown'),/unknown_mission/);
  assert.throws(()=>validateMission({...mission([goto]),origin:'https://evil.test'},'example'),/invalid_mission/);
});
test('HTTPS same-origin required: reject arbitrary websites, internal URLs and URL tricks',()=>{
  assert.equal(safePageUrl('/path','https://example.com'),'https://example.com/path');
  for(const url of [
    'http://example.com/','http://127.0.0.1/','http://169.254.169.254/latest/meta-data',
    'file:///etc/passwd','https://evil.test/','https://example.com.evil.test/',
    'https://evil.test@example.com/','https://example.com:4444/',
    '//evil.test/','https://example.com/#fragment','javascript:alert(1)',
    'https://example.com\\@evil.test'
  ])assert.throws(()=>safePageUrl(url,'https://example.com'));
});
test('outbound request methods and other origins fail closed',()=>{
  const req=(url,method='GET')=>({url:()=>url,method:()=>method});
  assert.equal(validateOutboundRequest(req('https://example.com/assets/site.css'),'https://example.com'),true);
  assert.equal(validateOutboundRequest(req('https://example.com/api/delete','POST'),'https://example.com'),false);
  assert.equal(validateOutboundRequest(req('https://example.com/api/delete','DELETE'),'https://example.com'),false);
  assert.equal(validateOutboundRequest(req('http://localhost/'),'https://example.com'),false);
  assert.equal(validateOutboundRequest(req('https://github.com/'),'https://example.com'),false);
});
test('arbitrary scripts, commands, form fills and submit actions are refused',()=>{
  for(const action of ['evaluate','script','fill','submit','press','click','download','login']){
    assert.throws(()=>check([{action,selector:'body'}]),/unsupported_step/);
  }
  assert.throws(()=>check([{action:'extract',key:'x',selector:'body',code:'process.exit(0)'}]),/invalid_step_fields/);
});
test('strict step field validation prevents unexpected inputs and extra operator options',()=>{
  assert.throws(()=>check([{action:'goto',path:'http://localhost/'}]),/url_outside_approved_origin/);
  assert.throws(()=>check([{action:'screenshot',name:'../secret'}]),/invalid_screenshot_name/);
  assert.throws(()=>check([{action:'links',selector:'a[href]',key:'x',limit:100000}]),/invalid_step_fields/);
  assert.throws(()=>check([{action:'extract',key:'x',selector:''}]),/invalid_selector/);
  assert.throws(()=>check([{action:'assertText',selector:'h1',contains:''}]),/invalid_assertion/);
  assert.throws(()=>validateMission(mission([{action:'wait',selector:'h1'}]),'example'),/first_step_must_navigate/);
  assert.throws(()=>validateMission({...mission([goto]),newField:'danger'},'example'),/invalid_mission_fields/);
});
test('mission step and text caps are enforced',()=>{
  assert.throws(()=>validateMission(mission(Array.from({length:13},()=>goto)),'example'),/invalid_mission/);
  assert.throws(()=>check([{action:'extract',key:'x',selector:'x'.repeat(200)}]),/invalid_selector/);
  assert.equal(publicText('abc '.repeat(1000)).length,2400);
});
test('reports omit URL queries and redact typical credentials',()=>{
  assert.equal(displayUrl('https://example.com/path?token=secret#hash'),'https://example.com/path');
  const redacted=publicText('Bearer ABCDEFGHIJKLMNOPQRSTUVWXYZ sk-123456789012345678901234567890');
  assert.ok(redacted.includes('[redacted]'));
  assert.ok(!redacted.includes('ABCDEFGHIJKLMNOPQRST'));
});
