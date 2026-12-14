/**
 * Creates an offline review workspace from exact-head GitHub evidence.
 * Never pushes, executes shell, invokes Ollama or changes CONNECT state.
 */
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {collectCodeStudioPacket} from './collect.mjs';
import {renderCodeStudio} from './workspace.mjs';

export async function run(){
  const dir=path.resolve(process.env.TGG_CODE_STUDIO_OUTPUT||'tgg-code-studio-evidence');
  await mkdir(dir,{recursive:true});
  try{
    const packet=await collectCodeStudioPacket();
    await writeFile(path.join(dir,'owner-review-packet.json'),JSON.stringify(packet,null,2)+'\n');
    await writeFile(path.join(dir,'index.html'),renderCodeStudio(packet));
    console.log('TGG_CODE_STUDIO',JSON.stringify({
      product:packet.product,mode:packet.mode,task:packet.task.state,
      diffFiles:packet.diffs.length,chesterExact:packet.receipt.chester.verifiedExactHead,
      connectExact:packet.receipt.connect.verifiedExactHead,localExecution:false,
      ownerGate:packet.approval.state,
    }));
    if(!packet.receipt.chester.verifiedExactHead||!packet.receipt.connect.verifiedExactHead)
      throw Error('code_studio_exact_head_missing');
    if(packet.diffs.length<2)throw Error('code_studio_diff_evidence_incomplete');
    return packet;
  }catch(error){
    await writeFile(path.join(dir,'blocked.json'),JSON.stringify({
      schema:1,status:'blocked',reason:'missing_or_stale_evidence',
      terminalEnabled:false,approvalGranted:false,runError:String(error.message||'unknown').slice(0,110)
    },null,2)+'\n');
    throw error;
  }
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  run().catch(e=>{console.error('TGG_CODE_STUDIO_BLOCKED',e.message);process.exitCode=1;});
}
