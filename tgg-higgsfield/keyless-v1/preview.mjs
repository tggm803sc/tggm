/**
 * Procedural storyboard preview renderer: SVG stills + an animated Canvas
 * player. Both are wholly generated locally from deterministic shot plans.
 * No external media, paid provider or browser network calls.
 */
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const THEMES=Object.freeze({
  night:{sky:'#17294a',horizon:'#374763',street:'#303e50',light:'#f5c57b',accent:'#7cc9ff'},
  day:{sky:'#85b5d0',horizon:'#a2abb1',street:'#555f67',light:'#fff0b6',accent:'#144b70'},
  'golden-hour':{sky:'#edb883',horizon:'#94717a',street:'#666273',light:'#ffdf9c',accent:'#512b52'},
  studio:{sky:'#19213c',horizon:'#414064',street:'#34324b',light:'#fa91c7',accent:'#afd0ff'},
});
export function renderShotSvg(shot,{aspectRatio='16:9'}={}){
  if(!shot||!Array.isArray(shot.keyframes)||shot.keyframes.length!==9)
    throw Error('invalid_shot_preview');
  if(!THEMES[shot.lighting]||!['16:9','9:16'].includes(aspectRatio))
    throw Error('invalid_preview_mode');
  const theme=THEMES[shot.lighting],w=aspectRatio==='9:16'?540:960,h=540;
  const sunX=Math.round(w*.78),sunY=Math.round(h*.19);
  const city=[.06,.18,.32,.49,.65,.83,.94].map((u,i)=>{
    const left=Math.round(w*u),wide=Math.round(w*.1),height=70+(i*43)%118;
    return '<rect x="'+left+'" y="'+(h*.64-height)+'" width="'+wide+
      '" height="'+height+'" fill="'+theme.horizon+'"/>';
  }).join('');
  const first=shot.keyframes[0].position,last=shot.keyframes.at(-1).position;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+
    '" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Procedural storyboard shot">'+
    '<rect width="'+w+'" height="'+h+'" fill="'+theme.sky+'"/>'+
    '<circle cx="'+sunX+'" cy="'+sunY+'" r="44" fill="'+theme.light+'" opacity=".86"/>'+
    city+'<path d="M0 '+(h*.64)+'L'+w+' '+(h*.64)+'L'+w+' '+h+'L0 '+h+'Z" fill="'+theme.street+'"/>'+
    '<path d="M'+(w*.52)+' '+(h*.65)+'L'+(w*.68)+' '+h+
      'M'+(w*.47)+' '+(h*.65)+'L'+(w*.30)+' '+h+'" stroke="#b9ad91" stroke-width="4" opacity=".45"/>'+
    '<path d="M'+(w*.2)+' '+(h*.68)+'Q'+(w*.48)+' '+(h*.18)+' '+(w*.78)+' '+(h*.71)+
      '" stroke="'+theme.accent+'" stroke-width="4" stroke-dasharray="12 12" fill="none"/>'+
    '<circle cx="'+(w*.52)+'" cy="'+(h*.55)+'" r="18" fill="'+theme.light+'"/>'+
    '<rect x="'+(w*.505)+'" y="'+(h*.58)+'" width="28" height="85" rx="12" fill="#19212c"/>'+
    '<rect x="20" y="20" width="'+(w-40)+'" height="'+(h-40)+'" rx="8" fill="none" stroke="#e7eef7" stroke-width="2" opacity=".35"/>'+
    '<g font-family="system-ui,Arial" fill="#fff"><text x="34" y="58" font-size="24" font-weight="bold">'+
      esc(shot.name)+'</text><text x="34" y="89" font-size="16">'+esc(shot.rig.toUpperCase())+
      ' · '+esc(shot.framing)+' · '+esc(shot.lens)+'</text>'+
      '<text x="34" y="'+(h-55)+'" font-size="16">PATH '+
      esc(first.map(v=>v.toFixed(1)).join(','))+' → '+
      esc(last.map(v=>v.toFixed(1)).join(','))+'</text>'+
      '<text x="34" y="'+(h-30)+'" font-size="13">TGG KEYLESS STORYBOARD · PREVIEW ONLY · OWNER REVIEW REQUIRED</text></g></svg>';
}
export function renderOfflinePlayer(board){
  if(board?.schema!=='tgg.higgsfield.keyless-storyboard.v1'||!Array.isArray(board.shots)
    ||board.shots.length<1||board.shots.length>12)
    throw Error('invalid_storyboard_for_player');
  const data=JSON.stringify(board).replace(/</g,'\\u003c').replace(/>/g,'\\u003e')
    .replace(/&/g,'\\u0026').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  const select=board.shots.map((s,i)=>'<option value="'+i+'">'+esc(s.name)+' / '+esc(s.rig)+
    ' / '+esc(s.duration)+'s</option>').join('');
  const html=[
'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src \'none\'; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'">',
'<title>TGG Higgsfield — Keyless Storyboard Studio</title><style>',
':root{color-scheme:dark;font-family:system-ui,Segoe UI,sans-serif;color:#e8f2ff;background:#0d1422}*{box-sizing:border-box}body{margin:0}',
'main{max-width:1040px;margin:auto;padding:clamp(16px,4vw,36px)}.hero{padding:22px;border:1px solid #344761;background:#18283e;border-radius:16px}',
'h1{margin:6px 0;font-size:clamp(24px,5vw,38px)}.eyebrow{letter-spacing:.13em;color:#8fcbf1;font-size:12px;font-weight:750}',
'p{color:#c4d4e7;line-height:1.5}section{margin-top:18px}.viewer{background:#15243a;border:1px solid #344862;padding:13px;border-radius:15px}',
'canvas{display:block;width:100%;height:auto;aspect-ratio:16/9;border-radius:9px;background:#16253d}',
'.controls{display:flex;flex-wrap:wrap;gap:9px;align-items:center;padding:15px 0}select,button,input{font:inherit}',
'select,button{color:#dcecff;background:#263c56;border:1px solid #55708b;border-radius:9px;padding:9px 13px}',
'button{cursor:pointer}button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid #91d4ff}',
'input[type=range]{flex:1;min-width:110px;accent-color:#89cdf8}small,.meta{font-size:12px;color:#a7c1da}',
'.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}.card{border:1px solid #304661;background:#1b2c42;padding:14px;border-radius:12px}',
'.card h3{font-size:14px;margin:5px 0}.badge{display:inline-block;padding:4px 7px;border-radius:8px;font-size:11px;background:#463f2d;color:#ffdf9d}',
'footer{margin-top:30px;color:#92adc5;font-size:12px}@media(max-width:550px){.controls{align-items:stretch}select{width:100%}}',
'</style></head><body><main><div class="hero"><div class="eyebrow">ONE TGG OS · KEYLESS · OFFLINE CREATIVE PRE-PRODUCTION</div>',
'<h1>TGG Higgsfield / Storyboard Studio</h1><p>'+esc(board.title)+'</p><p>Procedural Canvas animatic using existing TGG World shots. No generated AI video or provider connection. All output remains pending owner review.</p></div>',
'<section class="viewer"><canvas id="board" width="960" height="540" aria-label="Animated shot preview"></canvas>',
'<div class="controls"><select id="shot" aria-label="Select shot">'+select+'</select>',
'<button type="button" id="play">Play</button><button type="button" id="reset">Reset</button>',
'<input id="seek" aria-label="Scrub shot" type="range" min="0" max="1000" step="1" value="0"><span id="clock" class="meta">0.0s</span></div>',
'<div id="summary" class="meta" aria-live="polite"></div></section>',
'<section><div class="eyebrow">AUTHORED SHOTS / REVIEW QUEUE</div><div class="grid">'+
board.shots.map(s=>'<div class="card"><span class="badge">OWNER REVIEW PENDING</span><h3>'+
  esc(s.name)+'</h3><div class="meta">'+esc(s.framing)+' · '+esc(s.lens)+' · '+
  esc(s.rig)+' · '+esc(s.duration)+'s</div><p>'+esc(s.authoredCamera)+'</p></div>').join('')+
'</div></section><footer>Exports: storyboard.json · shot-list.json · camera-manifest.json · SVG frames. No uploads, external scripts, live saves or paid rendering.</footer></main>',
'<script type="application/json" id="tgg-board-data">'+data+'</script>',
'<script>(function(){\'use strict\';',
'const data=JSON.parse(document.getElementById("tgg-board-data").textContent);',
'const canvas=document.getElementById("board"),ctx=canvas.getContext("2d");',
'const pick=document.getElementById("shot"),slider=document.getElementById("seek"),clock=document.getElementById("clock");',
'const play=document.getElementById("play"),summary=document.getElementById("summary");',
'let t=0,playing=false,last=0,request=0;',
'const palette={night:["#17294a","#374763","#303e50","#f5c57b"],day:["#85b5d0","#a2abb1","#555f67","#fff0b6"],"golden-hour":["#edb883","#94717a","#666273","#ffdf9c"],studio:["#19213c","#414064","#34324b","#fa91c7"]};',
'function mix(a,b,u){return a+(b-a)*u;}',
'function draw(){const shot=data.shots[Number(pick.value)||0],path=shot.keyframes;',
'const u=Math.min(1,Math.max(0,t/shot.duration)),part=Math.min(path.length-2,Math.floor(u*(path.length-1)));',
'const a=path[part],b=path[part+1],k=u*(path.length-1)-part;',
'const xyz=a.position.map((v,i)=>mix(v,b.position[i],k));',
'const colors=palette[shot.lighting]||palette.night,w=canvas.width,h=canvas.height;',
'ctx.fillStyle=colors[0];ctx.fillRect(0,0,w,h);',
'ctx.fillStyle=colors[3];ctx.beginPath();ctx.arc(766,112,42,0,7);ctx.fill();',
'ctx.fillStyle=colors[1];for(let i=0;i<10;i++){const x=i*107+(xyz[0]*5)%24,height=95+(i*43)%120;ctx.fillRect(x,350-height,100,height);}',
'ctx.fillStyle=colors[2];ctx.fillRect(0,350,w,190);',
'ctx.strokeStyle="#c1b18a";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(495,353);ctx.lineTo(635,540);ctx.moveTo(463,353);ctx.lineTo(340,540);ctx.stroke();',
'const sx=480+Math.sin(xyz[0]/4)*115,sy=335+Math.sin(xyz[1]/3)*40;',
'ctx.fillStyle=colors[3];ctx.beginPath();ctx.arc(sx,sy-45,17,0,7);ctx.fill();ctx.fillStyle="#202733";ctx.fillRect(sx-15,sy-25,30,75);',
'ctx.strokeStyle="#9fdbff";ctx.lineWidth=3;ctx.setLineDash([9,6]);ctx.beginPath();',
'for(let i=0;i<path.length;i++){const p=path[i].position;const x=480+Math.sin(p[0]/4)*115,y=320+Math.sin(p[1]/3)*40;',
'if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();ctx.setLineDash([]);',
'ctx.fillStyle="#ffffff";ctx.font="bold 24px system-ui";ctx.fillText(shot.name+" · "+shot.rig.toUpperCase(),28,45);',
'ctx.font="16px system-ui";ctx.fillText("Camera x "+xyz[0].toFixed(2)+" · y "+xyz[1].toFixed(2)+" · z "+xyz[2].toFixed(2),28,75);',
'ctx.fillText("PROCEDURAL PREVIEW · NO AI VIDEO · NO OWNER APPROVAL",28,h-26);',
'slider.value=String(Math.round(u*1000));clock.textContent=t.toFixed(1)+"s / "+shot.duration+"s";',
'summary.textContent=shot.framing+" / "+shot.lens+" · "+shot.authoredCamera;',
'}',
'function frame(ts){if(!playing)return;const shot=data.shots[Number(pick.value)||0];',
'if(last)t+=(ts-last)/1000;last=ts;',
'if(t>=shot.duration){t=shot.duration;playing=false;play.textContent="Play";}draw();if(playing)request=requestAnimationFrame(frame);}',
'function stop(){playing=false;last=0;play.textContent="Play";if(request)cancelAnimationFrame(request);request=0;}',
'play.addEventListener("click",()=>{if(playing){stop();return;}if(t>=data.shots[Number(pick.value)||0].duration)t=0;',
'playing=true;last=0;play.textContent="Pause";request=requestAnimationFrame(frame);});',
'pick.addEventListener("change",()=>{stop();t=0;draw();});',
'slider.addEventListener("input",()=>{stop();t=(Number(slider.value)/1000)*data.shots[Number(pick.value)||0].duration;draw();});',
'document.getElementById("reset").addEventListener("click",()=>{stop();t=0;draw();});',
'draw();})();</script></body></html>'
];
return html.join('\n');
}
