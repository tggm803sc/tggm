import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverModels,selectModels,routeTable} from '../src/production/model-router.mjs';

const installed=[
  {name:'qwen2.5-coder:3b',size:1.9e9},
  {name:'qwen2.5-coder:7b',size:4.7e9},
  {name:'gpt-oss:20b',size:13e9},
  {name:'gemma4:31b',size:20e9},
];

test('model router picks installed task models and respects the memory budget',()=>{
  assert.deepEqual(selectModels('quick-code',installed,{maxBytes:14e9}),['qwen2.5-coder:3b','qwen2.5-coder:7b']);
  assert.deepEqual(selectModels('code-review',installed,{maxBytes:14e9}),['qwen2.5-coder:7b','gpt-oss:20b','qwen2.5-coder:3b']);
  assert.deepEqual(selectModels('reasoning',installed,{maxBytes:14e9}),['gpt-oss:20b','qwen2.5-coder:3b']);
  assert.throws(()=>selectModels('general',[{name:'gemma4:31b',size:20e9}],{maxBytes:14e9}),/No installed model fits/);
});

test('a requested model must be installed and within budget',()=>{
  assert.deepEqual(selectModels('general',installed,{prefer:'qwen2.5-coder:7b',maxBytes:14e9}),['qwen2.5-coder:7b']);
  assert.throws(()=>selectModels('general',installed,{prefer:'not-installed:1b'}),/unavailable/);
  assert.ok(routeTable()['quick-code'].includes('qwen2.5-coder:3b'));
});

test('discovery reads Ollama tags without downloading models',async()=>{
  const models=await discoverModels(async()=>({ok:true,json:async()=>({models:[{name:'qwen2.5-coder:3b',size:1.9e9,details:{family:'qwen2',parameter_size:'3B',quantization_level:'Q4_K_M'}}]})}),'http://ollama.test');
  assert.deepEqual(models,[{name:'qwen2.5-coder:3b',size:1.9e9,family:'qwen2',parameters:'3B',quantization:'Q4_K_M'}]);
  await assert.rejects(()=>discoverModels(async()=>({ok:false,status:500}),'http://ollama.test'),/discovery failed/);
});
