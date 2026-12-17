/** Act III distribution desk. The major partner licenses distribution only.
 * Signed economics use the existing music ledger and the existing wallet. */
export const ACT3_INDEPENDENT = 'Tru Go Getta Records';
export const ACT3_DISTRIBUTOR = 'Atlas House Distribution';
export const ACT3_MAJOR_CHANNEL = 'major-partnership';
export const ACT3_ROYALTY_CHOICES = Object.freeze([45, 50, 55, 60, 65, 70, 75]);
export const ACT3_ADVANCE_CHOICES = Object.freeze([0, 150, 300, 450, 600, 750, 900]);
export const ACT3_CONTROL_OPTIONS = Object.freeze([
  Object.freeze({ id: 'artist-final-cut', label: 'Artist final cut', minPercent: 0 }),
  Object.freeze({ id: 'shared-approval', label: 'Shared approval', minPercent: 70 }),
  Object.freeze({ id: 'label-approval', label: 'Label approval', minPercent: 82 }),
]);
export const ACT3_LABEL_ROUNDS = 3;
export const ACT3_MAJOR_REACH = 1.40;
const STANDARD_OFFER = Object.freeze({ royaltyPct: 55, advance: 600, creativeControl: 'shared-approval' });
const INDEPENDENT_TERMS = Object.freeze({ royaltyPct: 100, advance: 0, creativeControl: 'artist-final-cut' });
const DEAL_ID = 'atlas-house-distribution';
const CONTROL_COST = Object.freeze({ 'artist-final-cut': 11, 'shared-approval': 4, 'label-approval': 0 });

export function act3CreativeControl(id) {
  return ACT3_CONTROL_OPTIONS.find((row) => row.id === id) || null;
}

function validTerms(raw) {
  if (!raw || !ACT3_ROYALTY_CHOICES.includes(raw.royaltyPct) || !ACT3_ADVANCE_CHOICES.includes(raw.advance) ||
      !act3CreativeControl(raw.creativeControl)) return null;
  return { royaltyPct: raw.royaltyPct, advance: raw.advance, creativeControl: raw.creativeControl };
}

function calculateLeverage(save) {
  const music = Array.isArray(save?.world?.music?.tracks) ? save.world.music.tracks : [];
  const masters = new Set(music.filter(track => track?.id && Number.isFinite(track.percent) &&
    track.percent >= 60 && track.percent <= 100).map(track => track.id)).size;
  const releases = new Set(music.filter(track => track?.id && track.status === 'released' &&
    track.release && typeof track.release === 'object').map(track => track.id)).size;
  const rep = Math.max(0, Math.min(20, Number(save?.profile?.reputation) || 0));
  return { masters, releases, bonus: Math.min(12, 2 * releases + Math.floor(rep / 4)) };
}

export function readAct3Label(save) {
  const raw = save?.world?.act3Label || {};
  const status = raw.status === 'independent' ? 'independent' :
    raw.status === 'major' ? (validTerms(raw.deal) && raw.deal.id === DEAL_ID ? 'major' : 'unavailable') : 'negotiating';
  const base = validTerms(raw.offer) || { ...STANDARD_OFFER };
  const round = Number.isInteger(raw.round) ? Math.max(0, Math.min(ACT3_LABEL_ROUNDS, raw.round)) : 0;
  const leverage = calculateLeverage(save);
  const deal = status === 'major' ? { ...validTerms(raw.deal), id: DEAL_ID, signedAt: Number(raw.deal.signedAt) || 0 } :
    status === 'independent' ? { ...INDEPENDENT_TERMS, id: 'tru-go-getta-records', signedAt: Number(raw.deal?.signedAt) || 0 } : null;
  const remaining = status === 'major'
    ? Math.max(0, Math.min(deal.advance, Number.isInteger(raw.remaining) ? raw.remaining : deal.advance)) : 0;
  return {
    status, deal, remaining, leverage, round, ready: leverage.masters > 0,
    offer: { ...base, id: `offer-${round}` },
    reaction: typeof raw.reaction === 'string' ? raw.reaction.slice(0, 256) : 'The first sheet is yours to read. All three terms are negotiable.',
  };
}

const cost = (terms) => terms.royaltyPct - 50 + (terms.advance / 150) * 4 + CONTROL_COST[terms.creativeControl];

