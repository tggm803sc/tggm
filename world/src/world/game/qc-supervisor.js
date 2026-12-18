/**
 * TGG AI Quality Control Supervisor — executable inspectors.
 *
 * Each check reads the *live* scene graph and solver data and returns findings
 * with counts and named samples. Nothing here invents a verdict: a check that
 * cannot read its input reports `skipped` with the reason, so an empty pass can
 * never be mistaken for a clean world.
 *
 * The module is deliberately three.js-agnostic (it reads the small surface area
 * of Object3D/Material it needs), so the same inspectors run in a browser session
 * and in Node against fixtures.
 */

export const QC_VERSION = 1;

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const round = (value, places = 3) => Number(value.toFixed(places));

function eachObject(root, visit) {
  if (!root || typeof root.traverse !== 'function') return;
  root.traverse((node) => visit(node));
}

function objectName(node) {
  if (!node) return 'unnamed';
  const name = node.name || node.userData?.id || node.type || 'unnamed';
  return node.parent?.name ? `${node.parent.name}/${name}` : name;
}

/** A finding list with a stable shape, so the harness can diff two runs. */
export function finding(check, status, detail = {}) {
  return { check, status, ...detail };
}

/** Non-finite matrices, zero scales and collapsed geometry. */
export function inspectTransforms(root, { limit = 12 } = {}) {
  const issues = [];
  let meshes = 0;
  // One finding per object: a NaN position also produces a NaN matrix, and two
  // entries for one node would inflate the count an acceptance run reports.
  const reported = new Set();
  const report = (node, reason) => {
    if (reported.has(node)) return;
    reported.add(node);
    issues.push({ name: objectName(node), reason });
  };
  eachObject(root, (node) => {
    if (!node?.isObject3D) return;
    if (node.isMesh) meshes += 1;
    const scale = node.scale;
    if (scale && (!isFiniteNumber(scale.x) || !isFiniteNumber(scale.y) || !isFiniteNumber(scale.z))) {
      report(node, 'non-finite scale');
    } else if (scale && Math.abs(scale.x * scale.y * scale.z) < 1e-9) {
      report(node, 'zero scale');
    }
    const position = node.position;
    if (position && (!isFiniteNumber(position.x) || !isFiniteNumber(position.y) || !isFiniteNumber(position.z))) {
      report(node, 'non-finite position');
    }
    const matrix = node.matrixWorld?.elements;
    if (matrix && matrix.some((value) => !isFiniteNumber(value))) {
      report(node, 'non-finite world matrix');
    }
  });
  return finding('invalid-transforms', issues.length ? 'fail' : 'pass', {
    meshes,
    count: issues.length,
    samples: issues.slice(0, limit),
  });
}

/** The same geometry drawn twice at the same place is a duplicated model. */
export function inspectDuplicates(root, { limit = 8 } = {}) {
  const groups = new Map();
  eachObject(root, (node) => {
    if (!node?.isMesh || !node.geometry) return;
    const matrix = node.matrixWorld?.elements;
    if (!matrix) return;
    const key = [
      node.geometry.uuid || node.geometry.type,
      round(matrix[12], 2),
      round(matrix[13], 2),
      round(matrix[14], 2),
      node.name || '',
    ].join('|');
    const bucket = groups.get(key);
    if (bucket) bucket.count += 1;
    else groups.set(key, { count: 1, name: objectName(node) });
  });
  const duplicates = [...groups.values()].filter((entry) => entry.count > 1);
  return finding('duplicate-geometry', duplicates.length ? 'fail' : 'pass', {
    groups: groups.size,
    count: duplicates.length,
    samples: duplicates.slice(0, limit),
  });
}

/** A texture whose image never decoded is a missing texture, not a black one. */
export function inspectTextures(root, { limit = 10 } = {}) {
  const broken = [];
  const pending = [];
  const seen = new Set();
  eachObject(root, (node) => {
    if (!node?.isMesh) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((material) => {
      if (!material || seen.has(material.uuid)) return;
      seen.add(material.uuid);
      const map = material.map;
      if (!map) return;
      const image = map.image;
      const width = image?.width ?? image?.videoWidth ?? image?.naturalWidth ?? 0;
      const height = image?.height ?? image?.videoHeight ?? image?.naturalHeight ?? 0;
      const sample = { material: material.name || material.type, mesh: objectName(node) };
      // A network image that has not decoded yet has zero dimensions too. It is
      // pending, not missing: reporting it as missing made a cold live load look
      // like a broken ground texture.
      if (image && image.complete === false && (image.src || image.currentSrc)) {
        pending.push(sample);
        return;
      }
      if (!image || (!width && !height)) broken.push(sample);
    });
  });
  return finding('missing-textures', broken.length ? 'fail' : 'pass', {
    materials: seen.size,
    pending: pending.length,
    count: broken.length,
    samples: broken.slice(0, limit),
  });
}

