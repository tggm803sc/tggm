/**
 * Local advisory adapter for the draft-only evidence flow.
 * Runs Review Guide #824/#831, Spec Check #831 and Deploy Blueprints #832 by
 * explicit local script paths. Never merges, approves, comments, serves,
 * applies a plan, promotes a release, or deploys. Tool paths are passed by a
 * local caller and never come from PR text.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const SHA=/^[a-f0-9]{40}$/;
const HASH=/^[a-f0-9]{64}$/;
const isObject=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const isSha=value=>typeof value==='string'&&SHA.test(value);
const isHash=value=>typeof value==='string'&&HASH.test(value);
const limitText=value=>String(value||'').replace(/[^a-zA-Z0-9_. -]/g,'_').slice(0,120);

function unavailable(tool,reason){
  return {tool,status:'unavailable',reason};
}
function invalid(tool,reason,detail){
  return {tool,status:'invalid',reason,...(detail?{detail:limitText(detail)}:{})};
}

function normalizeReviewGuide(raw,expectedHead){
  if(raw===undefined||raw===null)return unavailable('review-guide','missing_review_guide');
  if(isObject(raw)&&raw.unavailable===true)return unavailable('review-guide',raw.reason||'tool_unavailable');
  if(isObject(raw)&&raw.invalid===true)return invalid('review-guide',raw.reason||'review_guide_invalid',raw.detail);
  if(!isObject(raw)||raw.schema!=='tgg.review-guide.v1'||!isSha(raw.base)||!isSha(raw.head)||
     !Array.isArray(raw.chapters)||raw.chapters.length>100||!Array.isArray(raw.findings??[])||
     typeof raw.limitations!=='string'){
    return invalid('review-guide','invalid_review_guide_receipt');
  }
  if(raw.head!==expectedHead)return {tool:'review-guide',status:'stale',reason:'review_guide_head_mismatch',
    base:raw.base,head:raw.head,advisoryOnly:true,approved:false};
  let findings=0,critical=0,high=0,partialFiles=0;
  for(const chapter of raw.chapters){
    if(!isObject(chapter)||typeof chapter.name!=='string'||!Array.isArray(chapter.files)||!Array.isArray(chapter.findings)){
      return invalid('review-guide','invalid_review_guide_chapter');
    }
    partialFiles+=Number(chapter.partialFiles)||0;
    for(const item of chapter.findings){
      if(!isObject(item)||typeof item.severity!=='string'||typeof item.rule!=='string')return invalid('review-guide','invalid_review_guide_finding');
      findings++;
      if(item.severity==='critical')critical++;
      if(item.severity==='high')high++;
    }
  }
  return {tool:'review-guide',status:'reported',base:raw.base,head:raw.head,chapters:raw.chapters.length,
    findings,critical,high,partialFiles,limitations:raw.limitations,advisoryOnly:true,approved:false};
}

function normalizeSpecCheck(raw,expectedHead){
  if(raw===undefined||raw===null)return unavailable('spec-check','missing_spec_check');
  if(isObject(raw)&&raw.unavailable===true)return unavailable('spec-check',raw.reason||'tool_unavailable');
  if(isObject(raw)&&raw.invalid===true)return invalid('spec-check',raw.reason||'spec_check_invalid',raw.detail);
  if(!isObject(raw)||raw.schema!=='tgg.spec-check.v1'||typeof raw.specId!=='string'||
     !isSha(raw.revision)||!isHash(raw.specSha256)||!['pass','hold'].includes(raw.status)||
     !Array.isArray(raw.requirements)||!Array.isArray(raw.reasons)||
     typeof raw.scope!=='string'||raw.approved!==false){
    return invalid('spec-check',raw?.approved===true?'spec_check_must_not_approve':'invalid_spec_check_receipt');
  }
  if(raw.revision!==expectedHead)return {tool:'spec-check',status:'stale',reason:'spec_check_revision_mismatch',
    revision:raw.revision,specId:raw.specId,advisoryOnly:true,approved:false};
  return {tool:'spec-check',status:raw.status,specId:raw.specId,revision:raw.revision,
    specSha256:raw.specSha256,requirements:raw.requirements.length,
    reportedFailures:raw.requirements.filter(item=>item?.result!=='matched').length,
    reasons:raw.reasons.map(limitText),scope:raw.scope,advisoryOnly:true,approved:false};
}

function normalizeDeployBlueprint(raw,expectedHead){
  if(raw===undefined||raw===null)return unavailable('deploy-blueprint','missing_deploy_blueprint');
  if(isObject(raw)&&raw.unavailable===true)return unavailable('deploy-blueprint',raw.reason||'tool_unavailable');
  if(isObject(raw)&&raw.invalid===true)return invalid('deploy-blueprint',raw.reason||'blueprint_invalid',raw.detail);
  if(!isObject(raw)||raw.schema!=='tgg.deploy.plan.v1'||!['PLAN_ONLY','HELD'].includes(raw.status)||
     !Array.isArray(raw.services)||!raw.services.length||raw.services.length>32||
     typeof raw.receiptTrust!=='string'){
    return invalid('deploy-blueprint','invalid_blueprint_receipt');
  }
  const deploySafe=raw.effect==='none'&&raw.applyExecuted===false&&raw.productionPromoted===false;
  if(!deploySafe)return {tool:'deploy-blueprint',status:'invalid',reason:'blueprint_not_deploy_free',
    deploySafe:false,advisoryOnly:true,approved:false,applyExecuted:raw.applyExecuted,productionPromoted:raw.productionPromoted};
  const revisions=[...new Set(raw.services.map(service=>service?.revision))];
  if(revisions.length!==1||revisions[0]!==expectedHead){
    return {tool:'deploy-blueprint',status:'stale',reason:'blueprint_revision_mismatch',
      revisions:revisions.map(value=>isSha(value)?value:'invalid'),effect:'none',
      applyExecuted:false,productionPromoted:false,advisoryOnly:true,approved:false};
  }
  const held=raw.services.filter(service=>service?.state==='HELD').length;
  const blockers=raw.services.flatMap(service=>Array.isArray(service?.blockers)?service.blockers.map(item=>item?.code).filter(Boolean):[]);
  return {tool:'deploy-blueprint',status:raw.status==='HELD'?'held':'plan_only',
    services:raw.services.length,held,blockerCodes:[...new Set(blockers)].map(limitText).slice(0,20),
    receiptTrust:raw.receiptTrust,effect:'none',applyExecuted:false,productionPromoted:false,
    deployFree:true,advisoryOnly:true,approved:false};
}

export function normalizeAdvisories({expectedHead,reviewGuide,specCheck,deployBlueprint}={}){
  if(!isSha(expectedHead))throw Error('invalid_expected_head');
  const inputs=[
    normalizeReviewGuide(reviewGuide,expectedHead),
    normalizeSpecCheck(specCheck,expectedHead),
    normalizeDeployBlueprint(deployBlueprint,expectedHead),
  ];
  const advisoryBlockers=[];
  const holds=[];
  const warnings=[];
  for(const input of inputs){
    if(input.status==='invalid')advisoryBlockers.push(input.reason);
    else if(input.status==='stale')advisoryBlockers.push(input.reason);
    else if(input.status==='hold'||input.status==='held'){
      const detail=input.reasons?.length?input.reasons:input.blockerCodes?.length?input.blockerCodes:[input.reason||`${input.tool}_${input.status}`];
      holds.push(...detail);
    }
    else if(input.status==='unavailable')warnings.push(input.reason);
  }
  const deployViolation=inputs.some(input=>input.tool==='deploy-blueprint'&&input.reason==='blueprint_not_deploy_free');
  const deployFree=!deployViolation;
  const attention=advisoryBlockers.length||holds.length||warnings.length;
  return {
    schema:'tgg.autopilot.draft-advisories.v1',head:expectedHead,readOnly:true,
    advisoryOnly:true,deployFree,approved:false,autoMerge:false,
    status:attention?'advisory_attention':'advisory_clear',
    advisoryBlockers:[...new Set(advisoryBlockers)],holds,warnings:[...new Set(warnings)],inputs,
  };
}

function runFixedScript(scriptPath,args,{input,cwd,timeout=30000}={}){
  if(typeof scriptPath!=='string'||!path.isAbsolute(scriptPath))return {unavailable:true,reason:'tool_unavailable'};
  const allowed=path.basename(scriptPath);
  if(!['cli.mjs','spec-check.mjs','blueprint-plan.mjs'].includes(allowed))return {invalid:true,reason:'tool_path_not_allowed'};
  if(!fs.existsSync(scriptPath))return {unavailable:true,reason:'tool_unavailable'};
  try{
    const stdout=execFileSync(process.execPath,[scriptPath,...args],{
      cwd:cwd||process.cwd(),input:input===undefined?undefined:JSON.stringify(input),
      encoding:'utf8',timeout,maxBuffer:5*1024*1024,shell:false,
      env:{...process.env,GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1'},
      stdio:['pipe','pipe','pipe'],
    });
    return {exitCode:0,stdout};
  }catch(error){
    if(error?.code==='ENOENT')return {unavailable:true,reason:'tool_unavailable'};
    if(typeof error?.stdout==='string'&&error.stdout.trim())return {exitCode:Number(error.status)||1,stdout:error.stdout};
    return {invalid:true,reason:'tool_execution_failed',detail:limitText(error?.message)};
  }
}

/**
 * Local-only runner. The caller supplies reviewed inputs and local tool paths.
 * No tool is fetched from GitHub here; #824/#831 remain local and unmerged.
 */