/** Get a realistic response without a random reroll or outside service. Atlas
 * first keeps the requested control and moves the advance, then the royalty. */
function counterOffer(terms, leverageBonus) {
  const limit = 26 + leverageBonus;
  if (cost(terms) <= limit) return { ...terms };
  const counter = { ...terms };
  while (counter.advance > 0 && cost(counter) > limit) counter.advance -= 150;
  while (counter.royaltyPct > 45 && cost(counter) > limit) counter.royaltyPct -= 5;
  return counter;
}

export function act3MajorTerms(save) {
  const state = readAct3Label(save);
  return state.status === 'major' ? state.deal : null;
}

export function act3MajorMasterError(agreement, track) {
  if (!agreement) return `Sign with ${ACT3_DISTRIBUTOR} before using major distribution.`;
  const control = act3CreativeControl(agreement.creativeControl);
  if (!control) return 'The signed control terms could not be read.';
  if (control.minPercent > 0 && !(Number(track?.percent) >= control.minPercent)) {
    return `${control.label} requires a master scored at least ${control.minPercent}%. The track is still yours to keep or rework.`;
  }
  return '';
}

function writeLabel(save, patch, at) {
  return { ...save, modified: at, world: {
    ...save.world, act3Label: { ...(save.world?.act3Label || {}), ...patch },
  } };
}

export function applyAct3Label(save, input = {}) {
  const reject = (message) => ({ ok: false, save, message });
  if (!save?.profile || !save.world) return reject('Start a career before opening distribution.');
  const { action, offerId, at = Date.now() } = input;
  const label = readAct3Label(save);
  if (label.status !== 'negotiating') return reject('Your distribution decision has already been recorded.');
  if (action === 'choose-independent') {
    const message = `${ACT3_INDEPENDENT} · 100% of your royalties, full creative control, no advance.`;
    return { ok: true, message,
      save: writeLabel(save, { status: 'independent', deal: { ...INDEPENDENT_TERMS, signedAt: at }, remaining: 0 }, at),
    };
  }
  if (!label.ready) return reject('Bring a finished master scored 60% or better before asking Atlas House to invest.');
  if (offerId !== label.offer.id) return reject('This offer changed. Read the current terms before you reply.');
  if (action === 'counter') {
    if (label.round >= ACT3_LABEL_ROUNDS) return reject('Atlas House has put down its final offer.');
    const requested = validTerms(input);
    if (!requested) return reject('Choose a listed royalty split, creative-control option, and advance.');
    const offered = counterOffer(requested, label.leverage.bonus);
    const matched = offered.advance === requested.advance && offered.royaltyPct === requested.royaltyPct;
    const message = matched
      ? 'Nadia: Those numbers work. Here is our revised offer. Nothing is signed yet.'
      : 'Nadia: We can keep that creative control. Here is the highest advance and cut we can put behind it together.';
    return {
      ok: true, message, matched,
      save: writeLabel(save, { status: 'negotiating', round: label.round + 1, offer: offered, reaction: message }, at),
    };
  }
  if (action === 'sign-major') {
    const deal = { ...validTerms(label.offer), id: DEAL_ID, signedAt: at };
    const cash = Number(save.profile.cash);
    if (!Number.isFinite(cash) || cash < 0) return reject('The career wallet could not be verified.');
    const next = writeLabel(save, { status: 'major', deal, remaining: deal.advance }, at);
    return {
      ok: true,
      message: `Atlas House signed · ${deal.royaltyPct}% artist royalties · ${deal.advance ? `$${deal.advance} in-game advance paid` : 'no advance'}.`,
      save: !deal.advance ? next : { ...next, profile: { ...save.profile, cash: cash + deal.advance } },
    };
  }
  return reject('That is not a distribution desk action.');
}

/** Only the normal settlement of Atlas House releases can recoup this advance.
 * This function never withdraws from the wallet or alters old releases. */
export function recordAct3Recoupment(save, dealId, recouped, at = Date.now()) {
  const label = readAct3Label(save);
  if (label.status !== 'major' || label.deal.id !== dealId || !Number.isInteger(recouped) || recouped <= 0 ||
    recouped > label.remaining) return save;
  return writeLabel(save, { remaining: label.remaining - recouped }, at);
}