/**
 * Skeleton integrity: every skinned mesh must have bones, finite bone matrices,
 * and weights that sum to 1 per vertex (a zero-sum vertex collapses to the origin
 * and is what \"detached body parts\" look like at runtime).
 */
export function inspectSkeletons(root, { sampleVertices = 160, limit = 10 } = {}) {
  const problems = [];
  let skinned = 0;
  eachObject(root, (node) => {
    if (!node?.isSkinnedMesh) return;
    skinned += 1;
    const bones = node.skeleton?.bones || [];
    if (!bones.length) {
      problems.push({ mesh: objectName(node), reason: 'no bones' });
      return;
    }
    const badBone = bones.find((bone) => {
      const e = bone?.matrixWorld?.elements;
      return !e || e.some((value) => !isFiniteNumber(value));
    });
    if (badBone) {
      problems.push({ mesh: objectName(node), reason: 'non-finite bone matrix', bone: badBone.name });
      return;
    }
    const geometry = node.geometry;
    const index = geometry?.getAttribute?.('skinIndex');
    const weight = geometry?.getAttribute?.('skinWeight');
    if (!index || !weight) {
      problems.push({ mesh: objectName(node), reason: 'no skin attributes' });
      return;
    }
    const count = Math.min(sampleVertices, weight.count);
    let worst = 0;
    let zero = 0;
    for (let i = 0; i < count; i += 1) {
      const sum = weight.getX(i) + weight.getY(i) + weight.getZ(i) + weight.getW(i);
      worst = Math.max(worst, Math.abs(sum - 1));
      if (sum < 1e-4) zero += 1;
    }
    if (zero > 0) problems.push({ mesh: objectName(node), reason: `${zero} vertices have no skin weight` });
    else if (worst > 0.02) problems.push({ mesh: objectName(node), reason: `weight sum off by ${round(worst)}` });
  });
  return finding('skeleton-integrity', problems.length ? 'fail' : skinned ? 'pass' : 'skipped', {
    skinnedMeshes: skinned,
    count: problems.length,
    samples: problems.slice(0, limit),
    reason: skinned ? undefined : 'no skinned meshes in the scene',
  });
}

/** Footprints that are degenerate, duplicated or outside the playable bounds. */
export function inspectCollisionCoverage(sceneInfo, { bounds = null, limit = 10 } = {}) {
  const colliders = sceneInfo?.colliders || [];
  if (!colliders.length) {
    return finding('collision-coverage', 'skipped', { reason: 'scene reports no colliders', count: 0 });
  }
  const seen = new Map();
  const issues = [];
  let tagged = 0;
  colliders.forEach((box, index) => {
    if (!box) return;
    if (box.tag) tagged += 1;
    const width = box.maxX - box.minX;
    const depth = box.maxZ - box.minZ;
    if (!(width > 0.02) || !(depth > 0.02)) {
      issues.push({ index, tag: box.tag || null, reason: `degenerate footprint ${round(width)}×${round(depth)}` });
      return;
    }
    const key = [round(box.minX, 2), round(box.maxX, 2), round(box.minZ, 2), round(box.maxZ, 2)].join(':');
    const existing = seen.get(key);
    // `index 0` is falsy: the duplicate check must compare against undefined.
    if (existing !== undefined) {
      issues.push({ index, tag: box.tag || null, reason: 'duplicate collider', duplicateOf: existing });
      return;
    }
    seen.set(key, index);
    if (bounds) {
      const outside = box.maxX < bounds.minX || box.minX > bounds.maxX || box.maxZ < bounds.minZ || box.minZ > bounds.maxZ;
      if (outside) issues.push({ index, tag: box.tag || null, reason: 'outside district bounds' });
    }
  });
  return finding('collision-coverage', issues.length ? 'fail' : 'pass', {
    colliders: colliders.length,
    tagged,
    untagged: colliders.length - tagged,
    count: issues.length,
    samples: issues.slice(0, limit),
  });
}

