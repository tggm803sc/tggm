import test from 'node:test';
import assert from 'node:assert/strict';
import {parseReviewFeed,backlogRows,readExactWorkflowTimeline,trackTimeline,REFERENCE_URL} from '../src/review-timeline-domain.mjs';
const sha='a'.repeat(40),now=1800000000000,at=new Date(now).toISOString();
const item={id:'house-walkthrough',kind:'walkthrough',title:'Fixture walkthrough',state:'passed',evidence:'Synthetic test report metadata only.',proof:{renderedFrames:20,saveIsolation:true,route:'Observed test fixture route'}};
const report=(patch={})=>JSON.stringify({schema:'tgg.game-studio.review-feed.v1',sha,pr:1402,updatedAt:at,items:[item],...patch});
test('selected feed requires exact revision and real reported walkthrough proof for passed status; no arbitrary URLs or paths',()=>{
 const x=parseReviewFeed(report(),now);assert.equal(x.rows[0].state,'passed');assert.equal(x.rows[0].source,'selected local receipt');
 for(const proof of [null,{...item.proof,renderedFrames:0},{...item.proof,saveIsolation:false},{...item.proof,route:''}]){
  const held=parseReviewFeed(report({items:[{...item,proof}]}),now);assert.equal(held.rows[0].state,'unverified');assert.equal(held.rows[0].reportedState,'passed');
 }
 assert.equal(parseReviewFeed(report({items:[{...item,evidence:''}]}),now).rows[0].state,'unverified');
 for(const patch of [{sha:'short'},{updatedAt:new Date(now+61000).toISOString()},{url:'https://example.com'},{items:[{...item,path:'C:\\secret'}]},{items:[item,item]}])assert.equal(parseReviewFeed(report(patch),now),null);
 assert.equal(parseReviewFeed('not json',now),null);
 assert.equal(parseReviewFeed(JSON.stringify({schema:'tgg.game-studio.review-feed.v1',sha,updatedAt:at,items:[]}),now).pr,null);
});
test('actual local backlog records stay operator-reported, not manufactured test results',()=>{
 const rows=backlogRows([{id:'a',title:'Recorded task',status:'Done'},{id:'b',title:'Unknown status',status:'passed'}]);
 assert.equal(rows.length,1);assert.equal(rows[0].state,'Done');assert.match(rows[0].evidence,/not a verified/);
 assert.deepEqual(backlogRows([]),[]);
 assert.equal(REFERENCE_URL,'https://www.youtube.com/watch?v=uKPGFfAUBFk');
});
test('read-only public workflow receipts are exact, dedup latest workflow, refuse moved/fork/wrong head',async()=>{
 const pr={number:1402,draft:true,state:'open',head:{sha,ref:'fixture',repo:{full_name:'tggm803sc/tggm'}},base:{repo:{full_name:'tggm803sc/tggm'}}};
 const run=(patch={})=>({id:111,name:'Fixture check',path:'.github/workflows/check.yml',head_sha:sha,head_branch:'fixture',event:'pull_request',head_repository:{full_name:'tggm803sc/tggm'},pull_requests:[{number:1402}],created_at:at,updated_at:at,status:'completed',conclusion:'success',...patch});
 const calls=[];
 const fetcher=async(url,options)=>{calls.push(url);assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');return {ok:true,json:async()=>url.includes('/actions/runs?')?{workflow_runs:[run(),run({id:112,status:'in_progress',conclusion:null}),run({id:113,head_sha:'b'.repeat(40)}),run({id:114,head_repository:{full_name:'fork/game'}}),run({id:115,path:'.github/workflows/other.yml',conclusion:'failure'})]}:pr};};
 const exact=await readExactWorkflowTimeline(1402,{fetcher,now:()=>now});
 assert.equal(exact.sha,sha);assert.equal(exact.rows.length,2);assert.equal(exact.rows.find(r=>r.id==='112').state,'running');assert.equal(exact.rows.find(r=>r.id==='115').state,'failed');assert.ok(calls.every(u=>u.startsWith('https://api.github.com/repos/tggm803sc/tggm/')));
 let reads=0;await assert.rejects(()=>readExactWorkflowTimeline(1402,{fetcher:async url=>({ok:true,json:async()=>url.includes('/actions/runs?')?{workflow_runs:[]}:(++reads===1?pr:{...pr,head:{...pr.head,sha:'c'.repeat(40)}})})}),/moved/);
});
test('timeline records only meaningful candidate/receipt state changes, no fabricated progress',()=>{
 const snap=parseReviewFeed(report({items:[{...item,state:'running',proof:null}]}),now);
 const h1=trackTimeline(null,snap,60,now);
 assert.equal(h1.events.length,2);
 const h2=trackTimeline(h1,snap,60,now+100);assert.equal(h2.events.length,2);
 const h3=trackTimeline(h2,parseReviewFeed(report(),now),60,now+200);
 assert.equal(h3.events.length,3);assert.equal(h3.events.at(-1).state,'passed');
 const h4=trackTimeline(h3,parseReviewFeed(report({sha:'d'.repeat(40)}),now),60,now+300);assert.equal(h4.events.length,5);
});
