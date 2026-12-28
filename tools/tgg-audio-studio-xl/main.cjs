'use strict';
const {app,BrowserWindow,protocol,session,dialog}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const {APP_SCHEME,APP_URL,CSP,trustedUrl,assetPath,permitted,safeDownloadName}=require('./security.cjs');
const qa=process.argv.includes('--qa-smoke');
const qaArg=process.argv.find(a=>a.startsWith('--qa-dir='));
const qaDir=qaArg?path.resolve(qaArg.slice(9)):null;
if(qa&&!qaDir)throw Error('--qa-smoke requires --qa-dir=ABSOLUTE_PATH');
if(qa){app.disableHardwareAcceleration();fs.mkdirSync(qaDir,{recursive:true});app.setPath('userData',path.join(qaDir,'profile'));app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required')}
app.setName('TGG Audio Studio XL');
protocol.registerSchemesAsPrivileged([{scheme:APP_SCHEME,privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}]);
let win=null,qaDownloads=[],quitTimer=null;
function validSender(wc,url){return !!wc&&wc===win?.webContents&&trustedUrl(url||wc.getURL())}
async function start(){
  await protocol.handle(APP_SCHEME,request=>{
    const a=assetPath(request.url);
    if((request.method!=='GET'&&request.method!=='HEAD')||!a)return new Response('Not found',{status:404});
    try {let bytes=fs.readFileSync(path.join(__dirname,'app',a.name));return new Response(request.method==='HEAD'?null:bytes,{status:200,headers:{'Content-Type':a.type,'Content-Length':String(bytes.length),'Content-Security-Policy':CSP,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}})}
    catch{return new Response('Not found',{status:404})}
  });
  const ses=session.defaultSession;
  ses.setPermissionCheckHandler((wc,permission,origin,details)=>{
    if(!validSender(wc,origin))return false;
    if(permission==='media')return details?.mediaType==='audio'||permitted(permission,details);
    return permitted(permission,details)
  });
  ses.setPermissionRequestHandler((wc,permission,callback,details)=>{
    const allow=validSender(wc,details.requestingUrl||wc?.getURL())&&permitted(permission,details);
    callback(allow);
  });
  ses.on('will-download',(event,item,wc)=>{
    const name=safeDownloadName(item.getFilename());
    if(!validSender(wc,wc?.getURL())||!name||!item.getURL().startsWith('blob:')){event.preventDefault();return}
    if(qa){const target=path.join(qaDir,name);item.setSavePath(target);item.once('done',(e,state)=>qaDownloads.push({name,path:target,state}));}
    else{item.setSaveDialogOptions({title:'Save TGG Studio file',defaultPath:path.join(app.getPath('documents'),name)})}
  });
  await createWindow();
}
async function createWindow(){
  win=new BrowserWindow({
    title:'TGG Audio Studio XL 2027',
    width:1440,height:950,minWidth:450,minHeight:540,
    backgroundColor:'#101216',show:!qa||process.platform!=='linux',useContentSize:true,
    webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,allowRunningInsecureContent:false,devTools:qa,backgroundThrottling:!qa}
  });
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',(e,url)=>{if(!trustedUrl(url))e.preventDefault()});
  win.webContents.on('will-redirect',(e,url)=>{if(!trustedUrl(url))e.preventDefault()});
  win.webContents.on('will-attach-webview',e=>e.preventDefault());
  win.on('closed',()=>{win=null});
  await win.loadURL(APP_URL);
  if(qa){
    quitTimer=setTimeout(()=>{fs.writeFileSync(path.join(qaDir,'receipt.json'),JSON.stringify({status:'FAIL',error:'QA exceeded 120 seconds'}));app.exit(1)},120000);
    try{const {runSmoke}=require('./qa/smoke.cjs');await runSmoke(win,qaDir,qaDownloads);clearTimeout(quitTimer);app.exit(0)}
    catch(e){clearTimeout(quitTimer);if(!fs.existsSync(path.join(qaDir,'receipt.json')))fs.writeFileSync(path.join(qaDir,'receipt.json'),JSON.stringify({status:'FAIL',error:String(e.stack||e)}));console.error(e);app.exit(1)}
  }
}
if(!qa&&!app.requestSingleInstanceLock())app.quit();
else{
  app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}});
  app.whenReady().then(start).catch(e=>{if(qa){fs.writeFileSync(path.join(qaDir,'receipt.json'),JSON.stringify({status:'FAIL',error:String(e.stack||e)}));app.exit(1)}else{dialog.showErrorBox('TGG Studio could not start',String(e));app.quit()}});
  app.on('activate',()=>{if(!win&&!qa)createWindow().catch(console.error)});
  app.on('window-all-closed',()=>{if(process.platform!=='darwin'||qa)app.quit()});
}
