/** Original TGG fictional newsroom art. No media, microphone, speech or network access.
 * Uses the existing TV CanvasTexture, 12fps clock and resolution, no additional render loop.
 */
export function newsPresenterPose(frame,dialogue=''){
 const tick=Number.isFinite(frame)?Math.max(0,Math.floor(frame)):0;
 const letters=String(dialogue).toLowerCase().slice(0,180);
 const cue=letters.length?letters[Math.floor(tick/3)%letters.length]:' ';
 // Illustrated motion only. This is deliberately NOT speech timing or lip sync.
 const mouth=tick%12<2||!/^[a-z]$/.test(cue)?0:/[aeiou]/.test(cue)?1:.38;
 return {mouth,blink:tick%53===33||tick%53===34,nod:.011*Math.sin(tick*.30),shift:.008*Math.sin(tick*.17)};
}
function oval(ctx,x,y,rx,ry,color){
 ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);ctx.fill();
}
function poly(ctx,points,color){
 ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(...points[0]);
 for(const point of points.slice(1))ctx.lineTo(...point);
 ctx.closePath();ctx.fill();
}
/** Draw only the original news station's art area; the existing shared station header/clock stays intact. */
export function paintNewsPresenter(ctx,w,h,frame,program){
 const p=newsPresenterPose(frame,program.dialogue);
 ctx.save();
 // Coordinates are local to the actual texture, not device pixels.
 ctx.scale(w,h);
 ctx.fillStyle='#16394e';ctx.fillRect(.04,.20,.92,.46);
 const studio=ctx.createLinearGradient(.04,.20,.96,.64);
 studio.addColorStop(0,'#25465c');studio.addColorStop(.55,'#152f42');studio.addColorStop(1,'#356675');
 ctx.fillStyle=studio;ctx.fillRect(.04,.20,.92,.46);
 ctx.fillStyle='#49788a';ctx.fillRect(.058,.23,.008,.36);ctx.fillRect(.94,.23,.008,.36);
 for(let i=0;i<6;i++){
  ctx.fillStyle=i%2?'#2b526b':'#204359';ctx.fillRect(.085+i*.074,.25,.059,.13);
  ctx.fillStyle='#91a8ae';ctx.fillRect(.09+i*.074,.36,.047,.008);
 }
 ctx.fillStyle='#112a3a';ctx.fillRect(.08,.39,.42,.20);
 ctx.fillStyle='#deb26c';ctx.fillRect(.08,.39,.42,.012);
 ctx.restore();
 ctx.save();ctx.fillStyle='#e3d5ba';ctx.font='bold '+Math.round(w*.058)+'px sans-serif';ctx.fillText('LOCAL',w*.105,h*.465,w*.34);
 ctx.fillStyle='#a8c9d2';ctx.font='bold '+Math.round(w*.048)+'px sans-serif';ctx.fillText('BULLETIN',w*.105,h*.538,w*.34);ctx.restore();
 ctx.save();ctx.scale(w,h);

 // A single original illustrated anchor, with layered anatomy, hair, jacket and warm studio light.
 ctx.translate(.73+p.shift,.342+p.nod);
 oval(ctx,0,.45*.27,.134,.19,'#101c2d');
 poly(ctx,[[-.12,.26],[-.103,.115],[-.050,.086],[.052,.086],[.107,.118],[.13,.26]],'#1f3046');
 poly(ctx,[[-.046,.087],[.046,.087],[.045,.160],[0,.208],[-.045,.16]],'#e6e0d3');
 poly(ctx,[[-.101,.11],[-.043,.085],[-.008,.203],[-.055,.17]],'#38506a');
 poly(ctx,[[.101,.11],[.043,.085],[.008,.203],[.055,.17]],'#38506a');
 poly(ctx,[[-.014,.143],[.014,.143],[.021,.208],[0,.224],[-.021,.208]],'#b07a46');
 ctx.fillStyle='#8c5139';ctx.fillRect(-.025,.060,.050,.070);
 oval(ctx,-.059,.002,.015,.024,'#ad7455');oval(ctx,.059,.002,.015,.024,'#8e563e');
 oval(ctx,0,-.018,.067,.110,'#ae7555');
 oval(ctx,.005,-.013,.053,.098,'#cb9871');
 oval(ctx,-.025,-.044,.034,.065,'#d7a57c');
 // Natural short textured hair silhouette and edge detail (illustrated, no borrowed likeness).
 oval(ctx,0,-.091,.068,.050,'#252425');
 poly(ctx,[[-.066,-.091],[-.064,-.023],[-.052,-.038],[-.043,-.078],[.041,-.082],[.058,-.039],[.067,-.073]],'#2f292a');
 for(let i=0;i<7;i++)oval(ctx,-.049+i*.016,-.111+Math.sin(i*2)*.008,.013,.012,i%2?'#413433':'#302a29');
 ctx.fillStyle='#674131';ctx.fillRect(-.045,-.030,.030,.010);ctx.fillRect(.016,-.030,.030,.010);
 for(const x of [-.029,.029]){
  oval(ctx,x,-.005,.012,p.blink?.002:.010,'#f4e7d3');
  if(!p.blink)oval(ctx,x+.002,-.005,.005,.008,'#302b2a');
 }
 poly(ctx,[[.006,-.005],[-.008,.030],[.015,.033]],'#9b6045');
 oval(ctx,0,.054,.026,.009+.017*p.mouth,'#713e3e');
 if(p.mouth>.5){ctx.fillStyle='#f1d6be';ctx.fillRect(-.014,.045,.028,.009);}
 oval(ctx,0,.078,.023,.006,'#b67e60');
 ctx.restore();
 // A foreground desk with an original amber newsroom stripe.
 ctx.save();ctx.scale(w,h);
 ctx.fillStyle='#102534';ctx.fillRect(.08,.565,.84,.086);
 ctx.fillStyle='#c49b5b';ctx.fillRect(.08,.565,.84,.012);
 ctx.fillStyle='#66828b';ctx.fillRect(.11,.602,.23,.010);
 ctx.restore();
}
