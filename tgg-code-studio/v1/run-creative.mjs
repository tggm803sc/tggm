/**
 * Add two actual GitHub workstreams to Code Studio's existing offline review.
 * This does NOT import or execute unmerged Higgsfield provider code.
 */
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {collectCodeStudioPacket} from './collect.mjs';
import {collectCreativeEvidence} from './creative-bridge.mjs';
import {renderIntegratedStudio} from './creative-ui.mjs';

export async function main(){
  const output=path.resolve(process.env.TGG_CODE_STUDIO_OUTPUT||'tgg-code-studio-creative-evidence');
  await mkdir(output,{recursive:true});
  try{
    const [studio,creative]=await Promise.all([
      collectCodeStudioPacket(),collectCreativeEvidence(),
    ]);
    await writeFile(path.join(output,'owner-review-packet.json'),
      JSON.stringify(studio,null,2)+'\n');
    await writeFile(path.join(output,'creative-evidence.json'),
      JSON.stringify(creative,null,2)+'\n');
    await writeFile(path.join(output,'index.html'),renderIntegratedStudio(studio,creative));
    console.log('TGG_CODE_STUDIO_CREATIVE',JSON.stringify({
      chester644:creative.chester.conclusion,headExact:creative.chester.headExact,
      matchedResults:creative.chester.measured,
      higgsfield645:creative.higgsfield.status,
      higgsfieldArtifact:creative.higgsfield.artifactId,
      diffFiles:creative.diffs.length,ownerApproved:false,
      canExecute:false,
    }));
    if(!creative.chester.headExact||!creative.chester.verifiedBenchmarkFailure
      ||!creative.chester.artifactId)throw Error('chester_644_unverified');
    if(!creative.higgsfield.headExact||creative.higgsfield.status!=='hosted-verified-preview-only'
      ||!creative.higgsfield.artifactId)throw Error('higgsfield_645_unverified');
    if(creative.diffs.length<5)throw Error('chester_644_diff_missing');
    if(!studio.receipt.chester.verifiedExactHead||!studio.receipt.connect.verifiedExactHead)
      throw Error('upstream_code_studio_proof_missing');
    return {studio,creative};
  }catch(error){
    await writeFile(path.join(output,'blocked.json'),JSON.stringify({
      status:'blocked',source:'GitHub-only read-only',
      reason:String(error.message||error).slice(0,120),
      ownerApproval:false,terminalExecution:false,
    },null,2)+'\n');
    throw error;
  }
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  main().catch(error=>{
    console.error('TGG_CODE_STUDIO_CREATIVE_BLOCKED',String(error.message||error));
    process.exitCode=1;
  });
}
