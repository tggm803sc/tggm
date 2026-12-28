'use strict';
const path=require('node:path');
const APP_SCHEME='tgg-studio';
const APP_URL=APP_SCHEME+'://local/index.html';
const MIME={'.html':'text/html; charset=utf-8','.webmanifest':'application/manifest+json','.js':'application/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
const ALLOWED=new Set(['index.html','manifest.webmanifest','sw.js','icon.svg','icon-192.png','TGG-Studio-App-Icon.png']);
const CSP="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
function trustedUrl(url){
  try{let u=new URL(url);return u.protocol===APP_SCHEME+':'&&u.hostname==='local'&&!u.username&&!u.password&&!u.port;}catch{return false}
}
function assetPath(url){
  if(!trustedUrl(url))return null;
  const u=new URL(url);
  const name=u.pathname==='/'?'index.html':u.pathname.slice(1);
  if(!ALLOWED.has(name))return null;
  return {name,type:MIME[path.extname(name)]||'application/octet-stream'}
}
function permitted(permission,details={}){
  if(permission==='midi')return true;
  if(permission==='media')return details.mediaTypes?.length>0&&details.mediaTypes.every(t=>t==='audio');
  return false
}
function safeDownloadName(name){
  const basename=path.basename(String(name||'')).replace(/[^A-Za-z0-9._ -]/g,'_').slice(0,110);
  return /\.(wav|tgg)$/i.test(basename)&&basename!=='.wav'&&basename!=='.tgg'?basename:null
}
module.exports={APP_SCHEME,APP_URL,CSP,trustedUrl,assetPath,permitted,safeDownloadName}
