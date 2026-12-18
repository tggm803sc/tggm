/**
 * Character fit inspection: deformation, garment clipping and ground contact.
 *
 * Two of the failure modes that survive a rig check and still show on screen
 * are a garment that sinks into the body and a body that floats above or
 * through the pavement. Both are measurable, so this module measures them
 * instead of leaving them to a screenshot review:
 *
 *   1. `footContact` finds the lowest authored vertex in world space and says
 *      how far it is from the ground plane.
 *   2. `groundCharacter` is the fix: it moves the root so the lowest vertex
 *      sits on the ground.
 *   3. `inspectDeformation` flags bones that are scaled away from 1 (a scaled
 *      bone shears the mesh it deforms) and any matrix that has gone non-finite.
 *   4. `inspectClearance` measures how far each garment vertex sits from the
 *      body surface, signed: negative means buried.
 *
 * Everything here is read-only except `groundCharacter`, which moves one root.
 */
import * as THREE from 'three';

const DEFAULT_TOLERANCE = 0.005;

/** Every mesh with position data under `root`. */
function meshesUnder(root) {
  const meshes = [];
  root?.traverse?.((node) => {
    if (node.isMesh && node.geometry?.attributes?.position) meshes.push(node);
  });
  return meshes;
}

/**
 * Lowest world-space vertex under `root`.
 *
 * Vertex sampling, not bounding boxes: a rotated object's transformed AABB can
 * sit centimetres below its own geometry, which is exactly the error this is
 * meant to find.
 */
export function footContact(root, { groundY = 0, tolerance = DEFAULT_TOLERANCE } = {}) {
  if (!root) return { meshes: 0, sampled: 0, lowest: null, offset: null, floating: false, penetrating: false, tolerance };
  root.updateMatrixWorld(true);
  const point = new THREE.Vector3();
  const meshes = meshesUnder(root);
  let lowest = Infinity;
  let where = null;
  let sampled = 0;
  for (const mesh of meshes) {
    const position = mesh.geometry.attributes.position;
    const stride = Math.max(1, Math.floor(position.count / 2000));
    for (let index = 0; index < position.count; index += stride) {
      point.fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld);
      if (point.y < lowest) {
        lowest = point.y;
        where = mesh.name || '(unnamed)';
      }
      sampled += 1;
    }
  }
  if (!Number.isFinite(lowest)) {
    return { meshes: meshes.length, sampled, lowest: null, offset: null, floating: false, penetrating: false, tolerance };
  }
  const offset = lowest - groundY;
  return {
    meshes: meshes.length,
    sampled,
    lowest,
    where,
    offset,
    floating: offset > tolerance,
    penetrating: offset < -tolerance,
    tolerance,
  };
}

/**
 * Put the lowest vertex on the ground plane. Returns the offset applied, so a
 * caller can log or undo it.
 */
export function groundCharacter(root, { groundY = 0, tolerance = DEFAULT_TOLERANCE } = {}) {
  const contact = footContact(root, { groundY, tolerance });
  if (contact.offset == null || Math.abs(contact.offset) <= tolerance) return 0;
  root.position.y -= contact.offset;
  root.updateMatrixWorld(true);
  return -contact.offset;
}

/**
 * Deformation check.
 *
 * A deform bone must stay at unit scale: scaling a bone shears every vertex it
 * owns, and the shear is invisible in a static screenshot. This also catches a
 * matrix that has gone non-finite, which is what a bad pose or a NaN input
 * leaves behind.
 */
export function inspectDeformation(root, { tolerance = 0.001 } = {}) {
  const flagged = [];
  let bones = 0;
  let skinned = 0;
  let notFinite = 0;
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  root?.traverse?.((node) => {
    if (node.isSkinnedMesh) skinned += 1;
    if (!node.isBone) return;
    bones += 1;
    const matrix = node.matrixWorld;
    if (matrix.elements.some((value) => !Number.isFinite(value))) {
      notFinite += 1;
      flagged.push({ bone: node.name || '(unnamed)', reason: 'non-finite matrix' });
      return;
    }
    matrix.decompose(position, quaternion, scale);
    const stretch = Math.max(
      Math.abs(scale.x - 1),
      Math.abs(scale.y - 1),
      Math.abs(scale.z - 1),
    );
    if (stretch > tolerance) {
      flagged.push({ bone: node.name || '(unnamed)', reason: 'scaled', stretch });
    }
  });
  return { bones, skinned, notFinite, flagged, ok: flagged.length === 0 };
}

/**
 * Sample a body surface into world-space points with their normals.
 *
 * Nearest-point clearance is used instead of ray parity because the body is a
 * union of overlapping volumes (chest, waist, hem, collar) and parity over a
 * union reads a point inside two overlapping volumes as outside. A smooth
 * surface normal at the nearest point gives the sign unambiguously, including
 * in a concavity such as the gap under the collar.
 */