/**
 * Objects standing off their ground: every collider's centre must resolve to a
 * walkable or solid surface, and a collider floating more than `float` metres
 * above the ground under it is reported.
 */
export function inspectGroundAlignment(sceneInfo, groundAt, { float = 0.8, limit = 10 } = {}) {
  const colliders = sceneInfo?.colliders || [];
  if (!colliders.length || typeof groundAt !== 'function') {
    return finding('ground-alignment', 'skipped', { reason: 'no colliders or no ground probe' });
  }
  const issues = [];
  for (const box of colliders) {
    const x = (box.minX + box.maxX) / 2;
    const z = (box.minZ + box.maxZ) / 2;
    const probe = groundAt(x, z);
    if (!probe) {
      issues.push({ tag: box.tag || null, x: round(x), z: round(z), reason: 'no ground under footprint' });
      continue;
    }
    const base = Number.isFinite(box.minY) ? box.minY : 0;
    if (base - probe.top > float) {
      issues.push({ tag: box.tag || null, x: round(x), z: round(z), reason: `floats ${round(base - probe.top)} m above ${probe.kind}` });
    }
  }
  return finding('ground-alignment', issues.length ? 'fail' : 'pass', {
    colliders: colliders.length,
    count: issues.length,
    samples: issues.slice(0, limit),
  });
}

/** Navigation connectivity, read from the district graph. */
export function inspectNavigation(sceneInfo) {
  const nav = sceneInfo?.nav;
  if (!nav) return finding('navigation', 'skipped', { reason: 'scene has no nav graph' });
  const broken = [];
  if (nav.walkableComponents > 1) {
    broken.push({ reason: `${nav.walkableComponents} disconnected pavement components` });
  }
  if (nav.isolated > 0) broken.push({ reason: `${nav.isolated} isolated nodes` });
  if (nav.venuesUnconnected?.length) {
    broken.push({ reason: `${nav.venuesUnconnected.length} venue doors have no pavement landing`, venues: nav.venuesUnconnected });
  }
  return finding('navigation', broken.length ? 'fail' : 'pass', {
    nodes: nav.nodes,
    edges: nav.edges,
    walkableComponents: nav.walkableComponents,
    largestWalkableComponent: nav.largestWalkableComponent,
    venues: nav.venues,
    venuesConnected: nav.venuesConnected,
    count: broken.length,
    samples: broken,
  });
}

/**
 * Camera clipping audit: a near plane too close to the eye loses depth precision
 * scene-wide; a near plane too far clips the player's own shoulder. 0.02–0.5 m is
 * the band this project's over-the-shoulder boom needs.
 */
export function inspectCamera(camera) {
  if (!camera) return finding('camera-depth', 'skipped', { reason: 'no camera' });
  const near = camera.near;
  const far = camera.far;
  if (!isFiniteNumber(near) || !isFiniteNumber(far) || near <= 0 || far <= near) {
    return finding('camera-depth', 'fail', { near, far, reason: 'invalid clipping planes' });
  }
  const ratio = far / near;
  const issues = [];
  if (near < 0.02) issues.push({ reason: `near ${near} is inside the depth noise band` });
  if (near > 0.5) issues.push({ reason: `near ${near} clips the player's shoulder` });
  if (ratio > 20000) issues.push({ reason: `far/near ${Math.round(ratio)} loses depth precision` });
  return finding('camera-depth', issues.length ? 'fail' : 'pass', {
    near,
    far,
    ratio: Math.round(ratio),
    count: issues.length,
    samples: issues,
  });
}

/** Frame pacing: a mean and p95 in milliseconds, against the profile budget. */
export function inspectPacing(samples = [], { budgetMs = 22 } = {}) {
  const values = samples.filter(isFiniteNumber).sort((a, b) => a - b);
  if (!values.length) return finding('frame-pacing', 'skipped', { reason: 'no frame samples' });
  // A headless or backgrounded page throttles rAF to about one frame a second;
  // three samples cannot describe pacing, so the check reports that instead of a
  // fake failure (or a fake pass).
  if (values.length < 30) {
    return finding('frame-pacing', 'skipped', {
      frames: values.length,
      reason: 'fewer than 30 frames in the window (backgrounded tab)',
    });
  }
  const mean = values.reduce((total, value) => total + value, 0) / values.length;
  const p95 = values[Math.min(values.length - 1, Math.floor(values.length * 0.95))];
  const worst = values[values.length - 1];
  return finding('frame-pacing', p95 > budgetMs ? 'fail' : 'pass', {
    frames: values.length,
    meanMs: round(mean, 2),
    p95Ms: round(p95, 2),
    worstMs: round(worst, 2),
    budgetMs,
  });
}

