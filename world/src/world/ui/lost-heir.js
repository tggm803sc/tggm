import { h } from '../../ui/dom.js';
import { advanceLostHeir, LOST_HEIR_CHAPTERS, readLostHeir, writeLostHeir } from '../story/lost-heir.js';

const TITLE = 'The Lost Heir — A Princess’s Promise';
const sceneArt = {
  prophecy:`<path fill="#211f38" d="M0 0h1000v450H0z"/><circle fill="#ffe3af" cx="265" cy="117" r="55"/><path fill="#3a4266" d="m0 237 130-75 62 66 144-45 138 87H0Z"/><path fill="#1b2034" d="M0 260l140-70 109 72 128-52 121 94H0Z"/><path fill="#1c1526" d="M0 0h116v430H0zm398 0h602v299H398z"/><path fill="#b58e50" opacity=".43" d="m116 180 282 47 294 120-324 34z"/><path fill="#654243" d="M735 249q-72 33-123-4l32 102h154l28-88q-53 22-91-10"/><path fill="none" stroke="#ba8d63" stroke-width="6" d="M617 255q91 78 208 19m-190 51q68 67 158 24"/>`,
  silence:`<path fill="#222537" d="M0 0h1000v450H0z"/><path fill="#3a3140" d="m0 0 469 62 101 0L1000 0v450l-430-106H469L0 450z"/><path fill="#2c262f" d="m469 62 101 0v282H469z"/><path fill="#937455" d="M144 78h177v193H144z"/><path fill="#2d3b56" d="M152 87h161v175H152z"/><circle fill="#e2c991" cx="234" cy="141" r="22"/><path fill="#786774" d="M190 245q11-83 44-80 39 3 48 80"/><path fill="#a08062" d="M655 108h74v120h-74z"/><path fill="#2a2c45" d="M662 115h60v105h-60z"/><circle fill="#bd8d62" cx="692" cy="151" r="12"/><path fill="#ae8b6f" d="M672 213q8-54 20-51 13-2 23 51"/><path fill="#0b0f20" d="M735 346q6-88 36-125 40 11 59 125z"/><circle fill="#ae9879" cx="776" cy="203" r="23"/>`,
  letter:`<path fill="#161722" d="M0 0h1000v450H0z"/><path fill="#252742" d="M704 0h223v291H704z"/><path fill="#53607b" d="M719 0h193v285H719z"/><path fill="#18192c" opacity=".8" d="M773 285q1-113 39-136 42 17 46 136z"/><circle fill="#1e2037" cx="815" cy="134" r="20"/><path fill="#5d4142" d="m145 302 396-124 348 116-386 150z"/><path fill="#895f55" d="m158 306 333-106 349 101-338 113z"/><path fill="#e0ba82" d="m229 313 192-61 53 21-15 10 28 8-25 12 12 18-178 54z"/><path fill="#f0cf97" d="m438 247 145-33 106 44-157 53-43-11 20-15-20-8 13-12z"/><path stroke="#966f61" stroke-width="4" d="m284 330 111-34m-102 51 143-46m67-36 67-16m-58 27 108-25"/><circle fill="#ffc874" cx="207" cy="230" r="15"/><path fill="#af7359" d="M202 240h10v46h-10z"/>`,
  grief:`<path fill="#202334" d="M0 0h1000v450H0z"/><path fill="#2e4154" d="M102 201V80q0-59 49-80 51 21 51 80v121zm724 0V80q0-59 49-80 51 21 51 80v121z"/><path fill="#656f8a" opacity=".4" d="m103 199 98 3 147 138-146 25zm724-2 99 0-140 169-174-15z"/><path fill="#433241" d="M353 257h291l90 193H262z"/><path fill="#78625a" d="M402 259h190v23H402zm-41 26h268v26H361z"/><path fill="#664957" stroke="#a07a63" stroke-width="8" d="M445 261V108l54-24 54 24v153z"/><path fill="#18223a" d="M458 255q11-77 37-84 35 6 53 84Z"/><circle fill="#bb9576" cx="494" cy="156" r="22"/><path fill="#ab8c5d" d="m472 141 5-20 13 9 9-17 12 17 12-8-5 19z"/>`,
};

const artFor = id => `<svg width="1000" height="450" viewBox="0 0 1000 450" role="presentation" preserveAspectRatio="xMidYMid slice">${sceneArt[id]}<path fill="#0d1021" opacity=".48" d="M0 391q283-38 521 9t479-28v78H0z"/></svg>`;

