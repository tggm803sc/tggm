/**
 * Phase 4 reconstruction pipeline.
 *
 * The pipeline is deliberately staged so a good capture and a bad capture can
 * be distinguished: segment -> validate coverage -> carve -> bake texture ->
 * clean -> optimize -> scale/orient -> validate GLB -> optionally save to the
 * shared library. A collection of images is never returned as a model.
 */
import * as THREE from 'three';
import { newId } from '../core/state.js';
import { carveVisualHull, prepareScanViews } from './silhouette.js';
import { buildScanTexture, materialForScan } from './texture.js';
import { depthCapabilities } from './depth.js';
import { buildObjectGLB } from '../assets/io.js';
import { saveAsset } from '../assets/library.js';
import { serializeObjectForLibrary } from '../core/project.js';

const TAU = Math.PI * 2;
const MIN_VIEWS = 4;
const MAX_GAP = (TAU * 2) / 3;

export function createScanSession({ kind = 'object', name = '', shots = [] } = {}) {
  const now = Date.now();
  return {
    id: newId('scan-session'),
    kind,
    name: name || `${kind[0].toUpperCase()}${kind.slice(1)} scan`,
    shots,
    createdAt: now,
    updatedAt: now,
    status: shots.length ? 'capturing' : 'empty',
    quality: null,
    job: null,
    result: null,
    depth: depthCapabilities(),
  };
}

export function touchScanSession(session, patch = {}) {
  if (!session) return session;
  Object.assign(session, patch, { updatedAt: Date.now() });
  if (patch.status) session.status = patch.status;
  else if (session.shots?.length && session.status === 'empty') session.status = 'capturing';
  return session;
}

export function sessionShots(session) {
  return session?.shots || [];
}

export function captureCoverage(shots) {
  const angles = (shots || []).map((shot, i) =>
    Number.isFinite(shot?.angle) ? shot.angle : (i / Math.max(1, shots.length)) * TAU,
  );
  if (!angles.length) {
    return { views: 0, uniqueViews: 0, maxGapDeg: 0, coveragePct: 0, complete: false, anglesDeg: [] };
  }
  const normalized = angles.map((a) => ((a % TAU) + TAU) % TAU).sort((a, b) => a - b);
  const unique = [];
  for (const angle of normalized) {
    if (!unique.length || Math.abs(angle - unique[unique.length - 1]) > 0.035) unique.push(angle);
  }
  let maxGap = 0;
  for (let i = 0; i < unique.length; i += 1) {
    const next = i === unique.length - 1 ? unique[0] + TAU : unique[i + 1];
    maxGap = Math.max(maxGap, next - unique[i]);
  }
  const coverage = unique.length > 1 ? 1 - maxGap / TAU : 0;
  return {
    views: shots.length,
    uniqueViews: unique.length,
    maxGapDeg: (maxGap * 180) / Math.PI,
    coveragePct: Math.max(0, Math.min(100, coverage * 100)),
    complete: maxGap <= MAX_GAP,
    anglesDeg: normalized.map((a) => (a * 180) / Math.PI),
  };
}

