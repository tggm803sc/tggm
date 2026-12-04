/**
 * TGG World — street-life mesh layer.
 *
 * Renders the plan from `world/street-life.js`: one instanced crowd for the
 * people, one small mesh per authored street prop, and a budgeted practical
 * light at each lit corner. Nothing here decides who is out — the model does.
 */
import * as THREE from 'three';
import { createCrowd } from './crowd-figures.js';

const PROP_COLORS = {
  cart: '#4a2a20',
  amp: '#22252d',
  rope: '#8a7250',
  bike: '#283b35',
  cup: '#b9cde0',
  broom: '#6a4a2c',
  buckets: '#3d2f2a',
  stand: '#2c3b4a',
  bench: '#3a2d24',
  planter: '#2f3a2c',
  bollard: '#3d3f4a',
  hydrant: '#7f2a22',
  sign: '#1b1512',
  flyers: '#c9bfae',
  none: null,
};

function surfaceMaterial(color, { wetness = 0, lit = false, emissive = '#000000' } = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: wetness >= 0.35 ? 0.32 : 0.82,
    metalness: wetness >= 0.35 ? 0.22 : 0.04,
    emissive: lit ? emissive : '#000000',
    emissiveIntensity: lit ? 0.85 : 0,
  });
}

/** One prop, built from primitives. Origin is the pavement contact point. */
function propMesh(kind, plan) {
  const group = new THREE.Group();
  group.name = `street-prop-${kind}`;
  const wetness = plan.wetness || 0;
  const lit = plan.night && (kind === 'cart' || kind === 'sign' || kind === 'stand');
  const body = surfaceMaterial(PROP_COLORS[kind] || '#3d3f4a', {
    wetness,
    lit,
    emissive: kind === 'sign' ? '#ffd7a2' : '#ffb27a',
  });
  const dark = surfaceMaterial('#1a1d24', { wetness });
  const glow = surfaceMaterial(kind === 'cart' ? '#ffd7a2' : '#ff8fb4', { wetness, lit, emissive: '#ffd7a2' });

  const add = (geometry, material, position, rotation = null) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(position[0], position[1], position[2]);
    if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    group.add(mesh);
    return mesh;
  };

  switch (kind) {
    case 'cart': {
      add(new THREE.BoxGeometry(1.5, 0.85, 0.75), body, [0, 0.46, 0]);
      add(new THREE.BoxGeometry(1.7, 0.1, 0.95), glow, [0, 1.45, 0]);
      add(new THREE.CylinderGeometry(0.02, 0.02, 1.0), dark, [-0.7, 0.98, -0.35]);
      add(new THREE.CylinderGeometry(0.02, 0.02, 1.0), dark, [0.7, 0.98, -0.35]);
      add(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), dark, [-0.5, 0.22, 0], [Math.PI / 2, 0, 0]);
      add(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), dark, [0.5, 0.22, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case 'amp': {
      add(new THREE.BoxGeometry(0.62, 0.72, 0.5), body, [0, 0.4, 0]);
      add(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12), dark, [0, 0.62, 0.26], [Math.PI / 2, 0, 0]);
      break;
    }
    case 'rope': {
      add(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 8), body, [-0.9, 0.5, 0]);
      add(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 8), body, [0.9, 0.5, 0]);
      add(new THREE.BoxGeometry(1.8, 0.08, 0.05), glow, [0, 0.86, 0]);
      break;
    }
    case 'bike': {
      add(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16), dark, [-0.42, 0.34, 0], [0, 0, Math.PI / 2]);
      add(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16), dark, [0.42, 0.34, 0], [0, 0, Math.PI / 2]);
      add(new THREE.BoxGeometry(0.78, 0.07, 0.07), body, [0, 0.62, 0]);
      add(new THREE.BoxGeometry(0.07, 0.42, 0.07), body, [0, 0.44, 0]);
      break;
    }
    case 'cup': {
      add(new THREE.CylinderGeometry(0.055, 0.045, 0.16, 10), body, [0, 0.08, 0]);
      break;
    }
    case 'broom': {
      add(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 8), body, [0, 0.65, 0]);
      add(new THREE.BoxGeometry(0.34, 0.06, 0.14), dark, [0, 0.05, 0.05]);
      break;
    }
    case 'buckets': {
      add(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 10), body, [-0.22, 0.15, 0]);
      add(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 10), body, [0.22, 0.15, 0]);
      add(new THREE.SphereGeometry(0.16, 10, 8), glow, [-0.22, 0.36, 0]);
      add(new THREE.SphereGeometry(0.16, 10, 8), glow, [0.22, 0.36, 0]);
      break;
    }
    case 'stand': {
      add(new THREE.BoxGeometry(1.0, 1.1, 0.5), body, [0, 0.55, 0]);
      add(new THREE.BoxGeometry(1.1, 0.6, 0.06), glow, [0, 1.28, 0]);
      break;
    }
    case 'bench': {
      add(new THREE.BoxGeometry(1.8, 0.09, 0.5), body, [0, 0.45, 0]);
      add(new THREE.BoxGeometry(1.8, 0.34, 0.07), body, [0, 0.7, -0.22]);
      add(new THREE.BoxGeometry(0.08, 0.45, 0.44), dark, [-0.78, 0.22, 0]);
      add(new THREE.BoxGeometry(0.08, 0.45, 0.44), dark, [0.78, 0.22, 0]);
      break;
    }
    case 'planter': {
      add(new THREE.BoxGeometry(0.8, 0.55, 0.8), body, [0, 0.28, 0]);
      add(new THREE.SphereGeometry(0.42, 10, 8), surfaceMaterial('#2f4a2c', { wetness }), [0, 0.75, 0]);
      break;
    }
    case 'bollard': {
      add(new THREE.CylinderGeometry(0.09, 0.11, 0.9, 10), body, [0, 0.45, 0]);
      add(new THREE.SphereGeometry(0.09, 8, 6), glow, [0, 0.92, 0]);
      break;
    }
    case 'hydrant': {
      add(new THREE.CylinderGeometry(0.12, 0.14, 0.62, 10), body, [0, 0.31, 0]);
      add(new THREE.SphereGeometry(0.13, 10, 8), body, [0, 0.64, 0]);
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 8), dark, [0, 0.42, 0], [0, 0, Math.PI / 2]);
      break;
    }
    case 'sign': {
      add(new THREE.BoxGeometry(0.08, 1.1, 0.08), dark, [0, 0.55, 0]);
      add(new THREE.BoxGeometry(0.72, 0.42, 0.05), glow, [0, 1.2, 0]);
      break;
    }
    case 'flyers': {
      add(new THREE.BoxGeometry(0.34, 0.36, 0.3), body, [0, 0.18, 0]);
      add(new THREE.BoxGeometry(0.3, 0.02, 0.22), surfaceMaterial('#e8e2d4', { wetness }), [0, 0.38, 0]);
      break;
    }
    default:
      return null;
  }
  return group;
}

