import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {buildLocalWorkTicket,ticketHash,TICKET_SCHEMA} from '../src/local-work-ticket.js';
const fixturePath=new URL('./fixtures/astro-work-ticket-importer-911eb643.cjs',import.meta.url);
const source=readFileSync(fixturePath);
const importer=createRequire(import.meta.url)(fileURLToPath(fixturePath));
const task={id:'route-qa-1',title:'Review disposable route',owner:'private-fixture-owner',definition:'private-fixture-definition',save:{secret:'not part of ticket'}};
const INPUT={task,project:'world',lane:'test',objective:'Review disposable route · 2027.',expectedEvidence:'Normal controller, exact revision.'};
test('exact frozen Astro #35 importer source and canonical cross-product contract',async()=>{
 assert.equal(createHash('sha1').update('blob '+source.length+'\0').update(source).digest('hex'),'731b1a87889dc5587b3833c6ac9277ac16314b26');
 const exported=buildLocalWorkTicket(INPUT);
 const imported=importer.parseTicket(exported.canonical,'world');
 assert.equal(imported.canonical,exported.canonical);
 assert.deepEqual(imported.ticket,exported.ticket);
 assert.equal(exported.canonical,'{"expected_evidence":"Normal controller, exact revision.","lane":"test","objective":"Review disposable route · 2027.","project":"world","schema":"tgg.local-work-ticket.v1","task_id":"route-qa-1"}');
 assert.equal(await ticketHash(exported.canonical),createHash('sha256').update(exported.canonical).digest('hex'));
 assert.equal(exported.ticket.schema,TICKET_SCHEMA);assert.ok(Object.isFrozen(exported.ticket));
 assert.ok(!exported.canonical.includes('private-fixture'));
});
test('reject malformed, unsafe secret, excessive scope, path, missing task and malformed lane/project',()=>{
 for(const invalid of [{...INPUT,task:null},{...INPUT,task:{id:'../private'}},{...INPUT,project:'external'},{...INPUT,lane:'execute'},
  {...INPUT,objective:'password = fixture-not-real'},{...INPUT,expectedEvidence:'Bearer fixture-test'},{...INPUT,objective:'x'.repeat(501)},
  {...INPUT,expectedEvidence:'line\nsecond'},{...INPUT,objective:' space '},{...INPUT,expectedEvidence:'\ud800'}])assert.throws(()=>buildLocalWorkTicket(invalid));
});
