const $=id=>document.getElementById(id);
const status=$('status'), bar=$('progress'), result=$('result');
const button=$('generate').querySelector('button');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function request(path,options) {
  const res=await fetch(path,{...options,signal:AbortSignal.timeout(12000)});
  const data=await res.json();
  if(!res.ok||!data.ok)throw new Error(data.error||'Local generator request failed.');
  return data.job;
}

$('generate').addEventListener('submit',async event=>{
  event.preventDefault();
  result.hidden=true;
  bar.hidden=false;
  bar.value=0;
  button.disabled=true;
  try{
    let job=await request('/live-generator/jobs',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({project_id:$('project').value.trim(),brief:$('brief').value})});
    if(!/^tgg-hf-[0-9]+-[a-f0-9]+$/.test(job.id))throw new Error('Invalid local job ID.');
    const endpoint='/live-generator/jobs/'+job.id;
    const deadline=Date.now()+90000;
    while(job.status==='queued'||job.status==='running'){
      bar.value=job.progress;
      status.textContent=job.status==='queued'?'Queued · waiting for the local worker':'Generating the board and saving to TGG Projects…';
      if(Date.now()>=deadline)throw new Error('Job '+job.id+' is still pending. Check that the local worker and TGG Projects are running.');
      await sleep(300);
      job=await request(endpoint);
    }
    if(job.status!=='completed'||!job.assetId)throw new Error(job.error||'No saved result to review.');
    bar.value=100;
    status.textContent='Saved to TGG Projects: '+job.assetId+' · Pending review · Not published';
    $('board').src=endpoint+'/board.svg';
    $('download').href=$('board').src;
    result.hidden=false;
  }catch(error){
    status.textContent=error.message;
  }finally{
    button.disabled=false;
  }
});