export function evaluateCaptureSet(prepared, { shots = [], kind = 'object', minViews = MIN_VIEWS } = {}) {
  const coverage = captureCoverage(shots);
  const errors = [];
  const warnings = [];
  if (coverage.views < minViews) {
    errors.push(`Need at least ${minViews} views; this capture has ${coverage.views}.`);
  }
  if (coverage.uniqueViews < minViews) {
    errors.push(`Need ${minViews} distinct angles; this capture has ${coverage.uniqueViews}.`);
  }
  if (coverage.views >= minViews && !coverage.complete) {
    errors.push(
      `Coverage gap is ${coverage.maxGapDeg.toFixed(0)}°. Add views around the missing side (maximum allowed gap is 120°).`,
    );
  }
  const masks = (prepared || []).map((frame, index) => {
    const ratio = Number(frame?.foregroundRatio);
    const valid = Number.isFinite(ratio) && ratio > 0.005 && ratio < 0.985;
    if (!valid) {
      errors.push(
        ratio >= 0.985
          ? `Photo ${index + 1} is almost entirely foreground. Use a plain, contrasting background.`
          : `Photo ${index + 1} has no usable foreground. Check the lighting and background.`,
      );
    }
    return { index, foregroundRatio: Number.isFinite(ratio) ? ratio : null, valid };
  });
  if (kind === 'environment') {
    warnings.push(
      'Environment volume uses the same silhouette intersection as an object scan. Interior detail is not reconstructed.',
    );
  }
  if (!shots.some((shot) => shot?.camera || shot?.source === 'camera')) {
    warnings.push('No live-camera frame was used; this reconstruction is based on imported images.');
  }
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    coverage,
    masks,
    kind,
    depth: depthCapabilities(),
  };
}

export function cleanScanGeometry(geometry) {
  if (!geometry) throw new Error('There is no reconstructed geometry to clean.');
  const index = geometry.index;
  if (index) {
    const positions = geometry.attributes.position;
    const kept = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      const b = index.getX(i + 1);
      const c = index.getX(i + 2);
      if (a === b || b === c || a === c) continue;
      const pa = new THREE.Vector3().fromBufferAttribute(positions, a);
      const pb = new THREE.Vector3().fromBufferAttribute(positions, b);
      const pc = new THREE.Vector3().fromBufferAttribute(positions, c);
      if (pa.distanceToSquared(pb) < 1e-12 || pb.distanceToSquared(pc) < 1e-12 || pc.distanceToSquared(pa) < 1e-12) {
        continue;
      }
      kept.push(a, b, c);
    }
    if (!kept.length) throw new Error('The reconstructed surface has no valid triangles.');
    geometry.setIndex(kept);
    geometry.index.needsUpdate = true;
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.computeVertexNormals();
  return {
    geometry,
    removedTriangles: index ? (index.count - geometry.index.count) / 3 : 0,
    triangles: geometry.index ? geometry.index.count / 3 : 0,
  };
}

/**
 * The polygon budget is applied while carving: a lower budget lowers the voxel
 * resolution instead of decimating the finished mesh, so the texture atlas and
 * its UVs are baked on the final topology.
 */
export function scanResolutionForBudget(resolution, ratio = 1) {
  const base = THREE.MathUtils.clamp(Number(resolution) || 46, 18, 80);
  const raw = Number(ratio);
  const detail = THREE.MathUtils.clamp(Number.isFinite(raw) ? raw : 1, 0.2, 1);
  return Math.max(18, Math.round(base * Math.sqrt(detail)));
}

export function applyScanScaleAndOrientation(
  geometry,
  {
    referenceSize = 0,
    axis = 'max',
    rotation = { x: 0, y: 0, z: 0 },
    ground = true,
    relativeSize = 2.05,
  } = {},
) {
  geometry.computeBoundingBox();
  if (!geometry.boundingBox) throw new Error('The reconstructed surface has no bounds.');
  const rawSize = new THREE.Vector3();
  geometry.boundingBox.getSize(rawSize);
  const safeAxis = ['x', 'y', 'z'].includes(axis) ? axis : 'max';
  const axisSize = safeAxis === 'max' ? Math.max(rawSize.x, rawSize.y, rawSize.z) : rawSize[safeAxis];
  const metric = Number.isFinite(Number(referenceSize)) && Number(referenceSize) > 0;
  const target = metric ? Number(referenceSize) : relativeSize;
  const scale = target / Math.max(axisSize, 1e-6);
  geometry.scale(scale, scale, scale);
  const rot = rotation || {};
  if (rot.x) geometry.rotateX(THREE.MathUtils.degToRad(Number(rot.x) || 0));
  if (rot.y) geometry.rotateY(THREE.MathUtils.degToRad(Number(rot.y) || 0));
  if (rot.z) geometry.rotateZ(THREE.MathUtils.degToRad(Number(rot.z) || 0));
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const size = new THREE.Vector3();
  box.getSize(size);
  geometry.translate(
    -(box.min.x + box.max.x) / 2,
    ground ? -box.min.y : -(box.min.y + box.max.y) / 2,
    -(box.min.z + box.max.z) / 2,
  );
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return {
    scale,
    rawSize: { x: rawSize.x, y: rawSize.y, z: rawSize.z },
    size: geometry.boundingBox.getSize(new THREE.Vector3()),
    metric,
    unit: metric ? 'm' : 'relative',
    axis: safeAxis,
    referenceSize: metric ? Number(referenceSize) : null,
    rotation: { x: Number(rot.x) || 0, y: Number(rot.y) || 0, z: Number(rot.z) || 0 },
    ground: !!ground,
  };
}

