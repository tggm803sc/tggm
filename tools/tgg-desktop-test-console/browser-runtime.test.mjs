import test from 'node:test';
import assert from 'node:assert/strict';
import {selectStudioExecutable} from '../../world/tools/tgg-browser/src/studio-runtime.mjs';
const chromium={executablePath:()=>'/managed/chromium'},runtime={chromiumExecutable:()=>'/managed/chromium'};
const choose=(env,files=['/managed/chromium','/tgg/chromium','/legacy/chrome'])=>selectStudioExecutable({env,chromium,runtime,fileExists:p=>files.includes(p)});
test('TGG Chromium wins over legacy Chrome override',()=>assert.deepEqual(choose({TGG_CHROMIUM:'/tgg/chromium',TGG_CHROME:'/legacy/chrome'}),{executablePath:'/tgg/chromium',source:'TGG_CHROMIUM'}));
test('missing explicitly configured TGG executable fails closed instead of switching browser',()=>assert.throws(()=>choose({TGG_CHROMIUM:'/missing',TGG_CHROME:'/legacy/chrome'}),/refusing silent fallback/));
test('legacy explicit path remains supported and missing legacy path fails closed',()=>{assert.equal(choose({TGG_CHROME:'/legacy/chrome'}).source,'TGG_CHROME');assert.throws(()=>choose({TGG_CHROME:'/missing'}),/missing/);});
test('repository TGG runtime is default and identifies managed Chromium or installed fallback',()=>{
 assert.equal(choose({}).source,'TGG Playwright-managed Chromium');
 const result=selectStudioExecutable({env:{},chromium,runtime:{chromiumExecutable:()=>'/installed/chrome'},fileExists:p=>p==='/installed/chrome'});
 assert.equal(result.source,'TGG Browser Engine installed-browser fallback');
 assert.throws(()=>choose({},[]),/could not resolve/);
});
test('explicit compatible Playwright module uses its own installed executable',()=>assert.equal(choose({TGG_PLAYWRIGHT_MODULE:'tgg-playwright'}).source,'configured Playwright Chromium'));
