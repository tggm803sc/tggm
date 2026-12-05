/**
 * The TGG Director brain.
 *
 * With no key, a deterministic intent planner reads the prompt, understands the
 * scene, and emits real builder operations. With a provider configured, the
 * same operation schema is sent to Gemini / TGG AI, then validated and run.
 */
import { app } from '../core/state.js';
import { appContextSummary } from './context.js';

const COLORS = {
  red: '#e5484d',
  crimson: '#b3123a',
  blue: '#3b82f6',
  navy: '#1e3a8a',
  green: '#22c55e',
  emerald: '#10b981',
  teal: '#14b8a6',
  cyan: '#22d3ee',
  purple: '#8b5cf6',
  violet: '#7c3aed',
  pink: '#ec4899',
  magenta: '#d946ef',
  orange: '#f97316',
  amber: '#f59e0b',
  gold: '#e6b34a',
  yellow: '#facc15',
  white: '#f5f5f4',
  black: '#0b0d12',
  grey: '#9aa4b2',
  silver: '#cbd5e1',
};

const THEMES = {
  cyberpunk: { preset: 'cityNight', label: 'neon city', props: ['neon', 'building', 'speaker'], vfx: 'sparks' },
  city: { preset: 'cityNight', label: 'city night', props: ['building', 'neon', 'bench'], vfx: 'sparks' },
  desert: { preset: 'desertDusk', label: 'desert', props: ['rock', 'crystal', 'pillar'], vfx: 'embers' },
  forest: { preset: 'forest', label: 'forest', props: ['tree', 'rock', 'plant'], vfx: 'embers' },
  jungle: { preset: 'forest', label: 'jungle', props: ['tree', 'plant', 'rock'], vfx: 'embers' },
  space: { preset: 'space', label: 'deep space', props: ['planet', 'spaceship', 'crystal'], vfx: 'magic' },
  galaxy: { preset: 'space', label: 'galaxy', props: ['planet', 'spaceship', 'crystal'], vfx: 'magic' },
  ocean: { preset: 'ocean', label: 'ocean', props: ['rock', 'crystal', 'pillar'], vfx: 'aura' },
  beach: { preset: 'ocean', label: 'beach', props: ['rock', 'plant', 'bench'], vfx: 'aura' },
  club: { preset: 'club', label: 'club', props: ['speaker', 'neon', 'stage'], vfx: 'sparks' },
  party: { preset: 'club', label: 'party', props: ['speaker', 'neon', 'stage'], vfx: 'fireworks' },
  dojo: { preset: 'dojo', label: 'dojo', props: ['pillar', 'bench', 'plant'], vfx: 'smoke' },
  snow: { preset: 'snow', label: 'snowfield', props: ['tree', 'rock', 'pillar'], vfx: 'snow' },
  winter: { preset: 'snow', label: 'winter', props: ['tree', 'rock', 'pillar'], vfx: 'snow' },
  studio: { preset: 'studio', label: 'studio', props: ['speaker', 'lamp', 'bench'], vfx: 'embers' },
  stage: { preset: 'studio', label: 'stage', props: ['stage', 'speaker', 'microphone'], vfx: 'embers' },
  salt: { preset: 'saltFlats', label: 'salt flats', props: ['rock', 'tower', 'spaceship'], vfx: 'embers' },
};

