import test from 'node:test';
import assert from 'node:assert/strict';
import {renderHumanReview} from './human-review.mjs';
const head='a'.repeat(40),base='b'.repeat(40), at='2026-12-15T20:00:00Z';
function sample(){
 return {queue:[{number:717,head,testedBase:base,intendedPublic:true,releasePolicy:{checks:[{name:'App Check',appId:7}],artifacts:['receipt'],eligibleHumans:['reviewer']}}],
 snapshots:[{pr:{number:717,repo:'tggm803sc/tggm',head,testedBase:base,state:'open',isDraft:false,author:'author',contributors:[]},currentBase:base,
 checks:[{name:'App Check',appId:7,head,runId:53,status:'completed',conclusion:'success',updatedAt:at,url:'https://private.invalid/',log:'SECRET'}],
 artifacts:[{name:'receipt',head,verified:true,expired:false}],reviews:[]}]};
}
test('human review page uses exact check and PR links and has no form or scripts',()=>{
 const page=renderHumanReview(sample());
 assert.ok(page.includes(head));
 assert.match(page,/Waiting for a human reviewer/);
 assert.match(page,/https:\/\/github.com\/tggm803sc\/tggm\/actions\/runs\/53/);
 assert.match(page,/https:\/\/github.com\/tggm803sc\/tggm\/pull\/717\/files/);
 assert.doesNotMatch(page,/<script|<form|SECRET|private\.invalid/);
});
test('a verified human decision and a release hold remain separate',()=>{
 const input=sample();
 input.snapshots[0].reviews=[{head,login:'reviewer',type:'User',state:'APPROVED',updatedAt:at}];
 const page=renderHumanReview(input);
 assert.match(page,/Human approval recorded · shipping still on hold/);
 assert.match(page,/Release hold is on/);
});
test('uncertain or stale build never prompts the human to approve',()=>{
 const input=sample();
 input.snapshots[0].pr.head='c'.repeat(40);
 const page=renderHumanReview(input);
 assert.match(page,/head changed/);
 assert.doesNotMatch(page,/Waiting for a human reviewer|\/actions\/runs\//);
 assert.match(renderHumanReview({}),/No reviewable evidence/);
});