export function createScanMesh(result, { name = 'Reality Scan', color = '#b9c4c9' } = {}) {
  if (!result?.geometry) throw new Error('There is no reconstructed geometry.');
  const mesh = new THREE.Mesh(result.geometry, materialForScan(result.texture, { color }));
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.geo = { kind: 'raw' };
  mesh.userData.scan = result.scan || result.metadata || null;
  return mesh;
}

function jobFor(session, kind, options = {}) {
  return {
    id: newId('scan-job'),
    sessionId: session?.id || null,
    kind,
    status: 'queued',
    phase: 'queued',
    progress: 0,
    message: 'Waiting to reconstruct',
    stages: [
      { id: 'segment', label: 'Segment source photos', status: 'pending' },
      { id: 'coverage', label: 'Check coverage and masks', status: 'pending' },
      { id: 'carve', label: 'Carve surface / build mesh', status: 'pending' },
      { id: 'texture', label: 'Bake captured texture atlas', status: 'pending' },
      { id: 'optimize', label: 'Clean the reconstructed surface', status: 'pending' },
      { id: 'scale', label: 'Apply scale and orientation', status: 'pending' },
      { id: 'export', label: 'Validate GLB export', status: 'pending' },
      ...(options.saveToCatalog ? [{ id: 'library', label: 'Insert into shared catalog', status: 'pending' }] : []),
    ],
    startedAt: Date.now(),
    finishedAt: null,
    error: null,
    warnings: [],
  };
}

function setStage(job, id, status) {
  const stage = job.stages.find((s) => s.id === id);
  if (stage) stage.status = status;
}

function makeProgress(job, onProgress) {
  let current = '';
  return (event = {}) => {
    const phase = event.phase || current || 'working';
    current = phase;
    if (event.phase && job.stages.some((s) => s.id === event.phase)) {
      if (job.stages.find((s) => s.id === event.phase)?.status === 'pending') {
        setStage(job, event.phase, 'running');
      }
    }
    if (event.value != null) job.progress = Math.max(job.progress, Math.min(1, Number(event.value) || 0));
    if (event.message) job.message = event.message;
    job.phase = phase;
    onProgress?.({ ...event, job });
  };
}