const ARCHETYPES = {
  knight: { top: '#8a94a6', pants: '#2b2d42', shoes: '#171923', hair: '#3b2a1a', hairStyle: 'short', skin: '#d9a87c', tag: 'knight' },
  warrior: { top: '#5b4636', pants: '#241d18', shoes: '#14100c', hair: '#2b1b12', hairStyle: 'long', skin: '#a06a45', tag: 'warrior' },
  wizard: { top: '#4c1d95', pants: '#1e1b4b', shoes: '#100c24', hair: '#d1d5db', hairStyle: 'long', skin: '#f2d0b5', eyes: '#8b5cf6', tag: 'wizard' },
  mage: { top: '#312e81', pants: '#1e1b4b', shoes: '#0f0c2a', hair: '#e5e7eb', hairStyle: 'long', skin: '#e0ac86', eyes: '#a78bfa', tag: 'mage' },
  robot: { top: '#1f2937', pants: '#374151', shoes: '#111318', hairStyle: 'none', skin: '#9aa4b2', hair: '#39404c', eyes: '#4fd1c5', top: '#111827', tag: 'synthetic' },
  android: { top: '#111827', pants: '#2a2e36', shoes: '#0b0d10', hairStyle: 'short', skin: '#c7ccd6', hair: '#2a2e36', eyes: '#4fd1c5', tag: 'synthetic' },
  alien: { top: '#166534', pants: '#052e16', shoes: '#021a0d', hairStyle: 'none', skin: '#86efac', hair: '#14532d', eyes: '#bef264', tag: 'alien' },
  astronaut: { top: '#e5e7eb', pants: '#94a3b8', shoes: '#334155', hairStyle: 'short', skin: '#8d5a3b', hair: '#171118', eyes: '#3b82f6', tag: 'explorer' },
  samurai: { top: '#7f1d1d', pants: '#1c1917', shoes: '#0c0a09', hair: '#151515', hairStyle: 'bun', skin: '#d9a87c', tag: 'samurai' },
  ninja: { top: '#111827', pants: '#0b0d12', shoes: '#05070a', hair: '#0b0d12', hairStyle: 'short', skin: '#c68863', tag: 'ninja' },
  superhero: { top: '#1d4ed8', pants: '#1e293b', shoes: '#0f172a', hair: '#171118', hairStyle: 'short', skin: '#c68863', eyes: '#38bdf8', tag: 'hero' },
  angel: { top: '#f8fafc', pants: '#e2e8f0', shoes: '#cbd5e1', hair: '#f5e6c8', hairStyle: 'long', skin: '#f2d0b5', eyes: '#7dd3fc', tag: 'celestial' },
  demon: { top: '#450a0a', pants: '#1c1917', shoes: '#0c0a09', hair: '#000000', hairStyle: 'mohawk', skin: '#b91c1c', eyes: '#fbbf24', tag: 'infernal' },
  dancer: { top: '#be185d', pants: '#111827', shoes: '#0b0d10', hair: '#2b1b12', hairStyle: 'ponytail', skin: '#8d5a3b', tag: 'performer' },
  singer: { top: '#7c3aed', pants: '#1f2937', shoes: '#111318', hair: '#171118', hairStyle: 'long', skin: '#e0ac86', eyes: '#c084fc', tag: 'performer' },
  dj: { top: '#0f766e', pants: '#111827', shoes: '#0b0d10', hair: '#1b1418', hairStyle: 'short', skin: '#6b4229', eyes: '#4fd1c5', tag: 'performer' },
  musician: { top: '#b45309', pants: '#1c1917', shoes: '#0c0a09', hair: '#2b1b12', hairStyle: 'afro', skin: '#4b2c1d', tag: 'performer' },
  king: { top: '#a16207', pants: '#1c1917', shoes: '#0c0a09', hair: '#d1d5db', hairStyle: 'long', skin: '#e0ac86', tag: 'royal' },
  queen: { top: '#9d174d', pants: '#1c1917', shoes: '#0c0a09', hair: '#171118', hairStyle: 'bun', skin: '#8d5a3b', tag: 'royal' },
  athlete: { top: '#dc2626', pants: '#111827', shoes: '#0b0d10', hair: '#171118', hairStyle: 'short', skin: '#8d5a3b', tag: 'athlete' },
  pirate: { top: '#78350f', pants: '#292524', shoes: '#171412', hair: '#2b1b12', hairStyle: 'long', skin: '#b2734c', tag: 'rogue' },
  oracle: { top: '#581c87', pants: '#1e1b4b', shoes: '#0e0a23', hair: '#e5e7eb', hairStyle: 'long', skin: '#a06a45', eyes: '#a78bfa', tag: 'mystic' },
  hunter: { top: '#365314', pants: '#1c1917', shoes: '#0c0a09', hair: '#3b2a1a', hairStyle: 'short', skin: '#c68863', tag: 'hunter' },
};

const NAME_PARTS = {
  first: ['Nova', 'Kairo', 'Sable', 'Imani', 'Rune', 'Vex', 'Ayo', 'Lyric', 'Juno', 'Tariq', 'Sena', 'Kira', 'Milo', 'Zuri', 'Onyx', 'Rhea'],
  last: ['Vale', 'Okafor', 'Reyes', 'Sol', 'Mercer', 'Bahati', 'Quinn', 'Idris', 'Sato', 'Cross', 'Ndiaye', 'Voss'],
};

