import { h } from '../../ui/dom.js';

const status = {
  available: 'Open now', closed: 'Closed now', done: 'Tried today',
  locked: 'Locked', complete: 'Complete', planned: 'Planned',
};

export function renderCareerHub({ hub, act, nav }) {
  const root = h('section', { class:'w-phone-section w-career-hub', 'aria-label':'Career Hub' },
    h('h3', { text:'Career Hub' }),
    h('p', { class:'w-phone-sub', text:'Choose a primary career for career credit. Each career keeps its own progress when you switch; money, contacts, properties and story progress stay with this save.' }),
    hub?.switchReason ? h('p', { class:'w-career-blocked', role:'status', text:hub.switchReason }) : null,
  );

  for(const row of hub?.rows || []) {
    const panel = h('details', { class:'w-career-card w-career-hub-path', open:row.primary },
      h('summary', { class:'w-career-head' },
        h('strong', { text:row.label }),
        h('em', { text:row.primary ? 'Primary' : row.started ? 'Saved' : 'Not started' }),
      ),
      h('p', { class:'w-phone-sub', text:`${row.rank} · ${row.xp} career XP · ${row.completedGigs}/${row.availableGigs} playable gigs` }),
      h('p', { class:'w-phone-sub', text:row.objective }),
      row.lastOutcome ? h('p', { class:'w-phone-sub', text:row.lastOutcome }) : null,
    );
    if(!row.primary) {
      panel.appendChild(h('button', { class:'w-btn primary', type:'button',
        text:`Set ${row.label} as primary`, disabled:!!hub.switchReason,
        onclick:()=>act('switchCareer',{careerId:row.id}),
      }));
    }
    const gigs = h('ul', { class:'w-career-hub-gigs' });
    for(const gig of row.gigs) {
      gigs.appendChild(h('li', { class:`w-loop-gig ${gig.status}` },
        h('span', {},
          h('strong', { text:gig.title }),
          h('span', { class:'w-phone-sub', text:[gig.venue,status[gig.status]].filter(Boolean).join(' · ') }),
          !['available','complete'].includes(gig.status) && gig.reason
            ? h('span', {class:'w-phone-sub',text:gig.reason}) : null,
        ),
        gig.route ? h('button', {
          class:'w-btn',type:'button',text:`Route to ${gig.venue}`,
          disabled:!!hub.switchReason,
          title:!row.primary ? 'Visit the venue; set this career as primary before working for its career credit.' : gig.work,
          onclick:()=>nav(gig.route),
        }) : null,
      ));
    }
    if(!row.primary) panel.appendChild(h('p',{class:'w-phone-sub',text:'You can visit shared venues now. Set this path as primary before attempting its career gigs.'}));
    panel.appendChild(gigs);
    root.appendChild(panel);
  }
  return root;
}
