import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPatchPreview,validatePatchPath} from './patch-preview.mjs';

const SHA='a'.repeat(40);

test('Patch Preview builds deterministic modified, added and deleted previews',()=>{
  const result=buildPatchPreview({
    repo:'tgg-world',
    baseSha:SHA,
    baseFiles:{'src/player.js':'const speed = 10;\nexport {speed};','README.md':'old'},
    files:[
      {path:'src/player.js',content:'const speed = 12;\nexport {speed};'},
      {path:'src/new.js',create:true,content:'export const ready = true;'},
      {path:'README.md',delete:true}
    ]
  });
  assert.equal(result.mode,'read-only-patch-preview');
  assert.equal(result.apply_state,'not_applied');
  assert.equal(result.changed_files,3);
  assert.deepEqual(result.files.map(file=>file.status),['modified','added','deleted']);
  assert.match(result.files[0].diff,/-const speed = 10;/);
  assert.match(result.files[0].diff,/\+const speed = 12;/);
  assert.equal(result.files[1].base_hash,null);
  assert.equal(result.files[2].proposed_hash,null);
});

test('Patch Preview marks unchanged files and hashes exact content',()=>{
  const result=buildPatchPreview({repo:'tgg',baseSha:SHA,baseFiles:{'a.js':'same'},files:[{path:'a.js',content:'same'}]});
  assert.equal(result.changed_files,0);
  assert.equal(result.files[0].status,'unchanged');
  assert.equal(result.files[0].base_hash,result.files[0].proposed_hash);
});

test('Patch Preview rejects traversal, absolute, protected and sensitive paths',()=>{
  for(const path of ['../escape.js','/etc/passwd','C:\\\\temp\\\\bad.js','.git/config','node_modules/pkg/index.js','.env','certs/private.pem'])
    assert.throws(()=>validatePatchPath(path));
});

test('Patch Preview rejects ambiguous or malformed file operations',()=>{
  assert.throws(()=>buildPatchPreview({repo:'tgg',baseSha:SHA,files:[]}),/files_required/);
  assert.throws(()=>buildPatchPreview({repo:'tgg',baseSha:SHA,files:[{path:'new.js',content:'x'}]}),/create_flag/);
  assert.throws(()=>buildPatchPreview({repo:'tgg',baseSha:SHA,files:[{path:'old.js',delete:true}]}),/delete_missing/);
  assert.throws(()=>buildPatchPreview({repo:'tgg',baseSha:SHA,files:[{path:'a.js',create:true,content:'x'},{path:'a.js',create:true,content:'y'}]}),/duplicate/);
});

test('Patch Preview enforces file, text and aggregate size bounds',()=>{
  assert.throws(()=>buildPatchPreview({repo:'tgg',baseSha:SHA,files:Array.from({length:21},(_,i)=>({path:'f'+i+'.txt',create:true,content:''}))}),/too_many/);
  assert.throws(()=>buildPatchPreview({repo:'tgg',baseSha:SHA,files:[{path:'big.txt',create:true,content:'x'.repeat(100001)}]}),/patch_file_too_large/);
  assert.throws(()=>buildPatchPreview({repo:'tgg',baseSha:SHA,files:[{path:'binary.dat',create:true,content:'a\0b'}]}),/binary/);
});


test('Patch Preview counts trailing newlines as line terminators, not extra lines',()=>{
  const added=buildPatchPreview({repo:'tgg',baseSha:SHA,files:[{path:'new.txt',create:true,content:'one\\ntwo\\n'}]});
  assert.equal(added.files[0].additions,2);
  assert.equal(added.files[0].deletions,0);
  const deleted=buildPatchPreview({repo:'tgg',baseSha:SHA,baseFiles:{'old.txt':'one\\ntwo\\n'},files:[{path:'old.txt',delete:true}]});
  assert.equal(deleted.files[0].deletions,2);
  assert.equal(deleted.files[0].additions,0);
});