export function runAdvisoryTools(config={}){
  if(!isObject(config)||!isSha(config.expectedHead)||!isSha(config.baseHead))throw Error('invalid_advisory_config');
  const {expectedHead,baseHead}=config;
  let reviewGuide, specCheck, deployBlueprint;

  if(config.reviewGuide?.cliPath){
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tgg-advisory-review-'));
    try{
      const result=runFixedScript(config.reviewGuide.cliPath,['--base',baseHead,'--head',expectedHead,'--out',dir],{cwd:config.cwd||process.cwd()});
      if(result.unavailable||result.invalid)reviewGuide=result;
      else{
        try{reviewGuide=JSON.parse(fs.readFileSync(path.join(dir,'review-guide.json'),'utf8'));}
        catch{reviewGuide={invalid:true,reason:'review_guide_output_missing'};}
      }
    }finally{fs.rmSync(dir,{recursive:true,force:true});}
  } else reviewGuide={unavailable:true,reason:'review_guide_tool_not_configured'};

  if(config.specCheck?.scriptPath){
    const {scriptPath,specSha256,artifactSha256,packet}=config.specCheck;
    if(!isHash(specSha256)||!isObject(packet))specCheck={invalid:true,reason:'invalid_spec_check_config'};
    else{
      const args=['check',expectedHead,specSha256,...(artifactSha256!==undefined?[artifactSha256]:[])];
      const result=runFixedScript(scriptPath,args,{input:packet});
      if(result.unavailable||result.invalid)specCheck=result;
      else if(result.exitCode===0||result.exitCode===1){
        try{specCheck=JSON.parse(result.stdout);}catch{specCheck={invalid:true,reason:'spec_check_output_invalid'};}
      } else specCheck={invalid:true,reason:'spec_check_tool_failed',detail:`exit_${result.exitCode}`};
    }
  } else specCheck={unavailable:true,reason:'spec_check_tool_not_configured'};

  if(config.deployBlueprint?.scriptPath){
    const {scriptPath,blueprint}=config.deployBlueprint;
    if(!isObject(blueprint))deployBlueprint={invalid:true,reason:'invalid_blueprint_config'};
    else{
      const result=runFixedScript(scriptPath,[],{input:blueprint});
      if(result.unavailable||result.invalid)deployBlueprint=result;
      else if(result.exitCode===0||result.exitCode===2){
        try{deployBlueprint=JSON.parse(result.stdout);}catch{deployBlueprint={invalid:true,reason:'blueprint_output_invalid'};}
      } else deployBlueprint={invalid:true,reason:'blueprint_tool_failed',detail:`exit_${result.exitCode}`};
    }
  } else deployBlueprint={unavailable:true,reason:'deploy_blueprint_tool_not_configured'};

  return normalizeAdvisories({expectedHead,reviewGuide,specCheck,deployBlueprint});
}

