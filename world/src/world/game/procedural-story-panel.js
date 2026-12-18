function el(tag,value,className) {
  const node=document.createElement(tag);
  if(value!=null)node.textContent=value;
  if(className)node.className=className;
  return node;
}
const button=(label,click)=>{
  const node=el('button',label,'w-phone-action');
  node.type='button';node.addEventListener('click',click);return node;
};
export function renderProceduralStoryPanel({view,act}) {
  const wrap=el('section',null,'w-phone-section');
  wrap.setAttribute('aria-label','City Calls');
  wrap.append(el('h3','City Calls'),el('p','Optional work after a story chapter. No real calls or charges.','w-fineprint'));
  if(!view?.chapter){
    wrap.append(el('p','Finish an authored story chapter to open the board.','w-phone-sub'));
    return wrap;
  }
  if(view.offerLocalScope&&!view.active){
    const board=el('div',null,'w-phone-actions');
    board.setAttribute('role','group');
    board.setAttribute('aria-label','City Calls area');
    for(const [scope,label] of [['all','All City Calls'],['chester','Chester City Calls']]){
      const control=button(label,()=>act('cityCall',{kind:'scope',scope}));
      control.setAttribute('aria-pressed',String(view.scope===scope));
      board.append(control);
    }
    wrap.append(board);
  }
  const note=el('p',view.previous||null,'w-fineprint');note.setAttribute('role','status');
  const job=view.active||view.offer;
  const actions=(kind,id)=>{
    const out=act('cityCall',{kind,id});
    note.textContent=out?.reason||out?.line||'';
  };
  if(job){
    const card=el('section',null,'w-phone-card');
    card.dataset.cityCallId=job.id;
    card.append(el('h4',job.title),el('p',job.caller+' · '+(view.active?'Active':'Incoming offer'),'w-phone-sub'),
      el('p',job.goal,'w-fineprint'),
      el('p','+$'+job.pay+' game credits'+(job.min?' · Score '+job.min+' or higher':''),'w-phone-sub'));
    if(view.active||view.briefed)card.append(el('p',job.twist,'w-fineprint'));
    if(view.active){
      card.append(el('p','Available through city day '+(job.expiresDay-1)+'.','w-fineprint'),
        button('Route to City Call',()=>actions('route',job.id)),button('Drop City Call',()=>actions('abandon',job.id)));
    }else{
      card.append(button('Hear fictional briefing',()=>actions('brief',job.id)),button('Accept City Call',()=>actions('accept',job.id)));
    }
    wrap.append(card);
  } else wrap.append(el('p','Next call window begins city day '+view.nextOfferDay+'.','w-phone-sub'));
  wrap.append(note);
  for(const past of view.history.slice(0,5))wrap.append(el('p','Day '+past.day+' · '+past.title+' · '+past.status+
    (past.pay?' · +$'+past.pay:''),'w-fineprint'));
  return wrap;
}