function sampleSurface(meshes, budget = 6000) {
  const usable = meshes.filter((mesh) => mesh?.geometry?.attributes?.position);
  if (!usable.length) return { points: [], normals: [], count: 0 };
  const perMesh = Math.max(1, Math.floor(budget / usable.length));
  const points = [];
  const normals = [];
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();
  for (const mesh of usable) {
    mesh.updateWorldMatrix(true, false);
    const positions = mesh.geometry.attributes.position;
    let normalsAttribute = mesh.geometry.attributes.normal;
    if (!normalsAttribute) {
      mesh.geometry.computeVertexNormals();
      normalsAttribute = mesh.geometry.attributes.normal;
    }
    if (!normalsAttribute) continue;
    normalMatrix.getNormalMatrix(mesh.matrixWorld);
    const stride = Math.max(1, Math.floor(positions.count / perMesh));
    for (let index = 0; index < positions.count; index += stride) {
      point.fromBufferAttribute(positions, index).applyMatrix4(mesh.matrixWorld);
      normal.fromBufferAttribute(normalsAttribute, index).applyMatrix3(normalMatrix).normalize();
      points.push(point.x, point.y, point.z);
      normals.push(normal.x, normal.y, normal.z);
    }
  }
  return { points, normals, count: points.length / 3 };
}

/**
 * Signed distance from each garment vertex to the nearest body surface.
 *
 * Positive is clearance, negative is depth inside the body. A garment point is
 * reported as clipping once it is buried deeper than `tolerance`.
 */
export function inspectClearance({
  garments = [],
  body = [],
  samplesPerGarment = 240,
  bodySamples = 6000,
  tolerance = 0.003,
} = {}) {
  const surface = sampleSurface(body, bodySamples);
  if (!surface.count) {
    return { garments: 0, sampled: 0, inside: 0, worst: 0, minClearance: null, tolerance, pairs: [] };
  }
  const { points, normals } = surface;
  const vertex = new THREE.Vector3();
  const pairs = [];
  let sampled = 0;
  let inside = 0;
  let worst = 0;
  let minClearance = Infinity;
  for (const garment of garments) {
    if (!garment?.geometry?.attributes?.position) continue;
    garment.updateWorldMatrix(true, false);
    const positions = garment.geometry.attributes.position;
    const stride = Math.max(1, Math.ceil(positions.count / samplesPerGarment));
    let garmentInside = 0;
    let garmentWorst = 0;
    for (let index = 0; index < positions.count; index += stride) {
      vertex.fromBufferAttribute(positions, index).applyMatrix4(garment.matrixWorld);
      sampled += 1;
      let nearest = Infinity;
      let nearestIndex = -1;
      for (let sample = 0; sample < points.length; sample += 3) {
        const dx = vertex.x - points[sample];
        const dy = vertex.y - points[sample + 1];
        const dz = vertex.z - points[sample + 2];
        const distance = dx * dx + dy * dy + dz * dz;
        if (distance < nearest) {
          nearest = distance;
          nearestIndex = sample;
        }
      }
      if (nearestIndex < 0) continue;
      const dx = vertex.x - points[nearestIndex];
      const dy = vertex.y - points[nearestIndex + 1];
      const dz = vertex.z - points[nearestIndex + 2];
      const signed = dx * normals[nearestIndex] + dy * normals[nearestIndex + 1] + dz * normals[nearestIndex + 2];
      if (signed < minClearance) minClearance = signed;
      if (signed >= -tolerance) continue;
      garmentInside += 1;
      inside += 1;
      if (-signed > garmentWorst) garmentWorst = -signed;
    }
    if (garmentInside) {
      pairs.push({ garment: garment.name || '(unnamed)', inside: garmentInside, depth: garmentWorst });
      if (garmentWorst > worst) worst = garmentWorst;
    }
  }
  return {
    garments: garments.length,
    sampled,
    inside,
    worst,
    minClearance: Number.isFinite(minClearance) ? minClearance : null,
    tolerance,
    pairs,
  };
}

/**
 * Garment detail meshes and body surfaces of a built character, by name.
 *
 * `studio-torso` is a group, not a mesh, so a body mesh is any mesh under that
 * group or under the head. Garment detail wins the classification even when it
 * is parented to the torso, and a garment is never also treated as body or the
 * clearance check would measure it against itself.
 */
export function characterParts(root) {
  const garments = [];
  const body = [];
  const bodyRoots = new Set(['studio-torso', 'studio-head']);
  const underBody = (node) => {
    let parent = node;
    while (parent) {
      if (bodyRoots.has(parent.name)) return true;
      parent = parent.parent;
    }
    return false;
  };
  root?.traverse?.((node) => {
    if (!node.isMesh) return;
    if (/^garment-/.test(node.name)) garments.push(node);
    else if (underBody(node)) body.push(node);
  });
  return { garments, body };
}

/**
 * One call for the studio panel: ground contact, deformation and clipping.
 * Read-only; it never moves the character.
 */
export function inspectCharacterFit(root, options = {}) {
  const { garments, body } = characterParts(root);
  return {
    contact: footContact(root, options),
    deformation: inspectDeformation(root, options),
    clipping: inspectClearance({ garments, body, ...(options.clearance || {}) }),
  };
}