export async function reconstructScan({
  session,
  shots = session?.shots || [],
  kind = session?.kind || 'object',
  options = {},
  onProgress,
} = {}) {
  if (!shots.length) throw new Error('Take or import photos before reconstructing.');
  const job = jobFor(session, kind, options);
  const progress = makeProgress(job, onProgress);
  const started = Date.now();
  const baseResolution = THREE.MathUtils.clamp(Number(options.resolution) || 46, 18, 80);
  const resolution = scanResolutionForBudget(baseResolution, options.optimizeRatio ?? 0.7);
  session && (session.job = job);

  try {
    job.status = 'running';
    setStage(job, 'segment', 'running');
    progress({ phase: 'segment', value: 0.02, message: 'Segmenting source photos' });
    const prepared = await prepareScanViews(shots, {
      tolerance: options.tolerance ?? 0.3,
      onProgress: (event) => progress({ ...event, phase: 'segment', value: 0.03 + event.value * 0.24 }),
    });
    setStage(job, 'segment', 'done');
    progress({ phase: 'coverage', value: 0.3, message: 'Checking capture coverage' });
    const quality = evaluateCaptureSet(prepared, { shots, kind, minViews: options.minViews || MIN_VIEWS });
    job.quality = quality;
    job.warnings.push(...quality.warnings);
    if (!quality.ok) {
      setStage(job, 'coverage', 'error');
      throw Object.assign(new Error(quality.errors[0]), { quality, job });
    }
    setStage(job, 'coverage', 'done');

    setStage(job, 'carve', 'running');
    progress({ phase: 'carve', value: 0.34, message: 'Carving the visual hull' });
    const carved = await carveVisualHull(shots, {
      resolution,
      tolerance: options.tolerance ?? 0.3,
      prepared,
      normalize: false,
      onProgress: (event) => {
        if (event.phase === 'done') return;
        const value = 0.34 + Math.min(0.25, Math.max(0, event.value || 0) * 0.25);
        progress({ phase: 'carve', value, message: event.message || 'Carving the visual hull' });
      },
    });
    setStage(job, 'carve', 'done');

    setStage(job, 'texture', 'running');
    progress({ phase: 'texture', value: 0.61, message: 'Projecting source colours into a texture atlas' });
    const texture = buildScanTexture(carved.geometry, prepared, carved.angles, {
      half: carved.half,
      width: options.textureWidth || 512,
      height: options.textureHeight || 256,
    });
    setStage(job, 'texture', 'done');
    if (!texture) job.warnings.push('Texture atlas was skipped outside a browser canvas; vertex colours remain.');

    setStage(job, 'optimize', 'running');
    progress({ phase: 'optimize', value: 0.7, message: 'Cleaning the reconstructed surface' });
    const cleaned = cleanScanGeometry(carved.geometry);
    const optimized = {
      geometry: cleaned.geometry,
      before: cleaned.triangles,
      after: cleaned.triangles,
      removed: 0,
      kept: false,
    };
    if (resolution < baseResolution) {
      job.warnings.push(
        `Polygon budget applied while carving at ${resolution}³ instead of decimating the finished mesh; texture UVs stay intact.`,
      );
    }
    setStage(job, 'optimize', 'done');

    setStage(job, 'scale', 'running');
    progress({ phase: 'scale', value: 0.82, message: 'Applying scale and orientation' });
    const transform = applyScanScaleAndOrientation(optimized.geometry, {
      referenceSize: options.referenceSize ?? 0,
      axis: options.referenceAxis ?? 'max',
      rotation: options.rotation || {},
      ground: options.ground !== false,
      relativeSize: options.relativeSize ?? 2.05,
    });
    setStage(job, 'scale', 'done');

    const scan = {
      version: 1,
      kind,
      sessionId: session?.id || null,
      name: options.name || session?.name || 'Reality Scan',
      views: shots.length,
      anglesDeg: carved.angles.map((a) => (a * 180) / Math.PI),
      coverage: quality.coverage,
      masks: quality.masks,
      quality: { errors: quality.errors, warnings: quality.warnings, ok: quality.ok },
      reconstruction: {
        algorithm: 'silhouette-visual-hull + surface nets',
        resolution,
        requestedResolution: baseResolution,
        tolerance: options.tolerance ?? 0.3,
      },
      transform,
      texture: texture
        ? { method: texture.method, width: texture.width, height: texture.height, sampledRatio: texture.sampledRatio, note: texture.note }
        : { method: 'vertex-colours', note: 'Texture atlas unavailable; captured vertex colours retained.' },
      polygons: { before: optimized.before, after: optimized.after, removed: optimized.removed },
      depth: captureDepthMetadata(),
      createdAt: Date.now(),
    };

    const result = {
      ok: true,
      kind,
      session,
      prepared,
      quality,
      geometry: optimized.geometry,
      texture,
      transform,
      stats: {
        ...carved.stats,
        beforeTriangles: optimized.before,
        triangles: optimized.after,
        vertices: optimized.geometry.attributes.position.count,
        optimized: false,
        polygonBudget: resolution,
      },
      scan,
      job,
      shots,
    };
    result.mesh = createScanMesh(result, { name: options.name || session?.name || 'Reality Scan', color: options.color });

    setStage(job, 'export', 'running');
    progress({ phase: 'export', value: 0.9, message: 'Validating GLB export' });
    const built = await buildObjectGLB({ objects: result.mesh });
    if (!built.ok) {
      setStage(job, 'export', 'error');
      throw Object.assign(new Error(`Reconstruction export failed: ${built.message}`), { result, job, validation: built.validation });
    }
    result.glb = built.data;
    result.validation = built.validation;
    result.export = {
      ok: true,
      bytes: built.data?.byteLength || 0,
      validation: built.validation,
      format: 'glb',
    };
    result.scan.export = { ok: true, bytes: result.export.bytes, format: 'glb' };
    setStage(job, 'export', 'done');

    if (options.saveToCatalog) {
      setStage(job, 'library', 'running');
      progress({ phase: 'library', value: 0.96, message: 'Saving to the shared catalog' });
      const asset = await saveScanToCatalog(result, {
        name: options.name || session?.name || 'Reality Scan',
        kind,
      });
      result.catalogAsset = asset;
      setStage(job, 'library', 'done');
    }

    job.status = 'complete';
    job.phase = 'complete';
    job.progress = 1;
    job.message = `Reconstruction complete: ${Math.round(result.stats.triangles)} triangles, ${result.export.bytes} byte GLB`;
    job.finishedAt = Date.now();
    session && (session.result = result);
    touchScanSession(session, { status: 'complete', quality });
    progress({ phase: 'complete', value: 1, message: job.message });
    return result;
  } catch (err) {
    job.status = 'failed';
    job.phase = 'error';
    job.error = err.message || String(err);
    job.finishedAt = Date.now();
    for (const stage of job.stages) if (stage.status === 'running') stage.status = 'error';
    session && touchScanSession(session, { status: 'failed' });
    if (!err.job) err.job = job;
    onProgress?.({ phase: 'error', value: job.progress, message: job.error, job });
    throw err;
  }
}