export function mountLostHeir(root,{onBack,storage,backLabel='Back to Main Menu'}={}){
  const loaded=readLostHeir(storage);
  let state=loaded.state||null, playing=false, note=loaded.ok?'':loaded.reason, sceneText='', visited=null;
  const button=(content,onClick,primary=false)=>h('button',{type:'button',class:primary?'lh-primary':'',text:content,onclick:onClick});
  const set=(action,{focus=true,detail=''}={})=>{
    const result=advanceLostHeir(state,action);
    if(!result.ok){note=result.reason;render(focus);return;}
    state=result.state;
    playing=true;
    if(action.kind==='inspect')visited=action.id;
    else {visited=null;sceneText='';}
    if(detail)sceneText=detail;
    const saved=writeLostHeir(state,storage);
    note=saved.ok?'Bonus checkpoint saved.':saved.reason;
    render(focus);
  };
  const resume=()=>{
    playing=true;visited=null;sceneText='';
    render(true);
  };
  function render(focus){
    const nav=h('header',{class:'lh-head'},
      h('span',{class:'lh-kicker',text:'TGG World · Standalone Bonus Episode'}),
      button(backLabel,onBack));
    const heading=h('h1',{id:'lh-heading',tabIndex:-1,text:TITLE});
    const shell=h('main',{class:playing?'lh-screen lh-playing':'lh-screen','aria-labelledby':'lh-heading'},nav,heading);
    if(!playing)shell.append(h('p',{class:'lh-description',text:'A four-chapter provisional story from the Story Bible. This episode uses its own checkpoint and does not change your career.'}));
    const status=h('p',{class:'lh-status',role:'status',text:note});
    if(!playing){
      const lead=h('section',{class:'lh-entry','aria-label':'Bonus Episode'});
      lead.append(h('div',{class:'lh-picture','aria-hidden':'true',html:artFor('prophecy')}));
      if(state){
        lead.append(h('p',{text:state.complete?'Chapters 1–4 complete.':'Saved checkpoint · Chapter '+(state.index+1)+' — '+LOST_HEIR_CHAPTERS[state.index].title}),
          button(state.complete?'Review Episode':'Continue Bonus Episode',resume,true));
      }else lead.append(button('Start Bonus Episode',()=>set({kind:'start'}),true));
      shell.append(lead);
    }else if(state.complete){
      shell.append(h('section',{class:'lh-story','aria-label':'Episode complete'},
        h('h2',{text:'Chapters 1–4 complete'}),
        h('p',{text:'You have reached the end of this bonus episode. The mystery remains open.'}),
        h('ol',{},...LOST_HEIR_CHAPTERS.map((chapter,i)=>{
          const choice=chapter.choices.find(option=>option.id===state.steps[i].choice);
          return h('li',{},h('strong',{text:chapter.title+': '}),choice?.outcome||'');
        })),
        button(backLabel === 'Back to Main Menu' ? 'Return to Main Menu' : backLabel,onBack,true)));
    }else{
      const chapter=LOST_HEIR_CHAPTERS[state.index], step=state.steps[state.index];
      shell.append(h('section',{class:'lh-story','aria-labelledby':'lh-chapter'},
        h('p',{class:'lh-kicker',text:'Chapter '+(state.index+1)+' / '+LOST_HEIR_CHAPTERS.length+' · '+chapter.location}),
        h('h2',{id:'lh-chapter',tabIndex:-1,text:chapter.title}),h('p',{text:chapter.intro})));
      const stage=h('section',{class:'lh-stage','aria-label':chapter.location});
      stage.append(h('div',{class:'lh-picture','aria-hidden':'true',html:artFor(chapter.id)}));
      for(const clue of chapter.clues){
        const inspect=button(clue.label,()=>set({kind:'inspect',id:clue.id},{focus:false,detail:clue.text}));
        inspect.className='lh-hotspot'; inspect.dataset.clue=clue.id;
        inspect.style.setProperty('--lh-x',clue.x+'%');inspect.style.setProperty('--lh-y',clue.y+'%');
        inspect.setAttribute('aria-pressed',String(step.clues.includes(clue.id)));
        stage.append(inspect);
      }
      if(visited){
        const spot=chapter.clues.find(clue=>clue.id===visited);
        const token=h('span',{class:'lh-token','aria-hidden':'true'});
        token.style.setProperty('--lh-x',spot.x+'%');token.style.setProperty('--lh-y',spot.y+'%');
        stage.append(token);
      }
      shell.append(stage);
      const choice=chapter.choices.find(option=>option.id===step.choice);
      const details=h('section',{class:'lh-story','aria-label':'Scene details'});
      details.append(h('p',{class:'lh-detail','aria-live':'polite',text:
        sceneText||(step.clues.length?'Clues examined: '+step.clues.length+' / '+chapter.clues.length+'.':'Choose a marked place to investigate.')}));
      if(choice){
        details.append(h('p',{class:'lh-outcome',text:choice.outcome}),button(
          state.index===LOST_HEIR_CHAPTERS.length-1?'Finish Bonus Episode':'Next Chapter',
          ()=>set({kind:'next'}),true));
      }else if(step.clues.length===chapter.clues.length){
        details.append(h('h3',{text:chapter.prompt}),h('div',{class:'lh-choices'},
          ...chapter.choices.map(option=>button(option.label,()=>set({kind:'choose',id:option.id}),true))));
      }
      shell.append(details);
    }
    shell.append(status);
    shell.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();onBack?.();}
    });
    root.replaceChildren(shell);
    if(focus)(shell.querySelector('#lh-chapter')||heading).focus();
    else if(visited)shell.querySelector('[data-clue="'+visited+'"]')?.focus();
  }
  render(true);
  return {get state(){return state;}};
}
