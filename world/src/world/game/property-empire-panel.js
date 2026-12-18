function element(tag,text,cls) {
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}

function replace(node,...children) {
  node.textContent='';
  node.append(...children);
}
const cash = value => '$'+(Number(value)||0).toLocaleString('en-US');
const uses = Object.freeze({ home:'Primary home', rent:'Tenant occupied', vacant:'Vacant' });

function action(label,invoke,disabled=false) {
  const control=element('button',label,'w-phone-action');
  control.type='button';
  control.disabled=Boolean(disabled);
  control.addEventListener('click',()=>{if(!control.disabled)invoke();});
  return control;
}

/** Shared phone styling and the existing action router; no separate overlay. */
export function renderPropertyEmpirePanel({data,act}) {
  const view=data?.propertyEmpire;
  const section=element('section',null,'w-phone-section');
  section.setAttribute('aria-label','Real Estate Empire');
  section.append(element('h3','Real Estate Empire'),
    element('p','Buy and furnish a home or studio, make it your primary home, or earn rent every seven game days.','w-fineprint'));
  if(!view)return section;
  const status=element('p',null,'w-fineprint');
  status.setAttribute('role','status');
  section.append(element('p','Career cash '+cash(view.cash),'w-phone-sub'),status);
  const run=(kind,offer,fields={})=>{
    const result=act?.('propertyEmpire',{kind,...(offer?{id:offer.id}:{}),...fields});
    status.textContent=result?.line||result?.reason||'';
    return result;
  };
  const due=view.properties.reduce((sum,offer)=>sum+(offer.pending||0),0);
  if(due) section.append(action('Collect '+cash(due)+' weekly rent',()=>run('collect')));
  for(const offer of view.properties){
    const card=element('section',null,'w-phone-card');
    card.dataset.property=offer.id;
    card.append(element('h4',offer.name),element('p',offer.district,'w-fineprint'));
    const visit=offer.canVisit===true&&offer.mode!=='rent'&&view.canVisit!==false&&(!view.visitIds||view.visitIds.includes(offer.id));
    const inside=offer.inside===true||view.inside===offer.id;
    if(!offer.owned){
      card.append(element('p',cash(offer.price)+' purchase · '+cash(offer.weeklyRent)+' per week when leased','w-fineprint'));
      if(offer.locked)card.append(element('p','Collect your Apartment 2B keys first.','w-fineprint'));
      else {
        const quote=element('div');
        const review=()=>{
          replace(quote,element('p','Confirm purchase: '+cash(offer.price)+' in-game credits.', 'w-fineprint'),
            action('Confirm '+offer.name+' purchase · '+cash(offer.price),
              ()=>run('purchase',offer,{total:offer.price,confirm:true}),Number(view.cash)<offer.price),
            action('Cancel purchase',()=>replace(quote)));
        };
        card.append(action('Review purchase of '+offer.name,review),quote);
      }
    } else {
      card.append(element('p',uses[offer.mode]||'Owned'));
      card.append(element('p',cash(offer.weeklyRent)+' per week · '+cash(offer.lifetime)+' received', 'w-fineprint'));
      if(offer.mode==='rent'){
        card.append(element('p',(offer.pending?cash(offer.pending)+' available · ':'')+
          (offer.nextRentDay?'Next rent day '+offer.nextRentDay:'Tenant currently occupies the property.'),'w-fineprint'));
        card.append(action('End lease for '+offer.name,()=>run('vacate',offer)));
      } else {
        if(offer.mode!=='home')card.append(action('Set as primary home: '+offer.name,()=>run('occupy',offer)));
        const quote=element('div');
        card.append(action('Review lease for '+offer.name,()=>replace(quote,
          element('p','Rent starts after seven game days. Tenant occupancy pauses visits and Build / Buy.','w-fineprint'),
          action('Lease '+offer.name,()=>run('lease',offer)),
          action('Keep property available',()=>replace(quote)))),quote);
        if(offer.mode==='home')card.append(action('Make '+offer.name+' vacant',()=>run('vacate',offer)));
      }
    }
    if(inside&&offer.canBuild===true&&offer.mode!=='rent'){
      card.append(action('Open Build / Buy Pro at '+offer.name,()=>run('build',offer)));
    } else if(visit){
      card.append(action('Visit '+offer.name,()=>run('visit',offer)));
    }
    section.append(card);
  }
  return section;
}
