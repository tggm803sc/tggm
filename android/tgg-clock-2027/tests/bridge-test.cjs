const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('app/src/main/assets/clock.html','utf8');
class El{
 constructor(tag='div',id=''){this.tag=tag;this.id=id;this.children=[];this.style={};this.dataset={};this.attrs={};this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.checked=false;this.className='';this.classList={add:(s)=>{if(!this.className.split(' ').includes(s))this.className+=' '+s},remove:(s)=>{this.className=this.className.split(' ').filter(c=>c!==s).join(' ')},contains:s=>this.className.split(' ').includes(s),toggle:(s,t)=>{if(t)this.classList.add(s);else this.classList.remove(s)}}}
 get innerText(){return this.textContent+this.children.map(x=>x.innerText).join(' ')}
 replaceChildren(...x){this.children=x;this.textContent=''} append(...x){this.children.push(...x)}prepend(...x){this.children.unshift(...x)} setAttribute(k,v){this.attrs[k]=v}removeAttribute(k){delete this.attrs[k]}scrollIntoView(){}
 querySelector(s){return this.querySelectorAll(s)[0]||null}
 querySelectorAll(s){let out=[];for(let c of this.children){if(s.startsWith('.')&&c.classList.contains(s.slice(1)))out.push(c);out.push(...c.querySelectorAll(s))}return out}
}
const ids={};for(const match of html.matchAll(/<([a-z][\w-]*)\b[^>]*\bid="([^"]+)"[^>]*>/g)){const [,tag,id]=match;let e=ids[id]=new El(tag,id);const attrs=match[0];e.hidden=/\bhidden\b/.test(attrs);const v=attrs.match(/\bvalue="([^"]*)"/);if(v)e.value=v[1];}
const views=['clock','alarm','world','timer','stopwatch','assistant'].map(v=>ids['view-'+v]),tabs=views.slice(0,5).map(v=>{let e=new El('button');e.dataset.view=v.id.slice(5);return e});
let fake=Date.parse('2026-12-29T10:00:00Z'),perf=0;
class ClockDate extends Date{constructor(...args){super(...(args.length?args:[fake]))} static now(){return fake}}
const store={};const body=new El('body');
const document={body,documentElement:new El('html'),getElementById:id=>ids[id],createElement:tag=>new El(tag),createTextNode:s=>{const e=new El('#text');e.textContent=s;return e},querySelectorAll:s=>s==='.view'?views:s==='.tabs button'||s==='[data-view]'?tabs:s==='.city'?ids.cities.querySelectorAll(s):[],addEventListener(){}};
let nativeAlarms=[],nativePermits=0,nativeStops=0,nativeBedside=false,nativeVoice=0,nativePicks=0,nativePreviews=0,nativeSound="System alarm sound";
const native={getAlarms:()=>JSON.stringify(nativeAlarms),syncAlarms:json=>{nativeAlarms=JSON.parse(json);return 'SCHEDULED'},canSchedule:()=>true,notificationsEnabled:()=>true,requestPermissions:()=>nativePermits++,stopRinging:()=>nativeStops++,bedside:value=>nativeBedside=value,voiceAvailable:()=>true,listen:()=>nativeVoice++,alarmSoundName:()=>nativeSound,chooseAlarmSound:()=>nativePicks++,previewAlarmSound:()=>nativePreviews++,clearAlarmSound:()=>{nativeSound="System alarm sound"}};
const sandbox={document,window:{scrollTo(){},TGGNative:native},navigator:{},localStorage:{getItem:k=>store[k],setItem:(k,v)=>store[k]=v},Date:ClockDate,Intl,structuredClone,performance:{now:()=>perf},setInterval:()=>1,clearInterval(){},console};
const ctx=vm.createContext(sandbox),run=s=>vm.runInContext(s,ctx);run(html.split('<script>')[1].split('</script>')[0]);
const check=(name,test)=>{assert(test(),name);console.log('PASS',name)};
check('clock initializes',()=>ids['main-time'].innerText.includes('10:00:00'));
check('60 minute ticks and 12 numerals',()=>ids.dial.children.length===72);
ids.format.onclick();check('24-hour mode',()=>ids.format.textContent==='24H');
ids['alarm-time'].value='10:01';ids['alarm-name'].value='TGG test';ids['alarm-repeat'].value='once';ids['alarm-form'].onsubmit({preventDefault(){}});
check('Alarm saved and rendered',()=>run('state.alarms.length===1')&&ids['alarm-count'].textContent==='1 enabled');
check('Local storage persistence',()=>JSON.parse(store['tgg-clock-2027.v1']).alarms[0].name==='TGG test');
check('Alarm delegated to native scheduler',()=>nativeAlarms.length===1&&nativeAlarms[0].time==='10:01');
fake+=62000;run('checkAlarms()');check('No duplicate web alarm',()=>ids.ring.hidden);
nativeAlarms[0].enabled=false;run('refreshNative()');check('Native one-shot state refresh',()=>ids['alarm-count'].textContent==='0 enabled');
ids['native-permission'].onclick();check('Permission action',()=>nativePermits===1);
ids['native-stop'].onclick();check('Dismiss native alarm action',()=>nativeStops===1);
ids['city-select'].value='Asia/Dubai';ids['city-form'].onsubmit({preventDefault(){}});check('Add time zone',()=>run("state.cities.includes('Asia/Dubai')")&&ids['world-count'].textContent==='6 cities');
ids['timer-h'].value='0';ids['timer-m'].value='0';ids['timer-s'].value='3';ids['timer-set'].onclick();check('Set countdown',()=>ids['timer-display'].textContent==='00:00:03');ids['timer-start'].onclick();fake+=3500;run('timerRender()');check('Countdown completes',()=>ids['timer-state'].textContent==='Complete'&&!ids.ring.hidden&&ids['ring-title'].textContent==='Timer complete');ids.dismiss.onclick();ids['timer-reset'].onclick();check('Reset countdown',()=>ids['timer-display'].textContent==='00:00:03');
ids['sw-start'].onclick();perf+=1200;run('swRender()');ids['sw-lap'].onclick();check('Stopwatch and lap',()=>ids['lap-count'].textContent==='1 lap'&&ids['sw-display'].textContent==='00:01.20');ids['sw-start'].onclick();check('Stopwatch pause',()=>ids['sw-state'].textContent==='Paused');ids['sw-reset'].onclick();check('Stopwatch reset',()=>ids['sw-display'].textContent==='00:00.00');
ids['night-mode'].onclick();check('Bedside mode enters',()=>body.classList.contains('night')&&nativeBedside);ids['exit-night'].onclick();check('Bedside mode exits',()=>!body.classList.contains('night')&&!nativeBedside);
check('Default Signature Gold',()=>body.dataset.face==='gold'&&ids['face-caption'].textContent==='SIGNATURE GOLD EDITION');
for(const name of ['midnight','platinum','emerald','crimson','digital','gold']){
 ids['face-select'].value=name;ids['face-select'].onchange();
 check('Face selection '+name,()=>body.dataset.face===name&&JSON.parse(store['tgg-clock-2027.v1']).face===name);
}
check('Reject invalid face',()=>run("setFace('unknown')===false")&&body.dataset.face==='gold');
ids['open-star'].onclick();check('Star opens',()=>!ids['view-assistant'].hidden);
ids['star-mic'].onclick();check('Voice capture delegated',()=>nativeVoice===1);
sandbox.window.tggVoiceResult('Set alarm for 7 AM','Review');check('Voice transcript shown without executing',()=>ids['star-command'].value==='Set alarm for 7 AM'&&nativeAlarms.length===1);
ids['star-form'].onsubmit({preventDefault(){}});check('Voice alarm creates review draft only',()=>ids['alarm-time'].value==='07:00'&&ids['alarm-repeat'].value==='once'&&nativeAlarms.length===1&&!ids['view-alarm'].hidden);
ids['alarm-form'].onsubmit({preventDefault(){}});check('Reviewed draft saves through native scheduler',()=>nativeAlarms.length===2&&nativeAlarms.some(a=>a.time==='07:00'));
check('PM weekday alarm parsed',()=>run("executeCommand('set alarm for 6:30 PM on weekdays')").includes('draft')&&ids['alarm-time'].value==='18:30'&&ids['alarm-repeat'].value==='weekdays');
check('Reject invalid alarm time',()=>run("executeCommand('set alarm for 28:90')").includes('valid'));
check('Reject ambiguous hour',()=>run("executeCommand('set alarm for 7')").includes('AM'));
check('Timer command',()=>run("executeCommand('set timer for 5 minutes')")==='Timer started.'&&!ids['view-timer'].hidden&&ids['timer-display'].textContent==='00:05:00');
check('Invalid timer rejected',()=>run("executeCommand('set timer for 0 seconds')").includes('duration'));
check('Voice face command',()=>run("executeCommand('change face to emerald')")==='Watch face changed.'&&body.dataset.face==='emerald');
check('World clock command',()=>run("executeCommand('show world clock')")==='World clock opened.'&&!ids['view-world'].hidden);
check('Unsupported command safe',()=>run("executeCommand('delete all alarms')").includes('not recognized')&&nativeAlarms.length===2);
ids['choose-sound'].onclick();check('Native audio picker',()=>nativePicks===1);
nativeSound='Local audio.mp3';run('nativeStatus()');check('Personal audio name shown',()=>ids['sound-name'].textContent==='Local audio.mp3');
ids['preview-sound'].onclick();check('Audio preview delegated',()=>nativePreviews===1);
ids['clear-sound'].onclick();check('Reset system alarm sound',()=>ids['sound-name'].textContent==='System alarm sound');
ids['tv-mode'].onclick();check('Big-screen mode enters',()=>body.classList.contains('tv')&&nativeBedside);
ids['exit-tv'].onclick();check('Big-screen mode exits',()=>!body.classList.contains('tv')&&!nativeBedside);
console.log('Native bridge mock-DOM JavaScript checks passed.');