const PROP_WORDS = [
  ['tree', ['tree', 'trees', 'forest']],
  ['rock', ['rock', 'boulder', 'stone']],
  ['crystal', ['crystal', 'gem', 'shard']],
  ['building', ['building', 'skyscraper', 'architecture']],
  ['tower', ['tower', 'spire', 'lighthouse']],
  ['car', ['car', 'vehicle', 'truck', 'drive']],
  ['stage', ['stage', 'platform']],
  ['microphone', ['microphone', 'mic', 'vocal']],
  ['guitar', ['guitar', 'axe']],
  ['sword', ['sword', 'blade', 'katana']],
  ['lamp', ['lamp', 'light post', 'lantern']],
  ['neon', ['neon', 'sign', 'billboard']],
  ['speaker', ['speaker', 'monitor', 'sound system']],
  ['drum', ['drum']],
  ['bench', ['bench', 'seat']],
  ['portal', ['portal', 'gateway', 'rift']],
  ['drone', ['drone', 'quadcopter']],
  ['spaceship', ['spaceship', 'ship', 'starship']],
  ['planet', ['planet', 'moon']],
  ['plant', ['plant', 'flower', 'fern']],
  ['pillar', ['pillar', 'column']],
];

const PRIMITIVES = [
  ['box', ['cube', 'box', 'block']],
  ['sphere', ['sphere', 'ball', 'orb']],
  ['cylinder', ['cylinder', 'tube', 'column']],
  ['cone', ['cone', 'spike']],
  ['torus', ['torus', 'donut', 'ring']],
  ['capsule', ['capsule', 'pill']],
  ['plane', ['plane', 'floor', 'ground']],
];

const CLIP_WORDS = [
  ['idle', ['idle', 'stand', 'wait', 'breathe']],
  ['walk', ['walk', 'stroll', 'step']],
  ['run', ['run', 'sprint', 'chase']],
  ['dance', ['dance', 'dancing', 'groove']],
  ['wave', ['wave', 'greet', 'hello']],
  ['jump', ['jump', 'leap']],
  ['cheer', ['cheer', 'celebrate', 'victory']],
  ['stretch', ['stretch', 'warm up', 'prepare']],
];

const VFX_WORDS = [
  ['fire', ['fire', 'flame', 'burn', 'blaze']],
  ['smoke', ['smoke', 'fog', 'mist']],
  ['sparks', ['spark', 'sparks', 'electric']],
  ['magic', ['magic', 'arcane', 'spell', 'mystic']],
  ['rain', ['rain', 'storm']],
  ['snow', ['snow', 'snowfall']],
  ['embers', ['ember', 'embers', 'ash']],
  ['fireworks', ['firework', 'fireworks', 'celebration']],
  ['aura', ['aura', 'glow', 'energy']],
];

function pick(list, seed = 0) {
  if (!list?.length) return null;
  return list[Math.abs(Math.floor(Math.random() * list.length)) % list.length];
}

export function detectColor(text) {
  const lower = text.toLowerCase();
  for (const [name, hex] of Object.entries(COLORS)) {
    if (new RegExp(`\\b${name}\\b`).test(lower)) return { name, hex };
  }
  return null;
}

function detectTheme(text) {
  const lower = text.toLowerCase();
  for (const [key, theme] of Object.entries(THEMES)) {
    if (new RegExp(`\\b${key}`).test(lower)) return { key, ...theme };
  }
  if (/neon|cyber|future|hologram/.test(lower)) return { key: 'cyberpunk', ...THEMES.cyberpunk };
  if (/dune|sand/.test(lower)) return { key: 'desert', ...THEMES.desert };
  return null;
}

function detectArchetype(text) {
  const lower = text.toLowerCase();
  for (const [key, preset] of Object.entries(ARCHETYPES)) {
    if (new RegExp(`\\b${key}`).test(lower)) return { key, ...preset };
  }
  if (/hero|protagonist|avatar|character|person|man|woman|girl|boy|artist/.test(lower)) {
    return { key: 'original', tag: 'original' };
  }
  return null;
}

function detectClip(text) {
  const lower = text.toLowerCase();
  for (const [kind, words] of CLIP_WORDS) {
    if (words.some((w) => lower.includes(w))) return kind;
  }
  return null;
}

function detectVfx(text) {
  const lower = text.toLowerCase();
  for (const [preset, words] of VFX_WORDS) {
    if (words.some((w) => lower.includes(w))) return preset;
  }
  return null;
}

function detectPrimitive(text) {
  const lower = text.toLowerCase();
  for (const [kind, words] of PRIMITIVES) {
    if (words.some((w) => new RegExp(`\\b${w}\\b`).test(lower))) return kind;
  }
  return null;
}

