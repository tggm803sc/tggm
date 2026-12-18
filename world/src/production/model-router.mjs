// Select installed Ollama models for a task without downloading anything.
const ROUTES={
  'quick-code':['qwen2.5-coder:3b','qwen2.5-coder:7b','qwen2.5-coder:latest','qwen3.5:4b'],
  'code-review':['qwen2.5-coder:7b','gpt-oss:20b','qwen3.8:27b','qwen2.5-coder:3b'],
  reasoning:['gpt-oss:20b','qwen3.8:27b','gemma4:31b','gemma4:latest'],
  writing:['gemma4:latest','llama3.1:8b','qwen3.5:4b'],
  general:['gemma4:latest','llama3.1:8b','qwen3.5:4b','qwen2.5-coder:3b'],
};

export async function discoverModels(fetchImpl=globalThis.fetch,ollamaUrl='http://127.0.0.1:11434'){
  const response=await fetchImpl(ollamaUrl+'/api/tags');
  if(!response.ok)throw Error(`Ollama discovery failed: ${response.status}`);
  const data=await response.json();
  return (data.models||[]).map(model=>({
    name:model.name,
    size:Number(model.size)||0,
    family:model.details?.family||'',
    parameters:model.details?.parameter_size||'',
    quantization:model.details?.quantization_level||'',
  })).filter(model=>model.name);
}

export function selectModels(task,installed,{maxBytes=14000000000,prefer=''}={}){
  const names=new Set(installed.filter(model=>model.size<=maxBytes).map(model=>model.name));
  if(prefer){
    if(!names.has(prefer))throw Error(`Preferred model is unavailable or exceeds the memory budget: ${prefer}`);
    return [prefer];
  }
  const route=ROUTES[task]||ROUTES.general;
  const selected=route.filter(name=>names.has(name));
  for(const model of installed){
    if(selected.length>=2)break;
    if(model.size<=maxBytes&&!selected.includes(model.name))selected.push(model.name);
  }
  if(!selected.length)throw Error(`No installed model fits the ${maxBytes} byte budget`);
  return selected.slice(0,3);
}

export function routeTable(){return Object.fromEntries(Object.entries(ROUTES).map(([task,models])=>[task,[...models]]));}
