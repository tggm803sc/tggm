/**
 * TGG World 2027 — scene transitions.
 *
 * A short, skippable title card over the first frames of a scene: the place
 * name, the line under it, and a hairline that draws itself. It is presentation
 * only — it never blocks input (pointer-events stay off), never waits for an
 * animation to finish before the world starts, and removes itself.
 */
import './scene-transition.css';

let active = null;

export function playSceneCard({ label, sub = '', kicker = 'NOW ENTERING', duration = 2600 } = {}) {
  if (typeof document === 'undefined' || !label) return null;
  if (active?.isConnected) active.remove();
  if (document.documentElement.classList.contains('w-reduced-motion')) return null;

  const root = document.createElement('div');
  root.className = 'tgg-scene-card';
  root.setAttribute('aria-hidden', 'true');

  const inner = document.createElement('div');
  inner.className = 'tgg-scene-card-inner';

  const kick = document.createElement('span');
  kick.className = 'tgg-scene-kicker';
  kick.textContent = kicker;

  const title = document.createElement('strong');
  title.className = 'tgg-scene-title';
  title.textContent = label;

  inner.append(kick, title);

  if (sub) {
    const line = document.createElement('span');
    line.className = 'tgg-scene-sub';
    line.textContent = sub;
    inner.append(line);
  }

  const rule = document.createElement('i');
  rule.className = 'tgg-scene-rule';
  inner.append(rule);

  root.append(inner);
  document.body.append(root);
  active = root;

  requestAnimationFrame(() => root.classList.add('is-on'));
  const hold = Number(duration) || 2600;
  const timer = setTimeout(() => {
    root.classList.add('is-off');
    setTimeout(() => {
      root.remove();
      if (active === root) active = null;
    }, 620);
  }, hold);
  root.dataset.timer = String(timer);
  return root;
}

/** Human labels for the scenes the menus can enter. */
export function sceneCardFor(sceneId) {
  const cards = {
    'free-roam': { label: 'Meridian', sub: 'Free roam · the city is yours' },
    'family-home': { label: 'Chester, SC', sub: '721 East · the family home' },
    'scene-family-home': { label: 'Chester, SC', sub: '721 East · the family home' },
    'scene-neighborhood': { label: 'Chester, SC', sub: 'The neighbourhood · SC-9' },
    'scene-apartments': { label: 'Charlotte, NC', sub: '721 East Apartments · uptown' },
    'scene-apartment': { label: 'Charlotte, NC', sub: '721 East · apartment 2B' },
    'scene-corridor': { label: 'I-77 North', sub: 'Chester → Rock Hill → Charlotte' },
    'scene-district': { label: 'Meridian', sub: 'Midtown · Studio Row' },
    'scene-wild-kingdom': { label: 'Wild Kingdom', sub: 'Three runes light the shrine' },
    'm1-01-deadline-gate-9': { label: 'Gate 9', sub: 'Crate 808 · the deadline run' },
  };
  return cards[sceneId] || { label: 'Meridian', sub: 'Tru Go Getta Productions' };
}
