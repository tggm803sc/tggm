/**
 * AI operation executor. Every op maps to a real builder call, selects what it
 * created, and stays fully undoable through the normal history stack.
 */
import * as THREE from 'three';
import {
  app,
  commit,
  emit,
  newId,
  registerObject,
  setSelection,
} from '../core/state.js';
import { view, frameObject, setCameraPreset } from '../core/scene.js';
import { createPrimitive } from '../create/primitives.js';
import { createProp } from '../create/primitives.js';
import { createShaderMaterial } from '../vfx/shaders.js';
import { createVfx } from '../vfx/particles.js';
import { applyEnvironment } from '../vfx/environment.js';
import { createCharacter, defaultCharacterParams, anyCharacter } from '../character/humanoid.js';
import { buildClip } from '../anim/clips.js';
import { addClip, syncClip, player } from '../anim/timeline.js';
import { generateStoryboard } from '../film/storyboard.js';
import { spawnPickupRing } from '../game/runtime.js';

let placementIndex = 0;

function nextPlacement(radius = 2.2) {
  placementIndex += 1;
  const angle = placementIndex * 2.399;
  return [view.controls.target.x + Math.cos(angle) * radius, 0, view.controls.target.z + Math.sin(angle) * radius];
}

function addCharacterOp(op) {
  const params = defaultCharacterParams({
    ...(op.params || {}),
    name: op.name || op.params?.name || 'Original',
    face: op.params?.face,
    expression: op.params?.expression,
  });
  const char = createCharacter(params);
  const [x, , z] = nextPlacement(1.4);
  char.group.position.set(x, 0, z);
  char.group.rotation.y = Math.atan2(view.camera.position.x - x, view.camera.position.z - z);
  view.world.add(char.group);
  registerObject(char.group);
  app.characters.set(char.id, char);
  setSelection([char.group]);
  if (op.action) {
    const clip = buildClip(char, op.action);
    if (clip) {
      addClip(clip);
      syncClip();
      player.time = 0;
      app.hooks.applyTimelineFrame?.(0);
    }
  }
  return char;
}

function addPropOp(op) {
  const prop = createProp(op.kind, { position: op.position, rotation: op.rotation, scale: op.scale });
  if (!op.position) {
    const [x, , z] = nextPlacement(2.6);
    prop.position.x = x;
    prop.position.z = z;
  }
  if (op.name) prop.name = op.name;
  if (op.gameTag) prop.userData.gameTag = op.gameTag;
  view.world.add(prop);
  registerObject(prop);
  setSelection([prop]);
  return prop;
}

function addPrimitiveOp(op) {
  const color = op.color || '#c8c2b6';
  const mesh = createPrimitive(op.kind || 'box', {
    preset: 'studio',
    materialDesc: { color, roughness: 0.55, metalness: 0.1 },
  });
  const [x, , z] = nextPlacement(1.8);
  mesh.position.x = x;
  mesh.position.z = z;
  mesh.scale.setScalar(op.scale ?? 1);
  if (op.position) mesh.position.fromArray(op.position);
  view.world.add(mesh);
  registerObject(mesh);
  setSelection([mesh]);
  return mesh;
}

function addVfxOp(op) {
  const points = createVfx(op.preset || 'embers', op.params || {});
  const [x, , z] = nextPlacement(2.4);
  points.position.set(x, 0, z);
  view.world.add(points);
  registerObject(points);
  setSelection([points]);
  return points;
}

function addLightOp(op) {
  const light = new THREE.PointLight(op.color || '#f5b544', op.intensity ?? 14, op.distance ?? 10, 2);
  const [x, , z] = nextPlacement(2.2);
  light.position.set(op.position?.[0] ?? x, op.position?.[1] ?? 2.2, op.position?.[2] ?? z);
  light.castShadow = true;
  light.userData.id = newId('light');
  light.name = 'AI Light';
  view.world.add(light);
  registerObject(light);
  setSelection([light]);
  return light;
}

function addClipOp(op) {
  const char =
    (op.characterOp?.name && [...app.characters.values()].find((c) => c.params.name === op.characterOp.name)) ||
    anyCharacter();
  if (!char) return null;
  const clip = buildClip(char, op.kind || 'idle');
  if (!clip) return null;
  addClip(clip);
  syncClip();
  player.time = 0;
  app.hooks.applyTimelineFrame?.(0);
  setSelection([char.group]);
  return clip;
}

function setEnvironmentOp(op) {
  applyEnvironment({ preset: op.preset || 'studio' });
  app.project.env = { ...(app.project.env || {}), preset: op.preset || 'studio' };
  emit('environment:changed', { env: app.project.env });
}

