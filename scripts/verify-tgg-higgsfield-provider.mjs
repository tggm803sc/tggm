#!/usr/bin/env node
import fs from 'node:fs';

const catalog=JSON.parse(fs.readFileSync('tgg-higgsfield/provider-catalog.json','utf8'));
const presets=JSON.parse(fs.readFileSync('tgg-higgsfield/presets.json','utf8'));
const gameAssets=JSON.parse(fs.readFileSync('tgg-higgsfield/game-asset-profile.json','utf8'));
const errors=[];

if(catalog.schema!=='tgg.higgsfield.provider-catalog.v1') errors.push('catalog-schema');
const ids=new Set(Object.values(catalog.modes||{}).flat().map(x=>x.id));
for(const preset of presets.presets||[]){
  if(preset.provider_model && !ids.has(preset.provider_model)){
    errors.push('unknown-provider-model:'+preset.id+':'+preset.provider_model);
  }
  for(const mode of preset.modes||[]){
    if(!['image','video','sprite','audio','3d'].includes(mode)){
      errors.push('unsupported-mode:'+preset.id+':'+mode);
    }
  }
}
const required=['soul_cast','soul_location','cinematic_studio_3_0','cinematic_studio_video_4_0','kling2_6','tripo_h3_1_image_to_3d','tripo_h3_1_multiview_to_3d','multi_image_to_3d','cinematic_studio_video_v2','inworld_text_to_speech','mirelo_text_to_audio','sonilo_music','sam_3_3d','image_to_3d','soul_2','nano_banana_pro','kling3_0','grok_video_v15','seedance_2_5','sam_3_3d_body','meshy_v7_image_to_3d','3d_rigging'];
for(const id of required) if(!ids.has(id)) errors.push('required-model-missing:'+id);
if(gameAssets.schema!=='tgg.higgsfield.game-asset-profile.v6') errors.push('game-asset-profile-schema');
const ingestSchema=JSON.parse(fs.readFileSync('tgg-higgsfield/asset-ingest.schema.json','utf8'));
if(ingestSchema?.properties?.schema?.const!=='tgg.higgsfield.asset-ingest.v1') errors.push('asset-ingest-schema');
const requiredFresh=['flux_2','seedream_v5_pro','recraft_v4_1','marketing_studio_image','seedance_2_5','cinematic_studio_video_4_0'];
for(const id of requiredFresh) if(!ids.has(id)) errors.push('fresh-model-missing:'+id);
for(const [route,id] of Object.entries(gameAssets.preferredRoutes||{})){
  if(!ids.has(id)) errors.push('game-asset-route-unknown-model:'+route+':'+id);
}
if(gameAssets.runtime?.productionGenerationClaim!==false) errors.push('game-asset-production-claim-must-be-false');
if(gameAssets.assetPipeline?.accountIdentityPersisted!==false) errors.push('account-identity-persistence-must-be-false');
if(gameAssets.assetPipeline?.providerCredentialsPersisted!==false) errors.push('provider-credentials-persistence-must-be-false');


const live=JSON.parse(fs.readFileSync('tgg-higgsfield/live-catalog-verification.json','utf8'));
if(live.schema!=='tgg.higgsfield.live-catalog-verification.v5') errors.push('live-catalog-schema');
if(live.verifiedOn!=='2026-12-01'||live.liveModelCount!==153) errors.push('live-catalog-snapshot-stale');
const liveIds=new Set(live.reconfirmedModels||[]);
for(const [route,id] of Object.entries(gameAssets.preferredRoutes||{})){
  if(!liveIds.has(id)) errors.push('route-not-live-reconfirmed:'+route+':'+id);
}
for(const id of live.unavailablePriorModels||[]){
  if(ids.has(id)) errors.push('unavailable-model-still-in-provider-catalog:'+id);
  if(Object.values(gameAssets.preferredRoutes||{}).includes(id)) errors.push('unavailable-model-still-routed:'+id);
}
if(gameAssets.unavailableRoutes?.sprite_animation?.fallback!=='TGG_LOCAL_SPRITE_PIPELINE') errors.push('sprite-local-fallback-missing');
if(presets.presets?.find(x=>x.id==='tgg-game-sprite')?.provider_route!=='TGG_LOCAL_SPRITE_PIPELINE') errors.push('sprite-preset-not-local');

console.log(JSON.stringify({
  schema:'tgg.higgsfield.provider-verification.v2',
  status:errors.length?'FAIL':'PASS',
  verifiedModels:ids.size,
  presets:(presets.presets||[]).length,
  gameAssetRoutes:Object.keys(gameAssets.preferredRoutes||{}).length,
  errors
},null,2));
process.exit(errors.length?1:0);
