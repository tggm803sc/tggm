/** Original illustrated fictional roadside film. No footage, audio, or lip sync. */
const palettes=[['#394768','#f2b67b','#836475','#273544','#d9ac76'],['#66516b','#f4b16e','#8b655f','#303643','#e1ae73'],['#1d334d','#98a5c7','#3e526e','#202739','#b8c2d2'],['#866557','#ffcf88','#af8371','#40434c','#f4cc9a']];
export function movieStoryPose(frame,program){
 const tick=Number.isFinite(frame)?Math.max(0,Math.floor(frame)):0;
 const scene=Number(/^movie-\d+-scene-([0-3])$/.exec(program?.programId||'')?.[1]||0);
 const text=String(program?.dialogue||'').slice(0,180).toLowerCase();
 const actor=i=>{const cue=text[Math.floor(tick/3)%Math.max(1,text.length)]||' ';
 return {dx:.009*Math.sin(tick*.22+i*1.7),dy:.012*Math.sin(tick*.29+i*2),blink:(tick+19*i)%59===32||(tick+19*i)%59===33,mouth:Math.floor(tick/18)%2===i&&tick%12>2&&/[a-z]/.test(cue)?(/[aeiou]/.test(cue)?1:.38):0};};
 return {scene,roadPhase:(tick/30)%1,actors:[actor(0),actor(1)]};
}
function oval(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);c.fill();}
function poly(c,p,color){c.fillStyle=color;c.beginPath();c.moveTo(...p[0]);for(const v of p.slice(1))c.lineTo(...v);c.closePath();c.fill();}
function actor(c,x,y,p,i){
 c.save();c.translate(x+p.dx,y+p.dy);
 const skin=i?'#a46c4e':'#c68f62',light=i?'#d5a07d':'#e4b58b',hair=i?'#322721':'#302c31';
 oval(c,0,.115,.087,.112,i?'#494b5c':'#23394a');
 poly(c,[[-.066,.116],[-.055,.063],[-.022,.051],[.026,.051],[.065,.082],[.078,.18],[-.078,.18]],i?'#6e5360':'#36596d');
 poly(c,[[-.025,.055],[.024,.055],[.025,.10],[0,.125],[-.025,.10]],'#d9c4b2');
 c.fillStyle=skin;c.fillRect(-.018,.037,.036,.040);
 oval(c,-.044,0,.014,.020,skin);oval(c,.044,0,.014,.020,skin);
 oval(c,0,-.023,.053,.084,skin);oval(c,i?-.010:.009,-.018,.040,.070,light);
 oval(c,0,-.083,.057,.034,hair);
 poly(c,[[-.056,-.085],[-.051,-.010],[-.040,-.047],[.038,-.070],[.050,-.015],[.054,-.073]],hair);
 for(let k=0;k<5;k++)oval(c,-.043+k*.020,-.098+.005*Math.sin(k*2),.014,.011,i?'#523a2e':'#474047');
 for(const e of [-.022,.022]){oval(c,e,-.017,.011,p.blink?.002:.009,'#f5e0c4');if(!p.blink)oval(c,e+(i?-.003:.003),-.017,.005,.007,'#2c2a29');}
 poly(c,[[0,-.007],[-.006,.019],[.008,.022]],i?'#925b43':'#ad7651');
 oval(c,0,.037,.020,.006+.012*p.mouth,'#693c3b');
 if(p.mouth>.5){c.fillStyle='#e4c9a9';c.fillRect(-.010,.031,.020,.006);}
 c.restore();
}
export function paintMovieStory(c,w,h,frame,program){
 const p=movieStoryPose(frame,program),[sky,sun,hill,road,line]=palettes[p.scene];
 c.save();c.scale(w,h);
 const g=c.createLinearGradient(0,.15,0,.70);g.addColorStop(0,sky);g.addColorStop(1,sun);
 c.fillStyle=g;c.fillRect(0,.16,1,.54);oval(c,.77,.30,.062,.105,sun);
 poly(c,[[0,.48],[.12,.31],[.29,.44],[.43,.33],[.64,.48],[.79,.35],[1,.456],[1,.70],[0,.70]],hill);
 for(let i=0;i<7;i++){const x=.45+i*.08+.012*Math.sin(frame*.04+i),ht=.05+.035*(i%3);c.fillStyle=i%2?'#3e4254':'#4d5265';c.fillRect(x,.45-ht,.065,ht);c.fillStyle=line;c.fillRect(x+.017,.45-ht+.014,.010,.012);}
 poly(c,[[.64,.425],[.72,.425],[.99,.70],[.35,.70]],road);
 poly(c,[[.645,.425],[.642,.425],[.36,.70],[.37,.70]],line);
 poly(c,[[.715,.425],[.719,.425],[.984,.70],[.967,.70]],line);
 for(let i=0;i<5;i++){const t=(i/5+p.roadPhase)%1,y=.435+t*t*.253;c.fillStyle=line;c.fillRect(.68-.006-t*.018,y,.006+t*.020,.006+t*t*.027);}
 poly(c,[[0,.56],[.41,.54],[.48,.70],[0,.70]],'#222d3b');
 actor(c,.17,.48,p.actors[0],0);actor(c,.31,.48,p.actors[1],1);
 c.restore();
}

/** Hold only artwork already painted at frame zero for this exact movie scene. */
export function holdReducedMovieArtwork({reduced,frame,previousFrame,shot,programId,paintedProgram}){
 return reduced===true&&frame===0&&previousFrame===0&&shot===3&&typeof programId==='string'&&/^movie-\d+-scene-[0-3]$/.test(programId)&&programId===paintedProgram;
}
