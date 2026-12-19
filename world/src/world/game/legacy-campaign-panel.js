import { append, h } from '../../ui/dom.js';

const missionStatus = {
  next: 'Next story mission', available: 'Available in mission history',
  locked: 'Locked', complete: 'Completed in this career',
  active: 'In progress', 'not-playable': 'No native mission available',
};

function renderMission(row) {
  return h('li', { class:'w-mission-row', 'data-campaign-mission':row.id },
    h('span', {}, h('strong',{text:row.title}), h('span',{class:'w-phone-sub',text:row.reason || row.logline})),
    h('em',{text:missionStatus[row.state]}));
}

function renderChapter(chapter) {
  return h('li', {'data-campaign-chapter':chapter.id},
    h('h4',{text:chapter.number+' · '+chapter.title}),
    h('p',{class:'w-phone-sub',text:chapter.arc}),
    h('ul',{class:'w-phone-list'},chapter.missions.map(renderMission)));
}

function renderCharacter(character) {
  return h('li',{'data-campaign-character':character.id},
    h('h4',{text:character.name}),
    h('p',{class:'w-phone-sub',text:character.role}),
    h('p',{text:character.arc}),
    character.authoredRooms.length ? h('p',{class:'w-phone-sub',
      text:'Authored appearances · '+character.authoredRooms.map(room=>room.title).join(', ')}) : null,
    character.missionGiverCredits.length ? h('p',{class:'w-phone-sub',
      text:'Mission-giver credits · '+character.missionGiverCredits
        .map(row=>row.title+(row.state==='complete'?' (completed)':'')).join(', ')}) : null);
}

export function renderLegacyCampaignPanel({ view, active = false, act }) {
  if (!view) return null;
  const tracker = h('details',{class:'w-phone-card','data-campaign-tracker':''},
    h('summary',{text:'Campaign & cast tracker'}));
  let mounted = false;
  tracker.addEventListener('toggle', () => {
    if (!tracker.open || mounted) return;
    mounted = true;
    const chapters = [...view.legacyChapters, ...view.act4Installments];
    const next = chapters.flatMap(row=>row.missions).find(row=>row.id===view.nextMissionId);
    const main = h('section',{'aria-label':'Campaign chapters'},
      h('h4',{text:'Main numbered chapters'}),
      h('ol',{class:'w-phone-list'},view.legacyChapters.map(renderChapter)),
      h('h4',{text:'Act 4 · Five installments'}),
      h('p',{class:'w-phone-sub',text:'The Offer leads into Street Level. Artist and Producer branches are shown separately.'}),
      h('ol',{class:'w-phone-list'},view.act4Installments.map(renderChapter)));
    const cast = h('section',{'aria-label':'Character arcs'},
      h('h4',{text:'The twenty canonical character arcs'}),
      h('p',{class:'w-phone-sub',text:'These are authored story trajectories. Appearing in a venue or completing a mission does not certify a full character arc.'}),
      h('ul',{class:'w-phone-list'},view.characterArcs.map(renderCharacter)));
    cast.hidden = true;
    const select = showCast => {
      main.hidden = showCast;
      cast.hidden = !showCast;
      chaptersButton.setAttribute('aria-pressed',String(!showCast));
      castButton.setAttribute('aria-pressed',String(showCast));
    };
    const chaptersButton = h('button',{class:'w-btn',type:'button','aria-pressed':'true',
      text:'Campaign chapters',onclick:()=>select(false)});
    const castButton = h('button',{class:'w-btn',type:'button','aria-pressed':'false',
      text:'Character arcs · '+view.characterArcs.length,onclick:()=>select(true)});
    append(tracker, [
      h('p',{class:'w-phone-sub',text:'An index of the native story. Mission gates, travel and save receipts stay with the existing mission system.'}),
      !active && next?.state==='next' ? h('button',{class:'w-btn primary',type:'button',
        text:'Track next story · '+next.title,onclick:()=>act('continueStory')}) : null,
      h('div',{class:'w-job-actions',role:'group','aria-label':'Campaign tracker views'},chaptersButton,castButton),
      main,cast]);
  });
  return tracker;
}
