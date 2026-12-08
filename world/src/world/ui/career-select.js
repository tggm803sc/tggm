/**
 * TGG World 2027 — Career board.
 *
 * The seven tracks as a casting board: one line per career, the active track
 * called out, and the selected track's real ladder on the right. Rank, XP and
 * gigs come from the save; the ladder, venue and pay come from the career
 * module. The switch itself is the caller's job (`onChoose`), so this screen
 * cannot change a career without the same save writer everything else uses.
 */
import { h } from '../../ui/dom.js';
import { CAREER_TRACKS, careerRoster, careerTrack, readFlags, requirementMet } from '../careers.js';
import './career-select-2027.css';

const money = (value) => `$${Math.max(0, Math.round(Number(value) || 0)).toLocaleString('en-US')}`;

function rankState(rank, index, currentIndex, flags) {
  if (index < currentIndex) return 'earned';
  if (index === currentIndex) return 'current';
  if (rank.requires && !requirementMet(rank.requires, flags)) return 'gated';
  return 'next';
}

export function openCareerSelect({ save, onClose, onChoose, onCreate } = {}) {
  let roster = [];
  try {
    roster = careerRoster(save);
  } catch {
    roster = CAREER_TRACKS.map((track) => ({
      id: track.id,
      label: track.id,
      detail: track.detail,
      work: track.work,
      venue: null,
      active: false,
      started: false,
      xp: 0,
      gigs: 0,
      rank: track.ranks[0],
      rankIndex: 0,
      nextRank: track.ranks[1] || null,
      percent: 0,
    }));
  }
  const flags = (() => {
    try {
      return readFlags(save);
    } catch {
      return {};
    }
  })();
  let cursor = Math.max(0, roster.findIndex((row) => row.active));

  const root = h('div', { class: 'tgg-career-root', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Career board' });
  const listHost = h('div', { class: 'tgg-career-list', role: 'listbox', 'aria-label': 'Careers' });
  const detailHost = h('aside', { class: 'tgg-career-detail', 'aria-live': 'polite' });

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    root.classList.add('is-closing');
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (motion) root.remove();
    else setTimeout(() => root.remove(), 180);
    onClose?.();
  };

  const header = h(
    'header',
    { class: 'tgg-career-top' },
    h(
      'div',
      {},
      h('span', { class: 'tgg-kicker', text: 'Tru Go Getta Productions' }),
      h('h1', { class: 'tgg-career-title' }, 'CAREER', h('span', { text: 'BOARD' })),
      h('p', { class: 'tgg-career-lede', text: 'Seven ways to make a living in this city. Switching banks the track; cash and reputation stay.' }),
    ),
    h(
      'div',
      { class: 'tgg-career-meta' },
      h('span', {}, h('em', { text: 'CASH' }), h('b', { text: money(save?.profile?.cash) })),
      h('span', {}, h('em', { text: 'LEVEL' }), h('b', { text: `LV ${save?.progress?.level || 1}` })),
      h('button', { class: 'tgg-career-close', type: 'button', 'aria-label': 'Close career board', text: 'ESC', onclick: close }),
    ),
  );

  const shell = h(
    'div',
    { class: 'tgg-career-shell' },
    header,
    h(
      'div',
      { class: 'tgg-career-grid' },
      h('section', { class: 'tgg-career-board' }, h('div', { class: 'tgg-career-listhead' }, h('span', { text: 'TRACK' }), h('span', { text: 'STANDING' })), listHost),
      detailHost,
    ),
    h(
      'footer',
      { class: 'tgg-career-foot' },
      h('span', {}, h('b', { text: '↑ ↓' }), ' browse · ', h('b', { text: 'ENTER' }), ' choose · ', h('b', { text: 'ESC' }), ' close'),
      onCreate ? h('button', { class: 'tgg-career-create', type: 'button', text: 'Create a new character', onclick: () => onCreate() }) : h('span', { text: 'Career progress is banked per track' }),
    ),
  );
  root.appendChild(shell);
  document.body.appendChild(root);

  const current = () => roster[Math.min(cursor, roster.length - 1)] || null;

  function renderList() {
    listHost.innerHTML = '';
    roster.forEach((row, index) => {
      const selected = index === Math.min(cursor, roster.length - 1);
      listHost.appendChild(
        h(
          'button',
          {
            class: `tgg-career-row ${selected ? 'is-selected' : ''} ${row.active ? 'is-active' : ''}`,
            type: 'button',
            role: 'option',
            'aria-selected': selected ? 'true' : 'false',
            onclick: () => {
              cursor = index;
              render();
            },
          },
          h('span', { class: 'tgg-career-row-index', text: String(index + 1).padStart(2, '0') }),
          h(
            'span',
            { class: 'tgg-career-row-copy' },
            h('strong', { text: row.label }),
            h('span', { class: 'tgg-career-row-meta', text: row.started ? `${row.rank?.name || 'Started'} · ${row.xp} XP` : 'Not started' }),
          ),
          h('span', { class: `tgg-career-row-status ${row.active ? 'is-current' : ''}`, text: row.active ? 'CURRENT' : row.started ? 'BANKED' : 'OPEN' }),
        ),
      );
    });
  }

  function renderDetail() {
    const row = current();
    detailHost.innerHTML = '';
    if (!row) return;
    const track = careerTrack(row.id) || CAREER_TRACKS.find((entry) => entry.id === row.id);
    const ladder = track?.ranks || [];

    const choose = h('button', {
      class: 'tgg-career-choose',
      type: 'button',
      disabled: row.active || !onChoose,
      text: row.active ? 'You work this track' : onChoose ? `Switch to ${row.label}` : 'Read-only',
      onclick: () => {
        if (row.active || !onChoose) return;
        onChoose(row.id);
      },
    });

    detailHost.append(
      h('span', { class: 'tgg-career-detail-kicker', text: row.active ? 'CURRENT TRACK' : row.started ? 'BANKED TRACK' : 'OPEN TRACK' }),
      h('h2', { class: 'tgg-career-detail-title', text: row.label }),
      h('p', { class: 'tgg-career-detail-detail', text: row.detail || '' }),
      h(
        'div',
        { class: 'tgg-career-venue' },
        h('span', { class: 'tgg-career-venue-label', text: 'HOME ROOM' }),
        h('strong', { text: row.venue?.name || 'No venue assigned' }),
        h('span', { text: row.venue ? `Work: ${row.work}` : 'Work opens when the track does' }),
      ),
      h(
        'div',
        { class: 'tgg-career-stats' },
        stat('RANK', row.rank?.name || '—'),
        stat('CAREER XP', String(row.xp ?? 0)),
        stat('GIGS', String(row.gigs ?? 0)),
        stat('BASE PAY', track ? money(track.basePay) : '—'),
      ),
      h(
        'div',
        { class: 'tgg-career-progress' },
        h('div', { class: 'tgg-career-progress-label' }, h('span', { text: 'NEXT RANK' }), h('b', { text: row.nextRank ? row.nextRank.name : 'Top of the ladder' })),
        h('span', { class: 'tgg-career-progress-track' }, h('span', { style: { width: `${row.percent || 0}%` } })),
        h('span', { class: 'tgg-career-progress-note', text: row.nextRank ? `${row.xp} / ${row.nextRank.xp} XP` : `${row.xp} XP banked` }),
      ),
      h(
        'ol',
        { class: 'tgg-career-ladder' },
        ladder.map((rank, index) => {
          const state = rankState(rank, index, row.rankIndex, flags);
          return h(
            'li',
            { class: `tgg-career-rank is-${state}` },
            h('span', { class: 'tgg-career-rank-mark', text: state === 'earned' ? '✓' : state === 'current' ? '▸' : String(index + 1).padStart(2, '0') }),
            h(
              'span',
              { class: 'tgg-career-rank-copy' },
              h('strong', { text: rank.name }),
              h('span', { text: rank.perk || '' }),
              state === 'gated' ? h('em', { text: `Needs ${rank.requires?.label || 'a story decision'}` }) : null,
            ),
            h('span', { class: 'tgg-career-rank-xp', text: `${rank.xp} XP` }),
          );
        }),
      ),
      h('div', { class: 'tgg-career-actions' }, choose),
    );
  }

  function stat(label, value) {
    return h('div', { class: 'tgg-career-stat' }, h('em', { text: label }), h('b', { text: value }));
  }

  function render() {
    renderList();
    renderDetail();
  }

  function move(delta) {
    if (!roster.length) return;
    cursor = (cursor + delta + roster.length) % roster.length;
    render();
    listHost.querySelector('.tgg-career-row.is-selected')?.focus?.({ preventScroll: true });
  }

  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
      return;
    }
    if (event.key === 'Enter') {
      const row = current();
      if (row && !row.active && onChoose) {
        event.preventDefault();
        onChoose(row.id);
      }
    }
  }
  document.addEventListener('keydown', onKey);

  render();
  requestAnimationFrame(() => listHost.querySelector('.tgg-career-row.is-selected')?.focus?.({ preventScroll: true }));

  return { root, close, get careerId() { return current()?.id || null; } };
}
