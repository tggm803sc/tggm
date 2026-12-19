const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
const when=ms=>new Date(ms).toLocaleTimeString();
const short=sha=>sha.slice(0,8);
const tabs=[...document.querySelectorAll('[role="tab"]')];
function choose(index,focus=false){
  tabs.forEach((tab,i)=>{
    tab.setAttribute('aria-selected',i===index?'true':'false');
    tab.tabIndex=i===index?0:-1;
    $(tab.getAttribute('aria-controls')).hidden=i!==index;
  });
  if(focus)tabs[index].focus();
}
tabs.forEach((tab,index)=>{
  tab.addEventListener('click',()=>choose(index));
  tab.addEventListener('keydown',event=>{
    const n=tabs.length;
    const next=event.key==='ArrowRight'?(index+1)%n:event.key==='ArrowLeft'?(index+n-1)%n:
      event.key==='Home'?0:event.key==='End'?n-1:null;
    if(next!==null){event.preventDefault();choose(next,true);}
  });
});
const groups={
  'game-checks':['chester-route','gate-9-audio','graphics'],
  'chester-checks':['second-spin','annex','motors','court','walnut'],
  'qa-checks':['pr-1133','pr-1150','device-matrix'],
  'auto-checks':['superstar'],
};
const qaIds=new Set([...groups['chester-checks'],...groups['qa-checks']]);
const labels={'ready':'Ready','walking-out':'Walking out','approaching-car':'Approaching starter car','seated':'Driver seat reached','manual':'Manual control','blocked':'Blocked by game state'};
function render(data){
  const {gpu,superstar,tasks}=data;
  $('connection').textContent='Local status refreshed at '+when(data.now);
  $('lane').textContent={held:'GPU reserved',unclaimed:'No cooperating runner',unknown:'GPU unverified'}[gpu.state];
  $('gpu-detail').textContent=gpu.state==='held'?gpu.owner+(gpu.build?' · '+short(gpu.build):' · local model')+' · since '+when(gpu.startedAt):
    gpu.state==='unclaimed'?'The cooperative lock is not currently held.':'GPU lock cannot be verified. Do not start another lane.';
  $('superstar').textContent=superstar.state==='observed'?(superstar.active?'Live · Active':'Live · Inactive'):
    superstar.state==='stale'?'Stale observation':'Unavailable';
  $('superstar-detail').textContent=superstar.state==='observed'?labels[superstar.stage]+' · '+short(superstar.build)+' · '+when(superstar.at):
    'No current exact-build observation from an owned disposable Superstar lane.';
  const qa=tasks.filter(x=>qaIds.has(x.id));
  $('passed').textContent=String(qa.filter(x=>x.state==='passed').length);
  $('failed').textContent=String(qa.filter(x=>x.state==='failed').length);
  $('remaining').textContent=String(qa.filter(x=>!['passed','failed'].includes(x.state)).length);
  for(const [target,ids] of Object.entries(groups)){
    $(target).replaceChildren(...tasks.filter(task=>ids.includes(task.id)).map(task=>{
    const row=el('div','','row'),body=el('div',''),meta=el('small',task.description);
    if(task.build){meta.textContent+=' · '+short(task.build)+' · '+when(task.at);meta.title=task.build;}
    body.append(el('b',task.title),meta);row.append(body,el('span',task.state,task.state));return row;
    }));
  }
}
async function poll(){
  try{
    const res=await fetch('/api/state',{cache:'no-store',signal:AbortSignal.timeout(2500)});
    if(!res.ok)throw Error('Unavailable');render(await res.json());
  }catch{
    $('connection').textContent='Local status unavailable. Earlier receipts are not current.';
    $('lane').textContent='GPU unverified';
    $('gpu-detail').textContent='GPU lock cannot be verified.';
    $('superstar').textContent='Unavailable';
    $('superstar-detail').textContent='No current disposable browser observation.';
  }finally{setTimeout(poll,3000);}
}
poll();
