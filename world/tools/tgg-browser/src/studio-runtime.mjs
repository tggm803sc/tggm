/** Shared TGG Chromium / Playwright selection for Studio QA. No download,
 * browser attachment, remote endpoint, or global installation at run time. */
import {createRequire} from 'node:module';
import {statSync} from 'node:fs';
const require=createRequire(import.meta.url);
const isFile=p=>{try{return typeof p==='string'&&statSync(p).isFile();}catch{return false;}};
export function selectStudioExecutable({env,chromium,runtime,fileExists=isFile}){
 for(const name of ['TGG_CHROMIUM','TGG_CHROME']){
  const executable=env[name];if(!executable)continue;
  if(!fileExists(executable))throw Error(`${name} points to a missing or non-file Chromium executable; refusing silent fallback.`);
  return {executablePath:executable,source:name};
 }
 if(env.TGG_PLAYWRIGHT_MODULE){
  const executable=chromium.executablePath();
  if(fileExists(executable))return {executablePath:executable,source:'configured Playwright Chromium'};
 }
 const executable=runtime.chromiumExecutable();
 if(!fileExists(executable))throw Error('TGG Browser Engine could not resolve an installed Chromium. Configure TGG_CHROMIUM or run the TGG browser bootstrap separately.');
 return {executablePath:executable,source:executable===chromium.executablePath()?'TGG Playwright-managed Chromium':'TGG Browser Engine installed-browser fallback'};
}
export async function loadStudioBrowser(){
 const runtime=await import('./runtime.mjs');
 const moduleName=process.env.TGG_PLAYWRIGHT_MODULE||'playwright';
 const {chromium}=require(moduleName);
 if(typeof chromium?.launch!=='function'||typeof chromium?.executablePath!=='function')throw Error('TGG Playwright module does not provide Chromium.');
 const selected=selectStudioExecutable({env:process.env,chromium,runtime});
 let env={...process.env};
 if(process.platform==='linux'){
  runtime.prepareRuntime();env=runtime.launchEnv();
  // Playwright validates host libs before spawning the selected executable.
  for(const key of ['LD_LIBRARY_PATH','FONTCONFIG_FILE'])if(env[key])process.env[key]=env[key];
 }
 const playwrightModule=require.resolve(moduleName);
 return {chromium,launchOptions:{executablePath:selected.executablePath,env},diagnostic:{source:selected.source,executablePath:selected.executablePath,playwrightModule}};
}
export function describeStudioBrowser(diagnostic,browser){
 return {...diagnostic,browserVersion:browser.version()};
}
