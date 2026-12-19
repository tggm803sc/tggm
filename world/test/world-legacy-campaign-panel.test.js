import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { legacyCampaignView } from '../src/world/story/legacy-campaign.js';
import { renderLegacyCampaignPanel } from '../src/world/game/legacy-campaign-panel.js';

const showTracker = tracker => {
  tracker.open = true;
  tracker.dispatchEvent({type:'toggle'});
};
const keyed = (tracker, attr) => tracker.querySelectorAll('li').filter(li=>li.getAttribute(attr)!==null);
const buttons = tracker => tracker.querySelectorAll('button');

test('native collapsed tracker mounts the canonical 13 chapters and 20 cast rows only once', () => {
  const dom=installDom();
  try {
    const tracker=renderLegacyCampaignPanel({ view:legacyCampaignView(null), act:()=>assert.fail('Browsing is read-only') });
    assert.equal(tracker.querySelector('summary').textContent,'Campaign & cast tracker');
    assert.equal(keyed(tracker,'data-campaign-chapter').length,0);
    showTracker(tracker);
    showTracker(tracker);
    assert.equal(keyed(tracker,'data-campaign-chapter').length,13);
    assert.equal(keyed(tracker,'data-campaign-character').length,20);
    const [chapter,cast]=buttons(tracker);
    assert.equal(chapter.getAttribute('aria-pressed'),'true');
    cast.click();
    assert.equal(cast.getAttribute('aria-pressed'),'true');
    assert.equal(chapter.getAttribute('aria-pressed'),'false');
    const [chapterPane,castPane]=tracker.querySelectorAll('section');
    assert.equal(chapterPane.hidden,true);
    assert.equal(castPane.hidden,false);
    chapter.click();
    assert.equal(chapterPane.hidden,false);
    assert.equal(castPane.hidden,true);
    assert.match(tracker.textContent,/does not certify a full character arc/);
  }finally{dom.restore();}
});

test('tracker only sends the existing Continue Story action, never when active or locked',()=>{
  const dom=installDom();
  try {
    const calls=[];
    const save={progress:{missionsCompleted:['m4-33-pier-twelve']},world:{story:{flags:{'signature-own':true}}}};
    const view=legacyCampaignView(save);
    const tracker=renderLegacyCampaignPanel({view,act:(...args)=>calls.push(args)});
    showTracker(tracker);
    const next=buttons(tracker).find(b=>b.textContent==='Track next story · Block Walk');
    assert(next);
    next.click();
    assert.deepEqual(calls,[['continueStory']]);
    const busy=renderLegacyCampaignPanel({view,active:true,act:()=>assert.fail('Do not replace an active mission')});
    showTracker(busy);
    assert(buttons(busy).every(b=>!b.textContent.startsWith('Track next story')));
    assert.equal(renderLegacyCampaignPanel({view:null}),null);
  }finally{dom.restore();}
});
