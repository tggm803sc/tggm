export function parseReference(raw){
 let u;try{u=new URL(raw.trim());}catch{return null;}
 if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
 const yt=['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname);
 const id=u.hostname==='youtu.be'?/^\/([A-Za-z0-9_-]{11})\/?$/.exec(u.pathname)?.[1]:yt&&u.pathname==='/watch'?u.searchParams.get('v'):yt?/^\/(?:shorts|live)\/([A-Za-z0-9_-]{11})\/?$/.exec(u.pathname)?.[1]:null;
 if(!id||!/^[A-Za-z0-9_-]{11}$/.test(id))return null;
 const t=u.searchParams.get('t')||u.searchParams.get('start')||'0';
 const n=/^\d{1,7}s?$/.test(t)?Number.parseInt(t,10):0;
 return {id,start:n,url:'https://www.youtube.com/watch?v='+id+(n?'&t='+n+'s':'')};
}
export function mountReferences(doc){
 const root=doc.getElementById('studio-references');if(!root)return;
 const q=s=>root.querySelector(s),form=q('form'),input=q('input'),status=q('[role=status]'),video=q('[data-reference-player]'),link=q('[data-reference-link]'),stop=q('[data-reference-stop]'),copy=q('[data-reference-copy]');
 let chosen=null;
 function clear(){
  video.replaceChildren();link.hidden=true;link.removeAttribute('href');stop.hidden=true;copy.hidden=true;chosen=null;
 }
 function openReference(raw){
  const ref=parseReference(raw);
  if(!ref){status.textContent='Enter a valid HTTPS YouTube video link. Your playtest is unchanged.';return;}
  clear();chosen=ref;link.href=ref.url;link.hidden=false;
  const frame=doc.createElement('iframe');
  frame.title='YouTube reference';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allow='fullscreen; encrypted-media; picture-in-picture';frame.allowFullscreen=true;
  frame.style.cssText='display:block;width:100%;aspect-ratio:16/9;border:0;max-width:54rem;margin-top:1rem';
  frame.src='https://www.youtube-nocookie.com/embed/'+ref.id+(ref.start?'?start='+ref.start:'');video.append(frame);
  stop.hidden=false;copy.hidden=false;status.textContent='Reference opened. If YouTube blocks the embed, use Open on YouTube.';
 }
 form.addEventListener('submit',event=>{event.preventDefault();openReference(input.value);});
 root.querySelector('[data-reference-preset]')?.addEventListener('click',event=>{
  const url=event.currentTarget.dataset.referencePreset;
  if(parseReference(url)){input.value=url;openReference(url);}
 });
 stop.addEventListener('click',()=>{clear();status.textContent='Reference closed. Your playtest is unchanged.';});
 copy.addEventListener('click',async()=>{
  if(!chosen)return;
  try{await globalThis.navigator.clipboard.writeText(chosen.url);status.textContent='Link copied. Paste it in chat to share this reference.';}
  catch{input.value=chosen.url;input.focus();input.select();status.textContent='Copy the selected link to share this reference.';}
 });
}
if(typeof document!=='undefined')mountReferences(document);