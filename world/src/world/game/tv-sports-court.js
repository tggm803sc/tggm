/** Original fictional illustrated 3-on-3 basketball visual, independent of authoritative score. */
const uniformPairs=[['#23669a','#a2354e'],['#226d68','#be7536'],['#674493','#247984']];
const homes=['CHESTER OWLS','ROCK HILL COMETS','PALMETTO WAVE'];
export function sportsCourtPose(frame,program){
 const f=Number.isFinite(frame)?Math.max(0,Math.floor(frame)):0,t=f/12;
 const fixtureIndex=Math.max(0,homes.indexOf(program?.score?.home));
 const players=Array.from({length:6},(_,i)=>{
  const team=i<3?0:1,k=i%3;
  return {team,number:k+1,x:(team?.59:.20)+k*.085+.025*Math.sin(t*2+i*1.1),y:.47+.08*(k%2)+.025*Math.sin(t*3+i),stride:Math.sin(t*6+i*1.7)};
 });
 return {fixtureIndex,players,ball:{x:.48+.17*Math.sin(t*1.8),y:.51+.035*Math.abs(Math.sin(t*6))}};
}
export function holdReducedSportsArtwork({reduced,frame,previousFrame,shot,programId,paintedProgram}){
 return reduced===true&&frame===0&&previousFrame===0&&shot===5&&typeof programId==='string'&&/^sports-\d+-\d+$/.test(programId)&&programId===paintedProgram;
}
function oval(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);c.fill();}
function poly(c,p,color){c.fillStyle=color;c.beginPath();c.moveTo(...p[0]);for(const v of p.slice(1))c.lineTo(...v);c.closePath();c.fill();}
function line(c,x1,y1,x2,y2,color,width=.006){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();}
function athlete(c,p,colors){
 c.save();c.translate(p.x,p.y);
 const uniform=colors[p.team],skin=['#b27c58','#d4a881','#7f503a'][p.number-1];
 oval(c,0,.10,.035,.011,'#8b6343');
 line(c,-.012,.052,-.026-.008*p.stride,.093,skin,.011);
 line(c,.012,.052,.027+.008*p.stride,.093,skin,.011);
 line(c,-.026-.008*p.stride,.094,-.038-.008*p.stride,.094,'#eee7d5',.009);
 line(c,.027+.008*p.stride,.094,.038+.008*p.stride,.094,'#eee7d5',.009);
 line(c,-.019,.006,-.035,.039+.014*p.stride,skin,.010);
 line(c,.019,.006,.036,.039-.014*p.stride,skin,.010);
 poly(c,[[-.018,-.006],[.018,-.006],[.024,.044],[-.024,.044]],uniform);
 poly(c,[[-.024,.041],[.024,.041],[.019,.063],[.003,.063],[0,.051],[-.003,.063],[-.019,.063]],uniform);
 c.fillStyle='#ece3cf';c.fillRect(-.003,.012,.006,.020);
 oval(c,0,-.027,.016,.024,skin);oval(c,0,-.043,.016,.010,'#302b29');
 c.restore();
}
export function paintSportsCourt(c,w,h,frame,program){
 const p=sportsCourtPose(frame,program),colors=uniformPairs[p.fixtureIndex];
 c.save();c.scale(w,h);
 c.fillStyle='#172b35';c.fillRect(.05,.20,.90,.48);
 for(let i=0;i<15;i++){c.fillStyle=i%2?'#314852':'#273a44';c.fillRect(.07+i*.058,.21,.048,.075);}
 poly(c,[[.12,.34],[.88,.34],[.96,.69],[.04,.69]],['#c38e5b','#ac805b','#d19c62'][p.fixtureIndex]);
 for(let i=0;i<6;i++)line(c,.09+i*.16,.36,.05+i*.18,.68,'#b47c4e',.002);
 const white='#f3e1b8';
 line(c,.12,.34,.88,.34,white);line(c,.88,.34,.96,.69,white);line(c,.96,.69,.04,.69,white);line(c,.04,.69,.12,.34,white);
 line(c,.50,.34,.50,.69,white);c.strokeStyle=white;c.lineWidth=.005;c.beginPath();c.ellipse(.50,.515,.075,.080,0,0,Math.PI*2);c.stroke();
 for(const x of [.12,.88]){
  const d=x<.5?1:-1;
  line(c,x,.44,x+d*.08,.44,white);line(c,x+d*.08,.44,x+d*.08,.60,white);line(c,x+d*.08,.60,x,.60,white);
  line(c,x,.41,x,.52,'#d5e2e3',.010);line(c,x,.455,x+d*.023,.455,'#b3422e',.009);
  c.strokeStyle='#eee3cb';c.lineWidth=.004;c.beginPath();c.ellipse(x+d*.022,.458,.012,.014,0,0,Math.PI*2);c.stroke();
 }
 for(const player of [...p.players].sort((a,b)=>a.y-b.y))athlete(c,player,colors);
 oval(c,p.ball.x,p.ball.y,.015,.022,'#ee9d42');line(c,p.ball.x-.009,p.ball.y,p.ball.x+.009,p.ball.y,'#824021',.004);
 c.restore();
}
