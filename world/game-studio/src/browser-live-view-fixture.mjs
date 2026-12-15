/**
 * One disposable local Browser Live View fixture. The closures simulate trusted
 * owner and guest callers in one document; these are not network identities.
 * No browser navigation, arbitrary selectors, endpoint, storage or live input.
 */
const actions = Object.freeze(['desk', 'checks', 'lamp']);
export function createBrowserViewFixture({ clock = () => performance.now() } = {}) {
  let holder = 'owner', epoch = 0, sequence = 0, offer = null, until = null;
  let view = 'desk', lamp = false, closed = false, previous = -1;
  function switchTo(next, deadline = null) {
    holder = next;
    epoch++;
    sequence = 0;
    offer = null;
    until = deadline;
  }
  function now() {
    const time = clock();
    if (!Number.isFinite(time) || time < previous) {
      if (!closed) { closed = true; switchTo(null); }
      return -1;
    }
    previous = time;
    if (until !== null && time >= until) switchTo('owner');
    if (offer && time >= offer.expires) offer = null;
    return time;
  }
  function state() {
    const time = now();
    return Object.freeze({
      holder, epoch, sequence, offer: offer?.epoch ?? null, view, lamp, closed,
      seconds: until === null ? null : Math.ceil((until - time) / 1000),
    });
  }
  function input(role, action, version, next) {
    now();
    if (closed || holder !== role || version !== epoch || next !== sequence + 1 || !actions.includes(action))
      return false;
    sequence = next;
    if (action === 'lamp') lamp = !lamp;
    else view = action;
    return true;
  }
  const owner = Object.freeze({
    input: (...args) => input('owner', ...args),
    offer() {
      const time = now();
      if (closed || holder !== 'owner' || offer) return false;
      // A guest must accept the current offer; offering does not give control.
      epoch++; sequence = 0;
      offer = { epoch, expires: time + 15_000 };
      return true;
    },
    takeBack() {
      now();
      if (closed) return false;
      switchTo('owner');
      return true;
    },
    close() {
      if (!closed) { closed = true; switchTo(null); }
    },
  });
  const guest = Object.freeze({
    input: (...args) => input('guest', ...args),
    accept(version) {
      const time = now();
      if (closed || holder !== 'owner' || !offer || version !== offer.epoch) return false;
      switchTo('guest', time + 45_000);
      return true;
    },
  });
  return Object.freeze({ state, owner, guest });
}
