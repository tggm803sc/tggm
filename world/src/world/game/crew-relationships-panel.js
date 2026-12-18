/** The existing Contacts app owns the panel; no new phone tab or shortcut. */
export function renderCrewRelationships(rows,h,{act}={}){
  if(!rows?.length)return null;
  const panel=h('section',{class:'w-crew-relationships','aria-label':'Crew Loyalty'},
    act?h('button',{class:'w-btn',type:'button',text:'Back to Contacts',onclick:()=>act('closeContact')}):null,
    h('h3',{text:'Crew Loyalty'}),
    h('p',{class:'w-phone-sub',text:'Earned through real conversations, completed story work, and finished races. Separate from bookings and prices.'}),
  );
  for(const row of rows){
    const meter=h('meter',{class:'w-crew-meter',value:row.score,min:0,max:row.total,
      'aria-label':row.name+' loyalty'},row.score+'/'+row.total);
    const card=h('article',{class:'w-rel-card w-crew-contact'},
      h('div',{class:'w-rel-head'},
        h('span',{},h('strong',{text:row.name}),h('em',{text:row.score+'/'+row.total})),
        h('span',{class:'w-phone-sub',text:row.role}),
      ),
      meter,
      h('strong',{class:'w-phone-sub',text:row.standing}),
      h('p',{class:'w-phone-sub',text:row.how}),
      row.hostTrust!==null?h('p',{class:'w-phone-sub',text:'Separate studio booking trust: '+row.hostTrust}):null,
      row.existing?h('p',{class:'w-phone-sub',text:row.existing}):null,
      row.planned?h('p',{class:'w-phone-sub',text:row.planned}):null,
      row.nextFavor?h('p',{class:'w-phone-sub',text:row.nextFavor.label+' · '+row.nextFavor.left+' more loyalty'}):null,
      row.favor?h('details',{class:'w-crew-note'},h('summary',{text:row.favor.label}),h('p',{text:row.favor.text})):null,
    );
    panel.appendChild(card);
  }
  return panel;
}