function disposeTree(node) {
  node.traverse?.((child) => {
    if (!child.isMesh && !child.isLight) return;
    child.geometry?.dispose?.();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => material?.dispose?.());
  });
}

/**
 * Build the street-life layer and keep it in step with the plan.
 *
 * @param {{parent: THREE.Object3D, plan: object, withPracticals?: boolean}} options
 */
export function buildStreetLifeLayer({ parent, plan = null, withPracticals = true } = {}) {
  const group = new THREE.Group();
  group.name = 'street-life';
  parent.add(group);

  let current = null;
  let builtSignature = null;
  let crowd = null;
  let crowdActors = [];

  function clear() {
    crowd = null;
    crowdActors = [];
    group.children.slice().forEach((child) => {
      group.remove(child);
      disposeTree(child);
    });
  }

  function build(next) {
    clear();
    current = next;
    builtSignature = next?.signature || null;
    if (!next) return;

    if (next.actors.length) {
      crowd = createCrowd({
        count: next.budget.actors,
        seed: 23,
        coats: [...new Set(next.actors.map((actor) => actor.coat))],
      });
      crowdActors = next.actors;
      crowdActors.forEach((actor, index) => {
        crowd.place(index, { x: actor.x, z: actor.z, heading: actor.heading });
      });
      crowd.setVisible(next.actors.length);
      crowd.flush();
      crowd.addTo(group);
    }

    next.props.forEach((prop) => {
      const mesh = propMesh(prop.kind, next);
      if (!mesh) return;
      mesh.position.set(prop.x, 0, prop.z);
      mesh.rotation.y = prop.rotationY || 0;
      group.add(mesh);
    });

    if (withPracticals && next.night) {
      next.practicals.forEach((practical) => {
        const light = new THREE.PointLight(practical.color, 46, 15, 2);
        light.name = `street-life-light-${practical.hotspotId}`;
        light.position.set(practical.x, 4.1, practical.z);
        group.add(light);
      });
    }
  }

  /** Rebuilds only when the street actually changed. */
  function setPlan(next) {
    if ((next?.signature || null) === builtSignature) return current;
    build(next);
    return current;
  }

  build(plan);

  return {
    group,
    plan: () => current,
    setPlan,
    /** Update deterministic frontage strolls without rebuilding the scene. */
    animate(elapsedSeconds = 0) {
      if (!crowd || !crowdActors.length) return;
      crowdActors.forEach((actor, index) => {
        const phase = elapsedSeconds * 0.42 + index * 2.399963229728653;
        const offset = Math.sin(phase) * 0.62;
        const direction = Math.cos(phase) >= 0 ? 1 : -1;
        const tangentX = Math.cos(actor.heading || 0);
        const tangentZ = -Math.sin(actor.heading || 0);
        crowd.place(index, {
          x: actor.x + tangentX * offset,
          z: actor.z + tangentZ * offset,
          heading: Math.atan2(tangentX * direction, tangentZ * direction),
          lift: 0.018 + Math.abs(Math.sin(phase * 2)) * 0.018,
        });
      });
      crowd.flush();
    },
    dispose() {
      clear();
      parent.remove(group);
      current = null;
      builtSignature = null;
    },
  };
}
