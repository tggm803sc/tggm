import { engineAudio } from './vehicle-audio.js';

const clip=(value,length)=>typeof value==='string'?value.replace(/[\s\u0000-\u001f]+/g,' ').trim().slice(0,length):'';
export const EMPTY_COCKPIT_RADIO=Object.freeze({station:'TGG RADIO',title:'Ready to tune',status:'STANDBY'});
export function cockpitRadioReadout(radio,catalog){
 if(!radio?.station)return EMPTY_COCKPIT_RADIO;
 const local=radio.catalogActive&&catalog?.source==='car'&&['playing','loading'].includes(catalog.state);
 const station=clip(radio.station.label,29)||EMPTY_COCKPIT_RADIO.station;
 const title=clip(local?catalog.title:radio.listening?radio.title:'Press Listen in Radio',39);
 const status=radio.muted?'MUTED':radio.paused?'PAUSED':
  local?(catalog.state==='playing'?'LOCAL':'LOADING'):radio.audible?'LIVE':radio.listening?'TUNED':'STANDBY';
 return {station,title,status};
}
export const cockpitRadioKey=radio=>radio?JSON.stringify([radio.station,radio.title,radio.status]):'';
export function cockpitTach(speed,engine,rpm){
 const value=Number.isFinite(rpm)?rpm:engineAudio({speed,running:engine==='running'}).rpm;
 return engine==='running'?Math.max(0,Math.min(8000,Math.round(value/50)*50)):0;
}

/** Paint a self-lit needle on the authored cluster, not on the windshield.
 * Two strokes avoid screen-wide bloom and repaint only on telemetry changes. */
export function paintNeedle(ctx,x,y,length,angle,{powered=true,acc='#ffc980',width=2}={}){
 const endX=x+Math.cos(angle)*length,endY=y+Math.sin(angle)*length;
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(endX,endY);
 ctx.strokeStyle=powered?'#77502d':'#373336';ctx.lineWidth=width+3;ctx.stroke();
 ctx.strokeStyle=powered?acc:'#84766d';ctx.lineWidth=width;ctx.stroke();
}

/** Preserve the surrounding instrument layout and existing reverse screen. */
export function paintCockpitRadio(ctx,radio,{x=12,y=15,width=160}={}){
 const {station,title,status}=radio||EMPTY_COCKPIT_RADIO;
 ctx.textAlign='left';ctx.textBaseline='alphabetic';
 ctx.fillStyle='#cae7e5';ctx.font='700 13px system-ui, sans-serif';
 ctx.fillText(station,x,y,width);
 ctx.fillStyle='#ddba82';ctx.font='600 10px system-ui, sans-serif';
 ctx.fillText(title||status,x,y+16,width);
}
