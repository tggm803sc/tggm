import { STREAM_BOOST_DAYS, STREAM_PLAQUES } from './act3-stream.js';

const number = value => Number(value || 0).toLocaleString('en-US');

function node(tag, content, className) {
  const el = document.createElement(tag);
  if (content != null) el.textContent = content;
  if (className) el.className = className;
  return el;
}

function button(label, action) {
  const el = node('button', label, 'w-phone-action');
  el.type = 'button';
  el.addEventListener('click', action);
  return el;
}

function choice(label, placeholder, options) {
  const el = node('select', null, 'w-phone-action');
  el.setAttribute('aria-label', label);
  const empty = node('option', placeholder);
  empty.value = '';
  empty.disabled = true;
  empty.selected = true;
  el.append(empty);
  for (const row of options) {
    const opt = node('option', row.title);
    opt.value = row.id;
    el.append(opt);
  }
  return el;
}

function chart(label, rows, metric) {
  const card = node('section', null, 'w-phone-card');
  card.setAttribute('aria-label', label);
  card.append(node('h4', label), node('p', 'Rolling seven city days', 'w-fineprint'));
  const list = node('ol', null, 'w-phone-rows');
  for (const row of rows.filter(row => row.rank <= 8 || row.owned)) {
    const item = node('li', null, 'w-phone-row');
    item.value = row.rank;
    item.dataset.streamChartId = row.id;
    const details = node('div');
    details.append(node('strong', '#' + row.rank + ' · ' + row.title),
      node('p', row.artist + ' · ' + number(row.plays) + ' ' + metric, 'w-phone-sub'));
    if (row.owned) details.append(node('p', number(row.lifetime) + ' lifetime · ' + (row.plaque ? row.plaque + ' plaque' : 'No plaque yet'), 'w-fineprint'));
    item.append(details);
    list.append(item);
  }
  card.append(list);
  return card;
}

export function renderStreamPanel({ data, act }) {
  const view = data.stream;
  const wrap = node('section', null, 'w-phone-section');
  wrap.dataset.act3Stream = '';
  wrap.setAttribute('aria-label', 'TGG Stream');
  const header = node('header', null, 'w-phone-card');
  header.append(node('h3', 'TGG Stream'),
    node('p', 'Your in-game music and video charts. Audience activity follows the city clock and works offline.', 'w-fineprint'));
  wrap.append(header);
  if (!view) return wrap;
  const live = node('section', null, 'w-phone-card');
  live.setAttribute('aria-label', 'Live audience');
  live.append(node('h4', 'Live audience · Simulated'));
  const listeners = node('p', null, 'w-phone-sub');
  listeners.dataset.streamListeners = '';
  const viewers = node('p', null, 'w-phone-sub');
  viewers.dataset.streamViewers = '';
  function updateAudience(latest) {
    listeners.textContent = number(latest.listeners) + ' listening now';
    viewers.textContent = number(latest.viewers) + ' watching now';
  }
  const liveSample = () => Math.floor(performance.now() / 1000);
  updateAudience(data.getStream?.(liveSample()) || view);
  if (typeof data.getStream === 'function') {
    // Use the tab clock only for this read-only sample. A phone refresh cannot
    // reset the sample, and no browser time affects royalties or total plays.
    const timer = setInterval(() => {
      if (!wrap.isConnected || wrap.closest('.w-phone[hidden]')) return clearInterval(timer);
      updateAudience(data.getStream(liveSample()) || view);
    }, 1000);
  }
  live.append(listeners, viewers);
  wrap.append(live, chart('Music charts', view.tracks, 'streams'), chart('Video charts', view.clips, 'views'));

  const plaques = node('section', null, 'w-phone-card');
  plaques.setAttribute('aria-label', 'Plaque milestones');
  plaques.append(node('h4', 'Plaque milestones'), node('p',
    'Platinum at ' + number(STREAM_PLAQUES.platinum) + ' · Diamond at ' + number(STREAM_PLAQUES.diamond) + ' lifetime streams or views.', 'w-fineprint'));
  const awards = [...view.tracks, ...view.clips].filter(row => row.owned && row.plaque);
  if (!awards.length) plaques.append(node('p', 'No plaques earned yet.', 'w-phone-sub'));
  else for (const row of awards) plaques.append(node('p', row.title + ' · ' + row.plaque, 'w-phone-sub'));
  wrap.append(plaques);

  const weekly = node('section', null, 'w-phone-card');
  weekly.setAttribute('aria-label', 'Weekly payouts');
  weekly.append(node('h4', 'Weekly payouts'),
    node('p', 'Week ' + view.week + ' · Next settlement: city day ' + view.nextPayoutDay, 'w-phone-sub'),
    node('p', number(view.lifetimePaid) + ' total career credits from streaming. Streaming pays in game only and honors the track’s artist share. Records royalties are tracked separately.', 'w-fineprint'));
  for (const entry of view.ledger) weekly.append(node('p', 'Week ' + entry.week + ' · +' + number(entry.credits) + ' career credits', 'w-phone-sub'));
  const payoutStatus = node('p', null, 'w-fineprint');
  payoutStatus.setAttribute('role', 'status');
  weekly.append(button('Check weekly payout', () => {
    const result = act('stream', { kind: 'collect' });
    payoutStatus.textContent = result?.line || result?.reason || '';
  }), payoutStatus);
  wrap.append(weekly);

  const gram = node('section', null, 'w-phone-card');
  gram.setAttribute('aria-label', 'TGG Gram viral boost');
  gram.append(node('h4', 'TGG Gram viral boost'),
    node('p', 'Promote a released track with your own published Gram clip for ' + STREAM_BOOST_DAYS + ' city days. One promotion per clip.', 'w-fineprint'));
  const used = new Set(view.promos.map(offer => offer.clipId));
  const tracks = view.tracks.filter(row => row.owned);
  const clips = view.clips.filter(row => row.owned && !used.has(row.id));
  if (!tracks.length) gram.append(node('p', 'Release a track from Records to promote it.', 'w-phone-sub'));
  if (!clips.length) gram.append(node('p', 'Publish a new Director clip on TGG Gram to run a boost.', 'w-phone-sub'));
  if (tracks.length && clips.length) {
    const track = choice('Released track', 'Choose released track', tracks);
    const clip = choice('Published Gram clip', 'Choose published Gram clip', clips);
    const feedback = node('p', null, 'w-fineprint');
    feedback.setAttribute('role', 'status');
    const promote = button('Promote on TGG Gram', () => {
      const result = act('stream', { kind: 'boost', trackId: track.value, clipId: clip.value });
      feedback.textContent = result?.line || result?.reason || '';
    });
    const refresh = () => { promote.disabled = !track.value || !clip.value; };
    track.addEventListener('change', refresh);
    clip.addEventListener('change', refresh);
    refresh();
    gram.append(track, clip, promote, feedback);
  }
  const names = new Map([...view.tracks, ...view.clips].filter(row => row.owned).map(row => [row.id, row.title]));
  for (const entry of view.promos.slice(-4).reverse()) {
    const label = (names.get(entry.trackId) || 'Released track') + ' · ' +
      (entry.active ? 'Boost live through day ' + entry.endsDay : 'Promotion complete');
    const line = node('p', label, 'w-phone-sub');
    if (entry.active) line.dataset.streamActiveBoost = entry.clipId;
    gram.append(line);
  }
  wrap.append(gram);
  return wrap;
}
