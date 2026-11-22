/**
 * TGG Auto Builder — deterministic brief analysis and execution plan.
 *
 * The plan describes real files and real checks. It never claims a task ran;
 * the execution server records each result.
 */
import { assignTeam } from '../specialists/assign.js';
import { specialistById } from '../specialists/definitions.js';
import {
  PROJECT_TYPES,
  SPATIAL_ROLES,
  defaultDimensionFor,
  defaultQualityFor,
  projectTypeById,
  qualityById,
} from './catalog.js';

const STOP = new Set(['the', 'and', 'with', 'that', 'this', 'from', 'into', 'for', 'your', 'our', 'you', 'are', 'will', 'can', 'a', 'an', 'to', 'of', 'in', 'on', 'at', 'by', 'as', 'is', 'be', 'or', 'it', 'we', 'they']);

export function titleFromBrief(brief = '') {
  const words = String(brief)
    .replace(/[^a-z0-9\s'-]+/gi, ' ')
    .split(/\s+/)
    .filter((word) => word && !STOP.has(word.toLowerCase()))
    .slice(0, 5);
  return (words.length ? words : ['Untitled', 'Build']).map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
}

export function slugFromBrief(brief = '') {
  return String(brief)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .split('-')
    .filter(Boolean)
    .slice(0, 6)
    .join('-') || 'tgg-project';
}

export function projectTypeForBrief(brief = '', requested = null) {
  const requestedType = projectTypeById(requested);
  if (requestedType) return requestedType;
  const text = String(brief).toLowerCase();
  let best = PROJECT_TYPES[0];
  let score = -1;
  for (const type of PROJECT_TYPES) {
    const hits = type.keywords.filter((keyword) => text.includes(keyword)).length;
    if (hits > score) {
      best = type;
      score = hits;
    }
  }
  return best;
}

export function dimensionForBrief(brief = '', requested = null, projectTypeId = null) {
  if (requested === '4d' || requested === '3d' || requested === '2d') return requested;
  const text = String(brief).toLowerCase();
  if (/\b4d\b|time.?responsive|weather cycle|day.?night|simulation|immersive/.test(text)) return '4d';
  if (/\b3d\b|webgl|three|world|environment|character|vehicle|spatial/.test(text)) return '3d';
  return defaultDimensionFor(projectTypeId);
}

export function requirementsFor({ brief = '', dimension = '3d', projectTypeId = 'game-3d', deviceId = 'auto' }) {
  const text = String(brief).toLowerCase();
  const type = projectTypeById(projectTypeId);
  const requirements = [
    { id: 'responsive', label: 'Responsive layout', required: true },
    { id: 'tests', label: 'Automated tests', required: true },
    { id: 'build', label: 'Production build', required: true },
    { id: 'isolation', label: 'Isolated workspace', required: true },
  ];
  if (type?.family === 'immersive' || dimension === '3d' || dimension === '4d') {
    requirements.push(
      { id: 'webgl', label: 'Real-time 3D renderer', required: true },
      { id: 'camera', label: 'Interactive camera and movement', required: true },
      { id: 'collision', label: 'Collision and object interaction', required: true },
      { id: 'lighting', label: 'Materials, shadows and lighting', required: true },
      { id: 'asset-pipeline', label: 'Real GLB/glTF asset import, editing and export', required: true },
    );
  }
  if (dimension === '4d') {
    requirements.push(
      { id: 'clock', label: 'Time-of-day simulation', required: true },
      { id: 'weather', label: 'Dynamic weather transitions', required: true },
      { id: 'events', label: 'World events and reactive objects', required: true },
      { id: 'audio', label: 'Spatial or environmental audio', required: true },
    );
  }
  if (deviceId === 'android' || deviceId === 'tablet' || /mobile|touch|android|tablet/.test(text)) {
    requirements.push({ id: 'touch', label: 'Touch controls', required: true });
  }
  if (deviceId === 'vr' || deviceId === 'ar' || /\bvr\b|\bar\b|webxr/.test(text)) {
    requirements.push({ id: 'xr', label: 'Optional WebXR integration', required: false });
  }
  return requirements;
}

function ownerFor(assignment, preferred, fallback = 'delivery-lead') {
  const team = assignment?.team || [];
  const member = team.find((entry) => entry.id === preferred);
  return member?.id || team.find((entry) => entry.id === fallback)?.id || team[0]?.id || fallback;
}

function fileOwnership(family) {
  const common = {
    'preview.html': 'frontend-engineer',
    'src/main.js': 'frontend-engineer',
    'vite.config.js': 'release-engineer',
    'package.json': 'backend-engineer',
    'README.md': 'technical-writer',
    'REPORT.md': 'technical-writer',
    'manifest.webmanifest': 'frontend-engineer',
    'sw.js': 'frontend-engineer',
    'icons/icon-192.png': 'ux-designer',
    'icons/icon-512.png': 'ux-designer',
  };
  if (family === 'immersive') {
    return {
      ...common,
      'asset-lab.html': 'gameplay-engineer',
      'asset-lab.css': 'ux-designer',
      'world-lab.html': 'systems-architect',
      'world-lab.css': 'ux-designer',
      'src/world.js': 'gameplay-engineer',
      'src/scene.js': 'gameplay-engineer',
      'src/simulation.js': 'gameplay-engineer',
      'src/components.js': 'gameplay-engineer',
      'src/asset-lab.js': 'gameplay-engineer',
      'src/asset-store.js': 'systems-architect',
      'src/placed-asset.js': 'gameplay-engineer',
      'src/world-lab.js': 'gameplay-engineer',
      'src/world-document.js': 'systems-architect',
      'src/world-store.js': 'systems-architect',
      'src/terrain.js': 'gameplay-engineer',
      'src/terrain-mesh.js': 'gameplay-engineer',
      'tests/asset.test.mjs': 'test-automation-engineer',
      'tests/world-document.test.mjs': 'test-automation-engineer',
      'tests/world.test.mjs': 'test-automation-engineer',
      'vendor/three.module.js': 'systems-architect',
      'vendor/loaders/GLTFLoader.js': 'systems-architect',
      'vendor/exporters/GLTFExporter.js': 'systems-architect',
      'vendor/utils/BufferGeometryUtils.js': 'systems-architect',
      'vendor/utils/TextureUtils.js': 'systems-architect',
    };
  }
  if (family === 'canvas') {
    return { ...common, 'src/game.js': 'gameplay-engineer', 'tests/game.test.mjs': 'test-automation-engineer' };
  }
  if (family === 'api') {
    return {
      'preview.html': 'frontend-engineer',
      'server.mjs': 'backend-engineer',
      'scripts/build.mjs': 'backend-engineer',
      'tests/api.test.mjs': 'test-automation-engineer',
      'vite.config.js': 'release-engineer',
      'package.json': 'backend-engineer',
      'README.md': 'technical-writer',
      'REPORT.md': 'technical-writer',
    };
  }
  if (family === 'branding') {
    return { ...common, 'src/brand.js': 'ux-designer', 'tests/brand.test.mjs': 'test-automation-engineer' };
  }
  if (family === 'media') {
    return { ...common, 'src/music.js': 'frontend-engineer', 'tests/music.test.mjs': 'test-automation-engineer' };
  }
  return { ...common, 'src/model.js': 'frontend-engineer', 'tests/app.test.mjs': 'test-automation-engineer' };
}

export function buildPlan({
  brief = '',
  projectId = null,
  mode = 'new',
  projectTypeId = null,
  dimension = null,
  deviceId = 'auto',
  qualityId = null,
  existing = null,
  now = Date.now(),
} = {}) {
  const cleanBrief = String(brief || '').trim();
  const type = projectTypeForBrief(cleanBrief, projectTypeId);
  const dim = dimensionForBrief(cleanBrief, dimension, type.id);
  const quality = qualityId || defaultQualityFor(deviceId, dim);
  const requirements = requirementsFor({ brief: cleanBrief, dimension: dim, projectTypeId: type.id, deviceId });
  const specialistBrief = `${cleanBrief} ${type.label} ${dim} ${requirements.map((entry) => entry.label).join(' ')} implementation tests independent review`;
  const assignment = assignTeam(specialistBrief, { maxTeam: 5 });
  const spatialRoles = SPATIAL_ROLES.map((role) => {
    const specialist = specialistById(role.specialistId);
    return { ...role, specialist, owner: specialist?.name || role.specialistId };
  });
  const files = fileOwnership(type.family);
  const owners = {
    product: ownerFor(assignment, 'product-strategist', 'delivery-lead'),
    architecture: ownerFor(assignment, 'systems-architect', 'delivery-lead'),
    gameplay: ownerFor(assignment, 'gameplay-engineer', 'systems-architect'),
    frontend: ownerFor(assignment, 'frontend-engineer', 'systems-architect'),
    qa: ownerFor(assignment, 'qa-engineer', 'independent-reviewer'),
    automation: ownerFor(assignment, 'test-automation-engineer', 'qa-engineer'),
    release: ownerFor(assignment, 'release-engineer', 'delivery-lead'),
    reviewer: assignment.reviewer?.id || 'independent-reviewer',
    delivery: ownerFor(assignment, 'delivery-lead', 'product-strategist'),
    backend: ownerFor(assignment, 'backend-engineer', 'systems-architect'),
    performance: ownerFor(assignment, 'performance-engineer', 'qa-engineer'),
    writer: ownerFor(assignment, 'technical-writer', 'delivery-lead'),
  };

  const base = { parallelGroup: null, status: 'queued' };
  const tasks = [
    {
      ...base,
      id: 'brief',
      order: 1,
      phase: 'intake',
      title: 'Receive and normalize project brief',
      ownerId: owners.product,
      dependencies: [],
      check: 'A non-empty brief, selected mode and target device are recorded.',
      files: [],
    },
    {
      ...base,
      id: 'analyze',
      order: 2,
      phase: 'analysis',
      title: 'Analyze requirements and detect project type',
      ownerId: owners.architecture,
      dependencies: ['brief'],
      check: 'Project type, family and technology are resolved from the brief.',
      files: [],
    },
    {
      ...base,
      id: 'spatial-requirements',
      order: 3,
      phase: 'analysis',
      title: 'Map 2D, 3D, 4D and device requirements',
      ownerId: owners.gameplay,
      dependencies: ['brief'],
      check: 'Every required 3D/4D capability has a named owner and fallback.',
      files: [],
    },
    {
      ...base,
      id: 'inspect',
      order: 4,
      phase: 'inspection',
      title: 'Inspect workspace, files and dependencies',
      ownerId: owners.architecture,
      dependencies: ['analyze', 'spatial-requirements'],
      check: 'Existing files are enumerated; unrelated projects are untouched.',
      files: [],
    },
    {
      ...base,
      id: 'architecture',
      order: 5,
      phase: 'planning',
      title: 'Generate architecture and file ownership',
      ownerId: owners.architecture,
      dependencies: ['inspect'],
      check: 'Each generated file has exactly one owner and a dependency-safe path.',
      files: Object.keys(files),
    },
    {
      ...base,
      id: 'assign',
      order: 6,
      phase: 'planning',
      title: 'Assign the 27-specialist team and resolve dependencies',
      ownerId: owners.delivery,
      dependencies: ['architecture'],
      check: 'A lead, builders and an independent reviewer are assigned.',
      files: [],
    },
    {
      ...base,
      id: 'parallel',
      order: 7,
      phase: 'planning',
      title: 'Schedule independent work in parallel',
      ownerId: owners.delivery,
      dependencies: ['assign'],
      check: 'No two running tasks own the same file.',
      files: [],
    },
    {
      ...base,
      id: 'scaffold',
      order: 8,
      phase: 'build',
      title: `Generate ${type.label} project files`,
      ownerId: owners.gameplay,
      dependencies: ['parallel'],
      check: 'Every declared file exists inside the isolated workspace.',
      files: Object.keys(files),
    },
    {
      ...base,
      id: 'spatial-build',
      order: 9,
      phase: 'build',
      title: dim === '4d' ? 'Build time-responsive 4D world and interaction systems' : dim === '3d' ? 'Build interactive 3D scene and camera systems' : 'Build interactive application surfaces',
      ownerId: owners.frontend,
      dependencies: ['scaffold'],
      check: 'Scene, interaction and time/weather hooks are present in the generated source.',
      files: Object.keys(files).filter((file) => /^src\//.test(file)),
    },
    {
      ...base,
      id: 'tests',
      order: 10,
      phase: 'verify',
      title: 'Run generated regression tests',
      ownerId: owners.qa,
      dependencies: ['spatial-build'],
      check: 'The workspace test command exits 0.',
      files: ['tests/world.test.mjs'],
    },
    {
      ...base,
      id: 'build',
      order: 11,
      phase: 'verify',
      title: 'Run production build',
      ownerId: owners.release,
      dependencies: ['spatial-build'],
      check: 'The production build exits 0 and writes dist/.',
      files: ['vite.config.js', 'package.json'],
    },
    {
      ...base,
      id: 'browser',
      order: 12,
      phase: 'verify',
      title: 'Check interactive preview, WebGL and performance',
      ownerId: owners.automation,
      dependencies: ['tests', 'build'],
      check: 'The live preview reports ready, WebGL is active and frames are advancing.',
      files: ['preview.html'],
    },
    {
      ...base,
      id: 'repair',
      order: 13,
      phase: 'repair',
      title: 'Diagnose failures and repair safely',
      ownerId: owners.automation,
      dependencies: ['tests', 'build', 'browser'],
      check: 'Failed checks are rerun after repair; no unrelated file is overwritten.',
      files: [],
    },
    {
      ...base,
      id: 'review',
      order: 14,
      phase: 'review',
      title: 'Independent review against the original brief',
      ownerId: owners.reviewer,
      dependencies: ['repair'],
      check: 'The reviewer is outside the build group and cites recorded evidence.',
      files: [],
    },
    {
      ...base,
      id: 'package',
      order: 15,
      phase: 'delivery',
      title: 'Package the built project',
      ownerId: owners.release,
      dependencies: ['review'],
      check: 'A delivery archive contains build output and project source.',
      files: [],
    },
    {
      ...base,
      id: 'report',
      order: 16,
      phase: 'delivery',
      title: 'Generate delivery report and evidence log',
      ownerId: owners.writer,
      dependencies: ['package'],
      check: 'The report separates verified checks from limitations.',
      files: ['REPORT.md'],
    },
    {
      ...base,
      id: 'commit',
      order: 17,
      phase: 'recovery',
      title: 'Create local recovery commit',
      ownerId: owners.release,
      dependencies: ['report'],
      check: 'The workspace is clean and the commit hash is recorded.',
      files: [],
    },
  ];

  const parallelGroups = tasks
    .filter((task) => task.dependencies.length > 1)
    .map((task) => ({ taskId: task.id, after: [...task.dependencies] }));

  return {
    version: 1,
    createdAt: now,
    projectId,
    mode,
    brief: cleanBrief,
    title: titleFromBrief(cleanBrief),
    slug: slugFromBrief(cleanBrief),
    projectType: type,
    dimension: dim,
    deviceId,
    qualityId: quality,
    quality: qualityById(quality),
    requirements,
    technology: type.tech,
    assignment,
    spatialRoles,
    owners,
    files,
    tasks,
    parallelGroups,
    existing,
    summary: `${type.label} · ${dim.toUpperCase()} · ${qualityById(quality)?.label || quality} · ${deviceId}`,
  };
}