function captureDepthMetadata() {
  // Metadata only: no depth value is invented. This tells the library viewer
  // exactly which capture basis the mesh came from.
  const caps = depthCapabilities();
  return {
    mode: caps.mode,
    supported: caps.supported,
    reason: caps.reason,
  };
}

export async function saveScanToCatalog(result, { name = 'Reality Scan', kind = 'scan' } = {}) {
  if (!result?.mesh) throw new Error('There is no reconstructed mesh to save.');
  const payload = serializeObjectForLibrary(result.mesh);
  const asset = await saveAsset({
    kind: 'scan',
    name,
    payload,
    thumb: result.texture?.dataUrl || null,
    tags: [
      'scan',
      kind,
      `${result.stats?.triangles || 0} tris`,
      result.transform?.metric ? `${result.transform.referenceSize}m reference` : 'relative scale',
    ],
  });
  result.catalogAsset = asset;
  return asset;
}

export async function exportScanGLB(result, { filename = 'tgg-reality-scan.glb' } = {}) {
  if (!result?.mesh) return { ok: false, message: 'There is no reconstructed mesh to export.' };
  if (result.glb) {
    const blob = new Blob([result.glb], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return { ok: true, filename, bytes: result.glb.byteLength, validation: result.validation };
  }
  const built = await buildObjectGLB({ objects: result.mesh });
  if (!built.ok) return built;
  const blob = new Blob([built.data], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return { ok: true, filename, bytes: built.data.byteLength, validation: built.validation };
}