function applyShaderOp(op) {
  if (!app.selection.length) {
    const mesh = addPrimitiveOp({ kind: 'torus', color: '#4fd1c5', scale: 1.2 });
    setSelection([mesh]);
  }
  let count = 0;
  app.selection.forEach((obj) => {
    obj.traverse?.((child) => {
      if (child.isMesh && !child.isSkinnedMesh) {
        child.material = createShaderMaterial(op.preset || 'hologram');
        count += 1;
      }
    });
  });
  return count;
}

function selectByName(name) {
  if (!name) return null;
  let found = null;
  view.world.traverse((o) => {
    if (!found && o.name?.toLowerCase().includes(String(name).toLowerCase())) found = o;
  });
  if (found) {
    setSelection([found]);
    frameObject(found);
  }
  return found;
}

export async function runOps(ops, { source = 'AI' } = {}) {
  const messages = [];
  let applied = 0;
  const selectedStart = [...app.selection];
  for (const op of ops) {
    try {
      switch (op.op) {
        case 'addCharacter': {
          const char = addCharacterOp(op);
          messages.push(`Character "${char.params.name}" added`);
          applied += 1;
          break;
        }
        case 'addProp': {
          const prop = addPropOp(op);
          messages.push(`${prop.name} placed`);
          applied += 1;
          break;
        }
        case 'addPrimitive': {
          const mesh = addPrimitiveOp(op);
          messages.push(`${mesh.name} added`);
          applied += 1;
          break;
        }
        case 'addVfx': {
          const points = addVfxOp(op);
          messages.push(`${points.name} added`);
          applied += 1;
          break;
        }
        case 'addLight': {
          addLightOp(op);
          messages.push('Light added');
          applied += 1;
          break;
        }
        case 'setEnvironment': {
          setEnvironmentOp(op);
          messages.push(`Environment: ${op.preset}`);
          applied += 1;
          break;
        }
        case 'addClip': {
          const clip = addClipOp(op);
          if (clip) messages.push(`${clip.name} clip added`);
          applied += clip ? 1 : 0;
          break;
        }
        case 'planFilm': {
          const film = generateStoryboard({
            logline: op.logline || appContextLogline(),
            shotCount: op.shotCount || 4,
            subject: op.subjectId ? app.characters.get(op.subjectId)?.group : undefined,
          });
          messages.push(`Storyboard: ${film.shots.length} shots`);
          applied += 1;
          break;
        }
        case 'setupGame': {
          spawnPickupRing(op.pickups || 6);
          messages.push(`${op.pickups || 6} collectibles placed`);
          applied += 1;
          break;
        }
        case 'applyShader': {
          const count = applyShaderOp(op);
          messages.push(`${count} shader surface(s) updated`);
          applied += count ? 1 : 0;
          break;
        }
        case 'setExpression': {
          const char = anyCharacter();
          if (char) {
            char.setExpression(op.expression || {});
            messages.push('Expression updated');
            applied += 1;
          }
          break;
        }
        case 'setCamera': {
          setCameraPreset(op.preset || 'perspective');
          messages.push(`Camera: ${op.preset}`);
          applied += 1;
          break;
        }
        case 'frame': {
          if (app.selection[0]) frameObject(app.selection[0]);
          else frameObject(view.world);
          messages.push('Framed the scene');
          applied += 1;
          break;
        }
        case 'select': {
          const found = selectByName(op.name);
          if (found) {
            messages.push(`Selected ${found.name}`);
            applied += 1;
          }
          break;
        }
        case 'rename': {
          if (op.name) {
            const target = app.selection[0] || view.world;
            target.name = op.name;
            if (target.userData?.characterInstance) {
              target.userData.characterInstance.params.name = op.name;
              target.userData.character.params.name = op.name;
            }
            messages.push(`Renamed to ${op.name}`);
            applied += 1;
          }
          break;
        }
        default:
          messages.push(`Skipped unknown op "${op.op}"`);
      }
    } catch (err) {
      console.warn('[TGG] op failed', op, err);
      messages.push(`${op.op} failed: ${err.message || err}`);
    }
  }
  if (applied) {
    commit(`${source} build`);
    emit('ai:applied', { ops: ops.length, applied });
    if (app.selection.length) frameObject(app.selection[0]);
  } else {
    setSelection(selectedStart);
  }
  return { ok: applied > 0, applied, messages };
}

function appContextLogline() {
  return app.project?.film?.logline || 'A new scene in the TGG universe.';
}

export async function runPrompt(prompt, { plan } = {}) {
  const { planScene } = await import('./planner.js');
  const result = plan || (await planScene(prompt));
  const execution = await runOps(result.ops || [], { source: 'AI' });
  return { ...execution, reply: result.reply, plan: result };
}
