import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const b=await chromium.launch({...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),args:['--no-sandbox']});
try {
 const p=await b.newPage({acceptDownloads:true});
 const base=new URL(process.argv[2] || 'http://127.0.0.1:4173').origin;
 const sha='a'.repeat(40);
 await p.route('**/tgg-preview-build.json',r=>r.fulfill({json:{commit:sha,run:'12',secret:'never-export'}}));
 await p.goto(base+'/game-studio/index.html?build='+sha);
 const out=p.locator('#studio-build-identity output');
 await out.filter({hasText:'Matches pinned commit:'}).waitFor();
 const [receipt] = await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Download build receipt'}).click()]);
 const d=JSON.parse(await readFile(await receipt.path(),'utf8'));
 assert.deepEqual(d,{schema:'tgg.studio-build-identity.v1',source:'package-metadata',status:'match',commit:sha,expectedCommit:sha,run:'12'});
 await p.goto(base+'/game-studio/index.html?build='+'b'.repeat(40));
 await out.filter({hasText:'Does not match pinned commit.'}).waitFor();
 await p.unroute('**/tgg-preview-build.json');await p.route('**/tgg-preview-build.json',r=>r.fulfill({status:404}));
 await p.goto(base+'/game-studio/index.html');
 await out.filter({hasText:/^Build identity unavailable\.$/}).waitFor();
 assert.equal(await p.getByRole('button',{name:'Download build receipt'}).isDisabled(),true);
 console.log('PASS 3 Game Studio entrypoint scenarios and 1 exact JSON export');
} finally {await b.close()}