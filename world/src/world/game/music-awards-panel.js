import { AWARDS_CUES, AWARDS_YEAR_DAYS, PLAQUE_TIERS } from '../music-awards.js';

function el(tag,text,className) {
  const node=document.createElement(tag);
  if(text!=null) node.textContent=text;
  if(className) node.className=className;
  return node;
}
function section(name) {
  const card=el('section',null,'w-phone-card');
  card.setAttribute('aria-label',name);
  card.append(el('h4',name));
  return card;
}
function button(label,onClick) {
  const node=el('button',label,'w-phone-action');
  node.type='button';
  node.addEventListener('click',onClick);
  return node;
}
const fmt=n=>n.toLocaleString('en-US');

export function renderMusicAwards({view,act,nav}) {
  const root=el('section',null,'w-phone-section');
  root.dataset.musicAwards='';
  root.append(el('h3','TGG Top 40'));
  if(!view)return root;
  const ceremony=section('Carolina Music Awards');
  const status=el('p',null,'w-fineprint');
  status.setAttribute('role','status');
  const action=(kind,payload)=> {
    const out=act('musicAwards',{kind,...payload});
    status.textContent=out?.line||out?.reason||'';
  };
  ceremony.append(el('p','City year '+view.year+' · Day '+view.dayInYear+' of '+AWARDS_YEAR_DAYS,'w-phone-sub'),
    el('p','Annual ceremony at The Crown in Charlotte, during the final three city days. Earn Gold and chart a released master to enter.','w-fineprint'));
  if(view.done) {
    ceremony.append(el('strong',view.receipt?.score>=2?'Record of the Year winner':'Nomination recorded'));
    if(view.receipt)ceremony.append(el('p',view.receipt.title+' · '+view.receipt.score+' / '+AWARDS_CUES.length+' cues'));
  } else if(!view.atVenue) {
    ceremony.append(el('p',view.eligible?'Nominated: '+view.nominee.title:view.windowOpen?'Not qualified this year yet.':'The stage opens at the end of the city year.'),
      button('Route to The Crown',()=>nav('venue:the-crown')));
  } else if(view.active) {
    const step=view.active.step, cue=AWARDS_CUES[step];
    ceremony.append(el('p','On stage · '+view.active.title+' · Cue '+(step+1)+' of '+AWARDS_CUES.length),el('p',cue.question));
    cue.options.forEach((label,choice)=>ceremony.append(button(label,()=>action('cue',{step,choice}))));
  } else if(view.eligible) {
    ceremony.append(el('p','Nominated: '+view.nominee.title),button('Walk on stage',()=>action('start')));
  } else {
    ceremony.append(el('p',view.windowOpen?'No eligible master in the Top 40.':'The stage opens at the end of the city year.'));
  }
  for(const row of view.history.filter(item=>item.year!==view.year).slice(-3).reverse()) {
    ceremony.append(el('p','Year '+row.year+' · '+row.title+' · '+(row.score>=2?'Winner':'Nominee'),'w-fineprint'));
  }
  ceremony.append(status);
  const plaques=section('Career plaques');
  const earned=new Set(view.plaques.map(row=>row.id));
  for(const tier of PLAQUE_TIERS) {
    plaques.append(el('p',tier.label+' · '+fmt(tier.streams)+' lifetime in-game streams'+(earned.has(tier.id)?' · Earned':''),'w-phone-sub'));
  }
  plaques.append(el('p','Earned plaques display at Studio 808 and your Uptown Penthouse.','w-fineprint'));
  const chart=section('Rolling seven-day chart');
  chart.append(el('p','City days '+view.chart.start+'–'+view.chart.day+' · Settled in-game streams and fictional competitors. Not a real-world chart.','w-fineprint'));
  const list=el('ol');
  for(const row of view.chart.rows) {
    const entry=el('li',row.title+' · '+row.artist+' · '+fmt(row.streams)+' streams'+(row.owned?' · Your release':''),'w-phone-sub');
    entry.dataset.musicRank=String(row.rank);
    list.append(entry);
  }
  chart.append(list);
  const charted=new Set(view.chart.rows.filter(row=>row.owned).map(row=>row.id));
  for(const row of view.chart.player.filter(row=>!charted.has(row.id))) {
    chart.append(el('p',row.title+' · Outside Top 40 · '+fmt(row.streams)+' streams','w-fineprint'));
  }
  root.append(ceremony,plaques,chart);
  return root;
}