export function validateAdvisoriesForHead(advisories,expectedHead){
  if(!isObject(advisories)||!isSha(expectedHead)){
    return {schema:'tgg.autopilot.draft-advisories.v1',head:null,readOnly:true,advisoryOnly:true,
      deployFree:false,approved:false,autoMerge:false,status:'advisory_attention',
      advisoryBlockers:['advisory_input_invalid'],holds:[],warnings:[],inputs:[]};
  }
  const blockers=[];
  if(advisories.schema!=='tgg.autopilot.draft-advisories.v1')blockers.push('advisory_schema_invalid');
  if(advisories.advisoryOnly!==true)blockers.push('advisory_only_flag_missing');
  if(advisories.deployFree!==true)blockers.push('advisory_not_deploy_free');
  if(advisories.approved!==false)blockers.push('advisory_must_not_approve');
  if(advisories.head!==expectedHead)blockers.push('advisory_head_mismatch');
  if(!Array.isArray(advisories.inputs))blockers.push('advisory_inputs_missing');
  return {
    schema:'tgg.autopilot.draft-advisories.v1',head:expectedHead,readOnly:true,
    advisoryOnly:true,deployFree:blockers.length===0,approved:false,autoMerge:false,
    status:blockers.length||advisories.status!=='advisory_clear'?'advisory_attention':'advisory_clear',
    advisoryBlockers:[...new Set([...(Array.isArray(advisories.advisoryBlockers)?advisories.advisoryBlockers:[]),...blockers])],
    holds:Array.isArray(advisories.holds)?advisories.holds.slice(0,30):[],
    warnings:Array.isArray(advisories.warnings)?advisories.warnings.slice(0,30):[],
    inputs:Array.isArray(advisories.inputs)?advisories.inputs:[],
  };
}

function main(){
  const [configPath,outPath]=process.argv.slice(2);
  if(!configPath||!outPath){process.stderr.write('Usage: node draft-tool-advisories.mjs <config.json> <output.json>\n');process.exitCode=2;return;}
  try{
    const config=JSON.parse(fs.readFileSync(configPath,'utf8'));
    const result=runAdvisoryTools(config);
    fs.mkdirSync(path.dirname(path.resolve(outPath)),{recursive:true});
    fs.writeFileSync(outPath,JSON.stringify(result,null,2)+'\n');
    process.stdout.write(JSON.stringify({schema:result.schema,status:result.status,advisoryOnly:result.advisoryOnly,
      deployFree:result.deployFree,approved:result.approved,advisoryBlockers:result.advisoryBlockers,holds:result.holds})+'\n');
    if(!result.deployFree)process.exitCode=1;
  }catch(error){
    process.stderr.write('TGG advisory input blocked: '+limitText(error?.message||'invalid_input')+'\n');
    process.exitCode=2;
  }
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main();