function makeCharacterOp(archetype, prompt) {
  const color = detectColor(prompt);
  const preset = archetype && archetype.key !== 'original' ? archetype : null;
  const name = `${pick(NAME_PARTS.first)} ${pick(NAME_PARTS.last)}`;
  return {
    op: 'addCharacter',
    name,
    archetype: preset?.key || 'original',
    params: {
      name,
      top: color?.hex || preset?.top || pick(['#0f766e', '#7c3aed', '#b91c1c', '#b45309', '#1d4ed8']),
      pants: preset?.pants || '#1b2433',
      shoes: preset?.shoes || '#0b0e13',
      skin: preset?.skin || pick(['#8d5a3b', '#c68863', '#e0ac86', '#6b4229', '#4b2c1d']),
      hair: preset?.hair || '#171118',
      hairStyle: preset?.hairStyle || pick(['short', 'bun', 'long', 'afro', 'ponytail']),
      eyes: preset?.eyes || pick(['#5b8def', '#2f6f4e', '#6b4226', '#7c3aed']),
      height: 1.62 + Math.random() * 0.28,
      build: 0.35 + Math.random() * 0.4,
      tag: preset?.tag || 'original',
    },
    action: detectClip(prompt) || undefined,
  };
}

function localPlanInternal(prompt) {
  const text = (prompt || '').toLowerCase();
  const ops = [];
  const notes = [];
  const isFilm = /film|movie|shot|scene|trailer|storyboard|cinematic|video|short film|sequence/.test(text);
  const isGame = /game|level|playable|arena|challenge|collectible|quest/.test(text);
  const archetype = detectArchetype(text);
  const theme = detectTheme(text);
  const primitive = detectPrimitive(text);
  const color = detectColor(text);
  const clip = detectClip(text);
  const vfx = detectVfx(text);
  const hasCharacter = /character|person|hero|avatar|figure|performer|artist|dancer|singer|knight|wizard|robot|alien|samurai|ninja|astronaut|dj|musician|queen|king|superhero|angel|demon|athlete/.test(text);
  const propMatches = PROP_WORDS.filter(([, words]) => words.some((w) => new RegExp(`\\b${w}\\b`).test(text))).map(([kind]) => kind);

  if (/^(what|how|why|can you explain|tell me)/.test(text.trim()) && !hasCharacter && !primitive) {
    return {
      reply:
        'I build directly in this scene. Try “a neon cyberpunk stage with a dancer and sparks”, “add a gold sword”, “make a short film about a midnight chase” or “set up a collectible game level”.',
      ops: [],
      notes: [],
      local: true,
    };
  }

  if (theme) {
    ops.push({ op: 'setEnvironment', preset: theme.preset });
    notes.push(`staged the ${theme.label}`);
  }

  if (archetype || hasCharacter) {
    const charOp = makeCharacterOp(archetype, prompt);
    ops.push(charOp);
    notes.push(`cast ${charOp.name}`);
    if (clip) {
      ops.push({ op: 'addClip', kind: clip, characterOp: charOp });
      notes.push(`added the ${clip} clip`);
    }
    if (!theme && !isFilm) {
      ops.push({ op: 'setEnvironment', preset: 'studio' });
    }
  }

  if (primitive) {
    ops.push({
      op: 'addPrimitive',
      kind: primitive,
      color: color?.hex,
      scale: /big|large|huge/.test(text) ? 1.8 : /small|tiny/.test(text) ? 0.6 : 1,
    });
    notes.push(`added a ${primitive}${color ? ` in ${color.name}` : ''}`);
  }

  const uniqueProps = [...new Set(propMatches)].slice(0, 4);
  uniqueProps.forEach((kind) => ops.push({ op: 'addProp', kind }));
  if (uniqueProps.length) notes.push(`placed ${uniqueProps.join(', ')}`);

  if (vfx) {
    ops.push({ op: 'addVfx', preset: vfx });
    notes.push(`lit ${vfx} FX`);
  }

  if (isGame) {
    ops.push({ op: 'setupGame', pickups: 6 });
    if (!theme) ops.push({ op: 'setEnvironment', preset: 'club' });
    notes.push('set up a collectible game level');
  }

  if (isFilm) {
    ops.push({ op: 'planFilm', logline: prompt, shotCount: /short|teaser/.test(text) ? 3 : 5 });
    notes.push('boarded a film with camera moves');
    if (!archetype && !hasCharacter && ![...app.characters.values()].length) {
      ops.unshift(makeCharacterOp({ key: 'original' }, prompt));
      notes.unshift('cast a lead');
    }
  }

  if (/close[- ]?up|portrait|head ?shot/.test(text)) ops.push({ op: 'setCamera', preset: 'front' });
  else if (/wide|establish|landscape/.test(text)) ops.push({ op: 'frame' });

  if (!ops.length) {
    if (theme) {
      theme.props.slice(0, 3).forEach((kind) => ops.push({ op: 'addProp', kind }));
      ops.push({ op: 'addVfx', preset: theme.vfx });
      notes.push(`built out the ${theme.label}`);
    } else {
      const generated = makeCharacterOp(null, prompt);
      ops.push(generated);
      ops.push({ op: 'setEnvironment', preset: 'studio' });
      ops.push({ op: 'addPrimitive', kind: 'box', color: color?.hex });
      notes.push('created a new character study in the studio');
    }
  }

  const reply = notes.length
    ? `Done — ${notes.join(', ')}. ${
        isFilm
          ? 'The storyboard is in Film mode; press Play Film to direct it.'
          : isGame
            ? 'Press Play in Game mode and collect every signal.'
            : 'Use the inspector to refine anything, or ask for another pass.'
      }`
    : 'Nothing to build from that prompt yet.';
  return { reply, ops, notes, local: true };
}