/** NPCs that did not move, or moved into a solid, across a soak window. */
export function inspectNpcSoak(before = [], after = [], blocked = () => null) {
  if (!before.length || before.length !== after.length) {
    return finding('npc-soak', 'skipped', { reason: 'no NPC samples', before: before.length, after: after.length });
  }
  const stuck = [];
  const inside = [];
  let moved = 0;
  before.forEach((start, index) => {
    const end = after[index];
    if (!end) return;
    const distance = Math.hypot(end.x - start.x, end.z - start.z);
    if (distance > 0.05) moved += 1;
    // A paused pedestrian is allowed to stand still; the soak marks who was
    // walking so a dwell is not reported as a deadlock.
    else if (start.walking) stuck.push({ id: start.id || index, reason: 'no movement while walking' });
    const solid = blocked(end.x, end.z);
    if (solid) inside.push({ id: start.id || index, reason: `inside ${solid.tag || 'a solid'}`, x: round(end.x), z: round(end.z) });
  });
  const issues = [...stuck, ...inside];
  return finding('npc-soak', issues.length ? 'fail' : 'pass', {
    npcs: before.length,
    moved,
    stuck: stuck.length,
    insideSolids: inside.length,
    count: issues.length,
    samples: issues.slice(0, 10),
  });
}

/**
 * The authored cast soak. This is the moving population: a walker that is not
 * paused has to cover ground, and no walker may end inside a solid. A host is
 * allowed to stand; only walkers are held to movement.
 */
export function inspectCastSoak(before = [], after = [], blocked = () => null) {
  const start = before.filter((entry) => entry && entry.kind === 'walker' && !entry.paused);
  if (!start.length) {
    return finding('cast-soak', 'skipped', { reason: 'no moving authored walkers in the sample', cast: before.length });
  }
  const byId = new Map(after.filter(Boolean).map((entry) => [`${entry.kind}:${entry.route}:${entry.outfit}`, entry]));
  const stuck = [];
  const inside = [];
  let moved = 0;
  let covered = 0;
  start.forEach((entry, index) => {
    const end = byId.get(`${entry.kind}:${entry.route}:${entry.outfit}`) || after[index];
    if (!end) return;
    const distance = Math.hypot(end.x - entry.x, end.z - entry.z);
    covered += distance;
    if (distance > 0.05) moved += 1;
    else stuck.push({ outfit: entry.outfit, route: entry.route, reason: 'walker did not move' });
    const solid = blocked(end.x, end.z);
    if (solid) inside.push({ outfit: entry.outfit, route: entry.route, reason: `inside ${solid.tag || 'a solid'}`, x: round(end.x), z: round(end.z) });
  });
  const issues = [...stuck, ...inside];
  return finding('cast-soak', issues.length ? 'fail' : 'pass', {
    walkers: start.length,
    moved,
    stuck: stuck.length,
    insideSolids: inside.length,
    metres: round(covered, 1),
    count: issues.length,
    samples: issues.slice(0, 10),
  });
}

/** Run every inspector and return one report. */
export function runQc({ root, sceneInfo, camera, groundAt, frameSamples, npcBefore, npcAfter, npcBlocked, castBefore, castAfter, budgetMs } = {}) {
  const checks = [
    inspectTransforms(root),
    inspectDuplicates(root),
    inspectTextures(root),
    inspectSkeletons(root),
    inspectCollisionCoverage(sceneInfo, { bounds: sceneInfo?.bounds }),
    inspectGroundAlignment(sceneInfo, groundAt),
    inspectNavigation(sceneInfo),
    inspectCamera(camera),
    inspectPacing(frameSamples, { budgetMs }),
    inspectNpcSoak(npcBefore, npcAfter, npcBlocked),
    inspectCastSoak(castBefore, castAfter, npcBlocked),
  ];
  const active = checks.filter((check) => check.status !== 'skipped');
  const failed = active.filter((check) => check.status === 'fail').length;
  const skipped = checks.filter((check) => check.status === 'skipped').length;
  return {
    version: QC_VERSION,
    ranAt: new Date().toISOString(),
    ok: failed === 0,
    checks: checks.length,
    failed,
    skipped,
    results: checks,
  };
}
