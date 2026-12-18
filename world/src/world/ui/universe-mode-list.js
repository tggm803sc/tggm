import { h } from '../../ui/dom.js';

export function buildUniverseModeList(rows, { onLaunch, onExport, compact = false } = {}) {
  const button = ({ id,label,available,reason }) => h('button', {
    type:'button', class:compact?'w-btn':'tgg-action', text:label,
    disabled:!available, title:reason || null, dataset:{ universeMode:id },
    onclick:available ? () => onLaunch?.(id) : null,
  });
  const cards = rows.map(mode => h('div',{ class:'tgg-universe-mode' },
    button(mode),
    h('p',{ text:mode.reason || mode.detail }),
    mode.secondary ? button(mode.secondary) : null,
  ));
  if (typeof onExport === 'function') {
    cards.push(h('div',{ class:'tgg-universe-mode' },
      h('button',{ type:'button',class:compact?'w-btn':'tgg-action',
        text:'Export Universe Cosmetic Profile',onclick:onExport }),
      h('p',{text:'Download compatible appearance choices only. No music, camera images, or career progress.'}),
    ));
  }
  return compact
    ? h('details',{ class:'tgg-universe-modes w-phone-card' },h('summary',{text:'TGG Universe Modes'}),cards)
    : h('section',{ class:'tgg-universe-modes','aria-label':'TGG Universe Modes' },cards);
}
