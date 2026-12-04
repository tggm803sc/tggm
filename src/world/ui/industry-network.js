/**
 * TGG World — Industry Network.
 * Player-facing representation exchange. Kept separate from Agency HQ, which
 * remains the AI production workforce used to build TGG content.
 */
import './industry-network.css';
import { h } from '../../ui/dom.js';
import { INDUSTRY_AGENCIES, INDUSTRY_AGENTS, representationSummary } from '../representation.js';

const money = (value) => `$${Math.max(0, Math.round(Number(value) || 0)).toLocaleString('en-US')}`;

export function mountIndustryNetwork(root, save, { onAction = () => {}, onBack = () => {} } = {}) {
  const summary = representationSummary(save, { day: save?.world?.day ?? 1 });
  const active = summary.contract?.status === 'active' ? summary.contract : null;
  const screen = h('div', { class: 'w-industry-screen' });
  const header = h('header', { class: 'w-industry-header' },
    h('button', { class: 'w-btn ghost', type: 'button', text: '← Back to TGG World', onclick: onBack }),
    h('div', { class: 'w-industry-brand' },
      h('span', { class: 'w-kicker', text: 'TGG WORLD · CAREER NETWORK' }),
      h('h1', { text: 'Industry Network' }),
      h('p', { text: 'Meet representation teams, compare written terms and build a career on your own terms.' }),
    ),
    h('span', { class: 'w-industry-wallet', text: money(save?.profile?.cash) }),
  );

  const stats = h('div', { class: 'w-industry-stats' },
    h('article', {}, h('span', { text: 'AGENCIES' }), h('strong', { text: String(INDUSTRY_AGENCIES.length) })),
    h('article', {}, h('span', { text: 'REPRESENTATIVES' }), h('strong', { text: String(INDUSTRY_AGENTS.length) })),
    h('article', {}, h('span', { text: 'YOUR CAREER' }), h('strong', { text: String(save?.profile?.careerId || 'Unselected').replaceAll('-', ' ') })),
    h('article', {}, h('span', { text: 'REPUTATION' }), h('strong', { text: String(save?.profile?.reputation || 0) })),
  );

  const contractPanel = active
    ? h('section', { class: 'w-industry-contract' },
        h('div', {},
          h('span', { class: 'w-kicker', text: 'ACTIVE REPRESENTATION' }),
          h('h2', { text: summary.agent?.name || 'Your representative' }),
          h('p', { text: `${summary.agency?.name || 'Agency'} · ${summary.daysRemaining} in-game days remaining` }),
        ),
        h('div', { class: 'w-industry-terms' },
          h('span', {}, h('b', { text: `${active.commissionPct}%` }), ' commission on eligible paid bookings'),
          h('span', {}, h('b', { text: money(active.advance) }), ' advance already paid'),
          h('span', {}, h('b', { text: active.exclusivity === 'career-bookings' ? 'Career bookings' : 'Non-exclusive' }), ' representation scope'),
        ),
        h('p', { class: 'w-industry-rights', text: active.rights }),
        h('button', { class: 'w-btn danger', type: 'button', text: 'End agreement early', onclick: () => onAction('end') }),
      )
    : h('section', { class: 'w-industry-contract empty' },
        h('span', { class: 'w-kicker', text: 'INDEPENDENT BY DEFAULT' }),
        h('h2', { text: 'No active representative' }),
        h('p', { text: 'You can work independently, turn down every offer, or sign a short-term agreement when the terms make sense.' }),
      );

  const offers = h('section', { class: 'w-industry-section' },
    h('div', { class: 'w-industry-section-head' },
      h('div', {}, h('span', { class: 'w-kicker', text: 'PERSONAL INTRODUCTIONS' }), h('h2', { text: 'Offers on your desk' })),
      h('span', { class: 'w-industry-count', text: `${summary.offers.length} available` }),
    ),
  );
  if (active) {
    offers.appendChild(h('p', { class: 'w-industry-empty', text: 'Your current agreement is active. It will not auto-renew; new offers return when it ends.' }));
  } else if (!summary.offers.length) {
    offers.appendChild(h('p', { class: 'w-industry-empty', text: 'No new offers today. Build your reputation, show up for bookings and strengthen your relationships around the city.' }));
  } else {
    const grid = h('div', { class: 'w-industry-offer-grid' });
    summary.offers.forEach(({ id, agent, agency, commissionPct, termDays, advance, signingBonus, unlocks }) => {
      if (!agent || !agency) return;
      grid.appendChild(h('article', { class: 'w-industry-offer' },
        h('div', { class: 'w-industry-offer-top' },
          h('span', { class: 'w-industry-type', text: agency.type.replaceAll('-', ' ') }),
          h('span', { class: 'w-industry-commission', text: `${commissionPct}%` }),
        ),
        h('h3', { text: agent.name }),
        h('p', { class: 'w-industry-title', text: agent.title }),
        h('strong', { class: 'w-industry-agency', text: agency.name }),
        h('p', { class: 'w-industry-pitch', text: agency.pitch }),
        h('div', { class: 'w-industry-deal-grid' },
          h('span', {}, h('b', { text: money(advance) }), ' advance'),
          h('span', {}, h('b', { text: `+${signingBonus} REP` }), ' signing'),
          h('span', {}, h('b', { text: `${termDays} days` }), ' term'),
          h('span', {}, h('b', { text: `${unlocks.length}` }), ' career access perks'),
        ),
        h('p', { class: 'w-industry-fineprint', text: `Introductions: ${unlocks.join(' · ')}` }),
        h('p', { class: 'w-industry-fineprint', text: 'Representation only. No master, publishing, likeness or ownership rights transfer.' }),
        h('div', { class: 'w-industry-actions' },
          h('button', { class: 'w-btn primary', type: 'button', text: 'Review & sign', onclick: () => onAction('sign', { offerId: id }) }),
          h('button', { class: 'w-btn ghost', type: 'button', text: 'Pass', onclick: () => onAction('decline', { offerId: id }) }),
        ),
      ));
    });
    offers.appendChild(grid);
  }

  const agencies = h('section', { class: 'w-industry-section' },
    h('div', { class: 'w-industry-section-head' },
      h('div', {}, h('span', { class: 'w-kicker', text: 'THE MERIDIAN BUSINESS SCENE' }), h('h2', { text: 'Agencies & management' })),
    ),
    h('div', { class: 'w-industry-agency-grid' },
      INDUSTRY_AGENCIES.map((agency) => {
        const reps = INDUSTRY_AGENTS.filter((agent) => agent.agencyId === agency.id);
        return h('article', { class: 'w-industry-agency-card' },
          h('span', { class: 'w-industry-type', text: agency.type.replaceAll('-', ' ') }),
          h('h3', { text: agency.name }),
          h('p', { text: agency.pitch }),
          h('span', { class: 'w-industry-focus', text: agency.focus.join(' · ') }),
          h('span', { class: 'w-industry-rep', text: `${reps.length} representative${reps.length === 1 ? '' : 's'} · ${agency.commissionRange[0]}–${agency.commissionRange[1]}% typical commission` }),
        );
      }),
    ),
  );

  const footer = h('footer', { class: 'w-industry-footer' },
    h('p', { text: 'Contracts are time-limited and never renew automatically. Commission is charged only on completed paid career gigs and district opportunities. Declining an offer has no penalty.' }),
    h('p', { text: 'TGG World keeps representation separate from music master rights, publishing rights and your independent career save.' }),
  );

  screen.append(header, stats, contractPanel, offers, agencies, footer);
  root.appendChild(screen);
}
