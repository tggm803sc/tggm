import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SHA = /^[a-f0-9]{40}$/;
const DIGEST = /^[a-f0-9]{64}$/;
const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const KINDS = new Set(['static-service','app-service','qa-workflow']);
const TEMPLATES = Object.freeze({
  'tgg-game-preview': {kind:'static-service',target:'tgg-native-site'},
  'tgg-studio-app': {kind:'app-service',target:'tgg-project-apps'},
  'tgg-build-qa': {kind:'qa-workflow',target:'tgg-project-apps'}
});
const REPOSITORIES = new Set(['tggm803sc/tggm','tggm803sc/tgg-ai-studio','tggm803sc/tgg-os',
  'tggm803sc/TGGM-WEBSITE-APP-']);
const MAX_BYTES=96*1024;

function shape(value, fields) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(k=>fields.includes(k));
}
function templateFor(name) {
  if (typeof name !== 'string' || !Object.hasOwn(TEMPLATES,name)) throw new Error('Unknown template.');
  return TEMPLATES[name];
}
export function renderBlueprint(input, pipeline) {
  if (!shape(input,['schema','services','receipts']) || input.schema !== 'tgg.deploy.blueprint.v1' ||
      !Array.isArray(input.services) || input.services.length < 1 || input.services.length > 32 ||
      (input.receipts !== undefined && (!Array.isArray(input.receipts) || input.receipts.length > 32))) {
    throw new Error('Invalid blueprint.');
  }
  if (pipeline?.schema !== 'tgg.deploy.pipeline.v2' || pipeline.authority !== 'TGG' ||
      !Array.isArray(pipeline.targets) || pipeline.safety?.automaticCloudApply !== false ||
      pipeline.safety?.automaticProductionPromotion !== false) {
    throw new Error('Expected the review-only TGG Deploy pipeline policy.');
  }
  const targets = new Set(pipeline.targets.map(t=>t.id));
  const services = new Map();
  for (const service of input.services) {
    if (!shape(service,['id','kind','template','repository','revision','dependsOn']) ||
        !ID.test(service.id ?? '') || !KINDS.has(service.kind) || !REPOSITORIES.has(service.repository) ||
        !SHA.test(service.revision ?? '') || services.has(service.id) ||
        (service.dependsOn !== undefined && (!Array.isArray(service.dependsOn) || service.dependsOn.length > 16 ||
        service.dependsOn.some(d=>!ID.test(d)) || new Set(service.dependsOn).size !== service.dependsOn.length))) {
      throw new Error('Invalid or duplicate service.');
    }
    const template=templateFor(service.template);
    if (template.kind!==service.kind || !targets.has(template.target)) throw new Error('Incompatible template or target.');
    services.set(service.id,{...service, dependsOn:service.dependsOn??[], target:template.target});
  }
  const order=[], active=new Set(), done=new Set();
  function visit(id) {
    if (done.has(id)) return;
    if (active.has(id)) throw new Error('Dependency cycle.');
    const service=services.get(id);
    if (!service) throw new Error('Unknown dependency.');
    active.add(id);
    for (const dependency of service.dependsOn) visit(dependency);
    active.delete(id);done.add(id);order.push(id);
  }
  for (const id of services.keys()) visit(id);

  const receipts=new Map();
  for (const receipt of input.receipts ?? []) {
    if (!shape(receipt,['serviceId','revision','artifactSha256','checksPassed']) ||
        !services.has(receipt.serviceId) || receipts.has(receipt.serviceId) ||
        !SHA.test(receipt.revision ?? '') || !DIGEST.test(receipt.artifactSha256 ?? '') ||
        typeof receipt.checksPassed !== 'boolean') throw new Error('Invalid or duplicate receipt.');
    receipts.set(receipt.serviceId,receipt);
  }
  const results=new Map();
  for (const id of order) {
    const service=services.get(id), receipt=receipts.get(id);
    const blockers=[];
    const blockedDeps=service.dependsOn.filter(dep=>results.get(dep).blockers.length);
    if (blockedDeps.length) blockers.push({code:'DEPENDENCY_HELD',message:'Resolve the listed dependency first.',dependencies:blockedDeps});
    if (!receipt) blockers.push({code:'NO_RECEIPT',message:'Supply a build receipt for this exact revision.'});
    else if (receipt.revision!==service.revision)
      blockers.push({code:'STALE_RECEIPT',message:'The receipt belongs to another commit. Request fresh checks.'});
    else if (!receipt.checksPassed)
      blockers.push({code:'CHECKS_FAILED',message:'Inspect the existing test job; this plan will not retry or restart it.'});
    results.set(id,{
      id,kind:service.kind,template:service.template,target:service.target,dependsOn:service.dependsOn,
      repository:service.repository,revision:service.revision,state:blockers.length?'HELD':'REVIEW_ONLY',
      artifactSha256:(!blockers.length && receipt.artifactSha256) || null,blockers
    });
  }
  return {
    schema:'tgg.deploy.plan.v1',status:[...results.values()].some(x=>x.blockers.length)?'HELD':'PLAN_ONLY',
    services:[...results.values()],receiptTrust:'caller supplied; digest bytes and remote health are not verified here',
    effect:'none',applyExecuted:false,productionPromoted:false
  };
}

async function main() {
  const parts=[]; let size=0;
  for await (const chunk of process.stdin) {
    size+=chunk.length;
    if (size>MAX_BYTES) throw new Error('Blueprint too large.');
    parts.push(chunk);
  }
  const input=JSON.parse(Buffer.concat(parts).toString('utf8'));
  const policy=JSON.parse(await readFile(new URL('./pipeline.json',import.meta.url),'utf8'));
  const plan=renderBlueprint(input,policy);
  process.stdout.write(JSON.stringify(plan,null,2)+'\n');
  if (plan.status==='HELD') process.exitCode=2;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  main().catch(()=>{process.stderr.write('INVALID_TGG_BLUEPRINT\n');process.exitCode=1;});
}
