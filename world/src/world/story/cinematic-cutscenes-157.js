import manifest from './cinematic-cutscenes-157.json' with { type: 'json' };

export const CINEMATIC_CUTSCENES_157 = Object.freeze(manifest);
export const ALBUM_DIRECTOR_ID = 'album-director-157';

const MOBILE_MAX_FPS = 30;
const DESKTOP_MAX_FPS = 60;
const MAX_DURATION = 30;
const MAX_SHOTS = 6;

const scenes = Array.isArray(manifest?.scenes) ? manifest.scenes : [];
const byId = new Map();
for (const scene of scenes) {
  if (!scene || typeof scene.id !== 'string' || byId.has(scene.id)) continue;
  byId.set(scene.id, Object.freeze({
    ...scene,
    camera: Object.freeze({
      preset: typeof scene.camera?.preset === 'string' ? scene.camera.preset : 'push-in',
      duration: Math.max(6, Math.min(MAX_DURATION, Number(scene.camera?.duration) || 16)),
      shotCount: Math.max(1, Math.min(MAX_SHOTS, Number(scene.camera?.shotCount) || 3)),
    }),
    rewards: Object.freeze({
      cash: Math.max(0, Math.min(250, Number(scene.rewards?.cash) || 0)),
      reputation: Math.max(0, Math.min(10, Number(scene.rewards?.reputation) || 0)),
      xp: Math.max(0, Math.min(100, Number(scene.rewards?.xp) || 0)),
    }),
    guardrails: Object.freeze({ mobileMaxFps: MOBILE_MAX_FPS, desktopMaxFps: DESKTOP_MAX_FPS, maxTextureMb: 8, save: 'receipt-only' }),
  }));
}
export const ALBUM_DIRECTOR_SCENES = Object.freeze([...byId.values()]);
export const ALBUM_DIRECTOR_ALBUMS = Object.freeze(Array.isArray(manifest?.albums) ? manifest.albums.map(a => Object.freeze({ ...a })) : []);

const read = (save) => save?.world?.albumDirector ?? { receipts:{}, lastPlayed:null };
const hasReceipt = (state, id) => Boolean(state?.receipts && Object.hasOwn(state.receipts, id) && state.receipts[id]?.id === id);

export function albumDirectorBudget(profile = 'desktop-high') {
  const mobile = profile === 'mobile-low';
  return Object.freeze({ maxFps: mobile ? MOBILE_MAX_FPS : DESKTOP_MAX_FPS, pixelRatioCap: mobile ? 1.1 : 1.5, shadowMap: !mobile });
}

export function albumDirectorBoard(save) {
  const state = read(save);
  const played = ALBUM_DIRECTOR_SCENES.filter(s => hasReceipt(state, s.id)).length;
  return {
    id: ALBUM_DIRECTOR_ID,
    title: 'Album Director',
    subtitle: ALBUM_DIRECTOR_ALBUMS.length + ' albums / ' + ALBUM_DIRECTOR_SCENES.length + ' scenes',
    played,
    total: ALBUM_DIRECTOR_SCENES.length,
    lastPlayed: typeof state.lastPlayed === 'string' ? state.lastPlayed : null,
    albums: ALBUM_DIRECTOR_ALBUMS.map(album => {
      const items = ALBUM_DIRECTOR_SCENES.filter(s => s.albumId === album.id);
      const done = items.filter(s => hasReceipt(state, s.id)).length;
      return { ...album, played: done, total: items.length };
    }),
    scenes: ALBUM_DIRECTOR_SCENES.map(s => ({ id:s.id, title:s.title, albumTitle:s.albumTitle, district:s.district, trigger:s.trigger, played: hasReceipt(state,s.id), reward:s.rewards })),
  };
}

export function albumDirectorSceneById(id) {
  return typeof id === 'string' ? byId.get(id) ?? null : null;
}

function districtScene(district) {
  switch (district) {
    case 'Chester': return 'scene-neighborhood';
    case 'West End': case 'Uptown Charlotte': case 'South End': case 'NoDa': case 'Studio District': return 'scene-district';
    case 'Airport Corridor': return 'scene-airport';
    case 'I-77 Corridor': return 'scene-corridor';
    default: return null;
  }
}

export function albumDirectorDistrictTrigger(sceneId, save) {
  if (typeof sceneId !== 'string') return null;
  const state = read(save);
  return ALBUM_DIRECTOR_SCENES.find(s => !hasReceipt(state, s.id) && (s.trigger?.sceneId === sceneId || (s.trigger?.type === 'district' && districtScene(s.trigger?.district) === sceneId))) ?? null;
}

export function cinematicSequenceForAlbumScene(scene, { mobile = false } = {}) {
  if (!scene) return null;
  const duration = Math.max(6, Math.min(MAX_DURATION, Number(scene.camera?.duration) || 16));
  const shots = Math.max(1, Math.min(mobile ? 3 : MAX_SHOTS, Number(scene.camera?.shotCount) || 3));
  const per = Math.max(2.2, duration / shots);
  const dialogue = Array.isArray(scene.dialogue) ? scene.dialogue : [];
  const built = [];
  for (let i=0;i<shots;i++) {
    const line = dialogue[i] || dialogue[dialogue.length-1] || null;
    built.push({
      duration: per,
      camera: { pos: [i%2===0?-2.2:2.2, 1.7 + i*0.1, 3.2 + i*0.5], target: [0, 1.35, 0], fov: mobile ? 58 : 50 },
      ...(i===0 ? { title: scene.title, chapter: scene.albumTitle } : {}),
      ...(line ? { line: { speaker: line.speaker || 'Jordan', text: line.line || '' } } : {}),
      ...(i===shots-1 ? { fade: true } : {}),
    });
  }
  return { id: 'album-director:' + scene.id, kind: 'album-director', title: scene.title, subtitle: scene.albumTitle, score: 'city', skippable: true, shots: built };
}

export function applyAlbumDirector(save, action, payload = {}, context = {}) {
  const state = read(save);
  if (action === 'play') {
    const scene = albumDirectorSceneById(payload.id);
    if (!scene) return { ok:false, reason:'Unknown cutscene.' };
    if (context.inMission) return { ok:false, reason:'Finish the active mission first.' };
    return { ok:true, save, scene, play:true };
  }
  if (action === 'complete') {
    const scene = albumDirectorSceneById(payload.id);
    if (!scene) return { ok:false, reason:'Unknown cutscene.' };
    if (hasReceipt(state, scene.id)) return { ok:true, save, scene, already:true };
    const at = Number(context.at) || Date.now();
    const receipt = { id: scene.id, albumId: scene.albumId, at, rewards: scene.rewards };
    const next = {
      ...save,
      modified: at,
      profile: {
        ...save.profile,
        cash: (Number(save.profile?.cash)||0) + scene.rewards.cash,
        reputation: (Number(save.profile?.reputation)||0) + scene.rewards.reputation,
        xp: (Number(save.profile?.xp)||0) + scene.rewards.xp,
      },
      world: { ...save.world, albumDirector: { receipts: { ...(state.receipts||{}), [scene.id]: receipt }, lastPlayed: scene.id } },
    };
    return { ok:true, save: next, scene, receipt };
  }
  return { ok:false, reason:'Unknown album director action.' };
}