export function localPlan(prompt) {
  return localPlanInternal(prompt);
}

const OPS_SCHEMA = `Return ONLY JSON: {"reply": string, "ops": Ops[]}
Ops[] supports:
{"op":"setEnvironment","preset":"studio|cityNight|desertDusk|forest|space|ocean|saltFlats|club|dojo|snow"}
{"op":"addCharacter","archetype":"knight|wizard|robot|alien|samurai|ninja|astronaut|dancer|singer|dj|musician|superhero|angel|demon|athlete|original","name":"Name","params":{"top":"#hex","pants":"#hex","skin":"#hex","hair":"#hex","hairStyle":"short|long|bun|afro|mohawk|ponytail|none","height":1.75},"action":"idle|walk|run|dance|wave|jump|cheer|stretch"}
{"op":"addProp","kind":"tree|rock|crystal|building|tower|car|stage|microphone|guitar|sword|lamp|neon|speaker|drum|bench|portal|drone|spaceship|planet|plant|pillar"}
{"op":"addPrimitive","kind":"box|sphere|cylinder|cone|torus|capsule|plane","color":"#hex","scale":number}
{"op":"addVfx","preset":"embers|fire|smoke|sparks|magic|rain|snow|fireworks|aura"}
{"op":"addLight","color":"#hex","intensity":number}
{"op":"addClip","kind":"idle|walk|run|dance|wave|jump|cheer|stretch"}
{"op":"applyShader","preset":"hologram|energy|forcefield|lava|water|wireframeGlow"}
{"op":"setExpression","expression":{"smile":0-1,"jaw":0-1,"browRaise":0-1,"blink":0-1}}
{"op":"setCamera","preset":"perspective|front|back|left|right|top"}
{"op":"frame"}
{"op":"planFilm","logline":string,"shotCount":3-6}
{"op":"setupGame","pickups":number}
{"op":"rename","name":string}
Keep to at most 8 ops. Never output code, markdown or explanations outside the JSON.`;

export async function aiPlan(prompt) {
  const { app: current } = await import('../core/state.js').then((m) => ({ app: m.app }));
  const { providerReady, completeJSON } = await import('./providers.js');
  if (current.ai.provider === 'local' || !providerReady()) return null;
  const system = `You are the director of TGG Creative Universe, a 3D creation studio. You build real scene operations from creative prompts. Current context: ${appContextSummary()}`;
  const data = await completeJSON(`${OPS_SCHEMA}\n\nUser prompt: ${prompt}`, { system });
  if (!data || !Array.isArray(data.ops)) return null;
  return {
    reply: typeof data.reply === 'string' ? data.reply : 'Scene updated.',
    ops: data.ops.filter((op) => op && typeof op.op === 'string').slice(0, 10),
    notes: [],
    local: false,
  };
}

export async function planScene(prompt) {
  if (app.ai.provider !== 'local') {
    try {
      const result = await aiPlan(prompt);
      if (result?.ops?.length) return result;
    } catch (err) {
      console.warn('[TGG] provider plan failed, using local director', err);
      const local = localPlan(prompt);
      local.reply = `${local.reply} (Provider error: ${err.message || err} — local director used.)`;
      return local;
    }
  }
  return localPlan(prompt);
}

export function sceneContext() {
  return appContextSummary();
}
